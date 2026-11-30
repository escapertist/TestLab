"""Модель назначения теста студенту."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from testlab.database import Base
from testlab.models.test import Test
from testlab.models.user import User


class Assignment(Base):
    """Одна попытка доступа: пара тест × студент, без собственного статуса."""

    __tablename__ = "assignments"
    __table_args__ = (UniqueConstraint("test_id", "student_id", name="uq_assignments_test_student"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    test_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tests.id", ondelete="CASCADE"), nullable=False
    )
    student_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    test: Mapped[Test] = relationship()
    student: Mapped[User] = relationship()
