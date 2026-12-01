"""Служебная проверка: 200 без токена и 503 при недоступной БД."""

from testlab.dependencies.health import get_health_service
from testlab.errors import ServiceUnavailableError


async def test_health_is_ok_without_token(client):
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_health_ignores_arbitrary_token(client):
    response = await client.get("/health", headers={"Authorization": "Bearer arbitrary"})

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_health_reports_unavailable_database(app, client):
    class BrokenHealthService:
        async def check(self) -> None:
            raise ServiceUnavailableError("База данных недоступна")

    app.dependency_overrides[get_health_service] = lambda: BrokenHealthService()

    response = await client.get("/health")

    assert response.status_code == 503
    assert response.json() == {"detail": "База данных недоступна"}
