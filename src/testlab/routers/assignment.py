"""Маршруты назначений: выдача теста, списки обеих ролей, отмена."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from testlab.dependencies.assignment import get_assignment_service
from testlab.dependencies.auth import CurrentStudent, CurrentTeacher
from testlab.schemas.assignment import (
    AssignmentCreateRequest,
    AssignmentListOut,
    AssignmentOut,
    MyAssignmentListOut,
    MyAssignmentOut,
)
from testlab.services.assignment import AssignmentService

test_assignments_router = APIRouter(prefix="/tests", tags=["assignments"])
assignments_router = APIRouter(prefix="/assignments", tags=["assignments"])


@test_assignments_router.post(
    "/{test_id}/assignments",
    response_model=AssignmentListOut,
    status_code=status.HTTP_201_CREATED,
)
async def assign_test(
    test_id: UUID,
    payload: AssignmentCreateRequest,
    service: Annotated[AssignmentService, Depends(get_assignment_service)],
    user: CurrentTeacher,
) -> AssignmentListOut:
    items = await service.assign(user.id, str(test_id), [str(student_id) for student_id in payload.student_ids])
    return AssignmentListOut(items=[AssignmentOut.model_validate(item) for item in items], total=len(items))


@test_assignments_router.get("/{test_id}/assignments", response_model=AssignmentListOut)
async def list_test_assignments(
    test_id: UUID,
    service: Annotated[AssignmentService, Depends(get_assignment_service)],
    user: CurrentTeacher,
) -> AssignmentListOut:
    items = await service.list_for_test(user.id, str(test_id))
    return AssignmentListOut(items=[AssignmentOut.model_validate(item) for item in items], total=len(items))


@assignments_router.get("/my", response_model=MyAssignmentListOut)
async def list_my_assignments(
    service: Annotated[AssignmentService, Depends(get_assignment_service)],
    user: CurrentStudent,
) -> MyAssignmentListOut:
    items = await service.list_for_student(user.id)
    return MyAssignmentListOut(
        items=[
            MyAssignmentOut(
                id=UUID(item.assignment.id),
                test_id=UUID(item.assignment.test_id),
                test_title=item.assignment.test.title,
                created_at=item.assignment.created_at,
                result_id=UUID(item.result.id) if item.result is not None else None,
                result_status=item.result.status if item.result is not None else None,
                final_score=item.result.final_score if item.result is not None else None,
                max_score=item.max_score,
            )
            for item in items
        ],
        total=len(items),
    )


@assignments_router.delete("/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_assignment(
    assignment_id: UUID,
    service: Annotated[AssignmentService, Depends(get_assignment_service)],
    user: CurrentTeacher,
) -> Response:
    await service.cancel(user.id, str(assignment_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
