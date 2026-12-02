"""Схемы прохождения: правильность не раскрывается, тело ответа — ровно одно поле."""

import pytest
from pydantic import ValidationError

from testlab.schemas.result import (
    AnswerSaveRequest,
    AttemptAnswerResultOut,
    AttemptOptionOut,
    AttemptQuestionOut,
    ResultDetailOut,
    ResultOut,
)

QUESTION_ID = "2b6e2c1e-1111-4000-8000-000000000000"
OPTION_ID = "2b6e2c1e-2222-4000-8000-000000000000"
ASSIGNMENT_ID = "2b6e2c1e-3333-4000-8000-000000000000"
RESULT_ID = "2b6e2c1e-4444-4000-8000-000000000000"
TEST_ID = "2b6e2c1e-5555-4000-8000-000000000000"


def test_attempt_question_hides_correctness():
    fields = set(AttemptQuestionOut.model_fields)
    option_fields = set(AttemptOptionOut.model_fields)

    assert fields == {"id", "type", "text", "points", "order_index", "options"}
    assert "is_correct" not in option_fields
    assert "reference_answer" not in fields


def test_answer_save_accepts_exactly_one_field():
    closed = AnswerSaveRequest(selected_option_id=OPTION_ID)
    opened = AnswerSaveRequest(answer_text="Развёрнутый ответ")

    assert closed.answer_text is None
    assert opened.selected_option_id is None


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"selected_option_id": None},
        {"selected_option_id": OPTION_ID, "answer_text": "оба"},
        {"answer_text": ""},
        {"unknown": 1},
    ],
)
def test_answer_save_rejects_wrong_body(payload):
    with pytest.raises(ValidationError):
        AnswerSaveRequest(**payload)


def test_result_detail_has_no_correctness_fields():
    detail = ResultDetailOut(
        id=RESULT_ID,
        assignment_id=ASSIGNMENT_ID,
        test_id=TEST_ID,
        status="in_progress",
        test_title="Тест",
    )

    assert detail.auto_score is None
    assert detail.final_score is None
    assert detail.questions == []
    assert detail.answers == []
    assert "is_correct_auto" not in ResultDetailOut.model_fields


def test_result_out_serializes_scores():
    body = ResultOut(
        id=RESULT_ID,
        assignment_id=ASSIGNMENT_ID,
        test_id=TEST_ID,
        status="graded",
        auto_score=2.0,
        final_score=2.0,
    ).model_dump(mode="json")

    assert body == {
        "id": RESULT_ID,
        "assignment_id": ASSIGNMENT_ID,
        "test_id": TEST_ID,
        "status": "graded",
        "auto_score": 2.0,
        "final_score": 2.0,
    }


def test_attempt_answer_result_adds_only_grades():
    fields = set(AttemptAnswerResultOut.model_fields)
    answer = AttemptAnswerResultOut(question_id=QUESTION_ID)

    assert fields == {"question_id", "selected_option_id", "answer_text", "score", "teacher_comment"}
    assert answer.score is None
    assert answer.teacher_comment is None
    assert not [name for name in fields if name.startswith("llm_")]
