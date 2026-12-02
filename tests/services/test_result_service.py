"""Прохождение теста: начало попытки, ответы, сдача и автооценка."""

import pytest
from sqlalchemy import func, select

from testlab.errors import AnswerValidationError, ConflictError, LLMError, NotFoundError
from testlab.llm.output import Verdict
from testlab.models.assignment import Assignment
from testlab.models.enums import QuestionType, ResultStatus, TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.result import Answer, Result
from testlab.models.test import ClosedQuestionOption, Question
from testlab.models.test import Test as OrmTest
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.result import (
    CLOSED_ANSWER_MESSAGE,
    FOREIGN_OPTION_MESSAGE,
    OPEN_ANSWER_MESSAGE,
    SUBMITTED_ATTEMPT_MESSAGE,
    AnswerGrade,
    ResultService,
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


class PartialChecker:
    """Модель проверяет только часть ответов: остальные падают с `429`."""

    def __init__(self, failing_question: str) -> None:
        self.failing_question = failing_question
        self.calls: list[str] = []

    async def review_answer(self, question: str, correct_answer: str, user_answer: str) -> Verdict:
        self.calls.append(question)
        if question == self.failing_question:
            raise LLMError("GigaChat не ответил: 429 Too Many Requests")
        return Verdict(is_correct=True, feedback="Проверено")


async def seed(
    session,
    questions: list[Question] | None = None,
    checker: FakeChecker | PartialChecker | None = None,
) -> tuple[UnitOfWork, ResultService, User, User, str, OrmTest]:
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
        questions if questions is not None else [closed_question(1, 1), closed_question(2, 2), open_question(3, 3)],
    )
    assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
    await uow.commit()
    return uow, ResultService(uow, checker or FakeChecker()), student, other, assignment.id, test


async def count(session, model) -> int:
    return int(await session.scalar(select(func.count()).select_from(model)) or 0)


async def test_start_creates_in_progress_attempt(session):
    _, service, student, _, assignment_id, test = await seed(session)

    started = await service.start(student.id, assignment_id)

    assert started.created is True
    assert started.result.status is ResultStatus.in_progress
    assert started.result.auto_score is None
    assert started.result.assignment.test_id == test.id
    assert await count(session, Result) == 1


async def test_second_start_returns_same_attempt(session):
    _, service, student, _, assignment_id, _ = await seed(session)
    first = await service.start(student.id, assignment_id)

    second = await service.start(student.id, assignment_id)

    assert second.created is False
    assert second.result.id == first.result.id
    assert await count(session, Result) == 1


async def test_start_foreign_assignment_is_not_found(session):
    _, service, _, other, assignment_id, _ = await seed(session)

    with pytest.raises(NotFoundError, match="Назначение не найдено"):
        await service.start(other.id, assignment_id)

    assert await count(session, Result) == 0


async def test_start_after_submit_conflicts(session):
    _, service, student, _, assignment_id, _ = await seed(session)
    await service.start(student.id, assignment_id)
    detail = await service.get(student.id, (await service.start(student.id, assignment_id)).result.id)
    await service.submit(student.id, detail.result.id)

    with pytest.raises(ConflictError, match=SUBMITTED_ATTEMPT_MESSAGE):
        await service.start(student.id, assignment_id)


async def test_get_returns_questions_and_ordered_answers(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    await service.save_answer(
        student.id,
        result.id,
        test.questions[1].id,
        selected_option_id=test.questions[1].options[0].id,
        answer_text=None,
    )

    detail = await service.get(student.id, result.id)

    assert detail.test.id == test.id
    assert [question.id for question in detail.test.questions] == [question.id for question in test.questions]
    assert [answer.question_id for answer in detail.answers] == [test.questions[1].id]


async def test_get_foreign_attempt_is_not_found(session):
    _, service, student, other, assignment_id, _ = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(NotFoundError, match="Попытка не найдена"):
        await service.get(other.id, result.id)


async def test_answer_is_overwritten_not_duplicated(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    question = test.questions[0]

    await service.save_answer(
        student.id, result.id, question.id, selected_option_id=question.options[0].id, answer_text=None
    )
    await service.save_answer(
        student.id, result.id, question.id, selected_option_id=question.options[1].id, answer_text=None
    )

    assert await count(session, Answer) == 1
    saved = await service.get(student.id, result.id)
    assert saved.answers[0].selected_option_id == question.options[1].id


async def test_text_answer_for_closed_question_is_rejected(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(AnswerValidationError, match=CLOSED_ANSWER_MESSAGE):
        await service.save_answer(student.id, result.id, test.questions[0].id, selected_option_id=None, answer_text="текст")

    assert await count(session, Answer) == 0


async def test_option_for_open_question_is_rejected(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(AnswerValidationError, match=OPEN_ANSWER_MESSAGE):
        await service.save_answer(
            student.id,
            result.id,
            test.questions[2].id,
            selected_option_id=test.questions[0].options[0].id,
            answer_text=None,
        )


async def test_option_of_another_question_is_rejected(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(AnswerValidationError, match=FOREIGN_OPTION_MESSAGE):
        await service.save_answer(
            student.id,
            result.id,
            test.questions[0].id,
            selected_option_id=test.questions[1].options[0].id,
            answer_text=None,
        )


async def test_unknown_question_is_not_found(session):
    _, service, student, _, assignment_id, _ = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(NotFoundError, match="Вопрос не найден"):
        await service.save_answer(
            student.id,
            result.id,
            "2b6e2c1e-0000-4000-8000-000000000000",
            selected_option_id="2b6e2c1e-0000-4000-8000-000000000001",
            answer_text=None,
        )


async def test_answer_after_submit_conflicts(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    await service.submit(student.id, result.id)

    with pytest.raises(ConflictError, match=SUBMITTED_ATTEMPT_MESSAGE):
        await service.save_answer(
            student.id,
            result.id,
            test.questions[0].id,
            selected_option_id=test.questions[0].options[0].id,
            answer_text=None,
        )


async def test_submit_checks_closed_questions_and_waits_for_teacher(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    first, second = test.questions[0], test.questions[1]
    await service.save_answer(
        student.id, result.id, first.id, selected_option_id=first.options[0].id, answer_text=None
    )
    await service.save_answer(
        student.id, result.id, second.id, selected_option_id=second.options[1].id, answer_text=None
    )

    submitted = await service.submit(student.id, result.id)

    assert submitted.result.status is ResultStatus.auto_checked
    assert submitted.result.auto_score == 1.0
    assert submitted.result.final_score is None
    answers = {answer.question_id: answer for answer in submitted.answers}
    assert answers[first.id].is_correct_auto is True
    assert answers[second.id].is_correct_auto is False


async def test_submit_without_open_questions_waits_for_teacher(session):
    _, service, student, _, assignment_id, test = await seed(session, [closed_question(1, 2)])
    result = (await service.start(student.id, assignment_id)).result
    question = test.questions[0]
    await service.save_answer(
        student.id, result.id, question.id, selected_option_id=question.options[0].id, answer_text=None
    )

    submitted = await service.submit(student.id, result.id)

    assert submitted.result.status is ResultStatus.auto_checked
    assert submitted.result.auto_score == 2.0
    assert submitted.result.final_score is None


async def test_submit_of_empty_attempt_scores_zero(session):
    _, service, student, _, assignment_id, _ = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    submitted = await service.submit(student.id, result.id)

    assert submitted.result.auto_score == 0.0
    assert submitted.result.status is ResultStatus.auto_checked


async def test_repeated_submit_conflicts(session):
    _, service, student, _, assignment_id, _ = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    await service.submit(student.id, result.id)

    with pytest.raises(ConflictError, match=SUBMITTED_ATTEMPT_MESSAGE):
        await service.submit(student.id, result.id)


async def test_foreign_submit_is_not_found(session):
    _, service, student, other, assignment_id, _ = await seed(session)
    result = (await service.start(student.id, assignment_id)).result

    with pytest.raises(NotFoundError, match="Попытка не найдена"):
        await service.submit(other.id, result.id)


async def test_submit_fills_llm_fields_for_open_answer(session):
    checker = FakeChecker(verdict=True, feedback="Ответ верный")
    _, service, student, _, assignment_id, test = await seed(session, checker=checker)
    result = (await service.start(student.id, assignment_id)).result
    opened = test.questions[2]
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Развёрнутый ответ"
    )

    submitted = await service.submit(student.id, result.id)

    answer = next(item for item in submitted.answers if item.question_id == opened.id)
    assert answer.llm_score == opened.points
    assert answer.llm_feedback == "Ответ верный"
    assert checker.review_calls == [(opened.text, opened.reference_answer, "Развёрнутый ответ")]


async def test_submit_scores_zero_for_incorrect_open_answer(session):
    checker = FakeChecker(verdict=False, feedback="Не хватает примера")
    _, service, student, _, assignment_id, test = await seed(session, checker=checker)
    result = (await service.start(student.id, assignment_id)).result
    opened = test.questions[2]
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Короткий ответ"
    )

    submitted = await service.submit(student.id, result.id)

    answer = next(item for item in submitted.answers if item.question_id == opened.id)
    assert answer.llm_score == 0.0
    assert answer.llm_feedback == "Не хватает примера"


async def test_submit_survives_model_error(session):
    checker = FakeChecker(error=LLMError("нет модели"))
    _, service, student, _, assignment_id, test = await seed(session, checker=checker)
    result = (await service.start(student.id, assignment_id)).result
    closed, opened = test.questions[0], test.questions[2]
    await service.save_answer(
        student.id, result.id, closed.id, selected_option_id=closed.options[0].id, answer_text=None
    )
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Ответ"
    )

    submitted = await service.submit(student.id, result.id)

    assert submitted.result.status is ResultStatus.auto_checked
    assert submitted.result.auto_score == closed.points
    answer = next(item for item in submitted.answers if item.question_id == opened.id)
    assert answer.llm_score is None
    assert answer.llm_feedback is None


async def test_submit_skips_model_for_closed_questions(session):
    checker = FakeChecker()
    _, service, student, _, assignment_id, test = await seed(
        session, [closed_question(1, 2)], checker=checker
    )
    result = (await service.start(student.id, assignment_id)).result
    question = test.questions[0]
    await service.save_answer(
        student.id, result.id, question.id, selected_option_id=question.options[0].id, answer_text=None
    )

    await service.submit(student.id, result.id)

    assert checker.review_calls == []


async def test_submit_keeps_verdicts_of_other_open_answers(session):
    checker = PartialChecker(failing_question="Открытый 1")
    _, service, student, _, assignment_id, test = await seed(
        session, [open_question(1, 1), open_question(2, 2)], checker=checker
    )
    result = (await service.start(student.id, assignment_id)).result
    first, second = test.questions
    await service.save_answer(
        student.id, result.id, first.id, selected_option_id=None, answer_text="-"
    )
    await service.save_answer(
        student.id, result.id, second.id, selected_option_id=None, answer_text="Развёрнутый ответ"
    )

    submitted = await service.submit(student.id, result.id)

    answers = {answer.question_id: answer for answer in submitted.answers}
    assert answers[first.id].llm_score is None
    assert answers[first.id].llm_feedback is None
    assert answers[second.id].llm_score == second.points
    assert answers[second.id].llm_feedback == "Проверено"
    assert checker.calls == [first.text, second.text]


async def test_submit_survives_verdict_commit_failure(session):
    checker = FakeChecker(verdict=True, feedback="Ответ верный")
    uow, service, student, _, assignment_id, test = await seed(session, checker=checker)
    result = (await service.start(student.id, assignment_id)).result
    opened = test.questions[2]
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Ответ"
    )

    calls = {"count": 0}
    original_commit = uow.commit

    async def flaky_commit() -> None:
        calls["count"] += 1
        if calls["count"] == 2:
            raise RuntimeError("БД недоступна")
        await original_commit()

    uow.commit = flaky_commit

    submitted = await service.submit(student.id, result.id)

    assert submitted.result.status is ResultStatus.auto_checked
    answer = next(item for item in submitted.answers if item.question_id == opened.id)
    assert answer.llm_score is None
    assert answer.llm_feedback is None


async def test_grades_are_hidden_until_teacher_finishes(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    closed, opened = test.questions[0], test.questions[2]
    await service.save_answer(
        student.id, result.id, closed.id, selected_option_id=closed.options[0].id, answer_text=None
    )
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Ответ"
    )
    await service.submit(student.id, result.id)

    detail = await service.get(student.id, result.id)

    assert detail.result.status is ResultStatus.auto_checked
    assert detail.answer_grades == {}


async def test_grades_are_visible_after_teacher_finishes(session):
    _, service, student, _, assignment_id, test = await seed(session)
    result = (await service.start(student.id, assignment_id)).result
    closed, unanswered, opened = test.questions
    await service.save_answer(
        student.id, result.id, closed.id, selected_option_id=closed.options[0].id, answer_text=None
    )
    await service.save_answer(
        student.id, result.id, opened.id, selected_option_id=None, answer_text="Ответ"
    )
    submitted = await service.submit(student.id, result.id)
    submitted.result.status = ResultStatus.graded
    open_answer = next(item for item in submitted.answers if item.question_id == opened.id)
    open_answer.teacher_score = 0.5
    open_answer.teacher_comment = "Не хватает примера"
    await session.commit()

    detail = await service.get(student.id, result.id)

    assert detail.answer_grades[closed.id] == AnswerGrade(closed.points, None)
    assert detail.answer_grades[opened.id] == AnswerGrade(0.5, "Не хватает примера")
    assert unanswered.id not in detail.answer_grades

