"""Репозиторий тестов: владение, список с фильтрами, удаление."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, inspect, select

from testlab.models.enums import QuestionType, TestStatus
from testlab.models.material import Material
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork

START = datetime(2026, 1, 1, tzinfo=UTC)


async def seed(session) -> tuple[UnitOfWork, User, User, Material, Material]:
    uow = UnitOfWork(session)
    alice = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    bob = await uow.users.create(User(username="bob", password_hash="x", full_name="Боб"))
    first = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция 1", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    second = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция 2", file_path="/tmp/2.pdf", filename="2.pdf")
    )
    await uow.commit()
    return uow, alice, bob, first, second


def build_test(
    teacher_id: str,
    material_id: str,
    title: str,
    created_at: datetime,
    status: TestStatus = TestStatus.draft,
    questions: int = 2,
) -> tuple[Test, list[Question]]:
    test = Test(
        teacher_id=teacher_id,
        material_id=material_id,
        title=title,
        status=status,
        created_at=created_at,
    )
    items: list[Question] = []
    for index in range(1, questions + 1):
        question = Question(type=QuestionType.closed, order_index=index, text=f"вопрос {index}")
        question.options = [
            ClosedQuestionOption(text="верно", is_correct=True, order_index=1),
            ClosedQuestionOption(text="неверно", is_correct=False, order_index=2),
        ]
        items.append(question)
    return test, items


async def add_test(uow: UnitOfWork, test: Test, questions: list[Question]) -> Test:
    created = await uow.tests.create_with_questions(test, questions)
    await uow.commit()
    return created


async def test_get_by_id_and_teacher_loads_questions(session):
    uow, alice, bob, first, _ = await seed(session)
    test, questions = build_test(alice.id, first.id, "Тест", START)
    created = await add_test(uow, test, questions)

    own = await uow.tests.get_by_id_and_teacher(created.id, alice.id)
    foreign = await uow.tests.get_by_id_and_teacher(created.id, bob.id)

    assert own is not None
    assert [question.text for question in own.questions] == ["вопрос 1", "вопрос 2"]
    assert len(own.questions[0].options) == 2
    assert foreign is None


async def test_list_orders_newest_first(session):
    uow, alice, _, first, second = await seed(session)
    for index in range(3):
        test, questions = build_test(alice.id, first.id, f"тест-{index}", START + timedelta(minutes=index))
        await add_test(uow, test, questions)

    items, total = await uow.tests.list_by_teacher(alice.id, None, None, limit=10, offset=0)

    assert total == 3
    assert [item.title for item in items] == ["тест-2", "тест-1", "тест-0"]


async def test_list_paginates(session):
    uow, alice, _, first, _ = await seed(session)
    for index in range(3):
        test, questions = build_test(alice.id, first.id, f"тест-{index}", START + timedelta(minutes=index))
        await add_test(uow, test, questions)

    items, total = await uow.tests.list_by_teacher(alice.id, None, None, limit=1, offset=1)

    assert total == 3
    assert [item.title for item in items] == ["тест-1"]


async def test_list_filters_by_material_and_status(session):
    uow, alice, _, first, second = await seed(session)
    draft, draft_questions = build_test(alice.id, first.id, "черновик", START, TestStatus.draft)
    await add_test(uow, draft, draft_questions)
    published, published_questions = build_test(
        alice.id, first.id, "опубликованный", START + timedelta(minutes=1), TestStatus.published
    )
    await add_test(uow, published, published_questions)
    other, other_questions = build_test(alice.id, second.id, "другой материал", START + timedelta(minutes=2))
    await add_test(uow, other, other_questions)

    by_material, material_total = await uow.tests.list_by_teacher(alice.id, first.id, None, limit=10, offset=0)
    by_status, status_total = await uow.tests.list_by_teacher(alice.id, None, TestStatus.published, limit=10, offset=0)
    both, both_total = await uow.tests.list_by_teacher(alice.id, first.id, TestStatus.draft, limit=10, offset=0)

    assert material_total == 2
    assert {item.title for item in by_material} == {"черновик", "опубликованный"}
    assert status_total == 1
    assert [item.title for item in by_status] == ["опубликованный"]
    assert both_total == 1
    assert [item.title for item in both] == ["черновик"]


async def test_list_is_isolated_by_teacher(session):
    uow, alice, bob, first, _ = await seed(session)
    alice_test, alice_questions = build_test(alice.id, first.id, "тест алисы", START)
    await add_test(uow, alice_test, alice_questions)
    bob_test, bob_questions = build_test(bob.id, first.id, "тест боба", START + timedelta(minutes=1))
    await add_test(uow, bob_test, bob_questions)

    items, total = await uow.tests.list_by_teacher(alice.id, None, None, limit=10, offset=0)

    assert total == 1
    assert [item.title for item in items] == ["тест алисы"]


async def test_list_does_not_load_questions(session):
    uow, alice, _, first, _ = await seed(session)
    test, questions = build_test(alice.id, first.id, "тест", START)
    await add_test(uow, test, questions)
    # Сбрасываем identity map: иначе вернётся тот же объект с уже загруженными вопросами.
    session.expunge_all()

    items, _ = await uow.tests.list_by_teacher(alice.id, None, None, limit=10, offset=0)

    assert "questions" in inspect(items[0]).unloaded


async def test_delete_removes_test_with_questions(session):
    uow, alice, _, first, _ = await seed(session)
    test, questions = build_test(alice.id, first.id, "тест", START)
    created = await add_test(uow, test, questions)

    await uow.tests.delete(created)
    await uow.commit()

    assert await uow.tests.get_by_material(first.id) is None
    assert await session.scalar(select(func.count()).select_from(Question)) == 0
    assert await session.scalar(select(func.count()).select_from(Material)) == 2
