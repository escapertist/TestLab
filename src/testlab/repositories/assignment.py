"""Репозиторий назначений теста студентам."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from testlab.models.assignment import Assignment
from testlab.models.test import Test


class AssignmentRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_batch(self, assignments: list[Assignment]) -> list[Assignment]:
        self.session.add_all(assignments)
        await self.session.flush()
        return assignments

    async def list_by_test(self, test_id: str) -> list[Assignment]:
        result = await self.session.execute(
            select(Assignment)
            .where(Assignment.test_id == test_id)
            .order_by(Assignment.created_at.asc(), Assignment.id.asc())
            .options(selectinload(Assignment.student))
        )
        return list(result.scalars().all())

    async def list_by_student(self, student_id: str) -> list[Assignment]:
        result = await self.session.execute(
            select(Assignment)
            .where(Assignment.student_id == student_id)
            .order_by(Assignment.created_at.desc(), Assignment.id.desc())
            .options(selectinload(Assignment.test))
        )
        return list(result.scalars().all())

    async def get_with_owner(self, assignment_id: str, teacher_id: str) -> Assignment | None:
        """Назначение вместе с тестом: владелец проверяется через тест."""
        result = await self.session.execute(
            select(Assignment)
            .join(Test, Assignment.test_id == Test.id)
            .where(Assignment.id == assignment_id, Test.teacher_id == teacher_id)
            .options(selectinload(Assignment.test))
        )
        return result.scalar_one_or_none()

    async def get_for_student(self, assignment_id: str, student_id: str) -> Assignment | None:
        """Назначение глазами студента: чужое неотличимо от отсутствующего."""
        result = await self.session.execute(
            select(Assignment).where(Assignment.id == assignment_id, Assignment.student_id == student_id)
        )
        return result.scalar_one_or_none()

    async def has_for_test(self, test_id: str) -> bool:
        """Есть ли у теста хотя бы одно назначение: назначенный тест неизменяем."""
        result = await self.session.scalar(select(Assignment.id).where(Assignment.test_id == test_id).limit(1))
        return result is not None

    async def existing_student_ids(self, test_id: str, student_ids: list[str]) -> set[str]:
        result = await self.session.execute(
            select(Assignment.student_id).where(
                Assignment.test_id == test_id,
                Assignment.student_id.in_(student_ids),
            )
        )
        return set(result.scalars().all())

    async def delete(self, assignment: Assignment) -> None:
        await self.session.delete(assignment)
        await self.session.flush()
