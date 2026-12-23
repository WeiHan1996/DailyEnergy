import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ClientContextSchema,
  CommandRefSchema,
} from "@daily-energy/shared-schemas";
import type { Request } from "express";
import { z } from "zod";

import type { RuntimeConfig } from "../../bootstrap/runtime-config.js";
import {
  EVENING_SAFETY_GATE,
  EVENING_SAFETY_STORE,
  PRODUCT_DATE_CLOCK,
  RUNTIME_CONFIG,
} from "../../composition/tokens.js";
import type {
  EveningSafetyInputGate,
  EveningSafetyStore,
} from "../../evening/evening-safety.js";
import {
  resolveProductDate,
  type ProductDateClock,
} from "../../product-date/product-date.js";
import { checkSafetyInput } from "../../safety/safety-input.js";
import { ApiException } from "../common/api-exception.js";
import { RequestContextStore } from "../common/request-context.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { SessionGuard, sessionPrincipalFromRequest } from "./session.guard.js";

// Mirrors the existing OpenAPI SupportFeedbackRequest. No case is created.
const SupportFeedbackRequestSchema = z.strictObject({
  category: z.enum(["BUG", "CONTENT", "PRIVACY", "ACCOUNT", "OTHER"]),
  client_context: ClientContextSchema.optional(),
  command_ref: CommandRefSchema,
  description: z
    .string()
    .refine((value) => {
      const count = Array.from(value).length;
      return count >= 1 && count <= 500;
    })
    .optional(),
});

@Controller("v1/support")
@UseGuards(SessionGuard)
export class SupportController {
  public constructor(
    @Inject(EVENING_SAFETY_GATE) private readonly gate: EveningSafetyInputGate,
    @Inject(EVENING_SAFETY_STORE) private readonly store: EveningSafetyStore,
    @Inject(PRODUCT_DATE_CLOCK) private readonly clock: ProductDateClock,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
    private readonly contextStore: RequestContextStore,
  ) {}

  @Post("feedback")
  @HttpCode(HttpStatus.OK)
  public async submitFeedback(
    @Req() request: Request,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(SupportFeedbackRequestSchema))
    body: z.infer<typeof SupportFeedbackRequestSchema>,
  ) {
    if (idempotencyKey !== body.command_ref) {
      throw new ApiException({ code: "IDEMPOTENCY_CONFLICT" });
    }
    const principal = sessionPrincipalFromRequest(request);
    const resolution = resolveProductDate(this.clock.now());
    if (body.description !== undefined) {
      await checkSafetyInput(
        this.gate,
        this.store,
        {
          accountId: principal.accountId,
          commandRef: body.command_ref,
          note: body.description,
          surface: "SET-005",
        },
        resolution,
      );
    }
    return {
      ok: true as const,
      request_id: this.contextStore.get().requestId,
      server_now: resolution.now.toISOString(),
      product_date: resolution.productDate,
      product_date_policy_version: this.config.productDatePolicyVersion,
      data: {
        command_ref: body.command_ref,
        operation: "SUPPORT_FEEDBACK",
        outcome: "ACCEPTED" as const,
      },
    };
  }
}
