# API TestLab — контракты эндпоинтов

Формат карточки: **эндпоинт — зачем нужен**, затем `Request` и `Response`. Статусы:

- **реализовано** — контракт снят с кода (`src/testlab/routers`, `schemas`).
- **план (change)** — зафиксировано в активном change `openspec/changes/tests-lifecycle-endpoints`.
- **план** — только из `docs/API.md`, OpenSpec-артефакта нет; контракт черновой.

## 0. Соглашения

| Что | Как |
|---|---|
| База | `http://127.0.0.1:8000`, без версионного префикса |
| Тело | JSON, кроме `POST /materials` — `multipart/form-data` |
| Время | ISO 8601 UTC с `Z`: `2026-11-24T10:15:30Z` |
| Идентификаторы | UUID (`String(36)` в БД) |
| Пагинация | `limit` 1..100 (по умолчанию 20), `offset` >= 0, иначе `422` |
| Ошибка | `{"detail": "текст"}`; `422` — стандартный формат FastAPI (`detail: [{loc, msg, type}]`) |
| Авторизация | `Authorization: Bearer <access_token>`, токен = `id` пользователя (заглушка вместо JWT) |

Общие коды: `401` — токен не передан, не UUID или пользователь не найден; `403` — роль не `teacher`;
`404` — объекта нет **или он чужой**; `422` — невалидное тело/параметры; `500` — сбой персистентности;
`502` — ошибка GigaChat.

## 1. Схемы

### `UserOut`

- `id` — UUID
- `username` — str, 3–64
- `full_name` — str, 2–255
- `role` — `teacher` | `student`
- `created_at` — datetime

### `UserLoginResponse` = `UserOut` + `access_token` (str, равен `id` пользователя) + `token_type` (`"bearer"`)

### `UserSummaryOut` = `id`, `username`, `full_name`, `role` — элемент списка пользователей

### `MaterialOut`

- `id` — UUID
- `title` — str
- `filename` — str
- `is_uploaded` — bool
- `created_at` — datetime

`file_path` не отдаётся ни в одном ответе.

### `MaterialDetailOut` = `MaterialOut` + `test`: `TestOut` | null

### `MaterialListOut` = `items`: `MaterialOut[]`, `total`: int

### `ClosedOptionOut`

- `id` — UUID
- `text` — str
- `is_correct` — bool
- `order_index` — int

### `QuestionOut`

- `id` — UUID
- `type` — `closed` | `open`
- `text` — str
- `points` — float
- `order_index` — int
- `reference_answer` — str | null (только `open`)
- `options` — `ClosedOptionOut[]` (только `closed`)

### `TestOut`

- `id` — UUID
- `material_id` — UUID
- `material_title` — str: название материала, по которому сгенерирован тест
- `title` — str
- `status` — `draft` | `published` | `archived`
- `generation_params` — объект: `model`, `closed_count`, `open_count`, `options_count`, `text_chars`, `text_truncated`
- `questions` — `QuestionOut[]` по `order_index`

<!-- Сейчас TestOut НЕ содержит material_id и created_at; change их добавляет, docs/API.md уже их показывает. -->
<!-- points в БД default 1.0, генерация баллы не выставляет — у всех вопросов 1.0, хотя docs/API.md рисует 3 у открытого. -->
<!-- change упоминает RubricOut и колонку questions.source («уже есть»), но в модели Question.source нет, RubricOut нет, рубрик нет: эталон открытого лежит в reference_answer. Контракт рубрик не определён. -->

### `TestSummaryOut` (план) — элемент списка тестов

- `id` — UUID
- `material_id` — UUID
- `material_title` — str
- `title` — str
- `status` — `draft` | `published` | `archived`
- `created_at` — datetime

Без `questions`: список не тянет вопросы из БД.

### `TestListOut` (план) = `items`: `TestSummaryOut[]`, `total`: int

### `TestCreateRequest`

- `title` — str | null, 1–255 (null → название из ответа модели)
- `closed_count` — int >= 0, по умолчанию 5
- `open_count` — int >= 0, по умолчанию 2
- `options_count` — int 2–10, по умолчанию 4
- сумма `closed_count + open_count` — 1..20

### `TestUpdateRequest` (план) — `{title}`: str 1–255, `extra="forbid"`

### `CheckRequest` — `answers`: `CheckItem[]`, 1..20 элементов

`CheckItem`: `question_id` (UUID), `question` (непустой str), `correct_answer` (непустой str),
`user_answer` (str, может быть пустым).

### `CheckResult` = `CheckItem` + `is_correct`: bool
### `CheckResponse` = `answers`: `CheckResult[]` — тот же порядок, что в запросе

### `AssignmentOut` (план)

- `id` — UUID
- `test_id` — UUID
- `student_id` — UUID
- `assigned_by` — UUID
- `status` — str (`assigned`)
- `created_at` — datetime

<!-- enums для Assignment.status нет; полный набор значений из docs/API.md не определён. -->

### `ResultOut`

- `id` — UUID
- `assignment_id` — UUID
- `test_id` — UUID
- `status` — `in_progress` | `auto_checked` | `graded`
- `auto_score` — float | null
- `final_score` — float | null

### `TeacherResultOut` = `ResultOut` + проверка

- `test_title` — str
- `student` — `UserSummaryOut`
- `graded_at` — datetime | null
- `created_at` — datetime

### `TeacherAnswerOut`

- `id` — UUID
- `question_id` — UUID
- `selected_option_id` — UUID | null
- `answer_text` — str | null
- `is_correct_auto` — bool | null
- `llm_score` — float | null: `points` при верном ответе модели, иначе `0`
- `llm_feedback` — str | null
- `teacher_score` — float | null
- `teacher_comment` — str | null

### `ResultReviewOut` = `TeacherResultOut` + `items`

- `items` — `[{question: QuestionOut, answer: TeacherAnswerOut | null}]`: по элементу на каждый вопрос
  теста, `answer: null` — студент не отвечал

### `AnswerGradeRequest`

- `teacher_score` — float >= 0; верхняя граница — `points` вопроса
- `teacher_comment` — str | null
- `extra="forbid"`

## 2. Аутентификация

### 2.1 `POST /auth/register` — регистрирует пользователя с выбранной ролью, создаёт аккаунт

**реализовано** · `201`

- **Request:** JSON
  - `username` — str 3–64, `^[a-zA-Z0-9_.-]+$`
  - `password` — str 8–128
  - `full_name` — str 2–255
  - `role` — `teacher` | `student`, по умолчанию `student`
- **Response:** `201` → `UserOut`
- **Ошибки:** `400` — username занят, `422`

### 2.2 `POST /auth/login` — проверяет пароль и выдаёт токен вместе с профилем

**реализовано** · `200`

- **Request:** JSON
  - `username` — str 3–64
  - `password` — str 1–128
- **Response:** `200` → `UserLoginResponse`
- **Ошибки:** `401` — неверный логин или пароль, `422`

### 2.3 `GET /auth/me` — отдаёт профиль по токену: клиент узнаёт, кто залогинен и какая роль

**реализовано** · `200`

- **Request:** заголовок `Authorization: Bearer <access_token>`, тела нет
- **Response:** `200` → `UserOut`
- **Ошибки:** `401`

## 3. Пользователи — реализовано

### 3.1 `GET /users?role=&limit=&offset=` — список пользователей, чтобы преподаватель выбрал студентов для назначения

**реализовано** · `200`

- **Request:** query `role` (необязателен; `teacher` | `student`), `limit` 1..100 (по умолчанию 20),
  `offset` >= 0
- **Response:** `200` → `{items: UserSummaryOut[], total: int}`, сортировка по `full_name`, затем `id`
- **Ошибки:** `401`, `403` — роль не `teacher`, `422` — невалидные параметры
- **Комментарий:** `password_hash` и `created_at` в элемент списка не попадают; `total` считает
  отфильтрованное количество.

## 4. Материалы (teacher, только свои)

### 4.1 `POST /materials` — загружает PDF-материал и сохраняет его, без вызова модели

**реализовано** · `201`

- **Request:** `multipart/form-data`
  - `file` — PDF (`.pdf`, `application/pdf`), <= `UPLOADS_MAX_BYTES` (10 МБ), непустой, с текстовым слоем
  - `title` — str 1–255
  - `teacher_id` берётся из токена, не из тела
- **Response:** `201` → `MaterialOut`
- **Ошибки:** `400` — не PDF / пустой / нет текстового слоя, `401`, `403`, `413` — больше лимита,
  `500` — файл уже записан на диск удаляется компенсацией

### 4.2 `GET /materials?limit=&offset=` — список своих материалов для выбора, по чему генерировать тест

**реализовано** · `200`

- **Request:** query `limit` 1..100 (20), `offset` >= 0
- **Response:** `200` → `MaterialListOut`, сортировка `created_at desc, id desc`
- **Ошибки:** `401`, `403`, `422`

### 4.3 `GET /materials/{material_id}` — карточка материала с вложенным тестом; главный экран преподавателя

**реализовано** · `200`

- **Request:** path `material_id` (UUID)
- **Response:** `200` → `MaterialDetailOut`, `test` — тест материала или `null`, пока теста нет
- **Ошибки:** `401`, `403`, `404`, `422`
- **Комментарий:** `test` — единственный/последний тест материала; change добавляет правило «последний
  по `created_at`», сейчас `get_by_material` тоже берёт последний.

### 4.4 `GET /materials/{material_id}/file` — скачивает исходный PDF материала

**реализовано** · `200`

- **Request:** path `material_id` (UUID)
- **Response:** `200` → бинарь `application/pdf`, `Content-Disposition: attachment; filename="<filename>"`
- **Ошибки:** `401`, `403`, `404` — материала нет или файла нет на диске, `422`

### 4.5 `DELETE /materials/{material_id}` — удаляет материал, его файл и связанные тесты

**реализовано** · `204`

- **Request:** path `material_id` (UUID)
- **Response:** `204` без тела; каскадно уходят тесты, вопросы и варианты
- **Ошибки:** `401`, `403`, `404`, `422`, `500`
- **Комментарий:** файл удаляется best-effort после коммита (`unlink(missing_ok=True)`), отсутствие
  файла удаление не ломает.

### 4.6 `POST /materials/{material_id}/tests` — генерирует тест по тексту материала через GigaChat и сохраняет его

**реализовано** · `201`

- **Request:** тело необязательно, `TestCreateRequest` (см. §1)
- **Response:** `201` → `TestOut`, статус `draft`, вопросы и варианты на месте
- **Ошибки:** `400` — в PDF нет текста, `401`, `403`, `404` — материал чужой/нет файла, `409` — тест
  уже создан, `422` — состав вне 1..20 или `options_count` вне 2..10, `500`, `502` — GigaChat недоступен
  или нарушил состав (тест не сохраняется). Без `GIGACHAT_CREDENTIALS` — `502`.
- **Комментарий:** `409` сейчас блокирует **любой** существующий тест (`get_by_material`); по change —
  только `draft`/`published`, архивный не блокирует.

## 5. Тесты (teacher, только свои)

Жизненный цикл: `draft` --> `published` --> `archived`; удаление — из любого статуса.

### 5.1 `GET /tests?material_id=&status=&limit=&offset=` — список своих тестов с фильтрами, чтобы видеть все тесты, а не только тест в карточке материала

**план (change)** · `200`

- **Request:** query `material_id` (UUID, опц.), `status` (`draft`|`published`|`archived`, опц.), `limit`, `offset`
- **Response:** `200` → `TestListOut`, сортировка `created_at desc, id desc`, без `questions`
- **Ошибки:** `401`, `403`, `422` — в т.ч. неизвестный `status`

### 5.2 `GET /tests/{test_id}` — карточка теста с вопросами, вариантами и эталонами

**план (change)** · `200`

- **Request:** path `test_id` (UUID)
- **Response:** `200` → `TestOut` (после change — с `material_id` и `created_at`)
- **Ошибки:** `401`, `403`, `404` — нет или чужой

### 5.3 `PATCH /tests/{test_id}` — переименовывает черновик перед публикацией

**план (change)** · `200`

- **Request:** JSON `TestUpdateRequest`: `title` 1–255, `extra="forbid"` — `generation_params` и прочее дают `422`
- **Response:** `200` → `TestOut` с новым названием, статус остаётся `draft`
- **Ошибки:** `401`, `403`, `404`, `409` — `published`/`archived`, `422`

### 5.4 `POST /tests/{test_id}/publish` — публикует черновик: с этого момента тест неизменяем и его можно назначать

**план (change)** · `200`

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: published`
- **Ошибки:** `400` — нет ни одного вопроса (статус остаётся `draft`), `401`, `403`, `404`,
  `409` — уже `published`/`archived`
- **Комментарий:** обратного перехода `published` → `draft` нет.

### 5.5 `POST /tests/{test_id}/archive` — уводит опубликованный тест в архив, освобождая материал для нового теста

**план (change)** · `200`

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: archived`
- **Ошибки:** `401`, `403`, `404`, `409` — статус `draft` или уже `archived`

### 5.6 `DELETE /tests/{test_id}` — удаляет тест с вопросами и вариантами; материал и файл остаются

**план (change)** · `204`

- **Request:** path `test_id` (UUID)
- **Response:** `204` без тела; после удаления карточка материала отдаёт `test: null`
- **Ошибки:** `401`, `403`, `404`
- **Комментарий:** удаление разрешено в любом статусе, серверных `409` нет; назначения, попытки и
  ответы удаляются каскадно, потерю подтверждает диалог на клиенте.

### 5.7 `POST /tests/{test_id}/restore` — возвращает архивный тест в черновик

**реализовано** · `200`

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: draft`; вопросы, варианты и эталоны не меняются
- **Ошибки:** `401`, `403`, `404`, `409` — статус не `archived` или у теста есть назначения
- **Комментарий:** назначенный тест в черновик не возвращается, поэтому его содержимое неизменяемо;
  после отмены всех назначений `restore` снова проходит.

## 6. Вопросы (teacher) — реализовано

<!-- Change test-questions-crud: три эндпоинта, порядок и баллы не настраиваются, последний вопрос удаляет тест при cascade. -->

Правила общие для всех трёх эндпоинтов: править можно только `draft` (иначе `409`), чужой тест или
вопрос выглядит как отсутствующий (`404`), `points` у всех вопросов `1.0`, `order_index` изменить
нельзя.

### 6.1 `POST /tests/{test_id}/questions` — добавляет вопрос в черновик: закрытый с вариантами или открытый с эталоном

**реализовано** · `201`

- **Request:** JSON
  - `type` — `closed` | `open`
  - `text` — непустой str
  - для `closed`: `options` — `[{text, is_correct, order_index?}]`, минимум 2 варианта, ровно один
    `is_correct`; `order_index` варианта игнорируется — порядок задаёт массив
  - для `open`: `reference_answer` — непустой str
- **Response:** `201` → `QuestionOut` с `id`, `points: 1.0` и `order_index` на единицу больше текущего
  максимума в тесте
- **Ошибки:** `400` — у `closed` меньше двух вариантов или не ровно один `is_correct`, у `open` пустой
  `reference_answer`, в тесте уже 20 вопросов; `401`, `403`, `404`, `409` — тест не `draft`; `422` —
  `points`, `order_index` или неизвестное поле в теле, пустой `text`
- **Комментарий:** `points` и `order_index` из `docs/API.md`-плана убраны: баллы одинаковые у всех
  вопросов, порядок не переставляется.

### 6.2 `PATCH /questions/{question_id}` — правит формулировку, варианты закрытого вопроса или эталон открытого

**реализовано** · `200`

- **Request:** JSON, все поля опциональны: `text`, `options` (замена набора целиком, правила те же,
  что в 6.1), `reference_answer`
- **Response:** `200` → `QuestionOut`; `id`, `type`, `points` и `order_index` не меняются
- **Ошибки:** `400` — `options` у открытого вопроса, `reference_answer` у закрытого, нарушен состав
  вариантов; `401`, `403`, `404`, `409` — тест не `draft`; `422` — пустое тело, `points`, `order_index`,
  `type` или неизвестное поле
- **Комментарий:** тип вопроса фиксируется при создании — `closed` не превращается в `open`.

### 6.3 `DELETE /questions/{question_id}` — удаляет вопрос вместе с вариантами, последний — вместе с тестом

**реализовано** · `200`

- **Request:** path `question_id` (UUID), query `cascade` (bool, по умолчанию `false`)
- **Response:** `200` → `{"test_deleted": false}` — вопрос и его варианты удалены, `order_index`
  соседей не пересчитывается; `{"test_deleted": true}` при `cascade=true` для последнего вопроса —
  тест удалён вместе с вопросами и вариантами, материал и файл остаются, карточка материала отдаёт
  `test: null`
- **Ошибки:** `401`, `403`, `404`, `409` — тест не `draft` или последний вопрос без `cascade`;
- **Комментарий:** `cascade=true` на не-последнем вопросе просто удаляет вопрос (`test_deleted:
  false`). Диалог «удалить тест?» — на клиенте: `409` без `cascade` защищает от удаления теста при
  устаревшем экране.

## 7. Назначения — реализовано

### 7.1 `POST /tests/{test_id}/assignments` — выдаёт опубликованный тест пачке студентов

**реализовано** · `201`

- **Request:** JSON `{"student_ids": [<uuid>, ...]}` — от 1 до 100, повтор означает одного студента
- **Response:** `201` → `{items: AssignmentOut[], total: int}`
- **Ошибки:** `400` — неизвестный идентификатор или преподаватель в пачке, `401`, `403`, `404` — чужой
  тест, `409` — тест не `published` или часть студентов уже назначена, `422` — размер пачки
- **Комментарий:** пачка атомарна: при `400` и `409` не создаётся ничего. Список «какие именно уже
  назначены» не отдаётся — формат `detail` под это не определён.

### 7.2 `GET /tests/{test_id}/assignments` — кто назначен на тест, для карточки теста

**реализовано** · `200`

- **Request:** path `test_id` (UUID)
- **Response:** `200` → `{items: AssignmentOut[], total: int}`, порядок выдачи: `created_at`, затем `id`
- **Ошибки:** `401`, `403`, `404` — тест не найден или чужой
- **Комментарий:** доступно в любом статусе теста: архив не стирает историю выдачи. Пагинации нет —
  назначение одного теста не растёт до размеров каталога.

### 7.3 `GET /assignments/my` — мои назначения у студента, сразу с названием и статусом теста

**реализовано** · `200`

- **Request:** тела и query нет
- **Response:** `200` → `{items: [MyAssignmentOut], total: int}`, свежие сверху: `created_at` по
  убыванию, затем `id` по убыванию
- **Ошибки:** `401`, `403` — роль не `student`
- **Комментарий:** отбор по `student_id` из токена, поэтому чужие назначения не попадают в ответ.
  Назначение на архивный тест остаётся в списке с `test_status: archived`. `result_id` и
  `result_status` заполнены, если попытка начата: клиент различает «не начата», «в процессе» и
  «сдана», а сданную попытку открывает по `result_id`, не вызывая `start`.

### 7.4 `DELETE /assignments/{assignment_id}` — отменяет назначение

**реализовано** · `204`

- **Request:** path `assignment_id` (UUID)
- **Response:** `204` без тела
- **Ошибки:** `401`, `403`, `404` — назначения нет или тест чужой, `409` — попытка уже сдана
- **Комментарий:** повторная отмена — `404`. После отмены студента можно назначить снова. Сданную
  попытку отменить нельзя: `409`, назначение и результат остаются. Незавершённая попытка удаляется
  вместе с назначением.

### `AssignmentOut`

- `id` — UUID
- `test_id` — UUID
- `student` — `UserSummaryOut`: `id`, `username`, `full_name`, `role`
- `created_at` — datetime

### `MyAssignmentOut`

- `id` — UUID
- `test_id` — UUID
- `test_title` — str
- `test_status` — `draft` | `published` | `archived`
- `created_at` — datetime
- `result_id` — UUID | null, попытки нет — `null`
- `result_status` — `in_progress` | `auto_checked` | `graded` | null

## 8. Прохождение теста (student) — реализовано

Все пути требуют роль `student` (`403` для `teacher`, `401` без токена). Чужое назначение и чужая
попытка — `404`: владение проверяется по `student_id` из токена, существование объекта не утекает.

### 8.1 `POST /assignments/{assignment_id}/start` — начинает попытку; повторный вызов возвращает незавершённую

**реализовано** · `201` / `200`

- **Request:** без тела
- **Response:** `201` → `ResultOut` (новая попытка) или `200` → `ResultOut` (уже начатая):
  `{id, assignment_id, test_id, status, auto_score, final_score}`
- **Ошибки:** `401`, `403` — роль не `student`, `404` — назначения нет или оно чужое, `409` — попытка
  уже сдана
- **Комментарий:** по одному назначению `UNIQUE(assignment_id)` держит одну попытку. Статус теста не
  проверяется: назначение бывает только у `published`, а в `draft` тест с назначениями не вернуть,
  поэтому архивный тест студент начать может.

### 8.2 `GET /results/{result_id}` — состояние попытки: вопросы без правильных ответов плюс сохранённые ответы

**реализовано** · `200`

- **Request:** path `result_id` (UUID)
- **Response:** `200` → `{id, assignment_id, test_id, test_title, status, auto_score, final_score,
  questions: [{id, type, text, points, order_index, options: [{id, text, order_index}]}],
  answers: [{question_id, selected_option_id?, answer_text?}]}`
- **Ошибки:** `401`, `403`, `404` — нет или чужой
- **Комментарий:** `is_correct`, `reference_answer` и `is_correct_auto` не отдаются ни до, ни после
  сдачи — итог виден в `auto_score`. Ответы идут в порядке вопросов теста.

### 8.3 `PUT /results/{result_id}/answers/{question_id}` — сохраняет ответ на вопрос; повторный вызов перезаписывает

**реализовано** · `200`

- **Request:** JSON `AnswerSaveRequest` — ровно одно поле: `closed`: `{"selected_option_id": "<uuid>"}`;
  `open`: `{"answer_text": "..."}`; `extra="forbid"`
- **Response:** `200` → `{question_id, selected_option_id?, answer_text?}`
- **Ошибки:** `400` — тип ответа не соответствует типу вопроса или вариант не принадлежит вопросу,
  `401`, `403`, `404` — вопроса нет в тесте попытки, `409` — попытка уже сдана, `422` — оба поля или
  ни одного
- **Комментарий:** идемпотентность держится на уникальности `(result_id, question_id)`; гонка двух
  `PUT` не создаёт второй строки.

### 8.4 `POST /results/{result_id}/submit` — завершает попытку и сразу проверяет закрытые вопросы

**реализовано** · `200`

- **Request:** без тела
- **Response:** `200` → `ResultOut`; `status: auto_checked` всегда, `final_score: null` — итог
  выставляет преподаватель, в том числе когда открытых вопросов нет
- **Ошибки:** `401`, `403`, `404`, `409` — уже сдана
- **Комментарий:** `auto_score` — сумма `points` закрытых вопросов с верным вариантом, вопрос без
  ответа даёт `0`; для закрытых модель не вызывается. Открытые ответы проверяются моделью best-effort
  и по очереди: `llm_score` = `points` или `0`, `llm_feedback` — аргумент модели; ответ `429` от
  провайдера повторяется до трёх раз, а сбой по одному ответу не мешает проверке остальных. Сбой
  модели не блокирует сдачу и оставляет `llm_*` пустыми — тогда преподаватель добирает вердикт
  `POST /answers/{answer_id}/llm-check`. Пустая попытка разрешена: `auto_score = 0`. `graded` и
  `final_score` появляются только после проверки преподавателем — раздел 9.

## 9. Проверка ответов

### 9.1 `POST /answers/check` — проверяет список ответов по эталону через GigaChat, ничего не сохраняет

**реализовано** · `200`

- **Request:** JSON `CheckRequest`
  - `answers` — `CheckItem[]`, 1..20:
    - `question_id` — UUID
    - `question` — непустой str
    - `correct_answer` — непустой str
    - `user_answer` — str, может быть пустым
- **Response:** `200` → `CheckResponse`: те же элементы в исходном порядке + `is_correct`
- **Ошибки:** `401`, `403`, `422`, `502` — GigaChat недоступен или вернул невалидный вердикт
- **Комментарий:** один вызов модели на элемент — до 20 последовательных вызовов, `502` на первом
  сбое прерывает весь запрос; эндпоинт stateless.

### 9.2 `GET /results?test_id=&assignment_id=&status=&limit=&offset=` — попытки по своим тестам, чтобы видеть, что сдано и что ждёт проверки

**реализовано** · `200`

- **Request:** query `test_id` (UUID), `assignment_id` (UUID), `status`, `limit` 1..100 (по умолчанию
  20), `offset` >= 0
- **Response:** `200` → `{items: TeacherResultOut[], total: int}`; элемент — `{id, assignment_id,
  test_id, test_title, student, status, auto_score, final_score, graded_at, created_at}`,
  `student` — `UserSummaryOut`
- **Ошибки:** `401`, `403`, `422`
- **Комментарий:** только попытки тестов преподавателя; порядок — `created_at` по убыванию, затем `id`.

### 9.3 `GET /results/{result_id}/answers` — попытка для проверки: вопросы с эталоном и сохранённые ответы

**реализовано** · `200`

- **Request:** path `result_id` (UUID)
- **Response:** `200` → `ResultReviewOut`: поля `TeacherResultOut` плюс `items: [{question:
  QuestionOut, answer: TeacherAnswerOut | null}]`; `TeacherAnswerOut` = `{id, question_id,
  selected_option_id?, answer_text?, is_correct_auto?, llm_score?, llm_feedback?, teacher_score?,
  teacher_comment?}`
- **Ошибки:** `401`, `403`, `404` — нет или чужое
- **Комментарий:** читается в любом статусе попытки; `answer: null`, если студент не отвечал.
  `QuestionOut` отдаёт эталон и `is_correct` вариантов, поэтому отдельный `AnswerOut` с правильными
  вариантами не нужен.

### 9.4 `PATCH /answers/{answer_id}` — ставит оценку и комментарий преподавателя к открытому ответу

**реализовано** · `200`

- **Request:** JSON `AnswerGradeRequest` — `{"teacher_score": 0.5, "teacher_comment": "..."}`;
  `extra="forbid"`, `teacher_score >= 0`
- **Response:** `200` → `TeacherAnswerOut` с `teacher_score`, `teacher_comment`, `llm_score`,
  `llm_feedback`
- **Ошибки:** `400` — закрытый ответ или `teacher_score` больше `points` вопроса, `401`, `403`,
  `404` — ответа нет или он чужой, `409` — попытка `in_progress` или `graded`, `422` — невалидное тело
- **Комментарий:** верхняя граница `teacher_score` — `points` вопроса, проверяется в сервисе;
  повторный `PATCH` перезаписывает оценку.

### 9.5 `POST /results/{result_id}/grade` — фиксирует итог: складывает автооценку с оценками открытых ответов

**реализовано** · `200`

- **Request:** без тела
- **Response:** `200` → `TeacherResultOut`: `status: "graded"`, `final_score = auto_score +
  Σ teacher_score`, заполненный `graded_at`
- **Ошибки:** `400` — не все отвеченные открытые ответы оценены, `401`, `403`, `404`, `409` — попытка
  `in_progress` или уже `graded`
- **Комментарий:** открытый вопрос без сохранённого ответа даёт `0` и не блокирует итог; `graded_by`
  заполняется текущим преподавателем, `graded_at` — временем фиксации.

### 9.6 `POST /answers/{answer_id}/llm-check` — перепроверяет открытый ответ моделью

**реализовано** · `200`

- **Request:** без тела
- **Response:** `200` → `TeacherAnswerOut` с обновлёнными `llm_score` и `llm_feedback`
- **Ошибки:** `400` — закрытый ответ, `401`, `403`, `404` — ответа нет или он чужой, `409` — попытка
  `in_progress` или `graded`, `502` — GigaChat недоступен или вернул невалидный вердикт
- **Комментарий:** нужен, когда при сдаче вердикт модели не сохранился (модель не ответила), а
  повторная сдача невозможна. `llm_score` = `points` при верном ответе, `0` иначе; `llm_feedback` —
  аргумент модели со ссылкой на эталон. Повторный вызов перезаписывает вердикт, при `502` прежние
  значения остаются.

## 10. Служебные

### 10.1 `GET /health` — проверяет, что сервис жив и БД отвечает

**реализовано** · `200`

- **Request:** без тела и без заголовка `Authorization`
- **Response:** `200` → `{"status": "ok"}`
- **Ошибки:** `503` → `{"detail": "База данных недоступна"}`
- **Комментарий:** один `SELECT 1`; токен не проверяется, поэтому произвольный `Authorization` не
  мешает ответу. Текст ошибки фиксированный и не содержит деталей драйвера.

## 11. Что проверить при валидации

1. `TestOut`: добавлять ли `material_id`/`created_at` (change) — сейчас в ответе их нет.
2. `points` у вопросов: решено — всегда `1.0`, поле не редактируется и в ответах остаётся.
3. «Рубрики» из спек `materials`/`tests-lifecycle`: в коде нет ни таблицы, ни схемы, ни замены `reference_answer`.
4. Порядок `400`/`409` у `POST /materials/{material_id}/tests` после ослабления правила `409`.
5. Блоки «план» закрыты: проверка преподавателем — change `teacher-grading`, `/health` — change
   `health-endpoint`.
6. `GET /users` — без него назначение теста не собрать: список студентов брать негде.
