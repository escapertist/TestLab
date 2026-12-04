# TestLab

Сервис генерации и проверки тестов по учебным материалам: преподаватель загружает PDF, отдельным
запросом запускает генерацию, GigaChat составляет по тексту тест, тест проходит жизненный цикл
`draft → published → archived`, назначается студентам, студент проходит одну попытку, а преподаватель
проверяет открытые ответы и выставляет итог. Веб-интерфейс — в `frontend/`.

## Что уже работает

**Аутентификация и пользователи**

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me` — регистрация, вход и профиль по токену
  (токен-заглушка: `access_token` равен `id` пользователя вместо JWT).
- `GET /users?role=&limit=&offset=` — список пользователей с фильтром по роли и пагинацией; только
  роль `teacher`.

**Материалы (teacher, только свои)**

- `POST /materials` — загрузка PDF: проверка типа, размера и текстового слоя, сохранение файла и
  материала. Тест при загрузке не создаётся, модель не вызывается.
- `GET /materials` — список своих материалов с пагинацией.
- `GET /materials/{id}` — карточка материала с последним тестом (`test: null`, пока тестов нет).
- `GET /materials/{id}/file` — скачивание исходного PDF.
- `DELETE /materials/{id}` — удаление материала, файла и связанных тестов.

**Тесты (teacher, только свои)**

- `POST /materials/{id}/tests` — генерация теста по сохранённому файлу: текст → GigaChat → тест
  `draft` с вопросами и вариантами. Состав задаётся телом (`closed_count`, `open_count`,
  `options_count`; по умолчанию 5 + 2 + 4), сбой модели — `502` без сохранения теста. Тестов у
  материала может быть несколько.
- `GET /tests?material_id=&status=&limit=&offset=`, `GET /tests/{id}` — список своих тестов (без
  вопросов) и карточка с вопросами, вариантами и эталонными ответами.
- `PATCH /tests/{id}`, `POST /tests/{id}/publish|archive|restore`, `DELETE /tests/{id}` — переименование
  черновика и жизненный цикл `draft → published → archived`; удаление из любого статуса.

**Вопросы (teacher, только черновик)**

- `POST /tests/{id}/questions`, `PATCH /questions/{id}`, `DELETE /questions/{id}?cascade=` — добавление,
  правка и удаление вопросов; последний вопрос удаляется вместе с тестом только при `cascade=true`.

**Назначения**

- `POST /tests/{id}/assignments` — выдать опубликованный тест пачке студентов (до 100 за раз).
- `GET /tests/{id}/assignments` — кто назначен на тест.
- `GET /assignments/my` — назначения студента вместе с состоянием попытки.
- `DELETE /assignments/{id}` — отменить назначение, пока попытка не сдана.

**Прохождение (student)**

- `POST /assignments/{id}/start` — начать попытку; повторный вызов возвращает уже начатую.
- `GET /results/{id}` — попытка с вопросами без правильности и своими ответами.
- `PUT /results/{id}/answers/{question_id}` — сохранить ответ (закрытый — вариант, открытый — текст).
- `POST /results/{id}/submit` — завершить попытку: автооценка закрытых вопросов без модели,
  предварительная проверка открытых ответов моделью best-effort.

**Проверка (teacher)**

- `POST /answers/check` — проверка списка ответов по эталону через GigaChat, ничего не сохраняет.
- `GET /results`, `GET /results/{id}/answers` — попытки по своим тестам и одна попытка с эталонами.
- `PATCH /answers/{id}` — оценка и комментарий к открытому ответу.
- `POST /answers/{id}/llm-check` — перепроверка открытого ответа моделью.
- `POST /results/{id}/grade` — итог `auto_score + Σ teacher_score`.

**Служебное**

- `GET /health` — проверка доступности БД, без авторизации.

Полный контракт: `docs/API.md` — эндпоинты, `docs/API_detailed.md` — схемы запросов и ответов.

## Запуск

```powershell
uv sync
testlab-init-db          # создаёт схему; --reset пересоздаёт
python -m testlab        # uvicorn на http://127.0.0.1:8000, документация на /docs
```

`.env` в корне нужен только для секретов и необязательных переопределений: он в `.gitignore` и
создаётся вручную. Все параметры (`DB_URL`, `UPLOADS_DIR`, `UPLOADS_MAX_BYTES`, `GIGACHAT_*`)
имеют безопасные дефолты в `src/testlab/config/` — без `.env` сервис запускается.

`GIGACHAT_CREDENTIALS` (`client_id:secret` в base64) обязателен для генерации: без него
`POST /materials/{id}/tests` вернёт `502`. Загрузке, списку, карточке и скачиванию он не нужен.

## Установка через pip

Пакет собирается PEP 517-бэкендом `uv_build` и ставится обычным `pip`. Требуется **Python 3.15**:
`requires-python = ">=3.15"`, `.python-version` фиксирует ту же версию, поэтому на более старых
интерпретаторах `pip` откажется ставить проект.

```powershell
python -m pip install .          # из корня репозитория
python -m pip install -e .       # редактируемая установка для разработки
testlab                          # консольная команда после установки
testlab-init-db --reset
```

`uv sync` остаётся основным путём для разработки: он же ставит dev-зависимости (pytest, ruff, mypy).

## Фронтенд

Веб-интерфейс преподавателя и студента живёт в `frontend/` (React + TypeScript + Vite). Бэкенд он не меняет:
запросы уходят на относительный `/api`, а dev-сервер и предпросмотр проксируют их на
`http://127.0.0.1:8000` с отрезанием префикса.

```powershell
cd frontend
npm install              # в PowerShell с запрещёнными .ps1-скриптами: npm.cmd install
npm run dev              # http://127.0.0.1:5173
npm run build            # сборка в frontend/dist
npm run preview          # предпросмотр сборки на http://127.0.0.1:4173
```

Сначала должен быть запущен API (`python -m testlab`), иначе интерфейс покажет «Нет связи с
сервером». Открывать `frontend/dist/index.html` файлом нельзя: без прокси Vite запросы к `/api` не
дойдут до сервера. Адрес API можно задать явно переменной `VITE_API_BASE` (например, для стенда с
включённым CORS).

Проверки фронтенда:

```powershell
cd frontend
npm test                 # vitest
npm run typecheck        # tsc --noEmit
```

## Проверки

```powershell
python -m pytest -q            # тесты домена, сервисов, репозиториев и HTTP
python -m ruff check .         # линтер
python -m mypy                 # типы: strict по src/ (конфигурация в pyproject.toml)
```

## Архитектура

Четыре слоя и явные границы: `routers → services → repositories → models`, плюс `schemas`
(Pydantic-контракты), `infrastructure` (PDF и файловое хранилище), `llm` (транспорт GigaChat,
промпт и правила разбора ответа — единственный каталог, названный по теме), `dependencies` (сборка
зависимостей). Перечисления живут в `models/enums.py`: это типы колонок БД. Одна транзакция на use
case через `UnitOfWork`, доменные ошибки маппятся в HTTP централизованно, правила зависимостей между
слоями закреплены тестом `tests/test_imports.py`. Подробности — в `AGENTS.md`.

## Коллекции

Тип коллекции выбирается по операции, которую она обслуживает: порядок, поиск по ключу или проверка
вхождения. Выбор закреплён в аннотациях, поэтому виден и в коде, и в подсказках IDE.

| Тип | Где | Что хранит | Почему именно он |
|---|---|---|---|
| `list` | [schemas/test.py:121](src/testlab/schemas/test.py#L121), [models/test.py:37](src/testlab/models/test.py#L37) | вопросы теста и варианты ответа | порядок значим (`order_index`), нужны индексация, срезы и `len()`; вопросы могут повторяться по тексту, поэтому `set` потерял бы и порядок, и повторы |
| `tuple` | [repositories/material.py:19](src/testlab/repositories/material.py#L19), [services/result.py:247](src/testlab/services/result.py#L247) | пара `(items, total)` и ответы в порядке вопросов | неизменяемый снимок на момент чтения: распаковка `items, total = ...` без мутаций, случайный `append` не пройдёт проверку типов |
| `dict` | [services/grading.py:105](src/testlab/services/grading.py#L105), [repositories/result.py:32](src/testlab/repositories/result.py#L32) | оценки и попытки по id | поиск O(1) вместо линейного прохода; в `list_by_assignment_ids` словарь собирает попытки пачки назначений одним запросом вместо N+1 |
| `set` | [repositories/assignment.py:62](src/testlab/repositories/assignment.py#L62), [infrastructure/storage.py:13](src/testlab/infrastructure/storage.py#L13) | id уже назначенных студентов, белый список расширений | проверка вхождения O(1), дубликатов по определению нет; `frozenset` вместо `set` для константы — её нельзя изменить из кода |
| `Mapping` | [services/result.py:52](src/testlab/services/result.py#L52) | баллы за ответы в готовой попытке | наружу отдаётся только чтение: сервис не должен менять чужой словарь |

Генераторы стоят там, где нужен поток, и собственный итератор при этом не нужен: `get_db`
([database.py:42](src/testlab/database.py#L42)) отдаёт сессию ровно на один запрос, `lifespan`
([__main__.py:25](src/testlab/__main__.py#L25)) держит инициализацию и остановку, `iter_imports`
([tests/test_imports.py:54](tests/test_imports.py#L54)) лениво обходит дерево импортов. Класс с
`__iter__`/`__next__` для этого не нужен: все обходы идут либо по уже готовым коллекциям, либо по
потоку из БД или файла.

## Документация

- `docs/API.md` — эндпоинты: кому можно, что делает, коды ответов, примеры.
- `docs/API_detailed.md` — схемы запросов и ответов: поля, границы значений, правила проверки.
- `docs/er.md` — ER-модель данных.
- `docs/sql_scripts.sql` — справочный DDL под текущие модели.
- `AGENTS.md` — правила разработки и слоистой архитектуры.
