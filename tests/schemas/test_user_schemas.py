"""Схемы списка пользователей: фильтр по роли и границы пагинации."""

import pytest
from pydantic import ValidationError

from testlab.models.enums import UserRole
from testlab.schemas.user import UserListOut, UserListQuery, UserSummaryOut


def test_query_defaults():
    query = UserListQuery()

    assert query.role is None
    assert query.limit == 20
    assert query.offset == 0


def test_query_accepts_role():
    assert UserListQuery(role="student").role is UserRole.student


def test_unknown_role_is_rejected():
    with pytest.raises(ValidationError):
        UserListQuery.model_validate({"role": "admin"})


@pytest.mark.parametrize("field", [{"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_pagination_bounds_are_rejected(field):
    with pytest.raises(ValidationError):
        UserListQuery.model_validate(field)


def test_summary_does_not_expose_password_hash():
    summary = UserSummaryOut.model_validate(
        {"id": "2b6e2c1e-0000-4000-8000-000000000000", "username": "bob", "full_name": "Боб", "role": "student"}
    )

    assert set(summary.model_dump()) == {"id", "username", "full_name", "role"}


def test_list_out_defaults_to_empty():
    assert UserListOut(total=0).items == []
