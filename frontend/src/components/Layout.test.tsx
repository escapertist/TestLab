import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { studentUser, teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

describe("шапка приложения", () => {
  it("не показывает преподавателю удалённую проверку ответов", async () => {
    seedUser("teacher");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("link", { name: "Проверка работ" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Проверка ответов" })).not.toBeInTheDocument();
  });

  it("не показывает студенту пункт проверки работ", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("link", { name: "Тесты" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Проверка работ" })).not.toBeInTheDocument();
  });
});

describe("сообщение о недоступности сервиса", () => {
  it("показывает причину отказа базы данных над содержимым", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
        "GET /api/health": { status: 503, body: { detail: "База данных недоступна" } },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByText("Сервис недоступен.")).toBeInTheDocument();
    expect(screen.getByText(/База данных недоступна/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
  });

  it("показывает сообщение, когда запрос не дошёл до сервера", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
        "GET /api/health": () => {
          throw new Error("network");
        },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByText(/Нет связи с сервером/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
  });

  it("молчит, когда сервис работает", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
        "GET /api/health": { body: { status: "ok" } },
      },
    });

    const screen = renderApp(["/materials"]);
    await screen.findByRole("heading", { name: "Материалы" });

    expect(screen.queryByText(/Сервис недоступен/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Нет связи/)).not.toBeInTheDocument();
  });

  it("убирает сообщение, когда сервис восстановился", async () => {
    seedUser();
    let healthy = false;
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
        "GET /api/health": () =>
          healthy ? { body: { status: "ok" } } : { status: 503, body: { detail: "База данных недоступна" } },
      },
    });

    const screen = renderApp(["/materials"]);
    expect(await screen.findByText("Сервис недоступен.")).toBeInTheDocument();

    healthy = true;
    await screen.client.invalidateQueries({ queryKey: ["health"] });

    await waitFor(() => {
      expect(screen.queryByText("Сервис недоступен.")).not.toBeInTheDocument();
    });
  });
});
