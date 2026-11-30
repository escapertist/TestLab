# Tasks

## 1. Ошибки и схемы

- [x] 1.1 Добавить `QuestionValidationError` в `errors.py` рядом с `MaterialValidationError` и маппинг `400` в `_STATUS_BY_ERROR`; проверить тестом в `tests/api/test_errors.py` по образцу существующей проверки `MaterialValidationError`: сервис, бросающий новую ошибку, даёт `400` с текстом в `detail`
- [x] 1.2 Добавить в `schemas/test.py` модели `QuestionOptionInput` (`text`, `is_correct`, `order_index` опционален), `QuestionCreateRequest` (`type`, `text`, `options?`, `reference_answer?`), `QuestionUpdateRequest` (`text?`, `options?`, `reference_answer?`), `QuestionDeletedOut` (`test_deleted: bool`); у всех `extra="forbid"`; проверить тестами в `tests/schemas/test_question_schemas.py`: пустой `text` → ошибка валидации, `order_index`/`points`/`type` в `PATCH` → ошибка валидации, неизвестное поле → ошибка валидации, минимальный `PATCH` с одним `text` проходит
- [x] 1.3 Проверить, что схемы укладываются в контракт `422`: `POST` без `type`, `PATCH` с пустым телом и `type` вне `closed|open` дают ошибку валидации, а не `400`; зафиксировать это в том же файле тестов схем

## 2. Репозиторий

- [x] 2.1 Добавить `QuestionRepository` в `repositories/test.py` с методом `get_with_owner(question_id, teacher_id)`: `select(Question)` с `join(Test)` по `tests.teacher_id`, `selectinload(Question.options)` и `selectinload(Question.test)`; проверить тестом в `tests/repositories/test_question_repository.py`: свой вопрос приходит с вариантами и тестом, чужой → `None`, несуществующий → `None`
- [x] 2.2 Зарегистрировать `self.questions = QuestionRepository(session)` в `UnitOfWork`; проверить тестом в `tests/repositories/test_uow.py`, что `uow.questions` доступен и отдаёт вопрос после создания теста

## 3. Сервис

- [x] 3.1 Реализовать `QuestionService.add_question(teacher_id, test_id, ...)`: проверка владения и `draft`, отказ при 20 вопросах, `order_index = max + 1`, сборка вариантов с `order_index` 1..N; проверить тестами в `tests/services/test_question_service.py`: закрытый вопрос сохраняется с вариантами, открытый — с эталоном и без вариантов, `order_index` идёт за максимумом, 21-й вопрос → `QuestionValidationError`, `published`/`archived` → `ConflictError`, чужой тест → `NotFoundError`
- [x] 3.2 Реализовать `QuestionService.update_question(teacher_id, question_id, ...)`: правка `text`, замена набора `options` у закрытого, правка `reference_answer` у открытого, `400` при полях чужого типа и при нарушении состава вариантов; проверить тестами: замена вариантов уносит прежние строки из `closed_question_options` и оставляет `id` вопроса, `options` у открытого и `reference_answer` у закрытого → `QuestionValidationError`, `published` → `ConflictError`
- [x] 3.3 Реализовать `QuestionService.delete_question(teacher_id, question_id, cascade)`: удаление вопроса; для последнего вопроса без `cascade` — `ConflictError`, с `cascade` — удаление теста через существующий `uow.tests.delete` и `test_deleted: true`; проверить тестами: удаление одного из трёх вопросов сохраняет соседние `order_index`, последний вопрос без `cascade` → `ConflictError` и ничего не удалено, с `cascade` → тест и вопросы удалены, материал на месте и по нему снова создаётся тест, `cascade` на не-последнем → `test_deleted: false`
- [x] 3.4 Добавить `dependencies/question.py` с `get_question_service` (только `uow`); проверить, что зависимость разрешается в `create_app()` и не тянет `storage`/`llm`

## 4. Роутер

- [x] 4.1 Создать `routers/question.py` с двумя роутерами (`/tests` и `/questions`, тег `questions`) и тремя обработчиками; зарегистрировать оба в `create_app()`; проверить, что `GET /openapi.json` содержит три пути с префиксами `/tests/{test_id}/questions` и `/questions/{question_id}`
- [x] 4.2 Написать `tests/api/test_questions.py`: `401` без токена, `403` для студента, `404` на чужой вопрос, `201` на добавление закрытого и открытого вопроса, `400` на один вариант и на два верных, `400` на 21-й вопрос, `200` на `PATCH` с заменой вариантов, `422` на `points`/`order_index` в `PATCH`, `200`/`409` на `DELETE` последнего вопроса с `cascade` и без, `409` на любую правку опубликованного теста
- [x] 4.3 Проверить, что `tests/test_imports.py` проходит без правок: `routers/question.py` импортирует только `schemas`, `services`, `dependencies`, `errors`

## 5. Документация

- [x] 5.1 Переписать раздел 5 `docs/API.md` под три эндпоинта: убрать `GET /tests/{test_id}/questions` и `PUT /tests/{test_id}/questions/order`, описать `200 {"test_deleted": bool}` и `?cascade=true`; проверить, что примеры тел совпадают со схемами из 1.2
- [x] 5.2 Переписать §6 `docs/API_detailed.md` под новый контракт и удалить §5.7 (`POST /tests/{test_id}/generate`), которого нет ни в коде, ни в решении `tests-lifecycle-endpoints`; проверить, что упоминаний `generate` в документации не осталось

## 6. Интеграционная проверка

- [x] 6.1 Прогнать `python -m ruff check . --no-cache` и `python -m pytest -q -p no:cacheprovider`: зелёные, число тестов выросло на новые файлы
- [x] 6.2 Проверить сценарий целиком на живом приложении (TestClient): создать материал и тест, отредактировать вариант закрытого вопроса, добавить вопрос, удалить последний вопрос с `cascade` и убедиться, что карточка материала отдаёт `test: null`

## Workflow follow-up

- Архивировать change после ревью, когда `tasks.md` закрыт.
- Фронтенд (форма правки вопроса и диалог «Удалить тест?») — отдельный change.
