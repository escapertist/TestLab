# Proposal

## Why

После `simplify-test-lifecycle-grading` документация разъехалась с кодом, а ревью выявило два дефекта в
доступе к данным и границе транзакции в сдаче попытки. Все три — «недочёты» без изменения наблюдаемого
поведения; исправляем их одним изменением, пока код не разросся.

## What Changes

- **Синхронизация документации**: `AGENTS.md` и `docs/API_detailed.md` всё ещё описывают удалённые
  сущности — `POST /answers/check`, файлы `answers.py` (router/service/schema/dependency), статусы
  `published`/`archived`, переходы `publish`/`archive`/`restore` и `PATCH /answers/{id}`. Приводим их к
  фактическому коду и `openspec/specs/`. `docs/API.md` уже корректен.
- **Загрузка ответов попытки**: `Result.answers` объявлен с `lazy="selectin"` и грузится жадно в каждом
  запросе `Result`, при этом сервисы повторно читают ответы явным `list_answers` (двойная выборка), а
  список попыток преподавателя (`GET /results`) тянет все ответы, хотя схема их не отдаёт. Убираем жадную
  связь — единственным читателем остаётся `ResultRepository.list_answers`.
- **Граница транзакции в сдаче**: `ResultService.submit` держит транзакцию/соединение открытым на время
  последовательных вызовов модели. Фиксируем автооценку и статус отдельным коммитом до проверки модели;
  вердикты модели пишутся вторым best-effort коммитом.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

Нет. Наблюдаемое поведение (HTTP-контракт, схема БД, ответы) не меняется: правки затрагивают только
документацию и внутреннюю реализацию доступа к данным и порядка коммитов. В `.openspec.yaml` изменения
выставлен `skip_specs: true`; придумывать требование про способ загрузки ответов ради валидации не нужно —
это внутренняя реализация, которая живёт в коде и тестах, как и в `refactor-layout-llm-package`.

## Impact

- Код: `src/testlab/models/result.py` (убрать `lazy="selectin"`), `src/testlab/services/result.py`
  (разделить коммиты в `submit`). `repositories/result.py` не меняется: `list_answers` уже единственный
  читатель ответов.
- Тесты: прогон `tests/services/test_result_service.py`, `tests/services/test_grading_service.py`,
  `tests/api/test_attempts.py`/`test_grading.py` (если завязаны на порядок коммитов), затем полный
  `pytest` и `ruff`. Новых фикстур не требуется.
- HTTP и данные: без изменений. Миграций нет, схема БД не затрагивается.
- Документация: `AGENTS.md`, `docs/API_detailed.md`.
