import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { generateTest } from "../api/tests";
import { ApiError } from "../api/http";
import { useApiError } from "../hooks/useApiError";
import { Alert, Button, Field, Input, Modal } from "./ui";

export function GenerateTestDialog({
  open,
  materialId,
  onClose,
  onConflict,
}: {
  open: boolean;
  materialId: string;
  onClose: () => void;
  onConflict?: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [closedCount, setClosedCount] = useState(5);
  const [openCount, setOpenCount] = useState(2);
  const [optionsCount, setOptionsCount] = useState(4);

  const total = closedCount + openCount;
  const invalidComposition = total < 1 || total > 20;

  const mutation = useMutation({
    mutationFn: () =>
      generateTest(materialId, {
        title: title.trim() ? title.trim() : null,
        closed_count: closedCount,
        open_count: openCount,
        options_count: optionsCount,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["material", materialId] });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        queryClient.invalidateQueries({ queryKey: ["material", materialId] });
        onConflict?.();
        onClose();
      }
    },
  });
  const error = useApiError(mutation.error);

  if (!open) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!invalidComposition) {
      mutation.mutate();
    }
  };

  return (
    <Modal title="Генерация теста" onClose={onClose}>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <p className="text-sm text-slate-500">
          GigaChat прочитает PDF и составит вопросы. Это может занять до минуты.
        </p>
        <Field label="Название теста" htmlFor="test-title" hint="Необязательно: без названия его придумает модель">
          <Input
            id="test-title"
            value={title}
            maxLength={255}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Закрытых" htmlFor="closed-count" error={error.fields.closed_count}>
            <Input
              id="closed-count"
              type="number"
              min={0}
              max={20}
              value={closedCount}
              onChange={(event) => setClosedCount(Number(event.target.value))}
            />
          </Field>
          <Field label="Открытых" htmlFor="open-count" error={error.fields.open_count}>
            <Input
              id="open-count"
              type="number"
              min={0}
              max={20}
              value={openCount}
              onChange={(event) => setOpenCount(Number(event.target.value))}
            />
          </Field>
          <Field label="Вариантов" htmlFor="options-count" error={error.fields.options_count}>
            <Input
              id="options-count"
              type="number"
              min={2}
              max={10}
              value={optionsCount}
              onChange={(event) => setOptionsCount(Number(event.target.value))}
            />
          </Field>
        </div>
        {invalidComposition && (
          <Alert variant="warning" title="Недопустимый состав">
            Всего вопросов должно быть от 1 до 20: сейчас {total}.
          </Alert>
        )}
        {mutation.isError && (
          <Alert title={error.title}>
            {error.message}
            {error.canRetry && <span className="block text-xs">Повторите попытку: вопросы не будут созданы повторно.</span>}
          </Alert>
        )}
        {mutation.isPending && (
          <div role="status" className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
            Модель составляет вопросы…
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={mutation.isPending || invalidComposition}>
            {mutation.isPending ? "Генерируем…" : "Сгенерировать"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
