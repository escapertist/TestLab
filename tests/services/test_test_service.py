"""Use case создания теста по материалу: владение, конфликт, атомарность."""

from pathlib import Path

import pytest
from sqlalchemy import func, select

from testlab.config.app_config import settings
from testlab.errors import ConflictError, LLMError, NotFoundError, PersistenceError
from testlab.models.assignment import Assignment
from testlab.models.enums import TestStatus, UserRole
from testlab.models.material import Material
from testlab.models.test import Question, Test
from testlab.models.user import User
from testlab.repositories.uow import UnitOfWork
from testlab.services.material import MaterialService
from testlab.services.test import ASSIGNED_TEST_MESSAGE, TestService
from tests.helpers import FakeLLM

TEXT = "текст материала"
CONTENT = b"%PDF-1.4 test"


@pytest.fixture(autouse=True)
def stub_pdf(monkeypatch) -> None:
    monkeypatch.setattr("testlab.services.material.extract_text", lambda content: TEXT)
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: TEXT)


async def create_user(uow: UnitOfWork, username: str = "teacher") -> User:
    user = await uow.users.create(User(username=username, password_hash="x", full_name="Преподаватель"))
    await uow.commit()
    return user


async def upload_material(uow: UnitOfWork, storage, teacher_id: str) -> Material:
    service = MaterialService(uow, storage)
    return await service.upload_pdf(teacher_id, "Лекция", "lecture.pdf", "application/pdf", CONTENT)


async def count_tests(session) -> int:
    return int(await session.scalar(select(func.count()).select_from(Test)) or 0)


async def generate(service: TestService, teacher_id: str, material_id: str, title: str | None = None) -> Test:
    return await service.generate_for_material(
        teacher_id,
        material_id,
        title,
        closed_count=5,
        open_count=2,
        options_count=4,
    )


async def test_creates_test_with_questions(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, fake_llm)

        test = await generate(service, teacher.id, material.id)

        assert test.material_id == material.id
        assert test.teacher_id == teacher.id
        assert test.title == "Тест по материалу"
        assert test.generation_params["model"] == settings.llm.generation_model
        assert test.generation_params["closed_count"] == 5
        assert test.generation_params["open_count"] == 2
        assert test.generation_params["options_count"] == 4
        assert test.generation_params["text_chars"] == len(TEXT)
        assert test.generation_params["text_truncated"] is False
        assert len(test.questions) == 7
        assert len(test.questions[0].options) == 4
        assert test.questions[-1].reference_answer == "Эталон"
        assert fake_llm.calls == [TEXT]


async def test_title_from_request_wins(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, fake_llm)

        test = await generate(service, teacher.id, material.id, title="Итоговый тест")

    assert test.title == "Итоговый тест"


async def test_counts_are_passed_to_model(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, fake_llm)

        await service.generate_for_material(
            teacher.id,
            material.id,
            closed_count=3,
            open_count=1,
            options_count=3,
        )

    assert fake_llm.counts == [(3, 1, 3)]


async def test_second_generation_creates_another_test(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, fake_llm)

        first = await generate(service, teacher.id, material.id)
        second = await generate(service, teacher.id, material.id)

        assert first.id != second.id
        assert await count_tests(session) == 2


async def test_foreign_material_is_not_found(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        owner = await create_user(uow, "owner")
        stranger = await create_user(uow, "stranger")
        material = await upload_material(uow, storage, owner.id)
        service = TestService(uow, storage, fake_llm)

        with pytest.raises(NotFoundError, match="Материал не найден"):
            await generate(service, stranger.id, material.id)


async def test_missing_file_is_not_found(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        Path(material.file_path).unlink()
        service = TestService(uow, storage, fake_llm)

        with pytest.raises(NotFoundError, match="Файл материала не найден"):
            await generate(service, teacher.id, material.id)


async def test_llm_error_leaves_no_test(session_maker, storage):
    llm = FakeLLM(error=LLMError("GigaChat недоступен"))

    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, llm)

        with pytest.raises(LLMError):
            await generate(service, teacher.id, material.id)

        assert await count_tests(session) == 0


async def test_commit_failure_leaves_no_test(session_maker, storage, fake_llm, monkeypatch):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, fake_llm)

        async def fail_commit(self) -> None:
            raise RuntimeError("нет соединения с БД")

        monkeypatch.setattr(UnitOfWork, "commit", fail_commit)

        with pytest.raises(PersistenceError, match="Не удалось сохранить тест"):
            await generate(service, teacher.id, material.id)

    async with session_maker() as session:
        assert await count_tests(session) == 0
        assert await session.scalar(select(func.count()).select_from(Material)) == 1


async def test_generation_params_report_actual_text_length(session_maker, storage, monkeypatch):
    monkeypatch.setattr("testlab.services.test.extract_text", lambda content: "а" * 50)
    monkeypatch.setattr(settings.llm, "max_input_chars", 10)

    async with session_maker() as session:
        uow = UnitOfWork(session)
        teacher = await create_user(uow)
        material = await upload_material(uow, storage, teacher.id)
        service = TestService(uow, storage, FakeLLM())

        test = await generate(service, teacher.id, material.id)

    assert test.generation_params["text_chars"] == 10
    assert test.generation_params["text_truncated"] is True


async def count_questions(session) -> int:
    return int(await session.scalar(select(func.count()).select_from(Question)) or 0)


async def make_service(session, storage, fake_llm) -> tuple[TestService, str, str]:
    uow = UnitOfWork(session)
    teacher = await create_user(uow)
    material = await upload_material(uow, storage, teacher.id)
    return TestService(uow, storage, fake_llm), teacher.id, material.id


async def test_update_title_of_draft(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)

        updated = await service.update_title(teacher_id, test.id, "Новое название")

        assert updated.title == "Новое название"
        assert updated.status is TestStatus.draft
        assert (await service.get_test(teacher_id, test.id)).title == "Новое название"


async def test_update_title_of_published_conflicts(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id, title="Исходное")
        await service.publish(teacher_id, test.id)

        with pytest.raises(ConflictError, match="только для черновика"):
            await service.update_title(teacher_id, test.id, "Другое")

        assert (await service.get_test(teacher_id, test.id)).title == "Исходное"


async def test_publish_then_archive_keeps_questions(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)

        published = await service.publish(teacher_id, test.id)
        assert published.status is TestStatus.published

        with pytest.raises(ConflictError, match="только для черновика"):
            await service.publish(teacher_id, test.id)

        archived = await service.archive(teacher_id, test.id)
        assert archived.status is TestStatus.archived
        assert await count_questions(session) == 7

        with pytest.raises(ConflictError, match="только для опубликованного"):
            await service.archive(teacher_id, test.id)


async def test_archive_requires_published(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)

        with pytest.raises(ConflictError, match="только для опубликованного"):
            await service.archive(teacher_id, test.id)


async def test_restore_returns_draft_and_can_be_published(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, test.id)
        before = [(item.id, item.text, item.reference_answer) for item in test.questions]
        await service.archive(teacher_id, test.id)

        restored = await service.restore(teacher_id, test.id)

        assert restored.status is TestStatus.draft
        assert [(item.id, item.text, item.reference_answer) for item in restored.questions] == before
        assert await count_questions(session) == 7
        assert (await service.publish(teacher_id, test.id)).status is TestStatus.published


async def test_restore_requires_archive(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)

        with pytest.raises(ConflictError, match="только для теста в архиве"):
            await service.restore(teacher_id, test.id)

        await service.publish(teacher_id, test.id)
        with pytest.raises(ConflictError, match="только для теста в архиве"):
            await service.restore(teacher_id, test.id)


async def test_restore_assigned_test_conflicts(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, test.id)
        uow = UnitOfWork(session)
        student = await uow.users.create(
            User(username="student", password_hash="x", full_name="Студент", role=UserRole.student)
        )
        await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)])
        await uow.commit()
        await service.archive(teacher_id, test.id)

        with pytest.raises(ConflictError, match=ASSIGNED_TEST_MESSAGE):
            await service.restore(teacher_id, test.id)

        assert (await service.get_test(teacher_id, test.id)).status is TestStatus.archived


async def test_restore_after_cancelling_assignments(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        test = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, test.id)
        uow = UnitOfWork(session)
        student = await uow.users.create(
            User(username="student", password_hash="x", full_name="Студент", role=UserRole.student)
        )
        assignment = (await uow.assignments.create_batch([Assignment(test_id=test.id, student_id=student.id)]))[0]
        await uow.commit()
        await service.archive(teacher_id, test.id)
        await uow.assignments.delete(assignment)
        await uow.commit()

        restored = await service.restore(teacher_id, test.id)

        assert restored.status is TestStatus.draft


async def test_delete_test_in_any_status(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)

        draft = await generate(service, teacher_id, material_id)
        await service.delete_test(teacher_id, draft.id)
        with pytest.raises(NotFoundError, match="Тест не найден"):
            await service.get_test(teacher_id, draft.id)

        published = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, published.id)
        await service.delete_test(teacher_id, published.id)

        archived = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, archived.id)
        await service.archive(teacher_id, archived.id)
        await service.delete_test(teacher_id, archived.id)

        assert await count_tests(session) == 0
        assert await count_questions(session) == 0


async def test_delete_foreign_test_is_not_found(session_maker, storage, fake_llm):
    async with session_maker() as session:
        uow = UnitOfWork(session)
        owner = await create_user(uow, "owner")
        stranger = await create_user(uow, "stranger")
        material = await upload_material(uow, storage, owner.id)
        service = TestService(uow, storage, fake_llm)
        test = await generate(service, owner.id, material.id)

        with pytest.raises(NotFoundError, match="Тест не найден"):
            await service.delete_test(stranger.id, test.id)

        assert await count_tests(session) == 1


async def test_list_tests_passes_filters(session_maker, storage, fake_llm):
    async with session_maker() as session:
        service, teacher_id, material_id = await make_service(session, storage, fake_llm)
        draft = await generate(service, teacher_id, material_id)
        published = await generate(service, teacher_id, material_id)
        await service.publish(teacher_id, published.id)

        items, total = await service.list_tests(teacher_id, material_id, TestStatus.published, limit=10, offset=0)

        assert total == 1
        assert [item.id for item in items] == [published.id]
        assert draft.id != published.id
