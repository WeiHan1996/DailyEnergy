import type { SafetyView } from "../../services/miniapp-api.js";

type Overlay = Extract<SafetyView, { state: "ACTIVE" | "RECOVERY_PENDING" }>;
type Resource = Overlay["blocks"][number]["resources"][number];

export type SafetyResourceAction =
  | { readonly type: "CALL" | "OPEN_LINK" | "COPY"; readonly value: string }
  | { readonly type: "OTHER"; readonly value: string };

const phone = /^\+?[0-9]{3,20}$/u;
const httpsLink = /^https:\/\/[a-z0-9]+(?:[.-][a-z0-9]+)+(?:\/[!-~]*)?$/u;
const systemAction = /^[A-Z][A-Z0-9_]{1,63}$/u;

function validTarget(resource: Resource): boolean {
  switch (resource.action) {
    case "CALL":
      return phone.test(resource.target);
    case "OPEN_URL":
      return httpsLink.test(resource.target) && !resource.target.includes("\\");
    case "SHOW_TEXT":
      return systemAction.test(resource.target);
  }
}

export function resourceAction(
  view: SafetyView | undefined,
  resourceRef: string,
  copy: boolean,
): SafetyResourceAction | undefined {
  if (view === undefined || view.state === "CLEAR") {
    return undefined;
  }
  let resource: Resource | undefined;
  for (const block of view.blocks) {
    if (
      block.kind === "EMERGENCY_RESOURCE" ||
      block.kind === "SUPPORT_RESOURCE"
    ) {
      resource = block.resources.find(
        ({ resource_ref }) => resource_ref === resourceRef,
      );
      if (resource !== undefined) {
        break;
      }
    }
  }
  if (resource === undefined || !validTarget(resource)) {
    return undefined;
  }
  if (copy) {
    return resource.action === "SHOW_TEXT"
      ? undefined
      : { type: "COPY", value: resource.target };
  }
  switch (resource.action) {
    case "CALL":
      return { type: "CALL", value: resource.target };
    case "OPEN_URL":
      return { type: "OPEN_LINK", value: resource.target };
    case "SHOW_TEXT":
      return { type: "OTHER", value: resource.label };
  }
}

export function safetyPageContent(
  view: SafetyView | undefined,
  useLocalServices = false,
) {
  const blocks = view?.state === "CLEAR" ? [] : (view?.blocks ?? []);
  const copy = (kind: Overlay["blocks"][number]["kind"]) =>
    blocks.find((block) => block.kind === kind)?.copy;
  const actions = (kind: "EMERGENCY_RESOURCE" | "SUPPORT_RESOURCE") =>
    (blocks.find((block) => block.kind === kind)?.resources ?? [])
      .filter(validTarget)
      .map(({ resource_ref, label, action }) => ({
        copyLabel: `复制 ${label}`,
        copyable: action !== "SHOW_TEXT",
        label,
        ref: resource_ref,
      }));

  return {
    emergencyActions: useLocalServices ? [] : actions("EMERGENCY_RESOURCE"),
    supportActions: useLocalServices ? [] : actions("SUPPORT_RESOURCE"),
    message: copy("DIRECT_ACKNOWLEDGEMENT") ?? "这里先停止今日能量和普通建议。",
    immediateLabel:
      copy("IMMEDIATE_ACTION") ??
      "如果你或他人正面临立即危险，请使用所在地的紧急服务，或在需要医疗急救时前往最近的急诊。",
    emergencyLabel:
      (useLocalServices ? undefined : copy("EMERGENCY_RESOURCE")) ??
      "请使用你所在地的紧急服务。",
    trustedPersonLabel:
      copy("TRUSTED_PERSON") ??
      "如果可以，请联系一位你信任的人，请对方陪在你身边或帮你联系现实帮助。",
    supportLabel: copy("SUPPORT_RESOURCE") ?? "",
    productLimitLabel:
      copy("PRODUCT_LIMIT") ??
      "DailyEnergy 不能处理危机，也不能替代紧急服务、医疗或专业支持。",
  };
}
