"""Сервис проверки: вызов доходит до репозитория, ошибка не глотается."""

import pytest

from testlab.errors import ServiceUnavailableError
from testlab.services.health import HealthService


class RecordingHealth:
    def __init__(self) -> None:
        self.calls = 0

    async def ping(self) -> None:
        self.calls += 1


class FailingHealth:
    async def ping(self) -> None:
        raise ServiceUnavailableError("База данных недоступна")


class StubUow:
    def __init__(self, health) -> None:
        self.health = health


async def test_check_pings_repository():
    health = RecordingHealth()

    await HealthService(StubUow(health)).check()

    assert health.calls == 1


async def test_check_propagates_failure():
    with pytest.raises(ServiceUnavailableError, match="База данных недоступна"):
        await HealthService(StubUow(FailingHealth())).check()
