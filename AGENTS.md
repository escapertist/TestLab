# AGENTS.md

## Роль
Ты — Python-бэкенд-разработчик для этого проекта. Отвечай кратко, сосредотачивайся на технической сути.

## Общение
- **Всегда отвечай пользователю на русском.**
- Код, идентификаторы и сообщения коммитов — на английском. Пользовательские HTTP-сообщения, промпты LLM и комментарии — на русском; существующий код так и делает, сохраняй это.
- Будь краток. Без слов-заполнителей. Без приветствий, без заключительных фраз.
- Не пересказывай код, объясняй намерение.

## Обзор проекта
`testlab` — FastAPI-бэкенд для генерации тестов преподавателем. Загрузка PDF-материала (`POST /materials`) валидирует его и сохраняет файл вместе со строкой материала — без вызова LLM. Отдельное действие (`POST /materials/{material_id}/tests`) читает сохранённый файл, запрашивает у LLM (GigaChat) тест с указанным числом закрытых/открытых вопросов (по умолчанию 5 + 2, максимум 20) и сохраняет его; тест возвращается с вопросами, вариантами и эталонными ответами. При сбое модели — `502` без сохранения теста. Сдача попытки (`POST /results/{result_id}/submit`) считает автооценку закрытых вопросов и best-effort проверяет открытые ответы моделью (`llm_score`/`llm_feedback`), не завися от её доступности.

## Архитектура
Слоистая, stateful, один сервис:

`routers` → `services` → `repositories` → `models` (`SQLAlchemy`), со `schemas` для ввода-вывода, `infrastructure` для файловых и PDF-адаптеров, `llm` для всего, что общается с моделью (единственный пакет, названный по теме), `dependencies` для DI-проводки и сквозными модулями в корне пакета.

Разрешённые зависимости (проверяются `tests/test_imports.py`):

| Модуль | Может импортировать | Запрещено |
|---|---|---|
| `routers/*` | `schemas`, `services`, `dependencies`, `errors` | `models`, `repositories`, `database`, `infrastructure`, `llm`, `langchain_core`, `langchain_gigachat` |
| `services/*` | `models`, `repositories`, `errors`, `llm`, `infrastructure` (адаптеры) | `fastapi`, `sqlalchemy`, `httpx`, `langchain_core`, `langchain_gigachat` |
| `repositories/*` | `models`, `errors`, `sqlalchemy` | `services`, `infrastructure`, `llm` |
| `llm/*` | `models`, `errors`, `config`, `httpx`, `langchain_core`, `langchain_gigachat`, `gigachat` | `services`, `routers`, `repositories`, `database`, `fastapi` |
| `schemas/*` | `models.enums` (только этот модуль), `pydantic` | остальные `models`, `services`, `repositories`, `infrastructure`, `database`, `llm` |
| `infrastructure/*` | `config`, `errors` | `models`, `services`, `repositories` |
| `dependencies/*` | всё (composition root) | бизнес-логика сверх проводки |

Правила:
- Роутеры разбирают ввод, вызывают сервис, возвращают схему. Без `try/except` и без доступа к БД.
- Доменные ошибки возбуждаются сервисами (или репозиториями при отображении сбоев персистентности) и централизованно отображаются в HTTP в `errors.register_exception_handlers`.
- Одна транзакция на вариант использования: репозитории только делают `flush`; `UnitOfWork.commit/rollback` вызывается сервисом.
- Сервисы никогда не знают про `httpx`/`sqlalchemy`/`fastapi`/`langchain`; вызовы модели живут в `llm/`, файлы и PDF — в `infrastructure/`.
- Компенсирующее действие (удаление только что сохранённого файла) принадлежит сервису, владеющему вариантом использования.
- Перечисления — это типы колонок, поэтому определяются в `testlab.models.enums`; импортируй их оттуда.
- Всё про модель живёт в `llm/`. Не добавляй другие пакеты, названные по теме — новый код идёт в пакет слоя, соответствующий его задаче.

## Структура проекта
Пакет с `src`-layout, дистрибутив `testlab`.

- `src/testlab/__main__.py` — `create_app()`, lifespan (создаёт таблицы, освобождает пул при завершении), `main()` запускает uvicorn на `127.0.0.1:8000` с reload.
- `src/testlab/errors.py` — доменные исключения (среди них `ConflictError` → `409`, `ServiceUnavailableError` → `503`) + `register_exception_handlers(app)`.
- `src/testlab/database.py` — `Base`, `create_engine` (включает `PRAGMA foreign_keys` через событие `begin`), `get_db`, `init_db`.
- `src/testlab/security.py` — хеширование паролей Argon2.
- `src/testlab/llm/` — `chat.py` (`create_chat` + `generation_client`/`check_client` на `GigaChat-3-Ultra`), `client.py` (`TestGenerator`/`AnswerChecker`: промпт → структурированный `ainvoke` → повтор при `429`, отображение ошибок; `review_answer` возвращает `Verdict` с `feedback`), `output.py` (Pydantic-схемы `Test`/`Question`/`Option`/`Verdict`), `prompt.py` (`SYSTEM_PROMPT`, `build_generation_prompt`, `build_check_prompt`).
- `src/testlab/infrastructure/` — `pdf.py` (`extract_text`), `storage.py` (протокол `FileStorage` с `save`/`read`/`delete`, `LocalFileStorage`).
- `src/testlab/routers/` — `user.py` (`/auth` и `GET /users`), `material.py` (`/materials`, пять эндпоинтов), `test.py` (`POST /materials/{material_id}/tests` + `/tests`, тег `tests`), `question.py` (`/tests/{test_id}/questions` и `/questions/{question_id}`, тег `questions`), `assignment.py` (`/tests/{test_id}/assignments`, `/assignments/my`, `/assignments/{assignment_id}`, тег `assignments`), `result.py` (`POST /assignments/{assignment_id}/start` и `/results/{result_id}`, `/results/{result_id}/answers/{question_id}`, `/results/{result_id}/submit`, тег `attempts`), `grading.py` (`GET /results`, `GET /results/{result_id}/answers`, `POST /answers/{answer_id}/llm-check`, `POST /results/{result_id}/grade`, тег `grading`), `health.py` (`GET /health`, тег `service`).
- `src/testlab/services/` — `user.py` (регистрация/вход/токен/`list_users`), `auth.py` (токен → пользователь, `require_teacher`/`require_student`), `material.py` (`upload_pdf`: валидация → проверка текстового слоя → сохранение файла и строки; list/detail/file/delete), `test.py` (`generate_for_material`: проверка владения → `FileStorage.read` → текст → LLM → один commit; жизненный цикл теста: `update_title`/`delete_test`), `question.py` (`add_question`/`update_question`/`delete_question`: состав по типу, черновик, каскад теста), `assignment.py` (`assign`: владение → студенты → дубли → одна транзакция; `list_for_test`/`list_for_student` (вместе с состоянием попытки)/`cancel` с `409` при сданной попытке), `result.py` (`start`/`get`/`save_answer`/`submit`: попытка на назначение, ответы, автооценка закрытых вопросов без модели, best-effort проверка открытых ответов моделью при сдаче), `grading.py` (`list_for_teacher`/`review`/`recheck_answer`/`grade`: teacher-выборки, оценка только открытых ответов `0..points`, перепроверка ответа моделью, итог `auto_score + Σ teacher_score`), `health.py` (`check`: пинг БД через репозиторий).
- `src/testlab/repositories/` — `uow.py` (`UnitOfWork`), `user.py`, `material.py`, `test.py` (`TestRepository`, `QuestionRepository`), `assignment.py`, `result.py` (`ResultRepository`: попытки студента и teacher-выборки с проверкой владельца в SQL), `health.py` (`HealthRepository`: `SELECT 1` и доменная ошибка при сбое).
- `src/testlab/models/` — `user.py`, `material.py`, `test.py`, `assignment.py`, `result.py` (`Result`, `Answer`), `enums.py` (перечисления колонок: `UserRole`, `TestStatus`, `QuestionType`, `ResultStatus`); `__init__.py` импортирует все модели, чтобы `Base.metadata` был полным — поддерживай это.
- `src/testlab/schemas/` — `common.py` (сериализатор `UtcDatetime`), `user.py` (регистрация/вход + `UserSummaryOut`/`UserListOut`), `material.py`, `test.py` (`TestCreateRequest` с `closed_count`/`open_count`/`options_count` и схемы вопросов), `assignment.py` (`AssignmentCreateRequest`/`AssignmentOut`/`MyAssignmentOut`), `result.py` (`AnswerSaveRequest`, `ResultOut`, `ResultDetailOut`, `AttemptQuestionOut`/`AttemptAnswerOut`), `grading.py` (`TeacherResultOut`, `ResultReviewOut`, `TeacherAnswerOut`, `AnswerGradeRequest`, `ResultListQuery`), `health.py` (`HealthOut`); Pydantic v2, `from_attributes=True` для ORM.
- `src/testlab/dependencies/` — `uow.py` (`get_uow`), `user.py` (`get_user_service`), `auth.py` (`get_current_user`, `get_current_teacher`, `get_current_student`, `CurrentUser`, `CurrentTeacher`, `CurrentStudent`), `material.py` (`get_material_service`, `get_file_storage`), `llm.py` (`get_generation_client`, `get_check_client`, `@lru_cache`), `test.py` (`get_test_service`), `question.py` (`get_question_service`), `assignment.py` (`get_assignment_service`), `result.py` (`get_result_service`, вместе с `get_check_client`), `grading.py` (`get_grading_service`, вместе с `get_check_client`), `health.py` (`get_health_service`).
- `src/testlab/config/` — `base_config.py` (находит `.env` в корне репозитория), `db_config.py`, `llm_config.py`, `app_config.py` (`settings = AppConfig()`, импортируется повсюду).
- `src/testlab/init_db.py` — CLI `testlab-init-db [--reset]`.
- `tests/` — pytest (`asyncio_mode = "auto"`), `tests/helpers.py` содержит дублёры LLM и хелперы фикстур; `tests/llm/` покрывает схемы, адаптеры клиентов и создание чата; `tests/conftest.py` переопределяет `get_db`/`get_uow`/`get_file_storage`/`get_generation_client`/`get_check_client`.
- `docs/` — `API.md`, `API_detailed.md`, `er.md`, `sql_scripts.sql`; `openspec/` — артефакты изменений OpenSpec.

## Технологический стек
- Python `>=3.15`; `.python-version` фиксирует `3.15`; менеджер пакетов `uv`; бэкенд `uv_build`.
- FastAPI + Uvicorn, SQLAlchemy 2 async + `aiosqlite` (по умолчанию `sqlite+aiosqlite:///./testlab.db`, доступен `asyncpg`), Pydantic v2 + pydantic-settings, `pwdlib[argon2]`, `pypdf`, `httpx`.
- LLM: `langchain-gigachat` (LangChain) с `with_structured_output` на `GigaChat-3-Ultra` через `https://api.giga.chat/v1`; провайдер владеет OAuth и access-токеном.
- Тесты: `pytest` + `pytest-asyncio` (dev-группа). У `ruff` есть секция `[tool.ruff]`: `select = ["E4", "E7", "E9", "F", "I", "UP", "B"]`, `ignore = ["B008"]`.

## Конфигурация
`settings` создаётся при импорте из `AppConfig` с безопасными значениями по умолчанию — никогда не требуй переменную окружения во время импорта. У каждого параметра есть значение по умолчанию в `src/testlab/config/*_config.py`, поэтому сервис запускается без `.env`. `.env` в корне репозитория — только для локального использования (в gitignore) и переопределяет `DB_URL`, `DB_ECHO`, `GIGACHAT_CREDENTIALS`, `GIGACHAT_SCOPE`, `GIGACHAT_BASE_URL`, `GIGACHAT_GENERATION_MODEL`, `GIGACHAT_GENERATION_TEMPERATURE`, `GIGACHAT_CHECK_MODEL`, `GIGACHAT_CHECK_TEMPERATURE`, `GIGACHAT_VERIFY_SSL`, `GIGACHAT_TIMEOUT`, `GIGACHAT_MAX_INPUT_CHARS`, `UPLOADS_DIR`, `UPLOADS_MAX_BYTES`. Отслеживаемого шаблона `.env` нет: значения по умолчанию живут в классах конфигурации, поэтому не добавляй их вторую копию в качестве примера файла. `GIGACHAT_CREDENTIALS` — это `client_id:secret` в base64; когда пусто, создание теста (`POST /materials/{material_id}/tests`) завершается с `502`.

## Модель данных
Реализованы: `users`, `materials`, `tests`, `questions`, `closed_question_options`, `assignments`, `results`, `answers`. У `assignments` нет ни `status`, ни `assigned_by`: пара `(test_id, student_id)` уникальна, а состояние выдачи выводится из результата попытки. У `results` уникален `assignment_id` — одна попытка на назначение, статус `ResultStatus`: `in_progress` → `auto_checked` на сдаче (итог на этом шаге не выставляется), `graded` — после `POST /results/{result_id}/grade`; `graded_by`/`graded_at` заполняет итог, `llm_*` в `answers` — проверка модели при сдаче, `teacher_*` — `POST /results/{result_id}/grade`. У `answers` уникальна пара `(result_id, question_id)`: один ответ на вопрос попытки. Идентификаторы — `String(36)` UUID в БД и `UUID` в схемах; временные метки — `DateTime(timezone=True)` с `default=datetime.now(UTC)` и сериализуются как `...Z` через `schemas.common.UtcDatetime`. У `tests` есть JSON-колонка `generation_params`; `questions.reference_answer` хранит эталонный ответ открытых вопросов (`NULL` для закрытых). SQLite обеспечивает `ON DELETE CASCADE` только потому, что слушатель `begin` выполняет `PRAGMA foreign_keys=ON`; удаление теста уносит назначения, попытки и ответы.

## Аутентификация
`POST /auth/register`, `POST /auth/login`, `GET /auth/me`. Токен — это сырой id пользователя (заглушка вместо JWT), передаваемый как `Bearer`; `AuthService.authenticate` разрешает его, `require_teacher` и `require_student` проверяют роль. Ролью защищены `/users`, `/materials`, `POST /materials/{material_id}/tests`, `/tests`, `/questions`, проверка попыток (`GET /results`, `GET /results/{id}/answers`, `POST /answers/{id}/llm-check`, `POST /results/{id}/grade`) и действия над назначениями; `GET /assignments/my` и все четыре эндпоинта прохождения (`start`, `GET /results/{id}`, `PUT .../answers/{qid}`, `submit`) доступны только студенту и отбирают по `student_id` из токена. Владение проверяется в SQL: материал и тест — по `teacher_id`, назначение, проверяемая попытка и ответ — через `test.teacher_id`, попытка студента — через `assignments.student_id`, поэтому чужой объект выглядит как отсутствующий (`404`). `GET /health` не требует токена и проверяет только доступность БД.

## Команды
Запускать из корня репозитория; `src` должен быть импортируемым (editable/установка через `uv sync`).

| Каноническая | В окружении агента (Windows) |
|---|---|
| `uv sync` | `uv sync` (глобальный `uv`; в venv нет `uv.exe`) |
| `python -m testlab` | `.\.venv\Scripts\python.exe -m testlab` |
| `testlab-init-db [--reset]` | `.\.venv\Scripts\testlab-init-db.exe [--reset]` |
| `uv run ruff check .` | `.\.venv\Scripts\python.exe -m ruff check . --no-cache` |
| `uv run pytest -q` | `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` |
| `uv run mypy` | `.\.venv\Scripts\python.exe -m mypy` |
| `uv add <package>` | `uv add <package>` |

Примечания:
- `python -m testlab` идёт с `reload=True`; reload-супервизор требует именованных каналов, которые в песочнице запрещены — проверяй `main()` через `tests/test_startup.py`.
- `--no-cache` для ruff: `.ruff_cache` может быть read-only, иначе линтер падает с кодом 1 при «All checks passed».
- Тесты используют `.test-tmp/` (системный temp может быть read-only); `pytest-cacheprovider` отключён по той же причине.
- При `Could not acquire lock` задай `UV_CACHE_DIR=.uv-cache`.
- `mypy` настроен в `pyproject.toml` (`strict = true`, `files = ["src"]`): проверяется только `src/`,
  тесты не проверяются. `uv build` (sdist + wheel) на Windows падает внутри распаковки архива —
  известная особенность окружения, для артефакта используй `uv build --wheel`.

## Фронтенд
`frontend/` — отдельное приложение React + TypeScript + Vite, не часть Python-пакета: `src/api` (`http.ts` — единственная точка `fetch`, `types.ts`, модули запросов), `src/auth` (сессия в `localStorage`, `AuthProvider`, `RequireAuth`, `GuestOnly`), `src/components`, `src/pages`, `src/test` (моки и `renderApp`). Запросы идут на `/api`, прокси `server`/`preview` в `vite.config.ts` режет префикс и ведёт на `127.0.0.1:8000` — CORS и раздача статики в FastAPI не нужны. Тесты — `vitest` + Testing Library, пул `threads` (песочница запрещает `spawn`).

| Каноническая | В окружении агента (Windows) |
|---|---|
| `npm install` (из `frontend/`) | `cmd /c "npm install --cache .npm-cache"` |
| `npm run dev` | `cmd /c "npm run dev"` (фоновый job) |
| `npm test` | `cmd /c "node_modules\.bin\vitest.cmd run"` |
| `npm run build` | `cmd /c "node_modules\.bin\vite.cmd build"` |
| `npm run typecheck` | `cmd /c "node_modules\.bin\tsc.cmd --noEmit"` |

Примечания:
- `npm.ps1` заблокирован политикой выполнения Windows, поэтому `npm` вызывается через `cmd /c` или `npm.cmd`.
- `pnpm` не установлен; lock-файл — `package-lock.json`.
- Кеш npm держи в `frontend/.npm-cache` (`--cache .npm-cache`): каталог по умолчанию в `AppData` недоступен на запись.
- Пул `forks` у vitest падает с `spawn EPERM`; в `vite.config.ts` задан `pool: "threads"`.

## Стиль кода — Zen of Python
- Beautiful is better than ugly.
- Explicit is better than implicit.
- Simple is better than complex.
- Readability counts.
- Errors should never pass silently.

Типизация: аннотируй все публичные функции и модели; предпочитай `str | None` вместо `Optional[str]`. Код в `src/` обязан проходить `uv run mypy` (strict) — проверка машинная, а не на доверии. Если параметр по контракту слоёв не имеет имени типа (роутеры не импортируют `models`), это `Any` с комментарием, а не молчание. Доменные ошибки идут в `errors.py`, а не в голый `Exception`. Комментарии должны быть краткими.

## Перед изменением
1. Вписывается в текущую архитектуру — приступай.
2. Нужна небольшая адаптация — сделай, назвав что и почему.
3. Нужно крупное изменение архитектуры — остановись и спроси пользователя.

**Не** перестраивай архитектуру молча ради одной фичи, не перемещай логику между слоями и не редактируй файлы вне области запроса.