import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import {
  SafetyRecoveryConfirmRequestSchema,
  SafetyRecoveryStartRequestSchema,
  type SafetyRecoveryConfirmRequest,
  type SafetyRecoveryStartRequest,
} from "@daily-energy/shared-schemas";
import type { Request } from "express";

import type { RuntimeConfig } from "../../bootstrap/runtime-config.js";
import { RUNTIME_CONFIG } from "../../composition/tokens.js";
import { resolveProductDate } from "../../product-date/product-date.js";
import { SafetyService } from "../../safety/safety.service.js";
import { ApiException } from "../common/api-exception.js";
import { RequestContextStore } from "../common/request-context.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("v1/safety")
export class SafetyController {
  public constructor(
    private readonly service: SafetyService,
    private readonly context: RequestContextStore,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
  ) {}

  @Get("current")
  async current(@Req() request: Request) {
    const result = await this.service.current(request);
    return this.#response(result.now, result.view);
  }

  @Post("recovery/start")
  @HttpCode(HttpStatus.OK)
  async start(
    @Req() request: Request,
    @Headers("idempotency-key") idempotency: string | undefined,
    @Body(new ZodValidationPipe(SafetyRecoveryStartRequestSchema))
    body: SafetyRecoveryStartRequest,
  ) {
    this.#assertCommand(idempotency, body.command_ref);
    const result = await this.service.recover(request, {
      step: "START",
      request: body,
    });
    return this.#response(result.now, result.view);
  }

  @Post("recovery/confirm")
  @HttpCode(HttpStatus.OK)
  async confirm(
    @Req() request: Request,
    @Headers("idempotency-key") idempotency: string | undefined,
    @Body(new ZodValidationPipe(SafetyRecoveryConfirmRequestSchema))
    body: SafetyRecoveryConfirmRequest,
  ) {
    this.#assertCommand(idempotency, body.command_ref);
    const result = await this.service.recover(request, {
      step: "CONFIRM",
      request: body,
    });
    return this.#response(result.now, result.view);
  }

  #assertCommand(idempotency: string | undefined, commandRef: string) {
    if (idempotency !== commandRef) {
      throw new ApiException({ code: "VALIDATION_FAILED" });
    }
  }

  #response(
    now: Date,
    data: Awaited<ReturnType<SafetyService["current"]>>["view"],
  ) {
    return {
      data,
      ok: true as const,
      product_date: resolveProductDate(now).productDate,
      product_date_policy_version: this.config.productDatePolicyVersion,
      request_id: this.context.get().requestId,
      server_now: now.toISOString(),
    };
  }
}
