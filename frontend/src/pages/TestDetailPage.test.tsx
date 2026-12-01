import { waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { jsonBody, mockApi } from "../test/mockApi";
import {
  addedQuestion,
  closedQuestion,
  material,
  materialWithTest,
  openQuestion,
  questionDeleted,
  questionDeletedWithTest,
  teacherUser,
  testExample,
  testList,
} from "../test/fixtures";
import { renderApp, seedUser } from "../test/renderApp";

const testPath = `/api/tests/${testExample.id}`;
const materialPath = `/api/materials/${material.id}`;
const questionPath = (questionId: string) => `/api/questions/${questionId}`;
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

describe("вопросы черновика", () => {
  it("добавляет вопрос в конец списка", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`POST ${testPath}/questions`]: { status: 201, body: addedQuestion },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Добавить вопрос" }));
    const dialog = screen.getByRole("dialog", { name: "Новый вопрос" });
    await user.type(within(dialog).getByLabelText("Формулировка"), "Что такое транзакция?");
    await user.type(within(dialog).getByLabelText("Текст варианта 1"), "Набор операций");
    await user.type(within(dialog).getByLabelText("Текст варианта 2"), "Одна строка");
    await user.click(within(dialog).getByRole("button", { name: "Добавить" }));

    expect(await screen.findByText("Что такое транзакция?")).toBeInTheDocument();
    expect(screen.getByText("Вопрос 3")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("правит формулировку вопроса", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`PATCH ${questionPath(closedQuestion.id)}`]: {
          body: { ...closedQuestion, text: "Новая формулировка" },
        },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Изменить вопрос 1" }));
    const dialog = screen.getByRole("dialog", { name: "Правка вопроса" });
    await user.clear(within(dialog).getByLabelText("Формулировка"));
    await user.type(within(dialog).getByLabelText("Формулировка"), "Новая формулировка");
    await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText("Новая формулировка")).toBeInTheDocument();
    expect(screen.queryByText("Что такое первичный ключ?")).not.toBeInTheDocument();
  });

  it("не даёт добавить двадцать первый вопрос", async () => {
    seedUser();
    const manyQuestions = Array.from({ length: 20 }, (_, index) => ({
      ...closedQuestion,
      id: `00000000-0000-0000-0000-0000000000${index + 10}`,
      order_index: index + 1,
    }));
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: { ...testExample, questions: manyQuestions } },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByRole("button", { name: "Добавить вопрос" })).toBeDisabled();
    expect(screen.getByText(/больше добавить нельзя/)).toBeInTheDocument();
  });

  it("удаляет вопрос, оставляя соседей", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`DELETE ${questionPath(closedQuestion.id)}`]: { body: questionDeleted },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить вопрос 1" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление вопроса" });
    await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

    expect(screen.queryByText("Что такое первичный ключ?")).not.toBeInTheDocument();
    expect(screen.getByText(/INNER возвращает только совпадения/)).toBeInTheDocument();
    expect(calls.find((call) => call.method === "DELETE")!.url).toBe(questionPath(closedQuestion.id));
  });

  it("удаляет тест вместе с последним вопросом", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: { ...testExample, questions: [openQuestion] } },
        [`DELETE ${questionPath(openQuestion.id)}`]: { body: questionDeletedWithTest },
        [`GET ${materialPath}`]: { body: { ...material, test: null } },
        "GET /api/tests": { body: testList },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить вопрос 1" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление вопроса" });
    expect(within(dialog).getByText(/тест будет удалён вместе с ним/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Удалить тест" }));

    expect(await screen.findByRole("heading", { level: 1, name: material.title })).toBeInTheDocument();
    expect(calls.find((call) => call.method === "DELETE")!.url).toBe(
      `${questionPath(openQuestion.id)}?cascade=true`,
    );
  });

  it("не отправляет удаление вопроса при отказе", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить вопрос 2" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление вопроса" });
    await user.click(within(dialog).getByRole("button", { name: "Отмена" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("показывает конфликт при удалении вопроса и перезапрашивает карточку", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
        [`DELETE ${questionPath(closedQuestion.id)}`]: {
          status: 409,
          body: { detail: "Действие доступно только для черновика" },
        },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);
    await user.click(await screen.findByRole("button", { name: "Удалить вопрос 1" }));
    const dialog = screen.getByRole("dialog", { name: "Удаление вопроса" });
    await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

    expect(await screen.findByText("Действие доступно только для черновика")).toBeInTheDocument();
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "GET" && call.url === testPath)).toHaveLength(2);
    });
  });

  it("не показывает действий над вопросами у опубликованного теста", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByText("Что такое первичный ключ?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Изменить вопрос/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Удалить вопрос/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить вопрос" })).not.toBeInTheDocument();
  });

  it("не показывает действий над вопросами у архивного теста", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: archivedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByText("Что такое первичный ключ?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Изменить вопрос/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить вопрос" })).not.toBeInTheDocument();
  });

  it("показывает ссылку на назначения у черновика", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: testExample },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    const link = await screen.findByRole("link", { name: "Назначения" });
    expect(link).toHaveAttribute("href", `/tests/${testExample.id}/assignments`);
  });

  it("показывает ссылку на назначения у опубликованного теста", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    expect(await screen.findByRole("link", { name: "Назначения" })).toBeInTheDocument();
  });

  it("ведёт в проверку работ этого теста", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${testPath}`]: { body: publishedTest },
      },
    });

    const screen = renderApp([`/tests/${testExample.id}`]);

    const link = await screen.findByRole("link", { name: "Проверить работы" });
    expect(link).toHaveAttribute("href", `/grading?test_id=${testExample.id}`);
  });
});
