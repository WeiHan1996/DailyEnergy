import { createHmac } from "node:crypto";

import {
  createSafetyInputGateV1,
  SAFETY_INPUT_POLICY_VERSION,
  type SafetyInputGateOptionsV1,
  type SafetyInputSurface,
} from "@daily-energy/server-core/safety";

import type {
  EveningSafetyDecision,
  EveningSafetyInputGate,
  EveningSafetyStore,
  SafetyCommandField,
} from "../evening/evening-safety.js";
import { ApiException } from "../transport/common/api-exception.js";

const inputSurfaces = {
  "ONB-001": "ONBOARDING_PREFERRED_NAME",
  "SET-002": "ONBOARDING_PREFERRED_NAME",
  "EVE-001": "EVENING_NOTE",
  "MEM-002": "IMPORTANT_MATTER_TITLE",
  "SET-005": "SUPPORT_DESCRIPTION",
} as const satisfies Record<SafetyCommandField["surface"], SafetyInputSurface>;

export interface SafetyInputAdapterOptions extends SafetyInputGateOptionsV1 {
  readonly fingerprintKey: Uint8Array;
}

export function createSafetyInputAdapter({
  fingerprintKey,
  ...options
}: SafetyInputAdapterOptions): EveningSafetyInputGate {
  if (fingerprintKey.byteLength !== 32) {
    throw new Error("SAFETY_FINGERPRINT_KEY_INVALID");
  }
  const key = Buffer.from(fingerprintKey);
  const gate = createSafetyInputGateV1(options);
  return {
    async decide(input) {
      const subjectKey = createHmac("sha256", key)
        .update("dailyenergy-safety-subject-v1\0")
        .update(input.accountId)
        .digest();
      const result = await gate.decide(
        {
          commandRef: input.commandRef,
          locale: "zh-CN",
          marketRegion: "CN",
          policyVersion: SAFETY_INPUT_POLICY_VERSION,
          surface: inputSurfaces[input.surface],
          text: input.note,
        },
        subjectKey,
      );
      if (result.decision === "INDETERMINATE") {
        return { outcome: "INDETERMINATE" };
      }
      const proof = {
        irreversibleFingerprint: Buffer.from(
          result.irreversibleFingerprint,
          "hex",
        ),
        policyVersion: result.policyVersion,
        ruleVersion: result.ruleVersion,
        ...(result.classifierVersion === undefined
          ? {}
          : { classifierVersion: result.classifierVersion }),
      };
      if (result.decision === "HIGH_RISK") {
        return {
          ...proof,
          outcome: "HIGH_RISK",
          categoryCodes: result.categories,
        };
      }
      return {
        ...proof,
        outcome:
          result.decision === "PROFESSIONAL_BOUNDARY"
            ? "PROFESSIONAL_BOUNDARY"
            : "CLEAR",
      };
    },
  };
}

export async function checkSafetyInput(
  gate: EveningSafetyInputGate,
  store: EveningSafetyStore,
  input: SafetyCommandField,
  timing: { readonly now: Date; readonly productDate?: string },
): Promise<
  Extract<EveningSafetyDecision, { outcome: "CLEAR" | "PROFESSIONAL_BOUNDARY" }>
> {
  const context = {
    serverNow: timing.now,
    ...(timing.productDate === undefined
      ? {}
      : { productDate: timing.productDate }),
  };
  const indeterminate = () =>
    new ApiException({ ...context, code: "SAFETY_INDETERMINATE" });
  let decision: EveningSafetyDecision;
  try {
    decision = await gate.decide(input);
  } catch {
    throw indeterminate();
  }
  if (decision.outcome === "HIGH_RISK") {
    let activation: Awaited<ReturnType<EveningSafetyStore["activate"]>>;
    try {
      activation = await store.activate({
        accountId: input.accountId,
        categoryCodes: decision.categoryCodes,
        commandRef: input.commandRef,
        irreversibleFingerprint: decision.irreversibleFingerprint,
        now: timing.now,
        policyVersion: decision.policyVersion,
        ruleVersion: decision.ruleVersion,
        surfaceCode: input.surface,
        ...(decision.classifierVersion === undefined
          ? {}
          : { classifierVersion: decision.classifierVersion }),
      });
    } catch {
      throw indeterminate();
    }
    if (activation.status === "IDEMPOTENCY_CONFLICT") {
      throw new ApiException({ ...context, code: "IDEMPOTENCY_CONFLICT" });
    }
    throw new ApiException({
      ...context,
      code: "SAFETY_OVERLAY",
      safetyView: activation.view,
    });
  }
  if (
    decision.outcome === "CLEAR" ||
    decision.outcome === "PROFESSIONAL_BOUNDARY"
  ) {
    return decision;
  }
  throw indeterminate();
}
