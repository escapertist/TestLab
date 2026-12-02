# Tasks

## 1. Модель и статусы

- [x] 1.1 Убрать значения `published` и `archived` из `TestStatus` в `src/testlab/models/enums.py`, оставить `draft` и `assigned`; значение по умолчанию у колонки `tests.status` — `draft`. Проверка: `tests/repositories/test_test_repository.py` проходит после правки билдеров тестов, импорт `TestStatus` не падает.
- [x] 1.2 Добавить переход статуса в `services/assignment.py::assign` (тест → `assigned` в том же коммите, что и `create_batch`) и в `cancel` (если `has_for_test` ложно — `draft`). Проверка: `tests/services/test_assignment_service.py` покрывает оба перехода и отсутствие перехода при назначениях со сданной попыткой.
- [x] 1.3 Описать обновление данных в `docs/sql_scripts.sql`: `UPDATE tests SET status='draft' WHERE status IN ('published','archived')`; локально проверить через `testlab-init-db --reset` и повторный запуск тестов. Проверка: скрипт выполняется на пустой БД без ошибок, тесты после `--reset` зелёные.

## 2. Жизненный цикл теста

- [x] 2.1 Удалить `publish`, `archive`, `restore` и `_change_status` из `services/test.py`, вместе с хелперами `_require_published`, `_require_archived`, `_require_no_assignments`; тексты `409` для `_require_draft` привести к новому смыслу («тест уже назначен»). Проверка: `tests/services/test_test_service.py` без сценариев публикации/архива проходит.
- [x] 2.2 Удалить маршруты `POST /tests/{test_id}/publish`, `/archive`, `/restore` из `routers/test.py`. Проверка: `tests/api/test_tests.py` проверяет `404` на удалённых путях и `200` на `PATCH`/`DELETE`.
- [x] 2.3 Проверить фильтр `GET /tests?status=`: допустимы `draft` и `assigned`, значение `published` даёт `422`; элемент списка по-прежнему содержит `status`. Проверка: `tests/api/test_tests.py` покрывает фильтр и `422`.
- [x] 2.4 Обновить `tests/helpers.py`: хелпер `publish` заменён хелпером `assign` (создание назначения через API), все использующие его API-тесты переведены на назначение. Проверка: `uv run pytest -q` не содержит импортов несуществующего хелпера, `tests/api/test_questions.py` и `tests/api/test_assignments.py` проходят.

## 3. Вопросы

- [x] 3.1 В `services/question.py` условие правки остаётся проверкой статуса `draft`, но текст ошибки описывает назначенный тест; добавить проверку, что правка снова доступна после отмены всех назначений. Проверка: `tests/services/test_question_service.py` покрывает `409` для `assigned` и `200` после отмены назначений.
- [x] 3.2 Обновить API-тесты вопросов: вместо публикации используется назначение. Проверка: `tests/api/test_questions.py` проходит целиком.

## 4. Назначения

- [x] 4.1 Убрать в `services/assignment.py` проверку `status is published`; назначение доступно для `draft` и `assigned`. Проверка: `tests/services/test_assignment_service.py` покрывает назначение черновика и доназначение назначенного теста.
- [x] 4.2 Убрать `test_status` из `MyAssignmentOut` в `schemas/assignment.py` и из сервиса/роутера, где он передаётся. Проверка: `tests/schemas/test_assignment_schemas.py` и `tests/api/test_assignments.py` не ожидают поля, `GET /assignments/my` отдаёт элемент без `test_status`.
- [x] 4.3 Проверить, что отмена последнего назначения возвращает тест в `draft` и открывает правку вопросов. Проверка: `tests/api/test_assignments.py` — цепочка «назначить → отменить → `PATCH /tests/{id}` отвечает `200`».

## 5. Единое сохранение проверки

- [x] 5.1 Добавить `GradeRequest` и `OpenAnswerGrade` в `schemas/grading.py`, удалить `AnswerGradeRequest`. Проверка: `tests/schemas` проходят, схема отклоняет отрицательный балл и лишние поля.
- [x] 5.2 Переписать `services/grading.py::grade`: принять оценки, проверить владение ответом, тип вопроса, диапазон `0..points`, наличие оценки у каждого отвеченного открытого вопроса, записать всё и выставить итог одним `commit`; удалить `grade_answer`. Проверка: `tests/services/test_grading_service.py` покрывает атомарность (при ошибке ни одна оценка не сохранена), `400`/`404`, вопрос без ответа и тест только из закрытых вопросов.
- [x] 5.3 Удалить `PATCH /answers/{answer_id}` из `routers/grading.py`, `grade` принимает тело. Проверка: `tests/api/test_grading.py` — `404` на удалённом маршруте, `200` на итог с телом, `400` без оценок, `409` для `graded`/`in_progress`.
- [x] 5.4 Обновить `docs/API.md`: `POST /results/{result_id}/grade` с телом и удалённый `PATCH /answers/{answer_id}`. Проверка: описание совпадает с фактическим ответом сервера из теста.

## 6. Удаление проверки ответов

- [x] 6.1 Удалить `routers/answers.py`, `services/answers.py`, `dependencies/answers.py`, `schemas/answers.py` и регистрацию роутера в `__main__.py`. Проверка: `tests/api/test_answers.py` удалён, `POST /answers/check` отвечает `404`, `tests/test_imports.py` проходит.
- [x] 6.2 Убедиться, что `llm/client.py::AnswerChecker` и `dependencies/llm.py::get_check_client` не задеты и используются сдачей попытки и перепроверкой. Проверка: `tests/services/test_result_service.py` и `tests/api/test_grading.py` проходят, `rg "AnswerChecker" src` даёт только `result.py`, `grading.py`, `dependencies/*`.

## 7. Фронтенд: статусы, вкладки, карточка теста

- [x] 7.1 `api/types.ts` и `components/TestStatusBadge.tsx`: `TestStatus` = `draft | assigned` с подписями «черновик» и «назначен»; из `MyAssignmentOut` убран `test_status`. Проверка: `npm run typecheck` проходит.
- [x] 7.2 `pages/TestsPage.tsx`, `pages/MaterialPage.tsx`, `hooks/useTestCounts.ts`: три вкладки — «Все тесты», «Черновики», «Назначенные». Проверка: `TestsPage.test.tsx` и `MaterialPage.test.tsx` проверяют счётчики и запросы `status=draft|assigned`.
- [x] 7.3 `pages/TestDetailPage.tsx`: убрать публикацию, архивирование и восстановление; для `draft` — переименование, для `assigned` — только назначение и удаление; действия над вопросами скрыты для `assigned`. Проверка: `TestDetailPage.test.tsx` покрывает оба статуса и отсутствие удалённых действий.
- [x] 7.4 `pages/TestAssignmentsPage.tsx`: назначение доступно в любом статусе, пояснение для `draft` убрано. Проверка: `TestAssignmentsPage.test.tsx` — назначение черновика проходит, после `201` показан статус `assigned`.
- [x] 7.5 `test/fixtures.ts` и `app.e2e.test.tsx`: фикстуры без `published`/`archived` и без `test_status`, e2e-сценарий без публикации. Проверка: `app.e2e.test.tsx` проходит.

## 8. Фронтенд: проверка работ одной кнопкой

- [x] 8.1 `api/grading.ts`: `gradeAttempt(resultId, body)` с телом `answers`, удалить `gradeAnswer`. Проверка: `npm run typecheck`, тест api-модуля проходит.
- [x] 8.2 `pages/ReviewPage.tsx`: единые поля «балл»/«комментарий» без кнопок на ответ; подсчёт неоценённых идёт по черновику формы; «Сохранить итог» при неоценённых вопросах не отправляет запрос, показывает уведомление и подсвечивает вопросы; пустое поле — не оценено, `0` — валидная оценка. Проверка: `ReviewPage.test.tsx` покрывает блокировку с уведомлением, успешное сохранение одним запросом и ошибку сервера без потери введённых значений.

## 9. Фронтенд: удаление проверки ответов

- [x] 9.1 Удалить `pages/AnswersCheckPage.tsx`, её тест, `api/answers.ts`, роут `/answers/check` в `App.tsx` и пункт навигации в `components/Layout.tsx`. Проверка: `Layout.test.tsx` не содержит пункта «Проверка ответов», `npm test` проходит, прямой переход на `/answers/check` даёт 404-страницу роутера.

## 10. Документация

- [x] 10.1 Обновить `docs/API.md`: удалены `publish`/`archive`/`restore`, `PATCH /answers/{id}`, `POST /answers/check`; назначение доступно в любом статусе; у `GET /assignments/my` нет `test_status`. Проверка: перечисленные пути отсутствуют в файле, остальные описания соответствуют ответам тестов.
- [x] 10.2 Обновить `docs/er.md`: у `tests` статусы `draft`/`assigned`, переход по назначению и отмене. Проверка: описание соответствует `models/enums.py` и `models/test.py`.

## 11. Интеграционная проверка

- [x] 11.1 Прогнать `.\.venv\Scripts\python.exe -m ruff check . --no-cache` и `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` из корня. Проверка: оба завершаются кодом 0.
- [x] 11.2 Прогнать `cmd /c "node_modules\.bin\vitest.cmd run"`, `cmd /c "node_modules\.bin\tsc.cmd --noEmit"` и `cmd /c "node_modules\.bin\vite.cmd build"` из `frontend/`. Проверка: все три завершаются кодом 0.
- [ ] 11.3 Пройти сценарий вручную: создать черновик, назначить студента, убедиться, что правка недоступна, отменить назначение и снова открыть правку; затем сдать попытку и сохранить итог одной кнопкой. Проверка: действия дают ожидаемые ответы, вкладки и статусы совпадают.

## Workflow follow-up

- Сначала заархивировать изменение `student-graded-results`, затем это: обе дельты меняют требование `GET /assignments/my` в `assignments`.
- После архивации убедиться, что в `openspec/specs/assignments/spec.md` нет `test_status`, а `openspec/specs/answers-check/` удалён.
