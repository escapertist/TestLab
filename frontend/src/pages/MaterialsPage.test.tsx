import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { material, myAssignmentList, studentUser, teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

function materialPage(offset: number, total = 25) {
  const items = Array.from({ length: Math.min(20, total - offset) }, (_, index) => ({
    ...material,
    id: `material-${offset + index}`,
    title: `Материал ${offset + index + 1}`,
  }));
  return { items, total };
}

describe("страница материалов", () => {
  it("показывает список материалов", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [material], total: 1 } },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("link", { name: `Открыть материал «${material.title}»` })).toBeInTheDocument();
    expect(screen.getByText(material.filename)).toBeInTheDocument();
    expect(screen.getByText("Всего материалов: 1")).toBeInTheDocument();
  });

  it("открывает карточку материала кликом по любой области карточки", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [material], total: 1 } },
        [`GET /api/materials/${material.id}`]: { body: { ...material, test: null } },
        "GET /api/tests": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/materials"]);
    const cardLink = await screen.findByRole("link", { name: `Открыть материал «${material.title}»` });

    // Ссылка наложена на карточку: клик в любом месте ведёт в карточку материала.
    expect(cardLink).toHaveClass("absolute", "inset-0");
    await user.click(cardLink);

    expect(await screen.findByRole("heading", { level: 1, name: material.title })).toBeInTheDocument();
    expect(calls.some((call) => call.url === `/api/materials/${material.id}`)).toBe(true);
  });

  it("не открывает карточку при нажатии на удаление", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [material], total: 1 } },
      },
    });

    const screen = renderApp(["/materials"]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(calls.some((call) => call.url === `/api/materials/${material.id}`)).toBe(false);
  });

  it("показывает пустое состояние", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByText("Материалов пока нет")).toBeInTheDocument();
  });

  it("показывает ошибку и повторяет запрос", async () => {
    const user = userEvent.setup();
    seedUser();
    let attempts = 0;
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": () => {
          attempts += 1;
          return attempts === 1
            ? { status: 500, body: { detail: "Сломалось" } }
            : { body: { items: [material], total: 1 } };
        },
      },
    });

    const screen = renderApp(["/materials"]);
    expect(await screen.findByText("Ошибка сервера")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("link", { name: `Открыть материал «${material.title}»` })).toBeInTheDocument();
  });

  it("перенаправляет студента на его назначения", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentList },
      },
    });

    const screen = renderApp(["/materials"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Тесты" })).toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/materials"))).toBe(false);
  });

  it("переключает страницы пагинации", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": (call) => {
          const offset = Number(new URL(call.url, "http://localhost").searchParams.get("offset") ?? 0);
          return { body: materialPage(offset) };
        },
      },
    });

    const screen = renderApp(["/materials"]);
    expect(await screen.findByText("Страница 1 из 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Вперёд" }));

    expect(await screen.findByText("Страница 2 из 2")).toBeInTheDocument();
    expect(calls.at(-1)?.url).toContain("offset=20");
    expect(screen.getByRole("button", { name: "Вперёд" })).toBeDisabled();
  });

  it("загружает PDF и обновляет список", async () => {
    const user = userEvent.setup();
    seedUser();
    let listCalls = 0;
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": () => {
          listCalls += 1;
          return { body: listCalls === 1 ? { items: [], total: 0 } : { items: [material], total: 1 } };
        },
        "POST /api/materials": { status: 201, body: material },
      },
    });

    const screen = renderApp(["/materials"]);
    await user.click(await screen.findByRole("button", { name: "Загрузить PDF" }));
    await user.type(screen.getByLabelText("Название материала"), "Лекция 3");
    await user.upload(
      screen.getByLabelText("PDF-файл"),
      new File(["%PDF-1.4"], "lecture3.pdf", { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Загрузить" }));

    expect(await screen.findByRole("link", { name: `Открыть материал «${material.title}»` })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const post = calls.find((call) => call.method === "POST");
    expect((post?.init.body as FormData).get("title")).toBe("Лекция 3");
  });

  it("оставляет форму открытой при 413", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [], total: 0 } },
        "POST /api/materials": { status: 413, body: { detail: "Файл больше лимита" } },
      },
    });

    const screen = renderApp(["/materials"]);
    await user.click(await screen.findByRole("button", { name: "Загрузить PDF" }));
    await user.type(screen.getByLabelText("Название материала"), "Большой файл");
    await user.upload(
      screen.getByLabelText("PDF-файл"),
      new File(["%PDF"], "big.pdf", { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Загрузить" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Файл слишком большой")).toBeInTheDocument();
    expect(screen.getByLabelText("Название материала")).toHaveValue("Большой файл");
  });

  it("удаляет материал после подтверждения", async () => {
    const user = userEvent.setup();
    seedUser();
    let deleted = false;
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": () => ({
          body: deleted ? { items: [], total: 0 } : { items: [material], total: 1 },
        }),
        [`DELETE /api/materials/${material.id}`]: () => {
          deleted = true;
          return { status: 204 };
        },
      },
    });

    const screen = renderApp(["/materials"]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

    expect(await screen.findByText("Материалов пока нет")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
  });

  it("не удаляет материал при отмене", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": { body: { items: [material], total: 1 } },
      },
    });

    const screen = renderApp(["/materials"]);
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Отмена" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });
});
