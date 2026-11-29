import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";

import { useAuth } from "../auth/AuthProvider";
import { useApiError } from "../hooks/useApiError";
import type { UserRole } from "../api/types";
import { Alert, Button, Card, Field, Input, Select } from "../components/ui";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("teacher");

  const mutation = useMutation({
    mutationFn: () => register({ username, password, full_name: fullName, role }),
    onSuccess: () => navigate("/materials", { replace: true }),
  });
  const error = useApiError(mutation.error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-semibold">Регистрация</h1>
        <p className="mt-1 text-sm text-slate-500">Роль выбирается один раз и задаёт доступные разделы</p>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <Field label="Логин" htmlFor="register-username" error={error.fields.username} hint="3–64 символа: a-z, 0-9, _, ., -">
            <Input
              id="register-username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </Field>
          <Field label="Пароль" htmlFor="register-password" error={error.fields.password} hint="8–128 символов">
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <Field label="Имя и фамилия" htmlFor="register-full-name" error={error.fields.full_name}>
            <Input
              id="register-full-name"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
          </Field>
          <Field label="Роль" htmlFor="register-role" error={error.fields.role}>
            <Select id="register-role" value={role} onChange={(event) => setRole(event.target.value as UserRole)}>
              <option value="teacher">Преподаватель</option>
              <option value="student">Студент</option>
            </Select>
          </Field>
          {mutation.isError && <Alert title={error.title}>{error.message}</Alert>}
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? "Регистрируем…" : "Зарегистрироваться"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-slate-500">
          Уже есть аккаунт?{" "}
          <Link to="/login" className="font-medium text-slate-900">
            Войти
          </Link>
        </p>
      </Card>
    </div>
  );
}
