import { request } from "./http";
import type { HealthOut } from "./types";

export function getHealth(): Promise<HealthOut> {
  return request<HealthOut>("/health");
}
