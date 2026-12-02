"""Репозиторий попыток: связь с назначением, владелец, ответы, наличие назначений."""

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from testlab.models.assignment import Assignment
from testlab.models.enums import QuestionType, ResultStatus, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.result import Answer, Result
from testlab.models.test import ClosedQuestionOption, Question
from testlab.models.test import Test as OrmTest
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork


async def seed(session) -> tuple[UnitOfWork, OrmTest, User, User]:
    uow = UnitOfWork(session)
    teacher = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    student = await uow.users.create(
        User(username="bob", password_hash="x", full_name="Боб", role=UserRole.student)
    )
    other = await uow.users.create(
        User(username="carol", password_hash="x", full_name="Карол", role=UserRole.student)
    )
    material = await uow.materials.create(
        Material(teacher_id=teacher.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    test = await uow.tests.create_with_questions(
        OrmTest(
            teacher_id=teacher.id,
            material_id=material.id,
            title="Тест",
            status=TestStatus.assigned,
        ),
        [
            Question(
                type=QuestionType.closed,
                order_index=1,
                text="Закрытый",
                points=2,
                options=[
                    ClosedQuestionOption(text="Верный", is_correct=True, order_index=1),
                    ClosedQuestionOption(text="Неверный", is_correct=False, order_index=2),
                ],
            )
        ],
    )
    await uow.commit()
    return uow, test, student, other


async def make_attempt(uow: UnitOfWork, test: OrmTest, student: User) -> tuple[Assignment, Result]:
    assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
    result = await uow.results.create(Result(assignment_id=assignment.id))
    await uow.commit()
    return assignment, result


async def make_foreign_attempt(uow: UnitOfWork, student: User) -> Result:
    """Попытка по тесту другого преподавателя: владелец проверяется через тест."""
    teacher = await uow.users.create(User(username="dave", password_hash="x", full_name="Дейв"))
    material = await uow.materials.create(
        Material(teacher_id=teacher.id, title="Чужая лекция", file_path="/tmp/2.pdf", filename="2.pdf")
    )
    test = await uow.tests.create_with_questions(
        OrmTest(
            teacher_id=teacher.id,
            material_id=material.id,
            title="Чужой тест",
            status=TestStatus.assigned,
        ),
        [
            Question(
                type=QuestionType.closed,
                order_index=1,
                text="Закрытый",
                points=1,
                options=[ClosedQuestionOption(text="Верный", is_correct=True, order_index=1)],
            )
        ],
    )
    await uow.commit()
    assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
    result = await uow.results.create(Result(assignment_id=assignment.id))
    await uow.commit()
    return result


async def test_create_and_get_by_assignment(session):
    uow, test, student, _ = await seed(session)
    assignment, result = await make_attempt(uow, test, student)

    found = await uow.results.get_by_assignment(assignment.id)

    assert found is not None
    assert found.id == result.id
    assert found.status.value == "in_progress"
    assert found.auto_score is None
    assert found.final_score is None


async def test_second_attempt_for_same_assignment_is_rejected(session):
    uow, test, student, _ = await seed(session)
    assignment, _ = await make_attempt(uow, test, student)

    with pytest.raises(IntegrityError):
        await uow.results.create(Result(assignment_id=assignment.id))

    await session.rollback()


async def test_get_for_student_checks_owner(session):
    uow, test, student, other = await seed(session)
    _, result = await make_attempt(uow, test, student)

    own = await uow.results.get_for_student(result.id, student.id)
    foreign = await uow.results.get_for_student(result.id, other.id)

    assert own is not None
    assert own.assignment.test_id == test.id
    assert foreign is None


async def test_answers_are_unique_per_question(session):
    uow, test, student, _ = await seed(session)
    _, result = await make_attempt(uow, test, student)
    question = test.questions[0]

    await uow.results.create_answer(Answer(result_id=result.id, question_id=question.id, answer_text="первый"))
    await uow.commit()
    saved = await uow.results.get_answer(result.id, question.id)
    assert saved is not None

    saved.answer_text = "второй"
    await uow.results.update_answer(saved)
    await uow.commit()

    assert (await uow.results.get_answer(result.id, question.id)).answer_text == "второй"


async def test_has_for_test_distinguishes_assigned_test(session):
    uow, test, student, _ = await seed(session)
    assert await uow.assignments.has_for_test(test.id) is False

    await make_attempt(uow, test, student)

    assert await uow.assignments.has_for_test(test.id) is True


async def test_list_by_assignment_ids_returns_attempts_of_passed_assignments(session):
    uow, test, student, other = await seed(session)
    first, first_result = await make_attempt(uow, test, student)
    second, second_result = await make_attempt(uow, test, other)

    found = await uow.results.list_by_assignment_ids([first.id, second.id, "unknown"])

    assert set(found) == {first.id, second.id}
    assert found[first.id].id == first_result.id
    assert found[second.id].id == second_result.id
    assert await uow.results.list_by_assignment_ids([]) == {}


async def test_list_by_teacher_returns_only_own_attempts(session):
    uow, test, student, other = await seed(session)
    _, own = await make_attempt(uow, test, student)
    await make_foreign_attempt(uow, other)

    items, total = await uow.results.list_by_teacher(test.teacher_id, None, None, None, 20, 0)

    assert [item.id for item in items] == [own.id]
    assert total == 1
    assert items[0].assignment.student.id == student.id
    assert items[0].assignment.test.title == test.title


async def test_list_by_teacher_does_not_load_answers(session):
    uow, test, student, _ = await seed(session)
    await make_attempt(uow, test, student)

    items, _ = await uow.results.list_by_teacher(test.teacher_id, None, None, None, 20, 0)

    assert "answers" in inspect(items[0]).unloaded


async def test_list_by_teacher_filters_and_paginates(session):
    uow, test, student, other = await seed(session)
    _, first = await make_attempt(uow, test, student)
    second_assignment, second = await make_attempt(uow, test, other)
    first.status = ResultStatus.auto_checked
    await uow.commit()

    by_status, status_total = await uow.results.list_by_teacher(
        test.teacher_id, test.id, None, ResultStatus.auto_checked, 20, 0
    )
    by_assignment, assignment_total = await uow.results.list_by_teacher(
        test.teacher_id, None, second_assignment.id, None, 20, 0
    )
    page, page_total = await uow.results.list_by_teacher(test.teacher_id, None, None, None, 1, 1)

    assert [item.id for item in by_status] == [first.id]
    assert status_total == 1
    assert [item.id for item in by_assignment] == [second.id]
    assert assignment_total == 1
    assert len(page) == 1
    assert page_total == 2


async def test_get_for_teacher_checks_owner(session):
    uow, test, student, other = await seed(session)
    _, result = await make_attempt(uow, test, student)
    foreign = await make_foreign_attempt(uow, other)

    own = await uow.results.get_for_teacher(result.id, test.teacher_id)
    foreign_found = await uow.results.get_for_teacher(foreign.id, test.teacher_id)
    missing = await uow.results.get_for_teacher("2b6e2c1e-0000-4000-8000-000000000000", test.teacher_id)

    assert own is not None
    assert own.id == result.id
    assert own.assignment.student.id == student.id
    assert foreign_found is None
    assert missing is None


async def test_get_answer_for_teacher_checks_owner(session):
    uow, test, student, _ = await seed(session)
    _, result = await make_attempt(uow, test, student)
    answer = await uow.results.create_answer(
        Answer(result_id=result.id, question_id=test.questions[0].id, answer_text="ответ")
    )
    await uow.commit()

    own = await uow.results.get_answer_for_teacher(answer.id, test.teacher_id)
    foreign = await uow.results.get_answer_for_teacher(answer.id, "unknown-teacher")
    missing = await uow.results.get_answer_for_teacher(
        "2b6e2c1e-0000-4000-8000-000000000000", test.teacher_id
    )

    assert own is not None
    assert own.id == answer.id
    assert own.result.id == result.id
    assert foreign is None
    assert missing is None
