import { useMemo } from "react";

import { describeError, type ErrorView } from "../api/errorMessages";

export function useApiError(error: unknown): ErrorView {
  return useMemo(() => describeError(error), [error]);
}
