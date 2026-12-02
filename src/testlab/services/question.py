"""Бизнес-логика редактирования содержимого черновика теста."""

from __future__ import annotations

from dataclasses import dataclass

from testlab.errors import ConflictError, NotFoundError, PersistenceError, QuestionValidationError
from testlab.models.enums import QuestionType, TestStatus
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.repositories.uow import UnitOfWork

# Тот же потолок, что в schemas.test.MAX_QUESTIONS: контракт ограничивает генерацию,
# а это правило — ручное добавление вопросов.
MAX_QUESTIONS = 20


@dataclass(frozen=True, slots=True)
class OptionInput:
    """Вариант закрытого вопроса во входных данных сервиса."""

    text: str
    is_correct: bool


class QuestionService:
    """Добавление, правка и удаление вопросов; только черновик своего теста."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def add_question(
        self,
        teacher_id: str,
        test_id: str,
        *,
        question_type: QuestionType,
        text: str,
        options: list[OptionInput] | None = None,
        reference_answer: str | None = None,
    ) -> Question:
        test = await self._require_draft_test(teacher_id, test_id)
        if len(test.questions) >= MAX_QUESTIONS:
            raise QuestionValidationError(f"В тесте не может быть больше {MAX_QUESTIONS} вопросов")

        question = Question(
            type=question_type,
            order_index=self._next_order_index(test),
            text=text,
        )
        if question_type is QuestionType.closed:
            question.options = self._build_options(options)
            question.reference_answer = None
        else:
            question.options = []
            question.reference_answer = self._require_reference_answer(reference_answer)

        test.questions.append(question)
        await self._commit("Не удалось сохранить вопрос")
        return question

    async def update_question(
        self,
        teacher_id: str,
        question_id: str,
        *,
        text: str | None = None,
        options: list[OptionInput] | None = None,
        reference_answer: str | None = None,
    ) -> Question:
        question = await self._require_question(teacher_id, question_id)
        await self._require_draft_test(teacher_id, question.test_id)

        if text is not None:
            question.text = text
        if options is not None:
            self._require_type(question, QuestionType.closed, "Варианты есть только у закрытого вопроса")
            question.options = self._build_options(options)
        if reference_answer is not None:
            self._require_type(question, QuestionType.open, "Эталон есть только у открытого вопроса")
            question.reference_answer = self._require_reference_answer(reference_answer)

        await self._commit("Не удалось сохранить вопрос")
        return question

    async def delete_question(self, teacher_id: str, question_id: str, cascade: bool) -> bool:
        """Удаляет вопрос; последний вопрос удаляет тест, но только при явном ``cascade``."""
        question = await self._require_question(teacher_id, question_id)
        test = await self._require_draft_test(teacher_id, question.test_id)

        if len(test.questions) > 1:
            await self.uow.questions.delete(question)
            await self._commit("Не удалось удалить вопрос")
            return False

        if not cascade:
            raise ConflictError("Это последний вопрос теста: его удаление удалит тест")

        await self.uow.tests.delete(test)
        await self._commit("Не удалось удалить тест")
        return True

    async def _require_question(self, teacher_id: str, question_id: str) -> Question:
        question = await self.uow.questions.get_with_owner(question_id, teacher_id)
        if question is None:
            raise NotFoundError("Вопрос не найден")
        return question

    async def _require_draft_test(self, teacher_id: str, test_id: str) -> Test:
        test = await self.uow.tests.get_by_id_and_teacher(test_id, teacher_id)
        if test is None:
            raise NotFoundError("Тест не найден")
        if test.status is not TestStatus.draft:
            raise ConflictError("Тест уже назначен студентам: вопросы изменить нельзя")
        return test

    @staticmethod
    def _require_type(question: Question, expected: QuestionType, message: str) -> None:
        if question.type is not expected:
            raise QuestionValidationError(message)

    @staticmethod
    def _require_reference_answer(reference_answer: str | None) -> str:
        if reference_answer is None or not reference_answer.strip():
            raise QuestionValidationError("У открытого вопроса должен быть эталонный ответ")
        return reference_answer

    @staticmethod
    def _next_order_index(test: Test) -> int:
        return max((question.order_index for question in test.questions), default=0) + 1

    @staticmethod
    def _build_options(options: list[OptionInput] | None) -> list[ClosedQuestionOption]:
        items = list(options or [])
        if len(items) < 2:
            raise QuestionValidationError("У закрытого вопроса должно быть минимум два варианта")
        if sum(1 for item in items if item.is_correct) != 1:
            raise QuestionValidationError("У закрытого вопроса должен быть ровно один верный вариант")
        return [
            ClosedQuestionOption(text=item.text, is_correct=item.is_correct, order_index=index)
            for index, item in enumerate(items, start=1)
        ]

    async def _commit(self, message: str) -> None:
        try:
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError(message) from error
