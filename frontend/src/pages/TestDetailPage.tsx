import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/http";
import { archiveTest, deleteTest, getTest, publishTest, renameTest, restoreTest } from "../api/tests";
import type { TestOut } from "../api/types";
import { TestCard } from "../components/TestCard";
import { Alert, Button, Card, ConfirmDialog, Field, Input } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

type StatusAction = "publish" | "archive" | "restore";

const ACTION_LABELS: Record<StatusAction, string> = {
  publish: "Опубликовать",
  archive: "В архив",
  restore: "Восстановить",
};

const ACTION_PENDING_LABELS: Record<StatusAction, string> = {
  publish: "Публикуем…",
  archive: "Архивируем…",
  restore: "Восстанавливаем…",
};

export function TestDetailPage() {
  const { testId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [draftTitle, setDraftTitle] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const testQuery = useQuery({
    queryKey: ["test", testId],
    queryFn: () => getTest(testId),
    enabled: Boolean(testId),
  });

  const test = testQuery.data;
  const materialId = test?.material_id ?? "";
  const error = useApiError(testQuery.error);

  const applyTest = (updated: TestOut) => {
    queryClient.setQueryData(["test", testId], updated);
    queryClient.invalidateQueries({ queryKey: ["tests"] });
    queryClient.invalidateQueries({ queryKey: ["material", updated.material_id] });
  };

  const statusMutation = useMutation({
    mutationFn: (action: StatusAction) => {
      if (action === "publish") {
        return publishTest(testId);
      }
      if (action === "archive") {
        return archiveTest(testId);
      }
      return restoreTest(testId);
    },
    onSuccess: applyTest,
    onError: (mutationError) => {
      if (mutationError instanceof ApiError && mutationError.status === 409) {
        queryClient.invalidateQueries({ queryKey: ["test", testId] });
      }
    },
  });

  const renameMutation = useMutation({
    mutationFn: (nextTitle: string) => renameTest(testId, nextTitle),
    onSuccess: (updated) => {
      applyTest(updated);
      setDraftTitle(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteTest(testId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      queryClient.invalidateQueries({ queryKey: ["material", materialId] });
      queryClient.removeQueries({ queryKey: ["test", testId] });
      navigate(`/materials/${materialId}`, { replace: true });
    },
  });

  const statusError = useApiError(statusMutation.error);
  const renameError = useApiError(renameMutation.error);
  const deleteError = useApiError(deleteMutation.error);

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
        <p className="mt-2 text-sm text-slate-600">Управление тестами доступно только преподавателю.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  if (testQuery.isError) {
    return (
      <Alert
        title={error.title}
        action={
          error.canRetry ? (
            <Button variant="secondary" onClick={() => testQuery.refetch()}>
              Повторить
            </Button>
          ) : undefined
        }
      >
        {error.message}
      </Alert>
    );
  }

  if (testQuery.isPending || !test) {
    return <p className="text-sm text-slate-500">Загрузка теста…</p>;
  }

  const isDraft = test.status === "draft";
  const editingTitle = draftTitle ?? test.title;

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const nextTitle = editingTitle.trim();
    if (nextTitle) {
      renameMutation.mutate(nextTitle);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={`/materials/${test.material_id}`}
            className="text-sm text-slate-500 hover:text-slate-900"
          >
            ← К материалу
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{test.title}</h1>
          <p className="text-sm text-slate-500">создан {formatDateTime(test.created_at)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && (
            <Button variant="secondary" onClick={() => setDraftTitle(test.title)}>
              Переименовать
            </Button>
          )}
          {isDraft && (
            <Button onClick={() => statusMutation.mutate("publish")} disabled={statusMutation.isPending}>
              {statusMutation.isPending && statusMutation.variables === "publish"
                ? ACTION_PENDING_LABELS.publish
                : ACTION_LABELS.publish}
            </Button>
          )}
          {test.status === "published" && (
            <Button onClick={() => statusMutation.mutate("archive")} disabled={statusMutation.isPending}>
              {statusMutation.isPending && statusMutation.variables === "archive"
                ? ACTION_PENDING_LABELS.archive
                : ACTION_LABELS.archive}
            </Button>
          )}
          {test.status === "archived" && (
            <Button onClick={() => statusMutation.mutate("restore")} disabled={statusMutation.isPending}>
              {statusMutation.isPending && statusMutation.variables === "restore"
                ? ACTION_PENDING_LABELS.restore
                : ACTION_LABELS.restore}
            </Button>
          )}
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Удалить
          </Button>
        </div>
      </div>

      {statusMutation.isError && <Alert title={statusError.title}>{statusError.message}</Alert>}
      {deleteMutation.isError && <Alert title={deleteError.title}>{deleteError.message}</Alert>}

      {draftTitle !== null && isDraft && (
        <Card>
          <form className="space-y-3" onSubmit={handleRename}>
            <Field label="Название теста" htmlFor="rename-title" error={renameError.fields.title}>
              <Input
                id="rename-title"
                value={editingTitle}
                maxLength={255}
                autoFocus
                onChange={(event) => setDraftTitle(event.target.value)}
              />
            </Field>
            {renameMutation.isError && <Alert title={renameError.title}>{renameError.message}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDraftTitle(null)}>
                Отмена
              </Button>
              <Button type="submit" disabled={renameMutation.isPending || !editingTitle.trim()}>
                {renameMutation.isPending ? "Сохраняем…" : "Сохранить"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <TestCard test={test} caption={`создан ${formatDateTime(test.created_at)}`} />

      <ConfirmDialog
        open={deleteOpen}
        title="Удаление теста"
        description={<>Тест «{test.title}» и все его вопросы будут удалены без возможности восстановления.</>}
        confirmLabel="Удалить"
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
