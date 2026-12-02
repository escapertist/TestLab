# Design

## Context

Слоистый проект: `models` → `repositories` (только `flush`) → `services` (единственный `commit`/`rollback`
через `UnitOfWork`). Настройки: `Result.answers` объявлен `lazy="selectin"`, ответы читаются явным
`ResultRepository.list_answers` во всех сервисах (`ResultService.get/submit`,
`GradingService.review/grade`); прямого доступа к `result.answers` в `src/` нет. `Test.questions` тоже
`lazy="selectin"`, но коллекция читается напрямую, а `TestRepository.list_by_teacher` явно выключает
жадность через `lazyload`. В `submit` чтение, вызовы модели и `commit` идут в одной транзакции.
`async_sessionmaker(..., expire_on_commit=False)` — объекты остаются прикреплены после коммита.
См. `proposal.md` — Why.

## Goals / Non-Goals

**Goals:**
- убрать двойную выборку и лишние данные в списках попыток;
- не держать транзакцию/соединение на время сетевого I/O в сдаче;
- привести `AGENTS.md` и `docs/API_detailed.md` к фактическому коду и specs.

**Non-Goals:**
- не менять представление баллов (`auto_score` vs `is_correct_auto` vs пересчёт в `_awarded_points`) — это
  отдельный спорный вопрос, оставлен как есть;
- не трогать `Test.questions` и прочие связи;
- не менять HTTP-контракт, схемы БД, эндпоинты; миграций нет.

## Decisions

### 1. Ответы попытки перестают грузиться жадной связью

Убрать `lazy="selectin"` у `Result.answers` (оставить дефолтную ленивую стратегию `select`).
Единственным читателем остаётся `ResultRepository.list_answers`, который уже вызывают все сервисы;
`get_by_assignment`, `get_for_student`, `get_for_teacher`, `list_by_teacher`, `get_answer_for_teacher`
перестают тянуть ответы.

- Альтернатива — оставить `selectin`, добавить `lazyload(Result.answers)` в `list_by_teacher` и заменить
  явный `list_answers` на `result.answers` в `get`/`review`. Отклонена: жадную связь пришлось бы отключать
  в каждом новом запросе `Result` (хрупко, баг легко вернуть), а `result.answers` в async-сессии вне
  запроса даст `MissingGreenlet`. Явный `list_answers` проще и безопаснее.
- `Test.questions` не трогаем: его коллекция читается напрямую, поэтому `selectin` оправдан.

### 2. Сдача попытки фиксирует автооценку до проверки модели

Разделить `submit` на два коммита:

1. вычислить `is_correct_auto`/`auto_score`, выставить `status = auto_checked`, `commit()` — без сетевого I/O;
2. `_precheck_open_answers` (модель по одному ответу) изменяет `llm_score`/`llm_feedback`, затем
   best-effort `commit()`: ошибка коммита логируется и не роняет сдачу (попытка уже `auto_checked`,
   вердикт перевыставляется `POST /answers/{id}/llm-check`).

- Альтернатива — precheck до первого коммита: не снимает проблему, `get()` уже открыл транзакцию чтением;
  чтобы её отпустить, всё равно нужен коммит до сети.
- Альтернатива — отдельная сессия или фоновая задача для precheck: переусложнение для масштаба проекта.
- Семантика `attempts` сохраняется: сбой модели не меняет статус/`auto_score`, вердикты по части ответов
  сохраняются, остальные `null`. `Answer` остаются прикреплены после первого коммита
  (`expire_on_commit=False`), поэтому второй коммит до-записывает `llm_*` без повторного чтения.

### 3. Документация приводится к коду и specs

- `AGENTS.md`: убрать `answers.py` из routers/services/schemas/dependencies; `POST /answers/check` из
  описания ролей и `502`; `restore`/`published`/`grade_answer` из описаний `test.py`/`assignment.py`/
  `grading.py`; статусы теста — только `draft`/`assigned`.
- `docs/API_detailed.md`: удалить разделы `publish`/`archive`/`restore`, `POST /answers/check`,
  `CheckRequest`/`CheckResult`, `PATCH /answers/{id}`; заменить `published`/`archived` на `draft`/`assigned`,
  убрать `test_status`. `docs/API.md` — эталон, не трогаем.

## Risks / Trade-offs

- [Отказ от `lazy="selectin"` может сломать тест, читающий `result.answers` после коммита] → grep по
  `src/` и `tests/`; если такой есть, читать через `list_answers`/сессию, а не возвращать жадность.
- [Два коммита меняют атомарность: между ними попытка уже `auto_checked` без `llm_*`] → это допустимо:
  `llm_*` и так могут быть `null` при сбое модели, а перепроверка доступна преподавателю; читатель
  `GET /results/{id}/answers` видит консистентное состояние.
- [Документация снова разъедется] → задача-проверка: пути и эндпоинты из `AGENTS.md` сверить с
  `src/testlab` и `app.openapi()`.

## Migration Plan

Не требуется: HTTP-контракт и схема БД не меняются, данные не мигрируют.

## Open Questions

Нет.
