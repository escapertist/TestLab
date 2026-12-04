"""Схемы теста и действий над ним."""

from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from testlab.models.enums import QuestionType, TestStatus
from testlab.schemas.common import UtcDatetime

MAX_QUESTIONS = 20
MAX_OPTIONS = 10


class TestCreateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    closed_count: int = Field(default=5, ge=0, description="Сколько закрытых вопросов")
    open_count: int = Field(default=2, ge=0, description="Сколько открытых вопросов")
    options_count: int = Field(default=4, ge=2, le=MAX_OPTIONS, description="Сколько вариантов у закрытого вопроса")

    @model_validator(mode="after")
    def _check_total(self) -> Self:
        if not 1 <= self.closed_count + self.open_count <= MAX_QUESTIONS:
            raise ValueError(f"всего вопросов должно быть от 1 до {MAX_QUESTIONS}")
        return self


class TestUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=255)


class TestListQuery(BaseModel):
    """Фильтры и пагинация списка тестов."""

    material_id: UUID | None = Field(default=None, description="Только тесты этого материала")
    status: TestStatus | None = Field(default=None, description="Только тесты в этом статусе")
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class ClosedOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    text: str
    is_correct: bool
    order_index: int


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: QuestionType
    text: str
    points: float
    order_index: int
    reference_answer: str | None = None
    options: list[ClosedOptionOut] = Field(default_factory=list)


class QuestionOptionInput(BaseModel):
    """Вариант закрытого вопроса во входных данных."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1)
    is_correct: bool
    order_index: int | None = Field(
        default=None,
        ge=1,
        description="Не используется: порядок вариантов задаётся порядком в списке",
    )


class QuestionCreateRequest(BaseModel):
    """Ручное добавление вопроса в черновик."""

    model_config = ConfigDict(extra="forbid")

    type: QuestionType
    text: str = Field(min_length=1)
    options: list[QuestionOptionInput] | None = Field(default=None, description="Только для closed")
    reference_answer: str | None = Field(default=None, description="Только для open")


class QuestionUpdateRequest(BaseModel):
    """Правка вопроса: непереданные поля не меняются, порядок и баллы неизменяемы."""

    model_config = ConfigDict(extra="forbid")

    text: str | None = Field(default=None, min_length=1)
    options: list[QuestionOptionInput] | None = Field(default=None, description="Только для closed, замена целиком")
    reference_answer: str | None = Field(default=None, description="Только для open")

    @model_validator(mode="after")
    def _require_changes(self) -> Self:
        if not any(getattr(self, name) is not None for name in self.model_fields_set):
            raise ValueError("нужно передать хотя бы одно поле")
        return self


class QuestionDeletedOut(BaseModel):
    """Итог удаления вопроса: удалён ли тест вместе с ним."""

    test_deleted: bool


class TestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    material_id: UUID
    material_title: str
    title: str
    status: TestStatus
    generation_params: dict[str, object]
    created_at: UtcDatetime
    questions: list[QuestionOut] = Field(default_factory=list)


class TestSummaryOut(BaseModel):
    """Элемент списка: без вопросов, чтобы страница не тянула их из БД."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    material_id: UUID
    material_title: str
    title: str
    status: TestStatus
    created_at: UtcDatetime


class TestListOut(BaseModel):
    items: list[TestSummaryOut] = Field(default_factory=list)
    total: int
