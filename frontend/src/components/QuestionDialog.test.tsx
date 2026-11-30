import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { QuestionOut } from "../api/types";
import { addedQuestion, closedQuestion, openQuestion, testExample } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { QuestionDialog } from "./QuestionDialog";

const createPath = `/api/tests/${testExample.id}/questions`;
const updatePath = `/api/questions/${closedQuestion.id}`;

function renderDialog(question: QuestionOut | null) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const onSaved = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <QuestionDialog testId={testExample.id} question={question} onSaved={onSaved} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { onSaved, onClose };
}

async function fillClosedQuestion(text: string, options: [string, string]) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Формулировка"), text);
  await user.type(screen.getByLabelText("Текст варианта 1"), options[0]);
  await user.type(screen.getByLabelText("Текст варианта 2"), options[1]);
  return user;
}

describe("QuestionDialog", () => {
  it("добавляет закрытый вопрос", async () => {
    const calls = mockApi({ routes: { [`POST ${createPath}`]: { status: 201, body: addedQuestion } } });
    const { onSaved } = renderDialog(null);

    const user = await fillClosedQuestion("Что такое транзакция?", ["Набор операций целиком", "Одна строка таблицы"]);
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(jsonBody(calls[0])).toEqual({
      type: "closed",
      text: "Что такое транзакция?",
      options: [
        { text: "Набор операций целиком", is_correct: true },
        { text: "Одна строка таблицы", is_correct: false },
      ],
    });
    expect(onSaved).toHaveBeenCalledWith(addedQuestion);
  });

  it("добавляет открытый вопрос с эталоном", async () => {
    const calls = mockApi({
      routes: { [`POST ${createPath}`]: { status: 201, body: openQuestion } },
    });
    renderDialog(null);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText("Тип вопроса"), "open");
    expect(screen.queryByLabelText("Текст варианта 1")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Формулировка"), "Что такое JOIN?");
    await user.type(screen.getByLabelText("Эталонный ответ"), "Соединение таблиц");
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(jsonBody(calls[0])).toEqual({
      type: "open",
      text: "Что такое JOIN?",
      reference_answer: "Соединение таблиц",
    });
  });

  it("не даёт сохранить открытый вопрос без эталона", async () => {
    mockApi({ routes: {} });
    renderDialog(null);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText("Тип вопроса"), "open");
    await user.type(screen.getByLabelText("Формулировка"), "Что такое JOIN?");

    expect(screen.getByRole("button", { name: "Добавить" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Заполните эталонный ответ");
  });

  it("не даёт сохранить закрытый вопрос с одним вариантом", async () => {
    mockApi({ routes: {} });
    renderDialog(null);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Формулировка"), "Что такое транзакция?");
    await user.type(screen.getByLabelText("Текст варианта 1"), "Набор операций");

    expect(screen.getByRole("button", { name: "Добавить" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("минимум два варианта");
  });

  it("требует ровно один верный вариант", async () => {
    mockApi({ routes: {} });
    renderDialog(null);
    const user = userEvent.setup();

    await fillClosedQuestion("Что такое транзакция?", ["Набор операций", "Одна строка"]);
    await user.click(screen.getByRole("button", { name: "Добавить вариант" }));
    await user.click(screen.getByLabelText("Верный вариант 3"));

    expect(screen.getByRole("button", { name: "Добавить" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("ровно один верный вариант");
  });

  it("меняет только формулировку черновика", async () => {
    const calls = mockApi({ routes: { [`PATCH ${updatePath}`]: { body: closedQuestion } } });
    renderDialog(closedQuestion);
    const user = userEvent.setup();

    await user.clear(screen.getByLabelText("Формулировка"));
    await user.type(screen.getByLabelText("Формулировка"), "Новая формулировка");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(jsonBody(calls[0])).toEqual({ text: "Новая формулировка" });
  });

  it("отправляет варианты целиком при замене набора", async () => {
    const calls = mockApi({ routes: { [`PATCH ${updatePath}`]: { body: closedQuestion } } });
    renderDialog(closedQuestion);
    const user = userEvent.setup();

    await user.clear(screen.getByLabelText("Текст варианта 2"));
    await user.type(screen.getByLabelText("Текст варианта 2"), "Новый дистрактор");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(jsonBody(calls[0])).toEqual({
      options: [
        { text: "Уникальный идентификатор строки", is_correct: true },
        { text: "Новый дистрактор", is_correct: false },
      ],
    });
  });

  it("меняет эталон открытого вопроса", async () => {
    const calls = mockApi({ routes: { [`PATCH /api/questions/${openQuestion.id}`]: { body: openQuestion } } });
    renderDialog(openQuestion);
    const user = userEvent.setup();

    await user.clear(screen.getByLabelText("Эталонный ответ"));
    await user.type(screen.getByLabelText("Эталонный ответ"), "LEFT сохраняет все строки");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(jsonBody(calls[0])).toEqual({ reference_answer: "LEFT сохраняет все строки" });
  });

  it("не отправляет запрос без изменений", async () => {
    const calls = mockApi({ routes: {} });
    renderDialog(closedQuestion);

    expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Изменений нет");
    expect(calls).toHaveLength(0);
  });

  it("не меняет тип при правке", () => {
    mockApi({ routes: {} });
    renderDialog(openQuestion);

    expect(screen.getByLabelText("Тип вопроса")).toBeDisabled();
    expect(screen.getByLabelText("Тип вопроса")).toHaveValue("open");
  });

  it("показывает текст сервера и оставляет форму", async () => {
    mockApi({
      routes: {
        [`POST ${createPath}`]: {
          status: 400,
          body: { detail: "У закрытого вопроса должно быть минимум два варианта" },
        },
      },
    });
    const { onSaved, onClose } = renderDialog(null);

    const user = await fillClosedQuestion("Что такое транзакция?", ["Набор операций", "Одна строка"]);
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(await screen.findByText("У закрытого вопроса должно быть минимум два варианта")).toBeInTheDocument();
    expect(screen.getByLabelText("Формулировка")).toHaveValue("Что такое транзакция?");
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
