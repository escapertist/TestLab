import { describe, expect, it } from "vitest";

import { studentList } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { listStudents, STUDENTS_PAGE_SIZE } from "./users";

function paramsOf(url: string): URLSearchParams {
  return new URL(url, "http://localhost").searchParams;
}

describe("api пользователей", () => {
  it("запрашивает только студентов и разбирает страницу", async () => {
    const calls = mockApi({ routes: { "GET /api/users": { body: studentList } } });

    const page = await listStudents();

    expect(calls[0].method).toBe("GET");
    expect(paramsOf(calls[0].url).get("role")).toBe("student");
    expect(paramsOf(calls[0].url).get("limit")).toBe(String(STUDENTS_PAGE_SIZE));
    expect(paramsOf(calls[0].url).get("offset")).toBe("0");
    expect(page.items.map((student) => student.username)).toEqual(["petrov", "sidorov"]);
    expect(page.total).toBe(2);
  });

  it("передаёт смещение следующей части списка", async () => {
    const calls = mockApi({ routes: { "GET /api/users": { body: { items: [], total: 0 } } } });

    await listStudents({ offset: 100, limit: 50 });

    expect(paramsOf(calls[0].url).get("offset")).toBe("100");
    expect(paramsOf(calls[0].url).get("limit")).toBe("50");
  });
});
