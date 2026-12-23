import { createHash } from "node:crypto";

import type { Pool } from "pg";
import * as z from "zod";

import {
  parseSafetyRiskCategories,
  type SafetyRiskCategory,
} from "@daily-energy/server-core/safety";
import {
  Rfc3339TimestampSchema,
  VersionTokenSchema,
} from "@daily-energy/shared-schemas";

const MAX_ENTRIES = 32;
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
  row: ResourceRow,
  input: SafetyResourceLookup,
): SafetyResourceCatalogEntry | undefined {
  const decoded = resourcePayload.safeParse(row.payload);
  if (
    !decoded.success ||
    !row.fingerprint.equals(
      createHash("sha256").update(row.payloadText).digest(),
    )
  ) {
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
    resourceRef: row.id,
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

export async function readSafetyResourceRegistry(
  pool: Pick<Pool, "query">,
  input: SafetyResourceLookup,
): Promise<SafetyResourceLookupResult> {
  if (
    !VersionTokenSchema.safeParse(input.registryVersion).success ||
    !regionCode.test(input.marketRegion) ||
    input.locale !== "zh-CN" ||
    !Number.isFinite(input.now.getTime())
  ) {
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
      return { status: "UNAVAILABLE" };
    }
    const entries = rows.flatMap((row) => projectResource(row, input) ?? []);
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
