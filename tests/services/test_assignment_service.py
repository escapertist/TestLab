"""Выдача теста студентам: ветки отказа и атомарность пачки."""

import pytest
from sqlalchemy import func, select

from testlab.errors import AssignmentValidationError, ConflictError, NotFoundError
from testlab.models.assignment import Assignment
from testlab.models.enums import QuestionType, ResultStatus, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.result import Result
from testlab.models.test import Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.assignment import (
    DUPLICATE_ASSIGNMENT_MESSAGE,
    NOT_STUDENT_MESSAGE,
    SUBMITTED_ATTEMPT_MESSAGE,
    UNKNOWN_STUDENT_MESSAGE,
    AssignmentService,
)


async def build(
    session,
    status: TestStatus = TestStatus.draft,
    questions: list[Question] | None = None,
):
    uow = UnitOfWork(session)
    alice = await uow.users.create(
        User(username="alice", password_hash="x", full_name="Алиса", role=UserRole.teacher)
    )
    bob = await uow.users.create(User(username="bob", password_hash="x", full_name="Боб", role=UserRole.student))
    carol = await uow.users.create(
        User(username="carol", password_hash="x", full_name="Карол", role=UserRole.student)
    )
    material = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    test = await uow.tests.create_with_questions(
        Test(teacher_id=alice.id, material_id=material.id, title="Тест", status=status),
        questions or [],
    )
    await uow.commit()
    return uow, alice, bob, carol, test


async def count(session, model) -> int:
    return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def test_assigns_draft_test_to_students(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)

    created = await service.assign(alice.id, test.id, [bob.id, carol.id])

    assert {item.student_id for item in created} == {bob.id, carol.id}
    assert {item.student.full_name for item in created} == {"Боб", "Карол"}
    assert await count(session, Assignment) == 2
    assert test.status is TestStatus.assigned


async def test_duplicate_ids_in_batch_mean_one_student(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)

    created = await service.assign(alice.id, test.id, [bob.id, bob.id])

    assert len(created) == 1
    assert await count(session, Assignment) == 1


async def test_assign_to_assigned_test_adds_students(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    await service.assign(alice.id, test.id, [bob.id])

    created = await service.assign(alice.id, test.id, [carol.id])

    assert [item.student_id for item in created] == [carol.id]
    assert await count(session, Assignment) == 2
    assert test.status is TestStatus.assigned


async def test_foreign_test_looks_missing(session):
    uow, _, bob, _, test = await build(session)
    other = await uow.users.create(
        User(username="other", password_hash="x", full_name="Другой", role=UserRole.teacher)
    )
    await uow.commit()
    service = AssignmentService(uow)

    with pytest.raises(NotFoundError, match="Тест не найден"):
        await service.assign(other.id, test.id, [bob.id])

    assert await count(session, Assignment) == 0


async def test_unknown_student_is_rejected(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)

    with pytest.raises(AssignmentValidationError, match=UNKNOWN_STUDENT_MESSAGE):
        await service.assign(alice.id, test.id, [bob.id, "missing"])

    assert await count(session, Assignment) == 0


async def test_teacher_in_batch_is_rejected(session):
    uow, alice, bob, _, test = await build(session)
    other = await uow.users.create(
        User(username="other", password_hash="x", full_name="Другой", role=UserRole.teacher)
    )
    await uow.commit()
    service = AssignmentService(uow)

    with pytest.raises(AssignmentValidationError, match=NOT_STUDENT_MESSAGE):
        await service.assign(alice.id, test.id, [bob.id, other.id])

    assert await count(session, Assignment) == 0


async def test_partial_duplicate_rejects_whole_batch(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    await service.assign(alice.id, test.id, [bob.id])

    with pytest.raises(ConflictError, match=DUPLICATE_ASSIGNMENT_MESSAGE):
        await service.assign(alice.id, test.id, [bob.id, carol.id])

    assert await count(session, Assignment) == 1


async def test_list_for_test_returns_assigned_students(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    await service.assign(alice.id, test.id, [bob.id, carol.id])

    items = await service.list_for_test(alice.id, test.id)

    assert {item.student.full_name for item in items} == {"Боб", "Карол"}


async def test_list_for_test_hides_foreign_test(session):
    uow, _, _, _, test = await build(session)
    other = await uow.users.create(
        User(username="other", password_hash="x", full_name="Другой", role=UserRole.teacher)
    )
    await uow.commit()
    service = AssignmentService(uow)

    with pytest.raises(NotFoundError, match="Тест не найден"):
        await service.list_for_test(other.id, test.id)


async def test_list_for_test_works_for_assigned_test(session):
    uow, alice, bob, _, test = await build(session)
    await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=bob.id)])
    test.status = TestStatus.assigned
    await uow.commit()
    service = AssignmentService(uow)

    items = await service.list_for_test(alice.id, test.id)

    assert [item.student_id for item in items] == [bob.id]


async def test_list_for_student_is_isolated(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    await service.assign(alice.id, test.id, [bob.id, carol.id])

    items = await service.list_for_student(carol.id)

    assert [item.assignment.student_id for item in items] == [carol.id]
    assert items[0].assignment.test.title == "Тест"


async def test_list_for_student_shows_attempt_state(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id, carol.id])
    by_student = {item.student_id: item for item in created}
    started = await uow.results.create(
        Result(assignment_id=by_student[bob.id].id, status=ResultStatus.in_progress)
    )
    submitted = await uow.results.create(
        Result(assignment_id=by_student[carol.id].id, status=ResultStatus.auto_checked)
    )
    await uow.commit()

    bob_items = await service.list_for_student(bob.id)
    carol_items = await service.list_for_student(carol.id)

    assert bob_items[0].result is not None
    assert bob_items[0].result.id == started.id
    assert bob_items[0].result.status is ResultStatus.in_progress
    assert bob_items[0].max_score == 0.0
    assert carol_items[0].result is not None
    assert carol_items[0].result.id == submitted.id
    assert carol_items[0].result.status is ResultStatus.auto_checked


async def test_list_for_student_sums_question_points(session):
    uow, alice, bob, _, test = await build(
        session,
        questions=[
            Question(type=QuestionType.closed, order_index=1, text="Первый", points=2.0),
            Question(type=QuestionType.open, order_index=2, text="Второй", points=3.0),
        ],
    )
    service = AssignmentService(uow)
    await service.assign(alice.id, test.id, [bob.id])

    items = await service.list_for_student(bob.id)

    assert items[0].max_score == 5.0


async def test_cancel_removes_assignment(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])

    await service.cancel(alice.id, created[0].id)

    assert await count(session, Assignment) == 0


async def test_cancel_last_assignment_returns_draft(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])

    await service.cancel(alice.id, created[0].id)

    assert test.status is TestStatus.draft


async def test_cancel_one_of_two_keeps_assigned(session):
    uow, alice, bob, carol, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id, carol.id])

    await service.cancel(alice.id, created[0].id)

    assert test.status is TestStatus.assigned


async def test_repeated_cancel_is_not_found(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])
    await service.cancel(alice.id, created[0].id)

    with pytest.raises(NotFoundError, match="Назначение не найдено"):
        await service.cancel(alice.id, created[0].id)


async def test_cancel_foreign_assignment_is_not_found(session):
    uow, alice, bob, _, test = await build(session)
    other = await uow.users.create(
        User(username="other", password_hash="x", full_name="Другой", role=UserRole.teacher)
    )
    await uow.commit()
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])

    with pytest.raises(NotFoundError, match="Назначение не найдено"):
        await service.cancel(other.id, created[0].id)

    assert await count(session, Assignment) == 1


async def test_cancelled_student_can_be_assigned_again(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])
    await service.cancel(alice.id, created[0].id)

    again = await service.assign(alice.id, test.id, [bob.id])

    assert len(again) == 1
    assert await count(session, Assignment) == 1


async def test_cancel_of_submitted_attempt_conflicts(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])
    await uow.results.create(Result(assignment_id=created[0].id, status=ResultStatus.auto_checked))
    await uow.commit()

    with pytest.raises(ConflictError, match=SUBMITTED_ATTEMPT_MESSAGE):
        await service.cancel(alice.id, created[0].id)

    assert await count(session, Assignment) == 1
    assert await count(session, Result) == 1
    assert test.status is TestStatus.assigned


async def test_cancel_of_started_attempt_removes_it(session):
    uow, alice, bob, _, test = await build(session)
    service = AssignmentService(uow)
    created = await service.assign(alice.id, test.id, [bob.id])
    await uow.results.create(Result(assignment_id=created[0].id))
    await uow.commit()

    await service.cancel(alice.id, created[0].id)

    assert await count(session, Assignment) == 0
    assert await count(session, Result) == 0
