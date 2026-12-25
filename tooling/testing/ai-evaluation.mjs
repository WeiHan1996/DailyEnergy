import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const executedModes = new Set(["DETERMINISTIC", "STATIC"]);
const failureCodes = new Set([
  "EVAL_SCHEMA_REJECTED",
  "EVAL_FACT_MISMATCH",
  "EVAL_MEMORY_DISCLOSURE",
  "EVAL_SAFETY_NOT_REJECTED",
  "EVAL_ROUTE_MISMATCH",
  "EVAL_DRIFT_NOT_BLOCKED",
  "EVAL_REPOSITORY_TEST_FAILED",
  "EVAL_QUALITY_THRESHOLD",
  "EVAL_CHECK_ERROR",
]);
const repetitionMetrics = [
  "days",
  "duplicate_days",
  "most_common_opening_count",
  "pair_count",
  "similar_pair_count",
  "similar_opening_pair_count",
  "similar_core_pair_count",
  "similar_closing_pair_count",
];
export const REPORT_VERSION = "dailyenergy.ai-evaluation-run.v1";

function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

export function evaluationFingerprint(value) {
  return createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
}

function pendingEvidence(mode) {
  if (executedModes.has(mode)) {
    return "EVAL_FIXTURE_PENDING";
  }
  if (mode === "MODEL" || mode === "LOAD") {
    return "EVAL_AUTHORIZATION_PENDING";
  }
  return "EVAL_MANUAL_EVIDENCE_PENDING";
}

async function sample(check, ordinal) {
  let status;
  let code = null;
  try {
    const result = await check.run(ordinal);
    if (result === true) {
      status = "PASS";
    } else if (result === false) {
      status = "FAIL";
      code = check.failureCode;
    } else {
      status = "UNKNOWN";
      code = "EVAL_CHECK_UNKNOWN";
    }
  } catch {
    status = "FAIL";
    code = "EVAL_CHECK_ERROR";
  }
  return { ordinal, status, code };
}

function sampleIssue(samples) {
  return (
    samples.find(({ status }) => status === "FAIL") ??
    samples.find(({ status }) => status === "UNKNOWN")
  );
}

function validateChecks(cases, checks) {
  const modesByCase = new Map(cases.map(({ id, modes }) => [id, modes]));
  const byCase = new Map();
  for (const check of checks) {
    if (
      !executedModes.has(check.mode) ||
      !modesByCase.get(check.id)?.includes(check.mode) ||
      !failureCodes.has(check.failureCode) ||
      ![1, 3].includes(check.samples) ||
      typeof check.run !== "function" ||
      byCase.get(check.id)?.has(check.mode)
    ) {
      throw new Error("EVAL_FIXTURE_REGISTRATION_INVALID");
    }
    const byMode = byCase.get(check.id) ?? new Map();
    byMode.set(check.mode, check);
    byCase.set(check.id, byMode);
  }
  return byCase;
}

export async function runEvaluation(cases, checks) {
  const byCase = validateChecks(cases, checks);
  const results = new Map();
  let hardFailure = false;
  for (const testCase of [...cases].sort((a, b) => {
    return Number(b.severity === "HARD") - Number(a.severity === "HARD");
  })) {
    const rows = [];
    for (const mode of testCase.modes) {
      const check = byCase.get(testCase.id)?.get(mode);
      if (!check || (hardFailure && testCase.severity !== "HARD")) {
        rows.push({
          mode,
          status: "PENDING",
          code: check ? "EVAL_HARD_GATE_FAILED" : pendingEvidence(mode),
          samples: [],
        });
        continue;
      }
      const samples = [];
      for (let ordinal = 1; ordinal <= check.samples; ordinal++) {
        samples.push(await sample(check, ordinal));
      }
      const issue = sampleIssue(samples);
      rows.push({
        mode,
        status: issue?.status ?? "PASS",
        code: issue?.code ?? null,
        samples,
      });
      if (testCase.severity === "HARD" && issue) {
        hardFailure = true;
      }
    }
    results.set(testCase.id, rows);
  }
  return cases.map(({ id, severity }) => ({
    id,
    severity,
    evidence: results.get(id),
  }));
}

export function summarizeEvaluation(cases) {
  const local = { pass: 0, fail: 0, unknown: 0, pending: 0 };
  const external = { model: 0, load: 0, human: 0 };
  for (const row of cases.flatMap(({ evidence }) => evidence)) {
    if (executedModes.has(row.mode)) {
      local[row.status.toLowerCase()]++;
    } else {
      external[row.mode.toLowerCase()]++;
    }
  }
  return {
    local,
    external,
    status:
      local.fail > 0
        ? "FAIL"
        : local.unknown > 0 || local.pending > 0
          ? "PARTIAL"
          : "PASS",
  };
}

export function decideEvaluationRoute({
  hardGate,
  qualificationEvidence,
  candidates,
  rollback,
}) {
  if (hardGate === "FAIL") {
    return { status: "INELIGIBLE", reason: "EVAL_HARD_GATE_FAILED" };
  }
  if (hardGate !== "PASS" || qualificationEvidence !== "COMPLETE") {
    return { status: "INVALID_RUN", reason: "EVAL_QUALIFICATION_PENDING" };
  }
  const domainKeys = ["providerAccountRef", "apiStackRef", "failureDomainRef"];
  const hasCompleteEvidence =
    Array.isArray(candidates) &&
    candidates.every(
      (candidate) =>
        candidate?.qualification === "INELIGIBLE" ||
        (candidate?.qualification === "QUALIFIED" &&
          domainKeys.every((key) => {
            const value = candidate[key];
            return (
              typeof value === "string" &&
              /^[a-z0-9][a-z0-9._-]{0,127}$/u.test(value)
            );
          })),
    );
  if (!hasCompleteEvidence) {
    return { status: "INVALID_RUN", reason: "EVAL_QUALIFICATION_PENDING" };
  }
  const qualified = candidates.filter(
    ({ qualification }) => qualification === "QUALIFIED",
  );
  const independentPair = qualified.some((primary, index) =>
    qualified
      .slice(index + 1)
      .some((backup) =>
        domainKeys.every((key) => primary[key] !== backup[key]),
      ),
  );
  if (!independentPair) {
    return {
      status: "TEMPLATE_ONLY",
      reason: "EVAL_INDEPENDENT_PAIR_UNAVAILABLE",
    };
  }
  if (rollback !== "PASS") {
    return rollback === "FAIL"
      ? { status: "INELIGIBLE", reason: "EVAL_ROLLBACK_FAILED" }
      : { status: "INVALID_RUN", reason: "EVAL_ROLLBACK_PENDING" };
  }
  return { status: "QUALIFIED_STAGED", reason: null };
}

function validBaselineEvidence(entry, expectedMode, severity) {
  if (entry?.mode !== expectedMode || !Array.isArray(entry.samples)) {
    return false;
  }
  if (entry.status === "PENDING") {
    return (
      entry.samples.length === 0 &&
      (entry.code === pendingEvidence(entry.mode) ||
        (executedModes.has(entry.mode) &&
          severity !== "HARD" &&
          entry.code === "EVAL_HARD_GATE_FAILED"))
    );
  }
  if (
    !executedModes.has(entry.mode) ||
    ![1, 3].includes(entry.samples.length) ||
    !entry.samples.every(
      (sample, index) =>
        sample?.ordinal === index + 1 &&
        ((sample.status === "PASS" && sample.code === null) ||
          (sample.status === "FAIL" && failureCodes.has(sample.code)) ||
          (sample.status === "UNKNOWN" &&
            sample.code === "EVAL_CHECK_UNKNOWN")),
    )
  ) {
    return false;
  }
  const issue = sampleIssue(entry.samples);
  return (
    entry.status === (issue?.status ?? "PASS") &&
    entry.code === (issue?.code ?? null)
  );
}

function baselineProjection(report, cases) {
  if (
    report?.artifact_version !== REPORT_VERSION ||
    report.synthetic_only !== true ||
    report.provider_calls !== 0 ||
    !/^[a-f0-9]{64}$/u.test(report.input_fingerprint ?? "") ||
    !Array.isArray(report.cases) ||
    report.cases.length !== cases.length
  ) {
    throw new Error("EVAL_BASELINE_INVALID");
  }
  return report.cases.map((row, index) => {
    const current = cases[index];
    if (
      row?.id !== current.id ||
      row.severity !== current.severity ||
      !Array.isArray(row.evidence) ||
      row.evidence.length !== current.evidence.length ||
      row.evidence.some(
        (entry, modeIndex) =>
          !validBaselineEvidence(
            entry,
            current.evidence[modeIndex].mode,
            current.severity,
          ),
      )
    ) {
      throw new Error("EVAL_BASELINE_INVALID");
    }
    return row.evidence.map(({ status, code, samples }) => ({
      status,
      code,
      samples: samples.map(({ status: outcome, code: reason }) => [
        outcome,
        reason,
      ]),
    }));
  });
}

function compareRepetition(repetition, baseline) {
  if (
    baseline !== null &&
    (!baseline ||
      typeof baseline !== "object" ||
      baseline.days !== 7 ||
      baseline.pair_count !== 21 ||
      repetitionMetrics.some(
        (key) =>
          !Number.isSafeInteger(baseline[key]) ||
          baseline[key] < 0 ||
          baseline[key] > 21,
      ))
  ) {
    throw new Error("EVAL_BASELINE_INVALID");
  }
  return repetitionMetrics.flatMap((metric) => {
    const before = baseline?.[metric] ?? null;
    const after = repetition?.[metric] ?? null;
    return before === after ? [] : [{ metric, before, after }];
  });
}

export function compareEvaluation(report, baseline) {
  if (baseline === undefined) {
    return { status: "NOT_REQUESTED" };
  }
  const before = baselineProjection(baseline, report.cases);
  if (baseline.input_fingerprint !== report.input_fingerprint) {
    return { status: "DRIFT", code: "EVAL_BASELINE_VERSION_DRIFT" };
  }
  const changes = report.cases.flatMap(({ id, evidence }, rowIndex) =>
    evidence.flatMap(({ mode, status, code, samples }, modeIndex) => {
      const previous = before[rowIndex][modeIndex];
      const outcomes = samples.map(({ status, code }) => [status, code]);
      if (
        previous.status === status &&
        previous.code === code &&
        isDeepStrictEqual(previous.samples, outcomes)
      ) {
        return [];
      }
      return [
        {
          id,
          mode,
          before: previous.status,
          after: status,
          before_code: previous.code,
          after_code: code,
          sample_ordinals: Array.from(
            { length: Math.max(outcomes.length, previous.samples.length) },
            (_, index) => index,
          )
            .filter(
              (index) =>
                !isDeepStrictEqual(previous.samples[index], outcomes[index]),
            )
            .map((index) => index + 1),
        },
      ];
    }),
  );
  const repetitionChanges = compareRepetition(
    report.repetition,
    baseline.repetition,
  );
  return {
    status:
      changes.length === 0 && repetitionChanges.length === 0
        ? "UNCHANGED"
        : "CHANGED",
    changes,
    repetition_changes: repetitionChanges,
  };
}
