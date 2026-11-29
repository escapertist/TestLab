import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";

import { useAuth } from "../auth/AuthProvider";
import { useApiError } from "../hooks/useApiError";
import { Alert, Button, Card, Field, Input } from "../components/ui";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/materials";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const mutation = useMutation({
    mutationFn: () => login(username, password),
    onSuccess: () => navigate(from, { replace: true }),
  });
  const error = useApiError(mutation.error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-semibold">Вход в TestLab</h1>
        <p className="mt-1 text-sm text-slate-500">Генерация тестов по учебным материалам</p>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <Field label="Логин" htmlFor="login-username" error={error.fields.username}>
            <Input
              id="login-username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </Field>
          <Field label="Пароль" htmlFor="login-password" error={error.fields.password}>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          {mutation.isError && <Alert title={error.title}>{error.message}</Alert>}
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? "Входим…" : "Войти"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-slate-500">
          Нет аккаунта?{" "}
          <Link to="/register" className="font-medium text-slate-900">
            Зарегистрироваться
          </Link>
        </p>
      </Card>
    </div>
  );
}
