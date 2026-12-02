"""Use case редактирования вопросов: состав, порядок, черновик, удаление теста."""

import pytest
from sqlalchemy import func, select

from testlab.errors import ConflictError, NotFoundError, QuestionValidationError
from testlab.models.enums import QuestionType, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.assignment import AssignmentService
from testlab.services.question import OptionInput, QuestionService

OPTIONS = [OptionInput(text="Верно", is_correct=True), OptionInput(text="Неверно", is_correct=False)]


async def build(
    session,
    questions: int = 2,
    status: TestStatus = TestStatus.draft,
) -> tuple[UnitOfWork, User, User, Test]:
    uow = UnitOfWork(session)
    alice = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    bob = await uow.users.create(User(username="bob", password_hash="x", full_name="Боб"))
    material = await uow.materials.create(
        Material(teacher_id=alice.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    items: list[Question] = []
    for index in range(1, questions + 1):
        question = Question(type=QuestionType.closed, order_index=index, text=f"вопрос {index}")
        question.options = [
            ClosedQuestionOption(text="верно", is_correct=True, order_index=1),
            ClosedQuestionOption(text="неверно", is_correct=False, order_index=2),
        ]
        items.append(question)
    test = await uow.tests.create_with_questions(
        Test(teacher_id=alice.id, material_id=material.id, title="Тест", status=status),
        items,
    )
    await uow.commit()
    return uow, alice, bob, test


async def count(session, model) -> int:
    return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def test_adds_closed_question_with_options(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)

    question = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.closed,
        text="Новый вопрос",
        options=OPTIONS,
    )

    assert question.type is QuestionType.closed
    assert question.reference_answer is None
    assert [option.text for option in question.options] == ["Верно", "Неверно"]
    assert await count(session, Question) == 3


async def test_adds_open_question_with_reference_answer(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)

    question = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.open,
        text="Объясните",
        reference_answer="Эталон",
    )

    assert question.reference_answer == "Эталон"
    assert question.options == []
    assert await count(session, ClosedQuestionOption) == 4


async def test_new_question_goes_to_the_end(session):
    uow, alice, _, test = await build(session, questions=3)
    service = QuestionService(uow)

    question = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.open,
        text="Последний",
        reference_answer="Эталон",
    )

    assert question.order_index == 4


async def test_rejects_question_over_limit(session):
    uow, alice, _, test = await build(session, questions=20)
    service = QuestionService(uow)

    with pytest.raises(QuestionValidationError):
        await service.add_question(
            alice.id,
            test.id,
            question_type=QuestionType.open,
            text="Лишний",
            reference_answer="Эталон",
        )

    assert await count(session, Question) == 20


@pytest.mark.parametrize("status", [TestStatus.assigned])
async def test_rejects_new_question_outside_draft(session, status):
    uow, alice, _, test = await build(session, status=status)
    service = QuestionService(uow)

    with pytest.raises(ConflictError):
        await service.add_question(
            alice.id,
            test.id,
            question_type=QuestionType.open,
            text="Поздно",
            reference_answer="Эталон",
        )


async def test_rejects_foreign_test(session):
    uow, _, bob, test = await build(session)
    service = QuestionService(uow)

    with pytest.raises(NotFoundError):
        await service.add_question(
            bob.id,
            test.id,
            question_type=QuestionType.open,
            text="Чужой",
            reference_answer="Эталон",
        )


async def test_updates_question_text(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)
    question_id = test.questions[0].id

    updated = await service.update_question(alice.id, question_id, text="Новая формулировка")

    assert updated.id == question_id
    assert updated.text == "Новая формулировка"
    assert updated.order_index == 1


async def test_replaces_options_and_keeps_question_id(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)
    question_id = test.questions[0].id

    updated = await service.update_question(
        alice.id,
        question_id,
        options=[
            OptionInput(text="А", is_correct=False),
            OptionInput(text="Б", is_correct=True),
            OptionInput(text="В", is_correct=False),
        ],
    )

    assert updated.id == question_id
    assert [option.text for option in sorted(updated.options, key=lambda item: item.order_index)] == ["А", "Б", "В"]
    assert await count(session, ClosedQuestionOption) == 5


async def test_rejects_invalid_options_composition(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)
    question_id = test.questions[0].id

    with pytest.raises(QuestionValidationError):
        await service.update_question(alice.id, question_id, options=[OptionInput(text="Один", is_correct=True)])

    with pytest.raises(QuestionValidationError):
        await service.update_question(
            alice.id,
            question_id,
            options=[
                OptionInput(text="А", is_correct=True),
                OptionInput(text="Б", is_correct=True),
            ],
        )


async def test_rejects_options_for_open_question(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)
    opened = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.open,
        text="Объясните",
        reference_answer="Эталон",
    )

    with pytest.raises(QuestionValidationError):
        await service.update_question(alice.id, opened.id, options=OPTIONS)


async def test_rejects_reference_answer_for_closed_question(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)

    with pytest.raises(QuestionValidationError):
        await service.update_question(alice.id, test.questions[0].id, reference_answer="Эталон")


async def test_rejects_empty_reference_answer(session):
    uow, alice, _, test = await build(session)
    service = QuestionService(uow)
    opened = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.open,
        text="Объясните",
        reference_answer="Эталон",
    )

    with pytest.raises(QuestionValidationError):
        await service.update_question(alice.id, opened.id, reference_answer="   ")


async def test_rejects_update_of_assigned_question(session):
    uow, alice, _, test = await build(session, status=TestStatus.assigned)
    service = QuestionService(uow)

    with pytest.raises(ConflictError):
        await service.update_question(alice.id, test.questions[0].id, text="Поздно")


async def test_delete_keeps_neighbours_order(session):
    uow, alice, _, test = await build(session, questions=3)
    service = QuestionService(uow)

    deleted = await service.delete_question(alice.id, test.questions[1].id, cascade=False)

    assert deleted is False
    remaining = (await session.scalars(select(Question).order_by(Question.order_index))).all()
    assert [question.order_index for question in remaining] == [1, 3]


async def test_last_question_requires_cascade(session):
    uow, alice, _, test = await build(session, questions=1)
    service = QuestionService(uow)

    with pytest.raises(ConflictError):
        await service.delete_question(alice.id, test.questions[0].id, cascade=False)

    assert await count(session, Question) == 1
    assert await count(session, Test) == 1


async def test_cascade_deletes_test_and_keeps_material(session):
    uow, alice, _, test = await build(session, questions=1)
    service = QuestionService(uow)
    material_id = test.material_id

    deleted = await service.delete_question(alice.id, test.questions[0].id, cascade=True)

    assert deleted is True
    assert await count(session, Test) == 0
    assert await count(session, Question) == 0
    assert await count(session, ClosedQuestionOption) == 0
    assert await count(session, Material) == 1
    restored = await uow.tests.create_with_questions(
        Test(teacher_id=alice.id, material_id=material_id, title="Новый тест"),
        [],
    )
    assert restored.id is not None


async def test_cascade_on_not_last_question_keeps_test(session):
    uow, alice, _, test = await build(session, questions=3)
    service = QuestionService(uow)

    deleted = await service.delete_question(alice.id, test.questions[0].id, cascade=True)

    assert deleted is False
    assert await count(session, Test) == 1
    assert await count(session, Question) == 2


async def test_rejects_delete_of_assigned_question(session):
    uow, alice, _, test = await build(session, status=TestStatus.assigned)
    service = QuestionService(uow)

    with pytest.raises(ConflictError):
        await service.delete_question(alice.id, test.questions[0].id, cascade=True)


async def test_edit_opens_again_after_cancelling_assignments(session):
    uow, alice, _, test = await build(session, questions=1)
    student = await uow.users.create(
        User(username="student", password_hash="x", full_name="Студент", role=UserRole.student)
    )
    assignment = (await AssignmentService(uow).assign(alice.id, test.id, [student.id]))[0]
    service = QuestionService(uow)

    with pytest.raises(ConflictError):
        await service.add_question(
            alice.id,
            test.id,
            question_type=QuestionType.open,
            text="Поздно",
            reference_answer="Эталон",
        )

    await AssignmentService(uow).cancel(alice.id, assignment.id)

    added = await service.add_question(
        alice.id,
        test.id,
        question_type=QuestionType.open,
        text="Теперь можно",
        reference_answer="Эталон",
    )
    assert added.order_index == 2
