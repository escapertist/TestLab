"""Схемы вопросов: форма запроса отвечает за 422, состав — за 400."""

import pytest
from pydantic import ValidationError

from testlab.models.enums import QuestionType
from testlab.schemas.test import QuestionCreateRequest, QuestionDeletedOut, QuestionUpdateRequest


def test_closed_question_create_is_valid():
    request = QuestionCreateRequest(
        type=QuestionType.closed,
        text="Что такое первичный ключ?",
        options=[
            {"text": "Уникальный идентификатор строки", "is_correct": True},
            {"text": "Индекс таблицы", "is_correct": False},
        ],
    )

    assert request.options is not None
    assert [option.is_correct for option in request.options] == [True, False]


def test_open_question_create_is_valid():
    request = QuestionCreateRequest(
        type=QuestionType.open,
        text="Объясните разницу между INNER и LEFT JOIN",
        reference_answer="INNER возвращает только совпадения",
    )

    assert request.options is None


def test_empty_question_text_is_rejected():
    with pytest.raises(ValidationError):
        QuestionCreateRequest(type=QuestionType.open, text="")


def test_create_without_type_is_rejected():
    with pytest.raises(ValidationError):
        QuestionCreateRequest.model_validate({"text": "Вопрос"})


def test_unknown_question_type_is_rejected():
    with pytest.raises(ValidationError):
        QuestionCreateRequest.model_validate({"type": "essay", "text": "Вопрос"})


def test_order_index_in_create_is_rejected():
    with pytest.raises(ValidationError):
        QuestionCreateRequest(
            type=QuestionType.open,
            text="Вопрос",
            reference_answer="Эталон",
            order_index=3,
        )


def test_option_without_text_is_rejected():
    with pytest.raises(ValidationError):
        QuestionCreateRequest(
            type=QuestionType.closed,
            text="Вопрос",
            options=[{"text": "", "is_correct": True}, {"text": "Б", "is_correct": False}],
        )


def test_minimal_update_passes():
    request = QuestionUpdateRequest(text="Новая формулировка")

    assert request.text == "Новая формулировка"


def test_empty_update_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({})


def test_update_with_null_text_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({"text": None})


def test_update_with_points_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({"text": "Вопрос", "points": 3})


def test_update_with_order_index_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({"order_index": 2})


def test_update_with_type_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({"type": "open"})


def test_update_with_unknown_field_is_rejected():
    with pytest.raises(ValidationError):
        QuestionUpdateRequest.model_validate({"text": "Вопрос", "expected": "x"})


def test_deleted_flag_is_required():
    assert QuestionDeletedOut(test_deleted=True).test_deleted is True
    with pytest.raises(ValidationError):
        QuestionDeletedOut()
