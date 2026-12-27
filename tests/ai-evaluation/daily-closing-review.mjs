import { dailyClosingReview } from "./synthetic-cases.mjs";

const evidence = await dailyClosingReview();
console.log(JSON.stringify(evidence, null, 2));
if (!evidence.passed) {
  process.exitCode = 1;
}
