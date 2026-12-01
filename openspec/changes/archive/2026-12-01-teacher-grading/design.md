# Design

## Context

Блок 8 закрыт: `ResultService` (`start`/`get`/`save_answer`/`submit`) переводит попытку в
`auto_checked`, считает `auto_score` закрытых вопросов и оставляет `final_score = null`. Колонки
`results.graded_by`/`graded_at` и `answers.llm_*`/`teacher_*` созданы заранее и пустуют, поэтому схема
БД этому change не нужна. Слои и правила устоялись: `routers` → `services` → `repositories`, владение
проверяется в SQL, чужой объект даёт `404`, репозитории только `flush`, `commit` делает сервис.

Модель уже умеет проверять один ответ: `AnswerChecker.check_answer` через структурированный
`Verdict.is_correct`, но только stateless-эндпоинтом `POST /answers/check`. В прохождении модель не
вызывается. Мотивация — в `proposal.md`, поведение — в `specs/grading` и `specs/attempts`.

## Goals / Non-Goals

**Goals:**

- Четыре teacher-эндпоинта проверки с владением в SQL и едиными доменными ошибками.
- Best-effort проверка открытых ответов моделью при сдаче, не ломающая сдачу.
- Формула итога как в `docs`: `final_score = auto_score + Σ teacher_score(open)`.
- Ответы, пригодные для экрана проверки одним запросом, без догадок клиента о форме.

**Non-Goals:**

- Экран проверки во фронтенде, переоценка после `graded`, повторная попытка, JWT.
- Дробные баллы модели и переоценка закрытых ответов преподавателем.
- Фоновая очередь проверки модели, отдельная таблица проверок.

## Decisions

**1. Новый `GradingService`, а не расширение `ResultService`.**

`services/grading.py` владеет списком, просмотром, оценкой ответа и итогом; `services/result.py`
остаётся за студентом и получает зависимость `AnswerChecker` только ради проверки при сдаче.
Альтернатива — добавить всё в `ResultService` — отклонена: один класс на два актора и два набора
транзакций, а тесты прохождения получили бы чекер, которого они не используют.

**2. Проверка модели при `submit`, best-effort, параллельно.**

По каждому **отвеченному** открытому вопросу вызывается модель; `llm_score` = `points` при верном
ответе и `0` иначе, `llm_feedback` — комментарий модели. Вызовы идут через `asyncio.gather` с
`return_exceptions=True`, поэтому сдача ждёт один модель-раунд, а не N таймаутов, и сбой одного ответа
не мешает остальным. Ошибки логируются модульным `logger.warning`, `llm_*` проблемного ответа остаются
`null`, статус и `auto_score` не меняются.

- Альтернатива «эндпоинт проверки, который запускает преподаватель» отклонена: модель должна проверять
  независимо от преподавателя, иначе подсказка появляется только по ручному действию.
- Альтернатива «строгий `502` на сдаче» отклонена: недоступность GigaChat не должна запирать студента.
- Альтернатива «фоновая задача после коммита» отклонена: в проекте нет очереди, а преподаватель может
  открыть попытку раньше, чем проверка закончится.

`Verdict` расширяется `feedback: str | None`; `AnswerChecker.check_answer` остаётся контрактом
`/answers/check` и возвращает `bool`, а новая `review_answer` отдаёт вердикт целиком. Промпт просит
короткий комментарий; для закрытых вопросов модель не вызывается.

**3. Формула итога и границы оценки.**

`final_score = auto_score + Σ teacher_score` только по открытым ответам; закрытые не переоцениваются
(`PATCH` закрытого — `400`), их баллы фиксирует `is_correct_auto`/`auto_score`. `teacher_score`
валидируется в сервисе по `0..question.points`: `points` живёт в БД, схема запроса про такое ограничение
не знает. Открытый вопрос без строки `answers` даёт `0` и не блокирует `grade` — `PATCH` идёт по
`answer_id`, оценивать пустоту нечем. Альтернатива «требовать оценку по всем открытым вопросам теста»
отклонена: тест с пропущенным вопросом стало бы невозможно завершить.

**4. Статусная машина: только вперёд.**

`PATCH` и `grade` разрешены ровно из `auto_checked`; из `in_progress` и `graded` — `409`. `graded`
неизменяем, иначе `final_score` разъезжается с оценками ответов. Альтернатива «разрешить правку после
итога и пересчитывать `final_score`» отложена до отдельного change: это уже переоценка, а не проверка.

**5. Форма ответов.**

- `GET /results` → `{items: TeacherResultOut[], total}`; `TeacherResultOut` = поля `ResultOut` плюс
  `test_title`, `student` (`UserSummaryOut`), `graded_at`, `created_at`. Чистый `ResultOut` из
  `docs/API_detailed.md` §9.2 не даёт понять, чья это попытка.
- `GET /results/{result_id}/answers` → один `ResultReviewOut`: сводка попытки, студент,
  `items: [{question, answer | null}]`. `question` — существующий `QuestionOut` (в нём уже есть
  `reference_answer` и `is_correct` вариантов), `answer` — новый `TeacherAnswerOut` с `id`,
  `selected_option_id`, `answer_text`, `is_correct_auto`, `llm_score`, `llm_feedback`, `teacher_score`,
  `teacher_comment`. Плоский `AnswerOut[]` из §9.3 оставлял бы вопросы и пропущенные ответы за
  клиентом; форма помечена в docs как неопределённая.
- `PATCH /answers/{answer_id}` → `TeacherAnswerOut`; тело `AnswerGradeRequest`
  (`teacher_score: float >= 0`, `teacher_comment: str | None`, `extra="forbid"`).
- `POST /results/{result_id}/grade` → `TeacherResultOut`.

**6. Teacher-выборки в `ResultRepository`, владение в SQL.**

`list_by_teacher` join `Result → Assignment → Test` с условием `Test.teacher_id`, фильтры и `count`;
`get_for_teacher` — то же для одной попытки; `get_answer_for_teacher` — `Answer → Result → Assignment →
Test`. Eager-загрузка `assignment.student`, `assignment.test` и `answer.result` через `selectinload`,
иначе async-ленивая загрузка упадёт при сериализации. Вопрос для `PATCH` читается репозиторием
вопросов с проверкой владельца; для оценки нужны только `type` и `points`.

**7. Раскладка модулей и маршрутов.**

Новые `schemas/grading.py`, `services/grading.py`, `dependencies/grading.py`, `routers/grading.py` с
двумя роутерами (`/results` для списка/просмотра/итога и `/answers` для `PATCH`), тег `grading`.
`routers/result.py` и `routers/answers.py` не трогаются: у них другой актор и другой контракт.
Регистрация — в `__main__.py`. `errors.py` новых классов не требует: хватает `NotFoundError`,
`ConflictError`, `AnswerValidationError` (`400`).

**8. `GET /results/{result_id}/answers` доступен в любом статусе.**

Попытку в `in_progress` преподаватель может прочитать, оценки при этом `null`; запрещать чтение нет
причины, а список всё равно показывает такие попытки. Ограничение `409` стоит только на записи.

## Risks / Trade-offs

- [`submit` теперь ждёт GigaChat] → проверки параллельны, ограничены одним раундом и конфигурируемым
  таймаутом; сбой не блокирует сдачу, `llm_*` остаются `null`.
- [`llm_score` выглядит как готовая оценка] → это подсказка: итог считает преподаватель, `llm_score` не
  входит в `final_score` ни напрямую, ни суммой.
- [Правка `PATCH`/`grade` в гонке] → `grade` перечитывает ответы в своей транзакции и требует оценок;
  последняя запись побеждает, SQLite сериализует писателей.
- [Верхняя граница `teacher_score` зависит от вопроса] → проверка в сервисе, а не в схеме; тест на
  `points != 1` обязателен.
- [N+1 и async lazy loads в просмотре] → явные `selectinload` в репозитории, тест с несколькими
  попытками разных тестов.
- [Docs расходятся с кодом] → §9.2–9.5 и пример `teacher_score: 2.0` при `points = 1.0` правятся в этом
  change.

## Migration Plan

Схема БД не меняется, `testlab-init-db --reset` не нужен. Порядок: сначала репозиторий и сервисы, затем
роутеры и регистрация, затем docs. Старые попытки в `auto_checked` после деплоя можно оценивать
существующим преподавателем. Откат — revert change: новые роутеры исчезают, `submit` снова не зовёт
модель, уже заполненные `llm_*`/`teacher_*`/`graded` остаются данными и не мешают. Фронтенд не входит;
`AnswersCheckPage` не меняется, контракт `POST /answers/check` прежний.

## Open Questions

- Показывать ли студенту `teacher_comment` после `graded` — решается в UI; `GET /results/{id}` уже
  отдаёт `final_score`, форма ответа от этого не зависит.
