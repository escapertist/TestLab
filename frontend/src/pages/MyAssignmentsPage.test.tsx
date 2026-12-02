import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";

import {
  attemptDetail,
  continuedAssignment,
  gradedAssignment,
  myAssignment,
  myAssignmentList,
  myAssignmentsInFourStates,
  myAssignmentsInThreeStates,
  startedAttempt,
  studentUser,
  submittedAssignment,
  teacherUser,
} from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

describe("страница назначений студента", () => {
  it("показывает свои назначения", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentList },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Тесты" })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 2, name: myAssignmentList.items[0].test_title }),
    ).toBeInTheDocument();
    expect(screen.queryByText("опубликован")).not.toBeInTheDocument();
    expect(screen.getByText(/выдан /)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Тесты" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Материалы" })).not.toBeInTheDocument();
  });

  it("показывает пустое состояние", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByText("Назначений пока нет")).toBeInTheDocument();
  });

  it("показывает недостаток прав преподавателю", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/assignments/my": { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Материалы" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Тесты" })).toHaveAttribute("href", "/tests");
  });

  it("показывает действие по состоянию попытки", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentsInThreeStates },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByRole("heading", { level: 2, name: myAssignment.test_title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Начать" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Продолжить" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(submittedAssignment.test_title) })).toHaveAttribute(
      "href",
      `/results/${submittedAssignment.result_id}`,
    );
    expect(screen.queryByText("Просмотреть ответы")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: continuedAssignment.test_title })).toBeInTheDocument();
    expect(screen.queryByText(/следующем обновлении/)).not.toBeInTheDocument();
  });

  it("показывает оценку проверенного теста", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentsInFourStates },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByText("На проверке")).toBeInTheDocument();
    expect(screen.getByText("Оценка 1.5/2")).toBeInTheDocument();
    expect(screen.queryByText("Тест проверен")).not.toBeInTheDocument();
    expect(screen.getAllByText("Надо сделать")).toHaveLength(2);
    expect(
      screen.getByRole("heading", { level: 2, name: gradedAssignment.test_title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(gradedAssignment.test_title) })).toHaveAttribute(
      "href",
      `/results/${gradedAssignment.result_id}`,
    );
  });

  it("не показывает балл до проверки", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentsInThreeStates },
      },
    });

    const screen = renderApp(["/assignments"]);

    expect(await screen.findByText("На проверке")).toBeInTheDocument();
    expect(screen.queryByText(/Оценка/)).not.toBeInTheDocument();
  });

  it("начинает попытку и открывает её экран", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentList },
        [`POST /api/assignments/${myAssignment.id}/start`]: { status: 201, body: startedAttempt },
        [`GET /api/results/${startedAttempt.id}`]: { body: attemptDetail },
      },
    });

    const screen = renderApp(["/assignments"]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Начать" }));

    expect(await screen.findByRole("heading", { level: 1, name: attemptDetail.test_title })).toBeInTheDocument();
    expect(calls.some((call) => call.url === `/api/assignments/${myAssignment.id}/start`)).toBe(true);
  });

  it("открывает сданную попытку без вызова start", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentsInThreeStates },
        [`GET /api/results/${submittedAssignment.result_id}`]: { body: attemptDetail },
      },
    });

    const screen = renderApp(["/assignments"]);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("link", { name: new RegExp(submittedAssignment.test_title) }),
    );

    expect(await screen.findByRole("heading", { level: 1, name: attemptDetail.test_title })).toBeInTheDocument();
    expect(calls.some((call) => call.url.endsWith("/start"))).toBe(false);
  });

  it("показывает ответ сервера и обновляет список при 404", async () => {
    seedUser("student");
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: studentUser },
        "GET /api/assignments/my": { body: myAssignmentList },
        [`POST /api/assignments/${myAssignment.id}/start`]: {
          status: 404,
          body: { detail: "Назначение не найдено" },
        },
      },
    });

    const screen = renderApp(["/assignments"]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Начать" }));

    expect(await screen.findByText("Назначение не найдено")).toBeInTheDocument();
    const reads = calls.filter((call) => call.url === "/api/assignments/my");
    expect(reads.length).toBeGreaterThanOrEqual(2);
  });
});
