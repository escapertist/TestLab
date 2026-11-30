import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { listMyAssignments } from "../api/assignments";
import { ApiError } from "../api/http";
import { TestStatusBadge } from "../components/TestStatusBadge";
import { Alert, Button, Card } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

export function MyAssignmentsPage() {
  const assignmentsQuery = useQuery({
    queryKey: ["assignments", "my"],
    queryFn: listMyAssignments,
  });

  const error = useApiError(assignmentsQuery.error);

  if (assignmentsQuery.error instanceof ApiError && assignmentsQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Мои назначения доступны только студенту.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  const assignments = assignmentsQuery.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Мои назначения</h1>
        <p className="text-sm text-slate-500">
          Прохождение теста появится в следующем обновлении: сейчас назначения доступны только для
          просмотра.
        </p>
      </div>

      {assignmentsQuery.isPending && <p className="text-sm text-slate-500">Загрузка назначений…</p>}

      {assignmentsQuery.isError && (
        <Alert
          title={error.title}
          action={
            error.canRetry ? (
              <Button variant="secondary" onClick={() => assignmentsQuery.refetch()}>
                Повторить
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Alert>
      )}

      {assignmentsQuery.isSuccess && assignments.length === 0 && (
        <Card className="text-center">
          <h2 className="text-lg font-semibold">Назначений пока нет</h2>
          <p className="mt-2 text-sm text-slate-600">
            Когда преподаватель назначит тест, он появится здесь.
          </p>
        </Card>
      )}

      {assignments.length > 0 && (
        <ul className="space-y-3">
          {assignments.map((item) => (
            <li key={item.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.test_title}</h2>
                  <p className="mt-1 text-xs text-slate-500">выдан {formatDateTime(item.created_at)}</p>
                </div>
                <TestStatusBadge status={item.test_status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
