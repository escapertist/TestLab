import { describe, expect, it } from "vitest";
import { fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  attemptClosedQuestion,
  attemptDetail,
  attemptId,
  attemptOpenQuestion,
  gradedAttemptDetail,
  studentUser,
  submittedAssignment,
  submittedAttempt,
  submittedAttemptDetail,
} from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const attemptPath = `/results/${attemptId}`;
const attemptUrl = `GET /api/results/${attemptId}`;
const closedAnswerUrl = `PUT /api/results/${attemptId}/answers/${attemptClosedQuestion.id}`;
const openAnswerUrl = `PUT /api/results/${attemptId}/answers/${attemptOpenQuestion.id}`;
const submitUrl = `POST /api/results/${attemptId}/submit`;

function savedAnswer(questionId: string, selectedOptionId: string | null, text: string | null) {
  return { question_id: questionId, selected_option_id: selectedOptionId, answer_text: text };
}

describe("экран попытки", () => {
  it("показывает все вопросы без правильности и счётчик", async () => {
    seedUser("student");
    mockApi({ routes: { "GET /api/auth/me": { body: studentUser }, [attemptUrl]: { body: attemptDetail } } });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByRole("heading", { level: 1, name: attemptDetail.test_title })).toBeInTheDocument();
    expect(screen.getByText("Отвечено 0 из 2")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: attemptClosedQuestion.text })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: attemptOpenQuestion.text })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: attemptClosedQuestion.options[0].text })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: attemptClosedQuestion.options[1].text })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ответ на вопрос 2" })).toBeInTheDocument();
    expect(screen.queryByText(/верный/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/эталон/i)).not.toBeInTheDocument();
  });

  it("показывает «попытка не найдена» на 404", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { status: 404, body: { detail: "Попытка не найдена" } },
      },
    });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByRole("heading", { name: "Попытка не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Тесты" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Недостаточно прав" })).not.toBeInTheDocument();
  });

  it("показывает недостаток прав на 403", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Попытка не найдена" })).not.toBeInTheDocument();
  });

  it("сохраняет ответ на закрытый вопрос по выбору варианта", async () => {
    seedUser("student");
    const option = attemptClosedQuestion.options[1];
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: attemptDetail },
        [closedAnswerUrl]: { body: savedAnswer(attemptClosedQuestion.id, option.id, null) },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("radio", { name: option.text }));

    const answerCall = calls.find((call) => call.method === "PUT");
    expect(answerCall?.url).toBe(`/api/results/${attemptId}/answers/${attemptClosedQuestion.id}`);
    expect(jsonBody(answerCall!)).toEqual({ selected_option_id: option.id });
    expect(await screen.findByText("Отвечено 1 из 2")).toBeInTheDocument();
  });

  it("сохраняет открытый ответ при уходе из поля", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: attemptDetail },
        [openAnswerUrl]: { body: savedAnswer(attemptOpenQuestion.id, null, "Мой ответ") },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    await user.type(await screen.findByRole("textbox", { name: "Ответ на вопрос 2" }), "Мой ответ");
    await user.tab();

    const answerCall = calls.find((call) => call.method === "PUT");
    expect(answerCall?.url).toBe(`/api/results/${attemptId}/answers/${attemptOpenQuestion.id}`);
    expect(jsonBody(answerCall!)).toEqual({ answer_text: "Мой ответ" });
  });

  it("оставляет введённый текст при отказе 400", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: attemptDetail },
        [openAnswerUrl]: { status: 400, body: { detail: "Открытый вопрос принимает только answer_text" } },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();
    const textarea = await screen.findByRole("textbox", { name: "Ответ на вопрос 2" });

    await user.type(textarea, "Черновик");
    await user.tab();

    expect(await screen.findByText("Открытый вопрос принимает только answer_text")).toBeInTheDocument();
    expect(textarea).toHaveValue("Черновик");
  });

  it("переводит экран в чтение при 409 на сохранении", async () => {
    seedUser("student");
    let attemptReads = 0;
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: () => {
          attemptReads += 1;
          return { body: attemptReads === 1 ? attemptDetail : submittedAttemptDetail };
        },
        [closedAnswerUrl]: { status: 409, body: { detail: "Попытка уже сдана" } },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("radio", { name: attemptClosedQuestion.options[0].text }));

    expect(await screen.findByText("Попытка уже сдана")).toBeInTheDocument();
    expect(await screen.findByText("Тест завершён")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Завершить тест" })).not.toBeInTheDocument();
  });

  it("досохраняет ответ до сдачи и показывает уведомление", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: () => ({
          body: calls.some((call) => call.method === "POST" && call.url.endsWith("/submit"))
            ? submittedAttemptDetail
            : attemptDetail,
        }),
        [openAnswerUrl]: { body: savedAnswer(attemptOpenQuestion.id, null, "Последний ответ") },
        [submitUrl]: { body: submittedAttempt },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    fireEvent.change(await screen.findByRole("textbox", { name: "Ответ на вопрос 2" }), {
      target: { value: "Последний ответ" },
    });
    await user.click(screen.getByRole("button", { name: "Завершить тест" }));
    await user.click(await screen.findByRole("button", { name: "Завершить" }));

    expect(await screen.findByText("Тест завершён")).toBeInTheDocument();
    const saveIndex = calls.findIndex((call) => call.method === "PUT");
    const submitIndex = calls.findIndex((call) => call.method === "POST" && call.url.endsWith("/submit"));
    expect(saveIndex).toBeGreaterThanOrEqual(0);
    expect(saveIndex).toBeLessThan(submitIndex);
    expect(jsonBody(calls[saveIndex])).toEqual({ answer_text: "Последний ответ" });
  });

  it("не сдаёт попытку без подтверждения", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: attemptDetail },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Завершить тест" }));
    await user.click(await screen.findByRole("button", { name: "Отмена" }));

    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(screen.getByRole("button", { name: "Завершить тест" })).toBeInTheDocument();
  });

  it("обновляет список назначений после сдачи", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: () => ({
          body: calls.some((call) => call.method === "POST" && call.url.endsWith("/submit"))
            ? submittedAttemptDetail
            : attemptDetail,
        }),
        [submitUrl]: { body: submittedAttempt },
        "GET /api/assignments/my": { body: { items: [submittedAssignment], total: 1 } },
      },
    });

    const screen = renderApp([attemptPath]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Завершить тест" }));
    await user.click(await screen.findByRole("button", { name: "Завершить" }));
    await user.click(await screen.findByRole("link", { name: "Тесты" }));

    expect(
      await screen.findByRole("link", { name: new RegExp(submittedAssignment.test_title) }),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/assignments/my")).toBe(true);
  });

  it("показывает сданную попытку без баллов и без правки", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: submittedAttemptDetail },
      },
    });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByText("Тест завершён")).toBeInTheDocument();
    expect(
      screen.getByText("Ответы сохранены. Баллы будут выставлены после проверки преподавателем."),
    ).toBeInTheDocument();
    expect(screen.getByText("Отвечено 2 из 2")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ответ на вопрос 2" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: attemptClosedQuestion.options[0].text })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Завершить тест" })).not.toBeInTheDocument();
    expect(screen.queryByText(/auto_score|final_score/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Итог:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/из 1(?!\d)/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Тесты" })).toHaveAttribute("href", "/assignments");
    expect(screen.getByRole("link", { name: "Вернуться к списку тестов" })).toHaveAttribute(
      "href",
      "/assignments",
    );

    const questions = screen.getByRole("list");
    const finished = screen.getByText("Тест завершён");
    expect(questions.compareDocumentPosition(finished) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("показывает итог и разбор по вопросам после проверки", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: gradedAttemptDetail },
      },
    });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByText("Итог: 1.5 из 2")).toBeInTheDocument();
    expect(screen.getByText("1 из 1 · верно")).toBeInTheDocument();
    expect(screen.getByText("0.5 из 1")).toBeInTheDocument();
    expect(screen.getByText("Комментарий преподавателя: Не хватает примера")).toBeInTheDocument();
    expect(screen.getByText("Проверка завершена. Баллы выставлены преподавателем.")).toBeInTheDocument();
    expect(screen.queryByText(/комментарий модели/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/эталон/i)).not.toBeInTheDocument();
  });

  it("показывает «нет ответа» для неотвеченного вопроса проверенной попытки", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        [attemptUrl]: { body: { ...gradedAttemptDetail, answers: [gradedAttemptDetail.answers[0]] } },
      },
    });

    const screen = renderApp([attemptPath]);

    expect(await screen.findByText("Итог: 1.5 из 2")).toBeInTheDocument();
    expect(screen.getByText("нет ответа")).toBeInTheDocument();
    expect(screen.queryByText(/Комментарий преподавателя/)).not.toBeInTheDocument();
  });
});
