"""Проверка попыток преподавателем: просмотр, оценка открытого ответа и итог."""

import pytest

from testlab.errors import AnswerValidationError, ConflictError, LLMError, NotFoundError
from testlab.models.assignment import Assignment
from testlab.models.enums import QuestionType, ResultStatus, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.result import Answer, Result
from testlab.models.test import ClosedQuestionOption, Question
from testlab.models.test import Test as OrmTest
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.grading import (
    CLOSED_ANSWER_MESSAGE,
    GRADED_ATTEMPT_MESSAGE,
    NOT_ALL_SCORED_MESSAGE,
    NOT_SUBMITTED_MESSAGE,
    SCORE_RANGE_MESSAGE,
    GradingService,
)
from tests.helpers import FakeChecker


def closed_question(order: int, points: float) -> Question:
    return Question(
        type=QuestionType.closed,
        order_index=order,
        text=f"Закрытый {order}",
        points=points,
        options=[
            ClosedQuestionOption(text="Верный", is_correct=True, order_index=1),
            ClosedQuestionOption(text="Неверный", is_correct=False, order_index=2),
        ],
    )


def open_question(order: int, points: float) -> Question:
    return Question(
        type=QuestionType.open,
        order_index=order,
        text=f"Открытый {order}",
        points=points,
        reference_answer="Эталон",
    )


async def seed(
    session,
    questions: list[Question] | None = None,
    checker: FakeChecker | None = None,
) -> tuple[UnitOfWork, GradingService, User, User, User, Result, OrmTest]:
    uow = UnitOfWork(session)
    teacher = await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса"))
    other_teacher = await uow.users.create(User(username="dave", password_hash="x", full_name="Дейв"))
    student = await uow.users.create(
        User(username="bob", password_hash="x", full_name="Боб", role=UserRole.student)
    )
    material = await uow.materials.create(
        Material(teacher_id=teacher.id, title="Лекция", file_path="/tmp/1.pdf", filename="1.pdf")
    )
    test = await uow.tests.create_with_questions(
        OrmTest(
            teacher_id=teacher.id,
            material_id=material.id,
            title="Тест",
            status=TestStatus.published,
        ),
        questions
        if questions is not None
        else [closed_question(1, 2), open_question(2, 3), open_question(3, 4)],
    )
    assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
    result = await uow.results.create(Result(assignment_id=assignment.id))
    await uow.commit()
    return uow, GradingService(uow, checker or FakeChecker()), teacher, other_teacher, student, result, test


async def submit_attempt(
    uow: UnitOfWork,
    result: Result,
    test: OrmTest,
    *,
    closed_correct: bool = True,
    open_answers: bool = True,
) -> None:
    for question in test.questions:
        if question.type is QuestionType.closed:
            option = next(item for item in question.options if item.is_correct == closed_correct)
            await uow.results.create_answer(
                Answer(result_id=result.id, question_id=question.id, selected_option_id=option.id)
            )
        elif open_answers:
            await uow.results.create_answer(
                Answer(result_id=result.id, question_id=question.id, answer_text="Развёрнутый ответ")
            )
    result.auto_score = sum(
        question.points for question in test.questions if question.type is QuestionType.closed
    ) if closed_correct else 0.0
    result.status = ResultStatus.auto_checked
    await uow.commit()


async def test_list_for_teacher_returns_own_attempts(session):
    _, service, teacher, other_teacher, _, result, _ = await seed(session)

    own, total = await service.list_for_teacher(teacher.id, None, None, None, 20, 0)
    foreign, foreign_total = await service.list_for_teacher(other_teacher.id, None, None, None, 20, 0)

    assert [item.id for item in own] == [result.id]
    assert total == 1
    assert foreign == []
    assert foreign_total == 0


async def test_review_pairs_questions_with_answers(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)

    review = await service.review(teacher.id, result.id)

    assert [question.id for question, _ in review.items] == [question.id for question in test.questions]
    assert review.items[0][1].selected_option_id is not None
    assert review.items[1][1].answer_text == "Развёрнутый ответ"
    assert review.result.status is ResultStatus.auto_checked


async def test_review_marks_unanswered_question(session):
    _, service, teacher, _, _, result, test = await seed(session, [open_question(1, 3)])

    review = await service.review(teacher.id, result.id)

    assert len(review.items) == 1
    assert review.items[0][0].id == test.questions[0].id
    assert review.items[0][1] is None
    assert review.result.status is ResultStatus.in_progress


async def test_review_foreign_attempt_is_not_found(session):
    _, service, _, other_teacher, _, result, _ = await seed(session)

    with pytest.raises(NotFoundError, match="Попытка не найдена"):
        await service.review(other_teacher.id, result.id)


async def test_grade_answer_saves_open_score(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    graded = await service.grade_answer(
        teacher.id, answer.id, teacher_score=2.5, teacher_comment="Не хватает примера"
    )

    assert graded.teacher_score == 2.5
    assert graded.teacher_comment == "Не хватает примера"


async def test_grade_answer_rejects_closed_answer(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[0].id)

    with pytest.raises(AnswerValidationError, match=CLOSED_ANSWER_MESSAGE):
        await service.grade_answer(teacher.id, answer.id, teacher_score=1.0, teacher_comment=None)


@pytest.mark.parametrize("score", [-0.5, 3.5])
async def test_grade_answer_rejects_score_out_of_range(session, score):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(AnswerValidationError, match=SCORE_RANGE_MESSAGE):
        await service.grade_answer(teacher.id, answer.id, teacher_score=score, teacher_comment=None)


async def test_grade_answer_rejects_not_submitted_attempt(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await uow.results.create_answer(
        Answer(result_id=result.id, question_id=test.questions[1].id, answer_text="Ответ")
    )
    await uow.commit()
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(ConflictError, match=NOT_SUBMITTED_MESSAGE):
        await service.grade_answer(teacher.id, answer.id, teacher_score=1.0, teacher_comment=None)


async def test_grade_answer_rejects_graded_attempt(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    result.status = ResultStatus.graded
    await uow.commit()
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(ConflictError, match=GRADED_ATTEMPT_MESSAGE):
        await service.grade_answer(teacher.id, answer.id, teacher_score=1.0, teacher_comment=None)


async def test_grade_answer_foreign_is_not_found(session):
    uow, service, _, other_teacher, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(NotFoundError, match="Ответ не найден"):
        await service.grade_answer(other_teacher.id, answer.id, teacher_score=1.0, teacher_comment=None)


async def test_grade_sums_auto_and_open_scores(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    first = await uow.results.get_answer(result.id, test.questions[1].id)
    second = await uow.results.get_answer(result.id, test.questions[2].id)
    await service.grade_answer(teacher.id, first.id, teacher_score=1.5, teacher_comment=None)
    await service.grade_answer(teacher.id, second.id, teacher_score=0.5, teacher_comment=None)

    graded = await service.grade(teacher.id, result.id)

    assert graded.status is ResultStatus.graded
    assert graded.final_score == 4.0
    assert graded.graded_by == teacher.id
    assert graded.graded_at is not None


async def test_grade_requires_all_open_answers_scored(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    first = await uow.results.get_answer(result.id, test.questions[1].id)
    await service.grade_answer(teacher.id, first.id, teacher_score=1.0, teacher_comment=None)

    with pytest.raises(AnswerValidationError, match=NOT_ALL_SCORED_MESSAGE):
        await service.grade(teacher.id, result.id)

    assert result.status is ResultStatus.auto_checked
    assert result.final_score is None


async def test_grade_counts_unanswered_open_question_as_zero(session):
    uow, service, teacher, _, _, result, test = await seed(
        session, [closed_question(1, 2), open_question(2, 3)]
    )
    await submit_attempt(uow, result, test, open_answers=False)

    graded = await service.grade(teacher.id, result.id)

    assert graded.status is ResultStatus.graded
    assert graded.final_score == 2.0


async def test_grade_closed_only_test(session):
    uow, service, teacher, _, _, result, test = await seed(session, [closed_question(1, 2)])
    await submit_attempt(uow, result, test)

    graded = await service.grade(teacher.id, result.id)

    assert graded.status is ResultStatus.graded
    assert graded.final_score == 2.0


async def test_grade_rejects_not_submitted_attempt(session):
    _, service, teacher, _, _, result, _ = await seed(session)

    with pytest.raises(ConflictError, match=NOT_SUBMITTED_MESSAGE):
        await service.grade(teacher.id, result.id)


async def test_grade_rejects_repeated_grading(session):
    uow, service, teacher, _, _, result, test = await seed(session, [closed_question(1, 2)])
    await submit_attempt(uow, result, test)
    await service.grade(teacher.id, result.id)

    with pytest.raises(ConflictError, match=GRADED_ATTEMPT_MESSAGE):
        await service.grade(teacher.id, result.id)


async def test_grade_foreign_attempt_is_not_found(session):
    _, service, _, other_teacher, _, result, _ = await seed(session)

    with pytest.raises(NotFoundError, match="Попытка не найдена"):
        await service.grade(other_teacher.id, result.id)


async def test_recheck_saves_model_verdict(session):
    checker = FakeChecker(verdict=False, feedback="Ответ пустой, перечень проектов отсутствует")
    uow, service, teacher, _, _, result, test = await seed(session, checker=checker)
    await submit_attempt(uow, result, test)
    opened = test.questions[1]
    answer = await uow.results.get_answer(result.id, opened.id)
    assert answer.llm_score is None

    rechecked = await service.recheck_answer(teacher.id, answer.id)

    assert rechecked.llm_score == 0.0
    assert rechecked.llm_feedback == "Ответ пустой, перечень проектов отсутствует"
    assert checker.review_calls == [(opened.text, opened.reference_answer, "Развёрнутый ответ")]


async def test_recheck_scores_correct_answer_with_points(session):
    checker = FakeChecker(verdict=True, feedback="Ответ верный")
    uow, service, teacher, _, _, result, test = await seed(session, checker=checker)
    await submit_attempt(uow, result, test)
    opened = test.questions[1]
    answer = await uow.results.get_answer(result.id, opened.id)

    rechecked = await service.recheck_answer(teacher.id, answer.id)

    assert rechecked.llm_score == opened.points
    assert rechecked.llm_feedback == "Ответ верный"


async def test_recheck_rejects_closed_answer(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[0].id)

    with pytest.raises(AnswerValidationError, match=CLOSED_ANSWER_MESSAGE):
        await service.recheck_answer(teacher.id, answer.id)


async def test_recheck_rejects_not_submitted_attempt(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await uow.results.create_answer(
        Answer(result_id=result.id, question_id=test.questions[1].id, answer_text="Ответ")
    )
    await uow.commit()
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(ConflictError, match=NOT_SUBMITTED_MESSAGE):
        await service.recheck_answer(teacher.id, answer.id)


async def test_recheck_rejects_graded_attempt(session):
    uow, service, teacher, _, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    result.status = ResultStatus.graded
    await uow.commit()
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(ConflictError, match=GRADED_ATTEMPT_MESSAGE):
        await service.recheck_answer(teacher.id, answer.id)


async def test_recheck_foreign_answer_is_not_found(session):
    uow, service, _, other_teacher, _, result, test = await seed(session)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[1].id)

    with pytest.raises(NotFoundError, match="Ответ не найден"):
        await service.recheck_answer(other_teacher.id, answer.id)


async def test_recheck_keeps_verdict_when_model_fails(session):
    checker = FakeChecker(error=LLMError("нет модели"))
    uow, service, teacher, _, _, result, test = await seed(session, checker=checker)
    await submit_attempt(uow, result, test)
    answer = await uow.results.get_answer(result.id, test.questions[1].id)
    answer.llm_score = 1.0
    answer.llm_feedback = "Прежний вердикт"
    await uow.commit()

    with pytest.raises(LLMError):
        await service.recheck_answer(teacher.id, answer.id)

    assert answer.llm_score == 1.0
    assert answer.llm_feedback == "Прежний вердикт"
