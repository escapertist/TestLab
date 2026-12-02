import type {
  AssignmentListOut,
  AssignmentOut,
  AttemptQuestionOut,
  LoginResponse,
  MaterialDetailOut,
  MaterialOut,
  MyAssignmentListOut,
  MyAssignmentOut,
  QuestionDeletedOut,
  QuestionOut,
  ResultDetailOut,
  ResultListOut,
  ResultOut,
  ResultReviewOut,
  TeacherAnswerOut,
  TeacherResultOut,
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
  material_title: material.title,
  title: "Итоговый тест по лекции 3",
  status: "draft",
  generation_params: { model: "GigaChat-3-Ultra", closed_count: 1, open_count: 1, options_count: 2 },
  created_at: "2026-11-24T10:20:00Z",
  questions: [closedQuestion, openQuestion],
};

export const testSummary: TestSummaryOut = {
  id: testExample.id,
  material_id: material.id,
  material_title: material.title,
  title: testExample.title,
  status: "draft",
  created_at: testExample.created_at,
};

export const assignedTestSummary: TestSummaryOut = {
  ...testSummary,
  id: "99999999-9999-9999-9999-999999999999",
  title: "Зачётный тест по лекции 2",
  status: "assigned",
  created_at: "2026-11-20T08:00:00Z",
};

export const testList: TestListOut = { items: [testSummary, assignedTestSummary], total: 2 };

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

export const myAssignment: MyAssignmentOut = {
  id: assignmentItem.id,
  test_id: testExample.id,
  test_title: testExample.title,
  created_at: assignmentItem.created_at,
  result_id: null,
  result_status: null,
  final_score: null,
  max_score: 2,
};

export const myAssignmentList: MyAssignmentListOut = { items: [myAssignment], total: 1 };

export const attemptClosedQuestion: AttemptQuestionOut = {
  id: closedQuestion.id,
  type: "closed",
  text: closedQuestion.text,
  points: closedQuestion.points,
  order_index: closedQuestion.order_index,
  options: [
    {
      id: closedQuestion.options[0].id,
      text: closedQuestion.options[0].text,
      order_index: closedQuestion.options[0].order_index,
    },
    {
      id: closedQuestion.options[1].id,
      text: closedQuestion.options[1].text,
      order_index: closedQuestion.options[1].order_index,
    },
  ],
};

export const attemptOpenQuestion: AttemptQuestionOut = {
  id: openQuestion.id,
  type: "open",
  text: openQuestion.text,
  points: openQuestion.points,
  order_index: openQuestion.order_index,
  options: [],
};

export const attemptId = "13131313-1313-1313-1313-131313131313";

export const attemptDetail: ResultDetailOut = {
  id: attemptId,
  assignment_id: myAssignment.id,
  test_id: testExample.id,
  status: "in_progress",
  auto_score: null,
  final_score: null,
  test_title: testExample.title,
  questions: [attemptClosedQuestion, attemptOpenQuestion],
  answers: [],
};

export const submittedAttemptDetail: ResultDetailOut = {
  ...attemptDetail,
  status: "auto_checked",
  auto_score: 1,
  answers: [
    {
      question_id: attemptClosedQuestion.id,
      selected_option_id: attemptClosedQuestion.options[0].id,
      answer_text: null,
      score: null,
      teacher_comment: null,
    },
    {
      question_id: attemptOpenQuestion.id,
      selected_option_id: null,
      answer_text: "Ответ студента",
      score: null,
      teacher_comment: null,
    },
  ],
};

export const gradedAttemptDetail: ResultDetailOut = {
  ...submittedAttemptDetail,
  status: "graded",
  final_score: 1.5,
  answers: [
    {
      question_id: attemptClosedQuestion.id,
      selected_option_id: attemptClosedQuestion.options[0].id,
      answer_text: null,
      score: 1,
      teacher_comment: null,
    },
    {
      question_id: attemptOpenQuestion.id,
      selected_option_id: null,
      answer_text: "Ответ студента",
      score: 0.5,
      teacher_comment: "Не хватает примера",
    },
  ],
};

export const startedAttempt: ResultOut = {
  id: attemptId,
  assignment_id: myAssignment.id,
  test_id: testExample.id,
  status: "in_progress",
  auto_score: null,
  final_score: null,
};

export const submittedAttempt: ResultOut = {
  ...startedAttempt,
  status: "auto_checked",
  auto_score: 1,
};

export const continuedAssignment: MyAssignmentOut = {
  ...myAssignment,
  id: "14141414-1414-1414-1414-141414141414",
  test_title: "Тест в процессе",
  result_id: attemptId,
  result_status: "in_progress",
};

export const submittedAssignment: MyAssignmentOut = {
  ...myAssignment,
  id: "15151515-1515-1515-1515-151515151515",
  test_title: "Сданный тест",
  result_id: submittedAttemptDetail.id,
  result_status: "auto_checked",
};

export const gradedAssignment: MyAssignmentOut = {
  ...myAssignment,
  id: "18181818-1818-1818-1818-181818181818",
  test_title: "Проверенный тест",
  result_id: gradedAttemptDetail.id,
  result_status: "graded",
  final_score: 1.5,
};

export const myAssignmentsInThreeStates: MyAssignmentListOut = {
  items: [myAssignment, continuedAssignment, submittedAssignment],
  total: 3,
};

export const myAssignmentsInFourStates: MyAssignmentListOut = {
  items: [myAssignment, continuedAssignment, submittedAssignment, gradedAssignment],
  total: 4,
};

export const closedTeacherAnswer: TeacherAnswerOut = {
  id: "16161616-1616-1616-1616-161616161616",
  question_id: closedQuestion.id,
  selected_option_id: closedQuestion.options[0].id,
  answer_text: null,
  is_correct_auto: true,
  llm_score: null,
  llm_feedback: null,
  teacher_score: null,
  teacher_comment: null,
};

export const openTeacherAnswer: TeacherAnswerOut = {
  id: "17171717-1717-1717-1717-171717171717",
  question_id: openQuestion.id,
  selected_option_id: null,
  answer_text: "INNER отдаёт только совпадения",
  is_correct_auto: null,
  llm_score: 1,
  llm_feedback: "Ответ верный, но без примера",
  teacher_score: null,
  teacher_comment: null,
};

export const teacherResult: TeacherResultOut = {
  id: attemptId,
  assignment_id: myAssignment.id,
  test_id: testExample.id,
  status: "auto_checked",
  auto_score: 1,
  final_score: null,
  test_title: testExample.title,
  student: studentSummary,
  graded_at: null,
  created_at: "2026-11-24T11:00:00Z",
};

export const gradedTeacherResult: TeacherResultOut = {
  ...teacherResult,
  status: "graded",
  final_score: 2,
  graded_at: "2026-11-25T09:15:00Z",
};

export const teacherResultList: ResultListOut = { items: [teacherResult], total: 1 };

export const reviewDetail: ResultReviewOut = {
  ...teacherResult,
  items: [
    { question: closedQuestion, answer: closedTeacherAnswer },
    { question: openQuestion, answer: openTeacherAnswer },
  ],
};

export const gradedReviewDetail: ResultReviewOut = {
  ...gradedTeacherResult,
  items: [
    { question: closedQuestion, answer: closedTeacherAnswer },
    {
      question: openQuestion,
      answer: { ...openTeacherAnswer, teacher_score: 1, teacher_comment: "Засчитано" },
    },
  ],
};

export const reviewWithSkippedOpenAnswer: ResultReviewOut = {
  ...teacherResult,
  items: [
    { question: closedQuestion, answer: closedTeacherAnswer },
    { question: openQuestion, answer: null },
  ],
};
