import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TestCard } from "./TestCard";
import { testExample } from "../test/fixtures";

describe("TestCard", () => {
  it("показывает закрытый и открытый вопрос с ответами", () => {
    render(<TestCard test={testExample} />);

    expect(screen.getByText("Итоговый тест по лекции 3")).toBeInTheDocument();
    expect(screen.getByText("черновик")).toBeInTheDocument();
    expect(screen.getByText("Вопрос 1")).toBeInTheDocument();
    expect(screen.getByText("Вопрос 2")).toBeInTheDocument();
    expect(screen.getByText("Уникальный идентификатор строки")).toBeInTheDocument();
    expect(screen.getByLabelText("верный вариант")).toBeInTheDocument();
    expect(screen.getByText(/INNER возвращает только совпадения/)).toBeInTheDocument();
  });
});
