# Tasks

## 1. Схемы

- [x] 1.1 Перенести `TestOut`, `QuestionOut`, `ClosedOptionOut` из `schemas/material.py` в `schemas/test.py`, добавить в `TestOut` поля `material_id` и `created_at`, поправить импорты в `schemas/material.py` и `routers/material.py`; проверить `python -m pytest tests/api/test_materials.py tests/api/test_generation_action.py -q` и что ответ содержит `material_id` и `created_at`
- [x] 1.2 Добавить `TestSummaryOut`, `TestListOut`, `TestUpdateRequest` (`title` 1..255, `extra="forbid"`); проверить `python -c "from testlab.schemas.test import TestUpdateRequest as T; T(title='x'); T(title='x', generation_params={})"` — второе выражение падает на `ValidationError`

## 2. Репозиторий

- [x] 2.1 Добавить `get_by_id_and_teacher(test_id, teacher_id)` с загрузкой вопросов и вариантов; проверить тестом в `tests/repositories/test_test_repository.py`: свой тест приходит с вопросами, чужой — `None`
- [x] 2.2 Добавить `list_by_teacher(teacher_id, material_id, status, limit, offset)` с `total`, сортировкой `created_at desc, id desc` и `options(lazyload(Test.questions))`; проверить тестом: фильтры по материалу и статусу, пагинация, вопросы остаются незагруженными (`"questions" in inspect(test).unloaded`)
- [x] 2.3 Добавить `delete(test)` с `flush`; проверить тестом, что удаление уносит вопросы и варианты, материал остаётся, а `get_by_material` по материалу даёт `None` при единственном тесте

## 3. Сервис

- [x] 3.1 Добавить приватные `_require_test`, `_require_draft`, `_require_published`, `_require_archived`; проверить тестами в `tests/services/test_test_service.py`: чужой тест → `NotFoundError`, неверный статус → `ConflictError`
- [x] 3.2 Реализовать `list_tests` и `get_test`; проверить тестами: фильтры прокинуты в репозиторий, чужой тест → `NotFoundError`
- [x] 3.3 Реализовать `update_title` (только `title`, только `draft`); проверить тестами: `draft` меняется, `published`/`archived` дают `ConflictError`, чужой — `NotFoundError`
- [x] 3.4 Реализовать `publish` (`draft` → `published`) и `archive` (`published` → `archived`); проверить тестами: успешные переходы, повторная публикация и архивирование черновика → `ConflictError`, вопросы после архивирования не изменились
- [x] 3.5 Реализовать `restore` (`archived` → `draft`) без вызова модели; проверить тестами: возврат сохраняет вопросы и эталонные ответы, последующий `publish` проходит, `restore` для `draft`/`published` → `ConflictError`
- [x] 3.6 Реализовать `delete_test` без проверки статуса; проверить тестами: удаляется `draft`, `published` и `archived`, после удаления `get_test` даёт `NotFoundError`
- [x] 3.7 Убрать из `generate_for_material` проверку существующего теста и `ConflictError`; заменить в `tests/api/test_generation_action.py` тест «второй вызов даёт `409`» на «второй вызов создаёт второй тест»; проверить `python -m pytest tests/api/test_generation_action.py tests/services/test_test_service.py -q`

## 4. Роутер, API и документация

- [x] 4.1 Добавить в `routers/test.py` второй роутер `prefix="/tests"` с обработчиками `GET ""`, `GET "/{test_id}"`, `PATCH`, `POST "/{test_id}/publish"`, `POST "/{test_id}/archive"`, `POST "/{test_id}/restore"`, `DELETE`; зарегистрировать в `create_app()`; проверить `python -m pytest tests/test_startup.py -q` и наличие `/tests` в `app.openapi()["paths"]`
- [x] 4.2 Написать `tests/api/test_tests.py`: список (пагинация, фильтры `material_id`/`status`, `422` на невалидные параметры, пустой список, отсутствие `questions` в элементе, `401`/`403`)
- [x] 4.3 Добавить в `tests/api/test_tests.py` сценарии карточки, `PATCH`, `publish`, `archive`, `restore`, `DELETE`: `404` на чужой тест, `409` на неверный статус, удаление в любом статусе, удаление архивного «навсегда»
- [x] 4.4 Добавить в `tests/api/test_tests.py` сценарий нескольких тестов на материал: два `POST /materials/{id}/tests` дают `201`, карточка материала отдаёт последний, `GET /tests?material_id=` отдаёт оба; проверить `python -m pytest tests/api -q`
- [x] 4.5 Обновить `docs/API.md`: раздел 4 как реализованный контракт — семь эндпоинтов, без `POST /tests/{id}/generate` и `202`, удаление в любом статусе, `restore`, карточка материала отдаёт последний тест, `TestOut` с `material_id`/`created_at`; проверить, что в разделе нет «не реализовано (план)» и `409` при создании

## 5. Интеграция

- [x] 5.1 Прогнать `python -m pytest -q -p no:cacheprovider` и `python -m ruff check . --no-cache`; оба должны завершиться успешно
- [x] 5.2 Обновить `AGENTS.md`: убрать `409` из Overview, описать `routers/test.py`, `services/test.py`, `repositories/test.py`, `schemas/test.py`; проверить, что описание слоёв совпадает с кодом
- [x] 5.3 Ручной прогон: два теста по одному материалу → `PATCH title` → `publish` → `archive` → `restore` → `publish` → `DELETE` архивного → карточка материала отдаёт оставшийся тест, `GET /tests?material_id=` показывает историю

## Workflow follow-up

- После реализации заархивировать change (`/openspec-archive-change tests-lifecycle-endpoints`), синхронизировав delta-спеки с main-спеками: `tests-lifecycle` создаётся с нуля, в `materials` применяются `MODIFIED` карточки и `REMOVED` требования про `409`.
