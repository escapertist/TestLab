"""Репозиторий тестов и вопросов."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import lazyload, selectinload
from sqlalchemy.orm.strategy_options import _AbstractLoad

from testlab.models.enums import TestStatus
from testlab.models.test import Question, Test


class TestRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_with_questions(self, test: Test, questions: list[Question]) -> Test:
        test.questions.extend(questions)
        self.session.add(test)
        await self.session.flush()
        return test

    async def get_with_questions(self, test_id: str) -> Test | None:
        result = await self.session.execute(
            select(Test).where(Test.id == test_id).options(*_with_questions())
        )
        return result.scalar_one_or_none()

    async def get_by_id_and_teacher(self, test_id: str, teacher_id: str) -> Test | None:
        result = await self.session.execute(
            select(Test)
            .where(Test.id == test_id, Test.teacher_id == teacher_id)
            .options(*_with_questions())
        )
        return result.scalar_one_or_none()

    async def get_by_material(self, material_id: str) -> Test | None:
        result = await self.session.execute(
            select(Test)
            .where(Test.material_id == material_id)
            .order_by(Test.created_at.desc(), Test.id.desc())
            .limit(1)
            .options(*_with_questions())
        )
        return result.scalar_one_or_none()

    async def list_by_teacher(
        self,
        teacher_id: str,
        material_id: str | None,
        status: TestStatus | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Test], int]:
        conditions = [Test.teacher_id == teacher_id]
        if material_id is not None:
            conditions.append(Test.material_id == material_id)
        if status is not None:
            conditions.append(Test.status == status)

        total = await self.session.scalar(select(func.count()).select_from(Test).where(*conditions))
        result = await self.session.execute(
            select(Test)
            .where(*conditions)
            .order_by(Test.created_at.desc(), Test.id.desc())
            .limit(limit)
            .offset(offset)
            # Список не отдаёт вопросы: иначе selectin вытянет их все для каждой страницы.
            .options(lazyload(Test.questions))
        )
        return list(result.scalars().all()), int(total or 0)

    async def delete(self, test: Test) -> None:
        await self.session.delete(test)
        await self.session.flush()


class QuestionRepository:
    """Вопрос отдельно от теста: правка идёт по id вопроса, владелец — через тест."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_with_owner(self, question_id: str, teacher_id: str) -> Question | None:
        result = await self.session.execute(
            select(Question)
            .join(Test, Question.test_id == Test.id)
            .where(Question.id == question_id, Test.teacher_id == teacher_id)
            .options(selectinload(Question.options), selectinload(Question.test))
        )
        return result.scalar_one_or_none()

    async def delete(self, question: Question) -> None:
        await self.session.delete(question)
        await self.session.flush()


def _with_questions() -> tuple[_AbstractLoad, ...]:
    """Опции загрузки вопросов и вариантов: публичного имени у этого типа SQLAlchemy нет."""
    return (selectinload(Test.questions).selectinload(Question.options),)
