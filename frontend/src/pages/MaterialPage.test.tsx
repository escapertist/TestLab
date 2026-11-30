import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { jsonBody, mockApi } from "../test/mockApi";
import {
  material,
  materialWithTest,
  materialWithoutTest,
  publishedTestSummary,
  teacherUser,
  testExample,
  testList,
  testSummary,
} from "../test/fixtures";
import { renderApp, seedUser } from "../test/renderApp";

const materialPath = `/api/materials/${material.id}`;
const generatePath = `/api/materials/${material.id}/tests`;

const archivedSummary = {
  ...publishedTestSummary,
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  title: "Архивный тест по лекции 1",
  status: "archived" as const,
};

function statusOf(call: { url: string }): string | null {
  return new URL(call.url, "http://localhost").searchParams.get("status");
}

function offsetOf(call: { url: string }): string | null {
  return new URL(call.url, "http://localhost").searchParams.get("offset");
}

describe("карточка материала", () => {
  it("предлагает создать тест, когда тестов нет, и не показывает вопросы", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithoutTest },
        "GET /api/tests": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByText("Тестов пока нет")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Тесты" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Все тесты (0)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Черновики (0)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Добавить тест" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Создать тест" })).toBeInTheDocument();
    expect(screen.queryByText("Что такое первичный ключ?")).not.toBeInTheDocument();
    expect(screen.queryByText(/Эталонный ответ/)).not.toBeInTheDocument();
  });

  it("показывает сводки тестов со счётчиками на вкладках", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": { body: testList },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByRole("heading", { name: "Тесты" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Черновики (2)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Опубликованные (2)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Архив (2)" })).toBeInTheDocument();
    expect(screen.getByText(testSummary.title)).toBeInTheDocument();
    expect(screen.getByText(publishedTestSummary.title)).toBeInTheDocument();
    expect(screen.getByText("черновик")).toBeInTheDocument();
    expect(screen.getByText("опубликован")).toBeInTheDocument();
    const testLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/tests/"));
    expect(testLinks.map((link) => link.getAttribute("href"))).toEqual([
      `/tests/${testSummary.id}`,
      `/tests/${publishedTestSummary.id}`,
    ]);
    expect(screen.queryByText("Что такое первичный ключ?")).not.toBeInTheDocument();
  });

  it("оставляет добавление теста доступным при существующих тестах", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": { body: testList },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    await user.click(await screen.findByRole("button", { name: "Добавить тест" }));

    expect(screen.getByRole("dialog", { name: "Генерация теста" })).toBeInTheDocument();
  });

  it("после генерации показывает новую сводку", async () => {
    const user = userEvent.setup();
    seedUser();
    let generated = false;
    const secondDraft = {
      ...testSummary,
      id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      title: "Тест по второй лекции",
    };
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": (call) => {
          const params = new URL(call.url, "http://localhost").searchParams;
          const status = params.get("status");
          const all = generated ? [secondDraft, testSummary] : [testSummary];
          const filtered = status ? all.filter((item) => item.status === status) : all;
          const page = params.get("limit") === "1" ? filtered.slice(0, 1) : filtered;
          return { body: { items: page, total: filtered.length } };
        },
        [`POST ${generatePath}`]: () => {
          generated = true;
          return { status: 201, body: testExample };
        },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    await user.click(await screen.findByRole("button", { name: "Добавить тест" }));
    const dialog = screen.getByRole("dialog", { name: "Генерация теста" });
    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    expect(await screen.findByText(secondDraft.title)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const post = calls.find((call) => call.method === "POST");
    expect(jsonBody(post!)).toEqual({
      title: null,
      closed_count: 5,
      open_count: 2,
      options_count: 4,
    });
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

  it("при 502 оставляет форму открытой", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithoutTest },
        "GET /api/tests": { body: { items: [], total: 0 } },
        [`POST ${generatePath}`]: { status: 502, body: { detail: "GigaChat недоступен" } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    await user.click(await screen.findByRole("button", { name: "Добавить тест" }));
    const dialog = screen.getByRole("dialog", { name: "Генерация теста" });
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
        "GET /api/tests": { body: { items: [], total: 0 } },
        [`POST ${generatePath}`]: {
          status: 422,
          body: { detail: [{ loc: ["body", "closed_count"], msg: "Вне диапазона" }] },
        },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    await user.click(await screen.findByRole("button", { name: "Добавить тест" }));
    const dialog = screen.getByRole("dialog", { name: "Генерация теста" });
    await user.click(within(dialog).getByRole("button", { name: "Сгенерировать" }));

    const messages = await screen.findAllByText("Вне диапазона");
    expect(messages.length).toBeGreaterThan(0);
  });

  it("показывает ошибку загрузки списка тестов, не скрывая материал", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": { status: 500, body: { detail: "Сбой базы" } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByText("Сбой базы")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: material.title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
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
        "GET /api/tests": { body: testList },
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
        "GET /api/tests": { body: testList },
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

  it("показывает все тесты материала на вкладке «Все тесты»", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": (call) => {
          const params = new URL(call.url, "http://localhost").searchParams;
          const status = params.get("status");
          const all = [testSummary, publishedTestSummary, archivedSummary];
          const filtered = status ? all.filter((item) => item.status === status) : all;
          const page = params.get("limit") === "1" ? filtered.slice(0, 1) : filtered;
          return { body: { items: page, total: filtered.length } };
        },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByRole("tab", { name: "Все тесты (3)" })).toBeInTheDocument();
    expect(screen.getByText(testSummary.title)).toBeInTheDocument();
    expect(screen.getByText(publishedTestSummary.title)).toBeInTheDocument();
    expect(screen.getByText(archivedSummary.title)).toBeInTheDocument();
    expect(screen.queryByText(/Тест по материалу/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^Опубликованные/ }));

    expect(await screen.findByText(publishedTestSummary.title)).toBeInTheDocument();
    expect(screen.queryByText(testSummary.title)).not.toBeInTheDocument();
    expect(screen.queryByText(archivedSummary.title)).not.toBeInTheDocument();
  });

  it("показывает архивные тесты только на вкладке архива", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": (call) =>
          statusOf(call) === "archived"
            ? { body: { items: [archivedSummary], total: 1 } }
            : { body: { items: [testSummary], total: 1 } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);

    expect(await screen.findByText(testSummary.title)).toBeInTheDocument();
    expect(screen.queryByText(archivedSummary.title)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Все тесты/ })).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("tab", { name: /^Архив/ }));

    expect(await screen.findByText(archivedSummary.title)).toBeInTheDocument();
    expect(screen.queryByText(testSummary.title)).not.toBeInTheDocument();
    const lastTestsCall = calls.filter((call) => call.url.includes("/api/tests")).at(-1);
    expect(statusOf(lastTestsCall!)).toBe("archived");
    expect(offsetOf(lastTestsCall!)).toBe("0");
  });

  it("показывает своё пустое состояние на каждой вкладке", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": (call) =>
          statusOf(call) === "published"
            ? { body: { items: [], total: 0 } }
            : { body: { items: [testSummary], total: 1 } },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    expect(await screen.findByText(testSummary.title)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^Опубликованные/ }));

    expect(await screen.findByText("Опубликованных тестов нет")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Черновики/ })).toBeInTheDocument();
  });

  it("сбрасывает страницу при смене вкладки", async () => {
    const user = userEvent.setup();
    seedUser();
    const manyTests = Array.from({ length: 20 }, (_, index) => ({
      ...testSummary,
      id: `00000000-0000-0000-0000-0000000000${String(index).padStart(2, "0")}`,
      title: `Тест номер ${index}`,
    }));
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${materialPath}`]: { body: materialWithTest },
        "GET /api/tests": (call) => {
          if (statusOf(call) === "archived") {
            return { body: { items: [], total: 0 } };
          }
          return { body: { items: manyTests, total: 25 } };
        },
      },
    });

    const screen = renderApp([`/materials/${material.id}`]);
    expect(await screen.findByText("Тест номер 0")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Вперёд" }));
    await screen.findByText(/Страница 2 из 2/);
    expect(calls.filter((call) => call.url.includes("/api/tests")).some((call) => offsetOf(call) === "20")).toBe(true);

    await user.click(screen.getByRole("tab", { name: /^Архив/ }));
    const archivedCall = calls.filter((call) => statusOf(call) === "archived").at(-1);
    expect(offsetOf(archivedCall!)).toBe("0");
  });
});
