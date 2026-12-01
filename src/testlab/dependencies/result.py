"""Провайдер сервиса прохождения теста."""

from fastapi import Depends

from testlab.dependencies.llm import get_check_client
from testlab.dependencies.uow import get_uow
from testlab.llm.client import AnswerChecker
from testlab.repositories.uow import UnitOfWork
from testlab.services.result import ResultService


def get_result_service(
    uow: UnitOfWork = Depends(get_uow),
    checker: AnswerChecker = Depends(get_check_client),
) -> ResultService:
    return ResultService(uow, checker)
