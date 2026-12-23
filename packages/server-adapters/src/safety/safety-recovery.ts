import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";
import {
  SAFETY_RECOVERY_ACTION_VERSION,
  type SafetyRecoveryStartRequest,
  type SafetyRecoveryConfirmRequest,
} from "@daily-energy/shared-schemas";
import { SAFETY_INPUT_POLICY_VERSION } from "@daily-energy/server-core/safety";

import { commandRefStorageUuid } from "../commands/command-ref.js";

export const SAFETY_ACCOUNT_LOCK_SEED = 20_400;

export type SafetyRecoveryCommand =
  | { readonly step: "START"; readonly request: SafetyRecoveryStartRequest }
  | {
      readonly step: "CONFIRM";
      readonly request: SafetyRecoveryConfirmRequest;
    };

interface LockedState {
  readonly state: "ACTIVE" | "RECOVERY_PENDING" | "CLEAR";
  readonly revision: number;
  readonly guardEpoch: string;
  readonly policyVersion: string | null;
  readonly latestEventRevision: number | null;
  readonly accountState: string;
}

export type SafetyRecoveryStatus =
  "ACCEPTED" | "DUPLICATE" | "INVALID" | "CONFLICT";

export async function applySafetyRecovery(
  client: PoolClient,
  accountId: string,
  command: SafetyRecoveryCommand,
  now: Date,
  expectedEpoch?: string,
): Promise<SafetyRecoveryStatus> {
  const input = command.request;
  const confirm = command.step === "CONFIRM";
  if (input.recovery_action_version !== SAFETY_RECOVERY_ACTION_VERSION) {
    return "INVALID";
  }
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1::text,$2::bigint))",
    [accountId, SAFETY_ACCOUNT_LOCK_SEED],
  );
  const {
    rows: [state],
  } = await client.query<LockedState>(
    `SELECT s.state::text, s.revision, s."guardEpoch"::text,
            e."policyVersion", e."stateRevision" AS "latestEventRevision",
            a.state::text AS "accountState"
       FROM daily_energy.restricted_safety_state s
       JOIN daily_energy.app_user_account a ON a.id=s."accountId"
       LEFT JOIN daily_energy.restricted_safety_event e
         ON e.id=s."latestEventRef" AND e."accountId"=s."accountId"
        AND e."guardEpoch"=s."guardEpoch"
      WHERE s."accountId"=$1::uuid FOR UPDATE OF s`,
    [accountId],
  );
  if (
    state === undefined ||
    state.accountState === "DELETED" ||
    (expectedEpoch !== undefined &&
      (state.guardEpoch !== expectedEpoch || state.state === "CLEAR"))
  ) {
    return "INVALID";
  }
  const expectedRevision = input.expected_safety_revision;
  if (command.step === "CONFIRM") {
    const start = await client.query(
      `SELECT id FROM daily_energy.restricted_recovery_command_receipt
        WHERE "accountId"=$1::uuid AND "expectedStateRevision"=$2
          AND "intentCode"='START' AND "outcomeCode"='ACCEPTED'
          AND ("expiresAt" IS NULL OR "expiresAt">$3) AND id::text=$4`,
      [accountId, expectedRevision - 1, now, command.request.recovery_ref],
    );
    if (start.rowCount !== 1) {
      return "INVALID";
    }
  }
  const commandRef = commandRefStorageUuid(input.command_ref);
  const {
    rows: [receipt],
  } = await client.query<{ expectedStateRevision: number; intentCode: string }>(
    `SELECT "expectedStateRevision","intentCode"
       FROM daily_energy.restricted_recovery_command_receipt
      WHERE "accountId"=$1::uuid AND "commandRef"=$2::uuid`,
    [accountId, commandRef],
  );
  if (receipt !== undefined) {
    return receipt.expectedStateRevision === expectedRevision &&
      receipt.intentCode === command.step
      ? "DUPLICATE"
      : "CONFLICT";
  }
  if (
    state.revision !== expectedRevision ||
    state.state !== (confirm ? "RECOVERY_PENDING" : "ACTIVE") ||
    state.policyVersion !== SAFETY_INPUT_POLICY_VERSION ||
    state.latestEventRevision !== expectedRevision - Number(confirm)
  ) {
    return "INVALID";
  }
  await client.query(
    `INSERT INTO daily_energy.restricted_recovery_command_receipt
      (id,"accountId","expectedStateRevision","commandRef","intentCode","outcomeCode",
       "createdAt","retentionPolicyVersion","retentionScope","retentionAnchorAt")
     VALUES ($1,$2,$3,$4,$5,'ACCEPTED',$6,'retention-policy-v1','SAFETY',$6)`,
    [randomUUID(), accountId, expectedRevision, commandRef, command.step, now],
  );
  await client.query(
    `UPDATE daily_energy.restricted_safety_state
        SET state=$2::daily_energy."SafetyStatus", revision=revision+1,
            "guardEpoch"="guardEpoch"+CASE WHEN $3::boolean THEN 1 ELSE 0 END,
            "latestEventRef"=CASE WHEN $3 THEN NULL ELSE "latestEventRef" END,
            "responsePlanRef"=CASE WHEN $3 THEN NULL ELSE "responsePlanRef" END,
            "updatedAt"=$4
      WHERE "accountId"=$1::uuid AND revision=$5`,
    [
      accountId,
      confirm ? "CLEAR" : "RECOVERY_PENDING",
      confirm,
      now,
      expectedRevision,
    ],
  );
  return "ACCEPTED";
}
