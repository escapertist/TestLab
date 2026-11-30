"""Единица работы: коммит, откат, отсутствие коммитов в репозиториях."""

from pathlib import Path

from sqlalchemy import select

import testlab.repositories
from testlab.models.enums import QuestionType
from testlab.models.material import Material
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork


async def test_commit_persists(session_maker):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        await uow.users.create(User(username="persisted", password_hash="x", full_name="Имя"))
        await uow.commit()

    async with session_maker() as session:
        found = await session.scalar(select(User).where(User.username == "persisted"))
    assert found is not None


async def test_rollback_discards(session_maker):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        await uow.users.create(User(username="discarded", password_hash="x", full_name="Имя"))
        await uow.rollback()

    async with session_maker() as session:
        found = await session.scalar(select(User).where(User.username == "discarded"))
    assert found is None


async def test_questions_repository_is_wired(session_maker):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await uow.users.create(User(username="wired", password_hash="x", full_name="Имя"))
        material = await uow.materials.create(
            Material(teacher_id=teacher.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
        )
        question = Question(type=QuestionType.closed, order_index=1, text="вопрос")
        question.options = [
            ClosedQuestionOption(text="верно", is_correct=True, order_index=1),
            ClosedQuestionOption(text="неверно", is_correct=False, order_index=2),
        ]
        await uow.tests.create_with_questions(
            Test(teacher_id=teacher.id, material_id=material.id, title="Тест"),
            [question],
        )
        await uow.commit()

        found = await uow.questions.get_with_owner(question.id, teacher.id)

    assert found is not None


def test_repositories_do_not_commit():
    directory = Path(testlab.repositories.__file__).parent
    for name in ("user.py", "material.py", "test.py"):
        text = (directory / name).read_text(encoding="utf-8")
        assert "session.commit" not in text, f"{name} коммитит сам"
