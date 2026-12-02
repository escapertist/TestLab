"""Бизнес-логика проверки попыток преподавателем: просмотр, оценка и итог."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime

from testlab.errors import AnswerValidationError, ConflictError, NotFoundError, PersistenceError
from testlab.llm.client import AnswerChecker
from testlab.models.enums import QuestionType, ResultStatus
from testlab.models.result import Answer, Result
from testlab.models.test import Question, Test
from testlab.repositories.uow import UnitOfWork

NOT_SUBMITTED_MESSAGE = "Попытка ещё не сдана"
GRADED_ATTEMPT_MESSAGE = "Попытка уже оценена"
CLOSED_ANSWER_MESSAGE = "Закрытые ответы оценивает автооценка"
SCORE_RANGE_MESSAGE = "Оценка должна быть от 0 до баллов вопроса"
NOT_ALL_SCORED_MESSAGE = "Не все открытые ответы оценены"
FOREIGN_ANSWER_MESSAGE = "Ответ не относится к этой попытке"


@dataclass(frozen=True, slots=True)
class AttemptReview:
    """Попытка вместе с вопросами и ответами: `answer` пуст, если студент не отвечал."""

    result: Result
    test: Test
    items: tuple[tuple[Question, Answer | None], ...]


@dataclass(frozen=True, slots=True)
class AnswerGrade:
    """Оценка открытого ответа во входных данных сервиса."""

    answer_id: str
    score: float
    comment: str | None


class GradingService:
    """Преподаватель оценивает открытые ответы своих тестов и фиксирует итог."""

    def __init__(self, uow: UnitOfWork, checker: AnswerChecker) -> None:
        self.uow = uow
        self.checker = checker

    async def list_for_teacher(
        self,
        teacher_id: str,
        test_id: str | None,
        assignment_id: str | None,
        status: ResultStatus | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Result], int]:
        return await self.uow.results.list_by_teacher(
            teacher_id, test_id, assignment_id, status, limit, offset
        )

    async def review(self, teacher_id: str, result_id: str) -> AttemptReview:
        result = await self._require_result(teacher_id, result_id)
        test = await self.uow.tests.get_with_questions(result.assignment.test_id)
        if test is None:
            # Тест удаляется каскадом вместе с попыткой; ветка страхует от рассинхрона.
            raise NotFoundError("Попытка не найдена")
        answers = {answer.question_id: answer for answer in await self.uow.results.list_answers(result.id)}
        return AttemptReview(result, test, tuple((question, answers.get(question.id)) for question in test.questions))

    async def recheck_answer(self, teacher_id: str, answer_id: str) -> Answer:
        """Перепроверка ответа моделью: нужна, когда при сдаче вердикт не сохранился."""
        answer = await self.uow.results.get_answer_for_teacher(answer_id, teacher_id)
        if answer is None:
            raise NotFoundError("Ответ не найден")
        self._require_auto_checked(answer.result)

        question = await self.uow.questions.get_with_owner(answer.question_id, teacher_id)
        if question is None:
            raise NotFoundError("Вопрос не найден")
        self._require_open(question)

        verdict = await self.checker.review_answer(
            question.text,
            question.reference_answer or "",
            answer.answer_text or "",
        )
        answer.llm_score = question.points if verdict.is_correct else 0.0
        answer.llm_feedback = verdict.feedback
        await self._commit("Не удалось сохранить вердикт модели")
        return answer

    async def grade(self, teacher_id: str, result_id: str, grades: Sequence[AnswerGrade]) -> Result:
        """Оценки и итог пишутся одной транзакцией: частично проверенной попытки не бывает."""
        result = await self._require_result(teacher_id, result_id)
        self._require_auto_checked(result)

        test = await self.uow.tests.get_with_questions(result.assignment.test_id)
        if test is None:
            raise NotFoundError("Попытка не найдена")
        by_question = {answer.question_id: answer for answer in await self.uow.results.list_answers(result.id)}
        by_id = {answer.id: answer for answer in by_question.values()}
        questions = {question.id: question for question in test.questions}

        counted: dict[str, tuple[Answer, float, str | None]] = {}
        for item in grades:
            answer = by_id.get(item.answer_id)
            if answer is None:
                raise NotFoundError(FOREIGN_ANSWER_MESSAGE)
            question = questions.get(answer.question_id)
            if question is None:
                raise NotFoundError("Вопрос не найден")
            self._require_open(question)
            self._require_score(question, item.score)
            counted[question.id] = (answer, item.score, item.comment)

        final_score = result.auto_score or 0.0
        for question in test.questions:
            if question.type is not QuestionType.open:
                continue
            answer = by_question.get(question.id)
            if answer is None:
                # Студент не отвечал: вопрос даёт 0 и не блокирует итог.
                continue
            counted_score = counted.get(question.id)
            score = counted_score[1] if counted_score is not None else answer.teacher_score
            if score is None:
                raise AnswerValidationError(NOT_ALL_SCORED_MESSAGE)
            final_score += score

        for answer, score, comment in counted.values():
            answer.teacher_score = score
            answer.teacher_comment = comment

        result.final_score = final_score
        result.status = ResultStatus.graded
        result.graded_by = teacher_id
        result.graded_at = datetime.now(UTC)
        await self._commit("Не удалось выставить итог")
        return result

    async def _require_result(self, teacher_id: str, result_id: str) -> Result:
        result = await self.uow.results.get_for_teacher(result_id, teacher_id)
        if result is None:
            raise NotFoundError("Попытка не найдена")
        return result

    @staticmethod
    def _require_auto_checked(result: Result) -> None:
        if result.status is ResultStatus.graded:
            raise ConflictError(GRADED_ATTEMPT_MESSAGE)
        if result.status is not ResultStatus.auto_checked:
            raise ConflictError(NOT_SUBMITTED_MESSAGE)

    @staticmethod
    def _require_open(question: Question) -> None:
        if question.type is not QuestionType.open:
            raise AnswerValidationError(CLOSED_ANSWER_MESSAGE)

    @staticmethod
    def _require_score(question: Question, teacher_score: float) -> None:
        if not 0 <= teacher_score <= question.points:
            raise AnswerValidationError(SCORE_RANGE_MESSAGE)

    async def _commit(self, message: str) -> None:
        try:
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError(message) from error
