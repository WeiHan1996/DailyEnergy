import { Controller, Get, Inject, Req, UseGuards } from "@nestjs/common";

import type { Request } from "express";

import type { RuntimeConfig } from "../../bootstrap/runtime-config.js";
import { RUNTIME_CONFIG } from "../../composition/tokens.js";
import { resolveProductDate } from "../../product-date/product-date.js";
import { SafetyService } from "../../safety/safety.service.js";
import { RequestContextStore } from "../common/request-context.js";
import { ApiException } from "../common/api-exception.js";
import { LaunchAudienceGuard } from "./launch-audience.guard.js";

function featureDisabled(): never {
  throw new ApiException({
    code: "FEATURE_DISABLED",
  });
}

@Controller("v1")
export class PublicController {
  public constructor(
    private readonly safety: SafetyService,
    private readonly context: RequestContextStore,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
  ) {}

  @Get("bootstrap/launch")
  @UseGuards(LaunchAudienceGuard)
  public async getLaunchState(@Req() request: Request) {
    if (!this.safety.configured()) {
      return featureDisabled();
    }
    const snapshot = await this.safety.current(request);
    if (snapshot.view.state === "CLEAR") {
      return featureDisabled();
    }
    return {
      ok: true as const,
      data: { route: "SAFE_001" as const, safety: snapshot.view },
      product_date: resolveProductDate(snapshot.now).productDate,
      product_date_policy_version: this.config.productDatePolicyVersion,
      request_id: this.context.get().requestId,
      server_now: snapshot.now.toISOString(),
    };
  }
}
