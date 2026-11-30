import { waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { assignmentItem, secondAssignmentItem, teacherUser, testExample } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const testPath = `/api/tests/${testExample.id}`;
const assignmentsPath = `/api/tests/${testExample.id}/assignments`;
const publishedTest = { ...testExample, status: "published" as const };
const draftTest = { ...testExample, status: "draft" as const };

describe("страница назначений теста", () => {
  it("показывает назначенных студентов", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${assignmentsPath}`]: { body: { items: [assignmentItem], total: 1 } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);

    expect(
      await screen.findByRole("heading", { name: `Назначения теста «${testExample.title}»` }),
    ).toBeInTheDocument();
    expect(screen.getByText("Петров Иван")).toBeInTheDocument();
    expect(screen.getByText(/petrov · выдан/)).toBeInTheDocument();
    expect(screen.getByText("опубликован")).toBeInTheDocument();
    expect(screen.getByText("выдано студентов: 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Назначить" })).toBeEnabled();
  });

  it("показывает пустое состояние", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${assignmentsPath}`]: { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);

    expect(await screen.findByText("Тест ещё никому не назначен")).toBeInTheDocument();
  });

  it("показывает, что тест не найден", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { status: 404, body: { detail: "Тест не найден" } },
        [`GET ${assignmentsPath}`]: { status: 404, body: { detail: "Тест не найден" } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);

    expect(await screen.findByRole("heading", { name: "Тест не найден" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Вернуться к материалам/ })).toBeInTheDocument();
  });

  it("показывает недостаток прав", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { status: 403, body: { detail: "Недостаточно прав" } },
        [`GET ${assignmentsPath}`]: { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
  });

  it("не даёт назначить черновик, но показывает выданных", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: draftTest },
        [`GET ${assignmentsPath}`]: { body: { items: [assignmentItem], total: 1 } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);

    expect(await screen.findByText("Петров Иван")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Назначить" })).toBeDisabled();
    expect(screen.getByText(/Назначить можно только опубликованный тест/)).toBeInTheDocument();
  });

  it("отменяет назначение после подтверждения", async () => {
    const user = userEvent.setup();
    seedUser();
    let items = [assignmentItem, secondAssignmentItem];
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${assignmentsPath}`]: () => ({ body: { items, total: items.length } }),
        [`DELETE /api/assignments/${assignmentItem.id}`]: () => {
          items = [secondAssignmentItem];
          return { status: 204 };
        },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);
    await screen.findByText("Петров Иван");

    await user.click(screen.getAllByRole("button", { name: "Отменить" })[0]);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Отменить назначение" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Петров Иван")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Сидоров Пётр")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
  });

  it("не отправляет отмену при отказе", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${assignmentsPath}`]: { body: { items: [assignmentItem], total: 1 } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);
    await screen.findByText("Петров Иван");

    await user.click(screen.getByRole("button", { name: "Отменить" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Отмена" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    expect(screen.getByText("Петров Иван")).toBeInTheDocument();
  });

  it("показывает текст сервера, если назначение уже отменено", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${assignmentsPath}`]: { body: { items: [assignmentItem], total: 1 } },
        [`DELETE /api/assignments/${assignmentItem.id}`]: {
          status: 404,
          body: { detail: "Назначение не найдено" },
        },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}/assignments`]);
    await screen.findByText("Петров Иван");

    await user.click(screen.getByRole("button", { name: "Отменить" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Отменить назначение" }),
    );

    expect(await screen.findByText("Назначение не найдено")).toBeInTheDocument();
  });
});
