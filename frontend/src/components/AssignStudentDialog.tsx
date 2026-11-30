import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { assignStudents } from "../api/assignments";
import type { UserSummaryOut } from "../api/types";
import { listStudents, STUDENTS_PAGE_SIZE } from "../api/users";
import { useApiError } from "../hooks/useApiError";
import { Alert, Button, Field, Input, Modal } from "./ui";

interface AssignStudentDialogProps {
  testId: string;
  assignedIds: Set<string>;
  onClose: () => void;
  onAssigned: (count: number) => void;
}

function matchesQuery(student: UserSummaryOut, query: string): boolean {
  return (
    student.full_name.toLocaleLowerCase().includes(query) ||
    student.username.toLocaleLowerCase().includes(query)
  );
}

export function AssignStudentDialog({ testId, assignedIds, onClose, onAssigned }: AssignStudentDialogProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Map<string, UserSummaryOut>>(() => new Map());

  const studentsQuery = useInfiniteQuery({
    queryKey: ["students"],
    queryFn: ({ pageParam }) => listStudents({ limit: STUDENTS_PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      if (lastPage.items.length === 0) {
        return undefined;
      }
      const loaded = pages.reduce((total, page) => total + page.items.length, 0);
      return loaded < lastPage.total ? loaded : undefined;
    },
  });

  const students = useMemo(
    () => studentsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [studentsQuery.data],
  );
  const query = search.trim().toLocaleLowerCase();
  const visible = query ? students.filter((student) => matchesQuery(student, query)) : students;

  const assignMutation = useMutation({
    mutationFn: () => assignStudents(testId, [...selected.keys()]),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["assignments", testId] });
      onAssigned(result.total);
    },
    onError: () => {
      // Состав назначений мог измениться на сервере — перезапрашиваем список теста.
      queryClient.invalidateQueries({ queryKey: ["assignments", testId] });
    },
  });
  const error = useApiError(assignMutation.error);

  const toggle = (student: UserSummaryOut) => {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(student.id)) {
        next.delete(student.id);
      } else {
        next.set(student.id, student);
      }
      return next;
    });
  };

  const selectedCount = selected.size;
  const noStudents = studentsQuery.isSuccess && students.length === 0;

  return (
    <Modal title="Назначение теста" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Поиск студента" htmlFor="student-search" hint="Поиск по загруженным: ФИО и логин">
          <Input
            id="student-search"
            value={search}
            placeholder="Петров или petrov"
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>

        {studentsQuery.isPending && <p className="text-sm text-slate-500">Загрузка студентов…</p>}

        {studentsQuery.isError && (
          <Alert
            title="Не удалось загрузить студентов"
            action={
              <Button variant="secondary" onClick={() => studentsQuery.refetch()}>
                Повторить
              </Button>
            }
          >
            Список студентов не загрузился.
          </Alert>
        )}

        {noStudents && <p className="text-sm text-slate-600">Нет зарегистрированных студентов.</p>}

        {studentsQuery.isSuccess && !noStudents && visible.length === 0 && (
          <p className="text-sm text-slate-600">По запросу «{search.trim()}» никого не найдено.</p>
        )}

        {visible.length > 0 && (
          <ul
            aria-label="Студенты"
            className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2"
          >
            {visible.map((student) => {
              const alreadyAssigned = assignedIds.has(student.id);
              return (
                <li key={student.id}>
                  <label className="flex items-start gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={alreadyAssigned || selected.has(student.id)}
                      disabled={alreadyAssigned}
                      onChange={() => toggle(student)}
                    />
                    <span>
                      <span className="block text-slate-900">{student.full_name}</span>
                      <span className="block text-xs text-slate-500">
                        {student.username}
                        {alreadyAssigned ? " · уже назначен" : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        {studentsQuery.hasNextPage && (
          <Button
            variant="secondary"
            disabled={studentsQuery.isFetchingNextPage}
            onClick={() => studentsQuery.fetchNextPage()}
          >
            {studentsQuery.isFetchingNextPage ? "Загружаем…" : "Загрузить ещё"}
          </Button>
        )}

        {assignMutation.isError && <Alert title={error.title}>{error.message}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500">Выбрано: {selectedCount}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Отмена
            </Button>
            <Button
              disabled={selectedCount === 0 || noStudents || assignMutation.isPending}
              onClick={() => assignMutation.mutate()}
            >
              {assignMutation.isPending ? "Назначаем…" : `Назначить${selectedCount > 0 ? ` (${selectedCount})` : ""}`}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
