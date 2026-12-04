# Tasks

## 1. Гейт mypy: зависимость и конфигурация

- [x] 1.1 Добавить `mypy` в dev-группу (`uv add --dev mypy`) и выполнить `uv sync`; проверка:
  `uv run mypy --version` печатает версию, `git diff uv.lock` содержит только запись про `mypy` и
  его зависимости.
- [x] 1.2 Добавить в `pyproject.toml` секцию `[tool.mypy]` (`strict = true`, `files = ["src"]`,
  `python_version = "3.15"`, `warn_unused_configs = true`) без плагина SQLAlchemy; проверка:
  `uv run mypy` запускается с этой конфигурацией и печатает ровно те 30 ошибок из `design.md`
  (то есть конфиг применился, а не проигнорирован).

## 2. Ошибки типов в `src/testlab`

- [x] 2.1 Аннотировать 7 функций: `_set_foreign_keys` в `database.py`, `_make_handler` в `errors.py`,
  `_with_questions` в `repositories/test.py`, `_result_out` и `_answer_out` в `routers/result.py`,
  `_teacher_result_out` и `_answer_out` в `routers/grading.py`; проверка: `uv run mypy` больше не
  печатает кодов `no-untyped-def` и `no-untyped-call`.
- [x] 2.2 Заменить голый `dict` на `dict[str, object]` у `generation_params` (`models/test.py`,
  `schemas/test.py`) и у возврата `_generation_params` (`services/test.py`); проверка: `uv run mypy`
  больше не печатает `type-arg` для `dict`, `uv run pytest -q` зелёный (схема сериализуется как
  прежде).
- [x] 2.3 Задать параметры типа `Runnable` в `llm/client.py` (`TestGenerator`, `AnswerChecker`,
  `_call`) и `llm/chat.py` (`generation_client`, `check_client`); проверка: `uv run mypy` больше не
  печатает `type-arg` для `Runnable`, `uv run pytest -q tests/llm` зелёный.
- [x] 2.4 Убрать `no-any-return` в `llm/client.py`: оставить один ретрай-цикл, а результат приводить
  к `Test`/`Verdict` в типизированных обёртках (без `Any` на возврате и без `type: ignore`);
  проверка: `uv run mypy` больше не печатает `no-any-return`, `uv run pytest -q tests/llm` зелёный.
- [x] 2.5 Конвертировать id в `UUID(...)` на выходе в `routers/assignment.py` и `routers/result.py`
  (схемы остаются с `UUID`); проверка: `uv run mypy` больше не печатает `arg-type` про `str` и
  `UUID`, `uv run pytest -q tests/api` зелёный.
- [x] 2.6 Привести обработчик `IntegrityError` в `errors.py` к сигнатуре, ожидаемой Starlette
  (`Exception` во втором параметре); проверка: `uv run mypy` больше не печатает `arg-type` в
  `errors.py`, `uv run pytest -q tests/api/test_errors.py` зелёный.
- [x] 2.7 Довести прогон до чистого: `uv run mypy` печатает `Success: no issues found`; проверка:
  та же команда плюс `uv run ruff check .` и `uv run pytest -q` завершаются без ошибок.

## 3. README: обоснование коллекций

- [x] 3.1 Добавить в `README.md` раздел «Коллекции» после «Архитектура»: по каждому типу — `list`
  (вопросы теста, порядок), `tuple` (пагинация `(items, total)` и порядок ответов),
  `dict` (поиск по id, попытки пачки назначений), `set`/`frozenset` (проверка дублей назначений,
  белый список расширений), `Mapping` (ответы попытки только на чтение) — с путями и номерами строк
  из `src/`; плюс абзац про генераторы (`get_db`, `lifespan`, `iter_imports`) и почему собственный
  итератор не нужен; проверка: каждый упомянутый путь и номер строки существует, а все четыре типа
  названы явно.

## 4. Установка через pip

- [x] 4.1 Добавить в `README.md` раздел «Установка» с `pip install .`, `pip install -e .` и явным
  требованием Python 3.15 (рядом с `uv sync`); проверка: команды в разделе совпадают с теми, что
  реально выполнялись в 4.2.
- [x] 4.2 Собрать и проверить артефакт: `uv build` создаёт wheel, в wheel есть пакет `testlab/`,
  `entry_points.txt` с `testlab` и `testlab-init-db`, в `METADATA` — `Requires-Python: >=3.15`;
  wheel ставится в одноразовый venv командой `uv pip install --no-deps`, в его `Scripts` появляются
  оба консольных скрипта; проверка: перечисленные файлы и скрипты найдены, вывод команд приложен в
  отчёт о выполнении.
- [x] 4.3 Удалить проверочные каталоги (`dist/`, одноразовый venv, `.uv-cache`) и убедиться, что
  `git status` не содержит артефактов сборки.

## 5. Синхронизация правил разработки

- [x] 5.1 Обновить `AGENTS.md`: строка `uv run mypy` в таблице команд (с вариантом запуска в
  песочнице), требование «новый код в `src/` проходит `mypy`» в разделе типизации; проверка:
  команда из таблицы выполняется и даёт тот же результат, что ручной запуск.

## 6. Интеграционная проверка

- [x] 6.1 Прогнать полный набор проверок: `uv run ruff check .`, `uv run mypy`,
  `uv run pytest -q`; проверка: все три зелёные, отчёт содержит итоговые строки каждого прогона.
- [x] 6.2 Пройти чеклист качества заново и зафиксировать для каждого пункта файл и строку (README —
  коллекции, mypy, pytest, `pyproject.toml`, путь установки); проверка: ни один пункт не остался без
  адреса в коде или документации.

## Workflow follow-up

- Заархивировать изменение после ревью артефактов и выполнения задач.
