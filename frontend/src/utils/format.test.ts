import { describe, expect, it } from "vitest";

import { formatScore } from "./format";

describe("формат баллов", () => {
  it("показывает число как есть", () => {
    expect(formatScore(2)).toBe("2");
    expect(formatScore(0.5)).toBe("0.5");
  });

  it("показывает прочерк вместо пустого значения", () => {
    expect(formatScore(null)).toBe("—");
  });
});
