import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { checkAnswers } from "../api/answers";
import type { CheckItemRequest } from "../api/types";
import { Alert, Button, Card, Field, Input, Textarea } from "../components/ui";
import { useApiError } from "../hooks/useApiError";

const MAX_ROWS = 20;

interface Row {
  key: string;
  question: string;
  correctAnswer: string;
  userAnswer: string;
}

function createRow(): Row {
  return { key: crypto.randomUUID(), question: "", correctAnswer: "", userAnswer: "" };
}

export function AnswersCheckPage() {
  const [rows, setRows] = useState<Row[]>(() => [createRow()]);
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (items: CheckItemRequest[]) => checkAnswers(items),
  });
  const error = useApiError(mutation.error);
  const results = mutation.data?.answers ?? null;

  const updateRow = (key: string, patch: Partial<Row>) => {
    mutation.reset();
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    if (rows.length < MAX_ROWS) {
      mutation.reset();
      setRows((current) => [...current, createRow()]);
    }
  };

  const removeRow = (key: string) => {
    mutation.reset();
    setRows((current) => (current.length > 1 ? current.filter((row) => row.key !== key) : current));
  };

  const handleSubmit = () => {
    const incomplete = rows.some((row) => !row.question.trim() || !row.correctAnswer.trim());
    if (incomplete) {
      setLocalError("Заполните вопрос и эталонный ответ во всех строках");
      return;
    }
    setLocalError(null);
    mutation.mutate(
      rows.map((row) => ({
        question_id: row.key,
        question: row.question.trim(),
        correct_answer: row.correctAnswer.trim(),
        user_answer: row.userAnswer,
      })),
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Проверка ответов</h1>
        <p className="text-sm text-slate-500">
          До 20 ответов: на каждый уходит отдельный запрос к GigaChat, результат не сохраняется.
        </p>
      </div>

      <Card className="space-y-4">
        {rows.map((row, index) => (
          <fieldset key={row.key} className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/60 p-4">
            <div className="flex items-center justify-between">
              <legend className="text-sm font-medium text-slate-700">Строка {index + 1}</legend>
              <Button variant="ghost" onClick={() => removeRow(row.key)} disabled={rows.length === 1}>
                Удалить строку
              </Button>
            </div>
            <Field label="Вопрос" htmlFor={`question-${row.key}`}>
              <Input
                id={`question-${row.key}`}
                value={row.question}
                onChange={(event) => updateRow(row.key, { question: event.target.value })}
              />
            </Field>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Эталонный ответ" htmlFor={`correct-${row.key}`}>
                <Input
                  id={`correct-${row.key}`}
                  value={row.correctAnswer}
                  onChange={(event) => updateRow(row.key, { correctAnswer: event.target.value })}
                />
              </Field>
              <Field label="Ответ студента" htmlFor={`user-${row.key}`} hint="Может быть пустым">
                <Textarea
                  id={`user-${row.key}`}
                  rows={1}
                  value={row.userAnswer}
                  onChange={(event) => updateRow(row.key, { userAnswer: event.target.value })}
                />
              </Field>
            </div>
          </fieldset>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" onClick={addRow} disabled={rows.length >= MAX_ROWS}>
            Добавить строку
          </Button>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              {rows.length} из {MAX_ROWS}
            </span>
            <Button onClick={handleSubmit} disabled={mutation.isPending}>
              {mutation.isPending ? "Проверяем…" : "Проверить ответы"}
            </Button>
          </div>
        </div>
      </Card>

      {localError && <Alert variant="warning" title="Заполните строки">{localError}</Alert>}
      {mutation.isError && <Alert title={error.title}>{error.message}</Alert>}

      {results && (
        <Card>
          <h2 className="text-lg font-semibold">Результаты</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Вопрос</th>
                  <th className="py-2 pr-4 font-medium">Эталон</th>
                  <th className="py-2 pr-4 font-medium">Ответ</th>
                  <th className="py-2 font-medium">Вывод</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((result, index) => (
                  <tr key={result.question_id ?? String(index)}>
                    <td className="py-2 pr-4">{result.question}</td>
                    <td className="py-2 pr-4 text-slate-600">{result.correct_answer}</td>
                    <td className="py-2 pr-4 text-slate-600">{result.user_answer || "—"}</td>
                    <td className={`py-2 font-medium ${result.is_correct ? "text-emerald-700" : "text-red-600"}`}>
                      {result.is_correct ? "верно" : "неверно"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
