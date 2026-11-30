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
    // Вся карточка — одна ссылка, поэтому её имя включает название теста.
    expect(screen.getByRole("link", { name: new RegExp(testSummary.title) })).toHaveAttribute(
      "href",
      `/tests/${testSummary.id}`,
    );
  });

  it("кликабельна целиком: ссылка охватывает содержимое карточки", () => {
    render(
      <MemoryRouter>
        <ul>
          <TestSummaryCard test={testSummary} showMaterial />
        </ul>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: new RegExp(testSummary.title) });
    expect(link).toContainElement(screen.getByText(testSummary.title));
    expect(link).toContainElement(screen.getByText(`Тест по материалу «${testSummary.material_title}»`));
    expect(link).toContainElement(screen.getByText("черновик"));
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
