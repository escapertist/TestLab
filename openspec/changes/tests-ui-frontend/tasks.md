# Tasks

## 1. Вернуть фронтенд в рабочую ветку

- [ ] 1.1 Смержить `T-5` в текущую ветку и убедиться, что `frontend/src`, `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json` присутствуют, а `.gitignore` содержит `node_modules/`, `frontend/dist/`, `frontend/.npm-cache/`
- [ ] 1.2 Снять с индекса `frontend/node_modules` и `frontend/.npm-cache` (`git rm -r --cached`), закоммитить и проверить, что `git status` не показывает эти пути ни как изменённые, ни как новые
- [ ] 1.3 Выполнить `cmd /c "npm install --cache .npm-cache"` в `frontend/` и проверить, что `cmd /c "node_modules\.bin\vitest.cmd run"` проходит на исходном коде `T-5`

## 2. Слой запросов и типы под новые эндпоинты

- [ ] 2.1 Дополнить `src/api/types.ts`: `TestSummaryOut`, `TestListOut`, `TestUpdateRequest`, поля `material_id` и `created_at` в `TestOut`; проверить компиляцию через `cmd /c "node_modules\.bin\tsc.cmd --noEmit"`
- [ ] 2.2 Реализовать в `src/api/tests.ts` функции `listTests`, `getTest`, `renameTest`, `publishTest`, `archiveTest`, `restoreTest`, `deleteTest` рядом с существующим `generateTest`; проверить, что запросы идут на `/api/tests...`, `PATCH` отправляет только `title`, а `deleteTest` не парсит тело ответа `204`
- [ ] 2.3 Покрыть `listTests` и `renameTest` тестами в `src/api/tests.test.ts` (квери-строка с `material_id`, `status`, `limit`, `offset`) и убедиться, что `cmd /c "node_modules\.bin\vitest.cmd run"` проходит

## 3. Компоненты статуса, сводки и пагинации

- [ ] 3.1 Вынести подписи и стили статуса из `src/components/TestCard.tsx` в `src/components/TestStatusBadge.tsx`, перевести `TestCard` на него и проверить, что существующие тесты `TestCard` и `MaterialPage` проходят без правки ожидаемых подписей
- [ ] 3.2 Реализовать `src/components/TestSummaryCard.tsx` (название, статус, дата создания, переход в карточку теста, без вопросов) и покрыть его тестом, который проверяет отсутствие текста вопросов в сводке
- [ ] 3.3 Добавить `Pagination` проп подписи и проверить тестом, что блок тестов пишет «Тестов: N», а блок материалов — прежний текст

## 4. Карточка материала как точка входа в тесты

- [ ] 4.1 Заменить превью `TestCard` в `src/pages/MaterialPage.tsx` на блок «Тесты (N)» со списком `TestSummaryCard` (запрос `listTests` с `material_id`, страница 20) и показать пагинацию только при `total > 20`
- [ ] 4.2 Сделать действие создания теста доступным и при пустом списке, и при существующих тестах; убрать из `GenerateTestDialog` ветку `409`/`onConflict` и связанный алерт, после успеха инвалидировать `["tests", materialId]` и `["material", materialId]`
- [ ] 4.3 Переписать `src/pages/MaterialPage.test.tsx`: пустое состояние с кнопкой добавления, список из двух сводок со счётчиком, сохранение доступности добавления при существующих тестах — и убедиться, что тест проходит

## 5. Карточка теста и действия над ней

- [ ] 5.1 Добавить маршрут `/tests/:testId` в `src/App.tsx` и реализовать `src/pages/TestDetailPage.tsx`: загрузка через `getTest`, вопросы и эталонные ответы, возврат к материалу по `material_id`
- [ ] 5.2 Показать действия по статусу (`draft` — переименование/публикация/удаление, `published` — архив/удаление, `archived` — восстановление/удаление) с инвалидацией `["test", id]`, `["tests"]` и `["material", materialId]`; проверить, что недоступные для статуса действия отсутствуют в разметке
- [ ] 5.3 Реализовать инлайн-переименование черновика (`maxLength=255`, отключённое сохранение при пустом названии) и покрыть его тестом на успешное сохранение и на отсутствие формы у `published`
- [ ] 5.4 Реализовать удаление через `ConfirmDialog` с возвратом в карточку материала и состояния ошибок: `404` — «тест не найден» с переходом к материалам, `403` — «недостаточно прав», `409` — сообщение сервера и повторная загрузка карточки
- [ ] 5.5 Покрыть `TestDetailPage` тестами (`src/pages/TestDetailPage.test.tsx`): черновик с переименованием и публикацией, опубликованный с архивированием, архивный с восстановлением, удаление с подтверждением, `404` — и убедиться, что `cmd /c "node_modules\.bin\vitest.cmd run"` проходит

## 6. Интеграционная проверка

- [ ] 6.1 Прогнать `cmd /c "node_modules\.bin\tsc.cmd --noEmit"`, `cmd /c "node_modules\.bin\vitest.cmd run"` и `cmd /c "node_modules\.bin\vite.cmd build"` в `frontend/` и убедиться, что все три команды завершаются без ошибок
- [ ] 6.2 Проверить сквозной сценарий на запущенном API (`npm run dev` + `python -m testlab`): материал без тестов -> создание -> сводка -> переименование -> публикация -> архив -> восстановление -> удаление -> счётчик вернулся к нулю

## Workflow follow-up

- Заархивировать change после выполнения задач и проверки спеки.
- Проверить, что архивированная capability `tests-ui` попала в `openspec/specs/tests-ui/spec.md`.
