# Tasks

## 1. Доменная ошибка и проверка БД

- [x] 1.1 Добавить `ServiceUnavailableError` в `errors.py` и маппинг `503` в `_STATUS_BY_ERROR` — проверяется `tests/api/test_errors.py` (доменная ошибка отдаёт `503` и `{"detail": ...}`).
- [x] 1.2 `repositories/health.py` с `HealthRepository.ping` (`select(1)`, `SQLAlchemyError` → `ServiceUnavailableError` с фиксированным текстом) и `UnitOfWork.health` — проверяется `tests/repositories/test_health_repository.py` (успешный пинг, сбой сессии даёт доменную ошибку без текста драйвера).

## 2. Сервис, схема, DI и роутер

- [x] 2.1 `schemas/health.py` (`HealthOut`), `services/health.py` (`check()` через `uow.health.ping`), `dependencies/health.py` (`get_health_service`) — проверяется `tests/services/test_health_service.py` (вызов доходит до репозитория, ошибка не глотается).
- [x] 2.2 `routers/health.py` (`GET /health` без авторизации) и регистрация в `__main__.py` — проверяется `tests/api/test_health.py` (`200`, `{"status": "ok"}`, работает без `Authorization` и с произвольным токеном).
- [x] 2.3 Тест `503`: подменить `get_health_service` на сервис, чей пинг бросает `ServiceUnavailableError` — проверяется `tests/api/test_health.py` (статус `503`, `detail` без строки подключения).

## 3. Документация и интеграция

- [x] 3.1 Обновить `docs/API.md` §9, `docs/API_detailed.md` §10.1 (статус «реализовано», `200`/`503`) и `AGENTS.md` — проверяется чтением против `routers/health.py`.
- [x] 3.2 `.\.venv\Scripts\python.exe -m ruff check . --no-cache` и `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` проходят; `tests/test_startup.py` не находит дублей маршрутов.

## Workflow follow-up

- Заархивировать change после ревью; схема БД и зависимости не меняются.
