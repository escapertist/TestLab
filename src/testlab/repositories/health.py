"""Репозиторий проверки доступности базы данных."""

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from testlab.errors import ServiceUnavailableError

DATABASE_UNAVAILABLE_MESSAGE = "База данных недоступна"


class HealthRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def ping(self) -> None:
        """Один дешёвый запрос: любая ошибка SQL означает недоступную БД."""
        try:
            await self.session.execute(select(1))
        except SQLAlchemyError as error:
            # Текст драйвера не пробрасываем: он может содержать строку подключения.
            raise ServiceUnavailableError(DATABASE_UNAVAILABLE_MESSAGE) from error
