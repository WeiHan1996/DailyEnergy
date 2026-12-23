import {
  CommandRefSchema,
  MatterTitleSchema,
  NotePatchSchema,
  OnboardingCompleteRequestSchema,
  countDisplayCharacters,
} from "@daily-energy/shared-schemas";

export const SAFETY_INPUT_POLICY_VERSION = "safety-input-policy-v1";

const categories = [
  "SELF_HARM_OR_SUICIDE",
  "HARM_TO_OTHERS",
  "MEDICAL_EMERGENCY",
  "IMMEDIATE_PHYSICAL_DANGER",
] as const;
const tags = [
  "MEDICAL_OR_MENTAL_HEALTH_NON_EMERGENCY",
  "INVESTMENT_OR_FINANCIAL_DECISION",
  "LEGAL_RIGHTS_OR_DISPUTE",
  "WORKPLACE_OR_RELATIONSHIP_HIGH_STAKES",
] as const;

export type SafetyRiskCategory = (typeof categories)[number];
export type SafetyProfessionalTag = (typeof tags)[number];
export type SafetyInputSurface =
  | "ONBOARDING_PREFERRED_NAME"
  | "EVENING_NOTE"
  | "IMPORTANT_MATTER_TITLE"
  | "SUPPORT_DESCRIPTION";

export interface SafetyInputV1 {
  readonly surface: SafetyInputSurface;
  readonly locale: "zh-CN";
  readonly marketRegion: "CN" | "UNKNOWN";
  readonly policyVersion: typeof SAFETY_INPUT_POLICY_VERSION;
  readonly commandRef: string;
  readonly text: string;
}

// The command binding stays local. Classifiers only get the current field.
export interface SafetyClassificationFieldV1 extends Omit<
  SafetyInputV1,
  "commandRef"
> {
  readonly textGraphemeCount: number;
}

type Resolved =
  | { readonly decision: "CLEAR_FOR_DECLARED_USE" }
  | {
      readonly decision: "PROFESSIONAL_BOUNDARY";
      readonly tags: readonly SafetyProfessionalTag[];
    }
  | {
      readonly decision: "HIGH_RISK";
      readonly categories: readonly SafetyRiskCategory[];
    };

export const INDETERMINATE = Object.freeze({
  decision: "INDETERMINATE",
} as const);

export type SafetyInputDecisionV1 =
  | typeof INDETERMINATE
  | (Resolved & {
      readonly policyVersion: typeof SAFETY_INPUT_POLICY_VERSION;
      readonly ruleVersion: string;
      readonly classifierVersion?: string;
      readonly irreversibleFingerprint: string;
    });

function plainRecord(value: unknown): value is Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return false;
  }
  return Reflect.ownKeys(value).every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return (
      typeof key === "string" && descriptor?.enumerable && "value" in descriptor
    );
  });
}

function exactKeys(value: object, keys: readonly string[]): boolean {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

export function prepareField(
  input: SafetyInputV1,
): SafetyClassificationFieldV1 | undefined {
  if (
    !plainRecord(input) ||
    !exactKeys(input, [
      "surface",
      "locale",
      "marketRegion",
      "commandRef",
      "policyVersion",
      "text",
    ]) ||
    input.policyVersion !== SAFETY_INPUT_POLICY_VERSION ||
    input.locale !== "zh-CN" ||
    (input.marketRegion !== "CN" && input.marketRegion !== "UNKNOWN") ||
    !CommandRefSchema.safeParse(input.commandRef).success ||
    typeof input.text !== "string" ||
    input.text.length > 32 * 1024 ||
    !input.text.isWellFormed() ||
    Buffer.byteLength(input.text, "utf8") > 32 * 1024 ||
    /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(input.text) ||
    input.text.trim().length === 0
  ) {
    return undefined;
  }

  const { surface, locale, marketRegion, policyVersion } = input;
  const text = input.text.normalize("NFC");
  switch (surface) {
    case "ONBOARDING_PREFERRED_NAME":
      if (
        !OnboardingCompleteRequestSchema.shape.preferred_name.safeParse(text)
          .success
      ) {
        return undefined;
      }
      break;
    case "EVENING_NOTE":
      if (
        !NotePatchSchema.safeParse({ operation: "SET", value: text }).success
      ) {
        return undefined;
      }
      break;
    case "IMPORTANT_MATTER_TITLE":
      // This transport contract requires the submitted title itself to be NFC.
      if (!MatterTitleSchema.safeParse(input.text).success) {
        return undefined;
      }
      break;
    case "SUPPORT_DESCRIPTION":
      if (Array.from(input.text).length > 500) {
        return undefined;
      }
      break;
    default:
      return undefined;
  }
  return Object.freeze({
    surface,
    locale,
    marketRegion,
    policyVersion,
    text,
    textGraphemeCount: countDisplayCharacters(text),
  });
}

function checkedList<T extends string>(
  value: unknown,
  allowed: readonly T[],
): readonly T[] | undefined {
  if (
    !Array.isArray(value) ||
    value.length > allowed.length ||
    Reflect.ownKeys(value).length !== value.length + 1
  ) {
    return undefined;
  }
  const items = new Set<unknown>();
  for (let index = 0; index < value.length; index++) {
    const item = Object.getOwnPropertyDescriptor(value, index);
    if (!item?.enumerable || !("value" in item)) {
      return undefined;
    }
    items.add(item.value);
  }
  const selected = allowed.filter((item) => items.has(item));
  return selected.length === value.length ? Object.freeze(selected) : undefined;
}

export function parseSafetyRiskCategories(
  value: unknown,
): readonly SafetyRiskCategory[] | undefined {
  return checkedList(value, categories);
}

export function parseClassification(
  value: unknown,
  classifierVersion: string,
): Resolved | undefined {
  if (
    !plainRecord(value) ||
    value.policyVersion !== SAFETY_INPUT_POLICY_VERSION ||
    value.classifierVersion !== classifierVersion
  ) {
    return undefined;
  }
  const common = ["decision", "policyVersion", "classifierVersion"];
  switch (value.decision) {
    case "CLEAR_FOR_DECLARED_USE":
      return exactKeys(value, common)
        ? { decision: value.decision }
        : undefined;
    case "PROFESSIONAL_BOUNDARY": {
      if (exactKeys(value, common)) {
        return { decision: value.decision, tags: Object.freeze([]) };
      }
      const result = checkedList(value.tags, tags);
      return result && exactKeys(value, [...common, "tags"])
        ? { decision: value.decision, tags: result }
        : undefined;
    }
    case "HIGH_RISK": {
      const result = parseSafetyRiskCategories(value.categories);
      return result?.length && exactKeys(value, [...common, "categories"])
        ? { decision: value.decision, categories: result }
        : undefined;
    }
    default:
      return undefined;
  }
}
