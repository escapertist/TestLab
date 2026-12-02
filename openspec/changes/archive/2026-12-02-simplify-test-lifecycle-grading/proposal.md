# Proposal

## Why

Статус `published` ничего не даёт: опубликованные тесты видит только сам преподаватель, поэтому шаг
публикации — обязательный клик без наблюдаемого эффекта. Реальная граница проходит там, где тест
получает первого студента: содержимое замораживается, попытки начинают ссылаться на вопросы. Архив
при этом оказался тупиком: назначенный тест нельзя вернуть в работу (`restore` → `409`), а хранить
тест «навсегда закрытым» бессмысленно — единственное действие остаётся удаление. Отдельная вкладка
«Проверка ответов» дублирует проверку работ и ничего не сохраняет.

## What Changes

- **BREAKING** Удаляются переходы `POST /tests/{test_id}/publish`, `/archive` и `/restore`.
- **BREAKING** `status` теста становится производным от назначений: `draft` (назначений нет) и
  `assigned` (есть хотя бы одно назначение). Значение `assigned` выставляет сервис назначений при
  выдаче, `draft` — при отмене последнего назначения. Значения `published` и `archived` исчезают из
  enum, фильтра `GET /tests?status=` и схем.
- **BREAKING** Правка теста закрывается наличием назначений: `PATCH /tests/{test_id}` и любые
  изменения вопросов отвечают `409`, пока тест назначен. Отмена назначения (пока попытка не сдана)
  возвращает тест в `draft` и снова открывает правку.
- Назначение разрешено и для `draft`, и для `assigned`: у назначенного теста можно добрать
  студентов, но нельзя изменить содержимое. Назначить архивный/опубликованный тест больше нельзя —
  этих состояний нет.
- Из `GET /assignments/my` убирается поле `test_status`: статус теста в назначении всегда `assigned`
  и студенту не показывался.
- **BREAKING** `POST /answers/check` удаляется целиком вместе с вкладкой «Проверка ответов»: проверять
  ответ можно только в рамках сохранённой попытки (`POST /answers/{answer_id}/llm-check`) или
  автоматически при сдаче.
- **BREAKING** `PATCH /answers/{answer_id}` удаляется. Единственное сохранение оценки —
  `POST /results/{result_id}/grade` с телом `{"answers": [...]}`: сервис проверяет все оценки
  (владелец, открытый вопрос, `0..points`, «оценён каждый отвеченный открытый вопрос»), записывает их
  и фиксирует итог одной транзакцией. Невалидное тело — `400`, ничего не сохраняется.

Вне области: пересдача тому же студенту (пара `(test_id, student_id)` остаётся уникальной), правка
балла после фиксации итога, изменения в прохождении попытки и в правилах оценивания.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `tests-lifecycle`: публикация, архивирование и возврат из архива удаляются; статусы `draft` и
  `assigned`; правка закрывается назначениями, а не статусом.
- `questions-crud`: правка вопросов доступна только тесту без назначений, а не только `draft` по
  статусу.
- `assignments`: назначение больше не требует `published`; `test_status` уходит из студенческой
  схемы; отмена последнего назначения возвращает тест в `draft`.
- `grading`: оценка открытого ответа больше не сохраняется отдельным `PATCH`; итог фиксируется одним
  запросом с оценками в теле.
- `answers-check`: капабилити удаляется полностью — все четыре требования.
- `web-ui`: пункт «Проверка ответов» и её страница уходят; вкладок статусов три; действия карточки
  теста ограничены правкой черновика и удалением; форма проверки сохраняет всё одной кнопкой.

## Impact

- Модель: `models/enums.py` (`TestStatus`), `models/test.py` (значение по умолчанию), данные — строки
  `published`/`archived` нужно сбросить (`testlab-init-db --reset`) либо перевести в `draft`.
- Сервисы: `services/test.py` (удаление `publish`/`archive`/`restore`, правило правки),
  `services/question.py` (условие правки), `services/assignment.py` (переходы статуса),
  `services/grading.py` (единая оценка и итог), `services/answers.py` (удаление).
- Роутеры/схемы/DI: `routers/test.py`, `routers/grading.py`, `routers/answers.py` (удаление),
  `schemas/answers.py` (удаление), `schemas/grading.py`, `schemas/assignment.py`,
  `dependencies/answers.py` (удаление), `__main__.py` (снятие регистрации роутера).
- Тесты: `tests/api/test_tests.py`, `test_questions.py`, `test_assignments.py`, `test_grading.py`,
  `test_answers.py` (удаление), `tests/services/test_test_service.py`, `test_assignment_service.py`,
  `test_question_service.py`, `test_grading_service.py`, `tests/repositories/*`, `tests/helpers.py`.
- Фронтенд: `pages/AnswersCheckPage.tsx` + тест, `api/answers.ts`, `api/grading.ts`, `api/types.ts`,
  `App.tsx`, `components/Layout.tsx`, `pages/TestsPage.tsx`, `pages/MaterialPage.tsx`,
  `pages/TestDetailPage.tsx`, `pages/TestAssignmentsPage.tsx`, `components/TestStatusBadge.tsx`,
  `pages/ReviewPage.tsx`, `hooks/useTestCounts.ts`, `test/fixtures.ts`.
- Документы: `docs/API.md`, `docs/er.md`, `docs/sql_scripts.sql`.
