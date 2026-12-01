import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/http";
import { deleteQuestion, MAX_QUESTIONS } from "../api/questions";
import { archiveTest, deleteTest, getTest, publishTest, renameTest, restoreTest } from "../api/tests";
import type { QuestionOut, TestOut } from "../api/types";
import { QuestionDialog } from "../components/QuestionDialog";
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
  const [editor, setEditor] = useState<{ question: QuestionOut | null } | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<QuestionOut | null>(null);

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

  const applyQuestion = (saved: QuestionOut) => {
    queryClient.setQueryData<TestOut>(["test", testId], (current) => {
      if (!current) {
        return current;
      }
      const known = current.questions.some((question) => question.id === saved.id);
      const questions = known
        ? current.questions.map((question) => (question.id === saved.id ? saved : question))
        : [...current.questions, saved];
      return { ...current, questions };
    });
    setEditor(null);
  };

  const deleteQuestionMutation = useMutation({
    mutationFn: ({ questionId, cascade }: { questionId: string; cascade: boolean }) =>
      deleteQuestion(questionId, cascade),
    onSuccess: (result, variables) => {
      setQuestionToDelete(null);
      if (result.test_deleted) {
        queryClient.invalidateQueries({ queryKey: ["tests"] });
        queryClient.invalidateQueries({ queryKey: ["material", materialId] });
        queryClient.removeQueries({ queryKey: ["test", testId] });
        navigate(`/materials/${materialId}`, { replace: true });
        return;
      }
      queryClient.setQueryData<TestOut>(["test", testId], (current) =>
        current
          ? { ...current, questions: current.questions.filter((question) => question.id !== variables.questionId) }
          : current,
      );
    },
    onError: () => {
      setQuestionToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["test", testId] });
    },
  });

  const statusError = useApiError(statusMutation.error);
  const renameError = useApiError(renameMutation.error);
  const deleteError = useApiError(deleteMutation.error);
  const deleteQuestionError = useApiError(deleteQuestionMutation.error);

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
  const limitReached = test.questions.length >= MAX_QUESTIONS;
  const isLastQuestion = test.questions.length === 1;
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
          <p className="text-sm text-slate-500">
            Тест по материалу «{test.material_title}» · создан {formatDateTime(test.created_at)}
          </p>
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
          <Link
            to={`/tests/${test.id}/assignments`}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Назначения
          </Link>
          <Link
            to={`/grading?test_id=${test.id}`}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Проверить работы
          </Link>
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

      <TestCard
        test={test}
        caption={`создан ${formatDateTime(test.created_at)}`}
        onEditQuestion={isDraft ? (question) => setEditor({ question }) : undefined}
        onDeleteQuestion={isDraft ? setQuestionToDelete : undefined}
      />

      {deleteQuestionMutation.isError && (
        <Alert title={deleteQuestionError.title}>{deleteQuestionError.message}</Alert>
      )}

      {isDraft && (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={limitReached} onClick={() => setEditor({ question: null })}>
            <span aria-hidden="true">+</span>
            Добавить вопрос
          </Button>
          {limitReached && (
            <p className="text-xs text-slate-500">
              В тесте уже {MAX_QUESTIONS} вопросов — больше добавить нельзя.
            </p>
          )}
        </div>
      )}

      {editor && (
        <QuestionDialog
          testId={testId}
          question={editor.question}
          onSaved={applyQuestion}
          onClose={() => setEditor(null)}
        />
      )}

      {questionToDelete && (
        <ConfirmDialog
          open
          title="Удаление вопроса"
          description={
            isLastQuestion ? (
              <>
                Вопрос «{questionToDelete.text}» последний: тест будет удалён вместе с ним, материал останется.
              </>
            ) : (
              <>Вопрос «{questionToDelete.text}» будет удалён без возможности восстановления.</>
            )
          }
          confirmLabel={isLastQuestion ? "Удалить тест" : "Удалить"}
          pending={deleteQuestionMutation.isPending}
          onConfirm={() =>
            deleteQuestionMutation.mutate({ questionId: questionToDelete.id, cascade: isLastQuestion })
          }
          onCancel={() => setQuestionToDelete(null)}
        />
      )}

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
