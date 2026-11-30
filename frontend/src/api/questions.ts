import { request } from "./http";
import type {
  QuestionCreateRequest,
  QuestionDeletedOut,
  QuestionOut,
  QuestionUpdateRequest,
} from "./types";

// Тот же потолок, что у бэкенда: контракт ограничивает и генерацию, и ручное добавление.
export const MAX_QUESTIONS = 20;

export function addQuestion(testId: string, body: QuestionCreateRequest): Promise<QuestionOut> {
  return request<QuestionOut>(`/tests/${testId}/questions`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateQuestion(questionId: string, body: QuestionUpdateRequest): Promise<QuestionOut> {
  return request<QuestionOut>(`/questions/${questionId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteQuestion(questionId: string, cascade = false): Promise<QuestionDeletedOut> {
  const query = cascade ? "?cascade=true" : "";
  return request<QuestionDeletedOut>(`/questions/${questionId}${query}`, { method: "DELETE" });
}
