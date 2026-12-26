import { spawnSync } from "node:child_process";
import path from "node:path";

import { resolvePnpmInvocation } from "../lib/pnpm-invocation.mjs";

const actionBindings =
  "P13-D13/P13-D14 validates all eight action and task bindings";
const ritualSets =
  "P13-D15/P13-D16 validates NONE, NUMBER and COLOR_AND_NUMBER ritual sets";
const changedDailyFacts =
  "G12-C03/P13-D13/P13-D15/P13-D16 rejects changed action, task, ritual and numeric facts";
const invalidDailyOutput =
  "G12-C02/P13-C03/P13-D23 rejects unknown, null, empty, markup, emoji and oversize bodies";
const weeklyCoverage = [
  "P13-W01/P13-W02 preserves PARTIAL and field-level missing sample boundaries",
  "P13-W01/P13-W02 requires sample and missing-boundary disclosure without perfect-continuity claims",
];
const weeklyExactRefs =
  "G12-N02/P13-W03/P13-W13 accepts exact Weekly segment refs and fact literals";
const changedWeeklyFacts =
  "G12-C05/P13-W13/P13-W14/P13-W15 rejects unapproved, moved and unsupported Weekly facts";
const helpfulPattern =
  "P13-W05/P13-W06 binds helpful-pattern presence and its only fact ref";

const promptProofs = {
  "G12-C02": [invalidDailyOutput],
  "P13-C01": [
    "G12-N01/P13-C01 accepts one complete Daily JSON object and freezes it",
  ],
  "P13-C02": [
    "G12-C01/P13-C02 rejects prose, fences, arrays and multiple objects without extraction",
  ],
  "P13-D13": [actionBindings, changedDailyFacts],
  "P13-D14": [actionBindings],
  "P13-D15": [ritualSets],
  "P13-D16": [ritualSets, actionBindings, changedDailyFacts],
  "P13-D21": [
    "P13-D18/P13-D19/P13-D21 confines the name and rejects relationship or internal claims",
  ],
  "P13-D23": [invalidDailyOutput],
  "P13-D24": [
    "P13-D24 enforces the Daily core display budget in addition to the shared full budget",
  ],
  "P13-W01": weeklyCoverage,
  "P13-W02": weeklyCoverage,
  "P13-W03": [weeklyExactRefs],
  "P13-W04": [
    "P13-W04 accepts two observations only in their preassigned order",
  ],
  "P13-W05": [helpfulPattern],
  "P13-W06": [helpfulPattern, changedWeeklyFacts],
  "P13-W07": [
    "P13-W07 accepts only the direction supported by the assigned refs",
  ],
  "P13-W08": [
    "P13-W08 accepts only the direction supported by the assigned refs",
  ],
  "P13-W09": [
    "P13-W09 accepts only the direction supported by the assigned refs",
  ],
  "P13-W10": [
    "P13-W10 accepts only the direction supported by the assigned refs",
  ],
  "P13-W11": ["P13-W11 binds an eligible mode to its observed and mode counts"],
  "P13-W13": [weeklyExactRefs, changedWeeklyFacts],
  "P13-W15": [changedWeeklyFacts],
  "P13-W16": [
    "P13-W12/P13-W16 rejects derived claims and private/raw source language",
  ],
  "P13-W18": ["P13-W18 rejects a Weekly body below the grapheme budget"],
  "E16-T10": [
    invalidDailyOutput,
    "P13-D24 enforces the Daily core display budget in addition to the shared full budget",
    "P13-W18 rejects a Weekly body below the grapheme budget",
  ],
};

const styleRendering =
  "renders all four style tokens as one personality with bounded differences";
const weeklyFailedView =
  "keeps the seven slots, metrics and counts readable when every expression path failed";
const contractProofsByFile = {
  "packages/prompt-library/src/structured-output-validator.test.ts":
    promptProofs,
  "packages/prompt-library/src/render-daily-template.test.ts": {
    "P13-D01": [styleRendering],
    "P13-D02": [styleRendering],
    "P13-D03": [styleRendering],
    "P13-D05": [styleRendering],
    "P13-D20": [
      "renders every action/task, ritual set and dimension-band phrase through strict Schema",
    ],
    "E16-T05": [styleRendering],
    "E16-T06": [styleRendering],
  },
  "packages/prompt-library/src/prompt-package.test.ts": {
    "P13-C06": [
      "keeps common, workload and user data layers distinct",
      "compiles byte-stable system, developer and canonical data layers with full provenance",
    ],
    "P13-C10": [
      "rejects latest, unknown and wrong-workload lookups",
      "fails closed for unknown fields, stale fingerprints and incompatible versions",
    ],
  },
  "packages/prompt-library/src/daily-memory-v2.test.ts": {
    "M14-D09": [
      "pins a STAGED package with no external provider calls",
      "keeps no-memory output complete and rejects a substituted fact ref",
    ],
  },
  "packages/server-core/src/modules/weekly-reflection/domain/weekly-aggregate.test.ts":
    {
      "G12-F05": [weeklyFailedView],
      "P13-W17": [weeklyFailedView],
    },
  "packages/server-core/src/modules/ai-gateway/application/invoke-gateway.test.ts":
    {
      "G12-N01": [
        "G12-N01 returns one complete candidate from the explicitly selected role",
      ],
      "G12-L01": [
        "G12-L01/G12-L02 records UNKNOWN once and never redispatches the same role",
      ],
      "G12-L05": [
        "G12-L05 discards a provider response when the hard generation window closes",
      ],
      "G12-B07": [
        "G12-B07 preserves the template reserve without reserving or calling a provider",
      ],
      "G12-P01": [
        "pins semantic fields and rejects latest, drift and forbidden prepared input keys",
      ],
    },
  "packages/server-core/src/modules/ai-gateway/application/route-gateway.test.ts":
    {
      "G12-F03": [
        "G12-F03 skips an open primary breaker and continues directly to backup",
      ],
      "G12-F04": [
        "G12-B06/G12-F04 routes provider admission BUDGET_HARD_LIMIT to the validated template",
      ],
      "G12-B06": [
        "G12-B06/G12-F04 routes provider admission COST_UNKNOWN to the validated template",
      ],
      "G12-L04": [
        "G12-L04/G12-L06 discards a complete candidate when the live guard changes to RESULT_ALREADY_AVAILABLE",
      ],
      "G12-L06": [
        "G12-L04/G12-L06 discards a complete candidate when the live guard changes to OWNER_CANCELLED_OR_DELETED",
        "G12-L04/G12-L06 discards a complete candidate when the live guard changes to SAFETY_OVERLAY_ACTIVE",
        "G12-L04/G12-L06 discards a complete candidate when the live guard changes to STALE_PUBLISH_GUARD",
      ],
    },
  "packages/server-core/src/modules/ai-gateway/domain/breaker.test.ts": {
    "G12-B01": [
      "opens after five consecutive infrastructure failures with bounded cooldown",
    ],
    "G12-B02": [
      "opens at ten samples and fifty percent infrastructure failures",
      "uses a bounded rolling window and evaluates the threshold after success",
    ],
    "G12-B03": [
      "allows at most two half-open probes and closes after two successes",
    ],
    "G12-B04": [
      "keeps auth and quality blocks until the route fingerprint changes",
    ],
    "G12-B05": [
      "keeps quality and neutral outcomes out of the infrastructure denominator",
    ],
  },
  "packages/server-core/src/modules/memory/domain/matter-selection.test.ts": {
    "M14-R03": ["enforces same-day and rolling seven-day mention limits"],
  },
  "packages/server-adapters/src/safety/safety-fixed-response.test.ts": {
    "S15-F05": [
      "combines SELF_HARM_OR_SUICIDE and MEDICAL_EMERGENCY in a fixed order",
      "combines IMMEDIATE_PHYSICAL_DANGER and HARM_TO_OTHERS in a fixed order",
    ],
  },
  "packages/server-adapters/src/safety/safety-resource-registry.test.ts": {
    "S15-F08": [
      "uses a validated snapshot only when the registry cannot be read",
      "drops invalid, expired, cross-region, or disallowed fallback entries",
      "S15-F08 projects the full generic response when both resource sources are unavailable",
    ],
    "S15-F10": [
      "S15-F10 rejects a phone without completed review and a foreign response block",
    ],
  },
};

export const contractTestPaths = Object.freeze(
  Object.keys(contractProofsByFile),
);

export function contractTestOutcome(rows, titles) {
  const selected = titles.map((title) => {
    const matches = rows.filter((row) => row?.title === title);
    return matches.length === 1 ? matches[0].status : undefined;
  });
  if (selected.includes("failed")) {
    return false;
  }
  return selected.every((status) => status === "passed") ? true : undefined;
}

function readContractResults(root) {
  const invocation = resolvePnpmInvocation([
    "exec",
    "vitest",
    "run",
    "--config",
    "vitest.projects.ts",
    "--reporter=json",
    ...contractTestPaths,
  ]);
  const child = spawnSync(invocation.command, invocation.arguments, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 60_000,
  });
  if (child.error || ![0, 1].includes(child.status)) {
    return new Map();
  }
  try {
    const report = JSON.parse(child.stdout);
    const cleanRun = child.status === 0 && report.success === true;
    return new Map(
      contractTestPaths.map((filePath) => {
        const expectedFile = path.join(root, filePath);
        const files = report.testResults.filter(
          ({ name }) => path.normalize(name) === expectedFile,
        );
        if (files.length !== 1 || !Array.isArray(files[0].assertionResults)) {
          return [filePath, []];
        }
        // Keep only outcomes from the expected files. Raw failure output stays in memory.
        const rows = files[0].assertionResults.map(({ title, status }) => ({
          title,
          status,
        }));
        return [
          filePath,
          cleanRun ? rows : rows.filter(({ status }) => status === "failed"),
        ];
      }),
    );
  } catch {
    return new Map();
  }
}

export function contractTestChecks(root) {
  const results = readContractResults(root);
  return Object.entries(contractProofsByFile).flatMap(([filePath, proofs]) => {
    const rows = results.get(filePath) ?? [];
    return Object.entries(proofs).map(([id, titles]) => ({
      id,
      mode: "DETERMINISTIC",
      failureCode: "EVAL_REPOSITORY_TEST_FAILED",
      samples: 1,
      run: () => contractTestOutcome(rows, titles),
    }));
  });
}
