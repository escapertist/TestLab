import { describe, expect, it, vi } from "vitest";

import { getToken, saveSession } from "../auth/storage";
import { teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { ApiError, parseErrorBody, request, setUnauthorizedHandler } from "./http";

describe("http", () => {
  it("передаёт Bearer из сохранённой сессии", async () => {
    saveSession("token-1", teacherUser);
    const calls = mockApi({ routes: { "GET /api/auth/me": { body: teacherUser } } });

    await request("/auth/me");

    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("Authorization")).toBe("Bearer token-1");
  });

  it("превращает детали ответа в ApiError", async () => {
    mockApi({ routes: { "GET /api/materials": { status: 409, body: { detail: "Тест уже есть" } } } });

    await expect(request("/materials")).rejects.toMatchObject({
      status: 409,
      detail: "Тест уже есть",
    });
  });

  it("разбирает 422 в ошибки полей", () => {
    const error = parseErrorBody(422, {
      detail: [{ loc: ["body", "username"], msg: "Введите логин" }],
    });

    expect(error.fields).toEqual({ username: "Введите логин" });
    expect(error.detail).toContain("Введите логин");
  });

  it("не падает без detail", async () => {
    mockApi({ routes: { "GET /api/materials": { status: 500, body: {} } } });

    await expect(request("/materials")).rejects.toMatchObject({
      status: 500,
      detail: "",
    });
  });

  it("на 401 очищает сессию и вызывает обработчик", async () => {
    saveSession("token-1", teacherUser);
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockApi({ routes: { "GET /api/auth/me": { status: 401, body: { detail: "Нет доступа" } } } });

    await expect(request("/auth/me")).rejects.toBeInstanceOf(ApiError);

    expect(getToken()).toBeNull();
    expect(handler).toHaveBeenCalledOnce();
    setUnauthorizedHandler(null);
  });

  it("переводит сетевую ошибку в статус 0", async () => {
    mockApi({ routes: {} });

    await expect(request("/auth/me")).rejects.toMatchObject({ status: 0 });
  });
});
