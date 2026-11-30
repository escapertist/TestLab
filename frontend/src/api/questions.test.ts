import { describe, expect, it } from "vitest";

import { closedQuestion } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { addQuestion, deleteQuestion, MAX_QUESTIONS, updateQuestion } from "./questions";

describe("api вопросов", () => {
  it("добавляет вопрос в черновик теста", async () => {
    const calls = mockApi({
      routes: { "POST /api/tests/t1/questions": { status: 201, body: closedQuestion } },
    });
    const options = [
      { text: "Уникальный идентификатор строки", is_correct: true },
      { text: "Индекс таблицы", is_correct: false },
    ];

    const created = await addQuestion("t1", {
      type: "closed",
      text: "Что такое первичный ключ?",
      options,
    });

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("/api/tests/t1/questions");
    expect(jsonBody(calls[0])).toEqual({
      type: "closed",
      text: "Что такое первичный ключ?",
      options,
    });
    expect(created.id).toBe(closedQuestion.id);
  });

  it("отправляет PATCH только с переданными полями", async () => {
    const calls = mockApi({ routes: { "PATCH /api/questions/q1": { body: closedQuestion } } });

    await updateQuestion("q1", { text: "Новая формулировка" });

    expect(calls[0].method).toBe("PATCH");
    expect(calls[0].url).toBe("/api/questions/q1");
    expect(jsonBody(calls[0])).toEqual({ text: "Новая формулировка" });
  });

  it("удаляет вопрос без каскада и разбирает тело ответа", async () => {
    const calls = mockApi({
      routes: { "DELETE /api/questions/q1": { body: { test_deleted: false } } },
    });

    await expect(deleteQuestion("q1")).resolves.toEqual({ test_deleted: false });

    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toBe("/api/questions/q1");
  });

  it("передаёт cascade в query", async () => {
    const calls = mockApi({
      routes: { "DELETE /api/questions/q1": { body: { test_deleted: true } } },
    });

    await expect(deleteQuestion("q1", true)).resolves.toEqual({ test_deleted: true });

    expect(calls[0].url).toBe("/api/questions/q1?cascade=true");
  });

  it("ограничивает число вопросов двадцатью", () => {
    expect(MAX_QUESTIONS).toBe(20);
  });
});
