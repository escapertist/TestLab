"""Создание теста по материалу как отдельное действие."""

from pathlib import Path
from uuid import uuid4

import pytest

from testlab.errors import LLMError
from tests.helpers import create_test, upload_material


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: "текст материала")
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "текст материала")


async def upload(client, teacher) -> str:
    response = await upload_material(client, teacher["headers"])
    assert response.status_code == 201, response.text
    return response.json()["id"]


async def test_creates_test_for_material(client, teacher):
    material_id = await upload(client, teacher)
    before = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert before.json()["test"] is None

    response = await create_test(client, teacher["headers"], material_id)

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "draft"
    assert len(body["questions"]) == 7
    assert len(body["questions"][0]["options"]) == 4
    assert body["questions"][-1]["reference_answer"] == "Эталон"
    assert body["generation_params"]["closed_count"] == 5
    assert body["generation_params"]["open_count"] == 2
    assert body["generation_params"]["options_count"] == 4

    after = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert after.json()["test"]["id"] == body["id"]


async def test_custom_composition(client, teacher):
    material_id = await upload(client, teacher)

    response = await create_test(
        client,
        teacher["headers"],
        material_id,
        closed_count=3,
        open_count=1,
        options_count=3,
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert len(body["questions"]) == 4
    assert len(body["questions"][0]["options"]) == 3
    assert body["generation_params"]["closed_count"] == 3
    assert body["generation_params"]["open_count"] == 1
    assert body["generation_params"]["options_count"] == 3


@pytest.mark.parametrize(
    "fields",
    [
        {"closed_count": 15, "open_count": 10},
        {"closed_count": 0, "open_count": 0},
        {"options_count": 1},
    ],
)
async def test_invalid_composition(client, teacher, fields):
    material_id = await upload(client, teacher)

    response = await create_test(client, teacher["headers"], material_id, **fields)

    assert response.status_code == 422


async def test_title_from_body(client, teacher):
    material_id = await upload(client, teacher)

    response = await create_test(client, teacher["headers"], material_id, title="Итоговый тест")

    assert response.status_code == 201
    assert response.json()["title"] == "Итоговый тест"


async def test_second_call_creates_another_test(client, teacher):
    material_id = await upload(client, teacher)
    first = await create_test(client, teacher["headers"], material_id)

    response = await create_test(client, teacher["headers"], material_id)

    assert response.status_code == 201, response.text
    assert response.json()["id"] != first.json()["id"]
    detail = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert detail.json()["test"]["id"] == response.json()["id"]


async def test_foreign_material_is_not_found(client, teacher, other_teacher):
    material_id = await upload(client, teacher)

    response = await create_test(client, other_teacher["headers"], material_id)

    assert response.status_code == 404


async def test_unknown_material_is_not_found(client, teacher):
    response = await create_test(client, teacher["headers"], str(uuid4()))

    assert response.status_code == 404


async def test_llm_error_leaves_material_without_test(client, teacher, fake_llm):
    material_id = await upload(client, teacher)
    fake_llm.error = LLMError("GigaChat недоступен")

    response = await create_test(client, teacher["headers"], material_id)

    assert response.status_code == 502
    assert response.json()["detail"] == "GigaChat недоступен"
    detail = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert detail.json()["test"] is None
    file_response = await client.get(f"/materials/{material_id}/file", headers=teacher["headers"])
    assert file_response.status_code == 200


async def test_missing_file_on_disk(client, teacher, uploads_dir):
    material_id = await upload(client, teacher)
    for path in Path(uploads_dir).iterdir():
        path.unlink()

    response = await create_test(client, teacher["headers"], material_id)

    assert response.status_code == 404


async def test_student_forbidden(client, teacher, student):
    material_id = await upload(client, teacher)

    response = await create_test(client, student["headers"], material_id)

    assert response.status_code == 403


async def test_requires_token(client, teacher):
    material_id = await upload(client, teacher)

    response = await create_test(client, {}, material_id)

    assert response.status_code == 401
