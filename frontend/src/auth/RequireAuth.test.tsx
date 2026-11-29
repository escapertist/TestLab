import { describe, expect, it } from "vitest";

import { teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

describe("RequireAuth и GuestOnly", () => {
  it("неавторизованного отправляет на вход", async () => {
    mockApi({ routes: {} });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("heading", { name: "Вход в TestLab" })).toBeInTheDocument();
  });

  it("авторизованного уводит со входа на материалы", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/login"]);

    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
  });
});
