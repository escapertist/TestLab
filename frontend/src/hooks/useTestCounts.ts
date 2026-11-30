import { useQueries } from "@tanstack/react-query";

import { listTests } from "../api/tests";
import type { TestStatus } from "../api/types";

export type TestCountStatus = "all" | TestStatus;

/**
 * Счётчики вкладок: `total` из запроса, который просит одну запись.
 * Отдельного эндпоинта счётчиков нет — список уже отдаёт `total`.
 */
export function useTestCounts(
  statuses: readonly TestCountStatus[],
  materialId?: string,
): Record<TestCountStatus, number | undefined> {
  const results = useQueries({
    queries: statuses.map((status) => ({
      queryKey: ["tests", "count", materialId ?? null, status],
      queryFn: () =>
        listTests({
          materialId,
          status: status === "all" ? undefined : status,
          limit: 1,
          offset: 0,
        }),
    })),
  });

  const counts = {} as Record<TestCountStatus, number | undefined>;
  statuses.forEach((status, index) => {
    counts[status] = results[index]?.data?.total;
  });
  return counts;
}
