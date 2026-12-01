import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { getReview, gradeAnswer, gradeAttempt, recheckAnswer } from "../api/grading";
import { ApiError } from "../api/http";
import type { AnswerGradeRequest, TeacherAnswerOut } from "../api/types";
import { ResultStatusBadge } from "../components/ResultStatusBadge";
import { Alert, Button, Card, Field, Input, Textarea } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

interface AnswerDraft {
  score: string;
  comment: string;
}

const EMPTY_DRAFT: AnswerDraft = { score: "", comment: "" };

function parseScore(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) {
    return null;
  }
  const score = Number(normalized);
  return Number.isFinite(score) ? score : null;
}

function scoreText(value: number | null): string {
  return value === null ? "—" : String(value);
}

function hasVerdict(answer: TeacherAnswerOut): boolean {
  return answer.llm_score !== null || Boolean(answer.llm_feedback);
}

function draftFor(answer: TeacherAnswerOut, drafts: Record<string, AnswerDraft>): AnswerDraft {
  return (
    drafts[answer.id] ?? {
      score: answer.teacher_score === null ? "" : String(answer.teacher_score),
      comment: answer.teacher_comment ?? "",
    }
  );
}

function gradeBody(draft: AnswerDraft, points: number): AnswerGradeRequest | null {
  const score = parseScore(draft.score);
  if (score === null || score < 0 || score > points) {
    return null;
  }
  const comment = draft.comment.trim();
  return { teacher_score: score, teacher_comment: comment ? comment : null };
}

export function ReviewPage() {
  const { resultId = "" } = useParams();
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({});

  const reviewQuery = useQuery({
    queryKey: ["review", resultId],
    queryFn: () => getReview(resultId),
    enabled: Boolean(resultId),
  });

  const gradeAnswerMutation = useMutation({
    mutationFn: ({ answerId, body }: { answerId: string; body: AnswerGradeRequest }) =>
      gradeAnswer(answerId, body),
    onSuccess: (_saved, { answerId }) => {
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[answerId];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["review", resultId] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["review", resultId] });
      }
    },
  });

  const gradeMutation = useMutation({
    mutationFn: () => gradeAttempt(resultId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["review", resultId] });
      void queryClient.invalidateQueries({ queryKey: ["results"] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["review", resultId] });
      }
    },
  });

  const recheckMutation = useMutation({
    mutationFn: (answerId: string) => recheckAnswer(answerId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["review", resultId] });
    },
  });

  const queryError = useApiError(reviewQuery.error);
  const answerError = useApiError(gradeAnswerMutation.error);
  const gradeError = useApiError(gradeMutation.error);
  const recheckError = useApiError(recheckMutation.error);

  if (reviewQuery.isPending) {
    return <p className="text-sm text-slate-500">Загрузка работы…</p>;
  }

  if (reviewQuery.error instanceof ApiError && reviewQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Проверять работы может только преподаватель.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  if (reviewQuery.error instanceof ApiError && reviewQuery.error.status === 404) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Работа не найдена</h1>
        <p className="mt-2 text-sm text-slate-600">
          Попытку удалили вместе с тестом или у вас нет к ней доступа.
        </p>
        <Link to="/grading" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← К проверке работ
        </Link>
      </Card>
    );
  }

  const review = reviewQuery.data;
  if (reviewQuery.isError || !review) {
    return (
      <Alert
        title={queryError.title}
        action={
          queryError.canRetry ? (
            <Button variant="secondary" onClick={() => reviewQuery.refetch()}>
              Повторить
            </Button>
          ) : undefined
        }
      >
        {queryError.message}
      </Alert>
    );
  }

  const editable = review.status === "auto_checked";
  const unscoredCount = review.items.filter(
    (item) => item.question.type === "open" && item.answer !== null && item.answer.teacher_score === null,
  ).length;
  const finalScore = review.final_score ?? gradeMutation.data?.final_score ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/grading" className="text-sm text-slate-500 hover:text-slate-900">
            ← К проверке работ
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{review.test_title}</h1>
          <p className="text-sm text-slate-500">
            {review.student.full_name} · {review.student.username} · сдана{" "}
            {formatDateTime(review.created_at)}
          </p>
          <p className="text-sm text-slate-500">
            автооценка закрытых: {scoreText(review.auto_score)} · итог: {scoreText(finalScore)}
          </p>
        </div>
        <ResultStatusBadge status={review.status} />
      </div>

      {review.status === "in_progress" && (
        <Alert variant="info" title="Работа ещё не сдана">
          Студент не завершил тест, поэтому оценивать ответы нельзя. Автооценка закрытых вопросов
          появится после сдачи.
        </Alert>
      )}

      {review.status === "graded" && (
        <Alert variant="success" title="Работа проверена">
          Итоговый балл: {scoreText(finalScore)}
          {review.graded_at && ` · проверено ${formatDateTime(review.graded_at)}`}
        </Alert>
      )}

      <ol aria-label="Вопросы работы" className="space-y-3">
        {review.items.map((item, index) => {
          const question = item.question;
          const answer = item.answer;
          const points = question.points;
          const draft = answer ? draftFor(answer, drafts) : EMPTY_DRAFT;
          const parsedScore = parseScore(draft.score);
          const scoreInvalid =
            draft.score.trim() !== "" &&
            (parsedScore === null || parsedScore < 0 || parsedScore > points);
          const canSave = answer !== null && gradeBody(draft, points) !== null;
          const pending =
            gradeAnswerMutation.isPending && gradeAnswerMutation.variables?.answerId === answer?.id;
          const failed = gradeAnswerMutation.isError && gradeAnswerMutation.variables?.answerId === answer?.id;
          const recheckPending = recheckMutation.isPending && recheckMutation.variables === answer?.id;
          const recheckFailed = recheckMutation.isError && recheckMutation.variables === answer?.id;

          return (
            <li key={question.id}>
              <Card>
                <p className="text-xs text-slate-500">
                  Вопрос {index + 1} · {question.type === "closed" ? "закрытый" : "открытый"} · баллов:{" "}
                  {points}
                </p>
                <h2 className="mt-1 font-semibold text-slate-900">{question.text}</h2>

                {question.type === "closed" ? (
                  <div className="mt-3 space-y-2 text-sm">
                    <ul className="space-y-1">
                      {question.options.map((option) => {
                        const chosen = answer?.selected_option_id === option.id;
                        return (
                          <li key={option.id} className="text-slate-700">
                            <span aria-hidden="true">{chosen ? "●" : "○"}</span> {option.text}
                            {option.is_correct && <span className="ml-2 text-emerald-700">верный</span>}
                            {chosen && <span className="ml-2 text-slate-500">— выбрал студент</span>}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-slate-600">
                      Автооценка:{" "}
                      {answer === null
                        ? "студент не отвечал"
                        : answer.is_correct_auto === null
                          ? "—"
                          : answer.is_correct_auto
                            ? "верно"
                            : "неверно"}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 text-sm">
                    <div>
                      <p className="font-medium text-slate-700">Ответ студента</p>
                      <p className="text-slate-900">
                        {answer?.answer_text ?? "Студент не отвечал"}
                      </p>
                    </div>

                    {question.reference_answer && (
                      <div>
                        <p className="font-medium text-slate-700">Эталон</p>
                        <p className="text-slate-600">{question.reference_answer}</p>
                      </div>
                    )}

                    {answer !== null && (
                      <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-900">
                        <p className="font-medium">Модель</p>
                        {hasVerdict(answer) ? (
                          <>
                            <p>Оценка: {scoreText(answer.llm_score)}</p>
                            {answer.llm_feedback && <p>{answer.llm_feedback}</p>}
                          </>
                        ) : (
                          <p>Модель пока не проверяла этот ответ.</p>
                        )}
                        {editable && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {!hasVerdict(answer) && (
                              <Button
                                variant="secondary"
                                onClick={() => recheckMutation.mutate(answer.id)}
                                disabled={recheckPending}
                              >
                                {recheckPending ? "Проверяем…" : "Проверить моделью"}
                              </Button>
                            )}
                            {answer.llm_score !== null && (
                              <Button
                                variant="secondary"
                                onClick={() =>
                                  setDrafts((previous) => ({
                                    ...previous,
                                    [answer.id]: {
                                      ...draft,
                                      score: String(Math.min(answer.llm_score ?? 0, points)),
                                    },
                                  }))
                                }
                              >
                                Принять оценку модели
                              </Button>
                            )}
                          </div>
                        )}
                        {recheckFailed && (
                          <p role="alert" className="mt-2 text-xs text-red-600">
                            {recheckError.message}
                          </p>
                        )}
                      </div>
                    )}

                    {editable && answer !== null ? (
                      <div className="space-y-2">
                        <Field
                          label="Балл"
                          htmlFor={`score-${answer.id}`}
                          error={scoreInvalid ? `Балл от 0 до ${points}` : undefined}
                        >
                          <Input
                            id={`score-${answer.id}`}
                            type="number"
                            min={0}
                            max={points}
                            step="0.5"
                            value={draft.score}
                            onChange={(event) =>
                              setDrafts((previous) => ({
                                ...previous,
                                [answer.id]: { ...draft, score: event.target.value },
                              }))
                            }
                          />
                        </Field>
                        <Field label="Комментарий" htmlFor={`comment-${answer.id}`}>
                          <Textarea
                            id={`comment-${answer.id}`}
                            rows={2}
                            value={draft.comment}
                            onChange={(event) =>
                              setDrafts((previous) => ({
                                ...previous,
                                [answer.id]: { ...draft, comment: event.target.value },
                              }))
                            }
                          />
                        </Field>
                        {failed && (
                          <p role="alert" className="text-xs text-red-600">
                            {answerError.message}
                          </p>
                        )}
                        <Button
                          onClick={() => {
                            const body = gradeBody(draft, points);
                            if (body) {
                              gradeAnswerMutation.mutate({ answerId: answer.id, body });
                            }
                          }}
                          disabled={pending || !canSave}
                        >
                          {pending ? "Сохраняем…" : "Сохранить оценку"}
                        </Button>
                        {answer.teacher_score !== null && !drafts[answer.id] && (
                          <p className="text-xs text-emerald-700">
                            Сохранено: {answer.teacher_score}
                            {answer.teacher_comment && ` · комментарий: ${answer.teacher_comment}`}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-slate-700">
                        Оценка преподавателя:{" "}
                        {answer === null
                          ? "вопрос без ответа, балл не ставится"
                          : answer.teacher_score === null
                            ? "не выставлена"
                            : answer.teacher_score}
                        {answer?.teacher_comment && ` · комментарий: ${answer.teacher_comment}`}
                      </p>
                    )}
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      {editable && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Итог работы</h2>
              <p className="text-sm text-slate-500">
                {unscoredCount > 0
                  ? `Осталось оценить открытых ответов: ${unscoredCount}`
                  : `Итог сложится из автооценки ${scoreText(review.auto_score)} и оценок открытых ответов`}
              </p>
            </div>
            <Button
              onClick={() => gradeMutation.mutate()}
              disabled={unscoredCount > 0 || gradeMutation.isPending}
            >
              {gradeMutation.isPending ? "Выставляем…" : "Выставить итог"}
            </Button>
          </div>
        </Card>
      )}

      {gradeMutation.isError && <Alert title={gradeError.title}>{gradeError.message}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-500">
          Следующая работа открывается из списка — оценки сохраняются сразу.
        </p>
        <Link
          to="/grading"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          К другим работам
        </Link>
      </div>
    </div>
  );
}
