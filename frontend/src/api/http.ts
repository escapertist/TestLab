import { clearSession, getToken } from "../auth/storage";

const DEFAULT_BASE = "/api";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly fields: Record<string, string>;

  constructor(status: number, detail: string, fields: Record<string, string> = {}) {
    super(detail || `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.fields = fields;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface ValidationItem {
  loc?: (string | number)[];
  msg?: string;
}

interface ErrorBody {
  detail?: string | ValidationItem[];
}

function fieldName(loc: (string | number)[] | undefined): string {
  const names = (loc ?? []).filter((part) => typeof part === "string");
  return names.length > 0 ? String(names[names.length - 1]) : "body";
}

export function parseErrorBody(status: number, body: unknown): ApiError {
  const parsed = (body ?? {}) as ErrorBody;
  if (Array.isArray(parsed.detail)) {
    const fields: Record<string, string> = {};
    const messages: string[] = [];
    for (const item of parsed.detail) {
      const message = item.msg ?? "Некорректное значение";
      messages.push(message);
      fields[fieldName(item.loc)] = message;
    }
    return new ApiError(status, messages.join("; "), fields);
  }
  if (typeof parsed.detail === "string" && parsed.detail.trim()) {
    return new ApiError(status, parsed.detail);
  }
  return new ApiError(status, "");
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const base = import.meta.env.VITE_API_BASE ?? DEFAULT_BASE;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Нет связи с сервером");
  }
  if (response.status === 401) {
    clearSession();
    unauthorizedHandler?.();
  }
  return response;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await send(path, init);
  if (!response.ok) {
    throw parseErrorBody(response.status, await readJson(response));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function requestBlob(path: string): Promise<Blob> {
  const response = await send(path);
  if (!response.ok) {
    throw parseErrorBody(response.status, await readJson(response));
  }
  return response.blob();
}
