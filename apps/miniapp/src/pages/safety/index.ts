import { getMiniappAppContext } from "../../app/app-context.js";
import {
  resourceAction,
  safetyPageContent,
} from "../../features/safety/resource-actions.js";

Page({
  data: {
    ...safetyPageContent(undefined),
    actionFailed: false,
    openResourceUrl: "",
    screenId: "SAFE-001",
  },
  onLoad() {
    this.setData(safetyPageContent(getMiniappAppContext().getSafetyView()));
  },
  openResource(
    event: WechatMiniprogram.CustomEvent<{ ref?: string; copy?: boolean }>,
  ) {
    const { ref, copy = false } = event.detail;
    const context = getMiniappAppContext();
    const selected = resourceAction(context.getSafetyView(), ref ?? "", copy);
    if (selected === undefined) {
      this.setData({ actionFailed: ref !== undefined });
      return;
    }
    this.setData({ actionFailed: false });
    const fail = () => this.setData({ actionFailed: true });
    void context.platform.network
      .request({
        method: "POST",
        path: "/v1/analytics/safety-resource-actions",
        body: { action_type: selected.type },
        timeoutMs: 2_000,
      })
      .catch(() => undefined);
    switch (selected.type) {
      case "CALL":
        wx.makePhoneCall({ phoneNumber: selected.value, fail });
        break;
      case "COPY":
        wx.setClipboardData({ data: selected.value, fail });
        break;
      case "OPEN_LINK":
        this.setData({ openResourceUrl: selected.value });
        break;
      case "OTHER":
        wx.showModal({
          title: "现实帮助",
          content: selected.value,
          showCancel: false,
        });
        break;
    }
  },
  resourceLinkFailed() {
    this.setData({ actionFailed: true, openResourceUrl: "" });
  },
});
