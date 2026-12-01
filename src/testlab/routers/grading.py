"""Маршруты проверки попыток преподавателем: список, просмотр, оценка ответа и итог."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from testlab.dependencies.auth import CurrentTeacher
from testlab.dependencies.grading import get_grading_service
from testlab.schemas.grading import (
    AnswerGradeRequest,
    ResultListOut,
    ResultListQuery,
    ResultReviewOut,
    ReviewItemOut,
    TeacherAnswerOut,
    TeacherResultOut,
)
from testlab.schemas.test import QuestionOut
from testlab.schemas.user import UserSummaryOut
from testlab.services.grading import AttemptReview, GradingService

results_review_router = APIRouter(prefix="/results", tags=["grading"])
answers_review_router = APIRouter(prefix="/answers", tags=["grading"])


@results_review_router.get("", response_model=ResultListOut)
async def list_attempts(
    query: Annotated[ResultListQuery, Query()],
    service: Annotated[GradingService, Depends(get_grading_service)],
    user: CurrentTeacher,
) -> ResultListOut:
    items, total = await service.list_for_teacher(
        user.id,
        str(query.test_id) if query.test_id is not None else None,
        str(query.assignment_id) if query.assignment_id is not None else None,
        query.status,
        query.limit,
        query.offset,
    )
    return ResultListOut(items=[_teacher_result_out(item) for item in items], total=total)


@results_review_router.get("/{result_id}/answers", response_model=ResultReviewOut)
async def review_attempt(
    result_id: UUID,
    service: Annotated[GradingService, Depends(get_grading_service)],
    user: CurrentTeacher,
) -> ResultReviewOut:
    return _review_out(await service.review(user.id, str(result_id)))


@answers_review_router.patch("/{answer_id}", response_model=TeacherAnswerOut)
async def grade_answer(
    answer_id: UUID,
    payload: AnswerGradeRequest,
    service: Annotated[GradingService, Depends(get_grading_service)],
    user: CurrentTeacher,
) -> TeacherAnswerOut:
    answer = await service.grade_answer(
        user.id,
        str(answer_id),
        teacher_score=payload.teacher_score,
        teacher_comment=payload.teacher_comment,
    )
    return _answer_out(answer)


@results_review_router.post("/{result_id}/grade", response_model=TeacherResultOut)
async def grade_attempt(
    result_id: UUID,
    service: Annotated[GradingService, Depends(get_grading_service)],
    user: CurrentTeacher,
) -> TeacherResultOut:
    return _teacher_result_out(await service.grade(user.id, str(result_id)))


@answers_review_router.post("/{answer_id}/llm-check", response_model=TeacherAnswerOut)
async def recheck_answer(
    answer_id: UUID,
    service: Annotated[GradingService, Depends(get_grading_service)],
    user: CurrentTeacher,
) -> TeacherAnswerOut:
    return _answer_out(await service.recheck_answer(user.id, str(answer_id)))


def _teacher_result_out(result) -> TeacherResultOut:
    return TeacherResultOut(
        id=result.id,
        assignment_id=result.assignment_id,
        test_id=result.assignment.test_id,
        status=result.status,
        auto_score=result.auto_score,
        final_score=result.final_score,
        test_title=result.assignment.test.title,
        student=UserSummaryOut.model_validate(result.assignment.student),
        graded_at=result.graded_at,
        created_at=result.created_at,
    )


def _review_out(review: AttemptReview) -> ResultReviewOut:
    base = _teacher_result_out(review.result)
    return ResultReviewOut(
        **base.model_dump(),
        items=[
            ReviewItemOut(
                question=QuestionOut.model_validate(question),
                answer=_answer_out(answer) if answer is not None else None,
            )
            for question, answer in review.items
        ],
    )


def _answer_out(answer) -> TeacherAnswerOut:
    return TeacherAnswerOut(
        id=answer.id,
        question_id=answer.question_id,
        selected_option_id=answer.selected_option_id,
        answer_text=answer.answer_text,
        is_correct_auto=answer.is_correct_auto,
        llm_score=answer.llm_score,
        llm_feedback=answer.llm_feedback,
        teacher_score=answer.teacher_score,
        teacher_comment=answer.teacher_comment,
    )
