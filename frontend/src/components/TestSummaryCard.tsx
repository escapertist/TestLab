import { Link } from "react-router";

import type { TestSummaryOut } from "../api/types";
import { formatDateTime } from "../utils/format";
import { TestStatusBadge } from "./TestStatusBadge";

export function TestSummaryCard({ test, showMaterial = false }: { test: TestSummaryOut; showMaterial?: boolean }) {
  return (
    <li className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow">
      {/* Вся карточка — одна ссылка: кликабельна любая её область, а не только подпись. */}
      <Link to={`/tests/${test.id}`} className="block p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">{test.title}</h3>
            {showMaterial && (
              <p className="mt-1 text-xs text-slate-500">Тест по материалу «{test.material_title}»</p>
            )}
            <p className="mt-1 text-xs text-slate-500">создан {formatDateTime(test.created_at)}</p>
          </div>
          <TestStatusBadge status={test.status} />
        </div>
      </Link>
    </li>
  );
}
