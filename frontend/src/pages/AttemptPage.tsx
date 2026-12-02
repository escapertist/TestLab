import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";

import { getAttempt, saveAnswer, submitAttempt } from "../api/attempts";
import { describeError } from "../api/errorMessages";
import { ApiError } from "../api/http";
import type { AnswerSaveRequest, AttemptQuestionOut, ResultDetailOut } from "../api/types";
import { Alert, Button, Card, ConfirmDialog, Textarea } from "../components/ui";
import { ScoreLabel, type ScoreTone } from "../components/ScoreLabel";
import { useApiError } from "../hooks/useApiError";
import { formatScore } from "../utils/format";

interface AnswersState {
  selected: Record<string, string>;
  texts: Record<string, string>;
}

const EMPTY_ANSWERS: AnswersState = { selected: {}, texts: {} };

function maxScore(questions: AttemptQuestionOut[]): number {
  return questions.reduce((total, question) => total + question.points, 0);
}

function verdict(answerScore: number | null): string {
  return answerScore !== null && answerScore > 0 ? "верно" : "неверно";
}

function answerTone(answerScore: number | null): ScoreTone {
  return answerScore !== null && answerScore > 0 ? "emerald" : "red";
}

function seedAnswers(detail: ResultDetailOut): AnswersState {
  const selected: Record<string, string> = {};
  const texts: Record<string, string> = {};
  for (const answer of detail.answers) {
    if (answer.selected_option_id) {
      selected[answer.question_id] = answer.selected_option_id;
    }
    if (answer.answer_text) {
      texts[answer.question_id] = answer.answer_text;
    }
  }
  return { selected, texts };
}

function answeredCount(state: AnswersState): number {
  return new Set([...Object.keys(state.selected), ...Object.keys(state.texts)]).size;
}

function dirtyAnswers(
  drafts: AnswersState,
  saved: AnswersState,
  questions: AttemptQuestionOut[],
): { questionId: string; body: AnswerSaveRequest }[] {
  const changes: { questionId: string; body: AnswerSaveRequest }[] = [];
  for (const question of questions) {
    if (question.type === "closed") {
      const optionId = drafts.selected[question.id];
      if (optionId && optionId !== saved.selected[question.id]) {
        changes.push({ questionId: question.id, body: { selected_option_id: optionId } });
      }
      continue;
    }
    const text = drafts.texts[question.id]?.trim() ?? "";
    if (text && text !== saved.texts[question.id]) {
      changes.push({ questionId: question.id, body: { answer_text: text } });
    }
  }
  return changes;
}

export function AttemptPage() {
  const { resultId = "" } = useParams();
  const queryClient = useQueryClient();
  const attemptQuery = useQuery({
    queryKey: ["attempt", resultId],
    queryFn: () => getAttempt(resultId),
    enabled: Boolean(resultId),
    // Балл появляется после проверки преподавателем: не показываем кэш прошлого захода.
    staleTime: 0,
  });

  const detail = attemptQuery.data;
  const [drafts, setDrafts] = useState<AnswersState>(EMPTY_ANSWERS);
  const [saved, setSaved] = useState<AnswersState>(EMPTY_ANSWERS);
  const [saveError, setSaveError] = useState<{ questionId: string; message: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const seededId = useRef<string | null>(null);
  const draftsRef = useRef(drafts);
  const savedRef = useRef(saved);
  const pendingSaves = useRef<Promise<unknown>[]>([]);
  draftsRef.current = drafts;
  savedRef.current = saved;

  useEffect(() => {
    if (!detail || seededId.current === detail.id) {
      return;
    }
    const seeded = seedAnswers(detail);
    seededId.current = detail.id;
    setDrafts(seeded);
    setSaved(seeded);
  }, [detail]);

  const saveMutation = useMutation({
    mutationFn: ({ questionId, body }: { questionId: string; body: AnswerSaveRequest }) =>
      saveAnswer(resultId, questionId, body),
    onSuccess: (_answer, { questionId, body }) => {
      setSaveError(null);
      setSaved((previous) => ({
        selected: body.selected_option_id
          ? { ...previous.selected, [questionId]: body.selected_option_id }
          : previous.selected,
        texts: body.answer_text ? { ...previous.texts, [questionId]: body.answer_text } : previous.texts,
      }));
    },
    onError: (error, { questionId }) => {
      setSaveError({ questionId, message: describeError(error).message });
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["attempt", resultId] });
      }
    },
  });

  const save = (questionId: string, body: AnswerSaveRequest) => {
    const promise = saveMutation.mutateAsync({ questionId, body }).catch(() => undefined);
    pendingSaves.current = [...pendingSaves.current, promise];
    void promise.finally(() => {
      pendingSaves.current = pendingSaves.current.filter((item) => item !== promise);
    });
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const changes = dirtyAnswers(draftsRef.current, savedRef.current, detail?.questions ?? []);
      await Promise.all(pendingSaves.current);
      for (const change of changes) {
        await saveAnswer(resultId, change.questionId, change.body);
      }
      return submitAttempt(resultId);
    },
    onSuccess: () => {
      setConfirmOpen(false);
      setSaveError(null);
      void queryClient.invalidateQueries({ queryKey: ["attempt", resultId] });
      // Список назначений не смонтирован, поэтому одной инвалидации мало: снимаем кэш,
      // иначе при возврате в список ещё 30 секунд показывался бы статус «до сдачи».
      queryClient.removeQueries({ queryKey: ["assignments", "my"] });
    },
  });

  const queryError = useApiError(attemptQuery.error);
  const submitError = useApiError(submitMutation.error);

  if (attemptQuery.isPending) {
    return <p className="text-sm text-slate-500">Загрузка попытки…</p>;
  }

  if (attemptQuery.error instanceof ApiError && attemptQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Проходить тест может только студент.</p>
        <Link to="/assignments" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Тесты
        </Link>
      </Card>
    );
  }

  if (attemptQuery.error instanceof ApiError && attemptQuery.error.status === 404) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Попытка не найдена</h1>
        <p className="mt-2 text-sm text-slate-600">
          Попытку отменили или у вас нет к ней доступа.
        </p>
        <Link to="/assignments" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Тесты
        </Link>
      </Card>
    );
  }

  if (attemptQuery.isError || !detail) {
    return (
      <Alert
        title={queryError.title}
        action={
          queryError.canRetry ? (
            <Button variant="secondary" onClick={() => attemptQuery.refetch()}>
              Повторить
            </Button>
          ) : undefined
        }
      >
        {queryError.message}
      </Alert>
    );
  }

  const editable = detail.status === "in_progress";
  const graded = detail.status === "graded";
  const answered = answeredCount(saved);
  const answersByQuestion = new Map(detail.answers.map((answer) => [answer.question_id, answer]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/assignments" className="text-sm text-slate-500 hover:text-slate-900">
            ← Тесты
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{detail.test_title}</h1>
          <p className="text-sm text-slate-500">Отвечено {answered} из {detail.questions.length}</p>
        </div>
        {graded && (
          <ScoreLabel tone="blue">
            Итог: {formatScore(detail.final_score)} из {formatScore(maxScore(detail.questions))}
          </ScoreLabel>
        )}
      </div>

      <ol className="space-y-3">
        {detail.questions.map((question, index) => {
          const answerResult = answersByQuestion.get(question.id);
          return (
            <li key={question.id}>
              <Card>
                <p className="text-xs text-slate-500">
                  Вопрос {index + 1} · {question.type === "closed" ? "закрытый" : "открытый"}
                </p>
                <h2 className="mt-1 font-semibold text-slate-900">{question.text}</h2>

                {question.type === "closed" ? (
                  <fieldset className="mt-3 space-y-2">
                    <legend className="sr-only">{question.text}</legend>
                    {question.options.map((option) => (
                      <label key={option.id} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="radio"
                          name={`question-${question.id}`}
                          value={option.id}
                          checked={drafts.selected[question.id] === option.id}
                          disabled={!editable}
                          onChange={() => {
                            setDrafts((previous) => ({
                              ...previous,
                              selected: { ...previous.selected, [question.id]: option.id },
                            }));
                            save(question.id, { selected_option_id: option.id });
                          }}
                        />
                        {option.text}
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <Textarea
                    className="mt-3"
                    aria-label={`Ответ на вопрос ${index + 1}`}
                    value={drafts.texts[question.id] ?? ""}
                    disabled={!editable}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDrafts((previous) => ({
                        ...previous,
                        texts: { ...previous.texts, [question.id]: value },
                      }));
                    }}
                    onBlur={() => {
                      const text = draftsRef.current.texts[question.id]?.trim() ?? "";
                      if (editable && text && text !== savedRef.current.texts[question.id]) {
                        save(question.id, { answer_text: text });
                      }
                    }}
                  />
                )}

                {graded && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    {answerResult === undefined ? (
                      <p className="text-sm text-slate-500">нет ответа</p>
                    ) : (
                      <>
                        <ScoreLabel tone={answerTone(answerResult.score)}>
                          {formatScore(answerResult.score)} из {formatScore(question.points)}
                          {question.type === "closed" && ` · ${verdict(answerResult.score)}`}
                        </ScoreLabel>
                        {question.type === "open" && answerResult.teacher_comment && (
                          <p className="mt-1 text-sm text-slate-700">
                            Комментарий преподавателя: {answerResult.teacher_comment}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}

                {saveError?.questionId === question.id && (
                  <p role="alert" className="mt-2 text-xs text-red-600">
                    {saveError.message}
                  </p>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      {!editable && (
        <>
          <Alert variant="success" title="Тест завершён">
            {detail.status === "graded"
              ? "Проверка завершена. Баллы выставлены преподавателем."
              : "Ответы сохранены. Баллы будут выставлены после проверки преподавателем."}
          </Alert>
          <div>
            <Link
              to="/assignments"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Вернуться к списку тестов
            </Link>
          </div>
        </>
      )}

      {submitMutation.isError && (
        <Alert title={submitError.title}>{submitError.message}</Alert>
      )}

      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            После завершения изменить ответы и сдать повторно нельзя.
          </p>
          <Button onClick={() => setConfirmOpen(true)} disabled={submitMutation.isPending}>
            {submitMutation.isPending ? "Завершаем…" : "Завершить тест"}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Завершить тест?"
        description="После завершения изменить ответы и сдать повторно нельзя. Баллы выставит преподаватель после проверки."
        confirmLabel="Завершить"
        pendingLabel="Завершаем…"
        variant="primary"
        pending={submitMutation.isPending}
        onConfirm={() => submitMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
