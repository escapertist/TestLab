"""Бизнес-логика создания теста и управления его жизненным циклом."""

from testlab.config.app_config import settings
from testlab.errors import ConflictError, NotFoundError, PersistenceError
from testlab.infrastructure.pdf import extract_text
from testlab.infrastructure.storage import FileStorage
from testlab.llm.client import TestGenerator
from testlab.llm.output import Question as OutputQuestion
from testlab.models.enums import QuestionType, TestStatus
from testlab.models.test import ClosedQuestionOption, Question, Test
from testlab.repositories.uow import UnitOfWork

ASSIGNED_TEST_MESSAGE = "Тест уже назначен студентам: вернуть его в черновик нельзя"


class TestService:
    def __init__(self, uow: UnitOfWork, storage: FileStorage, llm: TestGenerator) -> None:
        self.uow = uow
        self.storage = storage
        self.llm = llm

    async def generate_for_material(
        self,
        teacher_id: str,
        material_id: str,
        title: str | None = None,
        *,
        closed_count: int,
        open_count: int,
        options_count: int,
    ) -> Test:
        material = await self.uow.materials.get_by_id_and_teacher(material_id, teacher_id)
        if material is None:
            raise NotFoundError("Материал не найден")

        content = await self.storage.read(material.file_path)
        text = extract_text(content)
        generated = await self.llm.generate_test(
            text,
            closed_count=closed_count,
            open_count=open_count,
            options_count=options_count,
        )

        try:
            test = await self.uow.tests.create_with_questions(
                Test(
                    material_id=material.id,
                    material=material,
                    teacher_id=teacher_id,
                    title=title or generated.title,
                    generation_params=self._generation_params(text, closed_count, open_count, options_count),
                ),
                self._build_questions(generated.questions),
            )
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось сохранить тест") from error
        return test

    async def list_tests(
        self,
        teacher_id: str,
        material_id: str | None,
        status: TestStatus | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Test], int]:
        return await self.uow.tests.list_by_teacher(teacher_id, material_id, status, limit, offset)

    async def get_test(self, teacher_id: str, test_id: str) -> Test:
        return await self._require_test(teacher_id, test_id)

    async def update_title(self, teacher_id: str, test_id: str, title: str) -> Test:
        test = await self._require_test(teacher_id, test_id)
        self._require_draft(test)
        test.title = title
        await self._commit()
        return test

    async def publish(self, teacher_id: str, test_id: str) -> Test:
        return await self._change_status(teacher_id, test_id, TestStatus.published)

    async def archive(self, teacher_id: str, test_id: str) -> Test:
        return await self._change_status(teacher_id, test_id, TestStatus.archived)

    async def restore(self, teacher_id: str, test_id: str) -> Test:
        return await self._change_status(teacher_id, test_id, TestStatus.draft)

    async def delete_test(self, teacher_id: str, test_id: str) -> None:
        test = await self._require_test(teacher_id, test_id)
        try:
            await self.uow.tests.delete(test)
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось удалить тест") from error

    async def _change_status(self, teacher_id: str, test_id: str, target: TestStatus) -> Test:
        """Переход статуса: разрешён ровно один исходный статус для каждой цели."""
        test = await self._require_test(teacher_id, test_id)
        match target:
            case TestStatus.published:
                self._require_draft(test)
            case TestStatus.archived:
                self._require_published(test)
            case TestStatus.draft:
                self._require_archived(test)
                await self._require_no_assignments(test)
        test.status = target
        await self._commit()
        return test

    async def _require_no_assignments(self, test: Test) -> None:
        """Назначенный тест неизменяем: черновик открыл бы правку вопросов и вариантов."""
        if await self.uow.assignments.has_for_test(test.id):
            raise ConflictError(ASSIGNED_TEST_MESSAGE)

    async def _require_test(self, teacher_id: str, test_id: str) -> Test:
        test = await self.uow.tests.get_by_id_and_teacher(test_id, teacher_id)
        if test is None:
            raise NotFoundError("Тест не найден")
        return test

    @staticmethod
    def _require_draft(test: Test) -> None:
        if test.status is not TestStatus.draft:
            raise ConflictError("Действие доступно только для черновика")

    @staticmethod
    def _require_published(test: Test) -> None:
        if test.status is not TestStatus.published:
            raise ConflictError("Действие доступно только для опубликованного теста")

    @staticmethod
    def _require_archived(test: Test) -> None:
        if test.status is not TestStatus.archived:
            raise ConflictError("Действие доступно только для теста в архиве")

    async def _commit(self) -> None:
        try:
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось сохранить тест") from error

    @staticmethod
    def _build_questions(questions: list[OutputQuestion]) -> list[Question]:
        built: list[Question] = []
        for index, item in enumerate(questions, start=1):
            question = Question(
                type=item.type,
                order_index=index,
                text=item.text,
            )
            # Обе связи выставляются явно: иначе сериализация ответа потянет
            # ленивую загрузку уже после коммита.
            if item.type is QuestionType.closed:
                question.options = [
                    ClosedQuestionOption(
                        text=option.text,
                        is_correct=option.is_correct,
                        order_index=option_index,
                    )
                    for option_index, option in enumerate(item.options or [], start=1)
                ]
                question.reference_answer = None
            else:
                question.options = []
                question.reference_answer = item.reference_answer
            built.append(question)
        return built

    @staticmethod
    def _generation_params(text: str, closed_count: int, open_count: int, options_count: int) -> dict:
        sent_chars = min(len(text), settings.llm.max_input_chars)
        return {
            "model": settings.llm.generation_model,
            "closed_count": closed_count,
            "open_count": open_count,
            "options_count": options_count,
            "text_chars": sent_chars,
            "text_truncated": len(text) > sent_chars,
        }
