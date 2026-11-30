"""Репозиторий назначений: пачка, списки с загрузкой связей, владение, удаление."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from testlab.models.assignment import Assignment
from testlab.models.enums import TestStatus
from testlab.models.material import Material
from testlab.models.test import Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork

START = datetime(2026, 1, 1, tzinfo=UTC)


async def seed(session) -> tuple[UnitOfWork, User, User, User, Test]:
    uow = UnitOfWork(session)
    alice = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    bob = await uow.users.create(User(username="bob", password_hash="x", full_name="Боб"))
    carol = await uow.users.create(User(username="carol", password_hash="x", full_name="Карол"))
    material = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    test = await uow.tests.create_with_questions(
        Test(
            teacher_id=alice.id,
            material_id=material.id,
            title="Тест",
            status=TestStatus.published,
        ),
        [],
    )
    await uow.commit()
    return uow, alice, bob, carol, test


async def test_create_batch_returns_assignments(session):
    uow, _, bob, carol, test = await seed(session)

    created = await uow.assignments.create_batch(
        [
            Assignment(test_id=test.id, student_id=bob.id),
            Assignment(test_id=test.id, student_id=carol.id),
        ]
    )
    await uow.commit()

    assert len(created) == 2
    assert {item.student_id for item in created} == {bob.id, carol.id}
    assert all(item.id for item in created)


async def test_same_pair_twice_is_rejected(session):
    uow, _, bob, _, test = await seed(session)
    await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=bob.id)])

    with pytest.raises(IntegrityError):
        await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=bob.id)])

    await session.rollback()


async def test_list_by_test_loads_student_and_orders_by_creation(session):
    uow, _, bob, carol, test = await seed(session)
    await uow.assignments.create_batch(
        [
            Assignment(test_id=test.id, student_id=carol.id, created_at=START + timedelta(minutes=2)),
            Assignment(test_id=test.id, student_id=bob.id, created_at=START + timedelta(minutes=1)),
        ]
    )
    await uow.commit()
    session.expunge_all()

    items = await uow.assignments.list_by_test(test.id)

    assert [item.student.full_name for item in items] == ["Боб", "Карол"]


async def test_list_by_student_returns_own_and_loads_test(session):
    uow, alice, bob, carol, test = await seed(session)
    await uow.assignments.create_batch(
        [
            Assignment(test_id=test.id, student_id=bob.id),
            Assignment(test_id=test.id, student_id=carol.id),
        ]
    )
    await uow.commit()
    session.expunge_all()

    items = await uow.assignments.list_by_student(carol.id)

    assert [item.test.title for item in items] == ["Тест"]
    assert all(item.student_id == carol.id for item in items)


async def test_get_with_owner_checks_test_owner(session):
    uow, alice, bob, _, test = await seed(session)
    created = await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=bob.id)])
    await uow.commit()
    assignment_id = created[0].id

    own = await uow.assignments.get_with_owner(assignment_id, alice.id)
    foreign = await uow.assignments.get_with_owner(assignment_id, bob.id)

    assert own is not None
    assert own.test.title == "Тест"
    assert foreign is None


async def test_existing_student_ids_returns_only_assigned(session):
    uow, _, bob, carol, test = await seed(session)
    await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=bob.id)])
    await uow.commit()

    existing = await uow.assignments.existing_student_ids(test.id, [bob.id, carol.id])

    assert existing == {bob.id}


async def test_delete_removes_only_assignment(session):
    uow, _, bob, carol, test = await seed(session)
    created = await uow.assignments.create_batch(
        [
            Assignment(test_id=test.id, student_id=bob.id),
            Assignment(test_id=test.id, student_id=carol.id),
        ]
    )
    await uow.commit()

    await uow.assignments.delete(created[0])
    await uow.commit()

    items = await uow.assignments.list_by_test(test.id)

    assert [item.student_id for item in items] == [carol.id]
    assert await uow.tests.get_with_questions(test.id) is not None
