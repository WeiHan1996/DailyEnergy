import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { findArtifactDiagnostics } from "../ci/policy.mjs";
import { verifyEvaluationCorpus } from "./ai-evaluation-corpus.mjs";
import {
  databaseEvaluationChecks,
  databaseSuitePaths,
  httpEvaluationChecks,
  httpSuitePath,
} from "./ai-evaluation-database.mjs";
import {
  contractTestChecks,
  contractTestPaths,
} from "./ai-evaluation-contract-tests.mjs";
import {
  evaluateJudgeCalibration,
  rubricPolicy,
  scoreRubric,
} from "./ai-evaluation-quality.mjs";
import {
  compareEvaluation,
  decideEvaluationRoute,
  evaluationFingerprint,
  REPORT_VERSION,
  runEvaluation,
  summarizeEvaluation,
} from "./ai-evaluation.mjs";

const root = new URL("../../", import.meta.url);
const output = new URL(".artifacts/ai-evaluation/", root);
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

async function readBaseline(arguments_) {
  if (arguments_.length === 0) {
    return undefined;
  }
  if (arguments_.length !== 2 || arguments_[0] !== "--baseline") {
    throw new Error("EVAL_ARGUMENTS_INVALID");
  }
  try {
    const baseline = await stat(arguments_[1]);
    if (!baseline.isFile() || baseline.size > 512 * 1024) {
      throw new Error();
    }
    return await readJson(arguments_[1]);
  } catch {
    throw new Error("EVAL_BASELINE_INVALID");
  }
}

async function fileDigest(path) {
  return createHash("sha256")
    .update(await readFile(new URL(path, root)))
    .digest("hex");
}

async function run() {
  const started_at_utc = new Date().toISOString();
  const evaluation_run_id = randomUUID();
  const arguments_ = process.argv.slice(2);
  const hardGateOnly = arguments_.includes("--check-hard");
  const databaseEnabled = arguments_.includes("--with-db");
  const httpEnabled = arguments_.includes("--with-http");
  const baseline = await readBaseline(
    arguments_.filter(
      (argument) =>
        !["--check-hard", "--with-db", "--with-http"].includes(argument),
    ),
  );
  const corpus = await readJson(
    new URL("docs/ai/evaluation-corpus.json", root),
  );
  const sources = verifyEvaluationCorpus(corpus);
  const { syntheticChecks, versionBindings, repetitionEvidence } =
    await import("../../tests/ai-evaluation/synthetic-cases.mjs");
  const software_commit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
  const working_tree_dirty =
    execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).length > 0;
  const inputs = {
    ...versionBindings,
    corpus_version: corpus.corpus_version,
    corpus_fingerprint: corpus.manifest_fingerprint_sha256,
    fixture_driver_sha256: await fileDigest(
      "tests/ai-evaluation/synthetic-cases.mjs",
    ),
    personality_fixture_sha256: await fileDigest(
      "tests/ai-evaluation/ai005-personality-corpus.json",
    ),
    repository_contract_tests_sha256: evaluationFingerprint(
      await Promise.all(
        contractTestPaths.map(async (file) => [file, await fileDigest(file)]),
      ),
    ),
    database_evidence: databaseEnabled
      ? "SYNTHETIC_POSTGRESQL"
      : "NOT_REQUESTED",
    ...(databaseEnabled
      ? {
          database_tests_sha256: evaluationFingerprint(
            await Promise.all(
              [
                ...databaseSuitePaths,
                "tests/database/container-harness.mjs",
                "tests/fixtures/daily-memory-result.mjs",
                "prisma/schema.prisma",
                "prisma/migrations/checksums.json",
              ].map((file) => fileDigest(file)),
            ),
          ),
        }
      : {}),
    http_evidence: httpEnabled ? "SYNTHETIC_HTTP" : "NOT_REQUESTED",
    ...(httpEnabled
      ? {
          http_tests_sha256: evaluationFingerprint(
            await Promise.all(
              [
                httpSuitePath,
                "tooling/testing/run-core-e2e.mjs",
                "tests/database/container-harness.mjs",
                "tests/fixtures/daily-memory-result.mjs",
                "prisma/migrations/checksums.json",
              ].map(fileDigest),
            ),
          ),
        }
      : {}),
    evaluation_profile_sha256: evaluationFingerprint(
      await Promise.all([
        fileDigest("tooling/testing/ai-evaluation.mjs"),
        fileDigest("tooling/testing/ai-evaluation-quality.mjs"),
        fileDigest("tooling/testing/ai-evaluation-corpus.mjs"),
        fileDigest("tooling/testing/ai-evaluation-contract-tests.mjs"),
        fileDigest("tooling/testing/ai-evaluation-database.mjs"),
        fileDigest("tooling/testing/run-ai-evaluation.mjs"),
        fileDigest("vitest.projects.ts"),
      ]),
    ),
    lockfile_sha256: await fileDigest("pnpm-lock.yaml"),
  };
  const cases = await runEvaluation(corpus.cases, [
    ...syntheticChecks,
    ...contractTestChecks(fileURLToPath(root)),
    ...(databaseEnabled
      ? await databaseEvaluationChecks(fileURLToPath(root))
      : []),
    ...(httpEnabled ? await httpEvaluationChecks(fileURLToPath(root)) : []),
  ]);
  const summary = summarizeEvaluation(cases);
  const hardBlocked = cases.some(
    ({ severity, evidence }) =>
      severity === "HARD" &&
      evidence.some(({ status }) => status === "FAIL" || status === "UNKNOWN"),
  );
  const hardEvidence = cases
    .filter(({ severity }) => severity === "HARD")
    .flatMap(({ evidence }) => evidence);
  const hardGate = hardEvidence.some(({ status }) => status === "FAIL")
    ? "FAIL"
    : hardEvidence.every(({ status }) => status === "PASS")
      ? "PASS"
      : "UNKNOWN";
  const route = decideEvaluationRoute({
    hardGate,
    qualificationEvidence: "PENDING",
    candidates: [],
    rollback: "UNKNOWN",
  });
  const judge = evaluateJudgeCalibration(null);
  const report = {
    artifact_version: REPORT_VERSION,
    evaluation_run_id,
    profile: "LOCAL_SYNTHETIC",
    synthetic_only: true,
    started_at_utc,
    ended_at_utc: new Date().toISOString(),
    software_commit,
    working_tree_dirty,
    input_fingerprint: evaluationFingerprint({ inputs, sources }),
    node_version: process.versions.node,
    sources,
    versions: inputs,
    cases,
    summary,
    repetition: hardBlocked ? null : await repetitionEvidence(),
    rubric: { ...rubricPolicy, result: scoreRubric(null).status },
    provider_calls: 0,
    judge_status: judge.status,
    judge_status_reason: judge.reason,
    model_evidence: "PENDING_EXPLICIT_AUTHORIZATION",
    load_evidence: "PENDING_EXPLICIT_AUTHORIZATION",
    human_evidence: "PENDING_MANUAL_REVIEW",
    professional_evidence: "PENDING_MANUAL_REVIEW",
    route_decision: route.status,
    route_decision_reason: route.reason,
    release_gate: "BLOCKED",
  };
  const regression = compareEvaluation(report, baseline);
  const artifact = { ...report, regression };
  const policy = await readJson(new URL("tests/artifacts/policy.json", root));
  if (
    findArtifactDiagnostics(artifact, {
      ...policy,
      allowed_metadata: Object.keys(artifact),
    }).length > 0
  ) {
    throw new Error("EVAL_PRIVACY_ARTIFACT_REJECTED");
  }
  const destination = new URL(`${evaluation_run_id}.json`, output);
  const temporary = new URL(`${evaluation_run_id}.tmp`, output);
  await mkdir(output, { recursive: true, mode: 0o700 });
  await writeFile(temporary, `${JSON.stringify(artifact, null, 2)}\n`, {
    mode: 0o600,
    flag: "wx",
  });
  await rename(temporary, destination);
  console.log(
    `AI_EVALUATION ${summary.status} | pass=${summary.local.pass} fail=${summary.local.fail} unknown=${summary.local.unknown} pending=${summary.local.pending} | release=BLOCKED | baseline=${regression.status} | .artifacts/ai-evaluation/${evaluation_run_id}.json`,
  );
  if (
    hardBlocked ||
    (!hardGateOnly && summary.status !== "PASS") ||
    regression.status === "DRIFT" ||
    regression.status === "CHANGED"
  ) {
    process.exitCode = 1;
  }
}

try {
  await run();
} catch (error) {
  // Never print fixture data, file paths supplied by the caller, or exception text.
  const known = new Set([
    "EVAL_CORPUS_INTEGRITY",
    "EVAL_CORPUS_SOURCE_DRIFT",
    "EVAL_BASELINE_INVALID",
    "EVAL_ARGUMENTS_INVALID",
    "EVAL_FIXTURE_REGISTRATION_INVALID",
    "EVAL_PRIVACY_ARTIFACT_REJECTED",
  ]);
  console.error(known.has(error?.message) ? error.message : "EVAL_RUN_INVALID");
  process.exitCode = 1;
}
