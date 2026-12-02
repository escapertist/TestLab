"""Эндпоинты /tests: список, карточка, изменение, назначение и удаление."""

from uuid import uuid4

import pytest

from tests.helpers import assign_test, create_test, upload_material


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: "текст материала")
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "текст материала")


async def make_material(client, teacher) -> str:
    response = await upload_material(client, teacher["headers"])
    assert response.status_code == 201, response.text
    return response.json()["id"]


async def make_test(client, teacher, material_id: str | None = None, **fields) -> dict:
    if material_id is None:
        material_id = await make_material(client, teacher)
    response = await create_test(client, teacher["headers"], material_id, **fields)
    assert response.status_code == 201, response.text
    return response.json()


async def make_assigned(client, teacher, student, material_id: str | None = None) -> dict:
    test = await make_test(client, teacher, material_id)
    response = await assign_test(client, teacher["headers"], test["id"], [student["id"]])
    assert response.status_code == 201, response.text
    return test


async def test_list_returns_own_tests(client, teacher):
    material_id = await make_material(client, teacher)
    await make_test(client, teacher, material_id)
    await make_test(client, teacher, material_id)

    response = await client.get("/tests", headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2
    item = body["items"][0]
    assert set(item) == {"id", "material_id", "material_title", "title", "status", "created_at"}
    assert item["material_id"] == material_id
    assert item["material_title"] == "Лекция 1"
    assert item["created_at"].endswith("Z")


async def test_test_card_reports_material_title(client, teacher):
    material_id = await make_material(client, teacher)
    created = await make_test(client, teacher, material_id)

    response = await client.get(f"/tests/{created['id']}", headers=teacher["headers"])

    assert response.status_code == 200
    assert response.json()["material_title"] == "Лекция 1"


async def test_list_is_empty_without_tests(client, teacher):
    response = await client.get("/tests", headers=teacher["headers"])

    assert response.status_code == 200
    assert response.json() == {"items": [], "total": 0}


async def test_list_is_isolated_by_teacher(client, teacher, other_teacher):
    await make_test(client, teacher)

    response = await client.get("/tests", headers=other_teacher["headers"])

    assert response.json()["total"] == 0


async def test_list_paginates(client, teacher):
    material_id = await make_material(client, teacher)
    for _ in range(3):
        await make_test(client, teacher, material_id)

    response = await client.get("/tests?limit=2&offset=2", headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert len(body["items"]) == 1


async def test_list_filters_by_material(client, teacher):
    first = await make_material(client, teacher)
    second = await make_material(client, teacher)
    await make_test(client, teacher, first)
    second_test = await make_test(client, teacher, second)

    response = await client.get(f"/tests?material_id={second}", headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == second_test["id"]


async def test_list_filters_by_status(client, teacher, student):
    draft = await make_test(client, teacher)
    assigned = await make_assigned(client, teacher, student)

    response = await client.get("/tests?status=assigned", headers=teacher["headers"])

    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == assigned["id"]
    assert body["items"][0]["id"] != draft["id"]


async def test_list_combines_filters(client, teacher, student):
    material_id = await make_material(client, teacher)
    draft = await make_test(client, teacher, material_id)
    assigned = await make_assigned(client, teacher, student, material_id)

    response = await client.get(
        f"/tests?material_id={material_id}&status=draft", headers=teacher["headers"]
    )

    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == draft["id"]
    assert draft["id"] != assigned["id"]


@pytest.mark.parametrize(
    "query",
    ["limit=0", "limit=101", "offset=-1", "status=unknown", "status=published", "material_id=not-a-uuid"],
)
async def test_list_rejects_invalid_query(client, teacher, query):
    response = await client.get(f"/tests?{query}", headers=teacher["headers"])

    assert response.status_code == 422


async def test_list_requires_token(client):
    response = await client.get("/tests")

    assert response.status_code == 401


async def test_list_forbidden_for_student(client, student):
    response = await client.get("/tests", headers=student["headers"])

    assert response.status_code == 403


async def test_get_test_with_questions(client, teacher):
    test = await make_test(client, teacher)

    response = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == test["id"]
    assert body["material_id"] == test["material_id"]
    assert len(body["questions"]) == 7
    assert [question["order_index"] for question in body["questions"]] == [1, 2, 3, 4, 5, 6, 7]
    closed = body["questions"][0]
    assert closed["type"] == "closed"
    assert closed["reference_answer"] is None
    assert len(closed["options"]) == 4
    assert body["questions"][-1]["reference_answer"] == "Эталон"


async def test_get_foreign_test_is_not_found(client, teacher, other_teacher):
    test = await make_test(client, teacher)

    response = await client.get(f"/tests/{test['id']}", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_get_unknown_test_is_not_found(client, teacher):
    response = await client.get(f"/tests/{uuid4()}", headers=teacher["headers"])

    assert response.status_code == 404


async def test_patch_title_of_draft(client, teacher):
    test = await make_test(client, teacher)

    response = await client.patch(
        f"/tests/{test['id']}", json={"title": "Новое название"}, headers=teacher["headers"]
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Новое название"
    assert response.json()["status"] == "draft"


async def test_patch_title_of_assigned_conflicts(client, teacher, student):
    test = await make_test(client, teacher, title="Исходное")
    assigned = await assign_test(client, teacher["headers"], test["id"], [student["id"]])
    assert assigned.status_code == 201, assigned.text

    response = await client.patch(
        f"/tests/{test['id']}", json={"title": "Другое"}, headers=teacher["headers"]
    )

    assert response.status_code == 409
    assert "назначен" in response.json()["detail"]
    detail = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])
    assert detail.json()["title"] == "Исходное"


@pytest.mark.parametrize("body", [{"generation_params": {}}, {"title": ""}, {"title": "x" * 256}, {}])
async def test_patch_rejects_invalid_body(client, teacher, body):
    test = await make_test(client, teacher)

    response = await client.patch(f"/tests/{test['id']}", json=body, headers=teacher["headers"])

    assert response.status_code == 422


@pytest.mark.parametrize("path", ["publish", "archive", "restore"])
async def test_removed_lifecycle_routes_are_gone(client, teacher, path):
    test = await make_test(client, teacher)

    response = await client.post(f"/tests/{test['id']}/{path}", headers=teacher["headers"])

    assert response.status_code == 404


async def test_assignment_moves_test_to_assigned(client, teacher, student):
    test = await make_test(client, teacher)

    assigned = await assign_test(client, teacher["headers"], test["id"], [student["id"]])

    assert assigned.status_code == 201
    card = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])
    assert card.json()["status"] == "assigned"


async def test_cancelling_last_assignment_returns_draft(client, teacher, student):
    test = await make_assigned(client, teacher, student)
    listing = await client.get(f"/tests/{test['id']}/assignments", headers=teacher["headers"])
    assignment_id = listing.json()["items"][0]["id"]

    cancelled = await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])
    renamed = await client.patch(
        f"/tests/{test['id']}", json={"title": "После отмены"}, headers=teacher["headers"]
    )

    assert cancelled.status_code == 204
    assert renamed.status_code == 200
    assert renamed.json()["status"] == "draft"
    assert renamed.json()["title"] == "После отмены"


@pytest.mark.parametrize("make", ["draft", "assigned"])
async def test_delete_in_any_status(client, teacher, student, make):
    if make == "draft":
        test = await make_test(client, teacher)
    else:
        test = await make_assigned(client, teacher, student)

    response = await client.delete(f"/tests/{test['id']}", headers=teacher["headers"])

    assert response.status_code == 204
    assert response.content == b""
    assert (await client.get(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 404
    listing = await client.get("/tests", headers=teacher["headers"])
    assert test["id"] not in [item["id"] for item in listing.json()["items"]]


async def test_delete_keeps_material_and_allows_new_test(client, teacher):
    test = await make_test(client, teacher)

    assert (await client.delete(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 204

    material_id = test["material_id"]
    detail = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert detail.json()["test"] is None
    file_response = await client.get(f"/materials/{material_id}/file", headers=teacher["headers"])
    assert file_response.status_code == 200
    assert (await create_test(client, teacher["headers"], material_id)).status_code == 201


async def test_delete_foreign_test_is_not_found(client, teacher, other_teacher):
    test = await make_test(client, teacher)

    response = await client.delete(f"/tests/{test['id']}", headers=other_teacher["headers"])

    assert response.status_code == 404
    assert (await client.get(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 200


async def test_delete_twice_is_not_found(client, teacher):
    test = await make_test(client, teacher)
    assert (await client.delete(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 204

    response = await client.delete(f"/tests/{test['id']}", headers=teacher["headers"])

    assert response.status_code == 404


async def test_material_allows_several_tests(client, teacher):
    material_id = await make_material(client, teacher)

    first = await make_test(client, teacher, material_id)
    second = await make_test(client, teacher, material_id)

    assert first["id"] != second["id"]
    card = await client.get(f"/materials/{material_id}", headers=teacher["headers"])
    assert card.json()["test"]["id"] == second["id"]
    listing = await client.get(f"/tests?material_id={material_id}", headers=teacher["headers"])
    assert {item["id"] for item in listing.json()["items"]} == {first["id"], second["id"]}


async def test_actions_forbidden_for_student(client, teacher, student):
    test = await make_test(client, teacher)

    assert (await client.get(f"/tests/{test['id']}", headers=student["headers"])).status_code == 403
    assigned = await assign_test(client, student["headers"], test["id"], [student["id"]])
    assert assigned.status_code == 403
    assert (await client.delete(f"/tests/{test['id']}", headers=student["headers"])).status_code == 403


async def test_actions_require_token(client, teacher, student):
    test = await make_test(client, teacher)

    assert (await client.get(f"/tests/{test['id']}")).status_code == 401
    assert (
        await client.post(f"/tests/{test['id']}/assignments", json={"student_ids": [student["id"]]})
    ).status_code == 401
