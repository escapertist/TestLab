import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { PageLoader } from "../components/PageLoader";
import { useAuth } from "./AuthProvider";

export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();

  if (status === "loading") {
    return <PageLoader />;
  }
  if (user) {
    return <Navigate to="/materials" replace />;
  }
  return <>{children}</>;
}
