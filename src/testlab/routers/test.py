"""Маршруты тестов: создание по материалу и управление тестом."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from testlab.dependencies.auth import CurrentTeacher
from testlab.dependencies.test import get_test_service
from testlab.schemas.test import (
    TestCreateRequest,
    TestListOut,
    TestListQuery,
    TestOut,
    TestSummaryOut,
    TestUpdateRequest,
)
from testlab.services.test import TestService

router = APIRouter(prefix="/materials", tags=["tests"])
tests_router = APIRouter(prefix="/tests", tags=["tests"])


@router.post("/{material_id}/tests", response_model=TestOut, status_code=status.HTTP_201_CREATED)
async def create_test(
    material_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
    payload: TestCreateRequest | None = None,
) -> TestOut:
    request = payload if payload is not None else TestCreateRequest()
    test = await service.generate_for_material(
        user.id,
        str(material_id),
        request.title,
        closed_count=request.closed_count,
        open_count=request.open_count,
        options_count=request.options_count,
    )
    return TestOut.model_validate(test)


@tests_router.get("", response_model=TestListOut)
async def list_tests(
    query: Annotated[TestListQuery, Query()],
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestListOut:
    items, total = await service.list_tests(
        user.id,
        str(query.material_id) if query.material_id is not None else None,
        query.status,
        query.limit,
        query.offset,
    )
    return TestListOut(items=[TestSummaryOut.model_validate(item) for item in items], total=total)


@tests_router.get("/{test_id}", response_model=TestOut)
async def get_test(
    test_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestOut:
    return TestOut.model_validate(await service.get_test(user.id, str(test_id)))


@tests_router.patch("/{test_id}", response_model=TestOut)
async def update_test(
    test_id: UUID,
    payload: TestUpdateRequest,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestOut:
    return TestOut.model_validate(await service.update_title(user.id, str(test_id), payload.title))


@tests_router.post("/{test_id}/publish", response_model=TestOut)
async def publish_test(
    test_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestOut:
    return TestOut.model_validate(await service.publish(user.id, str(test_id)))


@tests_router.post("/{test_id}/archive", response_model=TestOut)
async def archive_test(
    test_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestOut:
    return TestOut.model_validate(await service.archive(user.id, str(test_id)))


@tests_router.post("/{test_id}/restore", response_model=TestOut)
async def restore_test(
    test_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> TestOut:
    return TestOut.model_validate(await service.restore(user.id, str(test_id)))


@tests_router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_test(
    test_id: UUID,
    service: Annotated[TestService, Depends(get_test_service)],
    user: CurrentTeacher,
) -> Response:
    await service.delete_test(user.id, str(test_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
