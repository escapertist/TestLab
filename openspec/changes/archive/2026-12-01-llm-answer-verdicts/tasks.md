# Tasks

## 1. Слой модели

- [x] 1.1 Добавить в `src/testlab/llm/client.py` повтор вызова при `RateLimitError`: не больше трёх
      попыток, пауза из `retry_after` либо нарастающая; проверить `tests/llm/test_client.py` — повтор
      после `429` и отсутствие повтора на прочих ошибках
- [x] 1.2 Уточнить `build_check_prompt` в `src/testlab/llm/prompt.py`: аргумент модели привязывается
      к ответу студента и эталону, для пустого ответа — что должно было быть; проверить
      `tests/llm/test_client.py` — промпт содержит вопрос, эталон и ответ студента

## 2. Проверка при сдаче

- [x] 2.1 Заменить `asyncio.gather` в `ResultService._precheck_open_answers` на последовательную
      проверку с изоляцией сбоя по каждому ответу; проверить `tests/services/test_result_service.py` —
      сбой одного вердикта не мешает заполнению остальных
- [x] 2.2 Проверить, что повтор сдачи не пересчитывает `llm_*`, а сбой всех вердиктов оставляет их
      `null` при `200`; проверить прогоном `tests/services/test_result_service.py` и
      `tests/api/test_attempts.py`

## 3. Перепроверка по запросу преподавателя

- [x] 3.1 Добавить `GradingService.recheck_answer`: владелец ответа, только открытый вопрос, только
      `auto_checked`, вызов `AnswerChecker`, сохранение `llm_score`/`llm_feedback`; проверить
      `tests/services/test_grading_service.py` — успешный вердикт, `409` на `in_progress` и `graded`,
      `400` на закрытый ответ и проброс `LLMError` при сбое модели
- [x] 3.2 Добавить маршрут `POST /answers/{answer_id}/llm-check` в `routers/grading.py` и передать
      `AnswerChecker` в сервис через `dependencies/grading.py`; проверить `tests/api/test_grading.py` —
      `200` с заполненными `llm_*`, `502` при недоступной модели, `403` для студента, `404` для чужого
      ответа

## 4. Интерфейс проверки

- [x] 4.1 Добавить в `frontend/src/api/grading.ts` вызов `POST /answers/{id}/llm-check`; проверить
      `api/grading.test.ts` — путь, метод и разбор `502`
- [x] 4.2 Показывать в `frontend/src/pages/ReviewPage.tsx` блок «Модель» у каждого открытого ответа:
      балл и аргумент, либо «Модель пока не проверяла этот ответ» с кнопкой «Проверить моделью», без
      кнопок в статусе `graded`; проверить `ReviewPage.test.tsx` — оба состояния, перепроверку и
      ошибку `502`
- [x] 4.3 Оставлять кнопку «Проверить моделью» только при отсутствии вердикта, а при заполненных
      `llm_*` показывать только «Принять оценку модели»; проверить `ReviewPage.test.tsx` — кнопки
      перепроверки нет после получения вердикта

## 5. Документация

- [x] 5.1 Описать `POST /answers/{answer_id}/llm-check` и повтор при `429` в `docs/API.md` и
      `docs/API_detailed.md`, а новый маршрут — в перечне `routers/grading.py` в `AGENTS.md`;
      проверить, что названия путей и кодов совпадают с реализацией

## 6. Сквозная проверка

- [x] 6.1 Прогнать `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` и
      `.\.venv\Scripts\python.exe -m ruff check . --no-cache` — без падений и замечаний
- [x] 6.2 Прогнать `node_modules\.bin\vitest.cmd run` и `node_modules\.bin\tsc.cmd --noEmit` из
      `frontend/` — без падений и ошибок типов

## Workflow follow-up

- Заархивировать change после проверки, если ревью проекта этого требует.
