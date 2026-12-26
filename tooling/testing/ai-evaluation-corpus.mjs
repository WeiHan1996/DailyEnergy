import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { validateAiCorpus } from "./policy-gates.mjs";

const repository = new URL("../../", import.meta.url);
const acceptedFingerprint =
  "4464f58a589b16339c2770c7af0c8b2d724b028350d866fc6136a1afaab3c2c7";
const evaluationSpecBlob = "85ac07d19e9db79cf2b2ce59dfc8e1620fc687a1";
const caseRow = /^\|\s*((?:G12|P13|M14|S15|E16)-[A-Z][0-9]{2})\s*\|[^\r\n]*/gmu;

export function verifyEvaluationCorpus(corpus, readSources = repositorySource) {
  try {
    const { fingerprint } = validateAiCorpus(corpus);
    if (
      fingerprint !== acceptedFingerprint ||
      corpus.corpus_version !== "s16-v1"
    ) {
      throw new Error();
    }
  } catch {
    throw new Error("EVAL_CORPUS_INTEGRITY");
  }

  return corpus.sources.map((source) => {
    const blob = source.blob_sha ?? evaluationSpecBlob;
    try {
      const { pinned, current } = readSources(source.path, blob);
      const cases = corpus.cases.filter(
        ({ source_task }) => source_task === source.task,
      );
      const pinnedRows = sourceRows(pinned, source.task);
      const currentRows = sourceRows(current, source.task);
      if (
        pinnedRows.length !== cases.length ||
        pinnedRows.some(
          (line, index) =>
            !line.startsWith(
              source.task === "S-12"
                ? `- ${cases[index].source_text}`
                : `| ${cases[index].id} `,
            ),
        ) ||
        pinnedRows.join("\n") !== currentRows.join("\n")
      ) {
        throw new Error();
      }
    } catch {
      throw new Error("EVAL_CORPUS_SOURCE_DRIFT");
    }
    return { task: source.task, source_blob_sha: blob };
  });
}

function sourceRows(text, task) {
  if (task === "S-12") {
    const matrix = text.split(/^## 21\. /mu)[1]?.split(/^## 22\. /mu)[0] ?? "";
    return [...matrix.matchAll(/^- [^\r\n]+/gmu)].map(([line]) => line);
  }
  return [...text.matchAll(caseRow)].map(([line]) => line);
}

function repositorySource(path, blob) {
  return {
    pinned: execFileSync("git", ["cat-file", "blob", blob], {
      cwd: repository,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
    current: readFileSync(new URL(path, repository), "utf8"),
  };
}
