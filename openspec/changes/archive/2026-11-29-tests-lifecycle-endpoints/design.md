# Design

## Context

См. `proposal.md` — Why. Текущее состояние: [`routers/test.py`](src/testlab/routers/test.py) содержит
единственный маршрут `POST /materials/{material_id}/tests` с `prefix="/materials"` и тегом `tests`;
[`services/test.py`](src/testlab/services/test.py) — один use case `generate_for_material`
(владение → `409` → `storage.read` → `extract_text` → `llm.generate_test` → один коммит), плюс
приватные `_build_questions` и `_generation_params`;
[`repositories/test.py`](src/testlab/repositories/test.py) умеет только `create_with_questions`,
`get_with_questions` и `get_by_material`; [`schemas/material.py`](src/testlab/schemas/material.py)
держит `TestOut`, `QuestionOut`, `ClosedOptionOut`; `ConflictError → 409`, `NotFoundError → 404` уже
есть в [`errors.py`](src/testlab/errors.py).

Ограничения: схема БД не меняется — `tests.status` уже есть, миграций нет; `Test.questions` и
`Question.options` объявлены с `lazy="selectin"`, поэтому любая выборка теста тянет вопросы; вопросы
открытого типа хранят эталонный ответ в `questions.reference_answer`, отдельной таблицы рубрик нет;
владение проверяется в SQL (`teacher_id`), чужой объект неотличим от отсутствующего.

## Goals / Non-Goals

**Goals:**

- Жизненный цикл теста живёт в одном сервисе и одном роутере, правила статусов — в одном месте.
- У материала может быть несколько тестов; карточка материала при этом не ломается.
- `archived` перестаёт быть конечным статусом: тест возвращается в работу и публикуется снова.
- Список тестов не тянет вопросы из БД (иначе `limit=100` — это сотни вопросов с вариантами).

**Non-Goals:**

- Перегенерация вопросов отдельным эндпоинтом: другой тест получают удалением и новым созданием.
- Редактирование вопросов (`/questions`) — отдельный change.
- Версионирование теста и `409` при наличии назначений — до блока 6.
- Фронтенд, асинхронная работа (`202`), мягкое удаление, новые колонки в `tests`.

## Decisions

### 1. Второй роутер в существующем модуле

```python
# routers/test.py
router = APIRouter(prefix="/materials", tags=["tests"])        # существующий: POST /{material_id}/tests
tests_router = APIRouter(prefix="/tests", tags=["tests"])      # новый блок
```

`create_app()` включает оба. Альтернатива — отдельный `routers/test_lifecycle.py`: отклонена, модуль
`routers/` разложен по ресурсам (`user`, `material`, `test`, `answers`), а не по фичам; тег `tests`
оставляет Swagger сгруппированным, и `tests/test_imports.py` не трогается.

### 2. `TestService` расширяется, а не дробится

Новые use cases — методы того же `TestService`: `list_tests`, `get_test`, `update_title`, `publish`,
`archive`, `restore`, `delete_test`. Они не используют `storage` и `llm`: модель вызывается только при
создании теста. Альтернатива — отдельный `TestLifecycleService`: отклонена, у него тот же `uow`, и
правило статусов пришлось бы держать в двух классах.

### 3. Схемы теста переезжают в `schemas/test.py`

`TestOut`, `QuestionOut`, `ClosedOptionOut` переезжают из `schemas/material.py`, который теперь
импортирует `TestOut` для `MaterialDetailOut`. Зависимость односторонняя (материал → тест), цикла нет.
`TestOut` дополняется `material_id` и `created_at`. Новые: `TestSummaryOut` (элемент списка без
вопросов), `TestListOut` (`items`, `total`), `TestUpdateRequest`.

### 4. Репозиторий: три новых метода, `get_by_material` остаётся

```python
async def get_by_id_and_teacher(test_id, teacher_id) -> Test | None   # с вопросами и вариантами
async def list_by_teacher(teacher_id, material_id, status, limit, offset) -> tuple[list[Test], int]
async def delete(test) -> None                                         # + flush
```

`get_by_material` используется карточкой материала (`MaterialService.get_material`) и остаётся как
есть: с несколькими тестами он уже отдаёт последний по `created_at`. В `list_by_teacher` запрос
выполняется с `options(lazyload(Test.questions))`: `selectin` по умолчанию превратил бы страницу
списка в загрузку всех вопросов с вариантами. `total` считается отдельным `func.count()` по тем же
фильтрам — как в `MaterialRepository.list_by_teacher`.

### 5. Статусные правила — в сервисе, три приватных помощника

```python
def _require_draft(test: Test) -> None:      # иначе ConflictError 409
def _require_published(test: Test) -> None:  # иначе ConflictError 409
def _require_archived(test: Test) -> None:   # иначе ConflictError 409
```

| use case | проверка | результат |
|---|---|---|
| `update_title` | `_require_draft` | `title` изменён |
| `publish` | `_require_draft` | `draft` → `published` |
| `archive` | `_require_published` | `published` → `archived` |
| `restore` | `_require_archived` | `archived` → `draft` |
| `delete_test` | — | строка удалена |
| `list_tests`, `get_test` | — | чтение |

Альтернатива — constraint в БД или триггер: триггер проверил бы переход статуса, но не «не менять
вопросы опубликованного», и всё равно потребовал бы маппинга ошибки в `409`. Правило принадлежит
домену, живёт в сервисе. Переходы меняются одним присваиванием `test.status` и одним коммитом.

### 6. Перегенерации нет

`POST /tests/{test_id}/generate` не добавляется. Другой тест получают так: `DELETE /tests/{test_id}`,
затем `POST /materials/{material_id}/tests`. Так нет ни нового контракта, ни `?force`, ни вопроса
«что делать с ручными правками»: модель вызывается только в одном месте — при создании теста.
Побочный эффект: `errors.py`, `llm/` и `infrastructure/` этим change не трогаются.

### 7. Несколько тестов на материал: `409` убирается

Из `generate_for_material` уходит проверка `get_by_material` и `ConflictError`. Карточка материала
продолжает отдавать последний созданный тест (контракт `MaterialDetailOut` не ломается), а полный
список — `GET /tests?material_id=`. Уникальности «один тест на материал» больше нет, поэтому
неатомарная проверка и её гонка тоже исчезают.

Альтернатива — оставить `409` и заставлять удалять старый тест перед созданием нового: отклонена,
это лишний шаг для преподавателя и запрещает держать рядом черновик и опубликованную версию.

### 8. `restore`: архив → черновик, без вызова модели

`POST /tests/{test_id}/restore` меняет только `status`: вопросы, варианты и эталонные ответы остаются
теми же, `generation_params` не пересчитываются. Возврат в `draft`, а не в `published`, потому что
дальше работает обычный `publish`: статус не перескакивает через шаг, и у преподавателя есть окно
переименовать тест (`PATCH` разрешён только в `draft`).

Альтернатива — возвращать сразу в `published`: отклонена, это неявная повторная публикация без
действия пользователя.

### 9. Удаление в любом статусе

`delete_test` не проверяет статус: `draft` — «не пригодился», `published` — «опубликовал по ошибке»,
`archived` — «убрать навсегда». Каскад вопросов, вариантов и эталонных ответов уже настроен в модели
(`cascade="all, delete-orphan"` + `ON DELETE CASCADE`). Материал и файл не затрагиваются.

### 10. `PATCH` — только `title`

`TestUpdateRequest` объявлен с `extra="forbid"` и обязательным `title` (1..255), поэтому
`generation_params` в теле даёт `422`, а не молчаливое игнорирование. Причина: `generation_params` —
происхождение данных (`model`, `closed_count`, `open_count`, `options_count`, `text_chars`,
`text_truncated`), их считает создание теста; перегенерации, которая бы их меняла, нет.

### 11. Список без количества вопросов

`TestSummaryOut`: `id`, `material_id`, `title`, `status`, `created_at`. `questions_count` не
добавляем — это второй запрос на страницу, а количество видно в карточке теста. Список и карточка —
две разные схемы, и это осознанно.

## Risks / Trade-offs

- [Появятся назначения (`docs/er.md`), и удаление или возврат в черновик теста с назначениями станет
  ломать данные] → сейчас `assignments`/`results` не существуют; в блоке 6 `archive`, `restore` и
  `DELETE` для теста с назначениями станут `409`. Записано как известное ограничение.
- [Карточка материала отдаёт «последний созданный», а не «последний изменённый»: после `restore`
  старого теста карточка всё равно покажет более новый] → колонки `updated_at` нет; лечится списком
  `GET /tests?material_id=`, а не изменением схемы.
- [Несколько тестов на материал меняют привычку клиента «у материала один тест»] → контракт карточки
  прежний (`test: TestOut | null`), полный список — отдельным эндпоинтом.
- [Удаление опубликованного теста необратимо] → это осознанное действие преподавателя, подтверждение
  остаётся в UI; защита от удаления появится вместе с назначениями.
- [Элемент списка и карточка различаются по форме] → за вопросами клиент идёт в `GET /tests/{id}`; две
  схемы дешевле, чем загрузка вопросов на страницу списка.
- [`restore` фактически снимает тест с публикации] → до появления назначений это безопасно; в блоке 6
  получит `409` при наличии назначений.

## Migration Plan

Схема БД не меняется, данные не мигрируют, откат — revert коммита.

1. `schemas/test.py`: переезд `TestOut` и вложенных схем, новые `TestSummaryOut`, `TestListOut`,
   `TestUpdateRequest`; обновить импорты в `schemas/material.py` и `routers/*`.
2. `repositories/test.py`: `get_by_id_and_teacher`, `list_by_teacher`, `delete`.
3. `services/test.py`: новые use cases и статусные помощники; из `generate_for_material` убрать
   проверку существующего теста.
4. `routers/test.py`: второй роутер и семь обработчиков; регистрация в `create_app()`.
5. Тесты: `tests/api/test_tests.py`, `tests/services/test_test_service.py`,
   `tests/repositories/test_test_repository.py`; тест «второй вызов даёт `409`» заменяется на
   «второй вызов создаёт второй тест».
6. `docs/API.md`: раздел 4.
7. Проверка: `pytest`, `ruff check`, ручной прогон — создать два теста по одному материалу →
   переименовать → опубликовать → архивировать → вернуть → опубликовать → удалить архивный → карточка
   материала отдаёт последний оставшийся тест.
