```mermaid
erDiagram
    users ||--o{ materials : "teacher_id"
    users ||--o{ tests : "teacher_id"
    users ||--o{ assignments : "student_id"
    users ||--o{ results : "graded_by"

    materials ||--o{ tests : "material_id"

    tests ||--o{ questions : "test_id"
    questions ||--o{ closed_question_options : "question_id"

    tests ||--o{ assignments : "test_id"
    assignments ||--o{ results : "assignment_id"

    results ||--o{ answers : "result_id"
    questions ||--o{ answers : "question_id"
    closed_question_options ||--o{ answers : "selected_option_id"

    users {
        uuid id PK
        string username
        string password_hash
        string full_name
        string role
        timestamp created_at
    }

    materials {
        uuid id PK
        uuid teacher_id FK
        string title
        string file_path
        string filename
        bool is_uploaded
        timestamp created_at
    }

    tests {
        uuid id PK
        uuid material_id FK
        uuid teacher_id FK
        string title
        string status
        json generation_params
        timestamp created_at
    }

    questions {
        uuid id PK
        uuid test_id FK
        string type
        int order_index
        text text
        float points
        text reference_answer
        timestamp created_at
    }

    closed_question_options {
        uuid id PK
        uuid question_id FK
        text text
        bool is_correct
        int order_index
    }

    assignments {
        uuid id PK
        uuid test_id FK
        uuid student_id FK
        timestamp created_at
    }

    results {
        uuid id PK
        uuid assignment_id FK
        string status
        numeric auto_score
        numeric final_score
        uuid graded_by FK
        timestamp graded_at
        timestamp created_at
    }

    answers {
        uuid id PK
        uuid result_id FK
        uuid question_id FK
        text answer_text
        uuid selected_option_id FK
        bool is_correct_auto
        numeric llm_score
        text llm_feedback
        numeric teacher_score
        text teacher_comment
        timestamp created_at
    }
```

Уникальность: `assignments (test_id, student_id)`, `results (assignment_id)` — одна попытка на
назначение, `answers (result_id, question_id)` — один ответ на вопрос попытки.

`tests.status` — `draft` (назначений нет, содержимое редактируется) или `assigned` (есть хотя бы одно
назначение, содержимое заморожено). Статус выставляется при назначении и откатывается в `draft`, когда
отменено последнее назначение; ручных переходов нет. `results.status` — `in_progress` → `auto_checked`
(на сдаче) → `graded` (после сохранения оценок и итога).

Каскады (`ON DELETE CASCADE`): `materials → tests → questions → closed_question_options`,
`tests → assignments → results → answers`, `questions → answers`. Удаление теста уносит назначения,
попытки и ответы; удаление материала — тесты и всё, что ниже. У `results.graded_by` — `ON DELETE
SET NULL`.