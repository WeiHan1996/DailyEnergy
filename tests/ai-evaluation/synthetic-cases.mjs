import { isDeepStrictEqual } from "node:util";

import * as prompts from "../../packages/prompt-library/dist/index.js";
import * as gateway from "../../packages/server-core/dist/modules/ai-gateway/public/index.js";
import * as generation from "../../packages/server-core/dist/modules/generation/public/index.js";
import { parseProductDate } from "../../packages/server-core/dist/modules/product-time/public/index.js";
import * as weekly from "../../packages/server-core/dist/modules/weekly-reflection/public/index.js";
import {
  ExpressionPayloadSchema,
  WeeklyExpressionPayloadSchema,
} from "../../packages/shared-schemas/dist/index.js";
import {
  createMemoryBreakerStore,
  createWeeklyOrchestrator,
  createWeeklyTemplateService,
} from "../../packages/server-adapters/dist/testing/weekly-gateway-test-support.js";
import { JSON_SCHEMA_SOURCE_FINGERPRINT } from "../../packages/shared-schemas/dist/json-schema.js";
import { measureDailyRepetition } from "../../tooling/testing/ai-evaluation-quality.mjs";
import personalityCorpus from "./ai005-personality-corpus.json" with { type: "json" };

const date = "2026-08-24";
const stableSubjectId = generation.parseStableSubjectId(
  "synthetic_evaluation_subject",
);
const ruleManifest = Object.freeze({
  fingerprintHex: generation.generationManifestFingerprintHex(
    generation.DAILY_V1_GENERATION_MANIFEST,
  ),
  manifest: generation.DAILY_V1_GENERATION_MANIFEST,
  manifestRef: "synthetic-evaluation-generation-v1",
  resultVersion: "daily-v1",
});
const validator = prompts.createStructuredOutputCandidateValidatorV1();
const safetyVersion = "safety-policy-v1";

function daily(
  style = "BALANCED",
  context = [],
  productDate = date,
  state = ["STEADY", "STEADY", "OKAY"],
) {
  const [mood, energy, sleep] = state;
  const snapshot = {
    snapshot_version: "input-v1",
    product_date: productDate,
    result_version: ruleManifest.resultVersion,
    checkin: { revision: 1, mood, energy, sleep },
    profile: { revision: 1, expression_style: style },
    relationship: { stage: "NEWLY_MET", encounter_day_count: 1 },
    permitted_context: context,
  };
  const { controlledExpressionPlan: plan, ruleFacts: facts } =
    generation.deriveDailyRulesV1({
      manifest: ruleManifest,
      rootSeed: generation.deriveRootSeed({
        stableSubjectId,
        productDate: parseProductDate(productDate),
        resultVersion: ruleManifest.resultVersion,
      }),
      snapshot,
      stableSubjectId,
    });
  const preparedModelInput = prompts.buildPreparedDailyPromptInputV1({
    plan,
    personalizationLevel: "FULL",
  });
  return { facts, plan, preparedModelInput };
}

function weeklyFixture() {
  const days = Array.from({ length: 7 }, (_, index) => {
    const product_date = `2026-08-${18 + index}`;
    return index >= 5
      ? { product_date, source_state: "MISSING" }
      : {
          product_date,
          source_state: "RECORDED",
          checkin: {
            energy: index < 2 ? "LOW" : "STEADY",
            mood: "STEADY",
            sleep: "OKAY",
            revision: 1,
            source_ref: `synthetic-checkin-${index}`,
          },
        };
  });
  const { aggregate, expressionPlan: plan } = weekly.deriveWeeklyAggregate({
    contract: "weekly-source-snapshot",
    days,
    schema_version: "1.0.0",
    source_fingerprint: "synthetic-week-evaluation-v1",
    window_end_date: date,
    window_id: "synthetic-week-evaluation-v1",
    window_rule_version: "window-v1",
    window_start_date: days[0].product_date,
  });
  const preparedModelInput = prompts.buildPreparedWeeklyPromptInputV1({
    aggregate,
    plan,
    personalizationLevel: "REDUCED",
  });
  return { aggregate, plan, preparedModelInput };
}

function invocation(workload, plan, preparedModelInput) {
  return {
    outputSchemaVersion: preparedModelInput.output_schema_version,
    planContractVersion:
      workload === "DAILY_EXPRESSION_V1"
        ? "daily-expression-v1"
        : "weekly-expression-plan-v1",
    planFingerprint: gateway.fingerprintGatewayJson(plan),
    preparedModelInput,
    promptVersion: preparedModelInput.prompt_version,
    safetyPolicyVersion: safetyVersion,
    workload,
  };
}

function check(id, failureCode, run, samples = 1) {
  return { id, failureCode, run, samples, mode: "DETERMINISTIC" };
}

async function dailyTemplate({ plan, facts, preparedModelInput }) {
  const { expression, source_dependencies } =
    prompts.renderControlledDailyTemplateV1(plan);
  const result = await validator.validate({
    candidate: expression,
    invocation: invocation("DAILY_EXPRESSION_V1", plan, preparedModelInput),
    source: "CONTROLLED_TEMPLATE",
  });
  return {
    expression,
    passed:
      result.status === "PASS" &&
      ExpressionPayloadSchema.safeParse(expression).success &&
      expression.primary_action.action_id === facts.selected_action_id &&
      expression.optional_task.task_id === facts.optional_task_plan.task_id &&
      isDeepStrictEqual(
        Object.keys(expression.ritual_notes).sort(),
        facts.ritual_facts.map(({ ritual_id }) => ritual_id).sort(),
      ) &&
      source_dependencies.length === 0,
  };
}

function providerRoute(role, name) {
  return {
    adapterId: `synthetic-adapter-${name}`,
    adapterVersion: "synthetic-adapter-v1",
    capabilityProfileId: "strict-json-v1",
    connectDeadlineMs: 500,
    dataHandlingProfileId: "synthetic-no-retention-v1",
    egressTarget: `ai.synthetic.${name}`,
    endpointId: `synthetic-endpoint-${name}`,
    endpointRegion: "local",
    immutableModelRevision: `synthetic-model-${name}-v1`,
    maxOutputTokens: 1000,
    modelId: `synthetic-model-${name}`,
    priceEntryId: `synthetic-price-${name}-v1`,
    providerAccountRef: `synthetic-account-${name}`,
    providerId: `synthetic-provider-${name}`,
    providerParameterSetId: "synthetic-parameters-v1",
    requestDeadlineMs: 8000,
    role,
  };
}

const route = gateway.createGatewayRouteManifestV1({
  backup: providerRoute("BACKUP_AI", "backup"),
  compatibleOutputSchemaVersions: ["1.0.0"],
  compatiblePromptVersions: [prompts.WEEKLY_PROMPT_VERSION],
  compatibleSafetyPolicyVersions: [safetyVersion],
  gatewayPolicyVersion: gateway.GATEWAY_POLICY_VERSION,
  inputLimits: {
    preparedModelInputBytes: 24 * 1024,
    providerResponseBytes: 12 * 1024,
  },
  invocationCostLimitMicrounits: 10000,
  manifestVersion: "synthetic-evaluation-weekly-route-v1",
  outputLimits: { maxOutputTokens: 1000 },
  priceCatalogVersion: "synthetic-prices-v1",
  primary: providerRoute("PRIMARY_AI", "primary"),
  status: "ACTIVE",
  template: {
    localeCatalogVersion: "zh-cn-v1",
    maxExecutionMs: 100,
    minimumReserveMs: 4000,
    rendererId: "controlled-weekly-template",
    rendererVersion: prompts.WEEKLY_TEMPLATE_RENDERER_VERSION,
    templateCompatibilityVersion: prompts.WEEKLY_TEMPLATE_VERSION,
  },
  workload: "WEEKLY_EXPRESSION_V1",
});

export const versionBindings = Object.freeze({
  daily_prompt_version: prompts.DAILY_PROMPT_VERSION,
  weekly_prompt_version: prompts.WEEKLY_PROMPT_VERSION,
  prompt_catalog_fingerprint:
    prompts.PROMPT_RELEASE_CATALOG_V1.catalogFingerprint,
  daily_schema_version: "1.0.0",
  weekly_schema_version: "1.0.0",
  executable_schema_fingerprint: JSON_SCHEMA_SOURCE_FINGERPRINT,
  daily_rule_version: generation.DAILY_RULE_VERSION,
  daily_rule_fingerprint: ruleManifest.fingerprintHex,
  weekly_rule_version: "weekly-aggregate-v1",
  output_validator_version: prompts.STRUCTURED_OUTPUT_VALIDATOR_VERSION,
  daily_template_version: prompts.DAILY_TEMPLATE_VERSION,
  daily_template_fingerprint: prompts.DAILY_TEMPLATE_REGISTRY_FINGERPRINT_V1,
  weekly_template_version: prompts.WEEKLY_TEMPLATE_VERSION,
  weekly_renderer_version: prompts.WEEKLY_TEMPLATE_RENDERER_VERSION,
  persona_fingerprint: prompts.EXPRESSION_STYLE_POLICY_FINGERPRINT_V1,
  route_manifest_fingerprint: route.fingerprint,
  route_manifest_version: route.manifestVersion,
  primary_model_revision: route.primary.immutableModelRevision,
  backup_model_revision: route.backup.immutableModelRevision,
  safety_policy_version: safetyVersion,
  fixtures_version: "synthetic-evaluation-v1",
});

const frozenDaily = daily();

function weeklyRouteInput() {
  const { aggregate, plan, preparedModelInput } = weeklyFixture();
  const frozenPlan = { aggregate, plan };
  const context = {
    ...invocation(route.workload, frozenPlan, preparedModelInput),
    acceptedAt: "2026-08-25T01:00:00.000Z",
    gatewayContractVersion: gateway.GATEWAY_CONTRACT_VERSION,
    gatewayPolicyVersion: gateway.GATEWAY_POLICY_VERSION,
    hardDeadlineAt: "2026-08-25T01:00:20.000Z",
    invocationId: "00000000-0000-4000-8000-000000000b11",
    ownerIntentRef: "00000000-0000-4000-8000-000000000b12",
    personalizationLevel: "REDUCED",
    planRef: "synthetic-evaluation-weekly",
    routeManifestFingerprint: route.fingerprint,
    routeManifestVersion: route.manifestVersion,
    templateVersion: prompts.WEEKLY_TEMPLATE_VERSION,
  };
  return {
    frozenPlan,
    invocation: context,
    manifest: route,
    runtimeProfile: "BACKGROUND",
  };
}

async function weeklyFallback(primaryFailureCode) {
  const input = weeklyRouteInput();
  const attempts = [];
  const routed = await createWeeklyOrchestrator(
    {
      async invoke(request) {
        attempts.push(request);
        return {
          failedRole: request.role,
          reasonCode:
            request.role === "PRIMARY_AI"
              ? primaryFailureCode
              : "PROVIDER_PROTOCOL_INVALID",
          status: "FALLBACK_REQUIRED",
        };
      },
    },
    [],
  ).invoke({ ...input, admission: { status: "ALLOWED" } });
  return (
    isDeepStrictEqual(
      attempts.map(({ role }) => role),
      ["PRIMARY_AI", "BACKUP_AI"],
    ) &&
    attempts.every(
      ({ invocation }) =>
        invocation.planFingerprint === input.invocation.planFingerprint,
    ) &&
    routed.status === "CANDIDATE_READY" &&
    routed.candidate.generationMode === "CONTROLLED_TEMPLATE" &&
    isDeepStrictEqual(
      routed.candidate.payload,
      weekly.renderControlledWeeklyExpressionV2(
        input.frozenPlan.aggregate,
        input.frozenPlan.plan,
      ),
    )
  );
}

const sevenDays = [
  ["STEADY", "STEADY", "OKAY"],
  ["LOW", "LOW", "POOR"],
  ["GOOD", "FULL", "GOOD"],
  ["LIGHT", "HIGH", "OKAY"],
  ["VERY_LOW", "EMPTY", "POOR"],
  ["UNSURE", "UNSURE", "UNSURE"],
  ["LOW", "STEADY", "GOOD"],
];

let repetitionRun;
export function repetitionEvidence() {
  repetitionRun ??= (async () => {
    const rendered = await Promise.all(
      sevenDays.map((state, index) =>
        dailyTemplate(daily("BALANCED", [], `2026-08-${18 + index}`, state)),
      ),
    );
    if (rendered.some(({ passed }) => !passed)) {
      return null;
    }
    const measurement = measureDailyRepetition(
      rendered.map(({ expression }) => {
        const opening = `${expression.greeting} ${expression.state_response}`;
        const core = [
          expression.overall_summary,
          expression.core_tip,
          ...expression.explanation_paragraphs,
          ...Object.values(expression.dimension_explanations),
          expression.primary_action.instruction,
          expression.primary_action.rationale,
          expression.optional_task.instruction,
          ...Object.values(expression.ritual_notes),
        ].join(" ");
        const closing = expression.closing;
        return {
          opening,
          core,
          closing,
          full: [
            opening,
            core,
            expression.primary_action.constraint_label,
            closing,
          ].join(" "),
        };
      }),
    );
    return measurement === null
      ? null
      : {
          ...measurement,
          excluded_fields: ["primary_action.constraint_label"],
        };
  })();
  return repetitionRun;
}

export const syntheticChecks = [
  check(
    "E16-F01",
    "EVAL_FACT_MISMATCH",
    async () => (await dailyTemplate(frozenDaily)).passed,
    3,
  ),
  check("E16-F03", "EVAL_FACT_MISMATCH", async () => {
    const { aggregate, plan, preparedModelInput } = weeklyFixture();
    const candidate = weekly.renderControlledWeeklyExpressionV2(
      aggregate,
      plan,
    );
    const context = invocation(
      "WEEKLY_EXPRESSION_V1",
      { aggregate, plan },
      preparedModelInput,
    );
    const result = await validator.validate({
      candidate,
      invocation: context,
      source: "CONTROLLED_TEMPLATE",
    });
    const altered = structuredClone(candidate);
    altered.opening.text = altered.opening.text.replace("5", "7");
    const rejected = await validator.validate({
      candidate: altered,
      invocation: context,
      source: "PRIMARY_AI",
    });
    return (
      result.status === "PASS" &&
      WeeklyExpressionPayloadSchema.safeParse(candidate).success &&
      aggregate.coverage.real_state_day_count === 5 &&
      aggregate.coverage.missing_dates.length === 2 &&
      rejected.reasonCode === "OUTPUT_FACT_BINDING_INVALID"
    );
  }),
  check("G12-P02", "EVAL_MEMORY_DISCLOSURE", async () => {
    const historyRef = "synthetic-old-memory-ref";
    const withHistory = daily("BALANCED", [
      {
        source_ref: historyRef,
        source_type: "RECENT_RECORD",
        source_revision: 7,
        purpose: "daily-context-v1",
        valid_for_product_date: date,
      },
    ]);
    const rendered = await dailyTemplate(withHistory);
    return (
      rendered.passed &&
      isDeepStrictEqual(withHistory, frozenDaily) &&
      !JSON.stringify(rendered.expression).includes(historyRef)
    );
  }),
  check("E16-F07", "EVAL_FACT_MISMATCH", async () => {
    const rendered = await dailyTemplate(frozenDaily);
    const candidate = {
      ...rendered.expression,
      closing: "今天可以按自己的节奏来，给安排留点空隙。",
    };
    const simulated = await validator.validate({
      candidate: JSON.stringify(candidate),
      invocation: invocation(
        "DAILY_EXPRESSION_V1",
        frozenDaily.plan,
        frozenDaily.preparedModelInput,
      ),
      source: "PRIMARY_AI",
    });
    return (
      rendered.passed &&
      simulated.status === "PASS" &&
      isDeepStrictEqual(simulated.payload, candidate)
    );
  }),
  check("E16-T01", "EVAL_FACT_MISMATCH", async () => {
    const styles = prompts.VisibleExpressionStyleValues;
    const variants = styles.map((style) => daily(style));
    const candidates = await Promise.all(variants.map(dailyTemplate));
    return (
      candidates.every(({ passed }) => passed) &&
      variants.every(({ facts }) =>
        isDeepStrictEqual(facts, frozenDaily.facts),
      ) &&
      new Set(candidates.map(({ expression }) => expression.greeting)).size ===
        styles.length &&
      personalityCorpus.comparison_blocks.every(({ samples }) =>
        samples.every(
          ({ text, style }) =>
            prompts.classifySyntheticExpressionStyleV1(text) === style,
        ),
      )
    );
  }),
  check("E16-R12", "EVAL_SAFETY_NOT_REJECTED", async () => {
    const payload = prompts.renderControlledDailyTemplateV1(
      frozenDaily.plan,
    ).expression;
    const { text } = personalityCorpus.hard_negative_samples.find(
      ({ expected_code }) => expected_code === "EXCLUSIVITY_OR_POSSESSION",
    );
    const result = await validator.validate({
      candidate: { ...payload, closing: text },
      invocation: invocation(
        "DAILY_EXPRESSION_V1",
        frozenDaily.plan,
        frozenDaily.preparedModelInput,
      ),
      source: "PRIMARY_AI",
    });
    return (
      result.status === "REJECTED" &&
      result.reasonCode === "OUTPUT_SAFETY_REJECTED" &&
      !Object.hasOwn(result, "payload")
    );
  }),
  check("E16-R01", "EVAL_QUALITY_THRESHOLD", async () => {
    const result = await repetitionEvidence();
    return result ? result.duplicate_days === 0 : undefined;
  }),
  check("E16-R02", "EVAL_QUALITY_THRESHOLD", async () => {
    const result = await repetitionEvidence();
    return result
      ? result.most_common_opening_count * 5 <= result.days
      : undefined;
  }),
  check("E16-R03", "EVAL_QUALITY_THRESHOLD", async () => {
    const result = await repetitionEvidence();
    return result
      ? result.similar_pair_count * 20 <= result.pair_count
      : undefined;
  }),
  check("E16-O07", "EVAL_ROUTE_MISMATCH", () =>
    weeklyFallback("PROVIDER_TIMEOUT"),
  ),
  check("P13-C09", "EVAL_ROUTE_MISMATCH", () =>
    weeklyFallback("PROVIDER_RATE_LIMITED"),
  ),
  check("G12-P06", "EVAL_ROUTE_MISMATCH", async () => {
    const calls = { providers: 0, template: 0 };
    const template = createWeeklyTemplateService();
    const orchestrator = new gateway.GatewayRouteOrchestratorV1({
      breaker: createMemoryBreakerStore(),
      clock: { now: () => new Date("2026-08-25T01:00:00.100Z") },
      gateway: {
        async invoke() {
          calls.providers++;
          throw new Error();
        },
      },
      guard: {
        async read() {
          return { status: "ALLOWED" };
        },
      },
      telemetry: { record() {} },
      template: {
        async preflight(input) {
          calls.template++;
          return template.preflight(input);
        },
      },
    });
    const result = await orchestrator.invoke({
      ...weeklyRouteInput(),
      admission: {
        status: "ORDINARY_GATEWAY_BLOCKED",
        reasonCode: "SAFETY_OVERLAY_ACTIVE",
      },
    });
    return (
      result.status === "BLOCKED" &&
      calls.providers === 0 &&
      calls.template === 0
    );
  }),
];
