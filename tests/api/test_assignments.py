"""Эндпоинты назначений: выдача, списки обеих ролей, отмена."""

import pytest
from sqlalchemy import func, select

from testlab.models.assignment import Assignment
from testlab.models.enums import ResultStatus
from testlab.models.result import Result
from testlab.repositories.uow import UnitOfWork
from tests.helpers import create_test, register, upload_material


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: "текст материала")
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "текст материала")


async def make_test(client, teacher) -> dict:
    material = await upload_material(client, teacher["headers"])
    assert material.status_code == 201, material.text
    created = await create_test(client, teacher["headers"], material.json()["id"])
    assert created.status_code == 201, created.text
    return created.json()


async def assign(client, teacher, test_id: str, student_ids: list[str]):
    return await client.post(
        f"/tests/{test_id}/assignments",
        json={"student_ids": student_ids},
        headers=teacher["headers"],
    )


async def test_assigns_test_to_students(client, teacher, student):
    other = await register(client, "student_two", role="student")
    test = await make_test(client, teacher)

    response = await assign(client, teacher, test["id"], [student["id"], other["id"]])

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["total"] == 2
    assert {item["student"]["id"] for item in body["items"]} == {student["id"], other["id"]}
    assert {item["student"]["full_name"] for item in body["items"]} == {
        "Пользователь student_one",
        "Пользователь student_two",
    }
    assert all(item["test_id"] == test["id"] for item in body["items"])


async def test_assign_returns_only_public_fields(client, teacher, student):
    test = await make_test(client, teacher)

    body = (await assign(client, teacher, test["id"], [student["id"]])).json()

    assert set(body["items"][0]) == {"id", "test_id", "student", "created_at"}
    assert set(body["items"][0]["student"]) == {"id", "username", "full_name", "role"}


async def test_draft_test_can_be_assigned(client, teacher, student):
    test = await make_test(client, teacher)

    response = await assign(client, teacher, test["id"], [student["id"]])

    assert response.status_code == 201
    card = (await client.get(f"/tests/{test['id']}", headers=teacher["headers"])).json()
    assert card["status"] == "assigned"


async def test_assigned_test_accepts_new_students(client, teacher, student):
    other = await register(client, "student_two", role="student")
    test = await make_test(client, teacher)
    assert (await assign(client, teacher, test["id"], [student["id"]])).status_code == 201

    response = await assign(client, teacher, test["id"], [other["id"]])

    assert response.status_code == 201
    assert (await client.get(f"/tests/{test['id']}/assignments", headers=teacher["headers"])).json()[
        "total"
    ] == 2


async def test_foreign_test_is_not_found(client, teacher, other_teacher, student):
    test = await make_test(client, teacher)

    response = await assign(client, other_teacher, test["id"], [student["id"]])

    assert response.status_code == 404


async def test_unknown_student_is_bad_request(client, teacher):
    test = await make_test(client, teacher)

    response = await assign(client, teacher, test["id"], ["2b6e2c1e-0000-4000-8000-000000000000"])

    assert response.status_code == 400


async def test_teacher_id_in_batch_is_bad_request(client, teacher, other_teacher):
    test = await make_test(client, teacher)

    response = await assign(client, teacher, test["id"], [other_teacher["id"]])

    assert response.status_code == 400


async def test_repeated_assignment_conflicts(client, teacher, student):
    test = await make_test(client, teacher)
    assert (await assign(client, teacher, test["id"], [student["id"]])).status_code == 201

    response = await assign(client, teacher, test["id"], [student["id"]])

    assert response.status_code == 409


@pytest.mark.parametrize("count", [0, 101])
async def test_batch_size_is_validated(client, teacher, student, count):
    test = await make_test(client, teacher)

    response = await assign(client, teacher, test["id"], [student["id"]] * count)

    assert response.status_code == 422


async def test_student_can_not_assign(client, teacher, student):
    test = await make_test(client, teacher)

    response = await client.post(
        f"/tests/{test['id']}/assignments",
        json={"student_ids": [student["id"]]},
        headers=student["headers"],
    )

    assert response.status_code == 403


async def test_test_assignments_list(client, teacher, student):
    other = await register(client, "student_two", role="student")
    test = await make_test(client, teacher)
    await assign(client, teacher, test["id"], [student["id"], other["id"]])

    response = await client.get(f"/tests/{test['id']}/assignments", headers=teacher["headers"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 2
    assert {item["student"]["username"] for item in body["items"]} == {"student_one", "student_two"}


async def test_test_assignments_list_is_empty(client, teacher):
    test = await make_test(client, teacher)

    response = await client.get(f"/tests/{test['id']}/assignments", headers=teacher["headers"])

    assert response.json() == {"items": [], "total": 0}


async def test_test_assignments_of_foreign_test_are_not_found(client, teacher, other_teacher):
    test = await make_test(client, teacher)

    response = await client.get(f"/tests/{test['id']}/assignments", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_my_assignments_shows_own_tests_only(client, teacher, student):
    other = await register(client, "student_two", role="student")
    test = await make_test(client, teacher)
    await assign(client, teacher, test["id"], [student["id"], other["id"]])

    response = await client.get("/assignments/my", headers=student["headers"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 1
    item = body["items"][0]
    assert set(item) == {
        "id",
        "test_id",
        "test_title",
        "created_at",
        "result_id",
        "result_status",
        "final_score",
        "max_score",
    }
    assert item["test_id"] == test["id"]
    assert item["test_title"] == test["title"]
    assert item["result_id"] is None
    assert item["result_status"] is None
    assert item["final_score"] is None
    assert item["max_score"] == sum(question["points"] for question in test["questions"])


async def test_my_assignments_shows_attempt_state(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]

    started = await client.post(f"/assignments/{assignment_id}/start", headers=student["headers"])
    assert started.status_code == 201, started.text
    started_item = (await client.get("/assignments/my", headers=student["headers"])).json()["items"][0]
    assert started_item["result_id"] == started.json()["id"]
    assert started_item["result_status"] == "in_progress"

    await client.post(f"/results/{started.json()['id']}/submit", headers=student["headers"])
    submitted_item = (await client.get("/assignments/my", headers=student["headers"])).json()["items"][0]
    assert submitted_item["result_id"] == started.json()["id"]
    assert submitted_item["result_status"] == "auto_checked"
    assert submitted_item["final_score"] is None


async def test_my_assignments_shows_final_score_after_check(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]
    attempt = (await client.post(f"/assignments/{assignment_id}/start", headers=student["headers"])).json()
    opened = next(item for item in test["questions"] if item["type"] == "open")
    await client.put(
        f"/results/{attempt['id']}/answers/{opened['id']}",
        json={"answer_text": "Развёрнутый ответ"},
        headers=student["headers"],
    )
    assert (
        await client.post(f"/results/{attempt['id']}/submit", headers=student["headers"])
    ).status_code == 200
    review = (await client.get(f"/results/{attempt['id']}/answers", headers=teacher["headers"])).json()
    open_answer = next(item["answer"] for item in review["items"] if item["question"]["type"] == "open")
    assert (
        await client.post(
            f"/results/{attempt['id']}/grade",
            json={"answers": [{"answer_id": open_answer["id"], "teacher_score": 0.0}]},
            headers=teacher["headers"],
        )
    ).status_code == 200

    item = (await client.get("/assignments/my", headers=student["headers"])).json()["items"][0]

    assert item["result_status"] == "graded"
    assert item["final_score"] == 0.0
    assert item["max_score"] == sum(question["points"] for question in test["questions"])


async def test_my_assignments_has_no_test_status(client, teacher, student):
    test = await make_test(client, teacher)
    await assign(client, teacher, test["id"], [student["id"]])

    body = (await client.get("/assignments/my", headers=student["headers"])).json()

    assert "test_status" not in body["items"][0]


async def test_my_assignments_are_empty(client, student):
    response = await client.get("/assignments/my", headers=student["headers"])

    assert response.json() == {"items": [], "total": 0}


async def test_teacher_has_no_my_assignments(client, teacher):
    response = await client.get("/assignments/my", headers=teacher["headers"])

    assert response.status_code == 403


async def test_cancel_assignment(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]

    response = await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    assert response.status_code == 204
    assert (await client.get("/assignments/my", headers=student["headers"])).json()["total"] == 0


async def test_repeated_cancel_is_not_found(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]
    await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    response = await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    assert response.status_code == 404


async def test_cancel_foreign_assignment_is_not_found(client, teacher, other_teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]

    response = await client.delete(f"/assignments/{assignment_id}", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_student_can_not_cancel(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]

    response = await client.delete(f"/assignments/{assignment_id}", headers=student["headers"])

    assert response.status_code == 403


async def test_cancelled_student_can_be_assigned_again(client, teacher, student):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]
    await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    response = await assign(client, teacher, test["id"], [student["id"]])

    assert response.status_code == 201


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("post", "/tests/2b6e2c1e-0000-4000-8000-000000000000/assignments"),
        ("get", "/tests/2b6e2c1e-0000-4000-8000-000000000000/assignments"),
        ("get", "/assignments/my"),
        ("delete", "/assignments/2b6e2c1e-0000-4000-8000-000000000000"),
    ],
)
async def test_missing_token_is_unauthorized(client, method, path):
    response = await getattr(client, method)(path)

    assert response.status_code == 401


async def test_cancel_of_submitted_attempt_conflicts(client, teacher, student, session_maker):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]
    async with session_maker() as session:
        await UnitOfWork(session).results.create(
            Result(assignment_id=assignment_id, status=ResultStatus.auto_checked)
        )
        await session.commit()

    response = await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    assert response.status_code == 409
    assert "уже сдал" in response.json()["detail"]
    assert (await client.get("/assignments/my", headers=student["headers"])).json()["total"] == 1


async def test_cancel_of_started_attempt_removes_it(client, teacher, student, session_maker):
    test = await make_test(client, teacher)
    assignment_id = (await assign(client, teacher, test["id"], [student["id"]])).json()["items"][0]["id"]
    async with session_maker() as session:
        await UnitOfWork(session).results.create(Result(assignment_id=assignment_id))
        await session.commit()

    response = await client.delete(f"/assignments/{assignment_id}", headers=teacher["headers"])

    assert response.status_code == 204
    async with session_maker() as session:
        results = await session.scalar(select(func.count()).select_from(Result))
        assignments = await session.scalar(select(func.count()).select_from(Assignment))
    assert results == 0
    assert assignments == 0
