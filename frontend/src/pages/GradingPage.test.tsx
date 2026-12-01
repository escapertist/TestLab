import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { gradedTeacherResult, teacherResult, teacherResultList, teacherUser, testExample } from "../test/fixtures";
import { mockApi, type MockCall } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const resultsPath = "/api/results";

describe("страница проверки работ", () => {
  it("по умолчанию показывает работы, ждущие проверки", async () => {
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: teacherResultList },
      },
    });

    const screen = renderApp(["/grading"]);

    expect(await screen.findByRole("heading", { name: "Проверка работ" })).toBeInTheDocument();
    expect(await screen.findByText("Петров Иван")).toBeInTheDocument();
    expect(screen.getByText("ждёт проверки")).toBeInTheDocument();
    expect(screen.getByText(/автооценка: 1/)).toBeInTheDocument();
    expect(calls.find((call) => call.url.startsWith(resultsPath))?.url).toContain(
      "status=auto_checked",
    );
  });

  it("переключает вкладку статуса", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: { items: [gradedTeacherResult], total: 1 } },
      },
    });

    const screen = renderApp(["/grading"]);
    await screen.findByText("Петров Иван");

    await user.click(screen.getByRole("tab", { name: /Оценено/ }));

    await waitFor(() => {
      expect(calls.at(-1)?.url).toContain("status=graded");
    });
  });

  it("листает страницы списка", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: { items: [teacherResult], total: 25 } },
      },
    });

    const screen = renderApp(["/grading"]);
    await screen.findByText("Петров Иван");

    await user.click(screen.getByRole("button", { name: "Вперёд" }));

    await waitFor(() => {
      expect(calls.at(-1)?.url).toContain("offset=20");
    });
  });

  it("фильтрует по тесту из адреса", async () => {
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: teacherResultList },
      },
    });

    const screen = renderApp([`/grading?test_id=${testExample.id}`]);

    expect(
      await screen.findByRole("heading", { name: `Проверка работ: «${testExample.title}»` }),
    ).toBeInTheDocument();
    expect(calls.find((call) => call.url.startsWith(resultsPath))?.url).toContain(
      `test_id=${testExample.id}`,
    );
    expect(screen.getByRole("link", { name: "← К тесту" })).toHaveAttribute(
      "href",
      `/tests/${testExample.id}`,
    );
  });

  it("предлагает вкладку «Все», когда проверять нечего", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: { items: [], total: 0 } },
      },
    });

    const screen = renderApp(["/grading"]);

    expect(await screen.findByText("Работ для проверки нет")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Показать все" }));

    expect(await screen.findByText("Работ пока нет")).toBeInTheDocument();
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("limit=20") && !call.url.includes("status="))).toBe(
        true,
      );
    });
  });

  it("показывает счётчики во вкладках", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: (call: MockCall) => {
          const status = new URL(call.url, "http://localhost").searchParams.get("status");
          const total = status === "auto_checked" ? 2 : status === "graded" ? 1 : 3;
          return { body: { items: [teacherResult], total } };
        },
      },
    });

    const screen = renderApp(["/grading"]);

    expect(await screen.findByRole("tab", { name: "Ждут проверки (2)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Оценено (1)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Все (3)" })).toBeInTheDocument();
  });

  it("показывает недостаток прав", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp(["/grading"]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
  });

  it("ведёт на проверку выбранной работы", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { body: teacherResultList },
      },
    });

    const screen = renderApp(["/grading"]);
    await screen.findByText("Петров Иван");

    expect(
      screen.getByRole("link", { name: `Проверить работу: ${teacherResult.student.full_name}` }),
    ).toHaveAttribute("href", `/results/${teacherResult.id}/review`);
  });

  it("показывает ошибку с повтором", async () => {
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        [`GET ${resultsPath}`]: { status: 500, body: { detail: "" } },
      },
    });

    const screen = renderApp(["/grading"]);

    expect(await screen.findByText("Ошибка сервера")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });
});
