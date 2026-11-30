"""Модели попытки прохождения теста и ответов студента."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy import Enum as SqlEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from testlab.database import Base
from testlab.models.assignment import Assignment
from testlab.models.enums import ResultStatus


class Result(Base):
    """Одна попытка на назначение: пара назначение × попытка, без версий теста."""

    __tablename__ = "results"
    __table_args__ = (UniqueConstraint("assignment_id", name="uq_results_assignment"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    assignment_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("assignments.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[ResultStatus] = mapped_column(
        SqlEnum(ResultStatus), default=ResultStatus.in_progress, nullable=False
    )
    auto_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    final_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Заполняет блок 9: проверка открытых ответов преподавателем.
    graded_by: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    graded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    assignment: Mapped[Assignment] = relationship()
    answers: Mapped[list[Answer]] = relationship(
        back_populates="result",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class Answer(Base):
    """Ответ студента на вопрос попытки: закрытый хранит вариант, открытый — текст."""

    __tablename__ = "answers"
    __table_args__ = (UniqueConstraint("result_id", "question_id", name="uq_answers_result_question"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    result_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("results.id", ondelete="CASCADE"), nullable=False
    )
    question_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    selected_option_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("closed_question_options.id", ondelete="CASCADE"), nullable=True
    )
    answer_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_correct_auto: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    # Заполняет блок 9: предварительная проверка модели и оценка преподавателя.
    llm_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    llm_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    teacher_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    teacher_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    result: Mapped[Result] = relationship(back_populates="answers")
