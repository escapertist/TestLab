import { describe, expect, it } from "vitest";

import {
  attemptId,
  gradedTeacherResult,
  openTeacherAnswer,
  reviewDetail,
  teacherResult,
  teacherResultList,
} from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { getReview, gradeAttempt, listResults, recheckAnswer } from "./grading";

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

  it("отправляет оценки вместе с итогом", async () => {
    const calls = mockApi({
      routes: { [`POST /api/results/${attemptId}/grade`]: { body: gradedTeacherResult } },
    });

    const body = {
      answers: [{ answer_id: openTeacherAnswer.id, teacher_score: 1, teacher_comment: "Верно" }],
    };
    const result = await gradeAttempt(attemptId, body);

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`/api/results/${attemptId}/grade`);
    expect(jsonBody(calls[0])).toEqual(body);
    expect(result.status).toBe("graded");
    expect(result.final_score).toBe(2);
  });

  it("передаёт отказ сервера при фиксации итога", async () => {
    mockApi({
      routes: {
        [`POST /api/results/${teacherResult.id}/grade`]: {
          status: 409,
          body: { detail: "Попытка уже оценена" },
        },
      },
    });

    await expect(gradeAttempt(teacherResult.id, { answers: [] })).rejects.toMatchObject({
      status: 409,
      detail: "Попытка уже оценена",
    });
  });
});
