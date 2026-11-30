"""Провайдер сервиса вопросов."""

from fastapi import Depends

from testlab.dependencies.uow import get_uow
from testlab.repositories.uow import UnitOfWork
from testlab.services.question import QuestionService


def get_question_service(uow: UnitOfWork = Depends(get_uow)) -> QuestionService:
    return QuestionService(uow)
