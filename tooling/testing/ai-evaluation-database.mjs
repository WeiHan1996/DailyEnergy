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

export default async function* databaseEvaluationReporter(events) {
  for await (const { type, data } of events) {
    if (
      (type !== "test:pass" && type !== "test:fail") ||
      data.skip ||
      data.todo ||
      typeof data.file !== "string"
    ) {
      continue;
    }
    const file = path
      .relative(process.cwd(), data.file)
      .split(path.sep)
      .join("/");
    if (Object.hasOwn(suites, file) && Object.hasOwn(suites[file], data.name)) {
      yield `${JSON.stringify({ file, title: data.name, passed: type === "test:pass" })}\n`;
    }
  }
}

export function databaseCheckOutcome(rows, file, title, succeeded) {
  const matches = rows.filter(
    (row) => row?.file === file && row.title === title,
  );
  if (matches.length !== 1) {
    return undefined;
  }
  if (matches[0].passed === false) {
    return false;
  }
  return succeeded && matches[0].passed === true ? true : undefined;
}

export async function databaseEvaluationChecks(root) {
  const args = [
    "--test",
    "--test-concurrency=1",
    "--test-reporter",
    fileURLToPath(import.meta.url),
    ...databaseSuitePaths,
  ];
  let succeeded = false;
  let stdout = "";
  try {
    ({ stdout } = await runFile(process.execPath, args, {
      cwd: root,
      env: { ...process.env, DATABASE_INTEGRATION: "1" },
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
  return databaseSuitePaths.flatMap((file) =>
    Object.entries(suites[file]).flatMap(([title, cases]) =>
      cases.map((id) => ({
        id,
        failureCode: "EVAL_REPOSITORY_TEST_FAILED",
        samples: 1,
        mode: "DETERMINISTIC",
        run: () => databaseCheckOutcome(rows, file, title, succeeded),
      })),
    ),
  );
}
