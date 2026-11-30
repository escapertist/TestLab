"""Репозиторий пользователей."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from testlab.errors import UserAlreadyExistsError
from testlab.models.enums import UserRole
from testlab.models.user import User

DUPLICATE_USERNAME_MESSAGE = "Пользователь с таким username уже существует"


class UserRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_username(self, username: str) -> User | None:
        result = await self.session.execute(select(User).where(User.username == username))
        return result.scalar_one_or_none()

    async def get_by_id(self, user_id: str) -> User | None:
        return await self.session.get(User, user_id)

    async def list_by_ids(self, user_ids: list[str]) -> list[User]:
        result = await self.session.execute(select(User).where(User.id.in_(user_ids)))
        return list(result.scalars().all())

    async def list(self, role: UserRole | None, limit: int, offset: int) -> tuple[list[User], int]:
        """Постраничный список: сортировка по имени удобнее для выбора студента."""
        conditions = [] if role is None else [User.role == role]
        total = await self.session.scalar(select(func.count()).select_from(User).where(*conditions))
        result = await self.session.execute(
            select(User)
            .where(*conditions)
            .order_by(User.full_name.asc(), User.id.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all()), int(total or 0)

    async def create(self, user: User) -> User:
        self.session.add(user)
        try:
            await self.session.flush()
        except IntegrityError as error:
            # Уникальный индекс срабатывает раньше проверки в сервисе.
            raise UserAlreadyExistsError(DUPLICATE_USERNAME_MESSAGE) from error
        return user
