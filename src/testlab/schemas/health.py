"""Схема служебной проверки работоспособности."""

from pydantic import BaseModel


class HealthOut(BaseModel):
    status: str = "ok"
