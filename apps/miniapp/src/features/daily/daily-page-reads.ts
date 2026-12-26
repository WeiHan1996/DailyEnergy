import type { DailyFlowResult } from "./daily-flow.js";

type NetworkEvent =
  | Parameters<WechatMiniprogram.OnNetworkStatusChangeCallback>[0]
  | Parameters<WechatMiniprogram.OffNetworkStatusChangeCallback>[0];

// A new read or a page hide invalidates the previous response.
const visiblePages = new WeakMap<
  object,
  {
    token: object;
    readonly listener: (event: NetworkEvent) => void;
  }
>();

export function showDailyPage(
  page: object,
  listener: WechatMiniprogram.OnNetworkStatusChangeCallback,
): void {
  hideDailyPage(page);
  const activeListener = (event: NetworkEvent): void => {
    if (
      "isConnected" in event &&
      visiblePages.get(page)?.listener === activeListener
    ) {
      listener(event);
    }
  };
  visiblePages.set(page, { token: {}, listener: activeListener });
  wx.onNetworkStatusChange(activeListener);
}

export function hideDailyPage(page: object): void {
  const visible = visiblePages.get(page);
  if (visible !== undefined) {
    visiblePages.delete(page);
    wx.offNetworkStatusChange(visible.listener);
  }
}

export function invalidateDailyRead(page: object): void {
  const visible = visiblePages.get(page);
  if (visible !== undefined) {
    visible.token = {};
  }
}

export async function readForDailyPage(
  page: object,
  load: () => Promise<DailyFlowResult>,
  apply: (result: DailyFlowResult) => void | Promise<void>,
): Promise<void> {
  const visible = visiblePages.get(page);
  if (visible === undefined) {
    return;
  }
  const token = {};
  visible.token = token;
  const result = await load();
  if (visiblePages.get(page)?.token === token) {
    await apply(result);
  }
}
