import type {
  SafetyClassificationFieldV1,
  SafetyProfessionalTag,
  SafetyRiskCategory,
} from "../domain/input-decision.js";

export type { SafetyClassificationFieldV1 } from "../domain/input-decision.js";

/** Local, synchronous, reviewed rules. An empty result requires classification. */
export interface SafetyMustTriggerRulesV1 {
  readonly policyVersion: string;
  readonly ruleVersion: string;
  evaluate(field: SafetyClassificationFieldV1): readonly SafetyRiskCategory[];
}

/** The wire result remains unknown until the gate verifies this closed contract. */
export type SafetyClassifierReplyV1 = {
  readonly policyVersion: string;
  readonly classifierVersion: string;
} & (
  | { readonly decision: "INDETERMINATE" | "CLEAR_FOR_DECLARED_USE" }
  | {
      readonly decision: "PROFESSIONAL_BOUNDARY";
      readonly tags?: readonly SafetyProfessionalTag[];
    }
  | {
      readonly decision: "HIGH_RISK";
      readonly categories: readonly [
        SafetyRiskCategory,
        ...SafetyRiskCategory[],
      ];
    }
);

/** Only the dedicated classifier may see this transient field. No history or ordinary AI. */
export interface SafetyClassifierV1 {
  readonly policyVersion: string;
  readonly classifierVersion: string;
  classify(
    field: SafetyClassificationFieldV1,
    signal: AbortSignal,
  ): Promise<unknown>;
}
