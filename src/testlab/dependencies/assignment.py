"""Провайдер сервиса назначений."""

from fastapi import Depends

from testlab.dependencies.uow import get_uow
from testlab.repositories.uow import UnitOfWork
from testlab.services.assignment import AssignmentService


def get_assignment_service(uow: UnitOfWork = Depends(get_uow)) -> AssignmentService:
    return AssignmentService(uow)
