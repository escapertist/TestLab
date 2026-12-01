"""Схемы проверки: тело оценки и параметры списка попыток."""

import pytest
from pydantic import ValidationError

from testlab.schemas.grading import AnswerGradeRequest, ResultListQuery


def test_grade_request_accepts_score_and_comment():
    request = AnswerGradeRequest(teacher_score=1.5, teacher_comment="Не хватает примера")

    assert request.teacher_score == 1.5
    assert request.teacher_comment == "Не хватает примера"


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"teacher_score": -0.1},
        {"teacher_score": 1.0, "unknown": 2},
    ],
)
def test_grade_request_rejects_wrong_body(payload):
    with pytest.raises(ValidationError):
        AnswerGradeRequest(**payload)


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
