import { getMiniappAppContext } from "../../app/app-context.js";
import type {
  DailyFlowResult,
  DailyNoticeCode,
} from "../../features/daily/daily-flow.js";
import {
  hideDailyPage,
  invalidateDailyRead,
  readForDailyPage,
  showDailyPage,
} from "../../features/daily/daily-page-reads.js";
import {
  STYLE_CALIBRATION_OPTIONS,
  STYLE_CALIBRATION_QUESTION,
} from "../../features/style-calibration/style-calibration-flow.js";
import type {
  StyleCalibrationChoice,
  TodayView,
} from "../../services/miniapp-api.js";

export const TODAY_SCREEN_ID = "DLY-003";

let actionObserver: WechatMiniprogram.IntersectionObserver | undefined;

const taskOptions = Object.freeze([
  { label: "还没决定", value: "UNMARKED" },
  { label: "想试试", value: "INTERESTED" },
  { label: "已完成", value: "COMPLETED" },
  { label: "今天先不做", value: "SKIPPED" },
]);

Page({
  data: {
    analyticsPageKey: "",
    error: false,
    actionReason: "",
    expanded: false,
    explanationText: "",
    focus: undefined as TodayView["content"]["dimensions"][number] | undefined,
    loading: true,
    lightBusy: false,
    lightEligible: false,
    lightNotice: "",
    lightNoticeAction: "",
    lightPending: false,
    lightReadOnly: false,
    offline: false,
    otherDimensions: [] as TodayView["content"]["dimensions"],
    screenId: TODAY_SCREEN_ID,
    styleCalibrationBusy: false,
    styleCalibrationDone: false,
    styleCalibrationNotice: "",
    styleCalibrationOptions: STYLE_CALIBRATION_OPTIONS.map(
      ({ choice, label }) => ({ label, value: choice }),
    ),
    styleCalibrationQuestion: STYLE_CALIBRATION_QUESTION,
    taskBusy: false,
    taskError: "",
    taskNotice: "",
    taskNoticeAction: "",
    taskOptions,
    taskPending: false,
    taskReadOnly: false,
    view: null as TodayView | null,
  },
  onLoad() {
    const analytics = getMiniappAppContext().analytics;
    this.setData({ analyticsPageKey: analytics.beginPage(TODAY_SCREEN_ID) });
    wx.getNetworkType({
      success: ({ networkType }) => {
        this.setData({ offline: networkType === "none" });
      },
    });
    wx.onNetworkStatusChange(({ isConnected }) => {
      const view = this.data.view;
      if (
        !isConnected &&
        (view === null || view.content.result_version !== "daily-v1")
      ) {
        invalidateDailyRead(this);
        this.setData({
          error: false,
          loading: false,
          offline: true,
          view: null,
        });
        return;
      }
      this.setData({ offline: !isConnected });
      if (isConnected && view === null) {
        void this.retry();
      }
    });
  },
  async onShow() {
    showDailyPage(this);
    if (this.data.view === null) {
      await this.reloadView();
    }
  },
  onHide() {
    hideDailyPage(this);
    if (
      this.data.view &&
      this.data.view.content.result_version !== "daily-v1"
    ) {
      this.setData({ loading: true, view: null });
    }
  },
  onUnload() {
    hideDailyPage(this);
    actionObserver?.disconnect();
    actionObserver = undefined;
    wx.offNetworkStatusChange();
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
    await readForDailyPage(
      this,
      () => {
        this.setData({ error: false, loading: this.data.view === null });
        return getMiniappAppContext().daily.loadToday();
      },
      (result) => this.applyResult(result),
    );
  },
  toggleDimensions() {
    const expanded = !this.data.expanded;
    this.setData({ expanded });
    if (expanded) {
      void getMiniappAppContext().analytics.dimensionsExpanded(
        this.data.analyticsPageKey,
      );
    }
  },
  showAction() {
    wx.pageScrollTo({
      duration: 160,
      selector: "#today-action",
    });
  },
  observePrimaryAction() {
    if (actionObserver !== undefined || this.data.view?.interaction.is_lit) {
      return;
    }
    actionObserver = this.createIntersectionObserver({ thresholds: [0.8] });
    actionObserver
      .relativeToViewport()
      .observe("#today-action", ({ intersectionRatio }) => {
        if (intersectionRatio >= 0.8) {
          this.setData({ lightEligible: true });
          void getMiniappAppContext().analytics.mainActionReached(
            this.data.analyticsPageKey,
          );
          actionObserver?.disconnect();
          actionObserver = undefined;
        }
      });
  },
  async lightDay() {
    const view = this.data.view;
    if (
      view === null ||
      view.interaction.is_lit ||
      !this.data.lightEligible ||
      this.data.offline ||
      this.data.lightBusy ||
      this.data.lightPending ||
      this.data.lightReadOnly ||
      this.data.taskPending
    ) {
      return;
    }
    this.setData({ lightBusy: true, lightNotice: "" });
    await readForDailyPage(
      this,
      () =>
        getMiniappAppContext().daily.lightDay({
          productDate: view.interaction.product_date,
          resultRef: view.interaction.result_id,
        }),
      (result) => this.applyResult(result),
    );
    this.setData({ lightBusy: false });
  },
  async retryLight() {
    if (this.data.offline || this.data.lightBusy) {
      return;
    }
    this.setData({ lightBusy: true });
    await readForDailyPage(
      this,
      () => getMiniappAppContext().daily.retryLight(),
      (result) => this.applyResult(result),
    );
    this.setData({ lightBusy: false });
  },
  openRecords() {
    wx.navigateTo({ url: "/pages/records/index" });
  },
  openEvening() {
    wx.navigateTo({ url: "/pages/evening/index" });
  },
  openMatters() {
    wx.navigateTo({ url: "/pages/matters/index" });
  },
  async answerStyleCalibration(
    event: WechatMiniprogram.CustomEvent<{ value: string }>,
  ) {
    const choice = event.detail.value as StyleCalibrationChoice;
    if (
      this.data.offline ||
      this.data.styleCalibrationBusy ||
      !STYLE_CALIBRATION_OPTIONS.some((option) => option.choice === choice)
    ) {
      return;
    }
    this.setData({ styleCalibrationBusy: true, styleCalibrationNotice: "" });
    const result = await getMiniappAppContext().styleCalibration.submit(choice);
    if (result.kind === "done" || result.kind === "unavailable") {
      this.setData({ styleCalibrationDone: true });
    } else if (result.kind === "conflict") {
      this.setData({ styleCalibrationNotice: "设置刚刚有变化，请再选一次。" });
    } else if (result.kind === "retry") {
      this.setData({
        styleCalibrationNotice: "刚才没有保存成功，可以再试一次。",
      });
    }
    this.setData({ styleCalibrationBusy: false });
  },
  async updateTask(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const view = this.data.view;
    const status = event.detail.value;
    if (
      view === null ||
      this.data.offline ||
      this.data.taskBusy ||
      this.data.lightPending ||
      this.data.taskPending ||
      this.data.taskReadOnly ||
      !["UNMARKED", "INTERESTED", "COMPLETED", "SKIPPED"].includes(status)
    ) {
      return;
    }
    this.setData({ taskBusy: true, taskError: "", taskNotice: "" });
    await readForDailyPage(
      this,
      () =>
        getMiniappAppContext().daily.updateTask({
          expectedRevision: view.interaction.task.revision,
          productDate: view.interaction.product_date,
          status: status as TodayView["interaction"]["task"]["status"],
          taskRef: view.interaction.task.task_id,
        }),
      (result) => this.applyResult(result),
    );
    this.setData({ taskBusy: false });
  },
  async retryTask() {
    if (this.data.taskBusy) {
      return;
    }
    this.setData({ taskBusy: true, taskError: "" });
    await readForDailyPage(
      this,
      () => getMiniappAppContext().daily.retryTask(),
      (result) => this.applyResult(result),
    );
    this.setData({ taskBusy: false });
  },
  async applyResult(result: DailyFlowResult) {
    if (result.kind === "safety") {
      wx.reLaunch({ url: "/pages/safety/index" });
      return;
    }
    if (result.kind === "waiting") {
      wx.reLaunch({ url: "/pages/generation/index" });
      return;
    }
    if (result.kind !== "today") {
      const view = this.data.view;
      this.setData({
        error: result.kind !== "offline",
        loading: false,
        offline: result.kind === "offline",
        view: view?.content.result_version === "daily-v1" ? view : null,
      });
      return;
    }
    const focus = result.view.content.dimensions[0];
    const taskState = taskPresentation(result.noticeCode);
    const lightState = lightPresentation(result.noticeCode);
    this.setData(
      {
        error: false,
        actionReason: result.view.content.primary_action.rationale ?? "",
        explanationText:
          result.view.content.explanation_paragraphs.join("\n\n"),
        focus,
        loading: false,
        lightNotice: lightState.notice,
        lightNoticeAction: lightState.action,
        lightPending: lightState.pending,
        lightReadOnly: lightState.readOnly,
        offline: result.offline,
        otherDimensions: result.view.content.dimensions.slice(1),
        taskError: taskState.error,
        taskNotice: taskState.notice,
        taskNoticeAction: taskState.action,
        taskPending: taskState.pending,
        taskReadOnly: taskState.readOnly,
        view: result.view,
      },
      () => this.observePrimaryAction(),
    );
  },
});

function lightPresentation(noticeCode: DailyNoticeCode | undefined) {
  switch (noticeCode) {
    case "LIGHT_CONFIRMED":
      return {
        action: "",
        notice: "今天已点亮。任务是否完成不会改变这份记录。",
        pending: false,
        readOnly: false,
      };
    case "LIGHT_OUTCOME_PENDING":
      return {
        action: "确认状态",
        notice: "刚才的点亮结果还不确定。确认时会继续同一个请求。",
        pending: true,
        readOnly: false,
      };
    case "LIGHT_WINDOW_CLOSED":
      return {
        action: "",
        notice: "新的一天已经开始，这一天现在只读。",
        pending: false,
        readOnly: true,
      };
    default:
      return { action: "", notice: "", pending: false, readOnly: false };
  }
}

function taskPresentation(noticeCode: DailyNoticeCode | undefined) {
  switch (noticeCode) {
    case "TASK_CONFLICT":
      return {
        action: "",
        error: "状态已在别处更新，已显示最新结果。请确认后再选择。",
        notice: "",
        pending: false,
        readOnly: false,
      };
    case "TASK_OUTCOME_PENDING":
      return {
        action: "确认状态",
        error: "",
        notice: "刚才的选择可能已经保存。确认后会继续同一个请求。",
        pending: true,
        readOnly: false,
      };
    case "TASK_UPDATED":
      return {
        action: "",
        error: "",
        notice: "已保存。之后仍可以在允许时间内修改。",
        pending: false,
        readOnly: false,
      };
    case "TASK_WINDOW_CLOSED":
      return {
        action: "",
        error: "",
        notice: "新的一天已经开始，这一天的任务状态现在只读。",
        pending: false,
        readOnly: true,
      };
    default:
      return {
        action: "",
        error: "",
        notice: "",
        pending: false,
        readOnly: false,
      };
  }
}
