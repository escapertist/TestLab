"""Схемы прохождения теста: попытка, её вопросы без правильности и ответы студента."""

from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from testlab.models.enums import QuestionType, ResultStatus


class ResultOut(BaseModel):
    """Итог начала и сдачи попытки: без вопросов и ответов."""

    id: UUID
    assignment_id: UUID
    test_id: UUID
    status: ResultStatus
    auto_score: float | None = None
    final_score: float | None = None


class AttemptOptionOut(BaseModel):
    """Вариант закрытого вопроса глазами студента: без признака правильности."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    text: str
    order_index: int


class AttemptQuestionOut(BaseModel):
    """Вопрос внутри попытки: без `is_correct` и без эталонного ответа."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: QuestionType
    text: str
    points: float
    order_index: int
    options: list[AttemptOptionOut] = Field(default_factory=list)


class AttemptAnswerOut(BaseModel):
    """Сохранённый ответ: закрытый вопрос хранит вариант, открытый — текст."""

    question_id: UUID
    selected_option_id: UUID | None = None
    answer_text: str | None = None


class AttemptAnswerResultOut(AttemptAnswerOut):
    """Ответ в проверенной попытке: балл за вопрос и комментарий преподавателя."""

    score: float | None = None
    teacher_comment: str | None = None


class AnswerSaveRequest(BaseModel):
    """Тело сохранения ответа: ровно одно поле под тип вопроса."""

    model_config = ConfigDict(extra="forbid")

    selected_option_id: UUID | None = Field(default=None, description="Только для closed")
    answer_text: str | None = Field(default=None, min_length=1, description="Только для open")

    @model_validator(mode="after")
    def _require_single_field(self) -> Self:
        provided = [name for name in ("selected_option_id", "answer_text") if getattr(self, name) is not None]
        if len(provided) != 1:
            raise ValueError("нужно передать ровно одно из полей: selected_option_id или answer_text")
        return self


class ResultDetailOut(ResultOut):
    """Состояние попытки: вопросы без правильности плюс сохранённые ответы."""

    test_title: str
    questions: list[AttemptQuestionOut] = Field(default_factory=list)
    answers: list[AttemptAnswerResultOut] = Field(default_factory=list)
