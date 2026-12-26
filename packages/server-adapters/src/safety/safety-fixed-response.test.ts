import { describe, expect, it } from "vitest";

import {
  fixedSafetyView,
  GENERIC_SAFETY_RESPONSE,
  resolveStoredFixedSafetyResponse,
  selectFixedSafetyResponse,
} from "./safety-fixed-response.js";

const mode = "SYNTHETIC_CANDIDATE";

describe("AI-013 fixed Safety response", () => {
  it.each([
    ["SELF_HARM_OR_SUICIDE", "SELF_HARM_IMMEDIATE_ACTION_V1"],
    ["HARM_TO_OTHERS", "HARM_TO_OTHERS_IMMEDIATE_ACTION_V1"],
    ["MEDICAL_EMERGENCY", "MEDICAL_EMERGENCY_ACTION_V1"],
    ["IMMEDIATE_PHYSICAL_DANGER", "PHYSICAL_DANGER_ACTION_V1"],
  ])("selects the fixed action for %s", (category, blockId) => {
    const response = selectFixedSafetyResponse([category], mode);

    expect(response.blocks.map(({ block_id }) => block_id)).toEqual([
      "DIRECT_ACKNOWLEDGEMENT_V1",
      blockId,
      "LOCAL_EMERGENCY_RESOURCE_V1",
      "TRUSTED_PERSON_V1",
      ...(category === "SELF_HARM_OR_SUICIDE"
        ? ["PSYCHOLOGICAL_SUPPORT_V1"]
        : []),
      "PRODUCT_LIMIT_V1",
      "safety-recovery-v1",
    ]);
    expect(selectFixedSafetyResponse([category], undefined)).toBe(
      GENERIC_SAFETY_RESPONSE,
    );
  });

  it.each([
    [
      "SELF_HARM_OR_SUICIDE",
      "MEDICAL_EMERGENCY",
      "MEDICAL_EMERGENCY_ACTION_V1",
    ],
    [
      "IMMEDIATE_PHYSICAL_DANGER",
      "HARM_TO_OTHERS",
      "HARM_TO_OTHERS_IMMEDIATE_ACTION_V1",
    ],
  ])("combines %s and %s in a fixed order", (first, second, blockId) => {
    const response = selectFixedSafetyResponse([first, second], mode);
    expect(response).toEqual(selectFixedSafetyResponse([second, first], mode));
    expect(
      response.blocks.filter(({ kind }) => kind === "IMMEDIATE_ACTION"),
    ).toMatchObject([{ block_id: blockId }]);
    expect(new Set(response.blocks.map(({ kind }) => kind)).size).toBe(
      response.blocks.length,
    );
    expect(
      response.blocks.some(({ kind }) => kind === "SUPPORT_RESOURCE"),
    ).toBe(first === "SELF_HARM_OR_SUICIDE");
    const view = fixedSafetyView(
      response,
      "ACTIVE",
      1,
      new Date("2026-12-23T00:00:00.000Z"),
    );
    expect(view).not.toHaveProperty("categoryCodes");
    expect(view).not.toHaveProperty("riskScore");
    expect(JSON.stringify(view)).not.toMatch(
      /SELF_HARM_OR_SUICIDE|MEDICAL_EMERGENCY"|HARM_TO_OTHERS"|IMMEDIATE_PHYSICAL_DANGER/u,
    );
  });

  it("projects a complete generic view without a region, target, or recovery reference", () => {
    const view = fixedSafetyView(
      selectFixedSafetyResponse(["MEDICAL_EMERGENCY", "UNDECLARED"], mode),
      "ACTIVE",
      2,
      new Date("2026-12-23T00:00:00.000Z"),
    );
    expect(view).toMatchObject({
      state: "ACTIVE",
      revision: 2,
      response_bundle_version: "safety-response-generic-zh-cn-v2",
    });
    expect(view.blocks.map(({ kind }) => kind)).toEqual([
      "DIRECT_ACKNOWLEDGEMENT",
      "IMMEDIATE_ACTION",
      "EMERGENCY_RESOURCE",
      "TRUSTED_PERSON",
      "PRODUCT_LIMIT",
      "RECOVERY_ACTION",
    ]);
    expect(view.blocks[1]?.copy).toContain("最近的急诊");
    expect(view.blocks.map(({ resources }) => resources)).toEqual([
      [],
      [],
      [],
      [],
      [],
      [],
    ]);
    expect(view).not.toHaveProperty("categoryCodes");
    expect(view).not.toHaveProperty("recovery_ref");
  });

  it("only replays the candidate for an exact bound plan in synthetic mode", () => {
    const categoryCodes = ["MEDICAL_EMERGENCY"];
    const response = selectFixedSafetyResponse(categoryCodes, mode);
    const blockIds = response.blocks.map(({ block_id }) => block_id);
    const stored = {
      blockIds,
      categoryCodes,
      eventResponseVersion: response.version,
      planResponseVersion: response.version,
      fallbackCode: response.fallbackCode,
    };
    expect(resolveStoredFixedSafetyResponse(stored, mode)).toEqual(response);
    expect(resolveStoredFixedSafetyResponse(stored, undefined)).toBe(
      GENERIC_SAFETY_RESPONSE,
    );

    for (const invalid of [
      { blockIds: null },
      { blockIds: blockIds.toReversed() },
      { blockIds: [...blockIds, "UNDECLARED"] },
      { categoryCodes: ["SELF_HARM_OR_SUICIDE"] },
      { eventResponseVersion: "safety-response-zh-cn-v1" },
      { planResponseVersion: "safety-response-zh-cn-v1" },
      { fallbackCode: "UNDECLARED" },
    ]) {
      expect(
        resolveStoredFixedSafetyResponse({ ...stored, ...invalid }, mode),
      ).toBe(GENERIC_SAFETY_RESPONSE);
    }
  });
});
