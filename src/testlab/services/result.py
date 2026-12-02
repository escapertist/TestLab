"""Бизнес-логика прохождения теста: начало попытки, ответы, сдача и автооценка."""

from __future__ import annotations

import logging
from collections.abc import Mapping
from dataclasses import dataclass, field

from testlab.errors import (
    AnswerValidationError,
    ConflictError,
    NotFoundError,
    PersistenceError,
)
from testlab.llm.client import AnswerChecker
from testlab.models.enums import QuestionType, ResultStatus
from testlab.models.result import Answer, Result
from testlab.models.test import Question, Test
from testlab.repositories.uow import UnitOfWork

logger = logging.getLogger(__name__)

SUBMITTED_ATTEMPT_MESSAGE = "Попытка уже сдана"
CLOSED_ANSWER_MESSAGE = "Закрытый вопрос принимает только selected_option_id"
OPEN_ANSWER_MESSAGE = "Открытый вопрос принимает только answer_text"
FOREIGN_OPTION_MESSAGE = "Выбранный вариант не относится к этому вопросу"


@dataclass(frozen=True, slots=True)
class StartedAttempt:
    """Итог начала попытки: сама попытка и признак «создана только что»."""

    result: Result
    created: bool


@dataclass(frozen=True, slots=True)
class AnswerGrade:
    """Выставленные баллы за ответ и комментарий преподавателя."""

    score: float
    comment: str | None


@dataclass(frozen=True, slots=True)
class AttemptDetail:
    """Попытка с тестом и ответами на момент чтения."""

    result: Result
    test: Test
    answers: tuple[Answer, ...]
    answer_grades: Mapping[str, AnswerGrade] = field(default_factory=dict)


class ResultService:
    """Попытка начинается один раз на назначение; ответы меняются до сдачи."""

    def __init__(self, uow: UnitOfWork, checker: AnswerChecker) -> None:
        self.uow = uow
        self.checker = checker

    async def start(self, student_id: str, assignment_id: str) -> StartedAttempt:
        """Идемпотентно: начатая попытка возвращается, сданная — конфликт."""
        assignment = await self.uow.assignments.get_for_student(assignment_id, student_id)
        if assignment is None:
            raise NotFoundError("Назначение не найдено")

        existing = await self.uow.results.get_by_assignment(assignment.id)
        if existing is not None:
            if existing.status is not ResultStatus.in_progress:
                raise ConflictError(SUBMITTED_ATTEMPT_MESSAGE)
            return StartedAttempt(existing, False)

        try:
            result = await self.uow.results.create(Result(assignment_id=assignment.id, assignment=assignment))
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось начать попытку") from error
        return StartedAttempt(result, True)

    async def get(self, student_id: str, result_id: str) -> AttemptDetail:
        result = await self.uow.results.get_for_student(result_id, student_id)
        if result is None:
            raise NotFoundError("Попытка не найдена")

        test = await self.uow.tests.get_with_questions(result.assignment.test_id)
        if test is None:
            # Тест удаляется каскадом вместе с попыткой; ветка страхует от рассинхрона.
            raise NotFoundError("Попытка не найдена")
        answers = await self.uow.results.list_answers(result.id)
        ordered = self._ordered_answers(test, answers)
        return AttemptDetail(result, test, ordered, self._answer_grades(result, test, ordered))

    async def save_answer(
        self,
        student_id: str,
        result_id: str,
        question_id: str,
        *,
        selected_option_id: str | None,
        answer_text: str | None,
    ) -> Answer:
        detail = await self.get(student_id, result_id)
        if detail.result.status is not ResultStatus.in_progress:
            raise ConflictError(SUBMITTED_ATTEMPT_MESSAGE)

        question = next((item for item in detail.test.questions if item.id == question_id), None)
        if question is None:
            raise NotFoundError("Вопрос не найден")
        self._require_answer_shape(question, selected_option_id, answer_text)

        answer = await self.uow.results.get_answer(detail.result.id, question_id)
        try:
            if answer is None:
                answer = await self.uow.results.create_answer(
                    Answer(
                        result_id=detail.result.id,
                        question_id=question.id,
                        selected_option_id=selected_option_id,
                        answer_text=answer_text,
                    )
                )
            else:
                answer.selected_option_id = selected_option_id
                answer.answer_text = answer_text
                await self.uow.results.update_answer(answer)
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось сохранить ответ") from error
        return answer

    async def submit(self, student_id: str, result_id: str) -> AttemptDetail:
        """Считает автооценку закрытых вопросов; итог выставляет только преподаватель."""
        detail = await self.get(student_id, result_id)
        if detail.result.status is not ResultStatus.in_progress:
            raise ConflictError(SUBMITTED_ATTEMPT_MESSAGE)

        answers = {answer.question_id: answer for answer in detail.answers}
        auto_score = 0.0
        for question in detail.test.questions:
            if question.type is QuestionType.open:
                continue
            answer = answers.get(question.id)
            is_correct = answer is not None and self._is_correct(question, answer)
            if is_correct:
                auto_score += question.points
            if answer is not None:
                answer.is_correct_auto = is_correct

        detail.result.auto_score = auto_score
        detail.result.status = ResultStatus.auto_checked

        # Автооценка и статус фиксируются до вызова модели: транзакция не держится
        # на время сетевого I/O.
        try:
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось сдать попытку") from error

        await self._precheck_open_answers(detail.test, answers)
        if not await self._save_verdicts():
            # После rollback объекты просрочены: читаем зафиксированное состояние.
            return await self.get(student_id, result_id)
        return detail

    async def _save_verdicts(self) -> bool:
        """Best-effort запись вердиктов модели: сдача уже зафиксирована первым коммитом."""
        try:
            await self.uow.commit()
        except Exception as error:
            logger.warning("Не удалось сохранить вердикты модели: %s", error)
            await self.uow.rollback()
            return False
        return True

    async def _precheck_open_answers(self, test: Test, answers: dict[str, Answer]) -> None:
        """Подсказка модели преподавателю: сбой проверки не мешает ни сдаче, ни другим ответам."""
        for question in test.questions:
            if question.type is not QuestionType.open:
                continue
            answer = answers.get(question.id)
            if answer is None:
                continue
            try:
                verdict = await self.checker.review_answer(
                    question.text,
                    question.reference_answer or "",
                    answer.answer_text or "",
                )
            except Exception as error:  # noqa: BLE001 — недоступность модели не отменяет сдачу
                logger.warning("Модель не проверила ответ %s: %s", answer.id, error)
                continue
            answer.llm_score = question.points if verdict.is_correct else 0.0
            answer.llm_feedback = verdict.feedback

    @staticmethod
    def _is_correct(question: Question, answer: Answer) -> bool:
        return any(
            option.id == answer.selected_option_id and option.is_correct for option in question.options
        )

    @classmethod
    def _awarded_points(cls, question: Question, answer: Answer) -> float | None:
        """Балл за вопрос: закрытый решает автооценка, открытый — преподаватель."""
        if question.type is QuestionType.open:
            return answer.teacher_score
        return question.points if cls._is_correct(question, answer) else 0.0

    @classmethod
    def _answer_grades(
        cls, result: Result, test: Test, answers: tuple[Answer, ...]
    ) -> dict[str, AnswerGrade]:
        """Баллы по вопросам студент видит только после проверки преподавателем."""
        if result.status is not ResultStatus.graded:
            return {}
        by_question = {answer.question_id: answer for answer in answers}
        grades: dict[str, AnswerGrade] = {}
        for question in test.questions:
            answer = by_question.get(question.id)
            if answer is None:
                continue
            score = cls._awarded_points(question, answer)
            if score is None:
                continue
            grades[question.id] = AnswerGrade(score, answer.teacher_comment)
        return grades

    @staticmethod
    def _require_answer_shape(
        question: Question,
        selected_option_id: str | None,
        answer_text: str | None,
    ) -> None:
        if question.type is QuestionType.closed:
            if selected_option_id is None or answer_text is not None:
                raise AnswerValidationError(CLOSED_ANSWER_MESSAGE)
            if all(option.id != selected_option_id for option in question.options):
                raise AnswerValidationError(FOREIGN_OPTION_MESSAGE)
            return
        if answer_text is None or selected_option_id is not None:
            raise AnswerValidationError(OPEN_ANSWER_MESSAGE)

    @staticmethod
    def _ordered_answers(test: Test, answers: list[Answer]) -> tuple[Answer, ...]:
        """Ответы в порядке вопросов теста: как их увидит студент."""
        by_question = {answer.question_id: answer for answer in answers}
        return tuple(
            by_question[question.id] for question in test.questions if question.id in by_question
        )
