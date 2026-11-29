import { request } from "./http";
import type { CheckItemRequest, CheckResponse } from "./types";

export function checkAnswers(items: CheckItemRequest[]): Promise<CheckResponse> {
  return request<CheckResponse>("/answers/check", {
    method: "POST",
    body: JSON.stringify({ answers: items }),
  });
}
