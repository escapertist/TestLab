"""Провайдер сервиса прохождения теста."""

from fastapi import Depends

from testlab.dependencies.uow import get_uow
from testlab.repositories.uow import UnitOfWork
from testlab.services.result import ResultService


def get_result_service(uow: UnitOfWork = Depends(get_uow)) -> ResultService:
    return ResultService(uow)
