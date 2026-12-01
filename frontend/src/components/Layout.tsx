import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate } from "react-router";

import { getHealth } from "../api/service";
import { useAuth } from "../auth/AuthProvider";
import { useApiError } from "../hooks/useApiError";
import { Button } from "./ui";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "font-semibold text-slate-900" : "text-slate-500 hover:text-slate-900";

const HEALTH_INTERVAL_MS = 60_000;

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Индикатора в норме нет, поэтому статус проверяется периодически: иначе сбой был бы виден
  // только тому, кто открыл страницу прямо в момент падения.
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
    refetchInterval: HEALTH_INTERVAL_MS,
    staleTime: HEALTH_INTERVAL_MS - 5_000,
    retry: false,
  });
  const healthError = useApiError(healthQuery.error);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/materials" className="text-lg font-semibold">
            TestLab
          </Link>
          {user && (
            <nav className="flex items-center gap-4 text-sm">
              {user.role === "student" ? (
                <NavLink to="/assignments" className={linkClass}>
                  Тесты
                </NavLink>
              ) : (
                <>
                  <NavLink to="/materials" className={linkClass}>
                    Материалы
                  </NavLink>
                  <NavLink to="/tests" className={linkClass}>
                    Тесты
                  </NavLink>
                  <NavLink to="/grading" className={linkClass}>
                    Проверка работ
                  </NavLink>
                  <NavLink to="/answers/check" className={linkClass}>
                    Проверка ответов
                  </NavLink>
                </>
              )}
            </nav>
          )}
          {user && (
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <span>
                {user.full_name} · {user.role === "teacher" ? "преподаватель" : "студент"}
              </span>
              <Button variant="secondary" onClick={handleLogout}>
                Выйти
              </Button>
            </div>
          )}
        </div>
      </header>
      {healthQuery.isError && (
        <div className="border-b border-red-200 bg-red-50">
          <p className="mx-auto max-w-5xl px-4 py-2 text-sm text-red-800">
            <span className="font-semibold">{healthError.title}. </span>
            {healthError.message}
          </p>
        </div>
      )}
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
