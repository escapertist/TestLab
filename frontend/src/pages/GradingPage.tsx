import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { listResults } from "../api/grading";
import { ApiError } from "../api/http";
import type { ResultStatus } from "../api/types";
import { Pagination } from "../components/Pagination";
import { ResultStatusBadge } from "../components/ResultStatusBadge";
import { Alert, Button, Card } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { useResultCounts } from "../hooks/useResultCounts";
import { formatDateTime } from "../utils/format";

const PAGE_SIZE = 20;

type TabKey = "pending" | "graded" | "all";

interface Tab {
  key: TabKey;
  label: string;
  status: ResultStatus | undefined;
  emptyTitle: string;
  emptyHint: string;
}

const TABS: Tab[] = [
  {
    key: "pending",
    label: "Ждут проверки",
    status: "auto_checked",
    emptyTitle: "Работ для проверки нет",
    emptyHint: "Сданные работы появятся здесь. Оценённые и несданные видны на вкладке «Все».",
  },
  {
    key: "graded",
    label: "Оценено",
    status: "graded",
    emptyTitle: "Оценённых работ нет",
    emptyHint: "Итог появляется здесь после того, как вы оцените ответы и выставите балл.",
  },
  {
    key: "all",
    label: "Все",
    status: undefined,
    emptyTitle: "Работ пока нет",
    emptyHint: "Никто ещё не проходил ваши тесты: назначьте тест студентам.",
  },
];

function scoreText(value: number | null): string {
  return value === null ? "—" : String(value);
}

export function GradingPage() {
  const [searchParams] = useSearchParams();
  const testId = searchParams.get("test_id") ?? undefined;
  const [tab, setTab] = useState<TabKey>("pending");
  const [offset, setOffset] = useState(0);
  const counts = useResultCounts(TABS, testId);

  const currentTab = TABS.find((item) => item.key === tab) ?? TABS[0];
  const resultsQuery = useQuery({
    queryKey: ["results", "page", testId ?? null, currentTab.key, offset],
    queryFn: () => listResults({ testId, status: currentTab.status, limit: PAGE_SIZE, offset }),
  });

  const error = useApiError(resultsQuery.error);

  if (resultsQuery.error instanceof ApiError && resultsQuery.error.status === 403) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-slate-600">Проверка работ доступна только преподавателю.</p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  const items = resultsQuery.data?.items ?? [];
  const total = resultsQuery.data?.total ?? 0;
  const testTitle = items[0]?.test_title;

  return (
    <div className="space-y-4">
      <div>
        {testId && (
          <Link to={`/tests/${testId}`} className="text-sm text-slate-500 hover:text-slate-900">
            ← К тесту
          </Link>
        )}
        <h1 className="mt-1 text-xl font-semibold">
          {testId && testTitle ? `Проверка работ: «${testTitle}»` : "Проверка работ"}
        </h1>
        <p className="text-sm text-slate-500">
          Попытки по вашим тестам: автооценка закрытых вопросов видна сразу, открытые проверяет
          преподаватель.
        </p>
      </div>

      <div role="tablist" aria-label="Статус работ" className="flex flex-wrap gap-2">
        {TABS.map((item) => {
          const selected = item.key === currentTab.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setTab(item.key);
                setOffset(0);
              }}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                selected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {item.label}
              {counts[item.key] === undefined ? "" : ` (${counts[item.key]})`}
            </button>
          );
        })}
      </div>

      {resultsQuery.isPending && <p className="text-sm text-slate-500">Загрузка работ…</p>}

      {resultsQuery.isError && (
        <Alert
          title={error.title}
          action={
            error.canRetry ? (
              <Button variant="secondary" onClick={() => resultsQuery.refetch()}>
                Повторить
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Alert>
      )}

      {resultsQuery.isSuccess && items.length === 0 && (
        <Card className="text-center">
          <h2 className="text-lg font-semibold">{currentTab.emptyTitle}</h2>
          <p className="mt-2 text-sm text-slate-600">{currentTab.emptyHint}</p>
          {currentTab.key !== "all" && (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setTab("all");
                setOffset(0);
              }}
            >
              Показать все
            </Button>
          )}
        </Card>
      )}

      {items.length > 0 && (
        <>
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/results/${item.id}/review`}
                  aria-label={`Проверить работу: ${item.student.full_name}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:bg-slate-50"
                >
                  <div>
                    <p className="font-medium text-slate-900">{item.student.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {item.test_title} · сдана {formatDateTime(item.created_at)}
                    </p>
                    <p className="text-xs text-slate-500">
                      автооценка: {scoreText(item.auto_score)}
                      {item.status === "graded" && ` · итог: ${scoreText(item.final_score)}`}
                    </p>
                  </div>
                  <ResultStatusBadge status={item.status} />
                </Link>
              </li>
            ))}
          </ul>
          {total > PAGE_SIZE && (
            <Pagination total={total} offset={offset} limit={PAGE_SIZE} label="Работ" onChange={setOffset} />
          )}
        </>
      )}
    </div>
  );
}
