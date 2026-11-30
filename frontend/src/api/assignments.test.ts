import { describe, expect, it } from "vitest";

import { assignmentList, myAssignmentList } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { assignStudents, cancelAssignment, listMyAssignments, listTestAssignments } from "./assignments";

describe("api назначений", () => {
  it("запрашивает назначения теста", async () => {
    const calls = mockApi({ routes: { "GET /api/tests/t1/assignments": { body: assignmentList } } });

    const page = await listTestAssignments("t1");

    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe("/api/tests/t1/assignments");
    expect(page.total).toBe(1);
    expect(page.items[0].student.full_name).toBe("Петров Иван");
  });

  it("назначает пачку без повторов и разбирает ответ", async () => {
    const calls = mockApi({
      routes: { "POST /api/tests/t1/assignments": { status: 201, body: assignmentList } },
    });

    const created = await assignStudents("t1", ["s1", "s1", "s2"]);

    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("/api/tests/t1/assignments");
    expect(jsonBody(calls[0])).toEqual({ student_ids: ["s1", "s2"] });
    expect(created.total).toBe(1);
  });

  it("отменяет назначение без тела ответа", async () => {
    const calls = mockApi({ routes: { "DELETE /api/assignments/a1": { status: 204 } } });

    await expect(cancelAssignment("a1")).resolves.toBeUndefined();

    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toBe("/api/assignments/a1");
  });

  it("запрашивает назначения студента", async () => {
    const calls = mockApi({ routes: { "GET /api/assignments/my": { body: myAssignmentList } } });

    const page = await listMyAssignments();

    expect(calls[0].url).toBe("/api/assignments/my");
    expect(page.items[0].test_title).toBe(myAssignmentList.items[0].test_title);
    expect(page.total).toBe(1);
  });
});
