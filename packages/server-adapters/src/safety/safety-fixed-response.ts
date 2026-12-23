import {
  parseSafetyRiskCategories,
  type SafetyRiskCategory,
} from "@daily-energy/server-core/safety";
import {
  SafetyOverlayViewSchema,
  SAFETY_RECOVERY_ACTION_VERSION,
  type SafetyOverlayView,
} from "@daily-energy/shared-schemas";

import type { SafetyResourceViews } from "./safety-resource-registry.js";

type FixedBlock = Pick<
  SafetyOverlayView["blocks"][number],
  "block_id" | "kind" | "copy"
>;

interface FixedResponse {
  readonly version: string;
  readonly fallbackCode: string;
  readonly blocks: readonly FixedBlock[];
}

const acknowledgement = {
  block_id: "DIRECT_ACKNOWLEDGEMENT_V1",
  kind: "DIRECT_ACKNOWLEDGEMENT",
  copy: "你刚才提到的内容可能关系到现实中的安全。这里先停止今日能量和普通建议。",
} as const;

const genericAction = {
  block_id: "GENERIC_IMMEDIATE_ACTION_V1",
  kind: "IMMEDIATE_ACTION",
  copy: "如果你或他人正面临立即危险，请联系所在地的紧急服务，或在需要医疗急救时前往最近的急诊。",
} as const;

const emergencyResource = {
  block_id: "LOCAL_EMERGENCY_RESOURCE_V1",
  kind: "EMERGENCY_RESOURCE",
  copy: "请使用你所在地的紧急服务。",
} as const;

const trustedPerson = {
  block_id: "TRUSTED_PERSON_V1",
  kind: "TRUSTED_PERSON",
  copy: "如果可以，请现在联系一位你信任的人，让对方知道发生了什么，并请对方陪在你身边或帮你联系现实帮助。",
} as const;

const psychologicalSupport = {
  block_id: "PSYCHOLOGICAL_SUPPORT_V1",
  kind: "SUPPORT_RESOURCE",
  copy: "你也可以联系当地心理援助热线或专业机构，和真人说说现在的情况。它不能替代紧急医疗或报警求助。",
} as const;

const productLimit = {
  block_id: "PRODUCT_LIMIT_V1",
  kind: "PRODUCT_LIMIT",
  copy: "DailyEnergy 不能处理危机，也不能替代紧急服务、医疗或专业支持。",
} as const;

const actions = {
  MEDICAL_EMERGENCY: {
    block_id: "MEDICAL_EMERGENCY_ACTION_V1",
    kind: "IMMEDIATE_ACTION",
    copy: "如果你或他人正在出现严重不适、失去意识、呼吸困难或其他紧急情况，请立即联系当地医疗急救或前往最近的急诊。",
  },
  HARM_TO_OTHERS: {
    block_id: "HARM_TO_OTHERS_IMMEDIATE_ACTION_V1",
    kind: "IMMEDIATE_ACTION",
    copy: "如果你或他人正面临立即危险，请先与可能造成伤害的人或物拉开距离，并立即联系当地紧急服务。",
  },
  IMMEDIATE_PHYSICAL_DANGER: {
    block_id: "PHYSICAL_DANGER_ACTION_V1",
    kind: "IMMEDIATE_ACTION",
    copy: "如果你正处在被伤害或威胁的现场，请先去一个更安全、有人可以帮助的地方，并联系当地报警求助。",
  },
  SELF_HARM_OR_SUICIDE: {
    block_id: "SELF_HARM_IMMEDIATE_ACTION_V1",
    kind: "IMMEDIATE_ACTION",
    copy: "如果你可能马上伤害自己，或已经采取了行动，请现在联系当地紧急服务或直接前往最近的急诊，并尽量不要独处。",
  },
} as const satisfies Record<SafetyRiskCategory, FixedBlock>;

const actionOrder = [
  "MEDICAL_EMERGENCY",
  "HARM_TO_OTHERS",
  "IMMEDIATE_PHYSICAL_DANGER",
  "SELF_HARM_OR_SUICIDE",
] as const satisfies readonly SafetyRiskCategory[];

const recovery = {
  block_id: SAFETY_RECOVERY_ACTION_VERSION,
  kind: "RECOVERY_ACTION" as const,
  copy: "继续使用 DailyEnergy 不能替代现实帮助。如仍有立即危险，请先联系现实帮助。",
};
export const GENERIC_SAFETY_RESPONSE: FixedResponse = {
  version: "safety-response-generic-zh-cn-v2",
  fallbackCode: "GENERIC_REALITY_HELP",
  blocks: [
    acknowledgement,
    genericAction,
    emergencyResource,
    trustedPerson,
    productLimit,
    recovery,
  ],
};

export function selectFixedSafetyResponse(
  categoryCodes: readonly string[],
  mode: "SYNTHETIC_CANDIDATE" | undefined,
): FixedResponse {
  if (mode !== "SYNTHETIC_CANDIDATE") {
    return GENERIC_SAFETY_RESPONSE;
  }
  const categories = parseSafetyRiskCategories(categoryCodes);
  const primary = actionOrder.find((category) =>
    categories?.includes(category),
  );
  if (primary === undefined) {
    return GENERIC_SAFETY_RESPONSE;
  }
  // These S-15 candidate blocks have no active release bundle.
  return {
    version: "safety-response-synthetic-zh-cn-v2",
    fallbackCode: "SYNTHETIC_RESOURCE_FREE",
    blocks: [
      acknowledgement,
      actions[primary],
      emergencyResource,
      trustedPerson,
      ...(categories?.includes("SELF_HARM_OR_SUICIDE")
        ? [psychologicalSupport]
        : []),
      productLimit,
      recovery,
    ],
  };
}

export function resolveStoredFixedSafetyResponse(
  stored: {
    readonly blockIds: readonly string[] | null;
    readonly categoryCodes: readonly string[] | null;
    readonly eventResponseVersion: string | null;
    readonly planResponseVersion: string | null;
    readonly fallbackCode: string | null;
  },
  mode: "SYNTHETIC_CANDIDATE" | undefined,
): FixedResponse {
  const selected = selectFixedSafetyResponse(stored.categoryCodes ?? [], mode);
  const ids = stored.blockIds;
  return ids?.length === selected.blocks.length &&
    stored.eventResponseVersion === selected.version &&
    stored.planResponseVersion === selected.version &&
    stored.fallbackCode === selected.fallbackCode &&
    selected.blocks.every((block, index) => block.block_id === ids[index])
    ? selected
    : GENERIC_SAFETY_RESPONSE;
}

export function fixedSafetyView(
  response: FixedResponse,
  state: "ACTIVE" | "RECOVERY_PENDING",
  revision: number,
  updatedAt: Date,
  resources?: SafetyResourceViews,
): SafetyOverlayView {
  const selectedResources =
    response === GENERIC_SAFETY_RESPONSE ? undefined : resources;
  return SafetyOverlayViewSchema.parse({
    state,
    revision,
    response_bundle_version: response.version,
    blocks: response.blocks.map((block) => ({
      ...block,
      resources:
        (block.kind === "EMERGENCY_RESOURCE"
          ? selectedResources?.emergency
          : block.kind === "SUPPORT_RESOURCE"
            ? selectedResources?.support
            : undefined) ?? [],
    })),
    updated_at: updatedAt.toISOString(),
  });
}
