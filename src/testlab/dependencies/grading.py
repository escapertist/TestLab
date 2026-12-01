"""Провайдер сервиса проверки попыток преподавателем."""

from fastapi import Depends

from testlab.dependencies.uow import get_uow
from testlab.repositories.uow import UnitOfWork
from testlab.services.grading import GradingService


def get_grading_service(uow: UnitOfWork = Depends(get_uow)) -> GradingService:
    return GradingService(uow)
