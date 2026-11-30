import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { addQuestion, updateQuestion } from "../api/questions";
import type {
  QuestionCreateRequest,
  QuestionOptionInput,
  QuestionOut,
  QuestionType,
  QuestionUpdateRequest,
} from "../api/types";
import { useApiError } from "../hooks/useApiError";
import { Alert, Button, Field, Input, Modal, Select, Textarea } from "./ui";

interface OptionRow {
  text: string;
  is_correct: boolean;
}

const EMPTY_OPTIONS: OptionRow[] = [
  { text: "", is_correct: true },
  { text: "", is_correct: false },
];

function initialOptions(question: QuestionOut | null): OptionRow[] {
  if (!question || question.type !== "closed") {
    return EMPTY_OPTIONS.map((option) => ({ ...option }));
  }
  const rows = [...question.options]
    .sort((left, right) => left.order_index - right.order_index)
    .map((option) => ({ text: option.text, is_correct: option.is_correct }));
  while (rows.length < EMPTY_OPTIONS.length) {
    rows.push({ text: "", is_correct: false });
  }
  return rows;
}

// Пустые строки не отправляются: бэкенд требует минимум два непустых варианта.
function usableOptions(rows: OptionRow[]): QuestionOptionInput[] {
  return rows
    .map((row) => ({ text: row.text.trim(), is_correct: row.is_correct }))
    .filter((row) => row.text.length > 0);
}

function sameOptions(options: QuestionOptionInput[], question: QuestionOut): boolean {
  const current = [...question.options]
    .sort((left, right) => left.order_index - right.order_index)
    .map((option) => ({ text: option.text, is_correct: option.is_correct }));
  return (
    options.length === current.length &&
    options.every((option, index) => option.text === current[index].text && option.is_correct === current[index].is_correct)
  );
}

export function QuestionDialog({
  testId,
  question,
  onSaved,
  onClose,
}: {
  testId: string;
  question: QuestionOut | null;
  onSaved: (saved: QuestionOut) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<QuestionType>(question?.type ?? "closed");
  const [text, setText] = useState(question?.text ?? "");
  const [options, setOptions] = useState<OptionRow[]>(() => initialOptions(question));
  const [reference, setReference] = useState(question?.reference_answer ?? "");

  const mutation = useMutation({
    mutationFn: (body: QuestionCreateRequest | QuestionUpdateRequest) =>
      question
        ? updateQuestion(question.id, body as QuestionUpdateRequest)
        : addQuestion(testId, body as QuestionCreateRequest),
    onSuccess: (saved) => onSaved(saved),
  });
  const error = useApiError(mutation.error);

  const normalizedText = text.trim();
  const filledOptions = usableOptions(options);

  const problem = (() => {
    if (!normalizedText) {
      return "Формулировка не должна быть пустой";
    }
    if (type === "closed") {
      if (filledOptions.length < 2) {
        return "У закрытого вопроса должно быть минимум два варианта";
      }
      if (filledOptions.filter((option) => option.is_correct).length !== 1) {
        return "Отметьте ровно один верный вариант";
      }
      return null;
    }
    return reference.trim() ? null : "Заполните эталонный ответ";
  })();

  // Поля чужого типа не отправляются никогда, поэтому 400 «поле не того типа» недостижим из формы.
  const body = (() => {
    if (problem) {
      return null;
    }
    if (question === null) {
      return type === "closed"
        ? { type, text: normalizedText, options: filledOptions }
        : { type, text: normalizedText, reference_answer: reference.trim() };
    }
    const patch: QuestionUpdateRequest = {};
    if (normalizedText !== question.text) {
      patch.text = normalizedText;
    }
    if (type === "closed" && !sameOptions(filledOptions, question)) {
      patch.options = filledOptions;
    }
    if (type === "open" && reference.trim() !== (question.reference_answer ?? "")) {
      patch.reference_answer = reference.trim();
    }
    return Object.keys(patch).length > 0 ? patch : null;
  })();

  const hint = problem ?? (body === null ? "Изменений нет" : null);
  const canSave = body !== null && !mutation.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (body) {
      mutation.mutate(body);
    }
  };

  const markCorrect = (correctIndex: number) => {
    setOptions(options.map((option, index) => ({ ...option, is_correct: index === correctIndex })));
  };

  return (
    <Modal title={question ? "Правка вопроса" : "Новый вопрос"} onClose={onClose}>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field label="Тип вопроса" htmlFor="question-type" hint="Тип нельзя изменить после создания">
          <Select
            id="question-type"
            value={type}
            disabled={question !== null}
            onChange={(event) => setType(event.target.value as QuestionType)}
          >
            <option value="closed">закрытый</option>
            <option value="open">открытый</option>
          </Select>
        </Field>

        <Field label="Формулировка" htmlFor="question-text" error={error.fields.text}>
          <Textarea
            id="question-text"
            rows={3}
            value={text}
            autoFocus
            onChange={(event) => setText(event.target.value)}
          />
        </Field>

        {type === "closed" ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Варианты ответа</p>
            <p className="text-xs text-slate-500">Не меньше двух, верный — ровно один.</p>
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="question-correct-option"
                  aria-label={`Верный вариант ${index + 1}`}
                  checked={option.is_correct}
                  onChange={() => markCorrect(index)}
                />
                <Input
                  aria-label={`Текст варианта ${index + 1}`}
                  value={option.text}
                  onChange={(event) =>
                    setOptions(
                      options.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, text: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  aria-label={`Удалить вариант ${index + 1}`}
                  disabled={options.length <= EMPTY_OPTIONS.length}
                  onClick={() => setOptions(options.filter((_, itemIndex) => itemIndex !== index))}
                >
                  ×
                </Button>
              </div>
            ))}
            {error.fields.options && (
              <p role="alert" className="text-xs text-red-600">
                {error.fields.options}
              </p>
            )}
            <Button variant="secondary" onClick={() => setOptions([...options, { text: "", is_correct: false }])}>
              Добавить вариант
            </Button>
          </div>
        ) : (
          <Field label="Эталонный ответ" htmlFor="question-reference" error={error.fields.reference_answer}>
            <Textarea
              id="question-reference"
              rows={3}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </Field>
        )}

        {hint && (
          <p role="status" className="text-xs text-slate-500">
            {hint}
          </p>
        )}
        {mutation.isError && <Alert title={error.title}>{error.message}</Alert>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={!canSave}>
            {mutation.isPending ? "Сохраняем…" : question ? "Сохранить" : "Добавить"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
