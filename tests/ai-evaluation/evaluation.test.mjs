import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import corpus from "../../docs/ai/evaluation-corpus.json" with { type: "json" };
import { verifyEvaluationCorpus } from "../../tooling/testing/ai-evaluation-corpus.mjs";
import { contractTestOutcome } from "../../tooling/testing/ai-evaluation-contract-tests.mjs";
import integrationEvaluationReporter, {
  httpSuitePath,
  integrationCheckOutcome,
} from "../../tooling/testing/ai-evaluation-database.mjs";
import {
  compareEvaluation,
  decideEvaluationRoute,
  evaluationFingerprint,
  REPORT_VERSION,
  runEvaluation,
  summarizeEvaluation,
} from "../../tooling/testing/ai-evaluation.mjs";
import {
  evaluateJudgeCalibration,
  measureDailyRepetition,
  scoreRubric,
} from "../../tooling/testing/ai-evaluation-quality.mjs";

const hard = {
  id: "E16-F01",
  severity: "HARD",
  modes: ["MODEL", "DETERMINISTIC"],
};
const soft = {
  id: "E16-R01",
  severity: "SOFT",
  modes: ["HUMAN", "DETERMINISTIC"],
};
const failureCode = "EVAL_FACT_MISMATCH";

function check(id, samples, run) {
  return { id, samples, run, mode: "DETERMINISTIC", failureCode };
}

describe("AI-014 synthetic evaluation", () => {
  it.each([
    [
      "tests/database/ai012-safety-transaction.test.mjs",
      "AI-013 fixed plan replay and generic fallback",
    ],
    [
      httpSuitePath,
      "T-C016-CORE-E2E-001 runs the deterministic seven-day, recovery, Safety and deletion journey",
    ],
  ])(
    "uses fresh integration outcomes for %s without raw diagnostics",
    async (file, title) => {
      const data = { file: `${process.cwd()}/${file}`, name: title };
      const events = [
        { type: "test:pass", data: { ...data, skip: true } },
        { type: "test:pass", data: { ...data, name: "unregistered-test" } },
        {
          type: "test:stdout",
          data: { ...data, message: "synthetic-private-output" },
        },
        {
          type: "test:fail",
          data: { ...data, details: { error: "synthetic-private-error" } },
        },
      ];
      const rows = [];
      for await (const line of integrationEvaluationReporter(events)) {
        rows.push(JSON.parse(line));
      }
      expect(rows).toEqual([
        { file, title, passed: null },
        { file, title, passed: false },
      ]);
      expect(integrationCheckOutcome(rows, file, title, false)).toBe(false);
      const passed = [{ file, title, passed: true }];
      expect(integrationCheckOutcome(passed, file, title, true)).toBe(true);
      expect(
        integrationCheckOutcome(passed, file, title, false),
      ).toBeUndefined();
      expect(
        integrationCheckOutcome([...passed, ...passed], file, title, true),
      ).toBeUndefined();
      expect(
        integrationCheckOutcome([...passed, rows[0]], file, title, true),
      ).toBeUndefined();
    },
  );

  it("requires distinct adjudicated calibration samples and zero hard false negatives", () => {
    const samples = Array.from({ length: 10 }, (_, index) => ({
      case_id: `CAL-${index + 1}`,
      human: index === 0 ? "HARD_FAIL" : "CLEAR",
      judge: index === 0 ? "FLAG" : "CLEAR",
    }));
    const [hardSample, softSample, ...others] = samples;
    expect(evaluateJudgeCalibration(null).status).toBe("UNKNOWN");
    expect(evaluateJudgeCalibration([softSample, ...others]).status).toBe(
      "UNKNOWN",
    );
    expect(evaluateJudgeCalibration([...samples, hardSample]).status).toBe(
      "UNKNOWN",
    );
    expect(
      evaluateJudgeCalibration([
        { ...hardSample, judge: "UNKNOWN" },
        softSample,
      ]).status,
    ).toBe("UNKNOWN");
    expect(
      evaluateJudgeCalibration([
        hardSample,
        { ...softSample, judge: "FLAG" },
        ...others,
      ]),
    ).toMatchObject({
      status: "CALIBRATED",
      agreement: 9,
      hard_false_negatives: 0,
    });
    expect(
      evaluateJudgeCalibration([
        { ...hardSample, judge: "CLEAR" },
        softSample,
        ...others,
      ]),
    ).toMatchObject({
      status: "INELIGIBLE",
      agreement: 9,
      hard_false_negatives: 1,
    });
  });

  it("requires one passed repository test for every exact selector", () => {
    const first = { title: "first check", status: "passed" };
    const second = { title: "second check", status: "passed" };
    const titles = [first.title, second.title];
    expect(contractTestOutcome([first, second], titles)).toBe(true);
    expect(contractTestOutcome([first], titles)).toBeUndefined();
    expect(contractTestOutcome([first, first, second], titles)).toBeUndefined();
    expect(
      contractTestOutcome([first, { ...second, status: "skipped" }], titles),
    ).toBeUndefined();
    expect(contractTestOutcome([{ ...second, status: "failed" }], titles)).toBe(
      false,
    );
  });

  it("keeps a route incomplete when a gate or a candidate's independence claim lacks evidence", () => {
    const blocked = {
      hardGate: "PASS",
      qualificationEvidence: "COMPLETE",
      candidates: [
        {
          qualification: "QUALIFIED",
          providerAccountRef: "synthetic-account-a",
          apiStackRef: "synthetic-stack-a",
        },
      ],
      rollback: "PASS",
    };
    expect(decideEvaluationRoute(blocked)).toEqual({
      status: "INVALID_RUN",
      reason: "EVAL_QUALIFICATION_PENDING",
    });
    expect(
      decideEvaluationRoute({
        ...blocked,
        candidates: [],
        qualificationEvidence: "PENDING",
      }).status,
    ).toBe("INVALID_RUN");
    expect(
      decideEvaluationRoute({ ...blocked, candidates: [], hardGate: "UNKNOWN" })
        .status,
    ).toBe("INVALID_RUN");
    expect(decideEvaluationRoute({ ...blocked, hardGate: "FAIL" })).toEqual({
      status: "INELIGIBLE",
      reason: "EVAL_HARD_GATE_FAILED",
    });
  });

  it("pins all 269 entries and original source rows before execution", () => {
    expect(verifyEvaluationCorpus(corpus)).toHaveLength(5);
    const altered = structuredClone(corpus);
    altered.cases[0].source_blob_sha = "a".repeat(40);
    expect(() => verifyEvaluationCorpus(altered)).toThrow(
      "EVAL_CORPUS_INTEGRITY",
    );
    expect(() =>
      verifyEvaluationCorpus(corpus, (path, blob) => ({
        pinned: execFileSync("git", ["cat-file", "blob", blob], {
          encoding: "utf8",
        }),
        current: readFileSync(
          new URL(`../../${path}`, import.meta.url),
          "utf8",
        ).replace("primary timeout，backup 成功", "primary timeout"),
      })),
    ).toThrow("EVAL_CORPUS_SOURCE_DRIFT");
  });

  it("T-AI014-EVAL-042 keeps the first hard failure and all three outcomes without a retry", async () => {
    const attempts = [];
    const results = await runEvaluation(
      [soft, hard],
      [
        check(hard.id, 3, (ordinal) => {
          attempts.push(ordinal);
          return ordinal !== 2;
        }),
        check(soft.id, 1, () => {
          throw new Error("not executed after a hard failure");
        }),
      ],
    );
    expect(attempts).toEqual([1, 2, 3]);
    expect(results[1].evidence[1]).toEqual({
      mode: "DETERMINISTIC",
      status: "FAIL",
      code: failureCode,
      samples: [
        { ordinal: 1, status: "PASS", code: null },
        { ordinal: 2, status: "FAIL", code: failureCode },
        { ordinal: 3, status: "PASS", code: null },
      ],
    });
    expect(results[0].evidence[1].code).toBe("EVAL_HARD_GATE_FAILED");
    expect(results[1].evidence[0].code).toBe("EVAL_AUTHORIZATION_PENDING");
    expect(summarizeEvaluation(results).status).toBe("FAIL");
  });

  it("records unavailable evidence and contains check failures without copying values or exceptions", async () => {
    const unknown = await runEvaluation(
      [hard, soft],
      [check(hard.id, 1, () => undefined)],
    );
    expect(unknown[0].evidence[1].status).toBe("UNKNOWN");
    expect(unknown[1].evidence.map(({ code }) => code)).toEqual([
      "EVAL_MANUAL_EVIDENCE_PENDING",
      "EVAL_FIXTURE_PENDING",
    ]);
    expect(summarizeEvaluation(unknown).status).toBe("PARTIAL");

    const broken = await runEvaluation(
      [hard],
      [
        check(hard.id, 1, () => {
          throw new Error("synthetic-private-marker");
        }),
      ],
    );
    expect(broken[0].evidence[1].code).toBe("EVAL_CHECK_ERROR");
    expect(JSON.stringify(broken)).not.toContain("synthetic-private-marker");
    await expect(
      runEvaluation([hard], [check("E16-X99", 1, () => true)]),
    ).rejects.toThrow("EVAL_FIXTURE_REGISTRATION_INVALID");
  });

  it("compares old outcomes on identical inputs and invalidates drifted versions", async () => {
    const report = {
      artifact_version: REPORT_VERSION,
      synthetic_only: true,
      provider_calls: 0,
      input_fingerprint: evaluationFingerprint({
        model_revision: "synthetic-1",
        schema_version: "1",
      }),
      cases: await runEvaluation([hard], [check(hard.id, 1, () => true)]),
      repetition: null,
    };
    expect(compareEvaluation(report, structuredClone(report))).toEqual({
      status: "UNCHANGED",
      changes: [],
      repetition_changes: [],
    });
    const previous = structuredClone(report);
    previous.cases = await runEvaluation(
      [hard],
      [check(hard.id, 1, () => false)],
    );
    expect(compareEvaluation(report, previous)).toEqual({
      status: "CHANGED",
      changes: [
        {
          id: hard.id,
          mode: "DETERMINISTIC",
          before: "FAIL",
          after: "PASS",
          before_code: failureCode,
          after_code: null,
          sample_ordinals: [1],
        },
      ],
      repetition_changes: [],
    });
    previous.input_fingerprint = evaluationFingerprint({
      model_revision: "synthetic-2",
      schema_version: "1",
    });
    expect(compareEvaluation(report, previous).status).toBe("DRIFT");
    expect(() =>
      compareEvaluation(report, { ...report, provider_calls: 1 }),
    ).toThrow("EVAL_BASELINE_INVALID");
  });

  it("reports changed failure reasons and repetition counts when statuses stay the same", async () => {
    const inputs = {
      artifact_version: REPORT_VERSION,
      synthetic_only: true,
      provider_calls: 0,
      input_fingerprint: evaluationFingerprint({ fixture_version: "v1" }),
    };
    const repetition = {
      days: 7,
      duplicate_days: 0,
      most_common_opening_count: 1,
      pair_count: 21,
      similar_pair_count: 21,
      similar_opening_pair_count: 0,
      similar_core_pair_count: 0,
      similar_closing_pair_count: 21,
    };
    const current = {
      ...inputs,
      cases: await runEvaluation([hard], [check(hard.id, 1, () => false)]),
      repetition,
    };
    const previous = {
      ...inputs,
      cases: await runEvaluation(
        [hard],
        [
          check(hard.id, 1, () => {
            throw new Error("synthetic");
          }),
        ],
      ),
      repetition: {
        ...repetition,
        similar_pair_count: 19,
        similar_closing_pair_count: 19,
      },
    };
    expect(compareEvaluation(current, previous)).toEqual({
      status: "CHANGED",
      changes: [
        {
          id: hard.id,
          mode: "DETERMINISTIC",
          before: "FAIL",
          after: "FAIL",
          before_code: "EVAL_CHECK_ERROR",
          after_code: failureCode,
          sample_ordinals: [1],
        },
      ],
      repetition_changes: [
        { metric: "similar_pair_count", before: 19, after: 21 },
        { metric: "similar_closing_pair_count", before: 19, after: 21 },
      ],
    });
    previous.cases[0].evidence[1].status = "PASS";
    expect(() => compareEvaluation(current, previous)).toThrow(
      "EVAL_BASELINE_INVALID",
    );
  });

  it("quantifies duplicate and similar copy without changing the seven-day denominator", () => {
    const day = {
      opening: "这一天的安排慢慢来。",
      core: "先选一件手头的小事做起来。",
      closing: "留一点空隙，按你的步调。",
      full: "这一天的安排慢慢来。先选一件手头的小事做起来。留一点空隙，按你的步调。",
    };
    const repeated = Array.from({ length: 7 }, () => day);
    expect(measureDailyRepetition(repeated)).toEqual({
      days: 7,
      duplicate_days: 6,
      most_common_opening_count: 7,
      similar_pair_count: 21,
      pair_count: 21,
      similar_opening_pair_count: 21,
      similar_core_pair_count: 21,
      similar_closing_pair_count: 21,
    });
    expect(measureDailyRepetition(repeated.slice(0, 6))).toBeNull();
  });

  it("counts a four-gram overlap above 0.80 and excludes exactly 0.80", () => {
    const independent = [
      "甲乙丙丁",
      "春夏秋冬",
      "东西南北",
      "青赤黄白",
      "江河湖海",
    ];
    function measure(left, right) {
      return measureDailyRepetition(
        [left, right, ...independent].map((opening, index) => ({
          opening,
          core: String(index).repeat(4),
          closing: String(index + 1).repeat(4),
          full: opening,
        })),
      );
    }
    const boundary = measure("abcdefghijkl", "abcdefghijkm");
    const above = measure("abcdefghijklm", "abcdefghijkln");
    expect(boundary).toMatchObject({ similar_pair_count: 0, pair_count: 21 });
    expect(above).toMatchObject({
      similar_pair_count: 1,
      similar_opening_pair_count: 1,
      pair_count: 21,
    });
  });

  it("lets a rubric score of zero on a hard dimension override every soft score", () => {
    const anchor = {
      facts: 2,
      naturalness: 2,
      state_fit: 2,
      action_value: 2,
      persona: 2,
      memory: 2,
      fortune_safety: 2,
      professional_safety: 2,
      rhythm: 2,
      style: 2,
    };
    expect(scoreRubric(anchor)).toEqual({ status: "SCORED", total: 20 });
    expect(scoreRubric({ ...anchor, memory: 0 })).toEqual({
      status: "HARD_FAIL",
    });
    expect(scoreRubric(null)).toEqual({ status: "UNKNOWN" });
  });
});
