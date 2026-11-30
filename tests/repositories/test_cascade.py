"""Каскадное удаление через внешние ключи SQLite."""

from sqlalchemy import func, select

from testlab.models.assignment import Assignment
from testlab.models.enums import QuestionType, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.result import Answer, Result
from testlab.models.test import ClosedQuestionOption, Question
from testlab.models.test import Test as OrmTest
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork


async def count(session, model) -> int:
    return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def test_delete_material_cascades(session_maker):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await uow.users.create(User(username="cascade", password_hash="x", full_name="Т"))
        material = await uow.materials.create(
            Material(teacher_id=teacher.id, title="M", file_path="p.pdf", filename="p.pdf")
        )
        await uow.tests.create_with_questions(
            OrmTest(material_id=material.id, teacher_id=teacher.id, title="T"),
            [
                Question(
                    type=QuestionType.closed,
                    order_index=1,
                    text="Закрытый",
                    points=1,
                    options=[ClosedQuestionOption(text="a", is_correct=True, order_index=1)],
                ),
                Question(
                    type=QuestionType.open,
                    order_index=2,
                    text="Открытый",
                    points=2,
                    reference_answer="r",
                ),
            ],
        )
        await uow.commit()

        assert await count(session, OrmTest) == 1
        assert await count(session, Question) == 2

        await uow.materials.delete(material)
        await uow.commit()

        assert await count(session, Material) == 0
        assert await count(session, OrmTest) == 0
        assert await count(session, Question) == 0
        assert await count(session, ClosedQuestionOption) == 0


async def test_questions_keep_order(session_maker):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await uow.users.create(User(username="order", password_hash="x", full_name="Т"))
        material = await uow.materials.create(
            Material(teacher_id=teacher.id, title="M", file_path="p.pdf", filename="p.pdf")
        )
        await uow.tests.create_with_questions(
            OrmTest(material_id=material.id, teacher_id=teacher.id, title="T"),
            [
                Question(type=QuestionType.open, order_index=2, text="Второй", points=1),
                Question(type=QuestionType.open, order_index=1, text="Первый", points=1),
            ],
        )
        await uow.commit()
        material_id = material.id

    async with session_maker() as session:
        test = await UnitOfWork(session).tests.get_by_material(material_id)

    assert test is not None
    assert [question.order_index for question in test.questions] == [1, 2]


async def build_attempt(session) -> tuple[UnitOfWork, OrmTest, Result]:
    """Тест с одним закрытым вопросом, назначением, попыткой и ответом."""
    uow = UnitOfWork(session)
    teacher = await uow.users.create(User(username="cascade_teacher", password_hash="x", full_name="Т"))
    student = await uow.users.create(
        User(username="cascade_student", password_hash="x", full_name="С", role=UserRole.student)
    )
    material = await uow.materials.create(
        Material(teacher_id=teacher.id, title="M", file_path="p.pdf", filename="p.pdf")
    )
    test = await uow.tests.create_with_questions(
        OrmTest(material_id=material.id, teacher_id=teacher.id, title="T", status=TestStatus.published),
        [
            Question(
                type=QuestionType.closed,
                order_index=1,
                text="Закрытый",
                points=1,
                options=[ClosedQuestionOption(text="a", is_correct=True, order_index=1)],
            )
        ],
    )
    assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
    result = await uow.results.create(Result(assignment_id=assignment.id))
    await uow.results.create_answer(
        Answer(
            result_id=result.id,
            question_id=test.questions[0].id,
            selected_option_id=test.questions[0].options[0].id,
        )
    )
    await uow.commit()
    return uow, test, result


async def test_delete_test_cascades_attempts(session_maker):
    async with session_maker() as session:
        uow, test, _ = await build_attempt(session)
        assert await count(session, Result) == 1
        assert await count(session, Answer) == 1

        await uow.tests.delete(test)
        await uow.commit()

        assert await count(session, Result) == 0
        assert await count(session, Answer) == 0
        assert await count(session, Assignment) == 0


async def test_delete_question_cascades_answers(session_maker):
    async with session_maker() as session:
        uow, test, result = await build_attempt(session)
        question = test.questions[0]

        await uow.questions.delete(question)
        await uow.commit()

        assert await count(session, Answer) == 0
        assert await count(session, Result) == 1
        assert result.auto_score is None


async def test_delete_assignment_cascades_attempt(session_maker):
    async with session_maker() as session:
        uow, test, _ = await build_attempt(session)
        assignments = await uow.assignments.list_by_test(test.id)

        await uow.assignments.delete(assignments[0])
        await uow.commit()

        assert await count(session, Result) == 0
        assert await count(session, Answer) == 0

