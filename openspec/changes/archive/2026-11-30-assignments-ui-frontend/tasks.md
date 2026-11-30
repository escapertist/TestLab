# Tasks

## 1. Типы и слой запросов

- [x] 1.1 Добавить в `frontend/src/api/types.ts` типы `UserSummaryOut`, `UserListOut`, `AssignmentCreateRequest`, `AssignmentOut`, `AssignmentListOut`, `MyAssignmentOut`, `MyAssignmentListOut` по схемам `src/testlab/schemas/assignment.py` и `src/testlab/schemas/user.py`; проверить `npm run typecheck`.
- [x] 1.2 Создать `frontend/src/api/users.ts` с `listStudents({ limit = 100, offset = 0 })` на `GET /users?role=student&...`; покрыть `frontend/src/api/users.test.ts` (путь, `role=student`, `limit`/`offset`, разбор `items` и `total`) и убедиться, что `npm test` проходит.
- [x] 1.3 Создать `frontend/src/api/assignments.ts`: `listTestAssignments(testId)`, `assignStudents(testId, studentIds)`, `cancelAssignment(assignmentId)`, `listMyAssignments()`; покрыть `frontend/src/api/assignments.test.ts` (методы и пути, тело `{student_ids}` без дублей, разбор `{items, total}`, `204` на отмене).
- [x] 1.4 Добавить в `frontend/src/test/fixtures.ts` фикстуры `studentSummary`, `assignmentItem`, `assignmentList`, `myAssignmentList`; проверить, что они типизируются и используются новыми тестами.

## 2. Страница назначений преподавателя

- [x] 2.1 Создать `frontend/src/pages/TestAssignmentsPage.tsx`: шапка с названием и статусом теста, возврат «К тесту», запрос `["test", testId]`, список `["assignments", testId]`, пустое состояние, экраны `404` и `403`; покрыть `frontend/src/pages/TestAssignmentsPage.test.tsx` (список с ФИО и датой, пустой список, `404`, `403`).
- [x] 2.2 Создать `frontend/src/components/AssignStudentDialog.tsx`: `useInfiniteQuery` по студентам (страница 100, `getNextPageParam`), поиск по загруженным по ФИО и логину, кнопка догрузки, выбор в `Map`, счётчик выбранных, отправка `assignStudents`; покрыть `frontend/src/components/AssignStudentDialog.test.tsx` (выбор нескольких, поиск, догрузка с сохранением выбора, недоступный уже назначенный студент, пустой список).
- [x] 2.3 Сделать назначение доступным только для `published`: у `draft` и `archived` кнопка недоступна с подсказкой, список назначений остаётся видимым; проверить сценарием в `TestAssignmentsPage.test.tsx`.
- [x] 2.4 Обработать `409` и `400` при назначении: `Alert` с текстом сервера внутри диалога, выбор не сбрасывается, `["assignments", testId]` инвалидируется; проверить сценарием в `AssignStudentDialog.test.tsx`.
- [x] 2.5 Отмена назначения по `ConfirmDialog` → `DELETE` → инвалидация списка; `404` показывает текст сервера и перезапрашивает список; покрыть сценариями подтверждения, отказа и `404` в `TestAssignmentsPage.test.tsx`.

## 3. Маршруты, навигация, точка входа

- [x] 3.1 Зарегистрировать в `frontend/src/App.tsx` маршруты `/tests/:testId/assignments` и `/assignments`; проверить, что `renderApp(["/tests/<id>/assignments"])` открывает страницу назначений, а `renderApp(["/assignments"])` — страницу студента.
- [x] 3.2 Добавить в `frontend/src/pages/TestDetailPage.tsx` ссылку «Назначения» независимо от статуса теста; покрыть сценариями черновика и опубликованного теста в `frontend/src/pages/TestDetailPage.test.tsx`.
- [x] 3.3 Показывать в `frontend/src/components/Layout.tsx` пункт «Мои назначения» только студенту; проверить сценарием в `MyAssignmentsPage.test.tsx` (у студента пункт есть, у преподавателя его нет).
- [x] 3.4 Заменить заглушку студента в `frontend/src/pages/MaterialsPage.tsx` на `<Navigate to="/assignments" replace />`; обновить сценарий в `frontend/src/pages/MaterialsPage.test.tsx` — проверяется редирект на «Мои назначения», а не текст заглушки.

## 4. Страница «Мои назначения»

- [x] 4.1 Создать `frontend/src/pages/MyAssignmentsPage.tsx`: ключ `["assignments", "my"]`, список с названием теста, `TestStatusBadge` и датой выдачи, пустое состояние, экран `403` и пояснение о прохождении в следующем блоке; покрыть `frontend/src/pages/MyAssignmentsPage.test.tsx` (список, пусто, `403`).

## 5. Интеграция и проверки

- [x] 5.1 Добавить в `frontend/src/app.e2e.test.tsx` сценарий преподавателя с посевом сессии: материалы → опубликованный тест → «Назначения» → выбор двух студентов → строки в списке → отмена одной; убедиться, что `npm test` проходит.
- [x] 5.2 Проверить, что в `AGENTS.md` и `README.md` не осталось описаний, противоречащих новым экранам (заглушка студента, маршруты), и при необходимости уточнить абзац про фронтенд.
- [x] 5.3 Прогнать в `frontend/` `npm run typecheck`, `npm test`, `npm run build` и убедиться, что все три проходят без ошибок.

## Workflow follow-up

- Заархивировать change после того, как проверки выполнены и ревью пройдено.
- Проверить результат архивирования в `openspec/specs/web-ui/spec.md`.
