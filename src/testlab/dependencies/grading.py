"""Провайдер сервиса проверки попыток преподавателем."""

from fastapi import Depends

from testlab.dependencies.llm import get_check_client
from testlab.dependencies.uow import get_uow
from testlab.llm.client import AnswerChecker
from testlab.repositories.uow import UnitOfWork
from testlab.services.grading import GradingService


def get_grading_service(
    uow: UnitOfWork = Depends(get_uow),
    checker: AnswerChecker = Depends(get_check_client),
) -> GradingService:
    return GradingService(uow, checker)
