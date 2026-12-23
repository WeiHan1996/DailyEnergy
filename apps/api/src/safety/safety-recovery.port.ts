import type {
  SafetyRecoveryConfirmRequest,
  SafetyRecoveryStartRequest,
  SafetyView,
} from "@daily-energy/shared-schemas";

export type SafetyRecoveryCommand =
  | { readonly step: "START"; readonly request: SafetyRecoveryStartRequest }
  | {
      readonly step: "CONFIRM";
      readonly request: SafetyRecoveryConfirmRequest;
    };

export interface SafetyRecoveryStore {
  currentSafety(
    accountId: string,
    now: Date,
    expectedEpoch?: string,
  ): Promise<
    | {
        readonly accountState: "ACTIVE" | "RESTRICTED" | "DELETING";
        readonly epoch: string;
        readonly view: SafetyView;
      }
    | undefined
  >;
  applyRecovery(
    accountId: string,
    command: SafetyRecoveryCommand,
    now: Date,
    expectedEpoch?: string,
  ): Promise<"ACCEPTED" | "DUPLICATE" | "INVALID" | "CONFLICT">;
}
