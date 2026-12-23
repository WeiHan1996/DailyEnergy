import { createHash, randomUUID } from "node:crypto";

import { Pool, type PoolClient } from "pg";

import { parseSafetyRiskCategories } from "@daily-energy/server-core/safety";
import {
  CommandRefSchema,
  VersionTokenSchema,
  type SafetyOverlayView,
  type SafetyView,
} from "@daily-energy/shared-schemas";

import { commandRefStorageUuid } from "../commands/command-ref.js";
import { createClosedDatabaseFactory } from "../db/internal/create-closed-database-factory.js";
import { prismaRuntime } from "../db/internal/prisma-runtime.js";
import {
  fixedSafetyView,
  resolveStoredFixedSafetyResponse,
  selectFixedSafetyResponse,
} from "./safety-fixed-response.js";
import {
  applySafetyRecovery,
  SAFETY_ACCOUNT_LOCK_SEED,
  type SafetyRecoveryCommand,
  type SafetyRecoveryStatus,
} from "./safety-recovery.js";
import {
  readSafetyResourceRegistry,
  resolveSafetyResources,
  selectSafetyResourceViews,
  type SafetyResourceCatalogEntry,
  type SafetyResourceLookup,
  type SafetyResourceLookupResult,
  type SafetyResourceSnapshotVerifier,
} from "./safety-resource-registry.js";

const RETENTION_POLICY_VERSION = "retention-policy-v1";
const RUNTIME_TTL_MS = 30 * 24 * 60 * 60_000;
const RESOURCE_REGISTRY_VERSION = "safety-resources-cn-v1";
const RESOURCE_POOL_TIMEOUT_MS = 500;

export type EveningSafetyActivationResult =
  | {
      readonly status: "ACCEPTED" | "DUPLICATE";
      readonly view: SafetyOverlayView;
    }
  | { readonly status: "IDEMPOTENCY_CONFLICT" };

export interface SafetyCurrentSnapshot {
  readonly accountState: "ACTIVE" | "RESTRICTED" | "DELETING";
  readonly epoch: string;
  readonly view: SafetyView;
}

export interface SafetyRecoveryStore {
  currentSafety(
    accountId: string,
    now: Date,
    expectedEpoch?: string,
  ): Promise<SafetyCurrentSnapshot | undefined>;
  applyRecovery(
    accountId: string,
    command: SafetyRecoveryCommand,
    now: Date,
    expectedEpoch?: string,
  ): Promise<SafetyRecoveryStatus>;
}

export interface EveningSafetyActivationStore {
  activate(input: {
    readonly accountId: string;
    readonly categoryCodes: readonly string[];
    readonly classifierVersion?: string;
    readonly commandRef: string;
    readonly irreversibleFingerprint: Buffer;
    readonly now: Date;
    readonly policyVersion: string;
    readonly ruleVersion: string;
    readonly surfaceCode:
      "ONB-001" | "SET-002" | "EVE-001" | "MEM-002" | "SET-005";
  }): Promise<EveningSafetyActivationResult>;
  close(): Promise<void>;
}

export interface PostgresEveningSafetyStoreConfig {
  readonly applicationName: string;
  readonly connectionLimit?: number;
  readonly connectionString: string;
  readonly expectedDatabaseRole: string;
  /** Explicit opt-in for synthetic fixtures exercising the S-15 candidate. */
  readonly fixedResponseMode?: "SYNTHETIC_CANDIDATE";
  /** Supply only from the synthetic Safety deployment composition. */
  readonly syntheticResources?: Omit<SafetyResourceLookup, "now"> & {
    readonly verifier?: SafetyResourceSnapshotVerifier;
  };
}

interface SafetyRow {
  readonly guardEpoch: string;
  readonly latestEventRef: string | null;
  readonly responsePlanRef: string | null;
  readonly revision: number;
  readonly safetyStateId: string;
  readonly state: "ACTIVE" | "CLEAR" | "RECOVERY_PENDING";
  readonly updatedAt: Date;
}

interface DecisionRow {
  readonly irreversibleFingerprint: Buffer;
}

interface FixedSafetyViewRow {
  readonly state: SafetyRow["state"];
  readonly revision: number;
  readonly updatedAt: Date;
  readonly blockIds: readonly string[] | null;
  readonly categoryCodes: readonly string[] | null;
  readonly eventResponseVersion: string | null;
  readonly planResponseVersion: string | null;
  readonly fallbackCode: string | null;
  readonly registryVersion: string | null;
  readonly regionCode: string | null;
  readonly resourceEntryRefs: unknown;
  readonly recoveryRef: string | null;
}

export class PostgresEveningSafetyStore implements EveningSafetyActivationStore {
  readonly #pool: Pool;
  readonly #resourcePool: Pool | undefined;
  readonly #fixedResponseMode: PostgresEveningSafetyStoreConfig["fixedResponseMode"];
  readonly #syntheticResources: PostgresEveningSafetyStoreConfig["syntheticResources"];
  #closed = false;

  private constructor(pool: Pool, config: PostgresEveningSafetyStoreConfig) {
    this.#pool = pool;
    this.#fixedResponseMode = config.fixedResponseMode;
    this.#syntheticResources =
      config.fixedResponseMode === "SYNTHETIC_CANDIDATE"
        ? config.syntheticResources
        : undefined;
    this.#resourcePool =
      this.#syntheticResources === undefined
        ? undefined
        : new Pool({
            application_name: `${config.applicationName}:resource-read`,
            connectionString: config.connectionString,
            connectionTimeoutMillis: RESOURCE_POOL_TIMEOUT_MS,
            max: 1,
            statement_timeout: RESOURCE_POOL_TIMEOUT_MS,
          });
  }

  public static async connect(
    config: PostgresEveningSafetyStoreConfig,
  ): Promise<PostgresEveningSafetyStore> {
    const roleProbe = createClosedDatabaseFactory(
      {
        databaseRole: config.expectedDatabaseRole,
        defaultConnectionLimit: 1,
        profile: "api-restricted",
      },
      prismaRuntime,
    );
    const verified = await roleProbe.connect({
      applicationName: `${config.applicationName}:role-probe`,
      connectionLimit: 1,
      connectionString: config.connectionString,
    });
    await verified.disconnect();
    const pool = new Pool({
      application_name: config.applicationName,
      connectionString: config.connectionString,
      max: config.connectionLimit ?? 2,
    });
    try {
      await assertRole(pool, config.expectedDatabaseRole);
      return new PostgresEveningSafetyStore(pool, config);
    } catch (error) {
      await pool.end();
      throw error;
    }
  }

  public async activate(input: {
    readonly accountId: string;
    readonly categoryCodes: readonly string[];
    readonly classifierVersion?: string;
    readonly commandRef: string;
    readonly irreversibleFingerprint: Buffer;
    readonly now: Date;
    readonly policyVersion: string;
    readonly ruleVersion: string;
    readonly surfaceCode:
      "ONB-001" | "SET-002" | "EVE-001" | "MEM-002" | "SET-005";
  }): Promise<EveningSafetyActivationResult> {
    const categories = parseSafetyRiskCategories(input.categoryCodes);
    if (!categories?.length) {
      throw new Error("EVENING_SAFETY_CATEGORY_INVALID");
    }
    if (
      !CommandRefSchema.safeParse(input.commandRef).success ||
      !VersionTokenSchema.safeParse(input.policyVersion).success ||
      !VersionTokenSchema.safeParse(input.ruleVersion).success ||
      (input.classifierVersion !== undefined &&
        !VersionTokenSchema.safeParse(input.classifierVersion).success) ||
      !Buffer.isBuffer(input.irreversibleFingerprint) ||
      input.irreversibleFingerprint.length !== 32 ||
      !["ONB-001", "SET-002", "EVE-001", "MEM-002", "SET-005"].includes(
        input.surfaceCode,
      ) ||
      !Number.isFinite(input.now.getTime())
    ) {
      throw new Error("EVENING_SAFETY_EVIDENCE_INVALID");
    }
    const response = selectFixedSafetyResponse(
      categories,
      this.#fixedResponseMode,
    );
    const resourceConfig = this.#syntheticResources;
    const catalog =
      resourceConfig === undefined || this.#resourcePool === undefined
        ? []
        : (
            await resolveSafetyResources(
              this.#resourcePool,
              { ...resourceConfig, now: input.now },
              resourceConfig.verifier,
            )
          ).entries;
    const resources = selectSafetyResourceViews(catalog, categories);
    return this.#transaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
        [input.accountId, SAFETY_ACCOUNT_LOCK_SEED],
      );
      const account = await client.query<{ readonly state: string }>(
        `SELECT state::text AS state
           FROM daily_energy.app_user_account
          WHERE id=$1::uuid`,
        [input.accountId],
      );
      if (account.rows[0]?.state !== "ACTIVE") {
        throw new Error("EVENING_SAFETY_ACCOUNT_NOT_ACTIVE");
      }
      const commandRef = commandRefStorageUuid(input.commandRef);
      const existingDecision = (
        await client.query<DecisionRow>(
          `SELECT "irreversibleFingerprint"
             FROM daily_energy.restricted_safety_decision
            WHERE "accountId"=$1::uuid AND "surfaceCode"=$2
              AND "commandRef"=$3::uuid`,
          [input.accountId, input.surfaceCode, commandRef],
        )
      ).rows[0];
      if (existingDecision !== undefined) {
        if (
          !existingDecision.irreversibleFingerprint.equals(
            input.irreversibleFingerprint,
          )
        ) {
          return { status: "IDEMPOTENCY_CONFLICT" };
        }
        return {
          status: "DUPLICATE",
          view: await readSafetyView(
            client,
            input.accountId,
            this.#fixedResponseMode,
            resourceConfig,
            catalog,
          ),
        };
      }
      const current = (
        await client.query<SafetyRow>(
          `SELECT id AS "safetyStateId",state::text AS state,revision,
                  "guardEpoch"::text AS "guardEpoch","latestEventRef",
                  "responsePlanRef","updatedAt"
             FROM daily_energy.restricted_safety_state
            WHERE "accountId"=$1::uuid FOR UPDATE`,
          [input.accountId],
        )
      ).rows[0];
      const revision = (current?.revision ?? 0) + 1;
      const guardEpoch = BigInt(current?.guardEpoch ?? "0") + 1n;
      const stateId = current?.safetyStateId ?? randomUUID();
      const eventId = randomUUID();
      const planId = randomUUID();
      await client.query(
        `INSERT INTO daily_energy.restricted_safety_decision
          (id,"accountId","surfaceCode","commandRef",level,"categoryCodes",
           "policyVersion","ruleVersion","classifierVersion",
           "irreversibleFingerprint","createdAt","retentionPolicyVersion",
           "retentionScope","retentionAnchorAt")
         VALUES (gen_random_uuid(),$1::uuid,$2,$3::uuid,'HIGH_RISK',
                 $4::text[],$5,$6,$7,$8,$9::timestamptz,$10,'SAFETY',
                 $9::timestamptz)`,
        [
          input.accountId,
          input.surfaceCode,
          commandRef,
          categories,
          input.policyVersion,
          input.ruleVersion,
          input.classifierVersion ?? null,
          input.irreversibleFingerprint,
          input.now,
          RETENTION_POLICY_VERSION,
        ],
      );
      await client.query(
        `INSERT INTO daily_energy.restricted_safety_event
          (id,"accountId","stateRevision","guardEpoch","surfaceCode",
           "decisionLevel","categoryCodes","policyVersion","ruleVersion",
           "classifierVersion","responseVersion","resourceRegistryVersion",
           "createdAt","retentionPolicyVersion","retentionScope",
           "retentionAnchorAt")
         VALUES ($1::uuid,$2::uuid,$3,$4::bigint,$5,'HIGH_RISK',$6::text[],
                 $7,$8,$9,$10,$11,$12::timestamptz,$13,'SAFETY',$12::timestamptz)`,
        [
          eventId,
          input.accountId,
          revision,
          guardEpoch.toString(),
          input.surfaceCode,
          categories,
          input.policyVersion,
          input.ruleVersion,
          input.classifierVersion ?? null,
          response.version,
          resourceConfig?.registryVersion ?? RESOURCE_REGISTRY_VERSION,
          input.now,
          RETENTION_POLICY_VERSION,
        ],
      );
      await client.query(
        `INSERT INTO daily_energy.restricted_safety_response_plan
          (id,"accountId","stateRevision","blockIds","resourceEntryRefs",
           "localeCode","regionCode","fallbackCode","viewVersion","createdAt",
           "retentionPolicyVersion","retentionScope","retentionAnchorAt")
         VALUES ($1::uuid,$2::uuid,$3,$4::text[],$9::jsonb,'zh-CN',$10,
                 $5,$6,$7::timestamptz,$8,'SAFETY',$7::timestamptz)`,
        [
          planId,
          input.accountId,
          revision,
          response.blocks.map((block) => block.block_id),
          response.fallbackCode,
          response.version,
          input.now,
          RETENTION_POLICY_VERSION,
          JSON.stringify(
            [...resources.emergency, ...resources.support].map(
              ({ resource_ref }) => resource_ref,
            ),
          ),
          resourceConfig?.marketRegion ?? "CN",
        ],
      );
      if (current === undefined) {
        await client.query(
          `INSERT INTO daily_energy.restricted_safety_state
            (id,"accountId",state,revision,"guardEpoch","latestEventRef",
             "responsePlanRef","updatedAt","retentionPolicyVersion",
             "retentionScope","retentionAnchorAt")
           VALUES ($1::uuid,$2::uuid,'ACTIVE',$3,$4::bigint,$5::uuid,$6::uuid,
                   $7::timestamptz,$8,'SAFETY',$7::timestamptz)`,
          [
            stateId,
            input.accountId,
            revision,
            guardEpoch.toString(),
            eventId,
            planId,
            input.now,
            RETENTION_POLICY_VERSION,
          ],
        );
      } else {
        await client.query(
          `UPDATE daily_energy.restricted_safety_state
              SET state='ACTIVE',revision=$2,"guardEpoch"=$3::bigint,
                  "latestEventRef"=$4::uuid,"responsePlanRef"=$5::uuid,
                  "updatedAt"=$6::timestamptz
            WHERE id=$1::uuid AND revision=$7`,
          [
            stateId,
            revision,
            guardEpoch.toString(),
            eventId,
            planId,
            input.now,
            current.revision,
          ],
        );
      }
      await insertOutbox(client, {
        eventId,
        guardEpoch,
        now: input.now,
        revision,
        stateId,
      });
      return {
        status: "ACCEPTED",
        view: fixedSafetyView(
          response,
          "ACTIVE",
          revision,
          input.now,
          resources,
        ),
      };
    });
  }

  public async currentSafety(
    accountId: string,
    now: Date,
    expectedEpoch?: string,
  ): Promise<SafetyCurrentSnapshot | undefined> {
    const config = this.#syntheticResources;
    const catalog =
      config === undefined || this.#resourcePool === undefined
        ? []
        : (
            await resolveSafetyResources(
              this.#resourcePool,
              { ...config, now },
              config.verifier,
            )
          ).entries;
    return this.#transaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
        [accountId, SAFETY_ACCOUNT_LOCK_SEED],
      );
      const {
        rows: [row],
      } = await client.query<{
        accountState: SafetyCurrentSnapshot["accountState"] | "DELETED";
        state: SafetyRow["state"] | null;
        revision: number | null;
        epoch: string | null;
        updatedAt: Date | null;
      }>(
        `SELECT a.state::text AS "accountState",s.state::text,s.revision,
                s."guardEpoch"::text AS epoch,s."updatedAt"
           FROM daily_energy.app_user_account a
           LEFT JOIN daily_energy.restricted_safety_state s ON s."accountId"=a.id
          WHERE a.id=$1::uuid`,
        [accountId],
      );
      if (
        row === undefined ||
        row.accountState === "DELETED" ||
        (expectedEpoch !== undefined &&
          (row.epoch !== expectedEpoch || row.state === "CLEAR"))
      ) {
        return undefined;
      }
      const view: SafetyView =
        row.state === "ACTIVE" || row.state === "RECOVERY_PENDING"
          ? await readSafetyView(
              client,
              accountId,
              this.#fixedResponseMode,
              config,
              catalog,
            )
          : {
              state: "CLEAR",
              revision: row.revision ?? 0,
              updated_at: (row.updatedAt ?? now).toISOString(),
            };
      return { accountState: row.accountState, epoch: row.epoch ?? "0", view };
    });
  }

  public applyRecovery(
    accountId: string,
    command: SafetyRecoveryCommand,
    now: Date,
    expectedEpoch?: string,
  ): Promise<SafetyRecoveryStatus> {
    return this.#transaction((client) =>
      applySafetyRecovery(client, accountId, command, now, expectedEpoch),
    );
  }

  public async close(): Promise<void> {
    if (!this.#closed) {
      this.#closed = true;
      await Promise.all([this.#pool.end(), this.#resourcePool?.end()]);
    }
  }

  public listSafetyResources(
    input: SafetyResourceLookup,
  ): Promise<SafetyResourceLookupResult> {
    return readSafetyResourceRegistry(this.#pool, input);
  }

  async #transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    if (this.#closed) {
      throw new Error("EVENING_SAFETY_STORE_CLOSED");
    }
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
}

async function readSafetyView(
  client: PoolClient,
  accountId: string,
  mode: PostgresEveningSafetyStoreConfig["fixedResponseMode"],
  resourceConfig: PostgresEveningSafetyStoreConfig["syntheticResources"],
  catalog: readonly SafetyResourceCatalogEntry[],
): Promise<SafetyOverlayView> {
  const row = (
    await client.query<FixedSafetyViewRow>(
      `SELECT s.state::text AS state,s.revision,s."updatedAt",
              e."categoryCodes",e."responseVersion" AS "eventResponseVersion",
              e."resourceRegistryVersion" AS "registryVersion",
              p."blockIds",p."viewVersion" AS "planResponseVersion",p."fallbackCode",
              p."regionCode",p."resourceEntryRefs",r.id::text AS "recoveryRef"
         FROM daily_energy.restricted_safety_state s
         LEFT JOIN daily_energy.restricted_safety_event e
           ON e.id=s."latestEventRef" AND e."accountId"=s."accountId"
          AND e."stateRevision"=s.revision - CASE WHEN s.state='RECOVERY_PENDING' THEN 1 ELSE 0 END
         LEFT JOIN daily_energy.restricted_safety_response_plan p
           ON p.id=s."responsePlanRef" AND p."accountId"=s."accountId"
          AND p."stateRevision"=e."stateRevision"
          AND p."localeCode"='zh-CN'
         LEFT JOIN daily_energy.restricted_recovery_command_receipt r
           ON r."accountId"=s."accountId" AND s.state='RECOVERY_PENDING'
          AND r."expectedStateRevision"=s.revision-1 AND r."intentCode"='START' AND r."outcomeCode"='ACCEPTED'
        WHERE s."accountId"=$1::uuid`,
      [accountId],
    )
  ).rows[0];
  if (row === undefined || row.state === "CLEAR") {
    throw new Error("EVENING_SAFETY_STATE_MISSING");
  }
  const refs = row.resourceEntryRefs;
  const available =
    resourceConfig !== undefined &&
    row.registryVersion === resourceConfig.registryVersion &&
    row.regionCode === resourceConfig.marketRegion &&
    Array.isArray(refs) &&
    refs.length <= 16 &&
    refs.every((ref: unknown) => typeof ref === "string")
      ? catalog.filter(({ resourceRef }) => refs.includes(resourceRef))
      : [];
  const view = fixedSafetyView(
    resolveStoredFixedSafetyResponse(row, mode),
    row.state,
    row.revision,
    row.updatedAt,
    selectSafetyResourceViews(available, row.categoryCodes ?? []),
  );
  return row.recoveryRef === null
    ? view
    : { ...view, recovery_ref: row.recoveryRef };
}

async function insertOutbox(
  client: PoolClient,
  input: {
    readonly eventId: string;
    readonly guardEpoch: bigint;
    readonly now: Date;
    readonly revision: number;
    readonly stateId: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO daily_energy.runtime_outbox_event
      (id,"aggregateType","aggregateRef","aggregateRevision","eventType",
       "eventVersion","idempotencyKey","allowlistedPayload","guardEpochs",
       state,"availableAt","attemptCount","createdAt","retentionPolicyVersion",
       "retentionScope","retentionAnchorAt","expiresAt")
     VALUES (gen_random_uuid(),'SafetyState',$1::uuid,$2,'SafetyActivated','v1',
             $3,'{}'::jsonb,$4::jsonb,'PENDING',$5::timestamptz,0,$5::timestamptz,
             $6,'RUNTIME',$5::timestamptz,$7::timestamptz)`,
    [
      input.stateId,
      input.revision,
      createHash("sha256")
        .update(`c012:SafetyActivated:${input.eventId}`, "utf8")
        .digest(),
      JSON.stringify({ safety: input.guardEpoch.toString() }),
      input.now,
      RETENTION_POLICY_VERSION,
      new Date(input.now.getTime() + RUNTIME_TTL_MS),
    ],
  );
}

async function assertRole(pool: Pool, expectedRole: string): Promise<void> {
  const row = (
    await pool.query<{
      currentUser: string;
      expectedMember: boolean;
      sessionUser: string;
    }>(
      `SELECT current_user AS "currentUser",session_user AS "sessionUser",
              pg_has_role(current_user,$1,'MEMBER') AS "expectedMember"`,
      [expectedRole],
    )
  ).rows[0];
  if (!row || row.currentUser !== row.sessionUser || !row.expectedMember) {
    throw new Error("EVENING_SAFETY_DB_ROLE_MISMATCH");
  }
}
