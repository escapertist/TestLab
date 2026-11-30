import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";

import type { TestSummaryOut } from "../api/types";
import { publishedTestSummary, teacherUser, testSummary } from "../test/fixtures";
import { type MockCall, mockApi } from "../test/mockApi";
import { renderApp, seedUser } from "../test/renderApp";

const archivedSummary: TestSummaryOut = {
  ...publishedTestSummary,
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  title: "Архивный тест по лекции 1",
  status: "archived",
  created_at: "2026-11-10T08:00:00Z",
};

function testsRoute(items: TestSummaryOut[]) {
  return (call: MockCall) => {
    const params = new URL(call.url, "http://localhost").searchParams;
    const status = params.get("status");
    const filtered = status ? items.filter((item) => item.status === status) : items;
    const page = params.get("limit") === "1" ? filtered.slice(0, 1) : filtered;
    return { body: { items: page, total: filtered.length } };
  };
}

function lastParams(calls: MockCall[], limit: string): URLSearchParams {
  const call = [...calls].reverse().find((item) => item.url.includes(`limit=${limit}`));
  return new URL(call!.url, "http://localhost").searchParams;
}

describe("страница преподавателя со всеми тестами", () => {
  it("показывает вкладки со счётчиками и список всех тестов", async () => {
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/tests": testsRoute([testSummary, publishedTestSummary, archivedSummary]),
      },
    });

    const screen = renderApp(["/tests"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Тесты" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Все тесты (3)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Опубликованные (1)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Черновики (1)" })).toBeInTheDocument();
    expect(screen.getByText(testSummary.title)).toBeInTheDocument();
    expect(screen.getByText(publishedTestSummary.title)).toBeInTheDocument();
    expect(screen.getByText(archivedSummary.title)).toBeInTheDocument();
    expect(screen.getAllByText(`Тест по материалу «${testSummary.material_title}»`)).toHaveLength(3);
    expect(lastParams(calls, "20").get("status")).toBeNull();
    expect(screen.getByRole("link", { name: "Тесты" })).toBeInTheDocument();
  });

  it("переключает вкладку и запрашивает только её статус", async () => {
    const user = userEvent.setup();
    seedUser();
    const calls = mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/tests": testsRoute([testSummary, publishedTestSummary, archivedSummary]),
      },
    });

    const screen = renderApp(["/tests"]);
    await user.click(await screen.findByRole("tab", { name: /^Опубликованные/ }));

    expect(await screen.findByText(publishedTestSummary.title)).toBeInTheDocument();
    expect(screen.queryByText(testSummary.title)).not.toBeInTheDocument();
    expect(screen.queryByText(archivedSummary.title)).not.toBeInTheDocument();
    const params = lastParams(calls, "20");
    expect(params.get("status")).toBe("published");
    expect(params.get("offset")).toBe("0");
  });

  it("показывает пустое состояние выбранной вкладки", async () => {
    const user = userEvent.setup();
    seedUser();
    mockApi({
      routes: {
        "GET /api/auth/me": { body: teacherUser },
        "GET /api/tests": testsRoute([]),
      },
    });

    const screen = renderApp(["/tests"]);

    expect(await screen.findByText("Тестов пока нет")).toBeInTheDocument();
    await user.click(await screen.findByRole("tab", { name: /^Опубликованные/ }));
    expect(await screen.findByText("Опубликованных тестов нет")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Все тесты (0)" })).toBeInTheDocument();
  });

  it("показывает недостаток прав студенту", async () => {
    seedUser("student");
    mockApi({
      routes: {
        "GET /api/auth/me": { body: { ...teacherUser, role: "student", username: "student" } },
        "GET /api/tests": { status: 403, body: { detail: "Недостаточно прав" } },
      },
    });

    const screen = renderApp(["/tests"]);

    expect(await screen.findByRole("heading", { name: "Недостаточно прав" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Вернуться к материалам" })).toBeInTheDocument();
  });
});
