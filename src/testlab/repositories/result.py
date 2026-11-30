"""Репозиторий попыток прохождения теста и ответов студента."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from testlab.models.assignment import Assignment
from testlab.models.result import Answer, Result


class ResultRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(self, result: Result) -> Result:
        self.session.add(result)
        await self.session.flush()
        return result

    async def get_by_assignment(self, assignment_id: str) -> Result | None:
        result = await self.session.execute(
            select(Result)
            .where(Result.assignment_id == assignment_id)
            .options(selectinload(Result.assignment))
        )
        return result.scalar_one_or_none()

    async def list_by_assignment_ids(self, assignment_ids: list[str]) -> dict[str, Result]:
        """Попытки пачки назначений одним запросом: по строке на назначение."""
        if not assignment_ids:
            return {}
        found = await self.session.execute(
            select(Result).where(Result.assignment_id.in_(assignment_ids))
        )
        return {result.assignment_id: result for result in found.scalars().all()}

    async def get_for_student(self, result_id: str, student_id: str) -> Result | None:
        """Попытка вместе с назначением: владелец проверяется через назначение."""
        result = await self.session.execute(
            select(Result)
            .join(Assignment, Result.assignment_id == Assignment.id)
            .where(Result.id == result_id, Assignment.student_id == student_id)
            .options(selectinload(Result.assignment))
        )
        return result.scalar_one_or_none()

    async def get_answer(self, result_id: str, question_id: str) -> Answer | None:
        result = await self.session.execute(
            select(Answer).where(Answer.result_id == result_id, Answer.question_id == question_id)
        )
        return result.scalar_one_or_none()

    async def list_answers(self, result_id: str) -> list[Answer]:
        """Ответы читаются запросом: коллекция в объекте попытки может быть уже «загружена»."""
        result = await self.session.execute(select(Answer).where(Answer.result_id == result_id))
        return list(result.scalars().all())

    async def create_answer(self, answer: Answer) -> Answer:
        self.session.add(answer)
        await self.session.flush()
        return answer

    async def update_answer(self, answer: Answer) -> Answer:
        await self.session.flush()
        return answer
