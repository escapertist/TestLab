import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { jsonBody, mockApi } from "../test/mockApi";
import {
  material,
  materialWithTest,
  materialWithoutTest,
  teacherUser,
  testExample,
} from "../test/fixtures";
import { renderApp, seedUser } from "../test/renderApp";

const materialPath = `/api/materials/${material.id}`;
const generatePath = `/api/materials/${material.id}/tests`;

describe("карточка материала", () => {
  it("показывает тест с вопросами", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByText(testExample.title)).toBeInTheDocument();
    expect(screen.getByText("Что такое первичный ключ?")).toBeInTheDocument();
    expect(screen.getByText("Объясните разницу между INNER и LEFT JOIN")).toBeInTheDocument();
    expect(screen.getByLabelText("верный вариант")).toBeInTheDocument();
    expect(screen.getByText(/INNER возвращает только совпадения/)).toBeInTheDocument();
    expect(screen.getByText("черновик")).toBeInTheDocument();
  });

  it("сообщает об отсутствующем материале", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { status: 404, body: { detail: "Материал не найден" } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByText("Материал не найден")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Вернуться к материалам/ })).toBeInTheDocument();
  });

  it("открывает форму генерации и показывает созданный тест", async () => {
    const user = userEvent.setup();
    seedUser();
    let materialCalls = 0;
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: () => {
          materialCalls += 1;
          return { body: materialCalls === 1 ? materialWithoutTest : materialWithTest };
        },
        [`POST ${generatePath}`]: { status: 201, body: testExample },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    const dialog = await screen.findByRole("dialog", { name: "Генерация теста" });
    expect(within(dialog).getByLabelText("Закрытых")).toHaveValue(5);
    expect(within(dialog).getByLabelText("Открытых")).toHaveValue(2);
    expect(within(dialog).getByLabelText("Вариантов")).toHaveValue(4);

    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    expect(await screen.findByText(testExample.title)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const post = calls.find((call) => call.method === "POST");
    expect(jsonBody(post!)).toEqual({
      title: null,
      closed_count: 5,
      open_count: 2,
      options_count: 4,
    });
  });

  it("при 409 сообщает, что тест уже создан, и обновляет карточку", async () => {
    const user = userEvent.setup();
    seedUser();
    let materialCalls = 0;
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: () => {
          materialCalls += 1;
          return { body: materialCalls === 1 ? materialWithoutTest : materialWithTest };
        },
        [`POST ${generatePath}`]: { status: 409, body: { detail: "У материала уже есть тест" } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    const dialog = await screen.findByRole("dialog", { name: "Генерация теста" });
    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    expect(await screen.findByText("Тест уже создан")).toBeInTheDocument();
    expect(await screen.findByText(testExample.title)).toBeInTheDocument();
  });

  it("при 502 оставляет форму открытой", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithoutTest },
        [`POST ${generatePath}`]: { status: 502, body: { detail: "GigaChat недоступен" } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    const dialog = await screen.findByRole("dialog", { name: "Генерация теста" });
    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    expect(await screen.findByText("GigaChat недоступен")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Сгенерировать" })).toBeEnabled();
  });

  it("показывает ошибку состава при 422", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithoutTest },
        [`POST ${generatePath}`]: {
          status: 422,
          body: { detail: [{ loc: ["body", "closed_count"], msg: "Вне диапазона" }] },
        },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    const dialog = await screen.findByRole("dialog", { name: "Генерация теста" });
    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    const messages = await screen.findAllByText("Вне диапазона");
    expect(messages.length).toBeGreaterThan(0);
  });

  it("скачивает PDF с авторизацией и именем файла", async () => {
    const user = userEvent.setup();
    seedUser();
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        [`GET ${materialPath}/file`]: { blob: new Blob(["%PDF-1.4"]) },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    await user.click(await screen.findByRole("button", { name: "Скачать PDF" }));

    expect(downloadName).toBe(material.filename);
    const fileCall = calls.find((call) => call.url.endsWith("/file"));
    expect(new Headers(fileCall?.init.headers).get("Authorization")).toBe(`Bearer ${teacherUser.id}`);
  });

  it("удаляет материал и возвращает к списку", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/materials": { body: { items: [], total: 0 } },
        [`DELETE ${materialPath}`]: { status: 204 },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Удалить" }));

    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
  });
});
