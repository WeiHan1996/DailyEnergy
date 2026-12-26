import type { StoragePort, StorageValue } from "../../platform/ports.js";
import {
  isProductDate,
  projectHistoryDayView,
  projectHistoryListView,
  projectTodayView,
  type HistoryDayView,
  type HistoryListView,
  type TodayView,
} from "../../services/miniapp-api.js";

const VIEW_CACHE_KEY = "daily:views";
const GENERATION_KEY = "daily:generation";
const TASK_KEY = "daily:task-command";
const LIGHT_KEY = "daily:light-command";
export const DAILY_VIEW_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

export interface PendingGeneration {
  readonly commandRef: string;
  readonly expectedCheckinRevision: number;
  readonly intentRef?: string;
  readonly productDate: string;
}

export interface PendingTaskUpdate {
  readonly commandRef: string;
  readonly expectedRevision: number;
  readonly productDate: string;
  readonly status: TodayView["interaction"]["task"]["status"];
  readonly taskRef: string;
}

export interface PendingLightCommand {
  readonly commandRef: string;
  readonly productDate: string;
  readonly resultRef: string;
}

interface StoredViews extends Record<string, StorageValue> {
  readonly expiresAt: number;
  readonly histories: Readonly<Record<string, StorageValue>>;
  readonly historyList?: StorageValue;
  readonly scope: string;
  readonly today?: StorageValue;
  readonly version: 1;
}

interface StoredGeneration extends Record<string, StorageValue> {
  readonly commandRef: string;
  readonly expectedCheckinRevision: number;
  readonly expiresAt: number;
  readonly intentRef?: string;
  readonly productDate: string;
  readonly scope: string;
  readonly version: 1;
}

interface StoredTaskUpdate extends Record<string, StorageValue> {
  readonly commandRef: string;
  readonly expectedRevision: number;
  readonly expiresAt: number;
  readonly productDate: string;
  readonly scope: string;
  readonly status: PendingTaskUpdate["status"];
  readonly taskRef: string;
  readonly version: 1;
}

interface StoredLightCommand extends Record<string, StorageValue> {
  readonly commandRef: string;
  readonly expiresAt: number;
  readonly productDate: string;
  readonly resultRef: string;
  readonly scope: string;
  readonly version: 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function storageValue(value: unknown): StorageValue {
  return JSON.parse(JSON.stringify(value)) as StorageValue;
}

export function canCacheDailyContent(
  content: HistoryDayView["content"],
): boolean {
  // Offline reads cannot recheck a memory grant revoked on another device.
  return (
    content === undefined ||
    content.result_version === "daily-v1" ||
    content.result_version === "daily-closing-v2"
  );
}

export class DailyViewCache {
  public constructor(
    private readonly storage: StoragePort,
    private readonly scope: string,
    private readonly now: () => number = Date.now,
  ) {}

  public async loadToday(): Promise<TodayView | undefined> {
    return (await this.#load())?.today;
  }

  public async loadHistory(
    productDate: string,
  ): Promise<HistoryDayView | undefined> {
    return (await this.#load())?.histories[productDate];
  }

  public async loadHistoryList(): Promise<HistoryListView | undefined> {
    return (await this.#load())?.historyList;
  }

  public async saveToday(view: TodayView): Promise<void> {
    if (!canCacheDailyContent(view.content)) {
      await this.#evictDay(view.content.product_date, true);
      return;
    }
    const current = await this.#load();
    await this.#save({
      ...(current === undefined ? {} : { expiresAt: current.expiresAt }),
      histories: current?.histories ?? {},
      ...(current?.historyList === undefined
        ? {}
        : { historyList: current.historyList }),
      today: todayCacheProjection(view),
    });
  }

  public async saveHistory(view: HistoryDayView): Promise<void> {
    if (!canCacheDailyContent(view.content)) {
      await this.#evictDay(view.product_date, false);
      return;
    }
    const current = await this.#load();
    const cacheableView = historyCacheProjection(view);
    const histories = {
      ...(current?.histories ?? {}),
      [cacheableView.product_date]: cacheableView,
    };
    const dates = Object.keys(histories).sort().slice(-7);
    const retained: Record<string, HistoryDayView> = {};
    for (const date of dates) {
      retained[date] = histories[date]!;
    }
    await this.#save({
      ...(current === undefined ? {} : { expiresAt: current.expiresAt }),
      histories: retained,
      ...(current?.historyList === undefined
        ? {}
        : { historyList: current.historyList }),
      ...(current?.today === undefined ? {} : { today: current.today }),
    });
  }

  public async removeHistory(productDate: string): Promise<void> {
    const current = await this.#load();
    if (current === undefined || current.histories[productDate] === undefined) {
      return;
    }
    const histories = { ...current.histories };
    delete histories[productDate];
    await this.#save({
      expiresAt: current.expiresAt,
      histories,
      ...(current.historyList === undefined
        ? {}
        : { historyList: current.historyList }),
      ...(current.today === undefined ? {} : { today: current.today }),
    });
  }

  public async saveHistoryList(view: HistoryListView): Promise<void> {
    const current = await this.#load();
    const missingDates = new Set(
      view.items
        .filter((item) => item.state === "MISSING")
        .map((item) => item.product_date),
    );
    const histories = { ...(current?.histories ?? {}) };
    for (const productDate of missingDates) {
      delete histories[productDate];
    }
    const today = current?.today;
    await this.#save({
      ...(current === undefined ? {} : { expiresAt: current.expiresAt }),
      histories,
      historyList: view,
      ...(today === undefined || missingDates.has(today.content.product_date)
        ? {}
        : { today }),
    });
  }

  public clear(): Promise<void> {
    return this.storage.remove(VIEW_CACHE_KEY);
  }

  async #evictDay(productDate: string, replaceToday: boolean): Promise<void> {
    const current = await this.#load();
    if (current === undefined) {
      return;
    }
    const { today, ...stored } = current;
    const keepToday =
      !replaceToday && today?.content.product_date !== productDate;
    if (
      current.histories[productDate] === undefined &&
      (today === undefined || keepToday)
    ) {
      return;
    }
    const histories = { ...stored.histories };
    delete histories[productDate];
    await this.#save({
      ...stored,
      histories,
      ...(today !== undefined && keepToday ? { today } : {}),
    });
  }

  async #load(): Promise<
    | {
        readonly histories: Readonly<Record<string, HistoryDayView>>;
        readonly historyList?: HistoryListView;
        readonly today?: TodayView;
        readonly expiresAt: number;
      }
    | undefined
  > {
    const value = await this.storage.get(VIEW_CACHE_KEY);
    if (
      !isRecord(value) ||
      value.version !== 1 ||
      value.scope !== this.scope ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= this.now() ||
      !isRecord(value.histories)
    ) {
      if (value !== undefined) {
        await this.storage.remove(VIEW_CACHE_KEY);
      }
      return undefined;
    }
    try {
      const histories: Record<string, HistoryDayView> = {};
      const onlineOnlyDates = new Set<string>();
      for (const [date, history] of Object.entries(value.histories)) {
        if (
          !isProductDate(date) ||
          !isRecord(history) ||
          historyContainsNote(history)
        ) {
          throw new Error("DAILY_HISTORY_CACHE_INVALID");
        }
        const projected = projectHistoryDayView(history);
        if (!canCacheDailyContent(projected.content)) {
          onlineOnlyDates.add(projected.product_date);
          continue;
        }
        histories[date] = projected;
      }
      let today = isRecord(value.today)
        ? projectTodayView(value.today)
        : undefined;
      if (today !== undefined && !canCacheDailyContent(today.content)) {
        onlineOnlyDates.add(today.content.product_date);
      }
      for (const date of onlineOnlyDates) {
        delete histories[date];
      }
      if (
        today !== undefined &&
        onlineOnlyDates.has(today.content.product_date)
      ) {
        today = undefined;
      }
      const historyList = isRecord(value.historyList)
        ? projectHistoryListView(value.historyList)
        : undefined;
      const views = Object.freeze({
        expiresAt: value.expiresAt,
        histories: Object.freeze(histories),
        ...(historyList === undefined ? {} : { historyList }),
        ...(today === undefined ? {} : { today }),
      });
      if (onlineOnlyDates.size > 0) {
        await this.#save(views);
      }
      return views;
    } catch {
      await this.storage.remove(VIEW_CACHE_KEY);
      return undefined;
    }
  }

  async #save(input: {
    readonly expiresAt?: number;
    readonly histories: Readonly<Record<string, HistoryDayView>>;
    readonly historyList?: HistoryListView;
    readonly today?: TodayView;
  }): Promise<void> {
    const stored: StoredViews = {
      expiresAt: input.expiresAt ?? this.now() + DAILY_VIEW_CACHE_TTL_MS,
      histories: storageValue(input.histories) as Readonly<
        Record<string, StorageValue>
      >,
      ...(input.historyList === undefined
        ? {}
        : { historyList: storageValue(input.historyList) }),
      scope: this.scope,
      ...(input.today === undefined
        ? {}
        : { today: storageValue(input.today) }),
      version: 1,
    };
    await this.storage.set(VIEW_CACHE_KEY, stored);
  }
}

function historyCacheProjection(view: HistoryDayView): HistoryDayView {
  const candidate = JSON.parse(JSON.stringify(view)) as Record<string, unknown>;
  const evening = candidate.evening;
  if (isRecord(evening) && isRecord(evening.feedback)) {
    delete evening.feedback.note;
  }
  return projectHistoryDayView(candidate);
}

function todayCacheProjection(view: TodayView): TodayView {
  const candidate = JSON.parse(JSON.stringify(view)) as Record<string, unknown>;
  const relationship = candidate.relationship;
  if (isRecord(relationship)) {
    delete relationship.node_display;
  }
  return projectTodayView(candidate);
}

function historyContainsNote(value: Record<string, unknown>): boolean {
  const evening = value.evening;
  return (
    isRecord(evening) &&
    isRecord(evening.feedback) &&
    Object.prototype.hasOwnProperty.call(evening.feedback, "note")
  );
}

export class PendingLightCommandStore {
  public constructor(
    private readonly storage: StoragePort,
    private readonly scope: string,
    private readonly now: () => number = Date.now,
  ) {}

  public async load(): Promise<PendingLightCommand | undefined> {
    const value = await this.storage.get(LIGHT_KEY);
    if (
      !isRecord(value) ||
      value.version !== 1 ||
      value.scope !== this.scope ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= this.now() ||
      typeof value.commandRef !== "string" ||
      !isProductDate(value.productDate) ||
      typeof value.resultRef !== "string" ||
      value.resultRef.length < 1
    ) {
      if (value !== undefined) {
        await this.clear();
      }
      return undefined;
    }
    return Object.freeze({
      commandRef: value.commandRef,
      productDate: value.productDate,
      resultRef: value.resultRef,
    });
  }

  public async save(value: PendingLightCommand): Promise<void> {
    const stored: StoredLightCommand = {
      commandRef: value.commandRef,
      expiresAt: this.now() + DAILY_VIEW_CACHE_TTL_MS,
      productDate: value.productDate,
      resultRef: value.resultRef,
      scope: this.scope,
      version: 1,
    };
    await this.storage.set(LIGHT_KEY, stored);
  }

  public clear(): Promise<void> {
    return this.storage.remove(LIGHT_KEY);
  }
}

export class PendingGenerationStore {
  public constructor(
    private readonly storage: StoragePort,
    private readonly scope: string,
    private readonly now: () => number = Date.now,
  ) {}

  public async load(): Promise<PendingGeneration | undefined> {
    const value = await this.storage.get(GENERATION_KEY);
    if (
      !isRecord(value) ||
      value.version !== 1 ||
      value.scope !== this.scope ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= this.now() ||
      !isProductDate(value.productDate) ||
      typeof value.commandRef !== "string" ||
      typeof value.expectedCheckinRevision !== "number" ||
      !Number.isInteger(value.expectedCheckinRevision) ||
      value.expectedCheckinRevision < 1 ||
      (value.intentRef !== undefined && typeof value.intentRef !== "string")
    ) {
      if (value !== undefined) {
        await this.clear();
      }
      return undefined;
    }
    return Object.freeze({
      commandRef: value.commandRef,
      expectedCheckinRevision: value.expectedCheckinRevision,
      ...(typeof value.intentRef === "string"
        ? { intentRef: value.intentRef }
        : {}),
      productDate: value.productDate,
    });
  }

  public async save(value: PendingGeneration): Promise<void> {
    const stored: StoredGeneration = {
      commandRef: value.commandRef,
      expectedCheckinRevision: value.expectedCheckinRevision,
      expiresAt: this.now() + DAILY_VIEW_CACHE_TTL_MS,
      ...(value.intentRef === undefined ? {} : { intentRef: value.intentRef }),
      productDate: value.productDate,
      scope: this.scope,
      version: 1,
    };
    await this.storage.set(GENERATION_KEY, stored);
  }

  public clear(): Promise<void> {
    return this.storage.remove(GENERATION_KEY);
  }
}

export class PendingTaskUpdateStore {
  public constructor(
    private readonly storage: StoragePort,
    private readonly scope: string,
    private readonly now: () => number = Date.now,
  ) {}

  public async load(): Promise<PendingTaskUpdate | undefined> {
    const value = await this.storage.get(TASK_KEY);
    if (
      !isRecord(value) ||
      value.version !== 1 ||
      value.scope !== this.scope ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= this.now() ||
      typeof value.commandRef !== "string" ||
      typeof value.expectedRevision !== "number" ||
      !Number.isInteger(value.expectedRevision) ||
      value.expectedRevision < 1 ||
      !isProductDate(value.productDate) ||
      !["UNMARKED", "INTERESTED", "COMPLETED", "SKIPPED"].includes(
        String(value.status),
      ) ||
      typeof value.taskRef !== "string" ||
      value.taskRef.length < 1
    ) {
      if (value !== undefined) {
        await this.clear();
      }
      return undefined;
    }
    return Object.freeze({
      commandRef: value.commandRef,
      expectedRevision: value.expectedRevision,
      productDate: value.productDate,
      status: value.status as PendingTaskUpdate["status"],
      taskRef: value.taskRef,
    });
  }

  public async save(value: PendingTaskUpdate): Promise<void> {
    const stored: StoredTaskUpdate = {
      commandRef: value.commandRef,
      expectedRevision: value.expectedRevision,
      expiresAt: this.now() + DAILY_VIEW_CACHE_TTL_MS,
      productDate: value.productDate,
      scope: this.scope,
      status: value.status,
      taskRef: value.taskRef,
      version: 1,
    };
    await this.storage.set(TASK_KEY, stored);
  }

  public clear(): Promise<void> {
    return this.storage.remove(TASK_KEY);
  }
}
