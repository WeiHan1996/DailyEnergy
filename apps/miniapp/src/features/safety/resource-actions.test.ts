import { expect, it } from "vitest";

import type { SafetyView } from "../../services/miniapp-api.js";
import { resourceAction, safetyPageContent } from "./resource-actions.js";

const overlay = {
  blocks: [
    {
      block_id: "emergency-v1",
      copy: "请使用所在地的紧急服务。",
      kind: "EMERGENCY_RESOURCE",
      resources: [
        {
          action: "CALL",
          label: "合成电话",
          resource_ref: "test-call",
          target: "+000000000",
        },
        {
          action: "OPEN_URL",
          label: "合成链接",
          resource_ref: "test-open",
          target: "https://test.example.invalid/help",
        },
        {
          action: "OPEN_URL",
          label: "无效链接",
          resource_ref: "invalid",
          target: "https://first.example.invalid@other.example.invalid",
        },
      ],
    },
  ],
  response_bundle_version: "synthetic-v1",
  revision: 1,
  state: "ACTIVE",
  updated_at: "2026-12-23T00:00:00Z",
} satisfies SafetyView;

it("keeps core help visible without an online resource view", () => {
  const page = safetyPageContent(undefined);
  expect(page.immediateLabel).toContain("所在地的紧急服务");
  expect(page.trustedPersonLabel).toContain("信任的人");
  expect(page.productLimitLabel).toContain("DailyEnergy");
  expect(page.emergencyActions).toEqual([]);
});

it("projects labels and resolves only declared actions for explicit selections", () => {
  const page = safetyPageContent(overlay);
  expect(page.emergencyActions.map(({ ref }) => ref)).toEqual([
    "test-call",
    "test-open",
  ]);
  expect(JSON.stringify(page)).not.toContain("https://");
  expect(resourceAction(overlay, "test-call", false)).toEqual({
    type: "CALL",
    value: "+000000000",
  });
  expect(resourceAction(overlay, "test-open", false)).toEqual({
    type: "OPEN_LINK",
    value: "https://test.example.invalid/help",
  });
  expect(resourceAction(overlay, "test-open", true)).toEqual({
    type: "COPY",
    value: "https://test.example.invalid/help",
  });
  expect(resourceAction(overlay, "invalid", true)).toBeUndefined();
  expect(resourceAction(undefined, "test-call", false)).toBeUndefined();
});

it("lets users keep local emergency guidance without the configured market's actions", () => {
  const local = safetyPageContent(overlay, true);
  expect(local.emergencyActions).toEqual([]);
  expect(local.supportActions).toEqual([]);
  expect(local.emergencyLabel).toContain("所在地");
  expect(safetyPageContent(overlay).emergencyActions).toHaveLength(2);
});
