# Proposal

## Why

Попытки уже сдаются, но цепочка обрывается на `auto_checked`: `graded`, `final_score`, `graded_by`,
`graded_at`, `llm_*` и `teacher_*` недостижимы, потому что преподавателю нечем посмотреть ответы,
поставить баллы за открытые вопросы и зафиксировать итог. Студент навсегда остаётся со «баллы будут
выставлены после проверки преподавателем», хотя проверять нечего — эндпоинтов блока 9 нет.

## What Changes

- Эндпоинты проверки для роли `teacher`:
  - `GET /results?test_id=&assignment_id=&status=&limit=&offset=` — попытки по своим тестам со студентом,
    названием теста и `graded_at`;
  - `GET /results/{result_id}/answers` — один объект проверки: сводка попытки, студент, вопросы с
    эталоном и правильными вариантами, ответы (или `null`, если вопроса нет);
  - `PATCH /answers/{answer_id}` — `teacher_score` (0..`points`) и `teacher_comment` для открытого ответа;
  - `POST /results/{result_id}/grade` — `final_score = auto_score + Σ teacher_score`, статус `graded`,
    `graded_by`/`graded_at`.
- Предварительная проверка модели: при сдаче открытые ответы уходят в GigaChat, `llm_score` = `points`
  или `0`, `llm_feedback` — комментарий модели; сбой модели не мешает сдаче, `llm_*` остаются `null`.
- **BREAKING** для `attempts`: `submit` теперь вызывает модель по открытым ответам (best-effort), поэтому
  обещание «сдача не зависит от GigaChat» переформулируется: от модели не зависит автооценка закрытых
  вопросов, а сбой проверки открытых не блокирует сдачу.
- Закрытые вопросы преподаватель видит с `is_correct_auto` и правильными вариантами, но не
  переоценивает: их баллы фиксирует автооценка.
- `PATCH` и `grade` разрешены только из `auto_checked`; из `in_progress` и `graded` — `409`.
  `grade` требует оценок всех отвеченных открытых вопросов (`400` иначе); открытый вопрос без строки
  `answers` даёт `0` и не блокирует.
- Синхронизация `docs/API.md`, `docs/API_detailed.md`, `AGENTS.md`.

Вне области: фронтенд проверки, переоценка после `graded`, дробные баллы модели, JWT, пересдача.

## Capabilities

### New Capabilities

- `grading`: преподаватель просматривает сданные попытки своих тестов, оценивает открытые ответы и
  фиксирует итог, а модель заранее даёт подсказку по открытым ответам.

### Modified Capabilities

- `attempts`: сдача попытки дополнительно запускает best-effort проверку модели по открытым ответам и
  заполняет `llm_*`; сбой модели не блокирует сдачу, автооценка закрытых по-прежнему без модели.

## Impact

- `src/testlab/models/result.py` — без изменений схемы БД (все колонки уже есть), новые колонки не нужны.
- `src/testlab/llm/output.py`, `src/testlab/llm/prompt.py`, `src/testlab/llm/client.py` — `Verdict.feedback`,
  метод проверки открытого ответа.
- `src/testlab/repositories/result.py` — teacher-выборки попыток и ответов с проверкой владельца в SQL.
- `src/testlab/services/result.py` (проверка модели при сдаче), новый `src/testlab/services/grading.py`
  (просмотр, оценка, итог).
- Новый `src/testlab/schemas/grading.py`; `src/testlab/routers/grading.py`; `src/testlab/__main__.py`.
- `tests/` — API и доменные тесты проверки, обновление фикстур `ResultService` и `FakeChecker`.
- `docs/API.md`, `docs/API_detailed.md`, `AGENTS.md`.
- Схема БД не меняется, `testlab-init-db --reset` не нужен. Фронтенд не входит.
