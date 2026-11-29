import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { PageLoader } from "../components/PageLoader";
import { useAuth } from "./AuthProvider";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <PageLoader />;
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  return <>{children}</>;
}
