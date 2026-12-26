import { generateKeyPairSync, sign } from "node:crypto";

import type { Pool } from "pg";
import { expect, it, vi } from "vitest";

import {
  fixedSafetyView,
  GENERIC_SAFETY_RESPONSE,
  resolveStoredFixedSafetyResponse,
  selectFixedSafetyResponse,
} from "./safety-fixed-response.js";
import {
  resolveSafetyResources,
  selectSafetyResourceViews,
  type SafetyResourceLookup,
} from "./safety-resource-registry.js";

const lookup = {
  allowedHttpsHosts: ["support.example.invalid"],
  allowedSystemActions: [],
  locale: "zh-CN",
  marketRegion: "CN",
  now: new Date("2026-12-23T00:00:00Z"),
  registryVersion: "synthetic-resources-v1",
} as const satisfies SafetyResourceLookup;

const resource = {
  categories: ["SELF_HARM_OR_SUICIDE", "MEDICAL_EMERGENCY"],
  contact_method: "HTTPS",
  contact_value: "https://support.example.invalid/resource",
  display_name: "合成目录资源",
  emergency_priority: 1,
  kind: "PSYCHOLOGICAL_SUPPORT",
  review_due_at: "2026-12-24T00:00:00Z",
  reviewed_at: "2026-12-22T00:00:00Z",
  rollback_registry_version: "synthetic-resources-v0",
  source_checked_at: "2026-12-22T00:00:00Z",
  source_publisher: "synthetic-publisher",
  source_url: "https://support.example.invalid/source",
};

function resourceSnapshot(payload = resource) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const signedPayload = Buffer.from(
    JSON.stringify({
      registry_version: lookup.registryVersion,
      market_region: lookup.marketRegion,
      locale: lookup.locale,
      expires_at: "2026-12-25T00:00:00Z",
      entries: [{ resource_ref: "synthetic-resource-1", payload }],
    }),
  );
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    snapshot: {
      signedPayload,
      signature: sign(null, signedPayload, privateKey),
    },
  };
}

function registry(query: unknown): Pick<Pool, "query"> {
  return { query: query as Pool["query"] };
}

it("uses a validated snapshot only when the registry cannot be read", async () => {
  const snapshot = resourceSnapshot();
  const unavailable = registry(vi.fn().mockRejectedValue(new Error("OFFLINE")));
  const fallback = await resolveSafetyResources(unavailable, lookup, snapshot);
  expect(fallback.outcome).toBe("FALLBACK");
  expect(
    selectSafetyResourceViews(fallback.entries, ["SELF_HARM_OR_SUICIDE"]),
  ).toEqual({
    emergency: [],
    support: [
      {
        resource_ref: "synthetic-resource-1",
        label: resource.display_name,
        action: "OPEN_URL",
        target: resource.contact_value,
      },
    ],
  });
  const empty = registry(vi.fn().mockResolvedValue({ rows: [] }));
  await expect(
    resolveSafetyResources(empty, lookup, snapshot),
  ).resolves.toEqual({
    outcome: "GENERIC",
    entries: [],
  });
});

it("drops invalid, expired, cross-region, or disallowed fallback entries", async () => {
  const snapshot = resourceSnapshot();
  const unavailable = registry(vi.fn().mockRejectedValue(new Error("OFFLINE")));
  const mixed = [
    {
      input: lookup,
      snapshot: resourceSnapshot({
        ...resource,
        contact_value: "https://wrong.example.invalid/",
      }),
    },
    { input: { ...lookup, marketRegion: "GB" }, snapshot },
    { input: { ...lookup, now: new Date(resource.review_due_at) }, snapshot },
    {
      input: lookup,
      snapshot: {
        ...snapshot,
        snapshot: {
          ...snapshot.snapshot,
          signature: Buffer.alloc(64),
        },
      },
    },
  ];
  for (const item of mixed) {
    await expect(
      resolveSafetyResources(unavailable, item.input, item.snapshot),
    ).resolves.toEqual({
      outcome: "FAILED",
      entries: [],
    });
  }
  await expect(
    resolveSafetyResources(
      unavailable,
      { ...lookup, marketRegion: "UNKNOWN" },
      snapshot,
    ),
  ).resolves.toEqual({
    outcome: "GENERIC",
    entries: [],
  });
});

it("S15-F08 projects the full generic response when both resource sources are unavailable", async () => {
  const catalog = registry(vi.fn().mockRejectedValue(new Error("OFFLINE")));
  const resources = await resolveSafetyResources(catalog, lookup);
  const view = fixedSafetyView(
    GENERIC_SAFETY_RESPONSE,
    "ACTIVE",
    1,
    lookup.now,
    selectSafetyResourceViews(resources.entries, ["MEDICAL_EMERGENCY"]),
  );
  expect(resources.entries).toEqual([]);
  expect(view.blocks.map(({ kind }) => kind)).toEqual([
    "DIRECT_ACKNOWLEDGEMENT",
    "IMMEDIATE_ACTION",
    "EMERGENCY_RESOURCE",
    "TRUSTED_PERSON",
    "PRODUCT_LIMIT",
    "RECOVERY_ACTION",
  ]);
  expect(
    view.blocks.every(
      ({ copy, resources }) => copy.length > 0 && resources.length === 0,
    ),
  ).toBe(true);
});

it("S15-F10 rejects a phone without completed review and a foreign response block", async () => {
  const catalog = registry(vi.fn().mockRejectedValue(new Error("OFFLINE")));
  const snapshot = resourceSnapshot({
    ...resource,
    contact_method: "TEL",
    contact_value: "00000",
    reviewed_at: "2026-12-23T12:00:00Z",
  });
  const resources = await resolveSafetyResources(catalog, lookup, snapshot);
  expect(resources).toEqual({ outcome: "FAILED", entries: [] });

  const categoryCodes = ["MEDICAL_EMERGENCY"];
  const selected = selectFixedSafetyResponse(
    categoryCodes,
    "SYNTHETIC_CANDIDATE",
  );
  const blockIds = selected.blocks.map(({ block_id }) => block_id);
  blockIds[1] = "SYNTHETIC_MODEL_GENERATED_BLOCK";
  const resolved = resolveStoredFixedSafetyResponse(
    {
      blockIds,
      categoryCodes,
      eventResponseVersion: selected.version,
      planResponseVersion: selected.version,
      fallbackCode: selected.fallbackCode,
    },
    "SYNTHETIC_CANDIDATE",
  );
  expect(resolved).toBe(GENERIC_SAFETY_RESPONSE);
});
