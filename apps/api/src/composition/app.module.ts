import { Module, type DynamicModule, type Provider } from "@nestjs/common";
import {
  UNAVAILABLE_ANALYTICS_AGGREGATE_STORE,
  UNAVAILABLE_CHECKIN_STORE,
  UNAVAILABLE_CONSENT_PROFILE_STORE,
  UNAVAILABLE_DAILY_GENERATION_STORE,
  UNAVAILABLE_DAILY_INTERACTION_STORE,
  UNAVAILABLE_DATA_RIGHTS_STORE,
  UNAVAILABLE_EVENING_STORE,
  UNAVAILABLE_MATTER_STORE,
  UNAVAILABLE_WEEKLY_STORE,
} from "@daily-energy/server-adapters/api";

import { AnalyticsSignalLimiter } from "../analytics/analytics-signal-limiter.js";
import { AnalyticsService } from "../analytics/analytics.service.js";

import { AuthAttemptLimiter } from "../auth/auth-attempt-limiter.js";
import { AuthService } from "../auth/auth.service.js";
import {
  DevelopmentWechatCodeExchange,
  UNAVAILABLE_AUTH_STORE,
  UNAVAILABLE_WECHAT_CODE_EXCHANGE,
} from "../auth/contracts.js";
import { ShutdownObserver } from "../bootstrap/shutdown-observer.js";
import { CheckinService } from "../checkin/checkin.service.js";
import { ConsentProfileService } from "../consent-profile/consent-profile.service.js";
import { GenerationService } from "../generation/generation.service.js";
import { DailyInteractionService } from "../daily-interaction/daily-interaction.service.js";
import { DataRightsService } from "../data-rights/data-rights.service.js";
import { DeletionStatusAttemptLimiter } from "../data-rights/deletion-status-attempt-limiter.js";
import {
  developmentDeletionStatusTokenIssuer,
  developmentMatterTitleCodec,
  UNAVAILABLE_DELETION_STATUS_TOKEN_ISSUER,
  UNAVAILABLE_MATTER_TITLE_CODEC,
} from "../data-rights/data-rights-codec.js";
import { EveningService } from "../evening/evening.service.js";
import { MatterService } from "../matter/matter.service.js";
import { WeeklyService } from "../weekly/weekly.service.js";
import {
  developmentEveningNoteCodec,
  UNAVAILABLE_EVENING_NOTE_CODEC,
} from "../evening/evening-note-codec.js";
import {
  UNAVAILABLE_EVENING_SAFETY_GATE,
  UNAVAILABLE_EVENING_SAFETY_STORE,
} from "../evening/evening-safety.js";
import { SafetyService } from "../safety/safety.service.js";
import { SafetyController } from "../transport/public/safety.controller.js";
import { createSafetyInputAdapter } from "../safety/safety-input.js";
import {
  developmentPreferredNameCodec,
  UNAVAILABLE_PREFERRED_NAME_CODEC,
} from "../consent-profile/preferred-name-codec.js";
import {
  ApiTelemetry,
  NOOP_TELEMETRY_RUNTIME,
} from "../observability/api-telemetry.js";
import {
  OrdinaryLogger,
  STANDARD_OUTPUT_LOG_SINK,
} from "../observability/ordinary-logger.js";
import { SYSTEM_PRODUCT_DATE_CLOCK } from "../product-date/product-date.js";
import { AdminAudienceGuard } from "../transport/admin/admin-audience.guard.js";
import { AdminController } from "../transport/admin/admin.controller.js";
import { ApiExceptionFilter } from "../transport/common/api-exception.filter.js";
import { HttpLoggingInterceptor } from "../transport/common/http-logging.interceptor.js";
import { MaintenanceGuard } from "../transport/common/maintenance.guard.js";
import { RequestContextStore } from "../transport/common/request-context.js";
import { AuthController } from "../transport/public/auth.controller.js";
import { AnalyticsController } from "../transport/public/analytics.controller.js";
import { CheckinController } from "../transport/public/checkin.controller.js";
import { ConsentProfileController } from "../transport/public/consent-profile.controller.js";
import { SupportController } from "../transport/public/support.controller.js";
import { HealthController } from "../transport/public/health.controller.js";
import { GenerationController } from "../transport/public/generation.controller.js";
import { DailyInteractionController } from "../transport/public/daily-interaction.controller.js";
import { DataRightsController } from "../transport/public/data-rights.controller.js";
import { DeletionStatusController } from "../transport/public/deletion-status.controller.js";
import { EveningController } from "../transport/public/evening.controller.js";
import { MatterController } from "../transport/public/matter.controller.js";
import { WeeklyController } from "../transport/public/weekly.controller.js";
import { HealthService } from "../transport/public/health.service.js";
import { LaunchAudienceGuard } from "../transport/public/launch-audience.guard.js";
import { PublicAudienceGuard } from "../transport/public/public-audience.guard.js";
import { PublicController } from "../transport/public/public.controller.js";
import { SessionGuard } from "../transport/public/session.guard.js";
import {
  ADMIN_AUDIENCE_VERIFIER,
  ANALYTICS_AGGREGATE_STORE,
  AUTH_STORE,
  CHECKIN_STORE,
  CONSENT_PROFILE_STORE,
  DAILY_GENERATION_STORE,
  DAILY_INTERACTION_STORE,
  DATA_RIGHTS_STORE,
  DELETION_STATUS_TOKEN_ISSUER,
  EVENING_NOTE_CODEC,
  EVENING_SAFETY_GATE,
  EVENING_SAFETY_STORE,
  EVENING_STORE,
  MATTER_TITLE_CODEC,
  MATTER_STORE,
  WEEKLY_STORE,
  type ApiComposition,
  ORDINARY_LOG_SINK,
  PREFERRED_NAME_CODEC,
  PRODUCT_DATE_CLOCK,
  PUBLIC_AUDIENCE_VERIFIER,
  READINESS_CHECKS,
  RUNTIME_CONFIG,
  SAFETY_CONTINUATION_VERIFIER,
  SAFETY_RECOVERY_STORE,
  SHUTDOWN_DRAIN_HOOKS,
  TELEMETRY_RUNTIME,
  WECHAT_CODE_EXCHANGE,
} from "./tokens.js";
import { DENY_ALL_AUDIENCE_VERIFIER } from "./types.js";

@Module({})
export class ApiModule {
  public static register(composition: ApiComposition): DynamicModule {
    const developmentWechat = ["LOCAL", "CI", "DEV"].includes(
      composition.config.environment,
    )
      ? new DevelopmentWechatCodeExchange(composition.config.environment)
      : UNAVAILABLE_WECHAT_CODE_EXCHANGE;
    const developmentProfileCodec = ["LOCAL", "CI", "DEV"].includes(
      composition.config.environment,
    )
      ? developmentPreferredNameCodec()
      : UNAVAILABLE_PREFERRED_NAME_CODEC;
    const developmentNoteCodec = ["LOCAL", "CI", "DEV"].includes(
      composition.config.environment,
    )
      ? developmentEveningNoteCodec()
      : UNAVAILABLE_EVENING_NOTE_CODEC;
    const developmentMatterCodec = ["LOCAL", "CI", "DEV"].includes(
      composition.config.environment,
    )
      ? developmentMatterTitleCodec()
      : UNAVAILABLE_MATTER_TITLE_CODEC;
    const developmentStatusTokenIssuer = ["LOCAL", "CI", "DEV"].includes(
      composition.config.environment,
    )
      ? developmentDeletionStatusTokenIssuer()
      : UNAVAILABLE_DELETION_STATUS_TOKEN_ISSUER;
    const providers: Provider[] = [
      { provide: RUNTIME_CONFIG, useValue: composition.config },
      {
        provide: ANALYTICS_AGGREGATE_STORE,
        useValue:
          composition.overrides?.analyticsAggregateStore ??
          UNAVAILABLE_ANALYTICS_AGGREGATE_STORE,
      },
      {
        provide: AUTH_STORE,
        useValue: composition.overrides?.authStore ?? UNAVAILABLE_AUTH_STORE,
      },
      {
        provide: CONSENT_PROFILE_STORE,
        useValue:
          composition.overrides?.consentProfileStore ??
          UNAVAILABLE_CONSENT_PROFILE_STORE,
      },
      {
        provide: CHECKIN_STORE,
        useValue:
          composition.overrides?.checkinStore ?? UNAVAILABLE_CHECKIN_STORE,
      },
      {
        provide: DAILY_GENERATION_STORE,
        useValue:
          composition.overrides?.dailyGenerationStore ??
          UNAVAILABLE_DAILY_GENERATION_STORE,
      },
      {
        provide: DAILY_INTERACTION_STORE,
        useValue:
          composition.overrides?.dailyInteractionStore ??
          UNAVAILABLE_DAILY_INTERACTION_STORE,
      },
      {
        provide: DATA_RIGHTS_STORE,
        useValue:
          composition.overrides?.dataRightsStore ??
          UNAVAILABLE_DATA_RIGHTS_STORE,
      },
      {
        provide: DELETION_STATUS_TOKEN_ISSUER,
        useValue:
          composition.overrides?.deletionStatusTokenIssuer ??
          developmentStatusTokenIssuer,
      },
      {
        provide: EVENING_STORE,
        useValue:
          composition.overrides?.eveningStore ?? UNAVAILABLE_EVENING_STORE,
      },
      {
        provide: MATTER_TITLE_CODEC,
        useValue:
          composition.overrides?.matterTitleCodec ?? developmentMatterCodec,
      },
      {
        provide: MATTER_STORE,
        useValue:
          composition.overrides?.matterStore ?? UNAVAILABLE_MATTER_STORE,
      },
      {
        provide: WEEKLY_STORE,
        useValue:
          composition.overrides?.weeklyStore ?? UNAVAILABLE_WEEKLY_STORE,
      },
      {
        provide: EVENING_NOTE_CODEC,
        useValue:
          composition.overrides?.eveningNoteCodec ?? developmentNoteCodec,
      },
      {
        provide: EVENING_SAFETY_GATE,
        useValue:
          composition.overrides?.eveningSafetyGate ??
          (composition.overrides?.safetyInput === undefined
            ? UNAVAILABLE_EVENING_SAFETY_GATE
            : createSafetyInputAdapter(composition.overrides.safetyInput)),
      },
      {
        provide: EVENING_SAFETY_STORE,
        useValue:
          composition.overrides?.eveningSafetyStore ??
          UNAVAILABLE_EVENING_SAFETY_STORE,
      },
      {
        provide: PREFERRED_NAME_CODEC,
        useValue:
          composition.overrides?.preferredNameCodec ?? developmentProfileCodec,
      },
      {
        provide: PRODUCT_DATE_CLOCK,
        useValue:
          composition.overrides?.productDateClock ?? SYSTEM_PRODUCT_DATE_CLOCK,
      },
      {
        provide: WECHAT_CODE_EXCHANGE,
        useValue:
          composition.overrides?.wechatCodeExchange ?? developmentWechat,
      },
      {
        provide: PUBLIC_AUDIENCE_VERIFIER,
        useValue:
          composition.overrides?.publicAudienceVerifier ??
          DENY_ALL_AUDIENCE_VERIFIER,
      },
      {
        provide: ADMIN_AUDIENCE_VERIFIER,
        useValue:
          composition.overrides?.adminAudienceVerifier ??
          DENY_ALL_AUDIENCE_VERIFIER,
      },
      SafetyService,
      ...(composition.overrides?.safetyRecoveryStore === undefined
        ? []
        : [
            {
              provide: SAFETY_RECOVERY_STORE,
              useValue: composition.overrides.safetyRecoveryStore,
            },
          ]),
      {
        provide: SAFETY_CONTINUATION_VERIFIER,
        inject: [SafetyService],
        useFactory: (safety: SafetyService) =>
          composition.overrides?.safetyContinuationVerifier ?? safety,
      },
      {
        provide: READINESS_CHECKS,
        useValue: composition.overrides?.readinessChecks ?? [],
      },
      {
        provide: SHUTDOWN_DRAIN_HOOKS,
        useValue: composition.overrides?.shutdownDrainHooks ?? [],
      },
      {
        provide: ORDINARY_LOG_SINK,
        useValue:
          composition.overrides?.ordinaryLogSink ?? STANDARD_OUTPUT_LOG_SINK,
      },
      {
        provide: TELEMETRY_RUNTIME,
        useValue:
          composition.overrides?.telemetryRuntime ?? NOOP_TELEMETRY_RUNTIME,
      },
      AdminAudienceGuard,
      AnalyticsSignalLimiter,
      AnalyticsService,
      ApiTelemetry,
      ApiExceptionFilter,
      AuthAttemptLimiter,
      AuthService,
      CheckinService,
      ConsentProfileService,
      DailyInteractionService,
      DataRightsService,
      DeletionStatusAttemptLimiter,
      EveningService,
      GenerationService,
      MatterService,
      WeeklyService,
      HealthService,
      HttpLoggingInterceptor,
      LaunchAudienceGuard,
      MaintenanceGuard,
      OrdinaryLogger,
      PublicAudienceGuard,
      RequestContextStore,
      SessionGuard,
      ShutdownObserver,
    ];
    return {
      controllers: [
        AdminController,
        AnalyticsController,
        AuthController,
        CheckinController,
        ConsentProfileController,
        DailyInteractionController,
        DataRightsController,
        DeletionStatusController,
        EveningController,
        GenerationController,
        MatterController,
        WeeklyController,
        HealthController,
        PublicController,
        SafetyController,
        SupportController,
      ],
      module: ApiModule,
      providers,
    };
  }
}
