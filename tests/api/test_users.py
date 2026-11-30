"""Эндпоинт /users: доступ по роли, фильтр, пагинация, состав ответа."""

import pytest

from tests.helpers import register


async def test_teacher_gets_all_users(client, teacher, student):
    await register(client, "student_two", role="student")

    response = await client.get("/users", headers=teacher["headers"])

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert {item["username"] for item in body["items"]} == {"teacher_one", "student_one", "student_two"}


async def test_items_do_not_expose_password_hash(client, teacher, student):
    response = await client.get("/users", headers=teacher["headers"])

    assert set(response.json()["items"][0]) == {"id", "username", "full_name", "role"}


async def test_filters_by_role(client, teacher, student):
    await register(client, "student_two", role="student")

    response = await client.get("/users", params={"role": "student"}, headers=teacher["headers"])

    assert response.json()["total"] == 2
    assert all(item["role"] == "student" for item in response.json()["items"])


async def test_paginates(client, teacher, student):
    await register(client, "student_two", role="student")
    await register(client, "student_three", role="student")

    response = await client.get(
        "/users", params={"role": "student", "limit": 1, "offset": 1}, headers=teacher["headers"]
    )

    body = response.json()
    assert body["total"] == 3
    assert len(body["items"]) == 1


async def test_invalid_pagination_is_rejected(client, teacher):
    response = await client.get("/users", params={"limit": 0}, headers=teacher["headers"])

    assert response.status_code == 422


async def test_unknown_role_is_rejected(client, teacher):
    response = await client.get("/users", params={"role": "admin"}, headers=teacher["headers"])

    assert response.status_code == 422


async def test_student_is_forbidden(client, student):
    response = await client.get("/users", headers=student["headers"])

    assert response.status_code == 403


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer broken"}])
async def test_missing_or_broken_token_is_unauthorized(client, headers):
    response = await client.get("/users", headers=headers)

    assert response.status_code == 401
