import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { DailyFlowResult } from "./daily-flow.js";
import { historyFixture, todayFixture } from "./daily-fixture.test.js";

type PageView = typeof todayFixture | typeof historyFixture;
interface DailyTestPage {
  readonly data: {
    view: PageView | null;
    loading: boolean;
    offline: boolean;
  };
  onLoad(query: { date: string }): void;
  onShow(): Promise<void>;
  onHide(): void;
  retry(): Promise<void>;
  setData(patch: Partial<DailyTestPage["data"]>): void;
}

const mocks = vi.hoisted(() => ({
  loadToday: vi.fn<() => Promise<DailyFlowResult>>(),
  loadHistory: vi.fn<() => Promise<DailyFlowResult>>(),
}));

vi.mock("../../app/app-context.js", () => ({
  getMiniappAppContext: () => ({
    daily: mocks,
    analytics: { beginPage: () => "synthetic-page" },
  }),
}));

const registerPage = vi.fn<(page: DailyTestPage) => void>();
const networkStateCallbacks =
  vi.fn<(listener: (event: { isConnected: boolean }) => void) => void>();
const removedNetworkCallbacks = vi.fn();
const memoryText = "你还留着一件在意的事，今天先给它一个不着急的小位置。";
let todayPage: DailyTestPage;
let historyPage: DailyTestPage;

function instantiate(definition: DailyTestPage): DailyTestPage {
  return {
    ...definition,
    data: { ...definition.data },
    setData(patch) {
      Object.assign(this.data, patch);
    },
  };
}

beforeAll(async () => {
  vi.stubGlobal("Page", registerPage);
  vi.stubGlobal("wx", {
    getNetworkType: vi.fn(),
    onNetworkStatusChange: networkStateCallbacks,
    offNetworkStatusChange: removedNetworkCallbacks,
  });
  await import("../../pages/today/index.js");
  todayPage = registerPage.mock.calls[0]![0];
  await import("../../pages/history-day/index.js");
  historyPage = registerPage.mock.calls[1]![0];
});

beforeEach(() => {
  mocks.loadToday.mockReset();
  mocks.loadHistory.mockReset();
  networkStateCallbacks.mockClear();
  removedNetworkCallbacks.mockClear();
});

function todayResult(memory: boolean): DailyFlowResult {
  return {
    kind: "today",
    offline: false,
    productDate: todayFixture.content.product_date,
    view: {
      ...todayFixture,
      content: {
        ...todayFixture.content,
        result_version: "daily-v2",
        state_response: memory
          ? memoryText
          : todayFixture.content.state_response,
      },
    },
  };
}

function historyResult(memory: boolean): DailyFlowResult {
  return {
    kind: "history",
    offline: false,
    productDate: historyFixture.product_date,
    view: {
      ...historyFixture,
      content: {
        ...historyFixture.content!,
        result_version: "daily-v2",
        state_response: memory
          ? memoryText
          : historyFixture.content!.state_response,
      },
    },
  };
}

describe.each([
  {
    name: "Today",
    definition: () => todayPage,
    load: mocks.loadToday,
    result: todayResult,
  },
  {
    name: "History",
    definition: () => historyPage,
    load: mocks.loadHistory,
    result: historyResult,
  },
])("$name memory on the page stack", ({ definition, load, result }) => {
  it("refreshes the online-only view before displaying it after a page hide", async () => {
    load
      .mockResolvedValueOnce(result(true))
      .mockResolvedValueOnce(result(false));
    const page = instantiate(definition());
    page.onLoad({ date: historyFixture.product_date });
    await page.onShow();
    expect(page.data.view?.content?.state_response).toBe(memoryText);
    page.onHide();
    expect(removedNetworkCallbacks).toHaveBeenCalledWith(
      networkStateCallbacks.mock.calls[0]![0],
    );
    expect(page.data.view).toBeNull();
    await page.onShow();
    expect(load).toHaveBeenCalledTimes(2);
    expect(networkStateCallbacks).toHaveBeenCalledTimes(2);
    networkStateCallbacks.mock.calls[0]![0]({ isConnected: false });
    expect(page.data.offline).toBe(false);
    expect(page.data.view?.content?.state_response).not.toBe(memoryText);
    expect(page.data.view?.content?.result_version).toBe("daily-v2");
  });

  it("does not restore a pre-hide response after reopening offline", async () => {
    let resolveOldResponse!: (result: DailyFlowResult) => void;
    const oldResponse = new Promise<DailyFlowResult>((resolve) => {
      resolveOldResponse = resolve;
    });
    load
      .mockResolvedValueOnce(result(true))
      .mockReturnValueOnce(oldResponse)
      .mockResolvedValueOnce({ kind: "offline", reasonCode: "NETWORK_FAILED" });
    const page = instantiate(definition());
    page.onLoad({ date: historyFixture.product_date });
    await page.onShow();
    const staleRead = page.retry();
    page.onHide();
    await page.onShow();
    resolveOldResponse(result(true));
    await staleRead;
    expect(page.data.offline).toBe(true);
    expect(page.data.loading).toBe(false);
    expect(page.data.view).toBeNull();
  });

  it("clears the visible online-only view when connectivity is lost", async () => {
    load.mockResolvedValueOnce(result(true));
    const page = instantiate(definition());
    page.onLoad({ date: historyFixture.product_date });
    await page.onShow();
    expect(page.data.view?.content?.state_response).toBe(memoryText);
    networkStateCallbacks.mock.calls[0]![0]({ isConnected: false });
    expect(page.data.view).toBeNull();
    expect(page.data.offline).toBe(true);
  });
});
