# Tasks

## 1. Ответы попытки не грузятся жадно

- [x] 1.1 Убрать `lazy="selectin"` у `Result.answers` в `src/testlab/models/result.py`, оставив дефолтную лень; все чтения идут через `ResultRepository.list_answers`. Проверка: `grep -rn "\.answers" src/testlab` не находит прямого доступа к `result.answers`.
- [x] 1.2 Добавить регрессионный тест в `tests/repositories/test_result_repository.py`: после `list_by_teacher` связь `answers` не загружена (`"answers" in inspect(items[0]).unloaded`). Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/repositories/test_result_repository.py` зелёный.
- [x] 1.3 Прогнать затронутые сервисные и API-тесты. Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/services/test_result_service.py tests/services/test_grading_service.py tests/api/test_attempts.py tests/api/test_grading.py` зелёный.

## 2. Сдача попытки не держит транзакцию на время вызовов модели

- [x] 2.1 Разделить `ResultService.submit` на два коммита: автооценка и статус — первым коммитом (без сетевого I/O), проверка модели и запись `llm_*` — вторым best-effort; ошибка второго коммита логируется и не роняет сдачу. Проверка: все `test_submit_*` в `tests/services/test_result_service.py` зелёные.
- [x] 2.2 Убедиться, что при сбое модели или второго коммита ответ остаётся `200` с консистентным `AttemptDetail` (объекты не «просрочены» после `rollback`). Проверка: `tests/api/test_attempts.py` и `tests/services/test_result_service.py` зелёные; при необходимости добавить тест на сбой коммита второго шага.

## 3. Синхронизация документации

- [x] 3.1 `AGENTS.md`: убрать `answers.py` из routers/services/schemas/dependencies, `POST /answers/check` из описания ролей и `502`, `restore`/`published`/`grade_answer` из описаний `test.py`/`assignment.py`/`grading.py`; статусы теста — только `draft`/`assigned`. Проверка: `grep -n "answers/check\|services/answers\|routers/answers\|schemas/answers\|dependencies/answers\|published\|archived\|grade_answer\|restore" AGENTS.md` ничего не находит.
- [x] 3.2 `docs/API_detailed.md`: удалить разделы `publish`/`archive`/`restore`, `POST /answers/check`, `CheckRequest`/`CheckResult`, `PATCH /answers/{id}`; заменить `published`/`archived` на `draft`/`assigned`, убрать `test_status`. Проверка: `grep -n "publish\|archive\|restore\|answers/check\|test_status\|CheckRequest\|CheckResult" docs/API_detailed.md` ничего не находит.
- [x] 3.3 Сверить перечень путей и эндпоинтов из `AGENTS.md` с `src/testlab` и `app.openapi()`. Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/test_startup.py` зелёный, и в `AGENTS.md` нет упоминаний удалённых модулей и маршрутов.

## 4. Интеграционная проверка

- [x] 4.1 Полный прогон тестов и линтера. Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` и `.\.venv\Scripts\python.exe -m ruff check . --no-cache` завершаются с кодом 0.

## Workflow follow-up

- Архивировать изменение после ревью: `/openspec-archive-change`.
