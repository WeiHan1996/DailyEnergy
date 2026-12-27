#!/usr/bin/env node
import { spawn } from "node:child_process";
import { resolve } from "node:path";

import { resolveCommandInvocation } from "../lib/pnpm-invocation.mjs";

const repositoryRoot = resolve(import.meta.dirname, "../..");
const evaluationEvidence = process.argv.includes("--evaluation-evidence");
const repeatText = process.env.CORE_E2E_REPEAT ?? "1";
const repeat = Number(repeatText);

if (!Number.isInteger(repeat) || repeat < 1 || repeat > 3) {
  throw new Error("CORE_E2E_REPEAT_INVALID");
}

function run(command, arguments_, environment = {}, stdio = "inherit") {
  return new Promise((resolvePromise, reject) => {
    const invocation = resolveCommandInvocation(command, arguments_);
    const child = spawn(invocation.command, invocation.arguments, {
      cwd: repositoryRoot,
      env: { ...process.env, ...environment },
      stdio,
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolvePromise();
        return;
      }
      reject(
        new Error(
          `CORE_E2E_COMMAND_FAILED:${command}:${signal ?? code ?? "unknown"}`,
        ),
      );
    });
  });
}

const buildOutput = evaluationEvidence ? "ignore" : "inherit";
await run(
  "pnpm",
  ["--filter", "@daily-energy/server-core", "run", "build"],
  {},
  buildOutput,
);
await run(
  "node",
  ["tooling/ensure-server-adapters-build.mjs"],
  {},
  buildOutput,
);
await run(
  "pnpm",
  ["--filter", "@daily-energy/app-api", "run", "build"],
  {},
  buildOutput,
);

const testArguments = ["--test", "--test-concurrency=1"];
if (evaluationEvidence) {
  testArguments.push(
    "--test-reporter",
    resolve(import.meta.dirname, "ai-evaluation-database.mjs"),
  );
}
testArguments.push("tests/e2e/core/core-journey.test.mjs");
for (let ordinal = 1; ordinal <= repeat; ordinal += 1) {
  await run(process.execPath, testArguments, {
    CORE_E2E_ENABLED: "1",
    CORE_E2E_RUN_ORDINAL: String(ordinal),
  });
  if (!evaluationEvidence) {
    console.log(`CORE_E2E_CLEAN_RUN_OK:${ordinal}/${repeat}`);
  }
}
