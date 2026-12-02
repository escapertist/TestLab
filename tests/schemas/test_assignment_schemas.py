"""Схемы назначений: границы пачки и форма ответов."""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from testlab.schemas.assignment import (
    AssignmentCreateRequest,
    AssignmentListOut,
    AssignmentOut,
    MyAssignmentListOut,
    MyAssignmentOut,
)


def test_request_requires_one_to_hundred_ids():
    assert len(AssignmentCreateRequest(student_ids=[uuid4()]).student_ids) == 1
    assert len(AssignmentCreateRequest(student_ids=[uuid4() for _ in range(100)]).student_ids) == 100


@pytest.mark.parametrize("count", [0, 101])
def test_request_rejects_out_of_range_batches(count):
    with pytest.raises(ValidationError):
        AssignmentCreateRequest(student_ids=[uuid4() for _ in range(count)])


def test_request_rejects_unknown_field():
    with pytest.raises(ValidationError):
        AssignmentCreateRequest.model_validate({"student_ids": [str(uuid4())], "test_id": str(uuid4())})


def test_assignment_out_serializes_nested_student():
    payload = {
        "id": str(uuid4()),
        "test_id": str(uuid4()),
        "student": {
            "id": str(uuid4()),
            "username": "petrov",
            "full_name": "Петров Иван",
            "role": "student",
        },
        "created_at": "2026-11-24T10:15:30Z",
    }

    body = AssignmentOut.model_validate(payload).model_dump(mode="json")

    assert body["student"]["full_name"] == "Петров Иван"
    assert set(body) == {"id", "test_id", "student", "created_at"}


def test_lists_default_to_empty():
    assert AssignmentListOut(total=0).items == []
    assert MyAssignmentListOut(total=0).items == []


def test_my_assignment_has_title_without_test_status():
    assignment = MyAssignmentOut(
        id=uuid4(),
        test_id=uuid4(),
        test_title="Итоговый тест",
        created_at="2026-11-24T10:15:30Z",
        max_score=4,
    )

    body = assignment.model_dump(mode="json")

    assert body["test_title"] == "Итоговый тест"
    assert "test_status" not in body
    assert body["created_at"].endswith("Z")
    assert body["max_score"] == 4
    assert body["final_score"] is None
