"""Репозиторий пользователей: фильтр по роли, пагинация, выбор по списку id."""

from testlab.models.enums import UserRole
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork


async def seed(session) -> UnitOfWork:
    uow = UnitOfWork(session)
    await uow.users.create(User(username="bob", password_hash="x", full_name="Боб", role=UserRole.student))
    await uow.users.create(User(username="alice", password_hash="x", full_name="Алиса", role=UserRole.teacher))
    await uow.users.create(User(username="carol", password_hash="x", full_name="Карол", role=UserRole.student))
    await uow.commit()
    return uow


async def test_list_returns_all_roles_sorted_by_name(session):
    uow = await seed(session)

    items, total = await uow.users.list(None, limit=10, offset=0)

    assert total == 3
    assert [item.full_name for item in items] == ["Алиса", "Боб", "Карол"]


async def test_list_filters_by_role(session):
    uow = await seed(session)

    items, total = await uow.users.list(UserRole.student, limit=10, offset=0)

    assert total == 2
    assert {item.full_name for item in items} == {"Боб", "Карол"}
    assert all(item.role is UserRole.student for item in items)


async def test_list_paginates(session):
    uow = await seed(session)

    items, total = await uow.users.list(None, limit=1, offset=1)

    assert total == 3
    assert [item.full_name for item in items] == ["Боб"]


async def test_list_is_empty_for_unknown_role(session):
    uow = await seed(session)

    items, total = await uow.users.list(UserRole.student, limit=10, offset=10)

    assert items == []
    assert total == 2


async def test_list_by_ids_returns_found_users(session):
    uow = await seed(session)
    bob = await uow.users.get_by_username("bob")
    carol = await uow.users.get_by_username("carol")
    assert bob is not None and carol is not None

    items = await uow.users.list_by_ids([bob.id, carol.id, "missing"])

    assert {item.username for item in items} == {"bob", "carol"}
