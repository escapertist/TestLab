import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ResultStatusBadge } from "./ResultStatusBadge";

describe("бейдж статуса работы", () => {
  it("показывает несданную попытку", () => {
    render(<ResultStatusBadge status="in_progress" />);

    const badge = screen.getByText("в процессе");
    expect(badge).toHaveClass("bg-amber-100");
  });

  it("показывает работу, ждущую проверки", () => {
    render(<ResultStatusBadge status="auto_checked" />);

    const badge = screen.getByText("ждёт проверки");
    expect(badge).toHaveClass("bg-sky-100");
  });

  it("показывает оценённую работу", () => {
    render(<ResultStatusBadge status="graded" />);

    const badge = screen.getByText("оценено");
    expect(badge).toHaveClass("bg-emerald-100");
  });
});
