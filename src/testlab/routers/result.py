"""Маршруты прохождения теста: начало попытки, её чтение, ответы и сдача."""

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from testlab.dependencies.auth import CurrentStudent
from testlab.dependencies.result import get_result_service
from testlab.schemas.result import (
    AnswerSaveRequest,
    AttemptAnswerOut,
    AttemptAnswerResultOut,
    AttemptQuestionOut,
    ResultDetailOut,
    ResultOut,
)
from testlab.services.result import AnswerGrade, AttemptDetail, ResultService

assignment_attempt_router = APIRouter(prefix="/assignments", tags=["attempts"])
results_router = APIRouter(prefix="/results", tags=["attempts"])


@assignment_attempt_router.post("/{assignment_id}/start", response_model=ResultOut)
async def start_attempt(
    assignment_id: UUID,
    response: Response,
    service: Annotated[ResultService, Depends(get_result_service)],
    user: CurrentStudent,
) -> ResultOut:
    started = await service.start(user.id, str(assignment_id))
    response.status_code = status.HTTP_201_CREATED if started.created else status.HTTP_200_OK
    return _result_out(started.result, started.result.assignment.test_id)


@results_router.get("/{result_id}", response_model=ResultDetailOut)
async def get_attempt(
    result_id: UUID,
    service: Annotated[ResultService, Depends(get_result_service)],
    user: CurrentStudent,
) -> ResultDetailOut:
    return _detail_out(await service.get(user.id, str(result_id)))


@results_router.put("/{result_id}/answers/{question_id}", response_model=AttemptAnswerOut)
async def save_answer(
    result_id: UUID,
    question_id: UUID,
    payload: AnswerSaveRequest,
    service: Annotated[ResultService, Depends(get_result_service)],
    user: CurrentStudent,
) -> AttemptAnswerOut:
    answer = await service.save_answer(
        user.id,
        str(result_id),
        str(question_id),
        selected_option_id=str(payload.selected_option_id) if payload.selected_option_id else None,
        answer_text=payload.answer_text,
    )
    return AttemptAnswerOut(
        question_id=UUID(answer.question_id),
        selected_option_id=UUID(answer.selected_option_id) if answer.selected_option_id is not None else None,
        answer_text=answer.answer_text,
    )


@results_router.post("/{result_id}/submit", response_model=ResultOut)
async def submit_attempt(
    result_id: UUID,
    service: Annotated[ResultService, Depends(get_result_service)],
    user: CurrentStudent,
) -> ResultOut:
    detail = await service.submit(user.id, str(result_id))
    return _result_out(detail.result, detail.test.id)


# Роутеры не импортируют модели (контракт tests/test_imports.py), поэтому строки попытки и
# ответа приходят без имени типа — как и в `model_validate`, который принимает произвольный объект.
def _result_out(result: Any, test_id: str) -> ResultOut:
    return ResultOut(
        id=result.id,
        assignment_id=result.assignment_id,
        test_id=UUID(test_id),
        status=result.status,
        auto_score=result.auto_score,
        final_score=result.final_score,
    )


def _answer_out(answer: Any, grade: AnswerGrade | None) -> AttemptAnswerResultOut:
    """Балл и комментарий приходят только для проверенной попытки."""
    return AttemptAnswerResultOut(
        question_id=answer.question_id,
        selected_option_id=answer.selected_option_id,
        answer_text=answer.answer_text,
        score=grade.score if grade is not None else None,
        teacher_comment=grade.comment if grade is not None else None,
    )


def _detail_out(detail: AttemptDetail) -> ResultDetailOut:
    return ResultDetailOut(
        id=UUID(detail.result.id),
        assignment_id=UUID(detail.result.assignment_id),
        test_id=UUID(detail.test.id),
        status=detail.result.status,
        auto_score=detail.result.auto_score,
        final_score=detail.result.final_score,
        test_title=detail.test.title,
        questions=[AttemptQuestionOut.model_validate(question) for question in detail.test.questions],
        answers=[
            _answer_out(answer, detail.answer_grades.get(answer.question_id))
            for answer in detail.answers
        ],
    )
