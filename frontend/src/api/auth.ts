import { request } from "./http";
import type { LoginRequest, LoginResponse, RegisterRequest, UserOut } from "./types";

export function login(body: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify(body) });
}

export function register(body: RegisterRequest): Promise<UserOut> {
  return request<UserOut>("/auth/register", { method: "POST", body: JSON.stringify(body) });
}

export function me(): Promise<UserOut> {
  return request<UserOut>("/auth/me");
}
