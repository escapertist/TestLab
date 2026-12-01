import { request } from "./http";
import type {
  AnswerGradeRequest,
  ResultListOut,
  ResultReviewOut,
  ResultStatus,
  TeacherAnswerOut,
  TeacherResultOut,
} from "./types";

export interface ResultListParams {
  testId?: string;
  assignmentId?: string;
  status?: ResultStatus;
  limit?: number;
  offset?: number;
}

export function listResults({
  testId,
  assignmentId,
  status,
  limit = 20,
  offset = 0,
}: ResultListParams = {}): Promise<ResultListOut> {
  const params = new URLSearchParams();
  if (testId) {
    params.set("test_id", testId);
  }
  if (assignmentId) {
    params.set("assignment_id", assignmentId);
  }
  if (status) {
    params.set("status", status);
  }
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  return request<ResultListOut>(`/results?${params.toString()}`);
}

export function getReview(resultId: string): Promise<ResultReviewOut> {
  return request<ResultReviewOut>(`/results/${resultId}/answers`);
}

export function gradeAnswer(answerId: string, body: AnswerGradeRequest): Promise<TeacherAnswerOut> {
  return request<TeacherAnswerOut>(`/answers/${answerId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function recheckAnswer(answerId: string): Promise<TeacherAnswerOut> {
  return request<TeacherAnswerOut>(`/answers/${answerId}/llm-check`, { method: "POST" });
}

export function gradeAttempt(resultId: string): Promise<TeacherResultOut> {
  return request<TeacherResultOut>(`/results/${resultId}/grade`, { method: "POST" });
}
