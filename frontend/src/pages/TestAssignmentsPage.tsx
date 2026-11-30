import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { cancelAssignment, listTestAssignments } from "../api/assignments";
import { ApiError } from "../api/http";
import { getTest } from "../api/tests";
import type { AssignmentOut } from "../api/types";
import { AssignStudentDialog } from "../components/AssignStudentDialog";
import { TestStatusBadge } from "../components/TestStatusBadge";
import { Alert, Button, Card, ConfirmDialog } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

export function TestAssignmentsPage() {
  const { testId = "" } = useParams();
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [pendingCancel, setPendingCancel] = useState<AssignmentOut | null>(null);
  const [assignedCount, setAssignedCount] = useState<number | null>(null);

  const testQuery = useQuery({
    queryKey: ["test", testId],
    queryFn: () => getTest(testId),
    enabled: Boolean(testId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ["assignments", testId],
    queryFn: () => listTestAssignments(testId),
    enabled: Boolean(testId),
  });

  const cancelMutation = useMutation({
    mutationFn: (assignmentId: string) => cancelAssignment(assignmentId),
    onSuccess: () => {
      setPendingCancel(null);
      queryClient.invalidateQueries({ queryKey: ["assignments", testId] });
    },
    onError: () => {
      // Назначения мог отменить кто-то ещё — показываем текст и перезапрашиваем список.
      setPendingCancel(null);
      queryClient.invalidateQueries({ queryKey: ["assignments", testId] });
    },
  });

  const testError = useApiError(testQuery.error);
  const assignmentsError = useApiError(assignmentsQuery.error);
  const cancelError = useApiError(cancelMutation.error);

  if (testQuery.error instanceof ApiError && testQuery.error.status === 404) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Тест не найден</h1>
        <p className="mt-2 text-sm text-slate-600">
          Возможно, тест удалён или принадлежит другому преподавателю.
        </p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  if (testQuery.error instanceof ApiError && testQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Назначения теста доступны только преподавателю.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  if (testQuery.isError) {
    return (
      <Alert
        title={testError.title}
        action={
          testError.canRetry ? (
            <Button variant="secondary" onClick={() => testQuery.refetch()}>
              Повторить
            </Button>
          ) : undefined
        }
      >
        {testError.message}
      </Alert>
    );
  }

  if (testQuery.isPending || !testQuery.data) {
    return <p className="text-sm text-slate-500">Загрузка теста…</p>;
  }

  const test = testQuery.data;
  const assignments = assignmentsQuery.data?.items ?? [];
  const assignedIds = new Set(assignments.map((item) => item.student.id));
  const canAssign = test.status === "published";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/tests/${test.id}`} className="text-sm text-slate-500 hover:text-slate-900">
            ← К тесту
          </Link>
          <h1 className="mt-1 text-xl font-semibold">Назначения теста «{test.title}»</h1>
          <p className="text-sm text-slate-500">
            {assignmentsQuery.data ? `выдано студентов: ${assignmentsQuery.data.total}` : "Загрузка…"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TestStatusBadge status={test.status} />
          <Button disabled={!canAssign} onClick={() => setAssignOpen(true)}>
            Назначить
          </Button>
        </div>
      </div>

      {!canAssign && (
        <p className="text-xs text-slate-500">
          Назначить можно только опубликованный тест: черновик и архив студентам не выдаются.
        </p>
      )}

      {assignedCount !== null && (
        <Alert variant="success" title="Назначение создано">
          Студентов назначено: {assignedCount}.
        </Alert>
      )}

      {cancelMutation.isError && <Alert title={cancelError.title}>{cancelError.message}</Alert>}

      {assignmentsQuery.isPending && <p className="text-sm text-slate-500">Загрузка назначений…</p>}

      {assignmentsQuery.isError && (
        <Alert
          title={assignmentsError.title}
          action={
            assignmentsError.canRetry ? (
              <Button variant="secondary" onClick={() => assignmentsQuery.refetch()}>
                Повторить
              </Button>
            ) : undefined
          }
        >
          {assignmentsError.message}
        </Alert>
      )}

      {assignmentsQuery.isSuccess && assignments.length === 0 && (
        <Card className="text-center">
          <h2 className="text-lg font-semibold">Тест ещё никому не назначен</h2>
          <p className="mt-2 text-sm text-slate-600">
            {canAssign
              ? "Выберите студентов, и тест появится в их назначениях."
              : "Опубликуйте тест, чтобы назначать его студентам."}
          </p>
          {canAssign && (
            <Button className="mt-4" onClick={() => setAssignOpen(true)}>
              Назначить
            </Button>
          )}
        </Card>
      )}

      {assignments.length > 0 && (
        <ul className="space-y-3">
          {assignments.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <p className="font-medium text-slate-900">{item.student.full_name}</p>
                <p className="text-xs text-slate-500">
                  {item.student.username} · выдан {formatDateTime(item.created_at)}
                </p>
              </div>
              <Button variant="ghost" onClick={() => setPendingCancel(item)}>
                Отменить
              </Button>
            </li>
          ))}
        </ul>
      )}

      {assignOpen && (
        <AssignStudentDialog
          testId={test.id}
          assignedIds={assignedIds}
          onClose={() => setAssignOpen(false)}
          onAssigned={(count) => {
            setAssignOpen(false);
            setAssignedCount(count);
          }}
        />
      )}

      {pendingCancel && (
        <ConfirmDialog
          open
          title="Отмена назначения"
          description={
            <>
              Студент «{pendingCancel.student.full_name}» больше не увидит тест «{test.title}» в своих
              назначениях.
            </>
          }
          confirmLabel="Отменить назначение"
          pending={cancelMutation.isPending}
          onConfirm={() => cancelMutation.mutate(pendingCancel.id)}
          onCancel={() => setPendingCancel(null)}
        />
      )}
    </div>
  );
}
