"""Служебный маршрут проверки работоспособности."""

from typing import Annotated

from fastapi import APIRouter, Depends

from testlab.dependencies.health import get_health_service
from testlab.schemas.health import HealthOut
from testlab.services.health import HealthService

router = APIRouter(tags=["service"])


@router.get("/health", response_model=HealthOut)
async def health(
    service: Annotated[HealthService, Depends(get_health_service)],
) -> HealthOut:
    await service.check()
    return HealthOut()
