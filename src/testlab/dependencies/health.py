"""Провайдер сервиса проверки работоспособности."""

from fastapi import Depends

from testlab.dependencies.uow import get_uow
from testlab.repositories.uow import UnitOfWork
from testlab.services.health import HealthService


def get_health_service(uow: UnitOfWork = Depends(get_uow)) -> HealthService:
    return HealthService(uow)
