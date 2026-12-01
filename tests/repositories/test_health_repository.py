"""Проверка БД: успешный пинг и отображение сбоя в доменную ошибку."""

import pytest
from sqlalchemy.exc import SQLAlchemyError

from testlab.errors import ServiceUnavailableError
from testlab.repositories.health import DATABASE_UNAVAILABLE_MESSAGE, HealthRepository
from testlab.repositories.uow import UnitOfWork


class BrokenSession:
    """Сессия, у которой БД недоступна."""

    async def execute(self, *args, **kwargs):
        raise SQLAlchemyError("connection refused")


async def test_ping_succeeds_on_working_database(session):
    await HealthRepository(session).ping()


async def test_ping_maps_database_failure_without_driver_details():
    with pytest.raises(ServiceUnavailableError, match=DATABASE_UNAVAILABLE_MESSAGE) as error:
        await HealthRepository(BrokenSession()).ping()

    assert "connection refused" not in str(error.value)


async def test_uow_exposes_health_repository(session):
    assert isinstance(UnitOfWork(session).health, HealthRepository)
