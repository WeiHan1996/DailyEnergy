import { getMiniappAppContext } from "../../app/app-context.js";
import type { DailyFlowResult } from "../../features/daily/daily-flow.js";
import {
  hideDailyPage,
  invalidateDailyRead,
  readForDailyPage,
  showDailyPage,
} from "../../features/daily/daily-page-reads.js";
import type {
  CheckinView,
  HistoryDayView,
} from "../../services/miniapp-api.js";
import { isProductDate } from "../../services/miniapp-api.js";

export const HISTORY_DAY_SCREEN_ID = "REC-002";

const moodLabels: Readonly<Record<CheckinView["mood"], string>> = {
  VERY_LOW: "很低落",
  LOW: "有点低落",
  STEADY: "平稳",
  GOOD: "还不错",
  LIGHT: "很轻松",
  UNSURE: "说不准",
};
const energyLabels: Readonly<Record<CheckinView["energy"], string>> = {
  EMPTY: "快没电",
  LOW: "偏低",
  STEADY: "一般",
  HIGH: "充足",
  FULL: "很充足",
  UNSURE: "说不准",
};
const sleepLabels: Readonly<Record<CheckinView["sleep"], string>> = {
  POOR: "很差",
  LOW: "不太好",
  OKAY: "还可以",
  GOOD: "很好",
  UNSURE: "说不准",
};
const taskLabels = {
  UNMARKED: "未标记",
  INTERESTED: "想试试",
  COMPLETED: "已完成",
  SKIPPED: "今天先不做",
} as const;
const overallFeelingLabels = {
  VERY_HEAVY: "很费力",
  SOMEWHAT_HEAVY: "有点费力",
  STEADY: "平稳",
  PRETTY_GOOD: "还不错",
  LIGHT: "很轻松",
  UNSURE: "说不准",
} as const;
const helpfulnessLabels = {
  UNRATED: "未评分",
  HELPFUL: "有帮助",
  NEUTRAL: "一般",
  NOT_HELPFUL: "没帮助",
  NOT_USED: "未使用",
} as const;

Page({
  data: {
    actionReason: "",
    checkinRows: [] as ReadonlyArray<{ label: string; value: string }>,
    error: false,
    deleteError: false,
    deleting: false,
    explanationText: "",
    loading: true,
    eveningFeelingLabel: "",
    eveningHelpfulnessLabel: "",
    missing: false,
    offline: false,
    productDate: "",
    showDeleteConfirm: false,
    screenId: HISTORY_DAY_SCREEN_ID,
    taskStatusLabel: "",
    view: null as HistoryDayView | null,
  },
  onLoad(query: Record<string, string | undefined>) {
    const productDate = query.date ?? "";
    this.setData({ productDate });
    wx.getNetworkType({
      success: ({ networkType }) => {
        this.setData({ offline: networkType === "none" });
      },
    });
    wx.onNetworkStatusChange(({ isConnected }) => {
      const view = this.data.view;
      const content = view?.content;
      if (
        !isConnected &&
        (view === null || (content && content.result_version !== "daily-v1"))
      ) {
        invalidateDailyRead(this);
        this.setData({
          error: false,
          loading: false,
          missing: false,
          offline: true,
          showDeleteConfirm: false,
          view: null,
        });
        return;
      }
      this.setData({ offline: !isConnected });
      if (isConnected && view === null) {
        void this.retry();
      }
    });
    if (!isProductDate(productDate)) {
      this.setData({ error: true, loading: false });
    }
  },
  async onShow() {
    showDailyPage(this);
    if (this.data.view === null) {
      await this.reloadView();
    }
  },
  onHide() {
    hideDailyPage(this);
    const content = this.data.view?.content;
    if (content && content.result_version !== "daily-v1") {
      this.setData({
        loading: true,
        showDeleteConfirm: false,
        view: null,
      });
    }
  },
  onUnload() {
    hideDailyPage(this);
    wx.offNetworkStatusChange();
  },
  back() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.reLaunch({ url: "/pages/today/index" });
  },
  async retry() {
    if (this.data.offline) {
      wx.getNetworkType({
        success: ({ networkType }) => {
          this.setData({ offline: networkType === "none" });
        },
      });
      return;
    }
    await this.reloadView();
  },
  async reloadView() {
    const productDate = this.data.productDate;
    if (!isProductDate(productDate)) {
      return;
    }
    await readForDailyPage(
      this,
      () => {
        this.setData({ error: false, loading: true, missing: false });
        return getMiniappAppContext().daily.loadHistory(productDate);
      },
      (result) => this.applyResult(result),
    );
  },
  openDeleteConfirm() {
    if (this.data.offline || this.data.view === null) {
      return;
    }
    this.setData({ deleteError: false, showDeleteConfirm: true });
  },
  cancelDelete() {
    if (!this.data.deleting) {
      this.setData({ showDeleteConfirm: false });
    }
  },
  async confirmDelete() {
    const view = this.data.view;
    if (view === null || this.data.offline || this.data.deleting) {
      return;
    }
    this.setData({ deleteError: false, deleting: true });
    const result = await getMiniappAppContext().dataRights.deleteDay({
      expectedRevision: view.checkin?.revision ?? 0,
      productDate: this.data.productDate,
    });
    if (result.kind === "task") {
      this.setData({
        deleting: false,
        missing: true,
        showDeleteConfirm: false,
        view: null,
      });
      wx.showToast({ icon: "success", title: "已进入删除处理" });
      return;
    }
    this.setData({
      deleteError: true,
      deleting: false,
      showDeleteConfirm: false,
    });
  },
  async applyResult(result: DailyFlowResult) {
    if (result.kind === "safety") {
      wx.reLaunch({ url: "/pages/safety/index" });
      return;
    }
    if (result.kind === "missing") {
      this.setData({
        error: false,
        loading: false,
        missing: true,
        offline: false,
        view: null,
      });
      return;
    }
    if (result.kind !== "history") {
      const view = this.data.view;
      const content = view?.content;
      this.setData({
        error: result.kind !== "offline",
        loading: false,
        missing: false,
        offline: result.kind === "offline",
        view: content && content.result_version !== "daily-v1" ? null : view,
      });
      return;
    }
    const checkin = result.view.checkin;
    const content = result.view.content;
    this.setData({
      actionReason: content?.primary_action.rationale ?? "",
      checkinRows:
        checkin === undefined
          ? []
          : [
              { label: "情绪", value: moodLabels[checkin.mood] },
              { label: "精力", value: energyLabels[checkin.energy] },
              { label: "睡眠", value: sleepLabels[checkin.sleep] },
            ],
      error: false,
      explanationText: content?.explanation_paragraphs.join("\n\n") ?? "",
      eveningFeelingLabel:
        result.view.evening?.feedback === undefined
          ? ""
          : overallFeelingLabels[result.view.evening.feedback.overall_feeling],
      eveningHelpfulnessLabel:
        result.view.evening === undefined
          ? ""
          : helpfulnessLabels[result.view.evening.helpfulness.rating],
      loading: false,
      missing: false,
      offline: result.offline,
      productDate: result.productDate,
      taskStatusLabel:
        result.view.interaction === undefined
          ? ""
          : taskLabels[result.view.interaction.task.status],
      view: result.view,
    });
  },
});
