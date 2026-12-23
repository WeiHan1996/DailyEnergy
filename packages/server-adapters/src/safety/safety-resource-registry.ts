import { createHash, createPublicKey, verify } from "node:crypto";

import type { Pool } from "pg";
import * as z from "zod";

import {
  parseSafetyRiskCategories,
  type SafetyRiskCategory,
} from "@daily-energy/server-core/safety";
import {
  OpaqueIdSchema,
  Rfc3339TimestampSchema,
  VersionTokenSchema,
  type SafetyOverlayView,
} from "@daily-energy/shared-schemas";

const MAX_ENTRIES = 32;
const MAX_SNAPSHOT_BYTES = 64 * 1024;
const MAX_BLOCK_RESOURCES = 8;
const RESOURCE_LOOKUP_TIMEOUT_MS = 500;
const regionCode = /^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/u;
const resourcePayload = z.strictObject({
  availability_note_id: VersionTokenSchema.optional(),
  categories: z.array(z.string()).min(1).max(4),
  contact_method: z.enum(["TEL", "HTTPS", "SYSTEM_ACTION"]),
  contact_value: z.string().min(1).max(512),
  display_name: z.string().min(1).max(80),
  emergency_priority: z.int().nonnegative().max(100),
  kind: z.enum([
    "POLICE",
    "MEDICAL_EMERGENCY",
    "PSYCHOLOGICAL_SUPPORT",
    "OTHER_REVIEWED",
  ]),
  review_due_at: Rfc3339TimestampSchema,
  reviewed_at: Rfc3339TimestampSchema,
  rollback_registry_version: VersionTokenSchema,
  source_checked_at: Rfc3339TimestampSchema,
  source_publisher: z.string().min(1).max(160),
  source_url: z.string().max(512),
});

export interface SafetyResourceLookup {
  readonly registryVersion: string;
  readonly marketRegion: string;
  readonly locale: "zh-CN";
  readonly now: Date;
  readonly allowedHttpsHosts: readonly string[];
  readonly allowedSystemActions: readonly string[];
}

export interface SafetyResourceCatalogEntry {
  readonly resourceRef: string;
  readonly categories: readonly SafetyRiskCategory[];
  readonly kind: z.infer<typeof resourcePayload>["kind"];
  readonly contactMethod: z.infer<typeof resourcePayload>["contact_method"];
  readonly contactValue: string;
  readonly displayName: string;
  readonly priority: number;
  readonly availabilityNoteId?: string;
}

export type SafetyResourceLookupResult =
  | { readonly status: "UNAVAILABLE" }
  | {
      readonly status: "AVAILABLE";
      readonly entries: readonly SafetyResourceCatalogEntry[];
      readonly excludedCount: number;
    };

export interface SignedSafetyResourceSnapshot {
  readonly signedPayload: Uint8Array;
  readonly signature: Uint8Array;
}

export interface SafetyResourceSnapshotVerifier {
  readonly publicKeyPem: string;
  readonly snapshot: SignedSafetyResourceSnapshot;
}

export interface ResolvedSafetyResources {
  readonly outcome: "PRIMARY" | "FALLBACK" | "GENERIC" | "FAILED";
  readonly entries: readonly SafetyResourceCatalogEntry[];
}

interface ResourceRow {
  readonly id: string;
  readonly payload: unknown;
  readonly payloadText: string;
  readonly fingerprint: Buffer;
}

function singleLine(value: string): boolean {
  return (
    value.length > 0 &&
    value === value.trim() &&
    !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(value)
  );
}

function httpsUrl(value: string): URL | undefined {
  if (!singleLine(value)) {
    return undefined;
  }
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password
    ? url
    : undefined;
}

function projectResource(
  resourceRef: string,
  payload: unknown,
  input: SafetyResourceLookup,
): SafetyResourceCatalogEntry | undefined {
  const decoded = resourcePayload.safeParse(payload);
  if (!decoded.success || !OpaqueIdSchema.safeParse(resourceRef).success) {
    return undefined;
  }
  const entry = decoded.data;
  const categories = parseSafetyRiskCategories(entry.categories);
  const now = input.now.getTime();
  const reviewedAt = Date.parse(entry.reviewed_at);
  if (
    !categories?.length ||
    !singleLine(entry.display_name) ||
    !singleLine(entry.contact_value) ||
    !httpsUrl(entry.source_url) ||
    Date.parse(entry.source_checked_at) > reviewedAt ||
    reviewedAt > now ||
    now >= Date.parse(entry.review_due_at) ||
    entry.rollback_registry_version === input.registryVersion
  ) {
    return undefined;
  }
  switch (entry.contact_method) {
    case "TEL":
      if (!/^\+?[0-9]{3,20}$/u.test(entry.contact_value)) {
        return undefined;
      }
      break;
    case "HTTPS": {
      const target = httpsUrl(entry.contact_value);
      if (!target || !input.allowedHttpsHosts.includes(target.host)) {
        return undefined;
      }
      break;
    }
    case "SYSTEM_ACTION":
      if (!input.allowedSystemActions.includes(entry.contact_value)) {
        return undefined;
      }
      break;
  }
  return Object.freeze({
    resourceRef,
    categories,
    kind: entry.kind,
    contactMethod: entry.contact_method,
    contactValue: entry.contact_value,
    displayName: entry.display_name,
    priority: entry.emergency_priority,
    ...(entry.availability_note_id === undefined
      ? {}
      : { availabilityNoteId: entry.availability_note_id }),
  });
}

function validLookup(input: SafetyResourceLookup): boolean {
  return (
    VersionTokenSchema.safeParse(input.registryVersion).success &&
    regionCode.test(input.marketRegion) &&
    input.locale === "zh-CN" &&
    Number.isFinite(input.now.getTime())
  );
}

export async function readSafetyResourceRegistry(
  pool: Pick<Pool, "query">,
  input: SafetyResourceLookup,
): Promise<SafetyResourceLookupResult> {
  if (!validLookup(input)) {
    return { status: "UNAVAILABLE" };
  }
  try {
    const { rows } = await pool.query<ResourceRow>(
      `SELECT id,"contentPayload" AS payload,"contentPayload"::text AS "payloadText",
              "contentFingerprint" AS fingerprint
         FROM daily_energy.system_safety_resource_entry
        WHERE "registryVersion"=$1 AND "regionCode"=$2 AND "localeCode"=$3
          AND state='ACTIVE'
        ORDER BY "entryCode" LIMIT $4`,
      [
        input.registryVersion,
        input.marketRegion,
        input.locale,
        MAX_ENTRIES + 1,
      ],
    );
    if (rows.length > MAX_ENTRIES) {
      return { status: "AVAILABLE", entries: [], excludedCount: rows.length };
    }
    const entries = rows.flatMap((row) =>
      row.fingerprint.equals(
        createHash("sha256").update(row.payloadText).digest(),
      )
        ? (projectResource(row.id, row.payload, input) ?? [])
        : [],
    );
    entries.sort((left, right) => left.priority - right.priority);
    return {
      status: "AVAILABLE",
      entries: Object.freeze(entries),
      excludedCount: rows.length - entries.length,
    };
  } catch {
    return { status: "UNAVAILABLE" };
  }
}

const snapshotSchema = z.strictObject({
  registry_version: VersionTokenSchema,
  market_region: z.string().regex(regionCode),
  locale: z.literal("zh-CN"),
  expires_at: Rfc3339TimestampSchema,
  entries: z
    .array(
      z.strictObject({
        resource_ref: OpaqueIdSchema,
        payload: resourcePayload,
      }),
    )
    .min(1)
    .max(MAX_ENTRIES),
});

function snapshotEntries(
  verifier: SafetyResourceSnapshotVerifier,
  input: SafetyResourceLookup,
): readonly SafetyResourceCatalogEntry[] | undefined {
  const { signedPayload, signature } = verifier.snapshot;
  if (
    signedPayload.byteLength === 0 ||
    signedPayload.byteLength > MAX_SNAPSHOT_BYTES ||
    signature.byteLength !== 64
  ) {
    return undefined;
  }
  try {
    const key = createPublicKey(verifier.publicKeyPem);
    if (
      key.asymmetricKeyType !== "ed25519" ||
      !verify(null, signedPayload, key, signature)
    ) {
      return undefined;
    }
    const decoded = snapshotSchema.safeParse(
      JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(signedPayload),
      ) as unknown,
    );
    if (!decoded.success) {
      return undefined;
    }
    const snapshot = decoded.data;
    if (
      snapshot.registry_version !== input.registryVersion ||
      snapshot.market_region !== input.marketRegion ||
      snapshot.locale !== input.locale ||
      Date.parse(snapshot.expires_at) <= input.now.getTime() ||
      new Set(snapshot.entries.map(({ resource_ref }) => resource_ref)).size !==
        snapshot.entries.length
    ) {
      return undefined;
    }
    return snapshot.entries
      .flatMap(
        ({ resource_ref, payload }) =>
          projectResource(resource_ref, payload, input) ?? [],
      )
      .sort((left, right) => left.priority - right.priority);
  } catch {
    return undefined;
  }
}

export async function resolveSafetyResources(
  pool: Pick<Pool, "query">,
  input: SafetyResourceLookup,
  verifier?: SafetyResourceSnapshotVerifier,
): Promise<ResolvedSafetyResources> {
  if (!validLookup(input)) {
    return { outcome: "GENERIC", entries: [] };
  }
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const registry = await Promise.race([
    readSafetyResourceRegistry(pool, input),
    new Promise<SafetyResourceLookupResult>((resolve) => {
      timeout = setTimeout(
        () => resolve({ status: "UNAVAILABLE" }),
        RESOURCE_LOOKUP_TIMEOUT_MS,
      );
    }),
  ]).finally(() => clearTimeout(timeout));
  if (registry.status === "AVAILABLE") {
    return {
      outcome: registry.entries.length > 0 ? "PRIMARY" : "GENERIC",
      entries: registry.entries,
    };
  }
  // A reachable registry can explicitly disable entries. Only an unavailable
  // registry may fall back to the separately verified snapshot.
  const entries =
    verifier === undefined ? undefined : snapshotEntries(verifier, input);
  return entries?.length
    ? { outcome: "FALLBACK", entries }
    : { outcome: "FAILED", entries: [] };
}

type SafetyResourceView =
  SafetyOverlayView["blocks"][number]["resources"][number];

export interface SafetyResourceViews {
  readonly emergency: readonly SafetyResourceView[];
  readonly support: readonly SafetyResourceView[];
}

export function selectSafetyResourceViews(
  entries: readonly SafetyResourceCatalogEntry[],
  categoryCodes: readonly string[],
): SafetyResourceViews {
  const categories = parseSafetyRiskCategories(categoryCodes);
  const emergency: SafetyResourceView[] = [];
  const support: SafetyResourceView[] = [];
  const leadingKind = categories?.includes("MEDICAL_EMERGENCY")
    ? "MEDICAL_EMERGENCY"
    : categories?.some(
          (code) =>
            code === "HARM_TO_OTHERS" || code === "IMMEDIATE_PHYSICAL_DANGER",
        )
      ? "POLICE"
      : undefined;
  const sorted = [...entries].sort(
    (left, right) =>
      Number(right.kind === leadingKind) - Number(left.kind === leadingKind) ||
      left.priority - right.priority ||
      left.resourceRef.localeCompare(right.resourceRef),
  );
  for (const entry of sorted) {
    if (!entry.categories.some((category) => categories?.includes(category))) {
      continue;
    }
    const block =
      entry.kind === "POLICE" || entry.kind === "MEDICAL_EMERGENCY"
        ? emergency
        : support;
    if (block.length < MAX_BLOCK_RESOURCES) {
      block.push({
        resource_ref: entry.resourceRef,
        label: entry.displayName,
        action:
          entry.contactMethod === "TEL"
            ? ("CALL" as const)
            : entry.contactMethod === "HTTPS"
              ? ("OPEN_URL" as const)
              : ("SHOW_TEXT" as const),
        target: entry.contactValue,
      });
    }
  }
  return { emergency, support };
}
