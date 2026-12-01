# API TestLab — схемы запросов и ответов

Эндпоинты (метод, путь, кому можно, коды успеха) — в `docs/API.md`. Здесь — контракты данных: поля
схем, границы значений и правила, которые проверяет сервер. Схемы сняты с кода
(`src/testlab/schemas`, `src/testlab/routers`); все эндпоинты из `docs/API.md` реализованы.

## 0. Соглашения

| Что | Как |
|---|---|
| База | `http://127.0.0.1:8000`, без версионированного префикса |
| Тело | JSON, кроме `POST /materials` — `multipart/form-data` |
| Время | ISO 8601 UTC с `Z`: `2026-11-24T10:15:30Z` |
| Идентификаторы | UUID (`String(36)` в БД); в path и query — UUID, иначе `422` |
| Пагинация | `limit` 1..100 (по умолчанию 20), `offset` >= 0, иначе `422` |
| Ошибка | `{"detail": "текст"}`; `422` — стандартный формат FastAPI (`detail: [{loc, msg, type}]`) |
| Авторизация | `Authorization: Bearer <access_token>`, токен = `id` пользователя (заглушка вместо JWT) |

Коды: `401` — токена нет, он не UUID или такого пользователя нет; `403` — роль не подходит
(`teacher` или `student`); `404` — объекта нет **или он чужой**; `409` — действие недопустимо в
текущем статусе; `422` — невалидное тело или параметры; `500` — сбой персистентности (транзакция
откатывается); `502` — ошибка GigaChat; `503` — недоступна БД (`GET /health`).

## 1. Схемы

### 1.1 Пользователи

`UserRegisterRequest`:

- `username` — str 3–64, `^[a-zA-Z0-9_.-]+$`
- `password` — str 8–128
- `full_name` — str 2–255
- `role` — `teacher` | `student`, по умолчанию `student`

`UserLoginRequest`: `username` — str 3–64, `password` — str 1–128.

`UserOut`:

- `id` — UUID
- `username` — str
- `full_name` — str
- `role` — `teacher` | `student`
- `created_at` — datetime

`UserLoginResponse` = `UserOut` + `access_token` (str, равен `id` пользователя) + `token_type`
(`"bearer"`).

`UserSummaryOut` = `id`, `username`, `full_name`, `role` — элемент списков; `created_at` и
`password_hash` в него не попадают.

`UserListOut` = `items`: `UserSummaryOut[]`, `total`: int.

### 1.2 Материалы

`MaterialOut`:

- `id` — UUID
- `title` — str
- `filename` — str
- `is_uploaded` — bool
- `created_at` — datetime

`file_path` не отдаётся ни в одном ответе.

`MaterialDetailOut` = `MaterialOut` + `test`: `TestOut | null` — последний созданный тест материала.

`MaterialListOut` = `items`: `MaterialOut[]`, `total`: int.

### 1.3 Тесты и вопросы

`ClosedOptionOut`:

- `id` — UUID
- `text` — str
- `is_correct` — bool
- `order_index` — int

`QuestionOut`:

- `id` — UUID
- `type` — `closed` | `open`
- `text` — str
- `points` — float, всегда `1.0`
- `order_index` — int
- `reference_answer` — str | null (только `open`)
- `options` — `ClosedOptionOut[]` (только `closed`)

`TestOut`:

- `id` — UUID
- `material_id` — UUID
- `material_title` — str
- `title` — str
- `status` — `draft` | `published` | `archived`
- `generation_params` — объект: `model`, `closed_count`, `open_count`, `options_count`, `text_chars`,
  `text_truncated`
- `created_at` — datetime
- `questions` — `QuestionOut[]` по `order_index`

`TestSummaryOut` = `id`, `material_id`, `material_title`, `title`, `status`, `created_at`; без
`questions` — список не тянет вопросы из БД.

`TestListOut` = `items`: `TestSummaryOut[]`, `total`: int.

`TestCreateRequest`:

- `title` — str | null, 1–255 (`null` → название из ответа модели)
- `closed_count` — int >= 0, по умолчанию 5
- `open_count` — int >= 0, по умолчанию 2
- `options_count` — int 2–10, по умолчанию 4
- сумма `closed_count + open_count` — 1..20
- `extra="forbid"` не задан: неизвестные поля игнорируются

`TestUpdateRequest`: `title` — str 1–255, `extra="forbid"`.

`QuestionOptionInput`:

- `text` — непустой str
- `is_correct` — bool
- `order_index` — int >= 1 | null: **принимается и игнорируется**, порядок задаёт массив
- `extra="forbid"`

`QuestionCreateRequest`:

- `type` — `closed` | `open`
- `text` — непустой str
- `options` — `QuestionOptionInput[]` | null (только `closed`, минимум 2, ровно один `is_correct`)
- `reference_answer` — str | null (только `open`, непустой)
- `extra="forbid"`

`QuestionUpdateRequest`: `text` | `options` | `reference_answer`, все необязательные, но хотя бы одно
должно быть передано и не `null`; `extra="forbid"`.

`QuestionDeletedOut` = `test_deleted`: bool.

### 1.4 Назначения

`AssignmentCreateRequest`: `student_ids` — `UUID[]`, 1..100, `extra="forbid"`; повтор в теле означает
одного студента.

`AssignmentOut`:

- `id` — UUID
- `test_id` — UUID
- `student` — `UserSummaryOut`
- `created_at` — datetime

`AssignmentListOut` = `items`: `AssignmentOut[]`, `total`: int.

`MyAssignmentOut`:

- `id` — UUID
- `test_id` — UUID
- `test_title` — str
- `test_status` — `draft` | `published` | `archived`
- `created_at` — datetime
- `result_id` — UUID | null: `null`, пока попытка не начата
- `result_status` — `in_progress` | `auto_checked` | `graded` | null

`MyAssignmentListOut` = `items`: `MyAssignmentOut[]`, `total`: int.

### 1.5 Прохождение

`ResultOut`:

- `id` — UUID
- `assignment_id` — UUID
- `test_id` — UUID
- `status` — `in_progress` | `auto_checked` | `graded`
- `auto_score` — float | null
- `final_score` — float | null

`AttemptOptionOut` = `id`, `text`, `order_index`; без `is_correct`.

`AttemptQuestionOut` = `id`, `type`, `text`, `points`, `order_index`, `options`: `AttemptOptionOut[]`;
без `reference_answer`.

`AttemptAnswerOut` = `question_id` (UUID), `selected_option_id` (UUID | null), `answer_text`
(str | null).

`AnswerSaveRequest`:

- `selected_option_id` — UUID | null (только `closed`)
- `answer_text` — непустой str | null (только `open`)
- ровно одно из двух полей, `extra="forbid"`

`ResultDetailOut` = `ResultOut` + `test_title`: str, `questions`: `AttemptQuestionOut[]`, `answers`:
`AttemptAnswerOut[]` (в порядке вопросов теста).

### 1.6 Проверка

`TeacherResultOut` = `ResultOut` + `test_title`: str, `student`: `UserSummaryOut`, `graded_at`:
datetime | null, `created_at`: datetime.

`TeacherAnswerOut`:

- `id` — UUID
- `question_id` — UUID
- `selected_option_id` — UUID | null
- `answer_text` — str | null
- `is_correct_auto` — bool | null
- `llm_score` — float | null: `points` при верном ответе модели, иначе `0`
- `llm_feedback` — str | null
- `teacher_score` — float | null
- `teacher_comment` — str | null

`ReviewItemOut` = `question`: `QuestionOut`, `answer`: `TeacherAnswerOut | null` (`null` — студент не
отвечал).

`ResultReviewOut` = `TeacherResultOut` + `items`: `ReviewItemOut[]` — по элементу на каждый вопрос
теста.

`AnswerGradeRequest`:

- `teacher_score` — float >= 0; верхняя граница — `points` вопроса, проверяется в сервисе
- `teacher_comment` — str | null
- `extra="forbid"`

`CheckItem`: `question_id` (UUID), `question` (непустой str), `correct_answer` (непустой str),
`user_answer` (str, может быть пустым).

`CheckRequest` = `answers`: `CheckItem[]`, 1..20 элементов.

`CheckResult` = `CheckItem` + `is_correct`: bool.

`CheckResponse` = `answers`: `CheckResult[]` — тот же порядок, что в запросе.

### 1.7 Служебное

`HealthOut` = `status`: str (`"ok"`).

## 2. Аутентификация

### 2.1 `POST /auth/register` — регистрирует пользователя с выбранной ролью

- **Request:** `UserRegisterRequest`
- **Response:** `201` → `UserOut`
- **Ошибки:** `400` — username занят, `422`

### 2.2 `POST /auth/login` — проверяет пароль и выдаёт токен вместе с профилем

- **Request:** `UserLoginRequest`
- **Response:** `200` → `UserLoginResponse`
- **Ошибки:** `401` — неверный логин или пароль, `422`

### 2.3 `GET /auth/me` — профиль по токену

- **Request:** заголовок `Authorization: Bearer <access_token>`, тела нет
- **Response:** `200` → `UserOut`
- **Ошибки:** `401`

## 3. Пользователи

### 3.1 `GET /users?role=&limit=&offset=` — список пользователей для выбора студентов

- **Request:** query `role` (необязателен; `teacher` | `student`), `limit` 1..100 (по умолчанию 20),
  `offset` >= 0
- **Response:** `200` → `UserListOut`, сортировка по `full_name`, затем `id`
- **Ошибки:** `401`, `403` — роль не `teacher`, `422` — невалидные параметры

## 4. Материалы (teacher, только свои)

### 4.1 `POST /materials` — загружает PDF и сохраняет материал, без вызова модели

- **Request:** `multipart/form-data`
  - `file` — PDF: расширение `.pdf`, `Content-Type: application/pdf`, непустой, <=
    `UPLOADS_MAX_BYTES` (по умолчанию 10 МБ), с текстовым слоем
  - `title` — str 1–255
  - `teacher_id` берётся из токена, не из тела
- **Response:** `201` → `MaterialOut`
- **Ошибки:** `400` — не PDF, пустой, не читается `pypdf` или в нём нет текста; `401`, `403`; `413` —
  больше лимита; `422` — `title`; `500` — записанный файл удаляется компенсацией

### 4.2 `GET /materials?limit=&offset=` — список своих материалов

- **Request:** query `limit` 1..100 (по умолчанию 20), `offset` >= 0
- **Response:** `200` → `MaterialListOut`, сортировка `created_at desc, id desc`
- **Ошибки:** `401`, `403`, `422`

### 4.3 `GET /materials/{material_id}` — карточка материала с вложенным тестом

- **Request:** path `material_id` (UUID)
- **Response:** `200` → `MaterialDetailOut`; `test` — последний созданный тест материала или `null`,
  пока тестов нет
- **Ошибки:** `401`, `403`, `404`, `422`

### 4.4 `GET /materials/{material_id}/file` — скачивает исходный PDF

- **Request:** path `material_id` (UUID)
- **Response:** `200` → бинарь `application/pdf`, `Content-Disposition: attachment;
  filename="<filename>"`
- **Ошибки:** `401`, `403`, `404` — материала нет или файла нет на диске, `422`

### 4.5 `DELETE /materials/{material_id}` — удаляет материал, его файл и связанные тесты

- **Request:** path `material_id` (UUID)
- **Response:** `204` без тела; каскадно уходят тесты, вопросы и варианты
- **Ошибки:** `401`, `403`, `404`, `422`, `500`
- **Комментарий:** файл удаляется best-effort после коммита (`unlink(missing_ok=True)`), отсутствие
  файла удаление не ломает

### 4.6 `POST /materials/{material_id}/tests` — генерирует тест по тексту материала через GigaChat

- **Request:** тело необязательно, `TestCreateRequest`
- **Response:** `201` → `TestOut`, статус `draft`, вопросы и варианты сохранены
- **Ошибки:** `400` — в PDF нет текста, `401`, `403`, `404` — материал чужой или файла нет, `422` —
  состав вне 1..20, `options_count` вне 2..10, `title`; `500`; `502` — нет `GIGACHAT_CREDENTIALS`,
  GigaChat недоступен или вернул неверный состав (тест не сохраняется)
- **Комментарий:** каждый вызов создаёт новый тест, ограничения «один тест на материал» нет.
  `text_chars` и `text_truncated` в `generation_params` фиксируют, сколько текста ушло в модель
  (`GIGACHAT_MAX_INPUT_CHARS`, по умолчанию 20 000 символов)

## 5. Тесты (teacher, только свои)

Жизненный цикл: `draft` --> `published` --> `archived` --> `draft`; удаление — из любого статуса.

### 5.1 `GET /tests?material_id=&status=&limit=&offset=` — список своих тестов

- **Request:** query `material_id` (UUID, опц.), `status` (`draft` | `published` | `archived`, опц.),
  `limit` 1..100 (по умолчанию 20), `offset` >= 0
- **Response:** `200` → `TestListOut`, сортировка `created_at desc, id desc`, без `questions`
- **Ошибки:** `401`, `403`, `422` — в т.ч. неизвестный `status` или некорректный `material_id`

### 5.2 `GET /tests/{test_id}` — карточка теста с вопросами, вариантами и эталонами

- **Request:** path `test_id` (UUID)
- **Response:** `200` → `TestOut`
- **Ошибки:** `401`, `403`, `404` — нет или чужой

### 5.3 `PATCH /tests/{test_id}` — переименовывает черновик

- **Request:** `TestUpdateRequest`; `generation_params` и прочие поля дают `422`
- **Response:** `200` → `TestOut` с новым названием, статус остаётся `draft`
- **Ошибки:** `401`, `403`, `404`, `409` — `published`/`archived`, `422`

### 5.4 `POST /tests/{test_id}/publish` — публикует черновик

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: published`
- **Ошибки:** `401`, `403`, `404`, `409` — уже `published`/`archived`
- **Комментарий:** черновик всегда содержит хотя бы один вопрос (удаление последнего уносит тест),
  поэтому отдельной проверки «нет вопросов» нет

### 5.5 `POST /tests/{test_id}/archive` — уводит опубликованный тест в архив

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: archived`; вопросы, варианты и эталоны сохраняются
- **Ошибки:** `401`, `403`, `404`, `409` — статус `draft` или уже `archived`

### 5.6 `POST /tests/{test_id}/restore` — возвращает архивный тест в черновик

- **Request:** без тела
- **Response:** `200` → `TestOut` со `status: draft`; вопросы, варианты и эталоны не меняются
- **Ошибки:** `401`, `403`, `404`, `409` — статус не `archived` или у теста есть назначения

### 5.7 `DELETE /tests/{test_id}` — удаляет тест с вопросами и вариантами

- **Request:** path `test_id` (UUID)
- **Response:** `204` без тела; материал и файл остаются
- **Ошибки:** `401`, `403`, `404`
- **Комментарий:** удаление разрешено в любом статусе, серверных `409` нет; назначения, попытки и
  ответы удаляются каскадно, потерю подтверждает диалог на клиенте

## 6. Вопросы (teacher, только черновик)

Правила общие для всех трёх эндпоинтов: править можно только `draft` (иначе `409`), чужой тест или
вопрос выглядит как отсутствующий (`404`), `points` у всех вопросов `1.0`, `order_index` и `type`
изменить нельзя.

### 6.1 `POST /tests/{test_id}/questions` — добавляет вопрос в черновик

- **Request:** `QuestionCreateRequest`
- **Response:** `201` → `QuestionOut` с `id`, `points: 1.0` и `order_index` на единицу больше текущего
  максимума в тесте
- **Ошибки:** `400` — у `closed` меньше двух вариантов, не ровно один `is_correct` или пустой эталон у
  `open`, в тесте уже 20 вопросов; `401`, `403`, `404`, `409` — тест не `draft`; `422` — пустой
  `text`, неизвестное поле, `points`/`order_index` на верхнем уровне тела
- **Комментарий:** `order_index` внутри варианта допустим и игнорируется — порядок вариантов задаёт
  массив

### 6.2 `PATCH /questions/{question_id}` — правит формулировку, варианты или эталон

- **Request:** `QuestionUpdateRequest`; `options` заменяют набор целиком, правила те же, что в 6.1
- **Response:** `200` → `QuestionOut`; `id`, `type`, `points` и `order_index` не меняются
- **Ошибки:** `400` — `options` у открытого вопроса, `reference_answer` у закрытого, нарушен состав
  вариантов; `401`, `403`, `404`, `409` — тест не `draft`; `422` — пустое тело, `points`,
  `order_index`, `type` или неизвестное поле
- **Комментарий:** тип вопроса фиксируется при создании — `closed` не превращается в `open`;
  повторный `PATCH` перезаписывает переданные поля

### 6.3 `DELETE /questions/{question_id}` — удаляет вопрос вместе с вариантами

- **Request:** path `question_id` (UUID), query `cascade` (bool, по умолчанию `false`)
- **Response:** `200` → `QuestionDeletedOut`; `order_index` соседей не пересчитывается
- **Ошибки:** `401`, `403`, `404`, `409` — тест не `draft` или последний вопрос без `cascade`
- **Комментарий:** `{"test_deleted": true}` — последний вопрос с `cascade=true` удалил тест вместе с
  вопросами и вариантами; материал и файл остаются, карточка материала отдаёт `test: null`.
  `cascade=true` на не-последнем вопросе просто удаляет вопрос

## 7. Назначения

### 7.1 `POST /tests/{test_id}/assignments` — выдаёт опубликованный тест пачке студентов

- **Request:** `AssignmentCreateRequest`
- **Response:** `201` → `AssignmentListOut` с созданными назначениями
- **Ошибки:** `400` — неизвестный идентификатор или преподаватель в пачке, `401`, `403`,
  `404` — тест чужой, `409` — тест не `published` или часть студентов уже назначена, `422` — размер
  пачки
- **Комментарий:** пачка атомарна: при `400` и `409` не создаётся ничего

### 7.2 `GET /tests/{test_id}/assignments` — кто назначен на тест

- **Request:** path `test_id` (UUID)
- **Response:** `200` → `AssignmentListOut`, порядок выдачи: `created_at`, затем `id`
- **Ошибки:** `401`, `403`, `404` — тест не найден или чужой
- **Комментарий:** доступно в любом статусе теста: архив не стирает историю выдачи. Пагинации нет —
  назначение одного теста не растёт до размеров каталога

### 7.3 `GET /assignments/my` — назначения студента вместе с состоянием попытки

- **Request:** тела и query нет
- **Response:** `200` → `MyAssignmentListOut`, свежие сверху: `created_at` по убыванию, затем `id`
  по убыванию
- **Ошибки:** `401`, `403` — роль не `student`
- **Комментарий:** отбор по `student_id` из токена; назначение на архивный тест остаётся в списке с
  `test_status: archived`; по `result_id`/`result_status` клиент отличает «не начата», «в процессе» и
  «сдана» и открывает сданную попытку, не вызывая `start`

### 7.4 `DELETE /assignments/{assignment_id}` — отменяет назначение

- **Request:** path `assignment_id` (UUID)
- **Response:** `204` без тела
- **Ошибки:** `401`, `403`, `404` — назначения нет или тест чужой, `409` — попытка уже сдана
- **Комментарий:** повторная отмена — `404`; после отмены студента можно назначить снова;
  незавершённая попытка удаляется вместе с назначением

## 8. Прохождение (student)

Все пути требуют роль `student` (`403` для `teacher`, `401` без токена). Чужое назначение и чужая
попытка — `404`: владение проверяется по `student_id` из токена.

### 8.1 `POST /assignments/{assignment_id}/start` — начинает попытку

- **Request:** без тела
- **Response:** `201` → `ResultOut` (новая попытка) или `200` → `ResultOut` (уже начатая)
- **Ошибки:** `401`, `403` — роль не `student`, `404` — назначения нет или оно чужое, `409` — попытка
  уже сдана
- **Комментарий:** по одному назначению `UNIQUE(assignment_id)` держит одну попытку. Статус теста не
  проверяется: назначение бывает только у `published`, а в `draft` тест с назначениями не вернуть,
  поэтому архивный тест студент начать может

### 8.2 `GET /results/{result_id}` — состояние попытки

- **Request:** path `result_id` (UUID)
- **Response:** `200` → `ResultDetailOut`
- **Ошибки:** `401`, `403`, `404` — нет или чужой
- **Комментарий:** `is_correct`, `reference_answer` и `is_correct_auto` не отдаются ни до, ни после
  сдачи — итог виден в `auto_score`

### 8.3 `PUT /results/{result_id}/answers/{question_id}` — сохраняет ответ

- **Request:** `AnswerSaveRequest`
- **Response:** `200` → `AttemptAnswerOut`
- **Ошибки:** `400` — тип ответа не соответствует типу вопроса или вариант не принадлежит вопросу,
  `401`, `403`, `404` — вопроса нет в тесте попытки, `409` — попытка уже сдана, `422` — оба поля, ни
  одного или пустой `answer_text`
- **Комментарий:** идемпотентность держится на уникальности `(result_id, question_id)`; повторный
  `PUT` перезаписывает ответ

### 8.4 `POST /results/{result_id}/submit` — завершает попытку

- **Request:** без тела
- **Response:** `200` → `ResultOut`; `status: auto_checked` всегда, `final_score: null` — итог
  выставляет преподаватель, в том числе когда открытых вопросов нет
- **Ошибки:** `401`, `403`, `404`, `409` — уже сдана
- **Комментарий:** `auto_score` — сумма `points` закрытых вопросов с верным вариантом, вопрос без
  ответа даёт `0`; для закрытых модель не вызывается. Открытые ответы проверяются моделью best-effort
  и по очереди: `llm_score` = `points` или `0`, `llm_feedback` — аргумент модели; ответ `429`
  повторяется до трёх раз, сбой по одному ответу не мешает проверке остальных. Сбой модели не
  блокирует сдачу и оставляет `llm_*` пустыми — тогда преподаватель добирает вердикт
  `POST /answers/{answer_id}/llm-check`. Пустая попытка разрешена: `auto_score = 0`

## 9. Проверка

### 9.1 `POST /answers/check` — проверяет список ответов по эталону, ничего не сохраняет

- **Request:** `CheckRequest`
- **Response:** `200` → `CheckResponse`
- **Ошибки:** `401`, `403`, `422`, `502` — GigaChat недоступен или вернул невалидный вердикт
- **Комментарий:** один вызов модели на элемент — до 20 последовательных вызовов; первый `502`
  прерывает весь запрос

### 9.2 `GET /results?test_id=&assignment_id=&status=&limit=&offset=` — попытки по своим тестам

- **Request:** query `test_id` (UUID), `assignment_id` (UUID), `status`
  (`in_progress` | `auto_checked` | `graded`), `limit` 1..100 (по умолчанию 20), `offset` >= 0
- **Response:** `200` → `{items: TeacherResultOut[], total: int}`; порядок — `created_at` по убыванию,
  затем `id`
- **Ошибки:** `401`, `403`, `422`
- **Комментарий:** только попытки тестов этого преподавателя

### 9.3 `GET /results/{result_id}/answers` — попытка для проверки

- **Request:** path `result_id` (UUID)
- **Response:** `200` → `ResultReviewOut`
- **Ошибки:** `401`, `403`, `404` — нет или чужое
- **Комментарий:** читается в любом статусе попытки; `answer: null`, если студент не отвечал;
  `QuestionOut` отдаёт эталон и `is_correct` вариантов

### 9.4 `PATCH /answers/{answer_id}` — ставит оценку и комментарий к открытому ответу

- **Request:** `AnswerGradeRequest`
- **Response:** `200` → `TeacherAnswerOut`
- **Ошибки:** `400` — закрытый ответ или `teacher_score` больше `points` вопроса, `401`, `403`,
  `404` — ответа нет или он чужой, `409` — попытка `in_progress` или `graded`, `422` — невалидное тело
- **Комментарий:** верхняя граница `teacher_score` — `points` вопроса, проверяется в сервисе;
  повторный `PATCH` перезаписывает оценку

### 9.5 `POST /results/{result_id}/grade` — фиксирует итог

- **Request:** без тела
- **Response:** `200` → `TeacherResultOut`: `status: "graded"`,
  `final_score = auto_score + Σ teacher_score`, заполненные `graded_at` и `graded_by`
- **Ошибки:** `400` — не все отвеченные открытые ответы оценены, `401`, `403`, `404`, `409` — попытка
  `in_progress` или уже `graded`
- **Комментарий:** открытый вопрос без сохранённого ответа даёт `0` и не блокирует итог

### 9.6 `POST /answers/{answer_id}/llm-check` — перепроверяет открытый ответ моделью

- **Request:** без тела
- **Response:** `200` → `TeacherAnswerOut` с обновлёнными `llm_score` и `llm_feedback`
- **Ошибки:** `400` — закрытый ответ, `401`, `403`, `404` — ответа нет или он чужой, `409` — попытка
  `in_progress` или `graded`, `502` — GigaChat недоступен или вернул невалидный вердикт
- **Комментарий:** нужен, когда при сдаче вердикт не сохранился, а повторная сдача невозможна;
  `llm_score` = `points` при верном ответе, `0` иначе. Повторный вызов перезаписывает вердикт, при
  `502` прежние значения остаются

## 10. Служебные

### 10.1 `GET /health` — проверяет, что сервис жив и БД отвечает

- **Request:** без тела и без заголовка `Authorization`
- **Response:** `200` → `HealthOut`
- **Ошибки:** `503` → `{"detail": "База данных недоступна"}`
- **Комментарий:** один `SELECT 1`; токен не проверяется; текст ошибки фиксированный и не содержит
  деталей драйвера
