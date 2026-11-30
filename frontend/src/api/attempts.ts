import { request } from "./http";
import type { AnswerSaveRequest, AttemptAnswerOut, ResultDetailOut, ResultOut } from "./types";

export function startAttempt(assignmentId: string): Promise<ResultOut> {
  return request<ResultOut>(`/assignments/${assignmentId}/start`, { method: "POST" });
}

export function getAttempt(resultId: string): Promise<ResultDetailOut> {
  return request<ResultDetailOut>(`/results/${resultId}`);
}

export function saveAnswer(
  resultId: string,
  questionId: string,
  body: AnswerSaveRequest,
): Promise<AttemptAnswerOut> {
  return request<AttemptAnswerOut>(`/results/${resultId}/answers/${questionId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function submitAttempt(resultId: string): Promise<ResultOut> {
  return request<ResultOut>(`/results/${resultId}/submit`, { method: "POST" });
}
