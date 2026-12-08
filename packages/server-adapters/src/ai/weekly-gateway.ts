import {
  WEEKLY_PROMPT_VERSION,
  WEEKLY_TEMPLATE_RENDERER_VERSION,
  WEEKLY_TEMPLATE_VERSION,
  buildPreparedWeeklyPromptInputV1,
} from "@daily-energy/prompt-library";
import {
  ControlledTemplateGatewayV1,
  GATEWAY_CONTRACT_VERSION,
  GATEWAY_POLICY_VERSION,
  GatewayRouteOrchestratorV1,
  createGatewayRouteManifestV1,
  fingerprintGatewayJson,
  type GatewayAdmissionV1,
  type GatewayInvocationV1,
  type GatewayJsonObject,
  type GatewayProviderRouteV1,
  type GatewayRouteManifestV1,
} from "@daily-energy/server-core/ai-gateway";
import type {
  GatewayBreakerStateStoreV1,
  GatewayLiveGuardV1,
  GatewayRoutingTelemetrySinkV1,
} from "@daily-energy/server-core/ai-gateway/spi";
import type {
  WeeklyAggregateFacts,
  WeeklyExpressionPlan,
} from "@daily-energy/shared-schemas";

import {
  CONTROLLED_WEEKLY_TEMPLATE_LOCALE_CATALOG_VERSION,
  CONTROLLED_WEEKLY_TEMPLATE_RENDERER_ID,
  createGatewayControlledWeeklyTemplateRendererV1,
  weeklyFrozenPlanToGatewayJson,
  type WeeklyFrozenPlanV1,
} from "./controlled-weekly-template.js";
import { createGatewayStructuredOutputValidatorV1 } from "./gateway-structured-output-validator.js";

/**
 * The AI adapter layer is the only place allowed to touch the prompt library,
 * so the Weekly workload's prompt/template identities are re-exported here for
 * the persistence and queue layers that record provenance.
 */
export {
  WEEKLY_PROMPT_VERSION,
  WEEKLY_TEMPLATE_RENDERER_VERSION,
  WEEKLY_TEMPLATE_VERSION,
} from "@daily-energy/prompt-library";

/**
 * Frozen Weekly Gateway route.
 *
 * AI-011 phase 2A wires the Weekly summary runtime onto the Gateway execution
 * path with the provider path permanently disabled: the controlled template is
 * the only authorized generation mode, so the route manifest stays structurally
 * complete (limits, template compatibility, fingerprints) while
 * WEEKLY_GATEWAY_ADMISSION keeps every provider call switched off.
 *
 * Switching admission on is a separate owner decision; it requires an approved
 * provider route, a breaker store and a spend authorization, none of which exist
 * in the strictly local/synthetic environment this task is bound to.
 */
export const WEEKLY_GATEWAY_MANIFEST_VERSION = "route-ai011-v1";
export const WEEKLY_GATEWAY_PRICE_CATALOG_VERSION = "price-v1";
export const WEEKLY_GATEWAY_SAFETY_POLICY_VERSION = "safety-policy-v1";
export const WEEKLY_GATEWAY_PLAN_CONTRACT_VERSION = "weekly-expression-plan-v1";
export const WEEKLY_GATEWAY_OUTPUT_SCHEMA_VERSION = "1.0.0";
export const WEEKLY_GATEWAY_PERSONALIZATION_LEVEL = "REDUCED" as const;
export const WEEKLY_GATEWAY_HARD_DEADLINE_MS = 20_000;
export const WEEKLY_GATEWAY_TEMPLATE_MAX_EXECUTION_MS = 100;
export const WEEKLY_GATEWAY_TEMPLATE_RESERVE_MS = 4_000;
export const WEEKLY_GATEWAY_MAX_OUTPUT_TOKENS = 1_200;
export const WEEKLY_GATEWAY_INPUT_BYTE_LIMIT = 24 * 1_024;
export const WEEKLY_GATEWAY_RESPONSE_BYTE_LIMIT = 12 * 1_024;
export const WEEKLY_GATEWAY_COST_LIMIT_MICROUNITS = 10_000;

/** Provider egress is not authorized in this environment; see the header. */
export const WEEKLY_GATEWAY_ADMISSION: GatewayAdmissionV1 = Object.freeze({
  reasonCode: "ROUTE_DISABLED",
  status: "PROVIDER_CALLS_DISABLED",
});

export type WeeklyGatewayRuntimeOutcomeV1 =
  | "BLOCKED"
  | "CANCELLED"
  | "PUBLISHED"
  | "RETURN_EXISTING"
  | "STALE"
  | "TERMINAL";

/**
 * Boundary between the queue handler and the Weekly publication runtime.
 *
 * The handler owns the inbox transaction: it claims one due intent and decides
 * whether the work may start at all. The runtime owns everything afterwards, in
 * its own connections, so that a slow Gateway call never holds the inbox
 * transaction or the account advisory lock open.
 */
export interface WeeklyGatewayRuntimeV1 {
  executeIntent(input: {
    readonly guardEpochs: Readonly<Record<string, string>>;
    readonly intentId: string;
    readonly intentRevision: number;
  }): Promise<WeeklyGatewayRuntimeOutcomeV1>;
  close(): Promise<void>;
}

function unconfiguredProviderRoute(
  role: "PRIMARY_AI" | "BACKUP_AI",
): GatewayProviderRouteV1 {
  const suffix = role === "PRIMARY_AI" ? "primary" : "backup";
  return {
    adapterId: `adapter-${suffix}-unconfigured`,
    adapterVersion: "adapter-v1",
    capabilityProfileId: "strict-json-v1",
    connectDeadlineMs: 500,
    dataHandlingProfileId: "synthetic-no-retention-v1",
    egressTarget: `${suffix}.weekly.invalid`,
    endpointId: `endpoint-${suffix}-unconfigured`,
    endpointRegion: "local",
    immutableModelRevision: `model-${suffix}-unconfigured-v1`,
    maxOutputTokens: WEEKLY_GATEWAY_MAX_OUTPUT_TOKENS,
    modelId: `model-${suffix}-unconfigured`,
    priceEntryId: `price-${suffix}-unconfigured-v1`,
    providerAccountRef: `account-${suffix}-unconfigured`,
    providerId: `provider-${suffix}-unconfigured`,
    providerParameterSetId: "parameters-v1",
    requestDeadlineMs: role === "PRIMARY_AI" ? 4_000 : 3_000,
    role,
  };
}

export function createWeeklyGatewayRouteManifestV1(): GatewayRouteManifestV1 {
  return createGatewayRouteManifestV1({
    backup: unconfiguredProviderRoute("BACKUP_AI"),
    compatibleOutputSchemaVersions: [WEEKLY_GATEWAY_OUTPUT_SCHEMA_VERSION],
    compatiblePromptVersions: [WEEKLY_PROMPT_VERSION],
    compatibleSafetyPolicyVersions: [WEEKLY_GATEWAY_SAFETY_POLICY_VERSION],
    gatewayPolicyVersion: GATEWAY_POLICY_VERSION,
    inputLimits: {
      preparedModelInputBytes: WEEKLY_GATEWAY_INPUT_BYTE_LIMIT,
      providerResponseBytes: WEEKLY_GATEWAY_RESPONSE_BYTE_LIMIT,
    },
    invocationCostLimitMicrounits: WEEKLY_GATEWAY_COST_LIMIT_MICROUNITS,
    manifestVersion: WEEKLY_GATEWAY_MANIFEST_VERSION,
    outputLimits: { maxOutputTokens: WEEKLY_GATEWAY_MAX_OUTPUT_TOKENS },
    priceCatalogVersion: WEEKLY_GATEWAY_PRICE_CATALOG_VERSION,
    primary: unconfiguredProviderRoute("PRIMARY_AI"),
    status: "ACTIVE",
    template: {
      localeCatalogVersion: CONTROLLED_WEEKLY_TEMPLATE_LOCALE_CATALOG_VERSION,
      maxExecutionMs: WEEKLY_GATEWAY_TEMPLATE_MAX_EXECUTION_MS,
      minimumReserveMs: WEEKLY_GATEWAY_TEMPLATE_RESERVE_MS,
      rendererId: CONTROLLED_WEEKLY_TEMPLATE_RENDERER_ID,
      rendererVersion: WEEKLY_TEMPLATE_RENDERER_VERSION,
      templateCompatibilityVersion: WEEKLY_TEMPLATE_VERSION,
    },
    workload: "WEEKLY_EXPRESSION_V1",
  });
}

/**
 * Freezes the exact deterministic inputs the Gateway will reason over. The
 * resulting fingerprint is what the persisted invocation and the published
 * provenance are bound to, so a published summary can always be traced back to
 * one aggregate and one plan.
 */
export function buildWeeklyGatewayFrozenPlanV1(input: {
  readonly aggregate: WeeklyAggregateFacts;
  readonly plan: WeeklyExpressionPlan;
}): GatewayJsonObject {
  return weeklyFrozenPlanToGatewayJson({
    aggregate: input.aggregate,
    plan: input.plan,
  } satisfies WeeklyFrozenPlanV1);
}

export function buildWeeklyGatewayInvocationV1(input: {
  readonly acceptedAt: Date;
  readonly invocationId: string;
  readonly ownerIntentRef: string;
  readonly planRef: string;
  readonly routeManifest: GatewayRouteManifestV1;
  readonly preparedModelInput: GatewayJsonObject;
  readonly frozenPlan: GatewayJsonObject;
}): GatewayInvocationV1 {
  return Object.freeze({
    acceptedAt: input.acceptedAt.toISOString(),
    gatewayContractVersion: GATEWAY_CONTRACT_VERSION,
    gatewayPolicyVersion: GATEWAY_POLICY_VERSION,
    hardDeadlineAt: new Date(
      input.acceptedAt.getTime() + WEEKLY_GATEWAY_HARD_DEADLINE_MS,
    ).toISOString(),
    invocationId: input.invocationId,
    outputSchemaVersion: WEEKLY_GATEWAY_OUTPUT_SCHEMA_VERSION,
    ownerIntentRef: input.ownerIntentRef,
    personalizationLevel: WEEKLY_GATEWAY_PERSONALIZATION_LEVEL,
    planContractVersion: WEEKLY_GATEWAY_PLAN_CONTRACT_VERSION,
    planFingerprint: fingerprintGatewayJson(input.frozenPlan),
    planRef: input.planRef,
    preparedModelInput: input.preparedModelInput,
    promptVersion: WEEKLY_PROMPT_VERSION,
    routeManifestFingerprint: input.routeManifest.fingerprint,
    routeManifestVersion: input.routeManifest.manifestVersion,
    safetyPolicyVersion: WEEKLY_GATEWAY_SAFETY_POLICY_VERSION,
    templateVersion: WEEKLY_TEMPLATE_VERSION,
    workload: "WEEKLY_EXPRESSION_V1",
  });
}

export function buildWeeklyGatewayPreparedModelInputV1(input: {
  readonly aggregate: WeeklyAggregateFacts;
  readonly plan: WeeklyExpressionPlan;
}): GatewayJsonObject {
  return JSON.parse(
    JSON.stringify(
      buildPreparedWeeklyPromptInputV1({
        aggregate: input.aggregate,
        personalizationLevel: WEEKLY_GATEWAY_PERSONALIZATION_LEVEL,
        plan: input.plan,
      }),
    ),
  ) as GatewayJsonObject;
}

/**
 * Fails closed on every unbound call. Provider routing is disabled, so the
 * breaker is never consulted; if admission is ever switched on without a real
 * breaker store the orchestrator degrades to the template candidate instead of
 * reaching a provider unguarded.
 */
export function createUnavailableBreakerStoreV1(): GatewayBreakerStateStoreV1 {
  const unavailable = async (): Promise<never> => {
    throw new Error("WEEKLY_GATEWAY_BREAKER_UNAVAILABLE");
  };
  return Object.freeze({
    compareAndSet: unavailable,
    load: unavailable,
  });
}

export function createWeeklyGatewayTemplateServiceV1(): ControlledTemplateGatewayV1 {
  return new ControlledTemplateGatewayV1({
    candidateValidator: createGatewayStructuredOutputValidatorV1(),
    renderer: createGatewayControlledWeeklyTemplateRendererV1(),
  });
}

export function createWeeklyGatewayOrchestratorV1(input: {
  readonly guard: GatewayLiveGuardV1;
  readonly telemetry?: GatewayRoutingTelemetrySinkV1;
}): GatewayRouteOrchestratorV1 {
  return new GatewayRouteOrchestratorV1({
    breaker: createUnavailableBreakerStoreV1(),
    gateway: {
      async invoke(input) {
        return Object.freeze({
          failedRole: input.role,
          reasonCode: "PROVIDER_PATHS_EXHAUSTED",
          status: "FALLBACK_REQUIRED" as const,
        });
      },
    },
    guard: input.guard,
    telemetry: input.telemetry ?? { record() {} },
    template: createWeeklyGatewayTemplateServiceV1(),
  });
}
