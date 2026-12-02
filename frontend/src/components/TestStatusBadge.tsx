import type { TestStatus } from "../api/types";

const STATUS_LABELS: Record<TestStatus, string> = {
  draft: "черновик",
  assigned: "назначен",
};

const STATUS_STYLES: Record<TestStatus, string> = {
  draft: "bg-amber-100 text-amber-800",
  assigned: "bg-emerald-100 text-emerald-800",
};

export function TestStatusBadge({ status }: { status: TestStatus }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
