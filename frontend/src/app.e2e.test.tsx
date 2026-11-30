import { waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AssignmentOut, CheckItemRequest, MaterialOut } from "./api/types";
import {
  assignmentItem,
  loginResponse,
  material,
  secondAssignmentItem,
  studentList,
  teacherUser,
  testExample,
  testSummary,
} from "./test/fixtures";
import { jsonBody, mockApi } from "./test/mockApi";
import { renderApp, seedUser } from "./test/renderApp";

describe("сценарий преподавателя целиком", () => {
  it("регистрация → вход → загрузка → генерация → скачивание → проверка → удаление → выход", async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, "error");
    let materials: MaterialOut[] = [];
    let generated = false;
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });

    mockApi({
      routes: {
        "POST /api/auth/register": { status: 201, body: teacherUser },
        "POST /api/auth/login": { body: loginResponse },
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/materials": () => ({ body: { items: materials, total: materials.length } }),
        "POST /api/materials": () => {
          materials = [material];
          return { status: 201, body: material };
        },
        [`GET /api/materials/${material.id}`]: () => ({
          body: { ...material, test: generated ? testExample : null },
        }),
        [`POST /api/materials/${material.id}/tests`]: () => {
          generated = true;
          return { status: 201, body: testExample };
        },
        "GET /api/tests": () => ({
          body: { items: generated ? [testSummary] : [], total: generated ? 1 : 0 },
        }),
        [`GET /api/tests/${testExample.id}`]: { body: testExample },
        [`GET /api/materials/${material.id}/file`]: { blob: new Blob(["%PDF-1.4"]) },
        [`DELETE /api/materials/${material.id}`]: () => {
          materials = [];
          return { status: 204 };
        },
        "POST /api/answers/check": (call) => {
          const body = jsonBody<{ answers: CheckItemRequest[] }>(call);
          return { body: { answers: body.answers.map((item) => ({ ...item, is_correct: true })) } };
        },
      },
    });

    const screen = renderApp(["/login"]);

    await user.click(await screen.findByRole("link", { name: "Зарегистрироваться" }));
    await user.type(screen.getByLabelText("Логин"), "lidia");
    await user.type(screen.getByLabelText("Пароль"), "secret123");
    await user.type(screen.getByLabelText("Имя и фамилия"), "Лидия");
    await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
    expect(await screen.findByText("Материалов пока нет")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Загрузить PDF" })[0]);
    await user.type(screen.getByLabelText("Название материала"), material.title);
    await user.upload(
      screen.getByLabelText("PDF-файл"),
      new File(["%PDF-1.4"], material.filename, { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Загрузить" }));
    await user.click(await screen.findByRole("link", { name: material.title }));

    await user.click(await screen.findByRole("button", { name: "Добавить тест" }));
    const generation = screen.getByRole("dialog", { name: "Генерация теста" });
    await user.click(within(generation).getByRole("button", { name: "Сгенерировать" }));
    expect(await screen.findByText(testExample.title)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Скачать PDF" }));
    expect(downloadName).toBe(material.filename);

    await user.click(screen.getByRole("link", { name: "Открыть" }));
    expect(await screen.findByText("Что такое первичный ключ?")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Проверка ответов" }));
    await user.type(screen.getByLabelText("Вопрос"), "Что такое первичный ключ?");
    await user.type(screen.getByLabelText("Эталонный ответ"), "Уникальный идентификатор строки");
    await user.click(screen.getByRole("button", { name: "Проверить ответы" }));
    expect(await screen.findByText("верно")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Материалы" }));
    await user.click(await screen.findByRole("button", { name: "Удалить" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Удалить" }));
    expect(await screen.findByText("Материалов пока нет")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Выйти" }));
    expect(await screen.findByRole("heading", { name: "Вход в TestLab" })).toBeInTheDocument();

    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe("сценарий назначения теста", () => {
  it("преподаватель назначает тест двум студентам и отменяет одного", async () => {
    const user = userEvent.setup();
    seedUser();
    const publishedTest = { ...testExample, status: "published" as const };
    const testPath = `/api/tests/${testExample.id}`;
    let assignments: AssignmentOut[] = [];

    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
        [`GET ${testPath}/assignments`]: () => ({
          body: { items: assignments, total: assignments.length },
        }),
        [`POST ${testPath}/assignments`]: () => {
          assignments = [assignmentItem, secondAssignmentItem];
          return { status: 201, body: { items: assignments, total: assignments.length } };
        },
        [`DELETE /api/assignments/${assignmentItem.id}`]: () => {
          assignments = [secondAssignmentItem];
          return { status: 204 };
        },
        "GET /api/users": { body: studentList },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("link", { name: "Назначения" }));

    expect(await screen.findByText("Тест ещё никому не назначен")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Назначить" })[0]);
    const assignDialog = await screen.findByRole("dialog", { name: "Назначение теста" });
    await user.click(within(assignDialog).getByRole("checkbox", { name: /Петров Иван/ }));
    await user.click(within(assignDialog).getByRole("checkbox", { name: /Сидоров Пётр/ }));
    await user.click(within(assignDialog).getByRole("button", { name: /Назначить \(2\)/ }));

    expect(await screen.findByText("Назначение создано")).toBeInTheDocument();
    expect(await screen.findByText("Петров Иван")).toBeInTheDocument();
    expect(screen.getByText("Сидоров Пётр")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Отменить" })[0]);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Отменить назначение" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Петров Иван")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Сидоров Пётр")).toBeInTheDocument();
  });
});
