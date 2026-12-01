import { describe, expect, it } from "vitest";

import {
  attemptId,
  closedTeacherAnswer,
  gradedTeacherResult,
  openTeacherAnswer,
  reviewDetail,
  teacherResult,
  teacherResultList,
} from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { getReview, gradeAnswer, gradeAttempt, listResults, recheckAnswer } from "./grading";

describe("api проверки работ", () => {
  it("читает список попыток с фильтрами", async () => {
    const calls = mockApi({
      routes: { "GET /api/results": { body: teacherResultList } },
    });

    const result = await listResults({ testId: "t1", status: "auto_checked", limit: 20, offset: 40 });

    expect(calls[0].url).toBe("/api/results?test_id=t1&status=auto_checked&limit=20&offset=40");
    expect(result.total).toBe(1);
    expect(result.items[0].student.full_name).toBe("Петров Иван");
  });

  it("не добавляет пустые фильтры", async () => {
    const calls = mockApi({ routes: { "GET /api/results": { body: teacherResultList } } });

    await listResults();

    expect(calls[0].url).toBe("/api/results?limit=20&offset=0");
  });

  it("читает попытку для проверки", async () => {
    const calls = mockApi({
      routes: { [`GET /api/results/${attemptId}/answers`]: { body: reviewDetail } },
    });

    const review = await getReview(attemptId);

    expect(calls[0].url).toBe(`/api/results/${attemptId}/answers`);
    expect(review.items).toHaveLength(2);
    expect(review.items[1].answer?.llm_feedback).toBe(openTeacherAnswer.llm_feedback);
  });

  it("ставит оценку открытому ответу", async () => {
    const calls = mockApi({
      routes: {
        [`PATCH /api/answers/${openTeacherAnswer.id}`]: {
          body: { ...openTeacherAnswer, teacher_score: 1, teacher_comment: "Верно" },
        },
      },
    });

    const answer = await gradeAnswer(openTeacherAnswer.id, {
      teacher_score: 1,
      teacher_comment: "Верно",
    });

    expect(calls[0].method).toBe("PATCH");
    expect(calls[0].url).toBe(`/api/answers/${openTeacherAnswer.id}`);
    expect(jsonBody(calls[0])).toEqual({ teacher_score: 1, teacher_comment: "Верно" });
    expect(answer.teacher_score).toBe(1);
  });

  it("передаёт текст сервера при отказе в оценке", async () => {
    mockApi({
      routes: {
        [`PATCH /api/answers/${closedTeacherAnswer.id}`]: {
          status: 400,
          body: { detail: "Закрытые ответы оценивает автооценка" },
        },
      },
    });

    await expect(gradeAnswer(closedTeacherAnswer.id, { teacher_score: 1 })).rejects.toMatchObject({
      status: 400,
      detail: "Закрытые ответы оценивает автооценка",
    });
  });

  it("перепроверяет ответ моделью", async () => {
    const calls = mockApi({
      routes: {
        [`POST /api/answers/${openTeacherAnswer.id}/llm-check`]: {
          body: { ...openTeacherAnswer, llm_score: 0, llm_feedback: "Ответ пустой" },
        },
      },
    });

    const answer = await recheckAnswer(openTeacherAnswer.id);

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`/api/answers/${openTeacherAnswer.id}/llm-check`);
    expect(answer.llm_score).toBe(0);
    expect(answer.llm_feedback).toBe("Ответ пустой");
  });

  it("передаёт отказ модели при перепроверке", async () => {
    mockApi({
      routes: {
        [`POST /api/answers/${openTeacherAnswer.id}/llm-check`]: {
          status: 502,
          body: { detail: "GigaChat не ответил" },
        },
      },
    });

    await expect(recheckAnswer(openTeacherAnswer.id)).rejects.toMatchObject({
      status: 502,
      detail: "GigaChat не ответил",
    });
  });

  it("фиксирует итог попытки", async () => {
    const calls = mockApi({
      routes: { [`POST /api/results/${attemptId}/grade`]: { body: gradedTeacherResult } },
    });

    const result = await gradeAttempt(attemptId);

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`/api/results/${attemptId}/grade`);
    expect(result.status).toBe("graded");
    expect(result.final_score).toBe(2);
  });

  it("передаёт конфликт статуса при фиксации итога", async () => {
    mockApi({
      routes: {
        [`POST /api/results/${teacherResult.id}/grade`]: {
          status: 409,
          body: { detail: "Попытка уже оценена" },
        },
      },
    });

    await expect(gradeAttempt(teacherResult.id)).rejects.toMatchObject({
      status: 409,
      detail: "Попытка уже оценена",
    });
  });
});
