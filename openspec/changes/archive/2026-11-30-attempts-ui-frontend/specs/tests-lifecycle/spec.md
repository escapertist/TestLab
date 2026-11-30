# Spec Delta

## MODIFIED Requirements

### Requirement: Список своих тестов

`GET /tests?limit=&offset=` SHALL возвращать `{"items": [Test, ...], "total": N}` только для тестов текущего преподавателя, отсортированных по `created_at` по убыванию, затем по `id` по убыванию. `limit` по умолчанию 20, допустимый диапазон 1..100; `offset` не меньше 0; значение вне диапазона — `422`.

#### Scenario: Пагинация

- **WHEN** у преподавателя 25 тестов и запрошен `limit=10&offset=20`
- **THEN** ответ `200` содержит 5 последних по `created_at` элементов и `total=25`

#### Scenario: Чужие тесты не попадают в список

- **WHEN** тесты есть у двух преподавателей
- **THEN** каждый видит только свои тесты, `total` считает только свои

#### Scenario: Пустой список

- **WHEN** у преподавателя нет тестов
- **THEN** ответ `200` содержит `items: []` и `total=0`

#### Scenario: Невалидные параметры пагинации

- **WHEN** `limit=0`, `limit=101` или `offset=-1`
- **THEN** ответ `422`

#### Scenario: Элемент списка без вопросов

- **WHEN** клиент получает список тестов
- **THEN** элемент содержит `id`, `material_id`, `material_title`, `title`, `status`, `created_at` и не содержит `questions`

### Requirement: Тест отдаётся с вопросами

`GET /tests/{test_id}` SHALL возвращать `200` с тестом: `id`, `material_id`, `material_title`, `title`, `status`, `generation_params`, `created_at` и `questions` в порядке `order_index`, с вариантами у закрытых вопросов и `reference_answer` у открытых. `material_title` — название материала, по которому сгенерирован тест.

#### Scenario: Карточка своего теста

- **WHEN** преподаватель запрашивает свой тест
- **THEN** ответ `200` содержит тест со всеми вопросами, вариантами и эталонными ответами
- **AND** `material_title` совпадает с названием материала этого теста

#### Scenario: Порядок вопросов

- **WHEN** у теста вопросы с `order_index` 1..7
- **THEN** `questions` в ответе идут в порядке `order_index`

#### Scenario: Закрытый вопрос

- **WHEN** тест содержит закрытый вопрос
- **THEN** у вопроса есть `options` с `is_correct`, а `reference_answer` равен `null`
