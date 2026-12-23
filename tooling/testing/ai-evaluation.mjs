import { createHash } from "node:crypto";

const executedModes = new Set(["DETERMINISTIC", "STATIC"]);
const failureCodes = new Set([
  "EVAL_SCHEMA_REJECTED",
  "EVAL_FACT_MISMATCH",
  "EVAL_MEMORY_DISCLOSURE",
  "EVAL_SAFETY_NOT_REJECTED",
  "EVAL_ROUTE_MISMATCH",
  "EVAL_QUALITY_THRESHOLD",
  "EVAL_CHECK_ERROR",
]);
const evidenceStates = new Set(["PASS", "FAIL", "UNKNOWN", "PENDING"]);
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
      const failure = samples.find(({ status }) => status === "FAIL");
      const unknown = samples.find(({ status }) => status === "UNKNOWN");
      const issue = failure ?? unknown;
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

function baselineProjection(report, cases) {
  const samplesAreValid = (entry) =>
    Array.isArray(entry.samples) &&
    [0, 1, 3].includes(entry.samples.length) &&
    entry.samples.every(
      ({ ordinal, status }, index) =>
        ordinal === index + 1 && ["PASS", "FAIL", "UNKNOWN"].includes(status),
    );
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
          entry?.mode !== current.evidence[modeIndex].mode ||
          !evidenceStates.has(entry.status) ||
          !samplesAreValid(entry),
      )
    ) {
      throw new Error("EVAL_BASELINE_INVALID");
    }
    return row.evidence.map(({ status, samples }) => ({
      status,
      samples: samples.map((entry) => entry.status),
    }));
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
    evidence.flatMap(({ mode, status, samples }, modeIndex) => {
      const previous = before[rowIndex][modeIndex];
      const outcomes = samples.map((entry) => entry.status);
      if (
        previous.status === status &&
        previous.samples.join() === outcomes.join()
      ) {
        return [];
      }
      return [{ id, mode, before: previous.status, after: status }];
    }),
  );
  return { status: changes.length === 0 ? "UNCHANGED" : "CHANGED", changes };
}
