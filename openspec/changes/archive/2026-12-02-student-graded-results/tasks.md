# Tasks

## 1. Бэкенд: баллы за вопрос в детали попытки

- [x] 1.1 В `src/testlab/services/result.py` добавить `AnswerGrade(score, comment)` и заполнять
      `AttemptDetail.answer_grades` только при статусе `graded`, переиспользуя `_is_correct` для
      закрытых вопросов; проверить тестом в `tests/services/test_result_service.py`, что до проверки
      словарь пуст, а после — баллы по закрытому и открытому ответу.
      Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/services/test_result_service.py`
- [x] 1.2 В `src/testlab/schemas/result.py` добавить `AttemptAnswerResultOut` с `score` и
      `teacher_comment` и использовать его в `ResultDetailOut`, оставив `PUT /results/{id}/answers/{qid}`
      на прежнем `AttemptAnswerOut`; тест в `tests/schemas/test_result_schemas.py` — defaults `None` и
      отсутствие `llm_*`.
      Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/schemas/test_result_schemas.py`
- [x] 1.3 В `src/testlab/routers/result.py` передать новые поля в `_detail_out` из
      `detail.answer_grades`; тест в `tests/api/test_attempts.py` — `graded` отдаёт `score` и
      `teacher_comment`, `auto_checked` отдаёт `null`, а `llm_score`, `llm_feedback`, `is_correct_auto`
      и `reference_answer` в ответе отсутствуют.
      Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/api/test_attempts.py`

## 2. Бэкенд: итог и сумма баллов в списке назначений

- [x] 2.1 В `src/testlab/services/assignment.py` добавить `StudentAssignment.max_score` — сумму `points`
      из уже загруженных `assignment.test.questions`; тест в `tests/services/test_assignment_service.py`
      на сумму по нескольким вопросам и на `0` для теста без вопросов.
      Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/services/test_assignment_service.py`
- [x] 2.2 В `src/testlab/schemas/assignment.py` добавить `final_score` и `max_score` в `MyAssignmentOut`
      и прокинуть их в `src/testlab/routers/assignment.py`; тест в `tests/api/test_assignments.py` —
      `max_score` заполнен и без попытки, `final_score` равен `null` для `auto_checked` и числу для
      `graded`.
      Проверка: `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/api/test_assignments.py`

## 3. Фронтенд: карточка назначения

- [x] 3.1 В `frontend/src/api/types.ts` добавить `final_score` и `max_score` в `MyAssignmentOut` и
      `score`/`teacher_comment` в тип ответа для детали попытки, не меняя тип ответа `PUT`.
      Проверка: `cmd /c "node_modules\.bin\tsc.cmd --noEmit"` (из `frontend/`)
- [x] 3.2 Вынести `formatScore` из `frontend/src/pages/GradingPage.tsx` в `frontend/src/utils/format.ts`
      и перевести страницу проверки на него; добавить `frontend/src/components/AssignmentStatusBadge.tsx`
      с подписями «Надо сделать», «На проверке», «Тест проверен» на тех же цветовых классах, что у
      `ResultStatusBadge`.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run AssignmentStatusBadge format"` (из `frontend/`)
- [x] 3.3 В `frontend/src/pages/MyAssignmentsPage.tsx` показывать бейдж состояния, итог «X из Y» только
      при `graded` и задать `staleTime: 0` для запроса списка; тест в
      `frontend/src/pages/MyAssignmentsPage.test.tsx` — четыре состояния карточки (без попытки,
      `in_progress`, `auto_checked`, `graded`) и отсутствие балла при `auto_checked`.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run MyAssignmentsPage"` (из `frontend/`)

## 4. Фронтенд: экран проверенной попытки

- [x] 4.1 В `frontend/src/pages/AttemptPage.tsx` показать при `graded` итог «X из Y» (знаменатель — сумма
      `points` вопросов), балл «N из M» у каждого вопроса, отметку «верно/неверно» у закрытого,
      комментарий преподавателя у открытого и подпись «нет ответа» для неотвеченного вопроса; при
      `auto_checked` баллов не показывать; задать `staleTime: 0` для запроса попытки.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run AttemptPage"` (из `frontend/`)
- [x] 4.2 Переписать в `frontend/src/pages/AttemptPage.test.tsx` утверждение об отсутствии баллов
      (строка 261) на проверку разбора при `graded` и сохранения скрытости баллов при `auto_checked`;
      добавить кейсы «комментарий преподавателя виден», «балл модели и эталон не показаны».
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run AttemptPage"` (из `frontend/`)
- [x] 4.3 Обновить фикстуры в `frontend/src/test/fixtures.ts` (поля `score`, `teacher_comment`,
      `final_score`, `max_score`) и сценарий в `frontend/src/app.e2e.test.tsx` — путь «студент сдал →
      преподаватель выставил итог → студент видит баллы на карточке и в разборе».
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run"` (из `frontend/`)

## 5. Документация и интеграционная проверка

- [x] 5.1 Обновить `docs/API.md` — формы ответов `GET /assignments/my` и `GET /results/{result_id}` с
      новыми полями и с явной пометкой, что `llm_*` и эталоны студенту не отдаются.
      Проверка: сверка примеров с ответами тестов из групп 1–2.
- [x] 5.2 Прогнать линтер и полный набор тестов бэкенда.
      Проверка: `.\.venv\Scripts\python.exe -m ruff check . --no-cache` и
      `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider`
- [x] 5.3 Прогнать фронтенд целиком.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run"`, `cmd /c "node_modules\.bin\tsc.cmd --noEmit"`
      и `cmd /c "node_modules\.bin\vite.cmd build"` (из `frontend/`)

## 6. Итерация по карточке и разбору

- [x] 6.1 Сделать карточку сданной попытки кликабельной целиком и убрать действие «Просмотреть ответы»;
      проверка: `MyAssignmentsPage.test.tsx` и `app.e2e.test.tsx` открывают попытку кликом по карточке,
      ссылки с текстом «Просмотреть ответы» больше нет.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run MyAssignmentsPage app.e2e"` (из `frontend/`)
- [x] 6.2 Заменить статус «Тест проверен» на метку «Оценка X/Y» из `final_score` и `max_score`;
      проверка: `AssignmentStatusBadge.test.tsx` показывает «Оценка 1.5/2» и не показывает «Тест проверен».
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run AssignmentStatusBadge"` (из `frontend/`)
- [x] 6.3 Выделить балл за вопрос цветом (0 — красный, больше 0 — зелёный) и итог сверху страницы синей
      меткой; проверка: `AttemptPage.test.tsx` и `app.e2e.test.tsx` проходят с новой вёрсткой.
      Проверка: `cmd /c "node_modules\.bin\vitest.cmd run AttemptPage app.e2e"` (из `frontend/`)

## Workflow follow-up

- Архивировать изменение через `/openspec-archive-change` после успешного ревью.
