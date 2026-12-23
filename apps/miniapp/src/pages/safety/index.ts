import { createCommandRef } from "../../features/onboarding/onboarding-flow.js";
import type { SafetyView } from "../../services/miniapp-api.js";
import { getMiniappAppContext } from "../../app/app-context.js";
import {
  resourceAction,
  safetyPageContent,
} from "../../features/safety/resource-actions.js";

type RecoveryView = Extract<
  SafetyView,
  { state: "ACTIVE" | "RECOVERY_PENDING" }
>;
let currentOverlay: RecoveryView | undefined;
let pendingCommand: { revision: number; ref: string } | undefined;

Page({
  data: {
    ...safetyPageContent(undefined),
    actionFailed: false,
    useLocalServices: false,
    recoveryBusy: false,
    recoveryError: false,
    recoveryLabel: "",
    recoveryCopy: "",
    openResourceUrl: "",
    screenId: "SAFE-001",
  },
  onLoad() {
    const previous = getMiniappAppContext().getSafetyView();
    currentOverlay = previous?.state === "CLEAR" ? undefined : previous;
    pendingCommand = undefined;
    this.setData(safetyPageContent(undefined));
  },
  async onShow() {
    await this.refreshSafety();
  },
  onUnload() {
    currentOverlay = undefined;
    pendingCommand = undefined;
  },
  async refreshSafety() {
    try {
      const view = await getMiniappAppContext().safety.getSafetyCurrent();
      if (view.state !== "CLEAR") {
        this.applySafetyView(view);
      } else {
        currentOverlay = undefined;
        pendingCommand = undefined;
        wx.reLaunch({ url: "/pages/launch/index" });
      }
    } catch {
      this.setData({
        ...safetyPageContent(undefined),
        recoveryError: true,
        recoveryLabel: "",
      });
    }
  },
  applySafetyView(view: RecoveryView) {
    currentOverlay = view;
    const recovery = view.blocks[view.blocks.length - 1];
    const ready =
      recovery?.kind === "RECOVERY_ACTION" &&
      (view.state === "ACTIVE" || view.recovery_ref !== undefined);
    this.setData({
      ...safetyPageContent(view, this.data.useLocalServices),
      recoveryCopy: ready ? recovery.copy : "",
      recoveryError: false,
      recoveryLabel: ready
        ? view.state === "ACTIVE"
          ? "了解这些现实求助方式，稍后继续"
          : "返回普通功能"
        : "",
    });
  },
  toggleResourceRegion() {
    const useLocalServices = !this.data.useLocalServices;
    this.setData({
      useLocalServices,
      ...safetyPageContent(currentOverlay, useLocalServices),
    });
  },
  async recover() {
    const view = currentOverlay;
    const recovery = view?.blocks[view.blocks.length - 1];
    if (
      view === undefined ||
      recovery?.kind !== "RECOVERY_ACTION" ||
      !this.data.recoveryLabel ||
      this.data.recoveryBusy
    ) {
      return;
    }
    const api = getMiniappAppContext().safety;
    const prior =
      pendingCommand?.revision === view.revision ? pendingCommand : undefined;
    const command = prior ?? {
      revision: view.revision,
      ref: createCommandRef("safety-recovery"),
    };
    pendingCommand = command;
    const body = {
      command_ref: command.ref,
      expected_safety_revision: command.revision,
      recovery_action_version: recovery.block_id,
    };
    this.setData({ recoveryBusy: true, recoveryError: false });
    try {
      const result =
        view.state === "ACTIVE"
          ? await api.startSafetyRecovery(body)
          : view.recovery_ref !== undefined
            ? await api.confirmSafetyRecovery({
                ...body,
                recovery_ref: view.recovery_ref,
              })
            : view;
      pendingCommand = undefined;
      if (result.state === "CLEAR") {
        currentOverlay = undefined;
        wx.reLaunch({ url: "/pages/launch/index" });
      } else {
        this.applySafetyView(result);
      }
    } catch {
      this.setData({ recoveryError: true });
      await this.refreshSafety();
    } finally {
      this.setData({ recoveryBusy: false });
    }
  },
  openResource(
    event: WechatMiniprogram.CustomEvent<{ ref?: string; copy?: boolean }>,
  ) {
    const { ref, copy = false } = event.detail;
    const context = getMiniappAppContext();
    const selected = this.data.useLocalServices
      ? undefined
      : resourceAction(currentOverlay, ref ?? "", copy);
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
