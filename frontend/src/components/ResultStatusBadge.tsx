import type { ResultStatus } from "../api/types";

const STATUS_LABELS: Record<ResultStatus, string> = {
  in_progress: "в процессе",
  auto_checked: "ждёт проверки",
  graded: "оценено",
};

const STATUS_STYLES: Record<ResultStatus, string> = {
  in_progress: "bg-amber-100 text-amber-800",
  auto_checked: "bg-sky-100 text-sky-800",
  graded: "bg-emerald-100 text-emerald-800",
};

export function ResultStatusBadge({ status }: { status: ResultStatus }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
