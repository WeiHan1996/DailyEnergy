import { readFile } from "node:fs/promises";

import { expect, it } from "vitest";

import {
  clientWeeklySummaryViewFixture,
  weeklyExpressionFixture,
} from "../../packages/shared-schemas/test/fixtures.ts";

it("keeps the documented expression and client view in sync with the same window", async () => {
  const document = await readFile(
    new URL("../../docs/ai/weekly-summary-schema.md", import.meta.url),
    "utf8",
  );
  function example(section) {
    const block = document.split(`### ${section} `)[1]?.split("\n##")[0];
    const json = block?.split("```json")[1]?.split("```")[0];
    if (!json) {
      throw new Error(`Missing weekly example in §${section}`);
    }
    return JSON.parse(json);
  }
  expect(example("13.3")).toEqual(weeklyExpressionFixture);
  expect(example("15.2")).toEqual(clientWeeklySummaryViewFixture);
});
