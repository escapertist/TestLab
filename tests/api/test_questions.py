"""Эндпоинты вопросов: добавление, правка, удаление, каскадное удаление теста."""

import pytest

from tests.helpers import create_test, upload_material


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: "текст материала")
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "текст материала")


async def make_test(client, teacher, **fields) -> dict:
    material = await upload_material(client, teacher["headers"])
    assert material.status_code == 201, material.text
    response = await create_test(client, teacher["headers"], material.json()["id"], **fields)
    assert response.status_code == 201, response.text
    return response.json()


def closed_payload(text: str = "Новый вопрос") -> dict:
    return {
        "type": "closed",
        "text": text,
        "options": [
            {"text": "Верный", "is_correct": True},
            {"text": "Неверный", "is_correct": False},
        ],
    }


def open_payload(text: str = "Объясните") -> dict:
    return {"type": "open", "text": text, "reference_answer": "Эталон"}


async def test_requires_token(client):
    response = await client.post(
        "/tests/2b6e2c1e-0000-4000-8000-000000000000/questions",
        json=closed_payload(),
    )

    assert response.status_code == 401


async def test_student_forbidden(client, teacher, student):
    test = await make_test(client, teacher)

    response = await client.post(
        f"/tests/{test['id']}/questions",
        json=closed_payload(),
        headers=student["headers"],
    )

    assert response.status_code == 403


async def test_foreign_question_not_found(client, teacher, other_teacher):
    test = await make_test(client, teacher)

    response = await client.patch(
        f"/questions/{test['questions'][0]['id']}",
        json={"text": "Чужая правка"},
        headers=other_teacher["headers"],
    )

    assert response.status_code == 404


async def test_adds_closed_question(client, teacher):
    test = await make_test(client, teacher)

    response = await client.post(
        f"/tests/{test['id']}/questions",
        json=closed_payload(),
        headers=teacher["headers"],
    )

    assert response.status_code == 201
    body = response.json()
    assert body["type"] == "closed"
    assert body["text"] == "Новый вопрос"
    assert body["points"] == 1.0
    assert body["order_index"] == len(test["questions"]) + 1
    assert body["reference_answer"] is None
    assert [option["is_correct"] for option in body["options"]] == [True, False]
    assert [option["order_index"] for option in body["options"]] == [1, 2]


async def test_added_question_is_last_in_card(client, teacher):
    test = await make_test(client, teacher)
    added = await client.post(f"/tests/{test['id']}/questions", json=open_payload(), headers=teacher["headers"])

    response = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])

    questions = response.json()["questions"]
    assert questions[-1]["id"] == added.json()["id"]


async def test_adds_open_question(client, teacher):
    test = await make_test(client, teacher)

    response = await client.post(f"/tests/{test['id']}/questions", json=open_payload(), headers=teacher["headers"])

    assert response.status_code == 201
    body = response.json()
    assert body["reference_answer"] == "Эталон"
    assert body["options"] == []


async def test_rejects_single_option(client, teacher):
    test = await make_test(client, teacher)
    payload = {
        "type": "closed",
        "text": "Вопрос",
        "options": [{"text": "Единственный", "is_correct": True}],
    }

    response = await client.post(f"/tests/{test['id']}/questions", json=payload, headers=teacher["headers"])

    assert response.status_code == 400
    assert "два варианта" in response.json()["detail"]


async def test_rejects_two_correct_options(client, teacher):
    test = await make_test(client, teacher)
    payload = {
        "type": "closed",
        "text": "Вопрос",
        "options": [
            {"text": "А", "is_correct": True},
            {"text": "Б", "is_correct": True},
        ],
    }

    response = await client.post(f"/tests/{test['id']}/questions", json=payload, headers=teacher["headers"])

    assert response.status_code == 400
    assert "ровно один" in response.json()["detail"]


async def test_rejects_empty_open_reference(client, teacher):
    test = await make_test(client, teacher)
    payload = {"type": "open", "text": "Объясните", "reference_answer": ""}

    response = await client.post(f"/tests/{test['id']}/questions", json=payload, headers=teacher["headers"])

    assert response.status_code == 400


async def test_rejects_question_over_limit(client, teacher):
    test = await make_test(client, teacher, closed_count=20, open_count=0)

    response = await client.post(f"/tests/{test['id']}/questions", json=open_payload(), headers=teacher["headers"])

    assert response.status_code == 400
    assert "20" in response.json()["detail"]


async def test_rejects_order_index_in_create(client, teacher):
    test = await make_test(client, teacher)
    payload = closed_payload() | {"order_index": 1}

    response = await client.post(f"/tests/{test['id']}/questions", json=payload, headers=teacher["headers"])

    assert response.status_code == 422


async def test_updates_question_text(client, teacher):
    test = await make_test(client, teacher)
    question_id = test["questions"][0]["id"]

    response = await client.patch(
        f"/questions/{question_id}",
        json={"text": "Новая формулировка"},
        headers=teacher["headers"],
    )

    assert response.status_code == 200
    assert response.json()["text"] == "Новая формулировка"
    assert response.json()["id"] == question_id
    assert response.json()["order_index"] == 1


async def test_replaces_options(client, teacher):
    test = await make_test(client, teacher)
    question_id = test["questions"][0]["id"]
    options = [
        {"text": "А", "is_correct": False},
        {"text": "Б", "is_correct": True},
        {"text": "В", "is_correct": False},
    ]

    response = await client.patch(f"/questions/{question_id}", json={"options": options}, headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == question_id
    assert [option["text"] for option in body["options"]] == ["А", "Б", "В"]
    assert [option["order_index"] for option in body["options"]] == [1, 2, 3]


async def test_rejects_options_for_open_question(client, teacher):
    test = await make_test(client, teacher)
    added = await client.post(f"/tests/{test['id']}/questions", json=open_payload(), headers=teacher["headers"])
    payload = {"options": closed_payload()["options"]}

    response = await client.patch(f"/questions/{added.json()['id']}", json=payload, headers=teacher["headers"])

    assert response.status_code == 400


async def test_rejects_reference_answer_for_closed_question(client, teacher):
    test = await make_test(client, teacher)
    question_id = test["questions"][0]["id"]

    response = await client.patch(
        f"/questions/{question_id}",
        json={"reference_answer": "Эталон"},
        headers=teacher["headers"],
    )

    assert response.status_code == 400


async def test_rejects_points_and_order_in_patch(client, teacher):
    test = await make_test(client, teacher)
    question_id = test["questions"][0]["id"]

    points = await client.patch(f"/questions/{question_id}", json={"points": 3}, headers=teacher["headers"])
    order = await client.patch(f"/questions/{question_id}", json={"order_index": 2}, headers=teacher["headers"])

    assert points.status_code == 422
    assert order.status_code == 422


async def test_rejects_empty_patch(client, teacher):
    test = await make_test(client, teacher)

    response = await client.patch(f"/questions/{test['questions'][0]['id']}", json={}, headers=teacher["headers"])

    assert response.status_code == 422


async def test_deletes_one_of_many(client, teacher):
    test = await make_test(client, teacher)
    question_id = test["questions"][1]["id"]

    response = await client.delete(f"/questions/{question_id}", headers=teacher["headers"])

    assert response.status_code == 200
    assert response.json() == {"test_deleted": False}
    card = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])
    remaining = card.json()["questions"]
    assert question_id not in [question["id"] for question in remaining]
    assert [question["order_index"] for question in remaining] == [1, 3, 4, 5, 6, 7]


async def test_cascade_not_needed_when_questions_left(client, teacher):
    test = await make_test(client, teacher)

    response = await client.delete(f"/questions/{test['questions'][0]['id']}?cascade=true", headers=teacher["headers"])

    assert response.status_code == 200
    assert response.json() == {"test_deleted": False}
    assert (await client.get(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 200


async def test_last_question_requires_cascade(client, teacher):
    test = await make_test(client, teacher, closed_count=1, open_count=0)
    question_id = test["questions"][0]["id"]

    response = await client.delete(f"/questions/{question_id}", headers=teacher["headers"])

    assert response.status_code == 409
    card = await client.get(f"/tests/{test['id']}", headers=teacher["headers"])
    assert len(card.json()["questions"]) == 1


async def test_cascade_deletes_test_and_frees_material(client, teacher):
    test = await make_test(client, teacher, closed_count=1, open_count=0)
    question_id = test["questions"][0]["id"]

    response = await client.delete(f"/questions/{question_id}?cascade=true", headers=teacher["headers"])

    assert response.status_code == 200
    assert response.json() == {"test_deleted": True}
    assert (await client.get(f"/tests/{test['id']}", headers=teacher["headers"])).status_code == 404
    material = await client.get(f"/materials/{test['material_id']}", headers=teacher["headers"])
    assert material.json()["test"] is None


async def test_rejects_edit_of_assigned_test(client, teacher, student):
    test = await make_test(client, teacher)
    assigned = await client.post(
        f"/tests/{test['id']}/assignments",
        json={"student_ids": [student["id"]]},
        headers=teacher["headers"],
    )
    assert assigned.status_code == 201
    question_id = test["questions"][0]["id"]

    patched = await client.patch(f"/questions/{question_id}", json={"text": "Поздно"}, headers=teacher["headers"])
    added = await client.post(f"/tests/{test['id']}/questions", json=open_payload(), headers=teacher["headers"])
    deleted = await client.delete(f"/questions/{question_id}", headers=teacher["headers"])

    assert patched.status_code == 409
    assert added.status_code == 409
    assert deleted.status_code == 409
