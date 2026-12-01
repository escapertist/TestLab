"""Репозиторий попыток прохождения теста и ответов студента."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from testlab.models.assignment import Assignment
from testlab.models.enums import ResultStatus
from testlab.models.result import Answer, Result
from testlab.models.test import Test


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

    async def list_by_teacher(
        self,
        teacher_id: str,
        test_id: str | None,
        assignment_id: str | None,
        status: ResultStatus | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Result], int]:
        """Попытки по тестам преподавателя: владение проверяется в SQL."""
        conditions = [Test.teacher_id == teacher_id]
        if test_id is not None:
            conditions.append(Assignment.test_id == test_id)
        if assignment_id is not None:
            conditions.append(Result.assignment_id == assignment_id)
        if status is not None:
            conditions.append(Result.status == status)

        joined = (
            select(Result)
            .join(Assignment, Result.assignment_id == Assignment.id)
            .join(Test, Assignment.test_id == Test.id)
            .where(*conditions)
        )
        total = await self.session.scalar(
            select(func.count())
            .select_from(Result)
            .join(Assignment, Result.assignment_id == Assignment.id)
            .join(Test, Assignment.test_id == Test.id)
            .where(*conditions)
        )
        result = await self.session.execute(
            joined.order_by(Result.created_at.desc(), Result.id.desc())
            .limit(limit)
            .offset(offset)
            .options(
                selectinload(Result.assignment).selectinload(Assignment.student),
                selectinload(Result.assignment).selectinload(Assignment.test),
            )
        )
        return list(result.scalars().all()), int(total or 0)

    async def get_for_teacher(self, result_id: str, teacher_id: str) -> Result | None:
        """Попытка глазами преподавателя: тест должен принадлежать ему."""
        result = await self.session.execute(
            select(Result)
            .join(Assignment, Result.assignment_id == Assignment.id)
            .join(Test, Assignment.test_id == Test.id)
            .where(Result.id == result_id, Test.teacher_id == teacher_id)
            .options(
                selectinload(Result.assignment).selectinload(Assignment.student),
                selectinload(Result.assignment).selectinload(Assignment.test),
            )
        )
        return result.scalar_one_or_none()

    async def get_answer_for_teacher(self, answer_id: str, teacher_id: str) -> Answer | None:
        """Ответ вместе с попыткой: владелец — через тест назначения."""
        result = await self.session.execute(
            select(Answer)
            .join(Result, Answer.result_id == Result.id)
            .join(Assignment, Result.assignment_id == Assignment.id)
            .join(Test, Assignment.test_id == Test.id)
            .where(Answer.id == answer_id, Test.teacher_id == teacher_id)
            .options(selectinload(Answer.result))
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
