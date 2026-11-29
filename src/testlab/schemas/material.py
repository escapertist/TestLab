"""Схемы учебных материалов."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from testlab.schemas.common import UtcDatetime
from testlab.schemas.test import TestOut


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    filename: str
    is_uploaded: bool
    created_at: UtcDatetime


class MaterialDetailOut(MaterialOut):
    test: TestOut | None = None


class MaterialListOut(BaseModel):
    items: list[MaterialOut] = Field(default_factory=list)
    total: int
