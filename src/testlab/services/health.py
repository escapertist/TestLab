"""Проверка работоспособности сервиса."""

from testlab.repositories.uow import UnitOfWork


class HealthService:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def check(self) -> None:
        """Бросает ServiceUnavailableError, если БД не отвечает."""
        await self.uow.health.ping()
