import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Pagination } from "./Pagination";

describe("Pagination", () => {
  it("по умолчанию подписан как список материалов", () => {
    render(<Pagination total={45} offset={0} limit={20} onChange={() => {}} />);

    expect(screen.getByText("Всего материалов: 45")).toBeInTheDocument();
  });

  it("принимает подпись блока тестов", () => {
    render(<Pagination total={3} offset={0} limit={20} label="Тестов" onChange={() => {}} />);

    expect(screen.getByText("Тестов: 3")).toBeInTheDocument();
  });
});
