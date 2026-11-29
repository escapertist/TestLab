import { describe, expect, it } from "vitest";

import { teacherUser } from "../test/fixtures";
import { clearSession, getStoredUser, getToken, saveSession } from "./storage";

describe("хранилище сессии", () => {
  it("сохраняет токен и профиль", () => {
    saveSession("token-1", teacherUser);

    expect(getToken()).toBe("token-1");
    expect(getStoredUser()).toEqual(teacherUser);
  });

  it("очистка удаляет оба ключа", () => {
    saveSession("token-1", teacherUser);

    clearSession();

    expect(getToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });

  it("битый профиль не ломает чтение", () => {
    localStorage.setItem("testlab.user", "{not json");

    expect(getStoredUser()).toBeNull();
  });
});
