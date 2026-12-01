import { describe, expect, it } from "vitest";

import { mockApi } from "../test/mockApi";
import { getHealth } from "./service";

describe("api состояния сервиса", () => {
  it("читает статус сервиса", async () => {
    const calls = mockApi({ routes: { "GET /api/health": { body: { status: "ok" } } } });

    const health = await getHealth();

    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe("/api/health");
    expect(health.status).toBe("ok");
  });

  it("передаёт текст причины при недоступной базе", async () => {
    mockApi({
      routes: {
        "GET /api/health": { status: 503, body: { detail: "База данных недоступна" } },
      },
    });

    await expect(getHealth()).rejects.toMatchObject({
      status: 503,
      detail: "База данных недоступна",
    });
  });
});
