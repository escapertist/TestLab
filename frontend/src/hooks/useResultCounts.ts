import { useQueries } from "@tanstack/react-query";

import { listResults } from "../api/grading";
import type { ResultStatus } from "../api/types";

export interface ResultCountTab {
  key: string;
  status: ResultStatus | undefined;
}

/**
 * Счётчики вкладок: `total` из запроса, который просит одну запись.
 * Отдельного эндпоинта счётчиков нет — список уже отдаёт `total`.
 */
export function useResultCounts(
  tabs: readonly ResultCountTab[],
  testId?: string,
): Record<string, number | undefined> {
  const results = useQueries({
    queries: tabs.map((tab) => ({
      queryKey: ["results", "count", testId ?? null, tab.status ?? "all"],
      queryFn: () => listResults({ testId, status: tab.status, limit: 1, offset: 0 }),
    })),
  });

  const counts: Record<string, number | undefined> = {};
  tabs.forEach((tab, index) => {
    counts[tab.key] = results[index]?.data?.total;
  });
  return counts;
}
