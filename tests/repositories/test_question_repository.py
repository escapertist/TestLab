"""Репозиторий вопросов: выборка по владельцу, удаление."""

from sqlalchemy import func, select

from testlab.models.enums import QuestionType, TestStatus
from testlab.models.material import Material
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork


async def seed(uow: UnitOfWork) -> tuple[User, User, Test]:
    alice = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    bob = await uow.users.create(User(username="bob", password_hash="x", full_name="Боб"))
    material = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    question = Question(type=QuestionType.closed, order_index=1, text="вопрос")
    question.options = [
        ClosedQuestionOption(text="верно", is_correct=True, order_index=1),
        ClosedQuestionOption(text="неверно", is_correct=False, order_index=2),
    ]
    test = await uow.tests.create_with_questions(
        Test(teacher_id=alice.id, material_id=material.id, title="Тест"),
        [question],
    )
    await uow.commit()
    return alice, bob, test


async def test_get_with_owner_loads_options_and_test(session):
    uow = UnitOfWork(session)
    alice, _, test = await seed(uow)
    question_id = test.questions[0].id

    found = await uow.questions.get_with_owner(question_id, alice.id)

    assert found is not None
    assert [option.text for option in found.options] == ["верно", "неверно"]
    assert found.test.id == test.id
    assert found.test.status is TestStatus.draft


async def test_get_with_owner_hides_foreign_question(session):
    uow = UnitOfWork(session)
    _, bob, test = await seed(uow)

    assert await uow.questions.get_with_owner(test.questions[0].id, bob.id) is None


async def test_get_with_owner_returns_none_for_unknown_question(session):
    uow = UnitOfWork(session)
    alice, _, _ = await seed(uow)

    assert await uow.questions.get_with_owner("2b6e2c1e-0000-4000-8000-000000000000", alice.id) is None


async def test_delete_question_keeps_test(session):
    uow = UnitOfWork(session)
    alice, _, test = await seed(uow)
    question = await uow.questions.get_with_owner(test.questions[0].id, alice.id)
    assert question is not None

    await uow.questions.delete(question)
    await uow.commit()

    assert await session.scalar(select(func.count()).select_from(Question)) == 0
    assert await session.scalar(select(func.count()).select_from(ClosedQuestionOption)) == 0
    assert await session.scalar(select(func.count()).select_from(Test)) == 1
