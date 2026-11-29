import { describe, expect, it } from "vitest";

import { getStoredUser, getToken } from "../auth/storage";
import { renderApp, seedUser } from "../test/renderApp";
import { mockApi } from "../test/mockApi";
import { teacherUser } from "../test/fixtures";

describe("сессия", () => {
  it("восстанавливает профиль через /auth/me", async () => {
    seedUser();
    mockApi({ routes: { "GET /api/auth/me": { body: teacherUser } } });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
    expect(screen.getByText(/Лидия/)).toBeInTheDocument();
  });

  it("невалидный токен очищает сессию и открывает вход", async () => {
    seedUser();
    mockApi({ routes: { "GET /api/auth/me": { status: 401, body: { detail: "Нет доступа" } } } });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("heading", { name: "Вход в TestLab" })).toBeInTheDocument();
    expect(getToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });
});
