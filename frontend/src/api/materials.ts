import { request, requestBlob } from "./http";
import type { MaterialDetailOut, MaterialListOut, MaterialOut } from "./types";

export interface ListParams {
  limit?: number;
  offset?: number;
}

export function listMaterials({ limit = 20, offset = 0 }: ListParams = {}): Promise<MaterialListOut> {
  return request<MaterialListOut>(`/materials?limit=${limit}&offset=${offset}`);
}

export function getMaterial(id: string): Promise<MaterialDetailOut> {
  return request<MaterialDetailOut>(`/materials/${id}`);
}

export function uploadMaterial(file: File, title: string): Promise<MaterialOut> {
  const body = new FormData();
  body.append("file", file);
  body.append("title", title);
  return request<MaterialOut>("/materials", { method: "POST", body });
}

export function deleteMaterial(id: string): Promise<void> {
  return request<void>(`/materials/${id}`, { method: "DELETE" });
}

export function downloadMaterialFile(id: string): Promise<Blob> {
  return requestBlob(`/materials/${id}/file`);
}
