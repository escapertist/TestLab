"""Схемы назначений: выдача пачкой, список теста и список студента."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from testlab.models.enums import ResultStatus
from testlab.schemas.common import UtcDatetime
from testlab.schemas.user import UserSummaryOut

MAX_STUDENT_IDS = 100


class AssignmentCreateRequest(BaseModel):
    """Тело выдачи: идентификаторы студентов, дубли означают одного человека."""

    model_config = ConfigDict(extra="forbid")

    student_ids: list[UUID] = Field(min_length=1, max_length=MAX_STUDENT_IDS)


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    test_id: UUID
    student: UserSummaryOut
    created_at: UtcDatetime


class AssignmentListOut(BaseModel):
    items: list[AssignmentOut] = Field(default_factory=list)
    total: int


class MyAssignmentOut(BaseModel):
    """Назначение глазами студента: название теста и состояние попытки."""

    id: UUID
    test_id: UUID
    test_title: str
    created_at: UtcDatetime
    result_id: UUID | None = None
    result_status: ResultStatus | None = None
    final_score: float | None = Field(default=None, description="Только для status=graded")
    max_score: float = Field(description="Сумма баллов вопросов теста")


class MyAssignmentListOut(BaseModel):
    items: list[MyAssignmentOut] = Field(default_factory=list)
    total: int
