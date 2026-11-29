import type {
  LoginResponse,
  MaterialDetailOut,
  MaterialOut,
  QuestionOut,
  TestOut,
  UserOut,
} from "../api/types";

export const teacherUser: UserOut = {
  id: "11111111-1111-1111-1111-111111111111",
  username: "lidia",
  full_name: "Лидия",
  role: "teacher",
  created_at: "2026-11-24T10:15:30Z",
};

export const studentUser: UserOut = {
  id: "33333333-3333-3333-3333-333333333333",
  username: "student",
  full_name: "Студент",
  role: "student",
  created_at: "2026-11-24T10:15:30Z",
};

export const loginResponse: LoginResponse = {
  ...teacherUser,
  access_token: teacherUser.id,
  token_type: "bearer",
};

export const material: MaterialOut = {
  id: "22222222-2222-2222-2222-222222222222",
  title: "Лекция 3. Базы данных",
  filename: "lecture3.pdf",
  is_uploaded: true,
  created_at: "2026-11-24T10:15:30Z",
};

export const closedQuestion: QuestionOut = {
  id: "44444444-4444-4444-4444-444444444444",
  type: "closed",
  text: "Что такое первичный ключ?",
  points: 1,
  order_index: 1,
  reference_answer: null,
  options: [
    { id: "55555555-5555-5555-5555-555555555555", text: "Уникальный идентификатор строки", is_correct: true, order_index: 1 },
    { id: "66666666-6666-6666-6666-666666666666", text: "Индекс таблицы", is_correct: false, order_index: 2 },
  ],
};

export const openQuestion: QuestionOut = {
  id: "77777777-7777-7777-7777-777777777777",
  type: "open",
  text: "Объясните разницу между INNER и LEFT JOIN",
  points: 3,
  order_index: 2,
  reference_answer: "INNER возвращает только совпадения, LEFT — все строки левой таблицы",
  options: [],
};

export const testExample: TestOut = {
  id: "88888888-8888-8888-8888-888888888888",
  title: "Итоговый тест по лекции 3",
  status: "draft",
  generation_params: { model: "GigaChat-3-Ultra", closed_count: 1, open_count: 1, options_count: 2 },
  questions: [closedQuestion, openQuestion],
};

export const materialWithTest: MaterialDetailOut = { ...material, test: testExample };

export const materialWithoutTest: MaterialDetailOut = { ...material, test: null };
