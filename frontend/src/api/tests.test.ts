import { describe, expect, it } from "vitest";

import { jsonBody, mockApi } from "../test/mockApi";
import { deleteTest, listTests, renameTest } from "./tests";

describe("api тестов", () => {
  it("собирает квери-строку списка с фильтрами", async () => {
    const calls = mockApi({ routes: { "GET /api/tests": { body: { items: [], total: 0 } } } });

    await listTests({ materialId: "m1", status: "draft", limit: 10, offset: 20 });

    expect(calls[0].url).toBe("/api/tests?material_id=m1&status=draft&limit=10&offset=20");
  });

  it("ставит limit и offset по умолчанию, если фильтров нет", async () => {
    const calls = mockApi({ routes: { "GET /api/tests": { body: { items: [], total: 0 } } } });

    await listTests();

    expect(calls[0].url).toBe("/api/tests?limit=20&offset=0");
  });

  it("отправляет PATCH только с title", async () => {
    const calls = mockApi({ routes: { "PATCH /api/tests/t1": { body: {} } } });

    await renameTest("t1", "Новое название");

    expect(calls[0].method).toBe("PATCH");
    expect(jsonBody(calls[0])).toEqual({ title: "Новое название" });
  });

  it("не разбирает тело ответа удаления", async () => {
    const calls = mockApi({ routes: { "DELETE /api/tests/t1": { status: 204 } } });

    await expect(deleteTest("t1")).resolves.toBeUndefined();
    expect(calls[0].method).toBe("DELETE");
  });
});
