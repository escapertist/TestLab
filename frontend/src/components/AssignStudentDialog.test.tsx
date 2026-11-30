import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { secondAssignmentItem, secondStudent, studentList, studentSummary } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { AssignStudentDialog } from "./AssignStudentDialog";

const assignPath = "/api/tests/t1/assignments";

function renderDialog(assignedIds: string[] = []) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onClose = vi.fn();
  const onAssigned = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <AssignStudentDialog
        testId="t1"
        assignedIds={new Set(assignedIds)}
        onClose={onClose}
        onAssigned={onAssigned}
      />
    </QueryClientProvider>,
  );
  return { onClose, onAssigned };
}

describe("AssignStudentDialog", () => {
  it("отправляет выбранных студентов пачкой", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      routes: {
        "GET /api/users": { body: studentList },
        [`POST ${assignPath}`]: {
          status: 201,
          body: { items: [secondAssignmentItem], total: 2 },
        },
      },
    });
    const { onAssigned } = renderDialog();

    await user.click(await screen.findByRole("checkbox", { name: /Петров Иван/ }));
    await user.click(screen.getByRole("checkbox", { name: /Сидоров Пётр/ }));
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Назначить \(2\)/ }));

    expect(jsonBody(calls.find((call) => call.method === "POST")!)).toEqual({
      student_ids: [studentSummary.id, secondStudent.id],
    });
    expect(onAssigned).toHaveBeenCalledWith(2);
  });

  it("фильтрует загруженных студентов по ФИО и логину", async () => {
    const user = userEvent.setup();
    mockApi({ routes: { "GET /api/users": { body: studentList } } });
    renderDialog();

    await screen.findByRole("checkbox", { name: /Петров Иван/ });
    const search = screen.getByLabelText("Поиск студента");

    await user.type(search, "сидоров");
    expect(screen.queryByRole("checkbox", { name: /Петров Иван/ })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Сидоров Пётр/ })).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "petrov");
    expect(screen.getByRole("checkbox", { name: /Петров Иван/ })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /Сидоров Пётр/ })).not.toBeInTheDocument();
  });

  it("догружает следующую часть списка, сохраняя выбор", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "GET /api/users": (call) => {
          const offset = Number(new URL(call.url, "http://localhost").searchParams.get("offset") ?? 0);
          return {
            body: offset === 0 ? { items: [studentSummary], total: 2 } : { items: [secondStudent], total: 2 },
          };
        },
      },
    });
    renderDialog();

    await user.click(await screen.findByRole("checkbox", { name: /Петров Иван/ }));
    await user.click(screen.getByRole("button", { name: "Загрузить ещё" }));

    await user.click(await screen.findByRole("checkbox", { name: /Сидоров Пётр/ }));

    expect(screen.getByRole("checkbox", { name: /Петров Иван/ })).toBeChecked();
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument();
  });

  it("не даёт выбрать уже назначенного студента", async () => {
    mockApi({ routes: { "GET /api/users": { body: studentList } } });
    renderDialog([studentSummary.id]);

    const assigned = await screen.findByRole("checkbox", { name: /Петров Иван/ });
    expect(assigned).toBeDisabled();
    expect(assigned).toBeChecked();
    expect(screen.getByText(/уже назначен/)).toBeInTheDocument();
  });

  it("сообщает, что выбирать некого", async () => {
    mockApi({ routes: { "GET /api/users": { body: { items: [], total: 0 } } } });
    renderDialog();

    expect(await screen.findByText("Нет зарегистрированных студентов.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Назначить" })).toBeDisabled();
  });

  it("показывает 409 и сохраняет выбор", async () => {
    const user = userEvent.setup();
    mockApi({
      routes: {
        "GET /api/users": { body: studentList },
        [`POST ${assignPath}`]: { status: 409, body: { detail: "Часть студентов уже назначена" } },
      },
    });
    const { onAssigned } = renderDialog();

    const petrov = await screen.findByRole("checkbox", { name: /Петров Иван/ });
    await user.click(petrov);
    await user.click(screen.getByRole("button", { name: /Назначить \(1\)/ }));

    expect(await screen.findByText("Часть студентов уже назначена")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Петров Иван/ })).toBeChecked();
    expect(onAssigned).not.toHaveBeenCalled();
  });
});
