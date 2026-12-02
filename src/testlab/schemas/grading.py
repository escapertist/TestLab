"""Схемы проверки попыток преподавателем: список, просмотр и оценка ответа."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from testlab.models.enums import ResultStatus
from testlab.schemas.common import UtcDatetime
from testlab.schemas.result import ResultOut
from testlab.schemas.test import QuestionOut
from testlab.schemas.user import UserSummaryOut


class ResultListQuery(BaseModel):
    """Фильтры и пагинация проверяемых попыток."""

    test_id: UUID | None = Field(default=None, description="Только попытки этого теста")
    assignment_id: UUID | None = Field(default=None, description="Только попытка этого назначения")
    status: ResultStatus | None = Field(default=None, description="Только попытки в этом статусе")
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class TeacherResultOut(ResultOut):
    """Попытка глазами преподавателя: чей студент и по какому тесту."""

    test_title: str
    student: UserSummaryOut
    graded_at: UtcDatetime | None = None
    created_at: UtcDatetime


class ResultListOut(BaseModel):
    items: list[TeacherResultOut] = Field(default_factory=list)
    total: int


class TeacherAnswerOut(BaseModel):
    """Ответ студента вместе с вердиктами модели и преподавателя."""

    id: UUID
    question_id: UUID
    selected_option_id: UUID | None = None
    answer_text: str | None = None
    is_correct_auto: bool | None = None
    llm_score: float | None = None
    llm_feedback: str | None = None
    teacher_score: float | None = None
    teacher_comment: str | None = None


class ReviewItemOut(BaseModel):
    """Вопрос теста и ответ на него; `answer` пуст, если студент не отвечал."""

    question: QuestionOut
    answer: TeacherAnswerOut | None = None


class ResultReviewOut(TeacherResultOut):
    """Попытка для проверки: все вопросы теста и сохранённые ответы."""

    items: list[ReviewItemOut] = Field(default_factory=list)


class OpenAnswerGrade(BaseModel):
    """Оценка одного открытого ответа: верхняя граница `points` проверяется в сервисе."""

    model_config = ConfigDict(extra="forbid")

    answer_id: UUID
    teacher_score: float = Field(ge=0)
    teacher_comment: str | None = None


class GradeRequest(BaseModel):
    """Оценки открытых ответов, сохраняемые вместе с итогом попытки."""

    model_config = ConfigDict(extra="forbid")

    answers: list[OpenAnswerGrade] = Field(default_factory=list)
