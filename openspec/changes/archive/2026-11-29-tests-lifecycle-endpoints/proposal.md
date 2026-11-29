# Proposal

## Why

Сейчас преподаватель может только загрузить материал и создать по нему тест: управлять тестом после
создания нельзя — его не видно в отдельном списке, нельзя переименовать, опубликовать, отправить в
архив, вернуть из архива или удалить. Тест живёт только как вложенный объект карточки материала, а
`docs/API.md` описывает эти операции как план. Кроме того, `POST /materials/{material_id}/tests`
отвечает `409`, если у материала уже есть тест, поэтому второй тест по тому же материалу создать
нельзя, а архивный тест остаётся конечным статусом без выхода: вернуть его в работу невозможно.

## What Changes

- **Новые эндпоинты управления тестом** под `/tests`:
  - `GET /tests?material_id=&status=&limit=&offset=` — список своих тестов с пагинацией и фильтрами;
  - `GET /tests/{test_id}` — тест с вопросами, вариантами и эталонными ответами;
  - `PATCH /tests/{test_id}` — изменить `title` (только `draft`);
  - `POST /tests/{test_id}/publish` — `draft` → `published`;
  - `POST /tests/{test_id}/archive` — `published` → `archived`;
  - `POST /tests/{test_id}/restore` — `archived` → `draft`;
  - `DELETE /tests/{test_id}` — удалить тест в любом статусе.
- **У материала может быть несколько тестов**: `409` у `POST /materials/{material_id}/tests`
  убирается, каждый вызов создаёт новый `draft`. Другой тест получают удалением ненужного и новой
  генерацией — отдельного эндпоинта перегенерации нет.
- **Правило неизменяемости**: после публикации тест нельзя менять — ни `title`, ни вопросы; доступны
  `archive`, `restore` и `DELETE`.
- **`archived` перестаёт быть конечным статусом**: `restore` возвращает тест в `draft`, после чего он
  снова публикуется обычным `publish`.
- **Карточка материала** отдаёт последний созданный тест, чтобы не ломать `MaterialDetailOut`; все
  тесты материала доступны через `GET /tests?material_id=`.
- **`TestOut` дополняется** полями `material_id` и `created_at` — без них список, карточка и результат
  действий нечего показывать (эти поля уже обещаны в примерах `docs/API.md`).
- `docs/API.md`: раздел «Остальные операции с тестами — не реализовано (план)» переписывается как
  реализованный контракт.

## Capabilities

### New Capabilities

- `tests-lifecycle`: управление тестом как самостоятельным объектом — список и карточка теста,
  изменение черновика, публикация, архивирование, возврат из архива, удаление и правило
  неизменяемости опубликованного теста.

### Modified Capabilities

- `materials`: `POST /materials/{material_id}/tests` больше не отвечает `409` при существующем тесте
  (тестов у материала может быть несколько), а карточка материала отдаёт последний созданный тест.

## Impact

- `src/testlab/routers/test.py` — второй роутер `prefix="/tests"` (список, карточка, `PATCH`,
  `publish`, `archive`, `restore`, `DELETE`); регистрация в `src/testlab/__main__.py`.
- `src/testlab/services/test.py` — use cases `list_tests`, `get_test`, `update_title`, `publish`,
  `archive`, `restore`, `delete_test`; из `generate_for_material` уходит проверка существующего теста.
- `src/testlab/repositories/test.py` — выборка по владельцу, список с фильтрами и `total`, удаление.
- `src/testlab/schemas/test.py` — `TestSummaryOut`, `TestListOut`, `TestUpdateRequest`; сюда
  переезжают `TestOut`, `QuestionOut`, `ClosedOptionOut` из `schemas/material.py`.
- `docs/API.md` — раздел 4; `tests/api/`, `tests/services/`, `tests/repositories/` — новые сценарии и
  правка теста на `409`.
- Схема БД и зависимости не меняются: `tests.status` уже есть, миграций нет. `errors.py`, `llm/`,
  `infrastructure/` не затрагиваются: новые операции не вызывают модель.
- Фронтенд (`frontend/`) в этот change не входит — UI сделаем отдельным изменением.
