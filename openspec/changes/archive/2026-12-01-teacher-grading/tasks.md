# Tasks

## 1. Проверка модели при сдаче

- [x] 1.1 Добавить `feedback: str | None` в `Verdict`, метод `AnswerChecker.review_answer` и просьбу о кратком комментарии в `build_check_prompt`; `check_answer` оставить контрактом `/answers/check` — проверяется `tests/llm/test_client.py` (новый тест на `feedback`, старые проходят).
- [x] 1.2 В `ResultService.submit` проверять открытые ответы параллельно через `asyncio.gather(return_exceptions=True)`, писать `llm_score` (`points` или `0`) и `llm_feedback`, логировать сбой и не валить сдачу — проверяется `tests/services/test_result_service.py` (модель доступна и недоступна) и `tests/api/test_attempts.py` (сдача `200` при `LLMError`).
- [x] 1.3 Обновить `docs/API.md` §8.4 и `AGENTS.md` про `submit` и `llm_*` — проверяется чтением: текст не обещает, что сдача не обращается к модели.

## 2. Teacher-выборки в репозитории

- [x] 2.1 `ResultRepository.list_by_teacher` с фильтрами `test_id`/`assignment_id`/`status`, `limit`/`offset`, `count` и eager-загрузкой `assignment.student`/`assignment.test` — проверяется `tests/repositories/test_result_repository.py` (свои/чужие тесты, фильтры, `total`).
- [x] 2.2 `ResultRepository.get_for_teacher` и `get_answer_for_teacher` с join до `Test.teacher_id` и `selectinload` результата ответа — проверяется `tests/repositories/test_result_repository.py` (своя попытка/ответ, чужие и несуществующие дают `None`).

## 3. Схемы и GradingService

- [x] 3.1 `schemas/grading.py`: `TeacherResultOut`, `ResultReviewOut`, `ReviewItemOut`, `TeacherAnswerOut`, `AnswerGradeRequest`, `ResultListOut`, `ResultListQuery`; `QuestionOut` и `UserSummaryOut` переиспользуются — проверяется `tests/schemas/test_grading_schemas.py` (`extra="forbid"`, отрицательный `teacher_score`).
- [x] 3.2 `GradingService.list_for_teacher` и `review` (`items` по вопросам теста, `answer: null` для пропущенных) — проверяется `tests/services/test_grading_service.py`.
- [x] 3.3 `GradingService.grade_answer`: только открытый ответ, `0 <= teacher_score <= points`, только `auto_checked`, чужие `404`, `409` для `in_progress`/`graded` — проверяется `tests/services/test_grading_service.py`.
- [x] 3.4 `GradingService.grade`: `final_score = auto_score + Σ teacher_score`, `graded_by`/`graded_at`, `400` при неоценённом отвеченном открытом вопросе, пропущенный открытый = `0`, `409` при повторном итоге и `in_progress` — проверяется `tests/services/test_grading_service.py`.

## 4. Роутеры, DI и документация API

- [x] 4.1 `dependencies/grading.py`, `routers/grading.py` (три маршрута `/results` и `PATCH /answers/{answer_id}`), регистрация в `__main__.py` — проверяется `tests/api/test_grading.py` (`401` без токена, `403` для студента, маршруты существуют).
- [x] 4.2 API-тесты контракта: список с фильтрами и пагинацией, просмотр с эталоном и `answer: null`, оценка открытого/закрытого ответа, диапазон, итог и его ошибки, чужие попытки — проверяется `tests/api/test_grading.py` на общем клиенте.
- [x] 4.3 Обновить `docs/API.md` §9, `docs/API_detailed.md` §9.2–9.5 (статус «реализовано», формы ответов, пример `teacher_score` в пределах `points`) и `AGENTS.md` — проверяется чтением против `schemas/grading.py` и кодов ошибок.

## 5. Интеграция

- [x] 5.1 `.\.venv\Scripts\python.exe -m ruff check . --no-cache` и `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` проходят; `tests/test_startup.py` не находит дублей маршрутов.

## Workflow follow-up

- Заархивировать change после ревью и проверки на реальной БД (`testlab-init-db` не обязателен: схема не меняется).
