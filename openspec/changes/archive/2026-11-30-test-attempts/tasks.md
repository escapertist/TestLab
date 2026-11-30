# Tasks

## 1. Модель и схема БД

- [x] 1.1 Добавить `ResultStatus` (`in_progress`, `auto_checked`, `graded`) в `src/testlab/models/enums.py`; проверить `pytest tests/test_imports.py -q` (перечисления живут только в `models.enums`)
- [x] 1.2 Создать `src/testlab/models/result.py` с `Result` (`assignment_id` — `UNIQUE` и `ON DELETE CASCADE`, `status`, `auto_score`, `final_score`, `graded_by`, `graded_at`, `created_at`) и `Answer` (`result_id`/`question_id`/`selected_option_id` с `ON DELETE CASCADE`, `answer_text`, `is_correct_auto`, `llm_score`, `llm_feedback`, `teacher_score`, `teacher_comment`, `created_at`, `UNIQUE(result_id, question_id)`); зарегистрировать в `models/__init__.py` и проверить тестом в `tests/repositories/test_cascade.py`, что удаление теста и удаление вопроса уносят попытку и ответы
- [x] 1.3 Добавить `repositories/result.py` (`get_by_assignment`, `get_with_questions`, `get_answer`, `create`, `update`) и `AssignmentRepository.has_for_test`; подключить оба в `repositories/uow.py`; проверить новым `tests/repositories/test_result_repository.py` — попытка ищется по назначению, `has_for_test` различает тест с назначениями и без

## 2. Долги прошлых change

- [x] 2.1 `TestService.restore` → `ConflictError` (409), если `has_for_test(test_id)`; проверить в `tests/services/test_test_service.py` (возврат архивного теста с назначением отклонён, статус остался `archived`) и в `tests/api/test_tests.py` (тот же сценарий через HTTP, плюс проходит возврат теста без назначений)
- [x] 2.2 `AssignmentService.cancel` → `ConflictError` (409), если по назначению есть сданная попытка; проверить в `tests/services/test_assignment_service.py` и `tests/api/test_assignments.py` (сданная — `409`, назначение и попытка на месте; начатая, но не сданная — `204` и попытка удалена вместе с назначением)
- [x] 2.3 Обновить `docs/API.md` (раздел 4: `restore` c `409` при назначениях; раздел 7: `DELETE /assignments/{id}` с `409` при сданной попытке) и `docs/API_detailed.md` (разделы 4.6 и 7.4); проверить, что в этих разделах не осталось комментария «`409` добавит change `test-attempts`»

## 3. Сервис прохождения и схемы

- [x] 3.1 Добавить `AnswerValidationError` в `errors.py` с маппингом в `400`; проверить `pytest tests/api/test_errors.py -q`
- [x] 3.2 Создать `schemas/result.py`: `AnswerSaveRequest` (`extra="forbid"`, хотя бы одно из `selected_option_id`/`answer_text`), `AttemptQuestionOut`, `AttemptAnswerOut`, `ResultOut` (`id`, `assignment_id`, `test_id`, `status`, `auto_score`, `final_score`), `ResultDetailOut` (+ `test_title`, `questions`, `answers`); проверить новым `tests/schemas/test_result_schemas.py`, что в `AttemptQuestionOut` нет `is_correct` и `reference_answer`, а пустое тело `AnswerSaveRequest` даёт `422`
- [x] 3.3 Реализовать `services/result.py`: `start` (`201` для новой попытки, `200` для незавершённой, `404` на чужое назначение, `409` на сданную), `get` (`404` на чужую попытку); проверить новым `tests/services/test_result_service.py` (повторный `start` не создаёт вторую строку, чужое назначение — `NotFoundError`)
- [x] 3.4 Реализовать в том же сервисе `save_answer`: тип ответа против типа вопроса — `400`, вариант не из этого вопроса — `400`, вопрос не из теста попытки — `404`, сданная попытка — `409`, повторный вызов перезаписывает строку; проверить в `tests/services/test_result_service.py`
- [x] 3.5 Реализовать `submit`: проверка закрытых вопросов по `is_correct` выбранного варианта, `is_correct_auto` и `auto_score` в одной транзакции, `auto_checked` при наличии открытых вопросов и `graded` с `final_score = auto_score`, когда их нет; проверить в `tests/services/test_result_service.py` — частично верные закрытые, вопрос без ответа, пустая попытка, повторная сдача `409`

## 4. HTTP-слой

- [x] 4.1 Добавить в `tests/helpers.py` фикстуру-сценарий «опубликованный тест с одним закрытым и одним открытым вопросом, назначенный студенту»; проверить, что её используют новые API-тесты и существующие тесты назначений не меняются
- [x] 4.2 Создать `dependencies/result.py` и `routers/result.py` с двумя роутерами (`assignment_attempt_router` на `/assignments`, `results_router` на `/results`), зарегистрировать их в `create_app()`; проверить `pytest tests/test_startup.py -q` — пары «метод + путь» уникальны, все четыре пути есть в `app.openapi()["paths"]`
- [x] 4.3 Написать `tests/api/test_attempts.py`: сквозной сценарий `start` → `GET` → `PUT` закрытого и открытого → `submit` → `GET`; проверить, что в `GET` нет `is_correct`, `reference_answer` и `is_correct_auto`, `auto_score` совпадает с ожидаемым, `status` верный
- [x] 4.4 Добавить в `tests/api/test_attempts.py` ошибки доступа и состояния: `401` без токена, `403` для `teacher` на всех четырёх путях, `404` на чужое назначение и чужую попытку, `409` после сдачи, `400` на несовпадение типа ответа; проверить `pytest tests/api/test_attempts.py -q`

## 5. Документация

- [x] 5.1 Перевести раздел «Прохождение теста» в `docs/API.md` из «не реализовано (план)» в реализованный контракт: четыре эндпоинта, формы ответов, коды ошибок, автооценка на `submit`; проверить, что в разделе нет пометок «план»
- [x] 5.2 Переписать раздел 8 в `docs/API_detailed.md` по фактическим путям, кодам и формам; проверить, что раздел 8 не обещает `400` от `start` и `403` на чужое назначение
- [x] 5.3 Обновить `docs/er.md` (у `results` убрать `test_version`, добавить `created_at`; каскады `assignments → results → answers`) и `docs/sql_scripts.sql` (DDL `results`/`answers`, снять комментарий «таблицы пока не реализованы»); проверить, что DDL совпадает с моделями по колонкам и внешним ключам
- [x] 5.4 Обновить `AGENTS.md`: список реализованных таблиц, эндпоинтов прохождения и новых модулей (`models/result.py`, `repositories/result.py`, `services/result.py`, `routers/result.py`, `schemas/result.py`); проверить, что раздел «Модель данных» больше не называет `results`/`answers` планом

## 6. Интеграционная проверка

- [x] 6.1 Прогнать `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` и `.\.venv\Scripts\python.exe -m ruff check . --no-cache` — без падений и замечаний
- [x] 6.2 Проверить `testlab-init-db --reset` на чистой базе и загрузку приложения (`pytest tests/test_startup.py -q`): таблицы создаются, четыре новых маршрута регистрируются

## Workflow follow-up

- Заархивировать change после ревью и проверки, что дельты `assignments` и `tests-lifecycle` применились к основным спекам.
- Проверить, что в `openspec/specs/attempts/spec.md` после архивации появился `Purpose` из дельты.
