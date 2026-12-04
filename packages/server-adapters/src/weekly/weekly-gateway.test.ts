import {
  WEEKLY_PROMPT_VERSION,
  WEEKLY_TEMPLATE_VERSION,
} from "@daily-energy/prompt-library";
import { fingerprintGatewayJson } from "@daily-energy/server-core/ai-gateway";
import {
  assembleGatewayWeeklySummaryV1,
  deriveWeeklyAggregate,
} from "@daily-energy/server-core/weekly-reflection";
import type { WeeklySourceSnapshot } from "@daily-energy/shared-schemas";
import { describe, expect, it } from "vitest";

import {
  WEEKLY_GATEWAY_ADMISSION,
  WEEKLY_GATEWAY_HARD_DEADLINE_MS,
  WEEKLY_GATEWAY_MANIFEST_VERSION,
  buildWeeklyGatewayFrozenPlanV1,
  buildWeeklyGatewayInvocationV1,
  buildWeeklyGatewayPreparedModelInputV1,
  createUnavailableBreakerStoreV1,
  createWeeklyGatewayOrchestratorV1,
  createWeeklyGatewayRouteManifestV1,
} from "./weekly-gateway.js";

const DATES = [
  "2026-08-18",
  "2026-08-19",
  "2026-08-20",
  "2026-08-21",
  "2026-08-22",
  "2026-08-23",
  "2026-08-24",
] as const;

function snapshot(): WeeklySourceSnapshot {
  return {
    contract: "weekly-source-snapshot",
    days: DATES.map((productDate, index) => ({
      checkin: {
        energy: "STEADY" as const,
        mood: index < 3 ? ("LOW" as const) : ("GOOD" as const),
        revision: 1,
        sleep: index % 2 === 0 ? ("OKAY" as const) : ("LOW" as const),
        source_ref: `checkin-source-${index}`,
      },
      helpfulness: {
        rating: "NEUTRAL" as const,
        revision: 1,
        source_ref: `help-source-${index}`,
      },
      light: { is_lit: index % 2 === 0, source_ref: `light-source-${index}` },
      product_date: productDate,
      source_state: "RECORDED" as const,
      task: {
        revision: 1,
        source_ref: `task-source-${index}`,
        status: "UNMARKED" as const,
      },
    })),
    schema_version: "1.0.0",
    source_fingerprint: "weekly-source-ai011-gateway",
    window_end_date: DATES[6],
    window_id: "weekly-window-ai011-gateway",
    window_rule_version: "window-v1",
    window_start_date: DATES[0],
  };
}

function build(acceptedAt = new Date()) {
  const derivation = deriveWeeklyAggregate(snapshot());
  const plan = derivation.expressionPlan;
  if (plan === undefined) {
    throw new Error("expected a Weekly expression plan");
  }
  const aggregate = derivation.aggregate;
  const manifest = createWeeklyGatewayRouteManifestV1();
  const frozenPlan = buildWeeklyGatewayFrozenPlanV1({ aggregate, plan });
  const invocation = buildWeeklyGatewayInvocationV1({
    acceptedAt,
    frozenPlan,
    invocationId: "00000000-0000-4000-8000-000000000b21",
    ownerIntentRef: "00000000-0000-4000-8000-000000000b22",
    planRef: "00000000-0000-4000-8000-000000000b23",
    preparedModelInput: buildWeeklyGatewayPreparedModelInputV1({
      aggregate,
      plan,
    }),
    routeManifest: manifest,
  });
  return { aggregate, frozenPlan, invocation, manifest, plan };
}

describe("AI-011 Weekly Gateway route", () => {
  it("freezes one complete ACTIVE route for the v2 weekly template", () => {
    const manifest = createWeeklyGatewayRouteManifestV1();
    expect(manifest).toMatchObject({
      manifestVersion: WEEKLY_GATEWAY_MANIFEST_VERSION,
      status: "ACTIVE",
      workload: "WEEKLY_EXPRESSION_V1",
    });
    expect(manifest.compatiblePromptVersions).toEqual([WEEKLY_PROMPT_VERSION]);
    expect(manifest.template.templateCompatibilityVersion).toBe(
      WEEKLY_TEMPLATE_VERSION,
    );
    expect(manifest.invocationCostLimitMicrounits).toBeGreaterThan(0);
    expect(manifest.inputLimits.preparedModelInputBytes).toBeGreaterThan(0);
  });

  it("keeps provider calls structurally disabled", () => {
    expect(WEEKLY_GATEWAY_ADMISSION).toEqual({
      reasonCode: "ROUTE_DISABLED",
      status: "PROVIDER_CALLS_DISABLED",
    });
    expect(Object.isFrozen(WEEKLY_GATEWAY_ADMISSION)).toBe(true);
  });

  it("binds the invocation to the exact frozen plan and a bounded deadline", () => {
    const acceptedAt = new Date("2026-08-25T01:00:00.000Z");
    const { frozenPlan, invocation, manifest } = build(acceptedAt);
    expect(invocation.planFingerprint).toBe(fingerprintGatewayJson(frozenPlan));
    expect(invocation.routeManifestFingerprint).toBe(manifest.fingerprint);
    expect(invocation.routeManifestVersion).toBe(manifest.manifestVersion);
    expect(invocation.templateVersion).toBe(WEEKLY_TEMPLATE_VERSION);
    expect(invocation.promptVersion).toBe(WEEKLY_PROMPT_VERSION);
    expect(invocation.acceptedAt).toBe(acceptedAt.toISOString());
    expect(Date.parse(invocation.hardDeadlineAt)).toBe(
      acceptedAt.getTime() + WEEKLY_GATEWAY_HARD_DEADLINE_MS,
    );
  });

  it("blocks every call the live guard refuses", async () => {
    const { frozenPlan, invocation, manifest } = build();
    const routed = await createWeeklyGatewayOrchestratorV1({
      guard: {
        async read() {
          return {
            reasonCode: "OWNER_CANCELLED_OR_DELETED" as const,
            status: "BLOCKED" as const,
          };
        },
      },
    }).invoke({
      admission: WEEKLY_GATEWAY_ADMISSION,
      frozenPlan,
      invocation,
      manifest,
      runtimeProfile: "BACKGROUND",
    });
    expect(routed).toEqual({
      reasonCode: "OWNER_CANCELLED_OR_DELETED",
      status: "BLOCKED",
    });
  });

  it("produces the template candidate without a provider call", async () => {
    const { frozenPlan, invocation, manifest } = build();
    let guardReads = 0;
    const routed = await createWeeklyGatewayOrchestratorV1({
      guard: {
        async read() {
          guardReads += 1;
          return { status: "ALLOWED" as const };
        },
      },
    }).invoke({
      admission: WEEKLY_GATEWAY_ADMISSION,
      frozenPlan,
      invocation,
      manifest,
      runtimeProfile: "BACKGROUND",
    });
    expect(routed.status).toBe("CANDIDATE_READY");
    if (routed.status !== "CANDIDATE_READY") {
      throw new Error("expected a controlled template candidate");
    }
    expect(routed.candidate.generationMode).toBe("CONTROLLED_TEMPLATE");
    expect(routed.candidate.workload).toBe("WEEKLY_EXPRESSION_V1");
    expect(routed.candidate.provenance.templateVersion).toBe(
      WEEKLY_TEMPLATE_VERSION,
    );
  });

  it("publishes the routed candidate with v2 provenance", async () => {
    const { aggregate, frozenPlan, invocation, manifest, plan } = build();
    const routed = await createWeeklyGatewayOrchestratorV1({
      guard: {
        async read() {
          return { status: "ALLOWED" as const };
        },
      },
    }).invoke({
      admission: WEEKLY_GATEWAY_ADMISSION,
      frozenPlan,
      invocation,
      manifest,
      runtimeProfile: "BACKGROUND",
    });
    if (routed.status !== "CANDIDATE_READY") {
      throw new Error("expected a controlled template candidate");
    }
    const summary = assembleGatewayWeeklySummaryV1({
      aggregate,
      aggregateFactsRef: "00000000-0000-4000-8000-000000000b24",
      candidate: routed.candidate,
      generatedAt: new Date("2026-08-25T01:00:00.200Z"),
      invocation,
      plan,
      summaryId: "00000000-0000-4000-8000-000000000b25",
      summaryRevision: 1,
      windowEndDate: DATES[6],
      windowId: aggregate.window_id,
      windowStartDate: DATES[0],
    });
    expect(summary.provenance).toMatchObject({
      generation_mode: "CONTROLLED_TEMPLATE",
      template_version: WEEKLY_TEMPLATE_VERSION,
    });
    expect(summary.validation.status).toBe("PASSED");
  });

  it("treats a stale invocation as a terminal failure, so each attempt rebuilds one", async () => {
    const stale = build(new Date(Date.now() - 5 * 60_000));
    const routed = await createWeeklyGatewayOrchestratorV1({
      guard: {
        async read() {
          return { status: "ALLOWED" as const };
        },
      },
    }).invoke({
      admission: WEEKLY_GATEWAY_ADMISSION,
      frozenPlan: stale.frozenPlan,
      invocation: stale.invocation,
      manifest: stale.manifest,
      runtimeProfile: "BACKGROUND",
    });
    expect(routed.status).toBe("TERMINAL_GATEWAY_FAILURE");
  });

  it("fails closed on every breaker operation", async () => {
    const breaker = createUnavailableBreakerStoreV1();
    await expect(breaker.load("route")).rejects.toThrow(
      "WEEKLY_GATEWAY_BREAKER_UNAVAILABLE",
    );
    await expect(
      breaker.compareAndSet({
        expectedRevision: null,
        expectedRouteFingerprint: null,
        key: "route",
        next: {} as never,
      }),
    ).rejects.toThrow("WEEKLY_GATEWAY_BREAKER_UNAVAILABLE");
  });
});
