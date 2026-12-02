import { describe, expect, it } from "vitest";

import { saveSession } from "../auth/storage";
import { teacherUser } from "../test/fixtures";
import { jsonBody, mockApi } from "../test/mockApi";
import { listMaterials, downloadMaterialFile, uploadMaterial } from "./materials";
import { generateTest, renameTest } from "./tests";

describe("api-модули", () => {
  it("собирает URL списка с limit и offset", async () => {
    const calls = mockApi({ routes: { "GET /api/materials": { body: { items: [], total: 0 } } } });

    await listMaterials({ limit: 10, offset: 20 });

    expect(calls[0].url).toBe("/api/materials?limit=10&offset=20");
  });

  it("отправляет загрузку как FormData без Content-Type", async () => {
    const calls = mockApi({ routes: { "POST /api/materials": { status: 201, body: {} } } });
    const file = new File(["%PDF-1.4"], "lecture.pdf", { type: "application/pdf" });

    await uploadMaterial(file, "Лекция");

    const body = calls[0].init.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("title")).toBe("Лекция");
    expect((body.get("file") as File).name).toBe("lecture.pdf");
    expect(new Headers(calls[0].init.headers).has("Content-Type")).toBe(false);
  });

  it("передаёт состав вопросов при генерации", async () => {
    const calls = mockApi({ routes: { "POST /api/materials/m1/tests": { status: 201, body: {} } } });

    await generateTest("m1", { title: null, closed_count: 5, open_count: 2, options_count: 4 });

    expect(jsonBody(calls[0])).toEqual({
      title: null,
      closed_count: 5,
      open_count: 2,
      options_count: 4,
    });
  });

  it("передаёт название при переименовании теста", async () => {
    const calls = mockApi({ routes: { "PATCH /api/tests/t1": { body: {} } } });

    await renameTest("t1", "Новое название");

    expect(jsonBody(calls[0])).toEqual({ title: "Новое название" });
  });

  it("скачивает файл с заголовком авторизации", async () => {
    saveSession("token-1", teacherUser);
    const calls = mockApi({
      routes: { "GET /api/materials/m1/file": { blob: new Blob(["%PDF"]) } },
    });

    const blob = await downloadMaterialFile("m1");

    expect(await blob.text()).toBe("%PDF");
    expect(new Headers(calls[0].init.headers).get("Authorization")).toBe("Bearer token-1");
  });
});
