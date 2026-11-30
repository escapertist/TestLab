import { describe, expect, it } from "vitest";

import { myAssignmentList, studentUser, teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

describe("страница назначений студента", () => {
  it("показывает свои назначения", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentList },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Мои назначения" })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 2, name: myAssignmentList.items[0].test_title }),
    ).toBeInTheDocument();
    expect(screen.getByText("опубликован")).toBeInTheDocument();
    expect(screen.getByText(/выдан /)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Мои назначения" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Материалы" })).not.toBeInTheDocument();
  });

  it("показывает пустое состояние", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByText("Назначений пока нет")).toBeInTheDocument();
  });

  it("показывает недостаток прав преподавателю", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/assignments/my": { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Материалы" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Мои назначения" })).not.toBeInTheDocument();
  });
});
