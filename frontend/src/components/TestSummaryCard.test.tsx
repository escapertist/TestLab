import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { testExample, testSummary } from "../test/fixtures";
import { TestSummaryCard } from "./TestSummaryCard";

describe("TestSummaryCard", () => {
  it("показывает название, статус, дату и переход в карточку", () => {
    render(
      <MemoryRouter>
        <ul>
          <TestSummaryCard test={testSummary} />
        </ul>
      </MemoryRouter>,
    );

    expect(screen.getByText(testSummary.title)).toBeInTheDocument();
    expect(screen.getByText("черновик")).toBeInTheDocument();
    expect(screen.getByText(/создан/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Открыть" })).toHaveAttribute("href", `/tests/${testSummary.id}`);
  });

  it("не показывает вопросы теста", () => {
    render(
      <MemoryRouter>
        <ul>
          <TestSummaryCard test={testSummary} />
        </ul>
      </MemoryRouter>,
    );

    for (const question of testExample.questions) {
      expect(screen.queryByText(question.text)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Эталонный ответ/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("верный вариант")).not.toBeInTheDocument();
  });
});
