import type { ResultStatus } from "../api/types";
import { formatScore } from "../utils/format";
import { ScoreLabel } from "./ScoreLabel";

type PendingState = "todo" | "checking";

const STATE_LABELS: Record<PendingState, string> = {
  todo: "Надо сделать",
  checking: "На проверке",
};

const STATE_STYLES: Record<PendingState, string> = {
  todo: "bg-amber-100 text-amber-800",
  checking: "bg-sky-100 text-sky-800",
};

/**
 * Состояние назначения глазами студента: graded показывает оценку вместо статуса,
 * потому что проверять больше нечего.
 */
export function AssignmentStatusBadge({
  status,
  finalScore,
  maxScore,
}: {
  status: ResultStatus | null;
  finalScore: number | null;
  maxScore: number;
}) {
  if (status === "graded") {
    return (
      <ScoreLabel tone="emerald">
        Оценка {formatScore(finalScore)}/{formatScore(maxScore)}
      </ScoreLabel>
    );
  }
  const state: PendingState = status === "auto_checked" ? "checking" : "todo";
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATE_STYLES[state]}`}>
      {STATE_LABELS[state]}
    </span>
  );
}
