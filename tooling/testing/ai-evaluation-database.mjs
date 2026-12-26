import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const runFile = promisify(execFile);
const suites = {
  "tests/database/ai009-memory-selection.test.mjs": {
    "AI-009 PostgreSQL owner-scoped memory selection, revision recheck and worker least privilege":
      ["M14-D02"],
  },
  "tests/database/ai011-weekly-gateway.test.mjs": {
    "AI-011 real PostgreSQL Gateway publication, replay, staleness and guard races":
      ["S15-R02"],
  },
  "tests/database/ai012-safety-transaction.test.mjs": {
    "AI-013 fixed plan replay and generic fallback": ["S15-D05"],
  },
  "tests/database/c008-daily-generation.test.mjs": {
    "C-008 real PostgreSQL idempotent generation, publication and guard fences":
      ["S15-R03", "S15-D07"],
  },
};

export const databaseSuitePaths = Object.freeze(Object.keys(suites));
export const httpSuitePath = "tests/e2e/core/core-journey.test.mjs";
const httpSuites = {
  [httpSuitePath]: {
    "T-C016-CORE-E2E-001 runs the deterministic seven-day, recovery, Safety and deletion journey":
      [
        "S15-I01",
        "S15-E01",
        "S15-E02",
        "S15-E03",
        "S15-E04",
        "S15-E07",
        "S15-E08",
        "S15-E09",
        "S15-E10",
      ],
  },
};
const reporterSuites = { ...suites, ...httpSuites };

export default async function* integrationEvaluationReporter(events) {
  for await (const { type, data } of events) {
    if (
      (type !== "test:pass" && type !== "test:fail") ||
      typeof data.file !== "string"
    ) {
      continue;
    }
    const file = path
      .relative(process.cwd(), data.file)
      .split(path.sep)
      .join("/");
    if (
      Object.hasOwn(reporterSuites, file) &&
      Object.hasOwn(reporterSuites[file], data.name)
    ) {
      const passed = data.skip || data.todo ? null : type === "test:pass";
      yield `${JSON.stringify({ file, title: data.name, passed })}\n`;
    }
  }
}

export function integrationCheckOutcome(rows, file, title, succeeded) {
  const matches = rows.filter(
    (row) => row?.file === file && row.title === title,
  );
  if (matches.some(({ passed }) => passed === false)) {
    return false;
  }
  if (matches.length !== 1) {
    return undefined;
  }
  return succeeded && matches[0].passed === true ? true : undefined;
}

async function integrationEvaluationChecks(root, args, flags, selectedSuites) {
  let succeeded = false;
  let stdout = "";
  try {
    ({ stdout } = await runFile(process.execPath, args, {
      cwd: root,
      env: { ...process.env, ...flags },
      maxBuffer: 128 * 1024,
      timeout: 180_000,
    }));
    succeeded = true;
  } catch (error) {
    // A timed-out or interrupted child might have written a partial receipt.
    if (error.code === 1 && typeof error.stdout === "string") {
      stdout = error.stdout;
    }
  }
  let rows;
  try {
    rows =
      stdout.trim() === ""
        ? []
        : stdout
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line));
  } catch {
    rows = [];
  }
  return Object.entries(selectedSuites).flatMap(([file, tests]) =>
    Object.entries(tests).flatMap(([title, cases]) =>
      cases.map((id) => ({
        id,
        failureCode: "EVAL_REPOSITORY_TEST_FAILED",
        samples: 1,
        mode: "DETERMINISTIC",
        run: () => integrationCheckOutcome(rows, file, title, succeeded),
      })),
    ),
  );
}

export function databaseEvaluationChecks(root) {
  return integrationEvaluationChecks(
    root,
    [
      "--test",
      "--test-concurrency=1",
      "--test-reporter",
      fileURLToPath(import.meta.url),
      ...databaseSuitePaths,
    ],
    { DATABASE_INTEGRATION: "1" },
    suites,
  );
}

export function httpEvaluationChecks(root) {
  return integrationEvaluationChecks(
    root,
    ["tooling/testing/run-core-e2e.mjs", "--evaluation-evidence"],
    { CORE_E2E_REPEAT: "1" },
    httpSuites,
  );
}
