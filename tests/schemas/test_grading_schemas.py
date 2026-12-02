"""Схемы проверки: тело итога и параметры списка попыток."""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from testlab.schemas.grading import GradeRequest, ResultListQuery


def test_grade_request_accepts_scores():
    answer_id = uuid4()
    request = GradeRequest(
        answers=[{"answer_id": answer_id, "teacher_score": 1.5, "teacher_comment": "Не хватает примера"}]
    )

    assert request.answers[0].answer_id == answer_id
    assert request.answers[0].teacher_score == 1.5
    assert request.answers[0].teacher_comment == "Не хватает примера"


def test_grade_request_defaults_to_empty_list():
    assert GradeRequest().answers == []
    assert GradeRequest(answers=[]).answers == []


def test_grade_request_keeps_zero_as_score():
    request = GradeRequest(answers=[{"answer_id": uuid4(), "teacher_score": 0}])

    assert request.answers[0].teacher_score == 0


@pytest.mark.parametrize(
    "payload",
    [
        {"answers": [{"answer_id": str(uuid4()), "teacher_score": -0.1}]},
        {"answers": [{"answer_id": str(uuid4()), "teacher_score": 1.0, "unknown": 2}]},
        {"answers": [{"teacher_score": 1.0}]},
        {"answers": "нет"},
        {"unknown": 1},
    ],
)
def test_grade_request_rejects_wrong_body(payload):
    with pytest.raises(ValidationError):
        GradeRequest.model_validate(payload)


def test_list_query_defaults():
    query = ResultListQuery()

    assert query.test_id is None
    assert query.assignment_id is None
    assert query.status is None
    assert query.limit == 20
    assert query.offset == 0


@pytest.mark.parametrize("payload", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_list_query_rejects_out_of_range(payload):
    with pytest.raises(ValidationError):
        ResultListQuery(**payload)
