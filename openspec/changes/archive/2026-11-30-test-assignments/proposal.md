# Proposal

## Why

Опубликованный тест сейчас некуда деть: `tests` целиком живёт под ролью `teacher`, у студента нет
ни одного защищённого эндпоинта, кроме `GET /auth/me`, а `GET /tests/{test_id}` отсекает его ролью.
Донести конкретный тест до конкретного студента нечем — нет ни связи «тест × студент», ни способа
её выдать и увидеть. `docs/API.md` описывает эту связь как `assignments`, но в коде нет ни таблицы,
ни эндпоинтов. Прохождение теста (блок 8) опирается на назначение, поэтому первым делается оно.

Ещё один разрыв: список пользователей не отдаётся вообще, поэтому даже с назначениями выбирать
студента неоткуда.

## What Changes

- **Появляется список студентов**: `GET /users?role=student&limit=&offset=` для роли `teacher`,
  с пагинацией в стиле остальных списков. Роль `student` этот эндпоинт получает `403`.
- **Появляется таблица `assignments`** — связь опубликованного теста со студентом,
  `UNIQUE (test_id, student_id)`. Колонок `status` и `assigned_by` нет: при единственной попытке
  состояние выводится из `results` (блок 8), а выдающего знает `tests.teacher_id`.
- **Тест выдаётся пачкой**: `POST /tests/{test_id}/assignments` принимает `student_ids` и создаёт
  назначение на каждого. Назначить можно только опубликованный тест; чужой тест выглядит как
  отсутствующий (`404`).
- **Появляются два списка**: `GET /tests/{test_id}/assignments` для преподавателя — кто назначен и
  сдал ли; `GET /assignments/my` для студента — только свои назначения, сразу с названием и статусом
  теста, чтобы не делать второй запрос.
- **Назначение отменяется**: `DELETE /assignments/{assignment_id}` возвращает `204`; если попытка
  уже сдана — `409`, иначе `CASCADE` молча унёс бы работу студента.
- **Роль `student` впервые защищена в auth-слое**: появляются `require_student` и `CurrentStudent`
  рядом с `require_teacher`/`CurrentTeacher`.
- **BREAKING:** новых обязательных настроек и зависимостей нет, но таблица `assignments` появляется
  в схеме БД; существующая база получает её только пересозданием (`testlab-init-db --reset`).

## Capabilities

### New Capabilities

- `assignments`: выдача опубликованного теста конкретным студентам, список назначений со стороны
  преподавателя и студента, отмена выдачи, правило «одно назначение на пару тест × студент» и
  недоступность чужого назначения.
- `users`: список пользователей с фильтром по роли и пагинацией — источник выбора студентов;
  доступен только преподавателю.

### Modified Capabilities

Отсутствуют: требования существующих capability не меняются. `tests-lifecycle` описывает управление
тестом и остаётся в силе — назначение работает только с уже опубликованным тестом и его статус не
трогает. `questions-crud` не затрагивается.

## Impact

- `src/testlab/models/assignment.py` — новая модель; `models/__init__.py` — импорт, чтобы
  `Base.metadata` остался полным.
- `src/testlab/repositories/assignment.py` — репозиторий; `repositories/uow.py` — новое поле
  `assignments`.
- `src/testlab/services/assignment.py` — выдача, списки, отмена; `services/auth.py` — `require_student`.
- `src/testlab/schemas/assignment.py` — вход и выход назначений; `schemas/user.py` — `UserSummaryOut`,
  `UserListQuery`, `UserListOut`.
- `src/testlab/routers/assignment.py` — новый роутер с префиксами `/tests` и `/assignments`;
  `routers/user.py` — `GET /users`; `dependencies/assignment.py`, `dependencies/auth.py` — проводка.
- `src/testlab/errors.py` — доменная ошибка для `400` (неизвестный студент), её маппинг.
- `tests/api/test_assignments.py`, `tests/api/test_users.py`, `tests/services/test_assignment_service.py`,
  `tests/repositories/test_assignment_repository.py`.
- `docs/API.md`, `docs/API_detailed.md`, `docs/er.md`, `AGENTS.md`.
- Блок 8 (`test-attempts`) получит `results.assignment_id` внешним ключом на эту таблицу; остальные
  блоки не затрагиваются, новых пакетов нет.
