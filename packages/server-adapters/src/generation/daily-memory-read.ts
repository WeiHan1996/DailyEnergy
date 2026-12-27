import { createHash, timingSafeEqual } from "node:crypto";

import type { PoolClient } from "pg";

import { projectClientDailyContentViewV1 } from "@daily-energy/server-core/content-publication";
import { resolveDailyMemoryStateResponseV2 } from "@daily-energy/server-core/memory";
import {
  ClientDailyContentViewSchema,
  type ClientDailyContentView,
  type PublishedDailyResult,
} from "@daily-energy/shared-schemas";

import { CURRENT_NECESSARY_CONSENT_NOTICE_VERSION } from "../consent-profile/postgres-consent-profile-store.js";

export type RevealDailyMemoryFragment = (input: {
  readonly ciphertext: Buffer;
  readonly keyVersion: string;
}) => string;

interface MemorySlotRow {
  readonly fallbackPayload: { readonly text?: unknown } | null;
  readonly fallbackFingerprint: Buffer | null;
  readonly payloadCiphertext: Buffer | null;
  readonly payloadKeyVersion: string | null;
  readonly payloadFingerprint: Buffer | null;
}

export async function readDailyMemoryView(
  client: PoolClient,
  result: PublishedDailyResult,
  currentProductDate: string | undefined,
  reveal: RevealDailyMemoryFragment | undefined,
): Promise<ClientDailyContentView | undefined> {
  if (currentProductDate === undefined || result.schema_version !== "2.0.0") {
    return undefined;
  }
  const identity = result.identity;
  const slot = (
    await client.query<MemorySlotRow>(
      "SELECT * FROM daily_energy.read_daily_memory_slot($1, $2, $3, $4, $5, $6)",
      [
        identity.user_ref,
        identity.result_id,
        identity.product_date,
        currentProductDate,
        CURRENT_NECESSARY_CONSENT_NOTICE_VERSION,
        reveal !== undefined,
      ],
    )
  ).rows[0];
  const fallback = slot?.fallbackPayload?.text;
  if (
    slot === undefined ||
    typeof fallback !== "string" ||
    Object.keys(slot.fallbackPayload ?? {}).length !== 1 ||
    !matchesFingerprint(fallback, slot.fallbackFingerprint)
  ) {
    return undefined;
  }

  let safeView: ClientDailyContentView;
  try {
    const resolution = resolveDailyMemoryStateResponseV2({
      dependencyValid: false,
      fallbackStateResponse: fallback,
    });
    // The storage schema is v2. The public Today/History wire schema is v1.
    safeView = projectClientDailyContentViewV1({
      ...result,
      schema_version: "1.0.0",
      expression: {
        ...result.expression,
        state_response: resolution.stateResponse,
      },
    });
  } catch {
    return undefined;
  }

  if (!reveal || !slot.payloadCiphertext || !slot.payloadKeyVersion) {
    return safeView;
  }
  try {
    const text = reveal({
      ciphertext: slot.payloadCiphertext,
      keyVersion: slot.payloadKeyVersion,
    });
    if (!matchesFingerprint(text, slot.payloadFingerprint)) {
      return safeView;
    }
    const resolution = resolveDailyMemoryStateResponseV2({
      dependencyValid: true,
      personalizedStateResponse: text,
      fallbackStateResponse: fallback,
    });
    return ClientDailyContentViewSchema.parse({
      ...safeView,
      state_response: resolution.stateResponse,
    });
  } catch {
    return safeView;
  }
}

function matchesFingerprint(value: string, expected: Buffer | null): boolean {
  return (
    expected?.length === 32 &&
    timingSafeEqual(
      createHash("sha256").update(value, "utf8").digest(),
      expected,
    )
  );
}
