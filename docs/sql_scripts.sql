-- Справочный DDL, соответствующий моделям SQLAlchemy (SQLite).
-- Рабочая схема создаётся автоматически: `testlab-init-db [--reset]`
-- (SQLAlchemy create_all). Значения created_at проставляет приложение
-- (UTC), поэтому DEFAULT CURRENT_TIMESTAMP здесь не используется.
--
-- Внешние ключи в SQLite работают только при `PRAGMA foreign_keys=ON`;
-- его выставляет database.create_engine на каждом соединении.

-- =========================================================
-- users
-- =========================================================
CREATE TABLE users (
    id              VARCHAR(36) PRIMARY KEY,
    username        VARCHAR(64)  NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255) NOT NULL,
    role            VARCHAR(20)  NOT NULL DEFAULT 'student',
    created_at      DATETIME     NOT NULL
);

CREATE INDEX ix_users_username ON users (username);

-- =========================================================
-- materials
-- =========================================================
CREATE TABLE materials (
    id           VARCHAR(36)  PRIMARY KEY,
    teacher_id   VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title        VARCHAR(255) NOT NULL,
    file_path    VARCHAR(512) NOT NULL,
    filename     VARCHAR(255) NOT NULL,
    is_uploaded  BOOLEAN      NOT NULL DEFAULT 1,
    created_at   DATETIME     NOT NULL
);

CREATE INDEX ix_materials_teacher_id ON materials (teacher_id);

-- =========================================================
-- tests
-- =========================================================
CREATE TABLE tests (
    id                 VARCHAR(36)  PRIMARY KEY,
    material_id        VARCHAR(36)  NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    teacher_id         VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title              VARCHAR(255) NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'draft',
    generation_params  JSON         NOT NULL,
    created_at         DATETIME     NOT NULL
);

CREATE INDEX ix_tests_material_id ON tests (material_id);
CREATE INDEX ix_tests_teacher_id  ON tests (teacher_id);

-- Переход на статусы draft/assigned для уже существующей БД:
-- значения published/archived больше не входят в TestStatus, и строки с ними
-- не читаются (SQLAlchemy падает с LookupError → 500 на GET /tests).
-- Статус назначается по факту выдачи: у теста есть назначения → assigned.
UPDATE tests
SET status = CASE
    WHEN EXISTS (SELECT 1 FROM assignments a WHERE a.test_id = tests.id) THEN 'assigned'
    ELSE 'draft'
END;

-- =========================================================
-- questions
-- =========================================================
CREATE TABLE questions (
    id           VARCHAR(36) PRIMARY KEY,
    test_id      VARCHAR(36) NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    type         VARCHAR(20) NOT NULL,
    order_index  INTEGER     NOT NULL,
    text         TEXT        NOT NULL,
    points       FLOAT       NOT NULL DEFAULT 1,
    reference_answer TEXT     NULL,
    created_at   DATETIME    NOT NULL
);

CREATE INDEX ix_questions_test_id ON questions (test_id);

-- =========================================================
-- closed_question_options
-- =========================================================
CREATE TABLE closed_question_options (
    id           VARCHAR(36) PRIMARY KEY,
    question_id  VARCHAR(36) NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    text         TEXT        NOT NULL,
    is_correct   BOOLEAN     NOT NULL DEFAULT 0,
    order_index  INTEGER     NOT NULL
);

CREATE INDEX ix_closed_question_options_question_id ON closed_question_options (question_id);

-- =========================================================
-- assignments
-- =========================================================
CREATE TABLE assignments (
    id          VARCHAR(36) PRIMARY KEY,
    test_id     VARCHAR(36) NOT NULL REFERENCES tests(id)  ON DELETE CASCADE,
    student_id  VARCHAR(36) NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    created_at  DATETIME    NOT NULL,
    CONSTRAINT uq_assignments_test_student UNIQUE (test_id, student_id)
);

CREATE INDEX ix_assignments_student_id ON assignments (student_id);

-- =========================================================
-- results
-- =========================================================
CREATE TABLE results (
    id             VARCHAR(36) PRIMARY KEY,
    assignment_id  VARCHAR(36) NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    status         VARCHAR(20) NOT NULL DEFAULT 'in_progress',
    auto_score     FLOAT       NULL,
    final_score    FLOAT       NULL,
    graded_by      VARCHAR(36) NULL REFERENCES users(id) ON DELETE SET NULL,
    graded_at      DATETIME    NULL,
    created_at     DATETIME    NOT NULL,
    CONSTRAINT uq_results_assignment UNIQUE (assignment_id)
);

-- =========================================================
-- answers
-- =========================================================
CREATE TABLE answers (
    id                 VARCHAR(36) PRIMARY KEY,
    result_id          VARCHAR(36) NOT NULL REFERENCES results(id)                 ON DELETE CASCADE,
    question_id        VARCHAR(36) NOT NULL REFERENCES questions(id)               ON DELETE CASCADE,
    selected_option_id VARCHAR(36) NULL     REFERENCES closed_question_options(id) ON DELETE CASCADE,
    answer_text        TEXT        NULL,
    is_correct_auto    BOOLEAN     NULL,
    llm_score          FLOAT       NULL,
    llm_feedback       TEXT        NULL,
    teacher_score      FLOAT       NULL,
    teacher_comment    TEXT        NULL,
    created_at         DATETIME    NOT NULL,
    CONSTRAINT uq_answers_result_question UNIQUE (result_id, question_id)
);

CREATE INDEX ix_answers_question_id ON answers (question_id);
