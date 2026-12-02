import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { AssignmentStatusBadge } from "./AssignmentStatusBadge";

describe("бейдж состояния назначения", () => {
  it("показывает «Надо сделать» без попытки", () => {
    render(<AssignmentStatusBadge status={null} finalScore={null} maxScore={2} />);

    expect(screen.getByText("Надо сделать")).toBeInTheDocument();
  });

  it("показывает «Надо сделать» для начатой попытки", () => {
    render(<AssignmentStatusBadge status="in_progress" finalScore={null} maxScore={2} />);

    expect(screen.getByText("Надо сделать")).toBeInTheDocument();
  });

  it("показывает «На проверке» для сданной попытки", () => {
    render(<AssignmentStatusBadge status="auto_checked" finalScore={null} maxScore={2} />);

    expect(screen.getByText("На проверке")).toBeInTheDocument();
  });

  it("показывает оценку вместо статуса для проверенной попытки", () => {
    render(<AssignmentStatusBadge status="graded" finalScore={1.5} maxScore={2} />);

    expect(screen.getByText("Оценка 1.5/2")).toBeInTheDocument();
    expect(screen.queryByText("Тест проверен")).not.toBeInTheDocument();
  });
});
