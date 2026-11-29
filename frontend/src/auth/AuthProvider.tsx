import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import * as authApi from "../api/auth";
import { setUnauthorizedHandler } from "../api/http";
import type { RegisterRequest, UserOut } from "../api/types";
import { clearSession, getStoredUser, getToken, saveSession } from "./storage";

interface AuthContextValue {
  user: UserOut | null;
  status: "loading" | "ready";
  login: (username: string, password: string) => Promise<void>;
  register: (body: RegisterRequest) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserOut | null>(() => (getToken() ? getStoredUser() : null));
  const [status, setStatus] = useState<"loading" | "ready">(() => (getToken() ? "loading" : "ready"));

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      clearSession();
      setStatus("ready");
      return;
    }
    let cancelled = false;
    authApi
      .me()
      .then((profile) => {
        if (cancelled) {
          return;
        }
        saveSession(token, profile);
        setUser(profile);
      })
      .catch(() => {
        if (!cancelled) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStatus("ready");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await authApi.login({ username, password });
    const profile: UserOut = {
      id: response.id,
      username: response.username,
      full_name: response.full_name,
      role: response.role,
      created_at: response.created_at,
    };
    saveSession(response.access_token, profile);
    setUser(profile);
  }, []);

  const register = useCallback(
    async (body: RegisterRequest) => {
      await authApi.register(body);
      await login(body.username, body.password);
    },
    [login],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth должен вызываться внутри AuthProvider");
  }
  return context;
}
