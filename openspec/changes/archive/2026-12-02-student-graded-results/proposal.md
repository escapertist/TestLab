# Proposal

## Why

Цепочка оценки обрывается на преподавателе: он ставит баллы, но студент об этом не узнаёт. В списке
назначений нет ни статуса проверки, ни балла, а на экране попытки показывается только «проверка
завершена». Разбора по вопросам и комментариев преподавателя не существует ни в одной студенческой
схеме, хотя `final_score`, `teacher_score` и `teacher_comment` уже хранятся в БД. Студент не может
понять, за что потерял баллы, и вынужден спрашивать преподавателя вручную.

## What Changes

- `GET /assignments/my`: элемент списка получает `final_score` и `max_score` — сумму `points` вопросов
  теста. Карточка назначения показывает «7 из 10» только при статусе `graded`.
- `GET /results/{result_id}`: элемент `answers` получает `score` — выставленные баллы за вопрос
  (закрытый: `points` или `0`; открытый: `teacher_score`) — и `teacher_comment`. Оба поля заполняются
  только при статусе `graded`; до проверки они `null`.
- Явный запрет в спеке: `llm_score`, `llm_feedback`, `reference_answer`, `is_correct` и
  `is_correct_auto` студенту SHALL NOT отдаваться. Вердикт модели — подсказка преподавателю, а не студенту.
- UI: карточка назначения получает подпись состояния — «Надо сделать» (попытки нет или она
  `in_progress`), «На проверке» (`auto_checked`), «Тест проверен» (`graded`).
- UI: экран попытки в статусе `graded` показывает итог «X из Y» и разбор по каждому вопросу — балл,
  вердикт «верно/неверно» у закрытого, комментарий преподавателя у открытого.
- Снятие прежнего запрета «баллы, баллы за вопрос и отметки правильности SHALL NOT показываться» в
  `web-ui` и согласование с ним требования о сданной попытке.
- Список назначений и экран попытки перезапрашиваются при открытии, иначе выставленный балл не виден
  из-за кэша `staleTime: 30_000`.

Вне области: пересдача, показ правильного варианта закрытого вопроса, показ вердикта и комментария
модели студенту, дробные баллы, изменение правил оценивания, realtime-обновление без перезагрузки.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `attempts`: состояние попытки отдаёт `score` и `teacher_comment` по каждому ответу после проверки и
  явно запрещает `llm_*` и эталоны в студенческом ответе.
- `assignments`: `GET /assignments/my` отдаёт `final_score` и `max_score` для карточки назначения.
- `web-ui`: карточка назначения показывает состояние проверки и балл, экран проверенной попытки —
  итог и разбор по вопросам с комментариями преподавателя.

## Impact

- `src/testlab/schemas/assignment.py`, `src/testlab/schemas/result.py` — новые поля.
- `src/testlab/services/assignment.py` — `StudentAssignment.max_score` из уже загруженных вопросов теста.
- `src/testlab/services/result.py` — `AttemptDetail` со баллами по вопросам, заполняемыми только для `graded`.
- `src/testlab/routers/assignment.py`, `src/testlab/routers/result.py` — передача новых полей.
- `frontend/src/api/types.ts`, `frontend/src/pages/MyAssignmentsPage.tsx`,
  `frontend/src/pages/AttemptPage.tsx`, `frontend/src/components/ResultStatusBadge.tsx` — отображение.
- `frontend/src/pages/AttemptPage.test.tsx`, `frontend/src/app.e2e.test.tsx`, `frontend/src/test/fixtures.ts` —
  тест `AttemptPage.test.tsx` сейчас прямо утверждает отсутствие баллов, его надо переписать.
- `docs/API.md` — формы ответов `GET /assignments/my` и `GET /results/{result_id}`.
- Схема БД не меняется, миграция и `testlab-init-db --reset` не нужны.
