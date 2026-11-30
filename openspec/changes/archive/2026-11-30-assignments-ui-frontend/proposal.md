# Proposal

## Why

Бэкенд блока 7 готов: `POST /tests/{test_id}/assignments`, `GET /tests/{test_id}/assignments`,
`GET /assignments/my` и `DELETE /assignments/{assignment_id}` работают по спеке `assignments`. Фронтенд о
них не знает: в `frontend/src` нет ни модуля назначений, ни страницы выдачи студентов, поэтому выдать
опубликованный тест можно только через `/docs`. Студент после входа видит заглушку «В API ещё нет
назначений и прохождения тестов» — её текст стал неверным ещё в бэкенде блока 7, а посмотреть, что ему
выдали, неоткуда.

## What Changes

- **Слой запросов под назначения**: новый `src/api/assignments.ts` с `listTestAssignments`,
  `assignStudents`, `cancelAssignment`, `listMyAssignments`; новый `src/api/users.ts` с `listStudents`
  (`GET /users?role=student&limit=&offset=`); типы `AssignmentOut`, `AssignmentListOut`,
  `AssignmentCreateRequest`, `MyAssignmentOut`, `MyAssignmentListOut`, `UserSummaryOut`, `UserListOut` в
  `src/api/types.ts`.
- **Отдельная страница назначений теста** `/tests/:testId/assignments` для преподавателя: шапка с
  названием и статусом теста, возврат в карточку теста, список назначенных студентов с датой выдачи и
  отменой, пустое состояние «Тест ещё никому не назначен».
- **«Назначить» доступно только для `published`**: у `draft` и `archived` кнопка недоступна с подсказкой
  о причине, список выданных при этом виден — бэкенд отдаёт историю выдачи в любом статусе.
- **Диалог выбора студентов**: чекбоксы из первой сотни `GET /users?role=student`, поиск по ФИО и логину
  по загруженным, «Загрузить ещё» при `total > 100`, уже назначенные недоступны с пометкой, счётчик
  выбранных, отправка заблокирована без выбора.
- **Отмена назначения** только после подтверждения в диалоге; после `204` строка исчезает из списка.
- **Мои назначения студента**: новая страница `/assignments` со списком своих назначений — название
  теста, статус, дата выдачи; действий нет, потому что прохождение теста — блок 8.
- **Навигация и точка входа**: пункт «Мои назначения» виден только студенту, `/materials` для студента
  редиректит на `/assignments` (заглушка удаляется), в карточке теста появляется ссылка «Назначения».
- **Ошибки показываются текстом сервера** через существующий `useApiError`: `409` (тест не `published`
  или часть студентов уже назначена), `400` (неизвестный студент или преподаватель в пачке), `404`
  (чужой тест или назначение), `403` (роль) — и приводят к перезапросу состояния.
- **Бэкенд, `docs/API.md`, `AGENTS.md` и схема БД не меняются; новых зависимостей и маршрутов API нет.**

## Capabilities

### New Capabilities

Отсутствуют: выдача теста и её отображение — это поведение того же клиента преподавателя и студента,
которое уже описывает `web-ui`. Отдельная capability дублировала бы её требования о карточке теста,
навигации и едином отображении ошибок.

### Modified Capabilities

- `web-ui`: пять новых требований (страница назначений теста, назначение пачкой студентов, список и
  отмена назначений, мои назначения студента, ссылка на назначения из карточки теста) и одно изменённое
  — сценарий «Роль студента» требования «Список материалов с пагинацией» превращается в редирект на
  `/assignments`.

## Impact

- `frontend/src/api/` — новый `assignments.ts`, новый `users.ts`, типы в `types.ts`.
- `frontend/src/pages/` — новые `TestAssignmentsPage.tsx` и `MyAssignmentsPage.tsx`; редирект для
  студента в `MaterialsPage.tsx`; ссылка «Назначения» в `TestDetailPage.tsx`.
- `frontend/src/components/` — новый `AssignStudentDialog.tsx`; пункт навигации в `Layout.tsx`.
- `frontend/src/App.tsx` — маршруты `/tests/:testId/assignments` и `/assignments`.
- Тесты: новый `frontend/src/api/assignments.test.ts`, новый `frontend/src/api/users.test.ts`, новые
  `frontend/src/pages/TestAssignmentsPage.test.tsx` и `frontend/src/pages/MyAssignmentsPage.test.tsx`,
  сценарий в `frontend/src/app.e2e.test.tsx`, фикстуры в `frontend/src/test/fixtures.ts`.
- Бэкенд, схемы БД, документация API и зависимости фронтенда не затрагиваются.
