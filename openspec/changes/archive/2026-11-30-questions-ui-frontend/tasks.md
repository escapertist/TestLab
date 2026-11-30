# Tasks

## 1. Слой запросов и типы под вопросы

- [x] 1.1 Дополнить `frontend/src/api/types.ts`: `QuestionOptionInput`, `QuestionCreateRequest`, `QuestionUpdateRequest`, `QuestionDeletedOut`; проверить `cmd /c "node_modules\.bin\tsc.cmd --noEmit"`
- [x] 1.2 Реализовать `frontend/src/api/questions.ts`: `addQuestion`, `updateQuestion`, `deleteQuestion(questionId, cascade)`, константа `MAX_QUESTIONS = 20`; проверить, что запросы идут на `/api/tests/{testId}/questions` и `/api/questions/{questionId}`, правка отправляет только переданные поля, `cascade=true` попадает в query, а `deleteQuestion` возвращает `{test_deleted}`
- [x] 1.3 Покрыть `addQuestion`, `updateQuestion` и `deleteQuestion` в `frontend/src/api/questions.test.ts` (путь, метод, тело, `?cascade=true`, разбор `{test_deleted}`) и убедиться, что `cmd /c "node_modules\.bin\vitest.cmd run"` проходит
- [x] 1.4 Привести фикстуры `frontend/src/test/fixtures.ts` к контракту: `points: 1` у `openQuestion`, фикстуры созданного вопроса и ответа на удаление; проверить, что существующие тесты компонентов проходят без правок ожиданий

## 2. Компоненты вопроса

- [x] 2.1 Вынести разметку одного вопроса из `frontend/src/components/TestCard.tsx` в `frontend/src/components/QuestionCard.tsx`: закрытый с отметкой верного варианта, открытый с эталоном, действия `Изменить` и `Удалить` только при переданных обработчиках
- [x] 2.2 Покрыть `QuestionCard` тестом: закрытый вопрос показывает верный вариант, открытый — эталон, без обработчиков кнопок действий нет; `cmd /c "node_modules\.bin\vitest.cmd run"` проходит
- [x] 2.3 Перевести `TestCard` на `QuestionCard` с пробросом пропсов и проверить, что `frontend/src/components/TestCard.test.tsx` проходит без изменения ожидаемых подписей

## 3. Диалог создания и правки вопроса

- [x] 3.1 Реализовать `frontend/src/components/QuestionDialog.tsx`: режим создания (выбор типа, пустые поля) и правки (тип показан без возможности смены, поля заполнены из вопроса), поле текста, редактор вариантов с добавлением и удалением строк и переключателем верного, поле эталона для открытого
- [x] 3.2 Реализовать клиентскую проверку состава и запрет сохранения без изменений: непустой текст, не меньше двух непустых вариантов у `closed`, ровно один верный, непустой эталон у `open`, поля совпадают с исходным вопросом — кнопка недоступна; проверить сценариями в `frontend/src/components/QuestionDialog.test.tsx`
- [x] 3.3 Собирать тело запроса по типу и фактическим изменениям: `closed` — `text` и/или `options` целиком, `open` — `text` и/или `reference_answer`, поля чужого типа не отправляются; проверить тестом на перехваченное тело в `QuestionDialog.test.tsx`
- [x] 3.4 Показывать `400` и `422` текстом сервера, не теряя введённые значения, и закрывать диалог только после успешного ответа; проверить тестом на `400` и на сохранение формы открытой
- [x] 3.5 Убедиться, что `cmd /c "node_modules\.bin\tsc.cmd --noEmit"` и `cmd /c "node_modules\.bin\vitest.cmd run"` проходят после блока

## 4. Карточка черновика как редактор

- [x] 4.1 Подключить в `frontend/src/pages/TestDetailPage.tsx` список `QuestionCard` с действиями и кнопку «Добавить вопрос», недоступную при `MAX_QUESTIONS` с подсказкой о пределе; обновлять `["test", id]` локально из ответа `POST`/`PATCH`
- [x] 4.2 Покрыть добавление и правку в `frontend/src/pages/TestDetailPage.test.tsx`: новый вопрос появляется последним, изменённый текст виден в карточке, при 20 вопросах кнопка недоступна
- [x] 4.3 Реализовать удаление вопроса через `ConfirmDialog`: обычный запрос без каскада, для единственного вопроса — предупреждение об удалении теста и `cascade=true`; при `test_deleted: true` инвалидировать `["tests"]`, `["material", materialId]`, убрать `["test", id]` и перейти в карточку материала
- [x] 4.4 Покрыть удаление тестами: удаление одного из нескольких, каскад последнего с переходом на материал, отказ от удаления без запроса, `409` с текстом сервера и перезапросом карточки; убедиться, что каскад проверяется через `call.url`, а `cmd /c "node_modules\.bin\vitest.cmd run"` проходит
- [x] 4.5 Убедиться, что для `published` и `archived` действий над вопросами нет в разметке, и покрыть это тестом в `TestDetailPage.test.tsx`

## 5. Интеграционная проверка

- [x] 5.1 Прогнать в `frontend/` `cmd /c "node_modules\.bin\tsc.cmd --noEmit"`, `cmd /c "node_modules\.bin\vitest.cmd run"` и `cmd /c "node_modules\.bin\vite.cmd build"` и убедиться, что все три команды завершаются без ошибок
- [x] 5.2 Проверить сквозной сценарий на запущенном API (`npm run dev` + `python -m testlab`): черновик -> добавить открытый и закрытый вопрос -> изменить формулировку и варианты -> удалить один вопрос -> удалить последний с подтверждением -> карточка материала отдаёт `test: null`

## Workflow follow-up

- Архивировать `tests-ui-frontend` первым: этот change дописывает дельту в ту же `web-ui`.
- Заархивировать этот change после проверки спеки и убедиться, что все пять требований попали в `openspec/specs/web-ui/spec.md`, а требования `tests-ui-frontend` при этом не потерялись.
