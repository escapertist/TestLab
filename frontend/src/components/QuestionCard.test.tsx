import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { closedQuestion, openQuestion } from "../test/fixtures";
import { QuestionCard } from "./QuestionCard";

describe("QuestionCard", () => {
  it("показывает закрытый вопрос с отметкой верного варианта", () => {
    render(
      <ol>
        <QuestionCard question={closedQuestion} index={0} />
      </ol>,
    );

    expect(screen.getByText("Вопрос 1")).toBeInTheDocument();
    expect(screen.getByText("закрытый")).toBeInTheDocument();
    expect(screen.getByText("Уникальный идентификатор строки")).toBeInTheDocument();
    expect(screen.getByLabelText("верный вариант")).toBeInTheDocument();
  });

  it("показывает эталонный ответ открытого вопроса", () => {
    render(
      <ol>
        <QuestionCard question={openQuestion} index={1} />
      </ol>,
    );

    expect(screen.getByText("Вопрос 2")).toBeInTheDocument();
    expect(screen.getByText("открытый")).toBeInTheDocument();
    expect(screen.getByText(/INNER возвращает только совпадения/)).toBeInTheDocument();
  });

  it("не показывает действий без обработчиков", () => {
    render(
      <ol>
        <QuestionCard question={closedQuestion} index={0} />
      </ol>,
    );

    expect(screen.queryByRole("button", { name: /Изменить/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Удалить/ })).not.toBeInTheDocument();
  });

  it("вызывает обработчики действий", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <ol>
        <QuestionCard question={openQuestion} index={1} onEdit={onEdit} onDelete={onDelete} />
      </ol>,
    );

    await user.click(screen.getByRole("button", { name: "Изменить вопрос 2" }));
    await user.click(screen.getByRole("button", { name: "Удалить вопрос 2" }));

    expect(onEdit).toHaveBeenCalledWith(openQuestion);
    expect(onDelete).toHaveBeenCalledWith(openQuestion);
  });
});
