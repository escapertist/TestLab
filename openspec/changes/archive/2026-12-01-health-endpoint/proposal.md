# Proposal

## Why

У сервиса нет способа проверить, что он жив и что база отвечает: единственный доступный признак —
успешный бизнес-запрос. Для мониторинга и healthcheck контейнера нужен дешёвый эндпоинт, который
отвечает `200` только пока БД доступна, и `503`, когда соединение потеряно.

## What Changes

- `GET /health` без авторизации: `200` → `{"status": "ok"}`, если запрос к БД выполняется;
  `503` → `{"detail": "..."}`, если БД недоступна.
- Проверка БД идёт через сервис и репозиторий (слои не обходятся), сбой персистентности отображается
  новым доменным исключением `ServiceUnavailableError` → `503` в `errors.register_exception_handlers`.
- Синхронизация `docs/API.md`, `docs/API_detailed.md`, `AGENTS.md`.

Вне области: метрики, проверка GigaChat, версия сборки в ответе, отдельные liveness/readiness.

## Capabilities

### New Capabilities

- `health`: служебная проверка работоспособности сервиса и доступности БД без авторизации.

### Modified Capabilities

Нет: поведение существующих возможностей не меняется, `app-startup` описывает сборку и жизненный
цикл, а не HTTP-проверку.

## Impact

- Новые `src/testlab/routers/health.py`, `src/testlab/services/health.py`,
  `src/testlab/repositories/health.py`, `src/testlab/dependencies/health.py`,
  `src/testlab/schemas/health.py`.
- `src/testlab/errors.py` — `ServiceUnavailableError` → `503`; `src/testlab/repositories/uow.py` —
  репозиторий проверки; `src/testlab/__main__.py` — регистрация роутера.
- `tests/api/test_health.py` — `200`, `503`, доступ без токена.
- `docs/API.md`, `docs/API_detailed.md`, `AGENTS.md`.
- Схема БД, зависимости и фронтенд не меняются.
