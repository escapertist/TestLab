import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";

import type { CheckItemRequest } from "../api/types";
import { teacherUser } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const checkPath = "POST /api/answers/check";

describe("страница проверки ответов", () => {
  it("добавляет и удаляет строки", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({ routes: { "GET /api/auth/me": { body: teacherUser } } });

    const screen = renderApp(["/answers/check"]);
    expect(await screen.findByText("Строка 1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Добавить строку" }));
    expect(screen.getByText("Строка 2")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Удалить строку" })[0]);
    expect(screen.queryByText("Строка 2")).not.toBeInTheDocument();
    expect(screen.getByText("Строка 1")).toBeInTheDocument();
  });

  it("не даёт добавить больше 20 строк", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({ routes: { "GET /api/auth/me": { body: teacherUser } } });

    const screen = renderApp(["/answers/check"]);
    await screen.findByText("Строка 1");
    const addButton = screen.getByRole("button", { name: "Добавить строку" });

    for (let index = 1; index < 20; index += 1) {
      await user.click(addButton);
    }

    expect(screen.getByText("20 из 20")).toBeInTheDocument();
    expect(addButton).toBeDisabled();
  });

  it("отправляет ответы и показывает результаты в порядке строк", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [checkPath]: (call) => {
          const body = jsonBody<{ answers: CheckItemRequest[] }>(call);
          return {
            body: {
              answers: body.answers.map((item, index) => ({ ...item, is_correct: index === 0 })),
            },
          };
        },
      },
    });

    const screen = renderApp(["/answers/check"]);
    await screen.findByText("Строка 1");
    const questions = screen.getAllByLabelText("Вопрос");
    const correct = screen.getAllByLabelText("Эталонный ответ");
    const userAnswers = screen.getAllByLabelText("Ответ студента");

    await user.type(questions[0], "Столица Франции?");
    await user.type(correct[0], "Париж");
    await user.type(userAnswers[0], "Париж");

    await user.click(screen.getByRole("button", { name: "Добавить строку" }));
    await user.type(screen.getAllByLabelText("Вопрос")[1], "Сколько будет 2+2?");
    await user.type(screen.getAllByLabelText("Эталонный ответ")[1], "4");

    await user.click(screen.getByRole("button", { name: "Проверить ответы" }));

    expect(await screen.findByText("верно")).toBeInTheDocument();
    expect(screen.getByText("неверно")).toBeInTheDocument();

    const post = calls.find((call) => call.method === "POST");
    const payload = jsonBody<{ answers: CheckItemRequest[] }>(post!);
    expect(payload.answers).toHaveLength(2);
    expect(payload.answers[0].question).toBe("Столица Франции?");
    expect(payload.answers[1].question).toBe("Сколько будет 2+2?");
    expect(payload.answers[1].user_answer).toBe("");
    expect(calls.find((call) => call.method === "POST")?.url).toBe("/api/answers/check");
  });

  it("сохраняет введённые строки при ошибке модели", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [checkPath]: { status: 502, body: { detail: "GigaChat недоступен" } },
      },
    });

    const screen = renderApp(["/answers/check"]);
    await screen.findByText("Строка 1");
    await user.type(screen.getByLabelText("Вопрос"), "Столица Франции?");
    await user.type(screen.getByLabelText("Эталонный ответ"), "Париж");
    await user.click(screen.getByRole("button", { name: "Проверить ответы" }));

    expect(await screen.findByText("GigaChat недоступен")).toBeInTheDocument();
    expect(screen.getByLabelText("Вопрос")).toHaveValue("Столица Франции?");
  });
});
