# Spec Delta

## MODIFIED Requirements

### Requirement: Состояние попытки показывает вопросы без правильности

`GET /results/{result_id}` SHALL возвращать `200` → `{id, assignment_id, test_id, test_title, status, auto_score, final_score, questions: [{id, type, text, points, order_index, options: [{id, text, order_index}]}], answers: [{question_id, selected_option_id, answer_text, score, teacher_comment}]}`. Поля `is_correct`, `reference_answer`, `is_correct_auto`, `llm_score` и `llm_feedback` SHALL NOT попадать в ответ.

Поля `score` и `teacher_comment` SHALL заполняться только при статусе `graded`; при `in_progress` и `auto_checked` SHALL быть `null`. `score` — выставленные баллы за вопрос: закрытый — `points` при верном автоответе и `0` иначе, открытый — `teacher_score`. `teacher_comment` — комментарий преподавателя и SHALL быть непустым только у открытого ответа.

#### Scenario: Закрытый вопрос без флага правильности

- **WHEN** студент запрашивает состояние своей попытки по тесту с закрытым вопросом
- **THEN** в `questions` есть варианты с `id`, `text`, `order_index`, но без `is_correct`

#### Scenario: Открытый вопрос без эталона

- **WHEN** в тесте есть открытый вопрос
- **THEN** его элемент в `questions` не содержит ни `options`, ни `reference_answer`

#### Scenario: Свои ответы рядом с вопросами

- **WHEN** студент сохранил ответы и запрашивает состояние попытки
- **THEN** ответы приходят в `answers`, по элементу на сохранённый ответ
- **AND** у каждого элемента `score` и `teacher_comment` равны `null`

#### Scenario: Баллы за вопросы после проверки

- **WHEN** преподаватель выставил итог, и студент запрашивает состояние попытки
- **THEN** у закрытого ответа `score` равен `points` вопроса при верном ответе и `0` иначе
- **AND** у открытого ответа `score` равен `teacher_score`, а `teacher_comment` — комментарию преподавателя

#### Scenario: Проверка ещё не завершена

- **WHEN** попытка в статусе `auto_checked`
- **THEN** `score` и `teacher_comment` у всех ответов равны `null`, даже если закрытые вопросы уже оценены автооценкой

#### Scenario: Вердикт модели скрыт

- **WHEN** при сдаче модель проверила открытый ответ и заполнила `llm_score` и `llm_feedback`
- **THEN** этих полей нет в ответе ни до, ни после проверки преподавателем

#### Scenario: Вопрос без ответа

- **WHEN** студент не отвечал на вопрос попытки
- **THEN** элемента для этого вопроса нет в `answers`, а `score` за него не отдаётся

#### Scenario: Чужая попытка

- **WHEN** состояние попытки запрашивает другой студент или преподаватель
- **THEN** ответ `404`, содержимое не раскрывается
