# Spec Delta

## MODIFIED Requirements

### Requirement: Студент видит только свои назначения

`GET /assignments/my` SHALL возвращать `200` → `{"items": [{"id", "test_id", "test_title", "test_status", "created_at", "result_id", "result_status"}, ...], "total": N}` только для назначений текущего студента, отсортированных по `created_at` по убыванию, затем по `id` по убыванию. `result_id` и `result_status` SHALL быть `null`, если попытка не начата, и заполнены состоянием единственной попытки этого назначения. Роль `student` обязательна: `teacher` получает `403`.

#### Scenario: Свои назначения

- **WHEN** студент запрашивает `GET /assignments/my`
- **THEN** ответ `200` содержит только его назначения, у каждого есть `test_title`

#### Scenario: Два студента

- **WHEN** тест назначен двум студентам
- **THEN** каждый видит только своё назначение, `total` равен 1

#### Scenario: Назначение на архивный тест

- **WHEN** тест, назначенный студенту, отправлен в архив
- **THEN** назначение остаётся в списке с `test_status: archived`

#### Scenario: Попытка не начата

- **WHEN** студент ещё не начинал попытку по назначению
- **THEN** элемент списка содержит `result_id: null` и `result_status: null`

#### Scenario: Попытка в процессе

- **WHEN** по назначению начата, но не сдана попытка
- **THEN** элемент списка содержит её `result_id` и `result_status: in_progress`

#### Scenario: Попытка сдана

- **WHEN** по назначению есть сданная попытка
- **THEN** элемент списка содержит её `result_id` и `result_status: auto_checked` либо `graded`

#### Scenario: Преподаватель запрашивает свои назначения

- **WHEN** `GET /assignments/my` вызывает пользователь с ролью `teacher`
- **THEN** ответ `403`
