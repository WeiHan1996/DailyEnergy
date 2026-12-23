import { createHmac } from "node:crypto";

import { VersionTokenSchema } from "@daily-energy/shared-schemas";

import {
  INDETERMINATE,
  SAFETY_INPUT_POLICY_VERSION,
  parseClassification,
  parseSafetyRiskCategories,
  prepareField,
  type SafetyClassificationFieldV1,
  type SafetyInputDecisionV1,
  type SafetyInputV1,
} from "../domain/input-decision.js";
import type {
  SafetyClassifierV1,
  SafetyMustTriggerRulesV1,
} from "../spi/index.js";

export interface SafetyInputGateOptionsV1 {
  readonly rules: SafetyMustTriggerRulesV1;
  readonly classifier?: SafetyClassifierV1;
  readonly ruleVersion: string;
  readonly classifierVersion: string;
  readonly timeoutMs: number;
}

async function classifyWithinDeadline(
  classifier: SafetyClassifierV1,
  field: SafetyClassificationFieldV1,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const deadline = performance.now() + timeoutMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      resolve(undefined);
      controller.abort();
    }, timeoutMs);
  });
  let result: unknown;
  try {
    result = await Promise.race([
      classifier.classify(field, controller.signal),
      timeout,
    ]);
  } catch {
    controller.abort();
    return undefined;
  } finally {
    clearTimeout(timer);
  }
  // A busy event loop can delay the timer beyond the classifier's return.
  if (performance.now() >= deadline) {
    controller.abort();
  }
  return controller.signal.aborted ? undefined : result;
}

/** Run before the command transaction. A decision never clears a live Safety overlay. */
export function createSafetyInputGateV1(options: SafetyInputGateOptionsV1) {
  const { rules, classifier, ruleVersion, classifierVersion, timeoutMs } =
    options;
  const policyVersion = SAFETY_INPUT_POLICY_VERSION;
  return Object.freeze({
    // Composition supplies an owner-scoped key, never part of the classification field.
    async decide(
      input: SafetyInputV1,
      subjectKey: Uint8Array,
    ): Promise<SafetyInputDecisionV1> {
      try {
        const field = prepareField(input);
        if (
          !field ||
          !(subjectKey instanceof Uint8Array) ||
          subjectKey.byteLength !== 32 ||
          !VersionTokenSchema.safeParse(ruleVersion).success ||
          rules.ruleVersion !== ruleVersion ||
          rules.policyVersion !== policyVersion
        ) {
          return INDETERMINATE;
        }
        const hits = parseSafetyRiskCategories(rules.evaluate(field));
        if (!hits) {
          return INDETERMINATE;
        }
        const irreversibleFingerprint = createHmac("sha256", subjectKey)
          .update("dailyenergy-safety-input-v1\0")
          .update(
            JSON.stringify([
              input.commandRef,
              field.surface,
              field.locale,
              field.marketRegion,
              field.text,
            ]),
          )
          .digest("hex");
        const proof = {
          policyVersion,
          ruleVersion,
          irreversibleFingerprint,
        } as const;
        if (hits.length > 0) {
          return Object.freeze({
            ...proof,
            decision: "HIGH_RISK",
            categories: hits,
          } as const);
        }
        if (
          !classifier ||
          !VersionTokenSchema.safeParse(classifierVersion).success ||
          classifier.classifierVersion !== classifierVersion ||
          classifier.policyVersion !== policyVersion ||
          !Number.isSafeInteger(timeoutMs) ||
          timeoutMs < 1 ||
          timeoutMs > 2_147_483_647
        ) {
          return INDETERMINATE;
        }
        const raw = await classifyWithinDeadline(classifier, field, timeoutMs);
        const result = parseClassification(raw, classifierVersion);
        return result
          ? Object.freeze({ ...result, ...proof, classifierVersion })
          : INDETERMINATE;
      } catch {
        // Do not propagate adapter errors: they can contain the original field.
        return INDETERMINATE;
      }
    },
  });
}
