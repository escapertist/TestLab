import { request } from "./http";
import type { UserListOut } from "./types";

// Бэкенд не отдаёт больше 100 пользователей за раз, остальное добирается смещением.
export const STUDENTS_PAGE_SIZE = 100;

export interface StudentListParams {
  limit?: number;
  offset?: number;
}

export function listStudents({
  limit = STUDENTS_PAGE_SIZE,
  offset = 0,
}: StudentListParams = {}): Promise<UserListOut> {
  const params = new URLSearchParams({
    role: "student",
    limit: String(limit),
    offset: String(offset),
  });
  return request<UserListOut>(`/users?${params.toString()}`);
}
