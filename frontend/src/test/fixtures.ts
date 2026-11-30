import type {
  AssignmentListOut,
  AssignmentOut,
  LoginResponse,
  MaterialDetailOut,
  MaterialOut,
  MyAssignmentListOut,
  QuestionDeletedOut,
  QuestionOut,
  TestListOut,
  TestOut,
  TestSummaryOut,
  UserListOut,
  UserOut,
  UserSummaryOut,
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
  points: 1,
  order_index: 2,
  reference_answer: "INNER возвращает только совпадения, LEFT — все строки левой таблицы",
  options: [],
};

export const addedQuestion: QuestionOut = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  type: "closed",
  text: "Что такое транзакция?",
  points: 1,
  order_index: 3,
  reference_answer: null,
  options: [
    { id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", text: "Набор операций целиком", is_correct: true, order_index: 1 },
    { id: "cccccccc-cccc-cccc-cccc-cccccccccccc", text: "Одна строка таблицы", is_correct: false, order_index: 2 },
  ],
};

export const questionDeleted: QuestionDeletedOut = { test_deleted: false };
export const questionDeletedWithTest: QuestionDeletedOut = { test_deleted: true };

export const testExample: TestOut = {
  id: "88888888-8888-8888-8888-888888888888",
  material_id: material.id,
  title: "Итоговый тест по лекции 3",
  status: "draft",
  generation_params: { model: "GigaChat-3-Ultra", closed_count: 1, open_count: 1, options_count: 2 },
  created_at: "2026-11-24T10:20:00Z",
  questions: [closedQuestion, openQuestion],
};

export const testSummary: TestSummaryOut = {
  id: testExample.id,
  material_id: material.id,
  title: testExample.title,
  status: "draft",
  created_at: testExample.created_at,
};

export const publishedTestSummary: TestSummaryOut = {
  ...testSummary,
  id: "99999999-9999-9999-9999-999999999999",
  title: "Зачётный тест по лекции 2",
  status: "published",
  created_at: "2026-11-20T08:00:00Z",
};

export const testList: TestListOut = { items: [testSummary, publishedTestSummary], total: 2 };

export const materialWithTest: MaterialDetailOut = { ...material, test: testExample };

export const materialWithoutTest: MaterialDetailOut = { ...material, test: null };

export const studentSummary: UserSummaryOut = {
  id: "dddddddd-dddd-dddd-dddd-dddddddddddd",
  username: "petrov",
  full_name: "Петров Иван",
  role: "student",
};

export const secondStudent: UserSummaryOut = {
  id: "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee",
  username: "sidorov",
  full_name: "Сидоров Пётр",
  role: "student",
};

export const studentList: UserListOut = { items: [studentSummary, secondStudent], total: 2 };

export const assignmentItem: AssignmentOut = {
  id: "ffffffff-ffff-ffff-ffff-ffffffffffff",
  test_id: testExample.id,
  student: studentSummary,
  created_at: "2026-11-24T10:30:00Z",
};

export const secondAssignmentItem: AssignmentOut = {
  ...assignmentItem,
  id: "12121212-1212-1212-1212-121212121212",
  student: secondStudent,
};

export const assignmentList: AssignmentListOut = { items: [assignmentItem], total: 1 };

export const myAssignmentList: MyAssignmentListOut = {
  items: [
    {
      id: assignmentItem.id,
      test_id: testExample.id,
      test_title: testExample.title,
      test_status: "published",
      created_at: assignmentItem.created_at,
    },
  ],
  total: 1,
};
