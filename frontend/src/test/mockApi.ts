import { vi } from "vitest";

export interface MockCall {
  url: string;
  method: string;
  init: RequestInit;
}

export type MockResult = { status?: number; body?: unknown; blob?: Blob };
export type MockHandler = (call: MockCall) => MockResult;
export type MockRoutes = Record<string, MockResult | MockHandler>;

export interface MockOptions {
  routes: MockRoutes;
}

const HEALTH_ROUTE = "GET /api/health";

export function jsonBody<T>(call: MockCall): T {
  return JSON.parse(String(call.init.body)) as T;
}

export function mockApi({ routes }: MockOptions): MockCall[] {
  const calls: MockCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init.method ?? "GET").toUpperCase();
      const path = new URL(url, "http://localhost").pathname;
      const call: MockCall = { url, method, init };
      calls.push(call);
      // Layout опрашивает /health на каждой странице: по умолчанию считаем сервис живым,
      // явный маршрут в тесте перекрывает это значение.
      const route =
        routes[`${method} ${path}`] ?? (HEALTH_ROUTE === `${method} ${path}` ? { body: { status: "ok" } } : undefined);
      if (!route) {
        throw new Error(`Нет мока для ${method} ${path}`);
      }
      const result: MockResult = typeof route === "function" ? route(call) : route;
      const status = result.status ?? 200;
      if (result.blob) {
        return new Response(new Uint8Array(await result.blob.arrayBuffer()), { status });
      }
      if (status === 204) {
        return new Response(null, { status });
      }
      return new Response(JSON.stringify(result.body ?? {}), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  return calls;
}
