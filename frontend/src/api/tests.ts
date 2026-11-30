import { request } from "./http";
import type {
  TestCreateRequest,
  TestListOut,
  TestOut,
  TestStatus,
  TestUpdateRequest,
} from "./types";

export interface TestListParams {
  materialId?: string;
  status?: TestStatus;
  limit?: number;
  offset?: number;
}

export function generateTest(materialId: string, body: TestCreateRequest): Promise<TestOut> {
  return request<TestOut>(`/materials/${materialId}/tests`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listTests({ materialId, status, limit = 20, offset = 0 }: TestListParams = {}): Promise<TestListOut> {
  const params = new URLSearchParams();
  if (materialId) {
    params.set("material_id", materialId);
  }
  if (status) {
    params.set("status", status);
  }
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  return request<TestListOut>(`/tests?${params.toString()}`);
}

export function getTest(testId: string): Promise<TestOut> {
  return request<TestOut>(`/tests/${testId}`);
}

export function renameTest(testId: string, title: string): Promise<TestOut> {
  const body: TestUpdateRequest = { title };
  return request<TestOut>(`/tests/${testId}`, { method: "PATCH", body: JSON.stringify(body) });
}

export function publishTest(testId: string): Promise<TestOut> {
  return request<TestOut>(`/tests/${testId}/publish`, { method: "POST" });
}

export function archiveTest(testId: string): Promise<TestOut> {
  return request<TestOut>(`/tests/${testId}/archive`, { method: "POST" });
}

export function restoreTest(testId: string): Promise<TestOut> {
  return request<TestOut>(`/tests/${testId}/restore`, { method: "POST" });
}

export function deleteTest(testId: string): Promise<void> {
  return request<void>(`/tests/${testId}`, { method: "DELETE" });
}
