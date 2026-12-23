import type {
  QueueJobHandler,
  QueueTransaction,
  VersionedJobEnvelope,
} from "../queue/contracts.js";

export const safetySuppressionHandler: QueueJobHandler = Object.freeze({
  eventType: "SafetyActivated",
  eventVersion: "v1",
  async handle(envelope: VersionedJobEnvelope, transaction: QueueTransaction) {
    const result = await transaction.execute<{ readonly outcome: string }>(
      `SELECT daily_energy.execute_ai012_safety_suppression($1,$2) AS outcome`,
      [envelope.aggregateRef, envelope.aggregateRevision],
    );
    const outcome = result.rows[0]?.outcome;
    if (
      outcome !== "SAFETY_WORK_SUPPRESSED" &&
      outcome !== "SAFETY_EVENT_GONE"
    ) {
      throw new Error("SAFETY_SUPPRESSION_OUTCOME_INVALID");
    }
    return outcome;
  },
});
