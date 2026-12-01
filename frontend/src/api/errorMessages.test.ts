import { describe, expect, it } from "vitest";

import { ApiError } from "./http";
import { describeError } from "./errorMessages";

describe("describeError", () => {
  const cases: Array<[number, string]> = [
    [400, "Запрос отклонён"],
    [401, "Требуется вход"],
    [403, "Недостаточно прав"],
    [404, "Не найдено"],
    [409, "Конфликт"],
    [413, "Файл слишком большой"],
    [422, "Проверьте поля"],
    [500, "Ошибка сервера"],
    [502, "Модель недоступна"],
    [503, "Сервис недоступен"],
    [0, "Нет связи"],
  ];

  it.each(cases)("подставляет заголовок для %i", (status, title) => {
    const view = describeError(new ApiError(status, ""));
    expect(view.title).toBe(title);
    expect(view.message.length).toBeGreaterThan(0);
  });

  it("перекрывает сообщение текстом сервера", () => {
    const view = describeError(new ApiError(409, "У материала уже есть тест"));
    expect(view.message).toBe("У материала уже есть тест");
  });

  it("переносит ошибки полей", () => {
    const view = describeError(new ApiError(422, "Проверьте поля", { username: "Введите логин" }));
    expect(view.fields).toEqual({ username: "Введите логин" });
  });

  it("для неизвестной ошибки даёт общее сообщение и повтор", () => {
    const view = describeError(new Error("boom"));
    expect(view.title).toBe("Ошибка");
    expect(view.canRetry).toBe(true);
    expect(view.fields).toEqual({});
  });
});
