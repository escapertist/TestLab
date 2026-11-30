import { Link } from "react-router";

import type { TestSummaryOut } from "../api/types";
import { formatDateTime } from "../utils/format";
import { TestStatusBadge } from "./TestStatusBadge";

export function TestSummaryCard({ test }: { test: TestSummaryOut }) {
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">{test.title}</h3>
          <p className="mt-1 text-xs text-slate-500">создан {formatDateTime(test.created_at)}</p>
        </div>
        <TestStatusBadge status={test.status} />
      </div>
      <Link to={`/tests/${test.id}`} className="mt-3 inline-block text-sm font-medium text-slate-900 hover:underline">
        Открыть
      </Link>
    </li>
  );
}
