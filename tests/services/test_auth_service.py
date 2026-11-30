"""Проверка роли в auth-сервисе: teacher и student — симметричные ветки."""

import pytest

from testlab.errors import PermissionDeniedError
from testlab.models.enums import UserRole
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.auth import AuthService


def make_service(session) -> AuthService:
    return AuthService(UnitOfWork(session))


def make_user(role: UserRole) -> User:
    return User(username=f"user-{role}", password_hash="x", full_name="Пользователь", role=role)


def test_student_passes_student_check(session):
    student = make_user(UserRole.student)

    assert make_service(session).require_student(student) is student


def test_teacher_is_rejected_by_student_check(session):
    with pytest.raises(PermissionDeniedError, match="только студенту"):
        make_service(session).require_student(make_user(UserRole.teacher))


def test_teacher_passes_teacher_check(session):
    teacher = make_user(UserRole.teacher)

    assert make_service(session).require_teacher(teacher) is teacher


def test_student_is_rejected_by_teacher_check(session):
    with pytest.raises(PermissionDeniedError, match="только преподавателю"):
        make_service(session).require_teacher(make_user(UserRole.student))
