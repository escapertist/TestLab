import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { TeacherAnswerOut } from "../api/types";
import {
  attemptId,
  closedQuestion,
  gradedReviewDetail,
  openQuestion,
  openTeacherAnswer,
  reviewDetail,
  reviewWithSkippedOpenAnswer,
  teacherUser,
} from "../test/fixtures";
import { jsonBody, mockApi, type MockCall } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const reviewPath = `/api/results/${attemptId}/answers`;
const answerPath = `/api/answers/${openTeacherAnswer.id}`;
const llmCheckPath = `/api/answers/${openTeacherAnswer.id}/llm-check`;
const gradePath = `/api/results/${attemptId}/grade`;
const reviewUrl = `/results/${attemptId}/review`;

const scoredOpenAnswer: TeacherAnswerOut = {
  ...openTeacherAnswer,
  teacher_score: 1,
  teacher_comment: "Верно",
};

const fullyScoredReview = {
  ...reviewDetail,
  items: [reviewDetail.items[0], { question: openQuestion, answer: scoredOpenAnswer }],
};

const reviewWithoutVerdict = {
  ...reviewDetail,
  items: [
    reviewDetail.items[0],
    {
      question: openQuestion,
      answer: { ...openTeacherAnswer, llm_score: null, llm_feedback: null },
    },
  ],
};

function teacherRoutes(overrides: Record<string, unknown> = {}) {
  return {
    "GET /api/auth/me": { body: teacherUser },
    ...overrides,
  };
}

describe("страница проверки работы", () => {
  it("показывает закрытый вопрос с верным вариантом и автооценкой", async () => {
    seedUser();
    mockApi({ routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewDetail } }) });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByRole("heading", { name: reviewDetail.test_title })).toBeInTheDocument();
    expect(screen.getByText(closedQuestion.text)).toBeInTheDocument();
    expect(screen.getByText("верный")).toBeInTheDocument();
    expect(screen.getByText("— выбрал студент")).toBeInTheDocument();
    expect(screen.getByText(/Автооценка: верно/)).toBeInTheDocument();
    expect(screen.getByText("ждёт проверки")).toBeInTheDocument();
  });

  it("показывает открытый ответ, эталон и вердикт модели", async () => {
    seedUser();
    mockApi({ routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewDetail } }) });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText("INNER отдаёт только совпадения")).toBeInTheDocument();
    expect(screen.getByText(openQuestion.reference_answer ?? "")).toBeInTheDocument();
    expect(screen.getByText("Модель")).toBeInTheDocument();
    expect(screen.getByText("Ответ верный, но без примера")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Принять оценку модели" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Проверить моделью" })).not.toBeInTheDocument();
  });

  it("отмечает вопрос без ответа и не предлагает его оценить", async () => {
    seedUser();
    mockApi({
      routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewWithSkippedOpenAnswer } }),
    });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText("Студент не отвечал")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить оценку" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Выставить итог" })).toBeEnabled();
  });

  it("сообщает, что работа не найдена", async () => {
    seedUser();
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: { status: 404, body: { detail: "Попытка не найдена" } },
      }),
    });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByRole("heading", { name: "Работа не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← К проверке работ" })).toBeInTheDocument();
  });

  it("сохраняет оценку открытого ответа", async () => {
    const user = userEvent.setup();
    seedUser();
    let saved = false;
    const calls = mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: () => ({ body: saved ? fullyScoredReview : reviewDetail }),
        [`PATCH ${answerPath}`]: (call: MockCall) => {
          saved = true;
          const body = jsonBody<{ teacher_score: number }>(call);
          return { body: { ...openTeacherAnswer, teacher_score: body.teacher_score } };
        },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.type(screen.getByLabelText("Балл"), "1");
    await user.type(screen.getByLabelText("Комментарий"), "Верно");
    await user.click(screen.getByRole("button", { name: "Сохранить оценку" }));

    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(jsonBody<{ teacher_score: number; teacher_comment: string }>(patch!)).toEqual({
      teacher_score: 1,
      teacher_comment: "Верно",
    });
    expect(await screen.findByText(/Сохранено: 1/)).toBeInTheDocument();
  });

  it("не отправляет балл выше баллов вопроса", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewDetail } }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.type(screen.getByLabelText("Балл"), "2");

    expect(screen.getByRole("button", { name: "Сохранить оценку" })).toBeDisabled();
    expect(screen.getByText("Балл от 0 до 1")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("показывает текст сервера и не теряет введённое", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: { body: reviewDetail },
        [`PATCH ${answerPath}`]: {
          status: 400,
          body: { detail: "Оценка должна быть от 0 до баллов вопроса" },
        },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.type(screen.getByLabelText("Балл"), "1");
    await user.click(screen.getByRole("button", { name: "Сохранить оценку" }));

    expect(
      await screen.findByText("Оценка должна быть от 0 до баллов вопроса"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Балл")).toHaveValue(1);
  });

  it("подставляет оценку модели без запроса", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewDetail } }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.click(screen.getByRole("button", { name: "Принять оценку модели" }));

    expect(screen.getByLabelText("Балл")).toHaveValue(1);
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("не даёт выставить итог, пока открытые ответы не оценены", async () => {
    seedUser();
    mockApi({ routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewDetail } }) });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText(/Осталось оценить открытых ответов: 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Выставить итог" })).toBeDisabled();
  });

  it("выставляет итог и переводит работу в проверенные", async () => {
    const user = userEvent.setup();
    seedUser();
    let graded = false;
    const calls = mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: () => ({ body: graded ? gradedReviewDetail : fullyScoredReview }),
        [`POST ${gradePath}`]: () => {
          graded = true;
          return { body: gradedReviewDetail };
        },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.click(screen.getByRole("button", { name: "Выставить итог" }));

    expect(await screen.findByText("Работа проверена")).toBeInTheDocument();
    expect(screen.getByText(/Итоговый балл: 2/)).toBeInTheDocument();
    expect(calls.some((call) => call.url === gradePath && call.method === "POST")).toBe(true);
    expect(screen.queryByRole("button", { name: "Выставить итог" })).not.toBeInTheDocument();
  });

  it("показывает отказ сервера при фиксации итога", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: { body: fullyScoredReview },
        [`POST ${gradePath}`]: { status: 400, body: { detail: "Не все открытые ответы оценены" } },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("INNER отдаёт только совпадения");

    await user.click(screen.getByRole("button", { name: "Выставить итог" }));

    expect(await screen.findByText("Не все открытые ответы оценены")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Выставить итог" })).toBeInTheDocument();
  });

  it("не даёт менять оценённую работу", async () => {
    seedUser();
    mockApi({ routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: gradedReviewDetail } }) });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText("Работа проверена")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить оценку" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Выставить итог" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Балл")).not.toBeInTheDocument();
    expect(screen.getByText(/Оценка преподавателя: 1/)).toBeInTheDocument();
    expect(screen.getByText(/комментарий: Засчитано/)).toBeInTheDocument();
    const back = screen.getByRole("link", { name: "К другим работам" });
    expect(back).toHaveAttribute("href", "/grading");
    expect(
      screen
        .getByRole("list", { name: "Вопросы работы" })
        .compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("не даёт оценивать несданную работу", async () => {
    seedUser();
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: { body: { ...reviewDetail, status: "in_progress" } },
      }),
    });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText("Работа ещё не сдана")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить оценку" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Выставить итог" })).not.toBeInTheDocument();
  });

  it("сообщает, что модель не проверяла ответ", async () => {
    seedUser();
    mockApi({
      routes: teacherRoutes({ [`GET ${reviewPath}`]: { body: reviewWithoutVerdict } }),
    });

    const screen = renderApp([reviewUrl]);

    expect(await screen.findByText("Модель пока не проверяла этот ответ.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Проверить моделью" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Принять оценку модели" })).not.toBeInTheDocument();
  });

  it("перепроверяет ответ моделью", async () => {
    const user = userEvent.setup();
    seedUser();
    let checked = false;
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: () => ({ body: checked ? reviewDetail : reviewWithoutVerdict }),
        [`POST ${llmCheckPath}`]: () => {
          checked = true;
          return { body: openTeacherAnswer };
        },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("Модель пока не проверяла этот ответ.");

    await user.click(screen.getByRole("button", { name: "Проверить моделью" }));

    expect(await screen.findByText(openTeacherAnswer.llm_feedback ?? "")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Принять оценку модели" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Проверить моделью" })).not.toBeInTheDocument();
  });

  it("показывает отказ модели при перепроверке", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: teacherRoutes({
        [`GET ${reviewPath}`]: { body: reviewWithoutVerdict },
        [`POST ${llmCheckPath}`]: { status: 502, body: { detail: "GigaChat не ответил" } },
      }),
    });

    const screen = renderApp([reviewUrl]);
    await screen.findByText("Модель пока не проверяла этот ответ.");

    await user.click(screen.getByRole("button", { name: "Проверить моделью" }));

    expect(await screen.findByText("GigaChat не ответил")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Проверить моделью" })).toBeEnabled();
  });
});
