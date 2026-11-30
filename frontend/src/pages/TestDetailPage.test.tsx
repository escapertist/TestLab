import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { jsonBody, mockApi } from "../test/mockApi";
import { material, materialWithTest, teacherUser, testExample, testList } from "../test/fixtures";
import { renderApp, seedUser } from "../test/renderApp";

const testPath = `/api/tests/${testExample.id}`;
const materialPath = `/api/materials/${material.id}`;
const publishedTest = { ...testExample, status: "published" as const };
const archivedTest = { ...testExample, status: "archived" as const };

describe("карточка теста", () => {
  it("переименовывает черновик", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`PATCH ${testPath}`]: (call) => ({
          body: { ...testExample, title: jsonBody<{ title: string }>(call).title },
        }),
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Переименовать" }));

    const input = screen.getByLabelText("Название теста");
    expect(input).toHaveValue(testExample.title);

    await user.clear(input);
    await user.type(input, "Новое название");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Новое название" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Название теста")).not.toBeInTheDocument();
    expect(jsonBody(calls.find((call) => call.method === "PATCH")!)).toEqual({ title: "Новое название" });
  });

  it("не даёт сохранить пустое название", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Переименовать" }));
    await user.clear(screen.getByLabelText("Название теста"));

    expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();
  });

  it("публикует черновик и меняет набор действий", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`POST ${testPath}/publish`]: { body: publishedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Опубликовать" }));

    expect(await screen.findByText("опубликован")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "В архив" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Опубликовать" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Переименовать" })).not.toBeInTheDocument();
  });

  it("архивирует опубликованный тест", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`POST ${testPath}/archive`]: { body: archivedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "В архив" }));

    expect(await screen.findByText("архив")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Восстановить" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "В архив" })).not.toBeInTheDocument();
  });

  it("восстанавливает тест из архива", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: archivedTest },
        [`POST ${testPath}/restore`]: { body: testExample },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Восстановить" }));

    expect(await screen.findByText("черновик")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Опубликовать" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Восстановить" })).not.toBeInTheDocument();
  });

  it("показывает сообщение сервера при 409", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`POST ${testPath}/publish`]: {
          status: 409,
          body: { detail: "Действие доступно только для черновика" },
        },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Опубликовать" }));

    expect(await screen.findByText("Действие доступно только для черновика")).toBeInTheDocument();
  });

  it("удаляет тест с подтверждением и возвращает к материалу", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`DELETE ${testPath}`]: { status: 204 },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": { body: testList },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление теста" });
    await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

    expect(await screen.findByRole("heading", { level: 1, name: material.title })).toBeInTheDocument();
  });

  it("не отправляет удаление, если диалог закрыт", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление теста" });
    await user.click(within(dialog).getByRole("button", { name: "Отмена" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("сообщает об отсутствующем тесте", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { status: 404, body: { detail: "Тест не найден" } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByText("Тест не найден")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Вернуться к материалам/ })).toBeInTheDocument();
  });

  it("сообщает о недостатке прав", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { status: 403, body: { detail: "Доступ только для преподавателя" } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByText("Недостаточно прав")).toBeInTheDocument();
  });
});
