import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { listMyAssignments } from "../api/assignments";
import { startAttempt } from "../api/attempts";
import { ApiError } from "../api/http";
import type { MyAssignmentOut } from "../api/types";
import { AssignmentStatusBadge } from "../components/AssignmentStatusBadge";
import { Alert, Button, Card } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

function startLabel(assignment: MyAssignmentOut): string {
  return assignment.result_id === null ? "Начать" : "Продолжить";
}

export function MyAssignmentsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const assignmentsQuery = useQuery({
    queryKey: ["assignments", "my"],
    queryFn: listMyAssignments,
    // Балл выставляет преподаватель: список не должен показывать устаревшее состояние.
    staleTime: 0,
  });

  const error = useApiError(assignmentsQuery.error);

  const startMutation = useMutation({
    mutationFn: startAttempt,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["assignments", "my"] });
      navigate(`/results/${result.id}`);
    },
    onError: () => {
      void assignmentsQuery.refetch();
    },
  });
  const startError = useApiError(startMutation.error);

  if (assignmentsQuery.error instanceof ApiError && assignmentsQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Список тестов доступен только студенту.</p>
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
        <h1 className="text-xl font-semibold">Тесты</h1>
        <p className="text-sm text-slate-500">Выберите тест, чтобы пройти его или посмотреть ответы.</p>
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

      {startMutation.isError && <Alert title={startError.title}>{startError.message}</Alert>}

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
          {assignments.map((item) => {
            const opened = item.result_id !== null && item.result_status !== "in_progress";
            const content = (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.test_title}</h2>
                  <p className="mt-1 text-xs text-slate-500">выдан {formatDateTime(item.created_at)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <AssignmentStatusBadge
                    status={item.result_status}
                    finalScore={item.final_score}
                    maxScore={item.max_score}
                  />
                  {!opened && (
                    <Button
                      onClick={() => startMutation.mutate(item.id)}
                      disabled={startMutation.isPending}
                    >
                      {startMutation.isPending && startMutation.variables === item.id
                        ? "Открываем…"
                        : startLabel(item)}
                    </Button>
                  )}
                </div>
              </div>
            );

            return (
              <li key={item.id}>
                {opened ? (
                  <Link
                    to={`/results/${item.result_id}`}
                    className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:bg-slate-50"
                  >
                    {content}
                  </Link>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
