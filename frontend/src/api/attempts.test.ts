import { describe, expect, it } from "vitest";

import {
  attemptDetail,
  attemptId,
  attemptClosedQuestion,
  attemptOpenQuestion,
  startedAttempt,
  submittedAttempt,
  submittedAttemptDetail,
} from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { getAttempt, saveAnswer, startAttempt, submitAttempt } from "./attempts";

describe("api прохождения", () => {
  it("начинает попытку и принимает 201", async () => {
    const calls = mockApi({
      routes: { "POST /api/assignments/a1/start": { status: 201, body: startedAttempt } },
    });

    const result = await startAttempt("a1");

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("/api/assignments/a1/start");
    expect(result.id).toBe(attemptId);
    expect(result.status).toBe("in_progress");
  });

  it("принимает 200 при возврате к начатой попытке", async () => {
    mockApi({ routes: { "POST /api/assignments/a1/start": { body: startedAttempt } } });

    await expect(startAttempt("a1")).resolves.toMatchObject({ id: attemptId });
  });

  it("читает состояние попытки", async () => {
    const calls = mockApi({ routes: { "GET /api/results/r1": { body: attemptDetail } } });

    const detail = await getAttempt("r1");

    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe("/api/results/r1");
    expect(detail.test_title).toBe(attemptDetail.test_title);
    expect(detail.questions).toHaveLength(2);
  });

  it("сохраняет ответ на закрытый вопрос", async () => {
    const calls = mockApi({
      routes: {
        "PUT /api/results/r1/answers/q1": {
          body: {
            question_id: attemptClosedQuestion.id,
            selected_option_id: attemptClosedQuestion.options[0].id,
            answer_text: null,
          },
        },
      },
    });

    await saveAnswer("r1", "q1", { selected_option_id: attemptClosedQuestion.options[0].id });

    expect(calls[0].method).toBe("PUT");
    expect(calls[0].url).toBe("/api/results/r1/answers/q1");
    expect(jsonBody(calls[0])).toEqual({ selected_option_id: attemptClosedQuestion.options[0].id });
  });

  it("сохраняет ответ на открытый вопрос", async () => {
    const calls = mockApi({
      routes: {
        "PUT /api/results/r1/answers/q2": {
          body: { question_id: attemptOpenQuestion.id, selected_option_id: null, answer_text: "текст" },
        },
      },
    });

    await saveAnswer("r1", "q2", { answer_text: "текст" });

    expect(jsonBody(calls[0])).toEqual({ answer_text: "текст" });
  });

  it("сдаёт попытку и читает сданную", async () => {
    const calls = mockApi({
      routes: {
        "POST /api/results/r1/submit": { body: submittedAttempt },
        "GET /api/results/r1": { body: submittedAttemptDetail },
      },
    });

    const result = await submitAttempt("r1");
    const detail = await getAttempt("r1");

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("/api/results/r1/submit");
    expect(result.status).toBe("auto_checked");
    expect(detail.answers).toHaveLength(2);
  });
});
