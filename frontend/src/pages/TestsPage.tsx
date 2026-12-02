import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ApiError } from "../api/http";
import { listTests } from "../api/tests";
import { Pagination } from "../components/Pagination";
import { TestSummaryCard } from "../components/TestSummaryCard";
import { Alert, Button, Card } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { useTestCounts } from "../hooks/useTestCounts";

const PAGE_SIZE = 20;

type TabStatus = "all" | "assigned" | "draft";

const TABS: { status: TabStatus; label: string; emptyTitle: string; emptyHint: string }[] = [
  {
    status: "all",
    label: "Все тесты",
    emptyTitle: "Тестов пока нет",
    emptyHint: "Сгенерируйте тест в карточке материала — он появится здесь.",
  },
  {
    status: "draft",
    label: "Черновики",
    emptyTitle: "Черновиков нет",
    emptyHint: "Сгенерируйте тест по тексту PDF: модель составит закрытые и открытые вопросы с ответами.",
  },
  {
    status: "assigned",
    label: "Назначенные",
    emptyTitle: "Назначенных тестов нет",
    emptyHint: "Назначьте тест студентам в его карточке — он появится здесь.",
  },
];

const TAB_STATUSES = TABS.map((tab) => tab.status);

export function TestsPage() {
  const [status, setStatus] = useState<TabStatus>("all");
  const [offset, setOffset] = useState(0);
  const counts = useTestCounts(TAB_STATUSES);

  const testsQuery = useQuery({
    queryKey: ["tests", "page", status, offset],
    queryFn: () =>
      listTests({
        status: status === "all" ? undefined : status,
        limit: PAGE_SIZE,
        offset,
      }),
  });

  const error = useApiError(testsQuery.error);

  if (testsQuery.error instanceof ApiError && testsQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Все тесты видит только преподаватель.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  const tests = testsQuery.data?.items ?? [];
  const total = testsQuery.data?.total ?? 0;
  const currentTab = TABS.find((tab) => tab.status === status) ?? TABS[0];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Тесты</h1>
        <p className="text-sm text-slate-500">
          Тест становится назначенным, как только его выдали студенту; изменить его содержимое после этого нельзя.
        </p>
      </div>

      <div role="tablist" aria-label="Статус тестов" className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const selected = tab.status === status;
          return (
            <button
              key={tab.status}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setStatus(tab.status);
                setOffset(0);
              }}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                selected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {tab.label}
              {counts[tab.status] === undefined ? "" : ` (${counts[tab.status]})`}
            </button>
          );
        })}
      </div>

      {testsQuery.isPending && <p className="text-sm text-slate-500">Загрузка тестов…</p>}

      {testsQuery.isError && (
        <Alert
          title={error.title}
          action={
            error.canRetry ? (
              <Button variant="secondary" onClick={() => testsQuery.refetch()}>
                Повторить
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Alert>
      )}

      {testsQuery.isSuccess && tests.length === 0 && (
        <Card className="text-center">
          <h2 className="text-lg font-semibold">{currentTab.emptyTitle}</h2>
          <p className="mt-2 text-sm text-slate-600">{currentTab.emptyHint}</p>
        </Card>
      )}

      {tests.length > 0 && (
        <>
          <ul className="space-y-3">
            {tests.map((test) => (
              <TestSummaryCard key={test.id} test={test} showMaterial />
            ))}
          </ul>
          {total > PAGE_SIZE && (
            <Pagination total={total} offset={offset} limit={PAGE_SIZE} label="Тестов" onChange={setOffset} />
          )}
        </>
      )}
    </div>
  );
}
