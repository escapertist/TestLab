# Tasks

## 1. Модель и репозиторий

- [x] 1.1 Добавить модель `Assignment` (`id`, `test_id`, `student_id`, `created_at`, `UNIQUE(test_id, student_id)`) в `models/assignment.py` и импорт в `models/__init__.py`; проверить, что `Base.metadata.tables` содержит `assignments`, запуском `python -c "import testlab.models; from testlab.database import Base; print('assignments' in Base.metadata.tables)"`
- [x] 1.2 Добавить `AssignmentRepository` (`create_batch`, `list_by_test` с `selectinload(student)`, `list_by_student` с `test`, `get_with_owner`, `existing_student_ids`, `delete`) и поле `assignments` в `UnitOfWork`; проверить тестами в `tests/repositories/test_assignment_repository.py`, включая отказ второго назначения на ту же пару
- [x] 1.3 Обновить `docs/er.md`: у `assignments` остаются `id`, `test_id`, `student_id`, `created_at`, без `status` и `assigned_by`; проверить, что описание совпадает с моделью 1.1

## 2. Роль студента и список пользователей

- [x] 2.1 Добавить `AuthService.require_student` и `CurrentStudent` в `dependencies/auth.py`; проверить тестом, что студент проходит, а преподаватель получает `403`
- [x] 2.2 Добавить `UserRepository.list(role, limit, offset)` с сортировкой по `full_name`, затем `id`, и `total`; проверить в `tests/repositories/test_user_repository.py`
- [x] 2.3 Добавить схемы `UserSummaryOut`, `UserListQuery`, `UserListOut` в `schemas/user.py`; проверить в `tests/schemas/test_user_schemas.py`, что `limit=0`, `limit=101`, `offset=-1` и неизвестная роль отклоняются
- [x] 2.4 Добавить второй роутер `/users` с `GET /users` в `routers/user.py` и зарегистрировать его в `create_app`; покрыть `tests/api/test_users.py` — `200` для преподавателя, `403` для студента, `401` без токена, фильтр по роли, пагинация, отсутствие `password_hash` в ответе
- [x] 2.5 Дописать `GET /users` в `docs/API.md` (нумерация разделов и таблица эндпоинтов) и проверить, что путь упомянут в файле

## 3. Схемы и сервис назначений

- [x] 3.1 Добавить доменную ошибку `AssignmentValidationError` и её маппинг в `400` в `errors.py`; проверить тестом в `tests/api/test_errors.py`, что обработчик возвращает `400` с `detail`
- [x] 3.2 Добавить схемы `AssignmentCreateRequest` (`student_ids`, 1..100), `AssignmentOut` с вложенным `UserSummaryOut`, `AssignmentListOut`, `MyAssignmentOut`, `MyAssignmentListOut` в `schemas/assignment.py`; проверить в `tests/schemas/test_assignment_schemas.py` границы списка и сериализацию вложенного студента
- [x] 3.3 Реализовать `AssignmentService.assign` — проверка владения тестом (`404`), статуса `published` (`409`), существования пользователей с ролью `student` (`400`), уже созданных пар (`409`), создание пачки и один `commit`; покрыть `tests/services/test_assignment_service.py` каждую ветку отказа
- [x] 3.4 Реализовать `AssignmentService.list_for_test`, `list_for_student`, `cancel` с проверкой владельца (`404`) и порядком сортировки; проверить тестами сервиса, что `list_for_student` не отдаёт чужие назначения, а `cancel` работает повторно вызываемо только до первого удаления

## 4. Эндпоинты назначений

- [x] 4.1 Добавить `routers/assignment.py` (роутеры `/tests` и `/assignments`), `dependencies/assignment.py` и регистрацию в `create_app`; покрыть `tests/api/test_assignments.py` — `201` на пачку, `GET` теста, `GET /assignments/my`, `204` на отмену, `400`/`403`/`404`/`409`/`422`
- [x] 4.2 Дополнить `tests/test_startup.py` новыми путями (`/users`, `/tests/{test_id}/assignments`, `/assignments/my`, `/assignments/{assignment_id}`) и проверить, что пары «метод + путь» остались уникальными
- [x] 4.3 Перевести раздел назначений в `docs/API.md` из «не реализовано (план)» в «реализовано» с фактическими путями и кодами ошибок, а `docs/API_detailed.md` — блок 7 и `GET /users` по новым эндпоинтам; проверить, что в разделах назначений и пользователей не осталось путей `POST /assignments/{assignment_id}/start` и фильтров `GET /assignments?test_id=&student_id=&status=` (старый план блока 8 остаётся в своём разделе до change `test-attempts`)
- [x] 4.4 Обновить `AGENTS.md`: новые модули в структуре проекта, строка про модель данных (таблица `assignments`), роль `student` в разделе аутентификации

## 5. Проверка

- [x] 5.1 Запустить `.\.venv\Scripts\python.exe -m ruff check . --no-cache` — без замечаний
- [x] 5.2 Запустить `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` — все тесты проходят, включая `tests/test_imports.py`

## Workflow follow-up

- Заархивировать change после проверки: `openspec archive test-assignments`.
- Следующий change `test-attempts` (блок 8) добавляет `results`/`answers`, `GET /assignments/{id}`,
  `POST /assignments/{id}/submit`, `result_status` в списках назначений и `409` при отмене сданного.
