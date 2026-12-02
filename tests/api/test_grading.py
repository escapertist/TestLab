"""Проверка преподавателем: список попыток, просмотр ответов, оценка и итог."""

import pytest

from testlab.errors import LLMError
from tests.helpers import build_assigned_test, register

RESULT_ID = "2b6e2c1e-0000-4000-8000-000000000000"
ANSWER_ID = "2b6e2c1e-0000-4000-8000-000000000001"


async def submitted_attempt(
    client,
    teacher,
    student,
    *,
    closed_count: int = 1,
    open_count: int = 1,
    answer_closed: bool = True,
    answer_open: bool = True,
) -> tuple[dict, str]:
    test = await build_assigned_test(client, teacher, student, closed_count=closed_count, open_count=open_count)
    attempt = (await client.post(f"/assignments/{test['assignment_id']}/start", headers=student["headers"])).json()
    closed = next((item for item in test["questions"] if item["type"] == "closed"), None)
    opened = next((item for item in test["questions"] if item["type"] == "open"), None)
    if answer_closed and closed is not None:
        correct = next(option for option in closed["options"] if option["is_correct"])
        await client.put(
            f"/results/{attempt['id']}/answers/{closed['id']}",
            json={"selected_option_id": correct["id"]},
            headers=student["headers"],
        )
    if answer_open and opened is not None:
        await client.put(
            f"/results/{attempt['id']}/answers/{opened['id']}",
            json={"answer_text": "Развёрнутый ответ"},
            headers=student["headers"],
        )
    response = await client.post(f"/results/{attempt['id']}/submit", headers=student["headers"])
    assert response.status_code == 200, response.text
    return test, attempt["id"]


async def review(client, teacher, result_id: str) -> dict:
    response = await client.get(f"/results/{result_id}/answers", headers=teacher["headers"])
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("get", "/results", None),
        ("get", f"/results/{RESULT_ID}/answers", None),
        ("post", f"/answers/{ANSWER_ID}/llm-check", None),
        ("post", f"/results/{RESULT_ID}/grade", None),
    ],
)
async def test_requires_token(client, method, path, payload):
    kwargs = {"json": payload} if payload is not None else {}
    response = await getattr(client, method)(path, **kwargs)

    assert response.status_code == 401


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("get", "/results", None),
        ("get", f"/results/{RESULT_ID}/answers", None),
        ("post", f"/answers/{ANSWER_ID}/llm-check", None),
        ("post", f"/results/{RESULT_ID}/grade", None),
    ],
)
async def test_student_forbidden(client, student, method, path, payload):
    kwargs = {"json": payload} if payload is not None else {}
    response = await getattr(client, method)(path, headers=student["headers"], **kwargs)

    assert response.status_code == 403


async def test_list_returns_own_attempt(client, teacher, other_teacher, student):
    test, result_id = await submitted_attempt(client, teacher, student)

    response = await client.get("/results", headers=teacher["headers"])
    foreign = await client.get("/results", headers=other_teacher["headers"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 1
    item = body["items"][0]
    assert item["id"] == result_id
    assert item["test_id"] == test["id"]
    assert item["test_title"] == test["title"]
    assert item["student"]["username"] == "student_one"
    assert item["status"] == "auto_checked"
    assert item["auto_score"] == 1.0
    assert item["final_score"] is None
    assert item["graded_at"] is None
    assert foreign.json() == {"items": [], "total": 0}


async def test_list_filters_and_pagination(client, teacher, student):
    test, _ = await submitted_attempt(client, teacher, student)

    by_status = await client.get("/results", params={"status": "auto_checked"}, headers=teacher["headers"])
    by_test = await client.get("/results", params={"test_id": test["id"]}, headers=teacher["headers"])
    empty = await client.get("/results", params={"status": "in_progress"}, headers=teacher["headers"])
    invalid = await client.get("/results", params={"limit": 0}, headers=teacher["headers"])

    assert by_status.json()["total"] == 1
    assert by_test.json()["total"] == 1
    assert empty.json()["total"] == 0
    assert invalid.status_code == 422


async def test_list_paginates_attempts(client, teacher, student):
    test, _ = await submitted_attempt(client, teacher, student)
    other_student = await register(client, "student_two", role="student")
    assigned = await client.post(
        f"/tests/{test['id']}/assignments",
        json={"student_ids": [other_student["id"]]},
        headers=teacher["headers"],
    )
    attempt = (
        await client.post(
            f"/assignments/{assigned.json()['items'][0]['id']}/start", headers=other_student["headers"]
        )
    ).json()
    await client.post(f"/results/{attempt['id']}/submit", headers=other_student["headers"])

    first = await client.get("/results", params={"limit": 1, "offset": 0}, headers=teacher["headers"])
    second = await client.get("/results", params={"limit": 1, "offset": 1}, headers=teacher["headers"])

    assert first.json()["total"] == 2
    assert len(first.json()["items"]) == 1
    assert len(second.json()["items"]) == 1
    assert first.json()["items"][0]["id"] != second.json()["items"][0]["id"]


async def test_review_shows_correctness_and_model_hint(client, teacher, student):
    test, result_id = await submitted_attempt(client, teacher, student)

    body = await review(client, teacher, result_id)

    assert body["test_title"] == test["title"]
    assert body["student"]["username"] == "student_one"
    assert [item["question"]["id"] for item in body["items"]] == [
        question["id"] for question in test["questions"]
    ]
    closed, opened = body["items"]
    assert "is_correct" in closed["question"]["options"][0]
    assert closed["answer"]["is_correct_auto"] is True
    assert closed["answer"]["llm_score"] is None
    assert opened["question"]["reference_answer"] == "Эталон"
    assert opened["answer"]["llm_score"] == opened["question"]["points"]
    assert opened["answer"]["llm_feedback"] == "Комментарий модели"
    assert opened["answer"]["teacher_score"] is None


async def test_review_marks_unanswered_question(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student, answer_open=False)

    body = await review(client, teacher, result_id)

    assert body["items"][1]["answer"] is None


async def test_review_foreign_attempt_is_not_found(client, other_teacher, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)

    response = await client.get(f"/results/{result_id}/answers", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_grade_saves_scores_and_freezes_attempt(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]

    graded = await client.post(
        f"/results/{result_id}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": 0.5, "teacher_comment": "Не хватает примера"}]},
        headers=teacher["headers"],
    )

    assert graded.status_code == 200, graded.text
    body = graded.json()
    assert body["status"] == "graded"
    assert body["final_score"] == 1.5
    assert body["graded_at"] is not None
    saved = (await review(client, teacher, result_id))["items"][1]["answer"]
    assert saved["teacher_score"] == 0.5
    assert saved["teacher_comment"] == "Не хватает примера"
    student_view = await client.get(f"/results/{result_id}", headers=student["headers"])
    assert student_view.json()["status"] == "graded"
    assert student_view.json()["final_score"] == 1.5

    repeated = await client.post(f"/results/{result_id}/grade", headers=teacher["headers"])
    assert repeated.status_code == 409


async def test_grade_accepts_zero_score(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]

    response = await client.post(
        f"/results/{result_id}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": 0}]},
        headers=teacher["headers"],
    )

    assert response.status_code == 200, response.text
    assert response.json()["final_score"] == 1.0


async def test_grade_rejects_closed_answer_in_body(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][0]["answer"]["id"]

    response = await client.post(
        f"/results/{result_id}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": 1.0}]},
        headers=teacher["headers"],
    )

    assert response.status_code == 400


async def test_grade_validates_score(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]

    too_high = await client.post(
        f"/results/{result_id}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": 2.0}]},
        headers=teacher["headers"],
    )
    negative = await client.post(
        f"/results/{result_id}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": -0.1}]},
        headers=teacher["headers"],
    )

    assert too_high.status_code == 400
    assert negative.status_code == 422
    saved = (await review(client, teacher, result_id))["items"][1]["answer"]
    assert saved["teacher_score"] is None


async def test_grade_requires_open_scores(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)

    response = await client.post(f"/results/{result_id}/grade", headers=teacher["headers"])

    assert response.status_code == 400
    body = await review(client, teacher, result_id)
    assert body["status"] == "auto_checked"
    assert body["final_score"] is None


async def test_grade_with_unanswered_open_question(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student, answer_open=False)

    response = await client.post(f"/results/{result_id}/grade", headers=teacher["headers"])

    assert response.status_code == 200, response.text
    assert response.json()["status"] == "graded"
    assert response.json()["final_score"] == 1.0


async def test_grade_closed_only_test(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student, open_count=0)

    response = await client.post(f"/results/{result_id}/grade", headers=teacher["headers"])

    assert response.status_code == 200, response.text
    assert response.json()["status"] == "graded"
    assert response.json()["final_score"] == 1.0


async def test_grade_foreign_attempt_is_not_found(client, other_teacher, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)

    response = await client.post(f"/results/{result_id}/grade", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_grade_in_progress_conflicts(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    attempt = (await client.post(f"/assignments/{test['assignment_id']}/start", headers=student["headers"])).json()
    opened = next(item for item in test["questions"] if item["type"] == "open")
    await client.put(
        f"/results/{attempt['id']}/answers/{opened['id']}",
        json={"answer_text": "Развёрнутый ответ"},
        headers=student["headers"],
    )
    answer_id = (await review(client, teacher, attempt["id"]))["items"][1]["answer"]["id"]

    response = await client.post(
        f"/results/{attempt['id']}/grade",
        json={"answers": [{"answer_id": answer_id, "teacher_score": 0.5}]},
        headers=teacher["headers"],
    )

    assert response.status_code == 409


async def test_answer_patch_route_is_gone(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]

    response = await client.patch(
        f"/answers/{answer_id}", json={"teacher_score": 0.5}, headers=teacher["headers"]
    )

    assert response.status_code == 404


async def test_unknown_attempts_and_answers_are_not_found(client, teacher):
    review_response = await client.get(f"/results/{RESULT_ID}/answers", headers=teacher["headers"])
    grade_response = await client.post(f"/results/{RESULT_ID}/grade", headers=teacher["headers"])
    check_response = await client.post(f"/answers/{ANSWER_ID}/llm-check", headers=teacher["headers"])

    assert review_response.status_code == 404
    assert grade_response.status_code == 404
    assert check_response.status_code == 404


async def test_llm_check_overwrites_verdict(client, teacher, student, fake_checker):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]
    fake_checker.verdict = False
    fake_checker.feedback = "Ответ пустой, перечень проектов отсутствует"

    response = await client.post(f"/answers/{answer_id}/llm-check", headers=teacher["headers"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["llm_score"] == 0.0
    assert body["llm_feedback"] == "Ответ пустой, перечень проектов отсутствует"
    saved = (await review(client, teacher, result_id))["items"][1]["answer"]
    assert saved["llm_score"] == 0.0
    assert saved["llm_feedback"] == "Ответ пустой, перечень проектов отсутствует"


async def test_llm_check_keeps_verdict_when_model_is_down(client, teacher, student, fake_checker):
    _, result_id = await submitted_attempt(client, teacher, student)
    before = (await review(client, teacher, result_id))["items"][1]["answer"]
    fake_checker.error = LLMError("нет модели")

    response = await client.post(
        f"/answers/{before['id']}/llm-check", headers=teacher["headers"]
    )

    assert response.status_code == 502
    after = (await review(client, teacher, result_id))["items"][1]["answer"]
    assert after["llm_score"] == before["llm_score"]
    assert after["llm_feedback"] == before["llm_feedback"]


async def test_llm_check_closed_answer_is_rejected(client, teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][0]["answer"]["id"]

    response = await client.post(f"/answers/{answer_id}/llm-check", headers=teacher["headers"])

    assert response.status_code == 400


async def test_llm_check_foreign_answer_is_not_found(client, teacher, other_teacher, student):
    _, result_id = await submitted_attempt(client, teacher, student)
    answer_id = (await review(client, teacher, result_id))["items"][1]["answer"]["id"]

    response = await client.post(f"/answers/{answer_id}/llm-check", headers=other_teacher["headers"])

    assert response.status_code == 404


async def test_llm_check_in_progress_conflicts(client, teacher, student):
    test = await build_assigned_test(client, teacher, student)
    attempt = (await client.post(f"/assignments/{test['assignment_id']}/start", headers=student["headers"])).json()
    opened = next(item for item in test["questions"] if item["type"] == "open")
    await client.put(
        f"/results/{attempt['id']}/answers/{opened['id']}",
        json={"answer_text": "Развёрнутый ответ"},
        headers=student["headers"],
    )
    answer_id = (await review(client, teacher, attempt["id"]))["items"][1]["answer"]["id"]

    response = await client.post(f"/answers/{answer_id}/llm-check", headers=teacher["headers"])

    assert response.status_code == 409

