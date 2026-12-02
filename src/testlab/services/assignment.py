"""Бизнес-логика назначения теста студентам."""

from dataclasses import dataclass

from testlab.errors import AssignmentValidationError, ConflictError, NotFoundError, PersistenceError
from testlab.models.assignment import Assignment
from testlab.models.enums import ResultStatus, TestStatus, UserRole
from testlab.models.result import Result
from testlab.models.test import Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork

DUPLICATE_ASSIGNMENT_MESSAGE = "Часть студентов уже назначены на этот тест"
UNKNOWN_STUDENT_MESSAGE = "Некоторые студенты не найдены"
NOT_STUDENT_MESSAGE = "Назначить тест можно только студенту"
SUBMITTED_ATTEMPT_MESSAGE = "Студент уже сдал попытку: отменить назначение нельзя"


@dataclass(frozen=True, slots=True)
class StudentAssignment:
    """Назначение глазами студента: вместе с попыткой, если она уже начата."""

    assignment: Assignment
    result: Result | None
    max_score: float


class AssignmentService:
    """Выдача теста студентам: одна попытка на пару тест × студент."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def assign(self, teacher_id: str, test_id: str, student_ids: list[str]) -> list[Assignment]:
        """Назначение и есть переход в assigned: содержимое теста с этого момента неизменяемо."""
        test = await self._require_test(teacher_id, test_id)

        unique_ids = list(dict.fromkeys(student_ids))
        students = await self.uow.users.list_by_ids(unique_ids)
        self._require_students(unique_ids, students)
        if await self.uow.assignments.existing_student_ids(test.id, unique_ids):
            raise ConflictError(DUPLICATE_ASSIGNMENT_MESSAGE)

        assignments = [
            Assignment(test_id=test.id, student_id=student.id, student=student) for student in students
        ]
        try:
            await self.uow.assignments.create_batch(assignments)
            test.status = TestStatus.assigned
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось создать назначения") from error
        return assignments

    async def list_for_test(self, teacher_id: str, test_id: str) -> list[Assignment]:
        """Список доступен в любом статусе: история выдачи важнее состояния теста."""
        await self._require_test(teacher_id, test_id)
        return await self.uow.assignments.list_by_test(test_id)

    async def list_for_student(self, student_id: str) -> list[StudentAssignment]:
        """Назначения вместе с попытками: попытки читаются одним запросом на пачку."""
        assignments = await self.uow.assignments.list_by_student(student_id)
        results = await self.uow.results.list_by_assignment_ids([item.id for item in assignments])
        return [
            StudentAssignment(item, results.get(item.id), self._max_score(item))
            for item in assignments
        ]

    async def cancel(self, teacher_id: str, assignment_id: str) -> None:
        assignment = await self.uow.assignments.get_with_owner(assignment_id, teacher_id)
        if assignment is None:
            raise NotFoundError("Назначение не найдено")
        result = await self.uow.results.get_by_assignment(assignment.id)
        if result is not None and result.status is not ResultStatus.in_progress:
            raise ConflictError(SUBMITTED_ATTEMPT_MESSAGE)

        test = assignment.test
        try:
            await self.uow.assignments.delete(assignment)
            if not await self.uow.assignments.has_for_test(test.id):
                # Назначений не осталось: тест снова черновик и снова редактируется.
                test.status = TestStatus.draft
            await self.uow.commit()
        except Exception as error:
            await self.uow.rollback()
            raise PersistenceError("Не удалось отменить назначение") from error

    async def _require_test(self, teacher_id: str, test_id: str) -> Test:
        test = await self.uow.tests.get_by_id_and_teacher(test_id, teacher_id)
        if test is None:
            raise NotFoundError("Тест не найден")
        return test

    @staticmethod
    def _max_score(assignment: Assignment) -> float:
        """Сумма баллов теста: вопросы уже загружены вместе с назначением."""
        return sum((question.points for question in assignment.test.questions), 0.0)

    @staticmethod
    def _require_students(unique_ids: list[str], students: list[User]) -> None:
        if len(students) != len(unique_ids):
            raise AssignmentValidationError(UNKNOWN_STUDENT_MESSAGE)
        if any(student.role is not UserRole.student for student in students):
            raise AssignmentValidationError(NOT_STUDENT_MESSAGE)
