import { request } from "./http";
import type { TestCreateRequest, TestOut } from "./types";

export function generateTest(materialId: string, body: TestCreateRequest): Promise<TestOut> {
  return request<TestOut>(`/materials/${materialId}/tests`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
