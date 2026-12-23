import { createHash, randomBytes } from "node:crypto";

import { Inject, Injectable, Optional } from "@nestjs/common";
import type {
  SafetyRecoveryCommand,
  SafetyRecoveryStore,
} from "./safety-recovery.port.js";
import type { Request } from "express";

import { AuthService } from "../auth/auth.service.js";
import {
  PRODUCT_DATE_CLOCK,
  SAFETY_RECOVERY_STORE,
} from "../composition/tokens.js";
import type { ProductDateClock } from "../product-date/product-date.js";
import { ApiException } from "../transport/common/api-exception.js";
import { safetyContinuationFrom } from "../transport/common/safety-continuation.js";

const CONTINUATION_TTL_MS = 15 * 60_000;
const MAX_GRANTS = 4_096;
const SAFETY_TOKEN = /^sc1_[A-Za-z0-9_-]{43}$/u;

interface Grant {
  readonly accountId: string;
  readonly epoch: string;
  readonly expiresAt: number;
}

interface SafetyIdentity {
  readonly accountId: string;
  readonly grant?: Grant;
  readonly token?: string;
}

function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

@Injectable()
export class SafetyService {
  readonly #grants = new Map<string, Grant>();

  public constructor(
    @Optional()
    @Inject(SAFETY_RECOVERY_STORE)
    private readonly store: SafetyRecoveryStore | undefined,
    @Inject(PRODUCT_DATE_CLOCK) private readonly clock: ProductDateClock,
    private readonly auth: AuthService,
  ) {}

  public configured(): boolean {
    return this.store !== undefined;
  }

  public async verify(continuation: string | undefined): Promise<boolean> {
    const now = this.clock.now();
    const grant = this.#lookup(continuation, now);
    if (grant === undefined || this.store === undefined) {
      return false;
    }
    const snapshot = await this.store.currentSafety(
      grant.accountId,
      now,
      grant.epoch,
    );
    return snapshot !== undefined && snapshot.view.state !== "CLEAR";
  }

  public async current(request: Request) {
    const now = this.clock.now();
    const store = this.#requireStore();
    const identity = await this.#identity(request, now);
    const snapshot = await store.currentSafety(
      identity.accountId,
      now,
      identity.grant?.epoch,
    );
    if (snapshot === undefined) {
      throw new ApiException({ code: "AUTH_INVALID" });
    }
    if (snapshot.view.state === "CLEAR") {
      return { now, ...snapshot };
    }
    const issued =
      identity.token !== undefined &&
      this.#lookup(identity.token, now)?.epoch === snapshot.epoch
        ? identity.token
        : this.#issue(identity.accountId, snapshot.epoch, now);
    return {
      now,
      ...snapshot,
      view: { ...snapshot.view, safety_continuation_token: issued },
    };
  }

  public async recover(request: Request, command: SafetyRecoveryCommand) {
    const now = this.clock.now();
    const store = this.#requireStore();
    const identity = await this.#identity(request, now);
    const outcome = await store.applyRecovery(
      identity.accountId,
      command,
      now,
      identity.grant?.epoch,
    );
    if (outcome === "CONFLICT") {
      throw new ApiException({ code: "IDEMPOTENCY_CONFLICT" });
    }
    if (outcome === "INVALID") {
      throw new ApiException({ code: "SAFETY_RECOVERY_PRECONDITION" });
    }
    if (
      command.step === "CONFIRM" &&
      outcome === "ACCEPTED" &&
      identity.token !== undefined
    ) {
      this.#grants.delete(tokenKey(identity.token));
    }
    // Re-read by account after the write. A new high-risk decision always wins.
    const snapshot = await store.currentSafety(identity.accountId, now);
    if (snapshot === undefined) {
      throw new ApiException({ code: "AUTH_INVALID" });
    }
    // A stale continuation must not mint a new grant for a later episode.
    if (
      identity.grant !== undefined &&
      snapshot.view.state !== "CLEAR" &&
      snapshot.epoch !== identity.grant.epoch
    ) {
      throw new ApiException({ code: "SAFETY_RECOVERY_PRECONDITION" });
    }
    return { now, view: snapshot.view };
  }

  #requireStore(): SafetyRecoveryStore {
    if (this.store === undefined) {
      throw new ApiException({ code: "FEATURE_DISABLED" });
    }
    return this.store;
  }

  async #identity(request: Request, now: Date): Promise<SafetyIdentity> {
    const token = safetyContinuationFrom(request);
    const grant = this.#lookup(token, now);
    const resolved = await this.auth.resolveAuthorization(
      request.headers.authorization,
    );
    if (resolved.status === "ACTIVE") {
      const accountId = resolved.principal.accountId;
      return {
        accountId,
        ...(grant?.accountId === accountId && token !== undefined
          ? { token }
          : {}),
      };
    }
    if (grant !== undefined && token !== undefined) {
      return { accountId: grant.accountId, grant, token };
    }
    throw new ApiException({
      code:
        resolved.status === "EXPIRED"
          ? "AUTH_SESSION_EXPIRED"
          : "AUTH_REQUIRED",
    });
  }

  #lookup(token: string | undefined, now: Date): Grant | undefined {
    if (token === undefined || !SAFETY_TOKEN.test(token)) {
      return undefined;
    }
    const key = tokenKey(token);
    const grant = this.#grants.get(key);
    if (grant !== undefined && now.getTime() >= grant.expiresAt) {
      this.#grants.delete(key);
      return undefined;
    }
    return grant;
  }

  #issue(accountId: string, epoch: string, now: Date): string {
    for (const [key, grant] of this.#grants) {
      if (now.getTime() >= grant.expiresAt) {
        this.#grants.delete(key);
      }
    }
    if (this.#grants.size >= MAX_GRANTS) {
      const first = this.#grants.keys().next().value;
      if (first !== undefined) {
        this.#grants.delete(first);
      }
    }
    const token = `sc1_${randomBytes(32).toString("base64url")}`;
    this.#grants.set(tokenKey(token), {
      accountId,
      epoch,
      expiresAt: now.getTime() + CONTINUATION_TTL_MS,
    });
    return token;
  }
}
