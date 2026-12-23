import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import {
  ClientAnalyticsSignalRequestSchema,
  SafetyResourceActionRequestSchema,
  type ClientAnalyticsSignalRequest,
  type SafetyResourceActionRequest,
} from "@daily-energy/shared-schemas";
import type { Request } from "express";

import { AnalyticsSignalLimiter } from "../../analytics/analytics-signal-limiter.js";
import {
  AnalyticsService,
  type AnalyticsSignalServiceResult,
} from "../../analytics/analytics.service.js";
import type { RuntimeConfig } from "../../bootstrap/runtime-config.js";
import { RUNTIME_CONFIG } from "../../composition/tokens.js";
import { RequestContextStore } from "../common/request-context.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("v1/analytics")
export class AnalyticsController {
  readonly #safetyLimiter = new AnalyticsSignalLimiter();
  public constructor(
    private readonly service: AnalyticsService,
    private readonly limiter: AnalyticsSignalLimiter,
    private readonly contextStore: RequestContextStore,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
  ) {}

  @Post("signals")
  @HttpCode(HttpStatus.ACCEPTED)
  public async submit(
    @Req() request: Request,
    @Body(new ZodValidationPipe(ClientAnalyticsSignalRequestSchema))
    body: ClientAnalyticsSignalRequest,
  ) {
    this.limiter.consume(request.ip);
    return this.#toResponse(await this.service.accept(body));
  }

  @Post("safety-resource-actions")
  @HttpCode(HttpStatus.ACCEPTED)
  public async submitSafetyResourceAction(
    @Body(new ZodValidationPipe(SafetyResourceActionRequestSchema))
    body: SafetyResourceActionRequest,
  ) {
    this.#safetyLimiter.consume(undefined);
    return this.#toResponse(
      await this.service.acceptSafetyResourceAction(body),
    );
  }

  #toResponse(result: AnalyticsSignalServiceResult) {
    return {
      data: result.view,
      ok: true as const,
      product_date: result.resolution.productDate,
      product_date_policy_version: this.config.productDatePolicyVersion,
      request_id: this.contextStore.get().requestId,
      server_now: result.resolution.now.toISOString(),
    };
  }
}
