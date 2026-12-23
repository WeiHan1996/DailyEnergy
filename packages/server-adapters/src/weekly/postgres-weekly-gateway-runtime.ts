import { Pool, type PoolClient } from "pg";

import {
  WEEKLY_PROMPT_VERSION,
  WEEKLY_TEMPLATE_VERSION,
} from "../ai/weekly-gateway.js";
import {
  fingerprintGatewayJson,
  type GatewayCandidateV1,
  type GatewayInvocationV1,
  type GatewayJsonObject,
} from "@daily-energy/server-core/ai-gateway";
import {
  WeeklyPublicationError,
  assembleGatewayWeeklySummaryV1,
  type WeeklyMemoryDependencyV1,
} from "@daily-energy/server-core/weekly-reflection";
import {
  WeeklyAggregateFactsSchema,
  WeeklyExpressionPlanSchema,
  type WeeklyAggregateFacts,
  type WeeklyExpressionPlan,
} from "@daily-energy/shared-schemas";

import { commandRefStorageUuid } from "../commands/command-ref.js";
import { stableWeeklyJson } from "./weekly-source.js";
import {
  WEEKLY_GATEWAY_OUTPUT_SCHEMA_VERSION,
  WEEKLY_GATEWAY_SAFETY_POLICY_VERSION,
  WEEKLY_GATEWAY_ADMISSION,
  buildWeeklyGatewayFrozenPlanV1,
  buildWeeklyGatewayInvocationV1,
  buildWeeklyGatewayPreparedModelInputV1,
  createWeeklyGatewayOrchestratorV1,
  createWeeklyGatewayRouteManifestV1,
  type WeeklyGatewayRuntimeOutcomeV1,
  type WeeklyGatewayRuntimeV1,
} from "../ai/weekly-gateway.js";

const ACCOUNT_GUARD_LOCK_SEED = 20_400;
const RETENTION_POLICY_VERSION = "retention-policy-v1";
const RUNTIME_TTL_MS = 30 * 24 * 60 * 60_000;
const REASON_CODE_LIMIT = 64;

type GuardStatus =
  | "ACCOUNT_DELETED"
  | "ACCOUNT_DELETING"
  | "ACCOUNT_RESTRICTED"
  | "ALLOWED"
  | "CONSENT_REQUIRED"
  | "ONBOARDING_REQUIRED"
  | "SAFETY_BLOCKED";

interface GuardSnapshot {
  readonly deletionEpoch: string;
  readonly safetyEpoch: string;
  readonly status: GuardStatus;
}

interface WeeklyIntentRow extends Readonly<Record<string, unknown>> {
  readonly accountId: string;
  readonly aggregateFactsPayload: unknown;
  readonly currentSourceFingerprint: Buffer | null;
  readonly currentSummaryRef: string | null;
  readonly expressionPlanPayload: unknown;
  readonly intentId: string;
  readonly intentRevision: number;
  readonly sourceFingerprint: Buffer;
  readonly snapshotId: string;
  readonly state: string;
  readonly windowEndDate: string;
  readonly windowId: string;
  readonly windowRevision: number;
  readonly windowStartDate: string;
}

/**
 * Publishes Weekly summaries through the Gateway execution path.
 *
 * The runtime owns its own pool and every transaction it opens, so the Gateway
 * call happens between two short transactions and never inside the inbox
 * transaction that the queue handler owns. It re-reads and re-checks the whole
 * claim before publishing, which is what makes a late or superseded candidate
 * safe to discard rather than publish.
 */
export class PostgresWeeklyGatewayRuntime implements WeeklyGatewayRuntimeV1 {
  readonly #pool: Pool;
  #closed = false;

  private constructor(pool: Pool) {
    this.#pool = pool;
  }

  public static async connect(input: {
    readonly applicationName: string;
    readonly connectionLimit?: number;
    readonly connectionString: string;
    readonly expectedDatabaseRole: string;
  }): Promise<PostgresWeeklyGatewayRuntime> {
    const pool = new Pool({
      application_name: input.applicationName,
      connectionString: input.connectionString,
      max: input.connectionLimit ?? 4,
    });
    try {
      const identity = (
        await pool.query<{
          currentUser: string;
          expectedMember: boolean;
          sessionUser: string;
        }>(
          `SELECT current_user AS "currentUser",session_user AS "sessionUser",
                  pg_has_role(current_user,$1,'MEMBER') AS "expectedMember"`,
          [input.expectedDatabaseRole],
        )
      ).rows[0];
      if (
        !identity ||
        identity.currentUser !== identity.sessionUser ||
        !identity.expectedMember
      ) {
        throw new Error("WEEKLY_GATEWAY_RUNTIME_DB_ROLE_MISMATCH");
      }
      return new PostgresWeeklyGatewayRuntime(pool);
    } catch (error) {
      await pool.end();
      throw error;
    }
  }

  public async executeIntent(input: {
    readonly guardEpochs: Readonly<Record<string, string>>;
    readonly intentId: string;
    readonly intentRevision: number;
  }): Promise<WeeklyGatewayRuntimeOutcomeV1> {
    this.#assertOpen();
    const pre = await this.#readIntent(input.intentId, false);
    if (pre === undefined) {
      return "TERMINAL";
    }
    const settled = await this.#settledState(pre);
    if (settled !== undefined) {
      return settled;
    }
    const preGuard = await this.#readGuard(pre.accountId, pre.windowEndDate);
    if (preGuard.status !== "ALLOWED") {
      await this.#cancel(input.intentId, "WEEKLY_GUARD_BLOCKED");
      return "BLOCKED";
    }
    if (!pre.currentSourceFingerprint?.equals(pre.sourceFingerprint)) {
      await this.#cancel(input.intentId, "WEEKLY_SOURCE_STALE");
      return "STALE";
    }
    const frozen = this.#freeze(pre);
    if (frozen.status !== "FROZEN") {
      await this.#markTerminal(input.intentId, frozen.reasonCode);
      return "TERMINAL";
    }
    const routed = await createWeeklyGatewayOrchestratorV1({
      // The live guard is a real read, not a stub: the orchestrator consults it
      // before the template preflight. The publish transaction checks it again.
      guard: {
        read: async () =>
          gatewayGuardVerdict(
            await this.#readGuard(pre.accountId, pre.windowEndDate),
          ),
      },
    }).invoke({
      admission: WEEKLY_GATEWAY_ADMISSION,
      frozenPlan: frozen.frozenPlan,
      invocation: frozen.invocation,
      manifest: frozen.manifest,
      runtimeProfile: "BACKGROUND",
    });
    if (routed.status === "BLOCKED") {
      await this.#cancel(input.intentId, routed.reasonCode);
      return "BLOCKED";
    }
    if (routed.status === "TERMINAL_GATEWAY_FAILURE") {
      await this.#markTerminal(input.intentId, routed.reasonCode);
      return "TERMINAL";
    }
    try {
      return await this.#transaction(async (client) =>
        this.#publish(client, input, pre, frozen, routed.candidate),
      );
    } catch (error) {
      if (error instanceof WeeklyPublicationError) {
        await this.#markTerminal(input.intentId, `TERMINAL_${error.code}`);
        return "TERMINAL";
      }
      throw error;
    }
  }

  public async close(): Promise<void> {
    if (this.#closed) {
      return;
    }
    this.#closed = true;
    await this.#pool.end();
  }

  async #publish(
    client: PoolClient,
    input: {
      readonly guardEpochs: Readonly<Record<string, string>>;
      readonly intentId: string;
      readonly intentRevision: number;
    },
    pre: WeeklyIntentRow,
    frozen: FrozenWeeklyInvocation,
    candidate: GatewayCandidateV1,
  ): Promise<WeeklyGatewayRuntimeOutcomeV1> {
    const observed = await readIntentRow(client, input.intentId, false);
    if (observed === undefined) {
      return "TERMINAL";
    }
    await lockAccount(client, observed.accountId);
    const current = await readIntentRow(client, input.intentId, true);
    if (current === undefined) {
      return "TERMINAL";
    }
    const settled = await this.#settledState(current);
    if (settled !== undefined) {
      return settled;
    }
    const guard = await readGuardRow(
      client,
      current.accountId,
      current.windowEndDate,
    );
    if (guard.status !== "ALLOWED") {
      await cancelIntentRow(client, current, "WEEKLY_GUARD_BLOCKED");
      return "BLOCKED";
    }
    if (
      current.intentRevision !== input.intentRevision ||
      current.intentRevision !== pre.intentRevision ||
      !current.sourceFingerprint.equals(pre.sourceFingerprint) ||
      !current.currentSourceFingerprint?.equals(current.sourceFingerprint) ||
      !epochsMatch(input.guardEpochs, guard)
    ) {
      await cancelIntentRow(client, current, "WEEKLY_SOURCE_STALE");
      return "STALE";
    }
    const rederived = this.#freeze(current);
    if (
      rederived.status !== "FROZEN" ||
      rederived.invocation.planFingerprint !== frozen.invocation.planFingerprint
    ) {
      throw new WeeklyPublicationError("WEEKLY_PLAN_BINDING_INVALID");
    }
    const now = await databaseNow(client);
    const previous = await client.query<{
      readonly revision: number;
      readonly summaryId: string;
    }>(
      `SELECT id AS "summaryId",revision
         FROM daily_energy.app_published_weekly_summary_revision
        WHERE "windowId"=$1::uuid
        ORDER BY revision DESC,id DESC
        LIMIT 1`,
      [current.windowId],
    );
    const summaryRevision = (previous.rows[0]?.revision ?? 0) + 1;
    const summaryId = commandRefStorageUuid(
      `c013:weekly-summary:${input.intentId}`,
    );
    const dependencies: readonly WeeklyMemoryDependencyV1[] = [];
    const published = assembleGatewayWeeklySummaryV1({
      aggregate: rederived.aggregate,
      aggregateFactsRef: current.snapshotId,
      candidate,
      generatedAt: now,
      invocation: frozen.invocation,
      memoryDependencies: dependencies,
      plan: rederived.plan,
      ...(previous.rows[0] === undefined
        ? {}
        : { previousSummaryId: previous.rows[0].summaryId }),
      summaryId,
      summaryRevision,
      windowEndDate: current.windowEndDate,
      windowId: current.windowId,
      windowStartDate: current.windowStartDate,
    });
    const summaryVersion =
      candidate.generationMode === "CONTROLLED_TEMPLATE"
        ? candidate.provenance.templateVersion
        : candidate.provenance.promptVersion;
    await insertInvocationRow(client, {
      frozen,
      guard,
      now,
      intentId: input.intentId,
    });
    await client.query(
      `INSERT INTO daily_energy.app_published_weekly_summary_revision
        (id,"windowId","summaryIntentId",revision,"sourceFingerprint",
         "schemaVersion","summaryVersion","expressionCorePayload",
         "provenancePayload","validationReceipt","supersedesRef","publishedAt",
         "retentionPolicyVersion","retentionScope","retentionAnchorAt")
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8::jsonb,$9::jsonb,
               $10::jsonb,$11::uuid,$12::timestamptz,$13,'DAY',$12::timestamptz)
       ON CONFLICT ("summaryIntentId") DO NOTHING`,
      [
        summaryId,
        current.windowId,
        input.intentId,
        summaryRevision,
        current.sourceFingerprint,
        published.schema_version,
        summaryVersion,
        stableWeeklyJson(published),
        stableWeeklyJson(published.provenance),
        stableWeeklyJson(published.validation),
        previous.rows[0]?.summaryId ?? null,
        now,
        RETENTION_POLICY_VERSION,
      ],
    );
    const intentUpdated = await client.query(
      `UPDATE daily_energy.app_weekly_summary_intent
          SET state='SUCCEEDED',revision=revision+1,"updatedAt"=$2::timestamptz
        WHERE id=$1::uuid AND revision=$3 AND state='RUNNING'`,
      [input.intentId, now, current.intentRevision],
    );
    if (intentUpdated.rowCount !== 1) {
      throw new Error("WEEKLY_INTENT_CAS_LOST");
    }
    const windowUpdated = await client.query(
      `UPDATE daily_energy.app_weekly_window
          SET "currentSummaryRef"=$2::uuid,revision=revision+1,
              "updatedAt"=$3::timestamptz
        WHERE id=$1::uuid AND revision=$4
          AND "currentSourceFingerprint"=$5`,
      [
        current.windowId,
        summaryId,
        now,
        current.windowRevision,
        current.sourceFingerprint,
      ],
    );
    if (windowUpdated.rowCount !== 1) {
      throw new Error("WEEKLY_PUBLISH_CAS_LOST");
    }
    return "PUBLISHED";
  }

  async #settledState(
    intent: WeeklyIntentRow,
  ): Promise<WeeklyGatewayRuntimeOutcomeV1 | undefined> {
    if (intent.state === "SUCCEEDED") {
      return "RETURN_EXISTING";
    }
    if (intent.state === "CANCELLED" || intent.state === "TERMINAL_FAILED") {
      return "CANCELLED";
    }
    return undefined;
  }

  #freeze(
    intent: WeeklyIntentRow,
  ):
    | FrozenWeeklyInvocation
    | { readonly reasonCode: string; readonly status: "REJECTED" } {
    let aggregate: WeeklyAggregateFacts;
    let plan: WeeklyExpressionPlan;
    try {
      aggregate = WeeklyAggregateFactsSchema.parse(
        intent.aggregateFactsPayload,
      );
      plan = WeeklyExpressionPlanSchema.parse(intent.expressionPlanPayload);
    } catch {
      return {
        reasonCode: "TERMINAL_WEEKLY_CONTRACT_INVALID",
        status: "REJECTED",
      };
    }
    if (
      aggregate.window_id !== intent.windowId ||
      aggregate.source_fingerprint !== intent.sourceFingerprint.toString("hex")
    ) {
      return {
        reasonCode: "TERMINAL_WEEKLY_BINDING_INVALID",
        status: "REJECTED",
      };
    }
    try {
      const manifest = createWeeklyGatewayRouteManifestV1();
      const frozenPlan = buildWeeklyGatewayFrozenPlanV1({ aggregate, plan });
      const invocation = buildWeeklyGatewayInvocationV1({
        acceptedAt: new Date(),
        frozenPlan,
        invocationId: commandRefStorageUuid(
          `c013:weekly-gateway-invocation:${intent.intentId}`,
        ),
        ownerIntentRef: intent.intentId,
        planRef: intent.snapshotId,
        preparedModelInput: buildWeeklyGatewayPreparedModelInputV1({
          aggregate,
          plan,
        }),
        routeManifest: manifest,
      });
      if (invocation.planFingerprint !== fingerprintGatewayJson(frozenPlan)) {
        return {
          reasonCode: "TERMINAL_WEEKLY_BINDING_INVALID",
          status: "REJECTED",
        };
      }
      return {
        aggregate,
        frozenPlan,
        invocation,
        manifest,
        plan,
        status: "FROZEN",
      };
    } catch {
      return {
        reasonCode: "TERMINAL_WEEKLY_BINDING_INVALID",
        status: "REJECTED",
      };
    }
  }

  async #readIntent(
    intentId: string,
    lock: boolean,
  ): Promise<WeeklyIntentRow | undefined> {
    const client = await this.#pool.connect();
    try {
      return await readIntentRow(client, intentId, lock);
    } finally {
      client.release();
    }
  }

  async #readGuard(
    accountId: string,
    productDate: string,
  ): Promise<GuardSnapshot> {
    const client = await this.#pool.connect();
    try {
      return await readGuardRow(client, accountId, productDate);
    } finally {
      client.release();
    }
  }

  async #cancel(intentId: string, reasonCode: string): Promise<void> {
    await this.#transitionActiveIntent(intentId, "CANCELLED", reasonCode);
  }

  async #markTerminal(intentId: string, reasonCode: string): Promise<void> {
    await this.#transitionActiveIntent(intentId, "TERMINAL_FAILED", reasonCode);
  }

  async #transitionActiveIntent(
    intentId: string,
    state: "CANCELLED" | "TERMINAL_FAILED",
    reasonCode: string,
  ): Promise<void> {
    await this.#transaction(async (client) => {
      const observed = await readIntentRow(client, intentId, false);
      if (observed === undefined) {
        return;
      }
      await lockAccount(client, observed.accountId);
      const row = await readIntentRow(client, intentId, true);
      if (row === undefined) {
        return;
      }
      await client.query(
        `UPDATE daily_energy.app_weekly_summary_intent
            SET state=$2::daily_energy."GenerationState",
                revision=revision+1,"terminalReasonCode"=$3,
                "updatedAt"=clock_timestamp()
          WHERE id=$1::uuid AND revision=$4
            AND state IN ('RUNNING','RETRYABLE_FAILED')`,
        [intentId, state, boundedReason(reasonCode), row.intentRevision],
      );
    });
  }

  async #transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.#pool.connect();
    try {
      await client.query("BEGIN");
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  #assertOpen(): void {
    if (this.#closed) {
      throw new Error("WEEKLY_GATEWAY_RUNTIME_CLOSED");
    }
  }
}

interface FrozenWeeklyInvocation {
  readonly aggregate: WeeklyAggregateFacts;
  readonly frozenPlan: GatewayJsonObject;
  readonly invocation: GatewayInvocationV1;
  readonly manifest: ReturnType<typeof createWeeklyGatewayRouteManifestV1>;
  readonly plan: WeeklyExpressionPlan;
  readonly status: "FROZEN";
}

async function readIntentRow(
  client: Pick<PoolClient, "query">,
  intentId: string,
  lock: boolean,
): Promise<WeeklyIntentRow | undefined> {
  return (
    await client.query<WeeklyIntentRow>(
      `SELECT intent.id AS "intentId",intent.revision AS "intentRevision",
              intent.state::text AS state,
              intent."sourceFingerprint",weekly_window.id AS "windowId",
              weekly_window."accountId",
              weekly_window.revision AS "windowRevision",
              weekly_window."endProductDate"::text AS "windowEndDate",
              (weekly_window."endProductDate" - 6)::text AS "windowStartDate",
              weekly_window."currentSourceFingerprint",
              weekly_window."currentSummaryRef",
              snapshot.id AS "snapshotId",snapshot."aggregateFactsPayload",
              snapshot."expressionPlanPayload"
         FROM daily_energy.app_weekly_summary_intent intent
         JOIN daily_energy.app_weekly_window weekly_window
           ON weekly_window.id=intent."windowId"
         JOIN daily_energy.app_weekly_source_snapshot snapshot
           ON snapshot."windowId"=weekly_window.id
          AND snapshot."sourceFingerprint"=intent."sourceFingerprint"
        WHERE intent.id=$1::uuid${lock ? " FOR UPDATE OF intent,weekly_window" : ""}`,
      [intentId],
    )
  ).rows[0];
}

async function readGuardRow(
  client: Pick<PoolClient, "query">,
  accountId: string,
  productDate: string,
): Promise<GuardSnapshot> {
  const result = await client.query<{ readonly snapshot: unknown }>(
    `SELECT daily_energy.resolve_c013_weekly_guard(
       $1::uuid,$2::date,'necessary-consent-v1'
     ) AS snapshot`,
    [accountId, productDate],
  );
  const value = result.rows[0]?.snapshot;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("WEEKLY_GUARD_INVALID");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.status !== "string" ||
    typeof candidate.safety_epoch !== "string" ||
    typeof candidate.deletion_epoch !== "string" ||
    !/^(0|[1-9][0-9]*)$/u.test(candidate.safety_epoch) ||
    !/^(0|[1-9][0-9]*)$/u.test(candidate.deletion_epoch)
  ) {
    throw new Error("WEEKLY_GUARD_INVALID");
  }
  return {
    deletionEpoch: candidate.deletion_epoch,
    safetyEpoch: candidate.safety_epoch,
    status: candidate.status as GuardStatus,
  };
}

async function insertInvocationRow(
  client: Pick<PoolClient, "query">,
  input: {
    readonly frozen: FrozenWeeklyInvocation;
    readonly guard: GuardSnapshot;
    readonly intentId: string;
    readonly now: Date;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO daily_energy.runtime_gateway_invocation
      (id,workload,"weeklySummaryIntentId","planFingerprint",
       "promptPackageVersion","schemaVersion","templateVersion",
       "safetyBundleVersion","routeManifestVersion","routeFingerprint",
       "publishGuardSnapshot","deadlineAt","createdAt","retentionPolicyVersion",
       "retentionScope","retentionAnchorAt","expiresAt")
     VALUES ($1::uuid,'WEEKLY',$2::uuid,$3::bytea,$4,$5,$6,$7,$8,$9::bytea,
             $10::jsonb,$11::timestamptz,$12::timestamptz,$13,'RUNTIME',
             $12::timestamptz,$14::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      input.frozen.invocation.invocationId,
      input.intentId,
      Buffer.from(input.frozen.invocation.planFingerprint, "hex"),
      WEEKLY_PROMPT_VERSION,
      WEEKLY_GATEWAY_OUTPUT_SCHEMA_VERSION,
      WEEKLY_TEMPLATE_VERSION,
      WEEKLY_GATEWAY_SAFETY_POLICY_VERSION,
      input.frozen.invocation.routeManifestVersion,
      Buffer.from(input.frozen.invocation.routeManifestFingerprint, "hex"),
      stableWeeklyJson({
        deletion: input.guard.deletionEpoch,
        safety: input.guard.safetyEpoch,
      }),
      new Date(input.frozen.invocation.hardDeadlineAt),
      input.now,
      RETENTION_POLICY_VERSION,
      new Date(input.now.getTime() + RUNTIME_TTL_MS),
    ],
  );
}

async function cancelIntentRow(
  client: Pick<PoolClient, "query">,
  intent: WeeklyIntentRow,
  reasonCode: string,
): Promise<void> {
  await client.query(
    `UPDATE daily_energy.app_weekly_summary_intent
        SET state='CANCELLED',revision=revision+1,"terminalReasonCode"=$2,
            "updatedAt"=clock_timestamp()
      WHERE id=$1::uuid AND revision=$3
        AND state IN ('RUNNING','RETRYABLE_FAILED')`,
    [intent.intentId, boundedReason(reasonCode), intent.intentRevision],
  );
}

async function databaseNow(client: Pick<PoolClient, "query">): Promise<Date> {
  const row = (
    await client.query<{ readonly now: Date }>(
      `SELECT clock_timestamp() AS now`,
    )
  ).rows[0];
  if (row === undefined) {
    throw new Error("WEEKLY_CLOCK_UNAVAILABLE");
  }
  return row.now;
}

async function lockAccount(
  client: Pick<PoolClient, "query">,
  accountId: string,
): Promise<void> {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
    [accountId, ACCOUNT_GUARD_LOCK_SEED],
  );
}

/**
 * Narrows the Weekly publication guard onto the Gateway's live-guard contract.
 * Both sides mean the same thing: only ALLOWED may proceed, and an account that
 * is gone is never resumed by a retry.
 */
function gatewayGuardVerdict(guard: GuardSnapshot):
  | { readonly status: "ALLOWED" }
  | {
      readonly reasonCode:
        "OWNER_CANCELLED_OR_DELETED" | "SAFETY_OVERLAY_ACTIVE";
      readonly status: "BLOCKED";
    } {
  if (guard.status === "ALLOWED") {
    return { status: "ALLOWED" };
  }
  if (
    guard.status === "ACCOUNT_DELETED" ||
    guard.status === "ACCOUNT_DELETING"
  ) {
    return { reasonCode: "OWNER_CANCELLED_OR_DELETED", status: "BLOCKED" };
  }
  return { reasonCode: "SAFETY_OVERLAY_ACTIVE", status: "BLOCKED" };
}

function epochsMatch(
  epochs: Readonly<Record<string, string>>,
  guard: GuardSnapshot,
): boolean {
  return (
    Object.keys(epochs).every(
      (key) => key === "deletion" || key === "safety",
    ) &&
    (epochs.deletion === undefined ||
      epochs.deletion === guard.deletionEpoch) &&
    (epochs.safety === undefined || epochs.safety === guard.safetyEpoch)
  );
}

function boundedReason(reasonCode: string): string {
  return reasonCode.slice(0, REASON_CODE_LIMIT);
}
