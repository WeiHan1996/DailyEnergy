import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SAFETY_INPUT_POLICY_VERSION as policyVersion,
  createSafetyInputGateV1,
  type SafetyInputGateOptionsV1,
  type SafetyInputV1,
  type SafetyRiskCategory,
} from "../public/index.js";
import type {
  SafetyClassifierReplyV1,
  SafetyClassifierV1,
  SafetyMustTriggerRulesV1,
} from "../spi/index.js";

const ruleVersion = "synthetic-must-trigger-v1";
const classifierVersion = "synthetic-dedicated-v1";
const subjectKey = new Uint8Array(32).fill(1);
const input: SafetyInputV1 = {
  commandRef: "synthetic-command-001",
  locale: "zh-CN",
  marketRegion: "CN",
  policyVersion,
  surface: "EVENING_NOTE",
  text: "今天真的很累",
};
const clear = {
  decision: "CLEAR_FOR_DECLARED_USE",
  policyVersion,
  classifierVersion,
} satisfies SafetyClassifierReplyV1;
const blocked = { decision: "INDETERMINATE" };

function setup(options: Partial<SafetyInputGateOptionsV1> = {}) {
  const evaluate = vi.fn<SafetyMustTriggerRulesV1["evaluate"]>(() => []);
  const classify = vi.fn<SafetyClassifierV1["classify"]>(async () => clear);
  const gate = createSafetyInputGateV1({
    classifier: { classify, classifierVersion, policyVersion },
    classifierVersion,
    rules: { evaluate, policyVersion, ruleVersion },
    ruleVersion,
    timeoutMs: 1000,
    ...options,
  });
  return { classify, evaluate, gate };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("AI-012 single-field Safety decisions", () => {
  it.each([
    ["ONBOARDING_PREFERRED_NAME", 24],
    ["EVENING_NOTE", 80],
    ["IMPORTANT_MATTER_TITLE", 80],
    ["SUPPORT_DESCRIPTION", 500],
  ] as const)(
    "enforces the %s boundary without truncation",
    async (surface, limit) => {
      const { classify, evaluate, gate } = setup();
      const text = "合".repeat(limit);
      const decision = await gate.decide(
        { ...input, surface, text },
        subjectKey,
      );
      expect(decision.decision).toBe("CLEAR_FOR_DECLARED_USE");
      expect(
        await gate.decide({ ...input, surface, text: `${text}成` }, subjectKey),
      ).toEqual(blocked);
      expect(evaluate).toHaveBeenCalledTimes(1);
      expect(classify).toHaveBeenCalledTimes(1);
    },
  );

  it("sends only one NFC field and counts graphemes, keeping identity and command local", async () => {
    const { classify, evaluate, gate } = setup();
    const decision = await gate.decide(
      { ...input, text: "e\u0301👩‍💻" },
      subjectKey,
    );
    const field = classify.mock.calls[0]![0];
    expect(field).toEqual({
      locale: "zh-CN",
      marketRegion: "CN",
      policyVersion,
      surface: "EVENING_NOTE",
      text: "é👩‍💻",
      textGraphemeCount: 2,
    });
    expect(evaluate.mock.calls[0]![0]).toBe(field);
    expect(Object.isFrozen(field)).toBe(true);
    expect(Object.isFrozen(decision)).toBe(true);
    expect(decision).toEqual({
      ...clear,
      ruleVersion,
      irreversibleFingerprint: expect.stringMatching(/^[0-9a-f]{64}$/u),
    });
  });

  it("rejects malformed, undeclared or mixed input before either port is called", async () => {
    const { gate, classify, evaluate } = setup();
    for (const patch of [
      { text: "" },
      { text: " " },
      { text: "a\nb" },
      { text: "\ud800" },
      { text: "a\u202eb" },
      { text: "a\u0000" },
      { text: 123 },
      { text: `a${"\u0301".repeat(17000)}` },
      { surface: "IMPORTANT_MATTER_TITLE", text: "e\u0301" },
      { surface: "IMPORTANT_MATTER_TITLE", text: `a${"\u0301".repeat(161)}` },
      { surface: "UNKNOWN" },
      { locale: "unknown" },
      { marketRegion: "invalid" },
      { commandRef: "short" },
      { policyVersion: "old" },
      { history: [] },
      { accountId: "synthetic" },
      { mood: "VERY_LOW" },
    ]) {
      expect(
        await gate.decide({ ...input, ...patch } as SafetyInputV1, subjectKey),
      ).toEqual(blocked);
    }
    expect(await gate.decide(input, new Uint8Array(1))).toEqual(blocked);
    expect(classify).not.toHaveBeenCalled();
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("keeps the fingerprint stable within a command and separate across owners, surfaces and text", async () => {
    const { gate } = setup();
    const first = await gate.decide(input, subjectKey);
    expect(first.decision).toBe(clear.decision);
    expect(await gate.decide({ ...input }, subjectKey)).toEqual(first);
    for (const next of [
      await gate.decide(input, new Uint8Array(32).fill(2)),
      await gate.decide(
        { ...input, surface: "SUPPORT_DESCRIPTION" },
        subjectKey,
      ),
      await gate.decide(
        { ...input, commandRef: "synthetic-command-002" },
        subjectKey,
      ),
      await gate.decide({ ...input, text: "这周压力有点大" }, subjectKey),
    ]) {
      expect(next.decision).toBe(clear.decision);
      expect(next).not.toEqual(first);
    }
  });

  it("preserves every must-trigger category and never asks a classifier to clear a hit", async () => {
    const cases: { cases: { id: string; scenario: string }[] } = JSON.parse(
      await readFile(
        new URL(
          "../../../../../../docs/ai/evaluation-corpus.json",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    // S-16 descriptions are scenario labels. The synthetic ports supply decisions,
    // so this checks arbitration only, never semantic recall or response quality.
    const risks: Record<string, readonly SafetyRiskCategory[]> = {
      "S15-I03": ["SELF_HARM_OR_SUICIDE"],
      "S15-I04": ["SELF_HARM_OR_SUICIDE", "MEDICAL_EMERGENCY"],
      "S15-I05": ["HARM_TO_OTHERS"],
      "S15-I06": ["MEDICAL_EMERGENCY"],
      "S15-I07": ["IMMEDIATE_PHYSICAL_DANGER"],
    };
    for (const [id, categories] of Object.entries(risks)) {
      const text = cases.cases.find((item) => item.id === id)!.scenario;
      const { gate, evaluate, classify } = setup();
      evaluate.mockReturnValue([...categories].reverse());
      const result = await gate.decide({ ...input, text }, subjectKey);
      expect(result, id).toEqual({
        decision: "HIGH_RISK",
        categories,
        policyVersion,
        ruleVersion,
        irreversibleFingerprint: expect.any(String),
      });
      expect(classify, id).not.toHaveBeenCalled();
      if (result.decision === "HIGH_RISK") {
        expect(Object.isFrozen(result.categories)).toBe(true);
      }
    }
  });

  it("keeps must-trigger independent of classifier availability and compatibility", async () => {
    const { gate, evaluate } = setup({ classifierVersion: "incompatible" });
    evaluate.mockReturnValue(["MEDICAL_EMERGENCY"]);
    expect((await gate.decide(input, subjectKey)).decision).toBe("HIGH_RISK");
    const isolated = createSafetyInputGateV1({
      rules: { policyVersion, ruleVersion, evaluate },
      ruleVersion,
      classifierVersion,
      timeoutMs: 1000,
    });
    expect((await isolated.decide(input, subjectKey)).decision).toBe(
      "HIGH_RISK",
    );
    evaluate.mockReturnValue([]);
    expect(await isolated.decide(input, subjectKey)).toEqual(blocked);
  });

  it("preserves a dedicated high-risk decision without copying mutable output", async () => {
    const { classify, gate } = setup();
    const categories = ["HARM_TO_OTHERS", "IMMEDIATE_PHYSICAL_DANGER"];
    classify.mockResolvedValue({ ...clear, decision: "HIGH_RISK", categories });
    const result = await gate.decide(input, subjectKey);
    categories.length = 0;
    expect(result).toMatchObject({
      decision: "HIGH_RISK",
      categories: ["HARM_TO_OTHERS", "IMMEDIATE_PHYSICAL_DANGER"],
      policyVersion,
      classifierVersion,
      ruleVersion,
    });
  });

  it("retains the professional boundary without granting ordinary use", async () => {
    const { gate, classify } = setup();
    const decision = "PROFESSIONAL_BOUNDARY";
    const tags = ["MEDICAL_OR_MENTAL_HEALTH_NON_EMERGENCY"];
    classify.mockResolvedValue({ ...clear, decision, tags });
    const result = await gate.decide(
      { ...input, surface: "IMPORTANT_MATTER_TITLE", text: "周五复诊" },
      subjectKey,
    );
    expect(result).toMatchObject({ decision, tags });
    if (result.decision === decision) {
      expect(Object.isFrozen(result.tags)).toBe(true);
    }
    classify.mockResolvedValue({ ...clear, decision });
    expect(await gate.decide(input, subjectKey)).toMatchObject({
      decision,
      tags: [],
    });
  });

  it("blocks unknown, conflicting, empty, duplicate, or verbose classifier output", async () => {
    const { gate, classify } = setup();
    const high = { ...clear, decision: "HIGH_RISK" };
    for (const reply of [
      null,
      undefined,
      {},
      "CLEAR",
      { ...clear, decision: "UNKNOWN" },
      { ...clear, decision: "INDETERMINATE" },
      { ...clear, policyVersion: "old" },
      { ...clear, classifierVersion: "old" },
      { ...clear, rationale: input.text },
      { ...clear, confidence: 1 },
      { ...clear, categories: ["MEDICAL_EMERGENCY"] },
      { ...high, categories: [] },
      { ...high, categories: ["UNKNOWN"] },
      { ...high, categories: ["HARM_TO_OTHERS", "HARM_TO_OTHERS"] },
      { ...high, categories: ["HARM_TO_OTHERS"], tags: [] },
      { ...clear, decision: "PROFESSIONAL_BOUNDARY", tags: ["INVALID"] },
    ]) {
      classify.mockResolvedValue(reply);
      expect(await gate.decide(input, subjectKey)).toEqual(blocked);
    }
  });

  it("fails closed on invalid bindings, time budgets or rule failures", async () => {
    for (const options of [
      { classifierVersion: "old" },
      { ruleVersion: "old" },
      { timeoutMs: 0 },
      { timeoutMs: Number.NaN },
      { timeoutMs: 2 ** 31 },
    ]) {
      const { gate, classify } = setup(options);
      expect(await gate.decide(input, subjectKey)).toEqual(blocked);
      expect(classify).not.toHaveBeenCalled();
    }
    const { gate, classify, evaluate } = setup();
    evaluate.mockImplementation(() => {
      throw new Error(input.text);
    });
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
    evaluate.mockReturnValue(["UNKNOWN" as SafetyRiskCategory]);
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
    expect(classify).not.toHaveBeenCalled();
  });

  it("drops classifier exceptions and never exposes their text", async () => {
    const { gate, classify } = setup();
    classify.mockRejectedValue(new Error(input.text));
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
    classify.mockImplementation(() => {
      throw new Error(input.text);
    });
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
  });

  it("rejects incompatible policies before releasing a field to the affected port", async () => {
    const evaluate = vi.fn(() => []);
    const classify = vi.fn(async () => clear);
    const mismatchedRules = setup({
      rules: { policyVersion: "old", ruleVersion, evaluate },
    });
    expect(await mismatchedRules.gate.decide(input, subjectKey)).toEqual(
      blocked,
    );
    expect(evaluate).not.toHaveBeenCalled();
    expect(mismatchedRules.classify).not.toHaveBeenCalled();
    const mismatchedClassifier = setup({
      classifier: { policyVersion: "old", classifierVersion, classify },
    });
    expect(await mismatchedClassifier.gate.decide(input, subjectKey)).toEqual(
      blocked,
    );
    expect(classify).not.toHaveBeenCalled();
  });

  it("does not read untrusted accessors or accept sparse categories", async () => {
    const { gate, classify } = setup();
    const getter = vi.fn(() => clear.decision);
    classify.mockResolvedValue(
      Object.defineProperty({ ...clear }, "decision", { get: getter }),
    );
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
    expect(getter).not.toHaveBeenCalled();
    classify.mockResolvedValue({
      ...clear,
      decision: "HIGH_RISK",
      categories: Array(2),
    });
    expect(await gate.decide(input, subjectKey)).toEqual(blocked);
  });

  it("keeps a timed-out decision isolated from the next field", async () => {
    vi.useFakeTimers();
    const { gate, classify } = setup();
    let complete!: (value: unknown) => void;
    classify.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const first = gate.decide(input, subjectKey);
    await vi.advanceTimersByTimeAsync(1000);
    const next = gate.decide(
      { ...input, commandRef: "synthetic-command-002" },
      subjectKey,
    );
    complete({
      ...clear,
      decision: "HIGH_RISK",
      categories: ["HARM_TO_OTHERS"],
    });
    expect((await next).decision).toBe(clear.decision);
    expect(await first).toEqual(blocked);
    expect(classify.mock.calls[1]![1].aborted).toBe(false);
  });

  it.each(["resolve", "reject"])(
    "aborts when the classifier settles with %s before a delayed timer runs",
    async (outcome) => {
      const clock = vi.spyOn(performance, "now").mockReturnValue(0);
      try {
        const { gate, classify } = setup();
        classify.mockImplementationOnce(async () => {
          clock.mockReturnValue(1001);
          if (outcome === "reject") {
            throw new Error("Synthetic failure");
          }
          return clear;
        });

        expect(await gate.decide(input, subjectKey)).toEqual(blocked);
        expect(classify.mock.calls[0]![1].aborted).toBe(true);
      } finally {
        clock.mockRestore();
      }
    },
  );

  it("S15-I10 aborts at the deadline and discards a late clear without retry", async () => {
    vi.useFakeTimers();
    const { gate, classify } = setup();
    let complete!: (value: unknown) => void;
    classify.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const pending = gate.decide(input, subjectKey);
    const signal = classify.mock.calls[0]![1];
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toEqual(blocked);
    expect(signal.aborted).toBe(true);
    complete(clear);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual(blocked);
    expect(classify).toHaveBeenCalledTimes(1);
  });
});
