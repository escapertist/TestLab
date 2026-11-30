"""Маршруты вопросов: добавление в тест, правка и удаление вопроса."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from testlab.dependencies.auth import CurrentTeacher
from testlab.dependencies.question import get_question_service
from testlab.schemas.test import (
    QuestionCreateRequest,
    QuestionDeletedOut,
    QuestionOptionInput,
    QuestionOut,
    QuestionUpdateRequest,
)
from testlab.services.question import OptionInput, QuestionService

test_questions_router = APIRouter(prefix="/tests", tags=["questions"])
questions_router = APIRouter(prefix="/questions", tags=["questions"])


def _to_options(options: list[QuestionOptionInput] | None) -> list[OptionInput] | None:
    if options is None:
        return None
    return [OptionInput(text=option.text, is_correct=option.is_correct) for option in options]


@test_questions_router.post(
    "/{test_id}/questions",
    response_model=QuestionOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_question(
    test_id: UUID,
    payload: QuestionCreateRequest,
    service: Annotated[QuestionService, Depends(get_question_service)],
    user: CurrentTeacher,
) -> QuestionOut:
    question = await service.add_question(
        user.id,
        str(test_id),
        question_type=payload.type,
        text=payload.text,
        options=_to_options(payload.options),
        reference_answer=payload.reference_answer,
    )
    return QuestionOut.model_validate(question)


@questions_router.patch("/{question_id}", response_model=QuestionOut)
async def update_question(
    question_id: UUID,
    payload: QuestionUpdateRequest,
    service: Annotated[QuestionService, Depends(get_question_service)],
    user: CurrentTeacher,
) -> QuestionOut:
    question = await service.update_question(
        user.id,
        str(question_id),
        text=payload.text,
        options=_to_options(payload.options),
        reference_answer=payload.reference_answer,
    )
    return QuestionOut.model_validate(question)


@questions_router.delete("/{question_id}", response_model=QuestionDeletedOut)
async def delete_question(
    question_id: UUID,
    service: Annotated[QuestionService, Depends(get_question_service)],
    user: CurrentTeacher,
    cascade: Annotated[bool, Query(description="Удалить тест, если вопрос последний")] = False,
) -> QuestionDeletedOut:
    test_deleted = await service.delete_question(user.id, str(question_id), cascade)
    return QuestionDeletedOut(test_deleted=test_deleted)
