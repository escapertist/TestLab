import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";

import { AppRoutes } from "../App";
import type { UserRole } from "../api/types";
import { AuthProvider } from "../auth/AuthProvider";
import { saveSession } from "../auth/storage";
import { studentUser, teacherUser } from "./fixtures";

export function seedUser(role: UserRole = "teacher") {
  const user = role === "teacher" ? teacherUser : studentUser;
  saveSession(user.id, user);
  return user;
}

export function renderApp(initialEntries: string[] = ["/materials"]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, client };
}
