import type { DailyFlowResult } from "./daily-flow.js";

// A new read or a page hide invalidates the previous response.
const readTokens = new WeakMap<object, object>();

export function showDailyPage(page: object): void {
  readTokens.set(page, {});
}

export function hideDailyPage(page: object): void {
  readTokens.delete(page);
}

export function invalidateDailyRead(page: object): void {
  if (readTokens.has(page)) {
    readTokens.set(page, {});
  }
}

export async function readForDailyPage(
  page: object,
  load: () => Promise<DailyFlowResult>,
  apply: (result: DailyFlowResult) => void | Promise<void>,
): Promise<void> {
  if (!readTokens.has(page)) {
    return;
  }
  const token = {};
  readTokens.set(page, token);
  const result = await load();
  if (readTokens.get(page) === token) {
    await apply(result);
  }
}
