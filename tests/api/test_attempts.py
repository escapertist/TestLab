"""Эндпоинты прохождения: начало попытки, чтение, ответы, сдача."""

import pytest

from testlab.errors import LLMError
from tests.helpers import build_assigned_test, register


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: "текст материала")
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "текст материала")


async def start(client, student, assignment_id: str):
    return await client.post(f"/assignments/{assignment_id}/start", headers=student["headers"])


async def get_result(client, student, result_id: str):
    return await client.get(f"/results/{result_id}", headers=student["headers"])


async def save_answer(client, student, result_id: str, question_id: str, payload: dict):
    return await client.put(
        f"/results/{result_id}/answers/{question_id}",
        json=payload,
        headers=student["headers"],
    )


async def submit(client, student, result_id: str):
    return await client.post(f"/results/{result_id}/submit", headers=student["headers"])


async def started_attempt(client, student, assignment_id: str) -> dict:
    response = await start(client, student, assignment_id)
    assert response.status_code == 201, response.text
    return response.json()


async def graded_attempt(client, teacher, student) -> tuple[dict, str]:
    """Попытка, проверенная преподавателем: открытый ответ оценён с комментарием."""
    test = await build_assigned_test(client, teacher, student)
    closed, opened = test["questions"]
    correct = next(option for option in closed["options"] if option["is_correct"])
    result = await started_attempt(client, student, test["assignment_id"])
    await save_answer(
        client, student, result["id"], closed["id"], {"selected_option_id": correct["id"]}
    )
    await save_answer(
        client, student, result["id"], opened["id"], {"answer_text": "Развёрнутый ответ"}
    )
    assert (await submit(client, student, result["id"])).status_code == 200

    review = (await client.get(f"/results/{result['id']}/answers", headers=teacher["headers"])).json()
    open_answer = next(item["answer"] for item in review["items"] if item["question"]["type"] == "open")
    graded = await client.post(
        f"/results/{result['id']}/grade",
        json={
            "answers": [
                {
                    "answer_id": open_answer["id"],
                    "teacher_score": 0.5,
                    "teacher_comment": "Не хватает примера",
                }
            ]
        },
        headers=teacher["headers"],
    )
    assert graded.status_code == 200, graded.text
    return test, result["id"]


async def test_start_returns_attempt_and_is_idempotent(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)

    first = await start(client, student, test["assignment_id"])
    second = await start(client, student, test["assignment_id"])

    assert first.status_code == 201, first.text
    body = first.json()
    assert set(body) == {"id", "assignment_id", "test_id", "status", "auto_score", "final_score"}
    assert body["assignment_id"] == test["assignment_id"]
    assert body["test_id"] == test["id"]
    assert body["status"] == "in_progress"
    assert body["auto_score"] is None
    assert body["final_score"] is None
    assert second.status_code == 200, second.text
    assert second.json()["id"] == body["id"]


async def test_detail_hides_correctness(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    result = await started_attempt(client, student, test["assignment_id"])

    response = await get_result(client, student, result["id"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["test_title"] == test["title"]
    assert set(body) == {
        "id",
        "assignment_id",
        "test_id",
        "status",
        "auto_score",
        "final_score",
        "test_title",
        "questions",
        "answers",
    }
    closed, opened = body["questions"]
    assert closed["type"] == "closed"
    assert set(closed) == {"id", "type", "text", "points", "order_index", "options"}
    assert set(closed["options"][0]) == {"id", "text", "order_index"}
    assert opened["type"] == "open"
    assert opened["options"] == []
    assert "reference_answer" not in opened
    assert body["answers"] == []


async def test_full_attempt_flow(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    closed, opened = test["questions"]
    correct_option = next(option for option in closed["options"] if option["is_correct"])
    result = await started_attempt(client, student, test["assignment_id"])

    closed_response = await save_answer(
        client, student, result["id"], closed["id"], {"selected_option_id": correct_option["id"]}
    )
    opened_response = await save_answer(
        client, student, result["id"], opened["id"], {"answer_text": "Развёрнутый ответ"}
    )

    assert closed_response.status_code == 200, closed_response.text
    assert closed_response.json() == {
        "question_id": closed["id"],
        "selected_option_id": correct_option["id"],
        "answer_text": None,
    }
    assert opened_response.status_code == 200, opened_response.text
    assert opened_response.json() == {
        "question_id": opened["id"],
        "selected_option_id": None,
        "answer_text": "Развёрнутый ответ",
    }

    before_submit = (await get_result(client, student, result["id"])).json()
    assert [answer["question_id"] for answer in before_submit["answers"]] == [closed["id"], opened["id"]]
    assert all("is_correct_auto" not in answer for answer in before_submit["answers"])
    assert all(answer["score"] is None for answer in before_submit["answers"])

    submitted = await submit(client, student, result["id"])

    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["status"] == "auto_checked"
    assert body["auto_score"] == closed["points"]
    assert body["final_score"] is None

    after_submit = (await get_result(client, student, result["id"])).json()
    assert after_submit["status"] == "auto_checked"
    assert after_submit["auto_score"] == closed["points"]
    assert all("is_correct_auto" not in answer for answer in after_submit["answers"])
    assert all(answer["score"] is None for answer in after_submit["answers"])
    assert all(answer["teacher_comment"] is None for answer in after_submit["answers"])
    assert all(
        not {"llm_score", "llm_feedback"} & set(answer) for answer in after_submit["answers"]
    )


async def test_graded_detail_shows_scores_and_teacher_comment(client, teacher, student):
    test, result_id = await graded_attempt(client, teacher, student)
    closed, opened = test["questions"]

    response = await get_result(client, student, result_id)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "graded"
    assert body["final_score"] == closed["points"] + 0.5
    answers = {answer["question_id"]: answer for answer in body["answers"]}
    assert set(answers[closed["id"]]) == {
        "question_id",
        "selected_option_id",
        "answer_text",
        "score",
        "teacher_comment",
    }
    assert answers[closed["id"]]["score"] == closed["points"]
    assert answers[closed["id"]]["teacher_comment"] is None
    assert answers[opened["id"]]["score"] == 0.5
    assert answers[opened["id"]]["teacher_comment"] == "Не хватает примера"


async def test_closed_only_submit_waits_for_teacher(client, teacher, student):
    test = await build_assigned_test(client, teacher, student, closed_count=1, open_count=0)
    (closed,) = test["questions"]
    correct_option = next(option for option in closed["options"] if option["is_correct"])
    result = await started_attempt(client, student, test["assignment_id"])
    await save_answer(
        client, student, result["id"], closed["id"], {"selected_option_id": correct_option["id"]}
    )

    submitted = await submit(client, student, result["id"])

    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["status"] == "auto_checked"
    assert body["auto_score"] == closed["points"]
    assert body["final_score"] is None


async def test_answer_type_must_match_question(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    closed, opened = test["questions"]
    result = await started_attempt(client, student, test["assignment_id"])

    for question_id, payload in [
        (closed["id"], {"answer_text": "текст"}),
        (opened["id"], {"selected_option_id": closed["options"][0]["id"]}),
        (closed["id"], {}),
        (closed["id"], {"selected_option_id": closed["options"][0]["id"], "answer_text": "оба"}),
    ]:
        response = await save_answer(client, student, result["id"], question_id, payload)
        assert response.status_code == 422 or response.status_code == 400, response.text

    detail = (await get_result(client, student, result["id"])).json()
    assert detail["answers"] == []


async def test_submit_survives_model_error(client, teacher, student, fake_checker):
    fake_checker.error = LLMError("нет модели")
    test = await build_assigned_test(client, teacher, student)
    opened = test["questions"][1]
    result = await started_attempt(client, student, test["assignment_id"])
    await save_answer(client, student, result["id"], opened["id"], {"answer_text": "Развёрнутый ответ"})

    submitted = await submit(client, student, result["id"])

    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "auto_checked"
    assert submitted.json()["auto_score"] == 0.0


async def test_attempt_is_frozen_after_submit(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    closed = test["questions"][0]
    result = await started_attempt(client, student, test["assignment_id"])
    assert (await submit(client, student, result["id"])).status_code == 200

    answer = await save_answer(
        client, student, result["id"], closed["id"], {"selected_option_id": closed["options"][0]["id"]}
    )
    second_start = await start(client, student, test["assignment_id"])
    second_submit = await submit(client, student, result["id"])

    assert answer.status_code == 409
    assert second_start.status_code == 409
    assert second_submit.status_code == 409


async def test_foreign_assignment_is_not_found(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    other = await register(client, "student_two", role="student")

    response = await start(client, other, test["assignment_id"])

    assert response.status_code == 404


async def test_foreign_attempt_is_not_found(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    other = await register(client, "student_two", role="student")
    result = await started_attempt(client, student, test["assignment_id"])

    detail = await get_result(client, other, result["id"])
    answer = await save_answer(
        client, other, result["id"], test["questions"][0]["id"], {"answer_text": "чужой"}
    )
    submission = await submit(client, other, result["id"])

    assert detail.status_code == 404
    assert answer.status_code == 404
    assert submission.status_code == 404


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("post", "/assignments/2b6e2c1e-0000-4000-8000-000000000000/start", None),
        ("get", "/results/2b6e2c1e-0000-4000-8000-000000000000", None),
        (
            "put",
            "/results/2b6e2c1e-0000-4000-8000-000000000000/answers/2b6e2c1e-0000-4000-8000-000000000001",
            {"answer_text": "текст"},
        ),
        ("post", "/results/2b6e2c1e-0000-4000-8000-000000000000/submit", None),
    ],
)
async def test_teacher_can_not_pass_test(client, teacher, method, path, payload):
    kwargs = {"json": payload} if payload is not None else {}
    response = await getattr(client, method)(path, headers=teacher["headers"], **kwargs)

    assert response.status_code == 403


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("post", "/assignments/2b6e2c1e-0000-4000-8000-000000000000/start", None),
        ("get", "/results/2b6e2c1e-0000-4000-8000-000000000000", None),
        (
            "put",
            "/results/2b6e2c1e-0000-4000-8000-000000000000/answers/2b6e2c1e-0000-4000-8000-000000000001",
            {"answer_text": "текст"},
        ),
        ("post", "/results/2b6e2c1e-0000-4000-8000-000000000000/submit", None),
    ],
)
async def test_missing_token_is_unauthorized(client, method, path, payload):
    kwargs = {"json": payload} if payload is not None else {}
    response = await getattr(client, method)(path, **kwargs)

    assert response.status_code == 401
