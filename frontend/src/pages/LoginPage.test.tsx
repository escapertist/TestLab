import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";

import { getToken } from "../auth/storage";
import { loginResponse, material, teacherUser } from "../test/fixtures";
import { mockApi } from "../test/mockApi";
import { renderApp } from "../test/renderApp";

describe("страница входа", () => {
  it("успешный вход сохраняет сессию и открывает материалы", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "POST /api/auth/login": { body: loginResponse },
        "GET /api/materials": { body: { items: [material], total: 1 } },
      },
    });

    const screen = renderApp(["/login"]);
    await user.type(screen.getByLabelText("Логин"), "lidia");
    await user.type(screen.getByLabelText("Пароль"), "secret123");
    await user.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByRole("heading", { name: "Материалы" })).toBeInTheDocument();
    expect(getToken()).toBe(teacherUser.id);
  });

  it("неверный пароль показывает сообщение сервера", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "POST /api/auth/login": { status: 401, body: { detail: "Неверный логин или пароль" } },
      },
    });

    const screen = renderApp(["/login"]);
    await user.type(screen.getByLabelText("Логин"), "lidia");
    await user.type(screen.getByLabelText("Пароль"), "wrong");
    await user.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByText("Неверный логин или пароль")).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it("показывает 422 рядом с полем регистрации", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "POST /api/auth/register": {
          status: 422,
          body: { detail: [{ loc: ["body", "username"], msg: "Слишком короткий логин" }] },
        },
      },
    });

    const screen = renderApp(["/register"]);
    await user.type(screen.getByLabelText("Логин"), "ab");
    await user.type(screen.getByLabelText("Пароль"), "secret123");
    await user.type(screen.getByLabelText("Имя и фамилия"), "Лидия");
    await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }));

    const messages = await screen.findAllByText("Слишком короткий логин");
    expect(messages.length).toBeGreaterThan(0);
  });

  it("показывает текст 400 при занятом username", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "POST /api/auth/register": {
          status: 400,
          body: { detail: "Пользователь с таким username уже существует" },
        },
      },
    });

    const screen = renderApp(["/register"]);
    await user.type(screen.getByLabelText("Логин"), "lidia");
    await user.type(screen.getByLabelText("Пароль"), "secret123");
    await user.type(screen.getByLabelText("Имя и фамилия"), "Лидия");
    await user.click(screen.getByRole("button", { name: "Зарегистрироваться" }));

    expect(await screen.findByText("Пользователь с таким username уже существует")).toBeInTheDocument();
  });
});
