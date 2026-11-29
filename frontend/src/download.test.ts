import { afterEach, describe, expect, it, vi } from "vitest";

import { saveBlob } from "./download";

describe("saveBlob", () => {
  afterEach(() => {
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
  });

  it("сохраняет файл с переданным именем и освобождает URL", () => {
    const createObjectURL = vi.fn(() => "blob:testlab");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });

    const blob = new Blob(["%PDF"]);
    saveBlob(blob, "lecture3.pdf");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(downloadName).toBe("lecture3.pdf");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:testlab");
  });
});
