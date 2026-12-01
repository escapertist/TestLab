export type UserRole = "teacher" | "student";
export type TestStatus = "draft" | "published" | "archived";
export type QuestionType = "closed" | "open";
export type ResultStatus = "in_progress" | "auto_checked" | "graded";

export interface UserOut {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface LoginResponse extends UserOut {
  access_token: string;
  token_type: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  full_name: string;
  role: UserRole;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ClosedOptionOut {
  id: string;
  text: string;
  is_correct: boolean;
  order_index: number;
}

export interface QuestionOut {
  id: string;
  type: QuestionType;
  text: string;
  points: number;
  order_index: number;
  reference_answer: string | null;
  options: ClosedOptionOut[];
}

export interface QuestionOptionInput {
  text: string;
  is_correct: boolean;
}

export interface QuestionCreateRequest {
  type: QuestionType;
  text: string;
  options?: QuestionOptionInput[];
  reference_answer?: string;
}

export interface QuestionUpdateRequest {
  text?: string;
  options?: QuestionOptionInput[];
  reference_answer?: string;
}

export interface QuestionDeletedOut {
  test_deleted: boolean;
}

export interface TestOut {
  id: string;
  material_id: string;
  material_title: string;
  title: string;
  status: TestStatus;
  generation_params: Record<string, unknown>;
  created_at: string;
  questions: QuestionOut[];
}

export interface TestSummaryOut {
  id: string;
  material_id: string;
  material_title: string;
  title: string;
  status: TestStatus;
  created_at: string;
}

export interface TestListOut {
  items: TestSummaryOut[];
  total: number;
}

export interface TestUpdateRequest {
  title: string;
}

export interface MaterialOut {
  id: string;
  title: string;
  filename: string;
  is_uploaded: boolean;
  created_at: string;
}

export interface MaterialDetailOut extends MaterialOut {
  test: TestOut | null;
}

export interface MaterialListOut {
  items: MaterialOut[];
  total: number;
}

export interface TestCreateRequest {
  title: string | null;
  closed_count: number;
  open_count: number;
  options_count: number;
}

export interface CheckItemRequest {
  question_id: string;
  question: string;
  correct_answer: string;
  user_answer: string;
}

export interface CheckResult extends CheckItemRequest {
  is_correct: boolean;
}

export interface CheckResponse {
  answers: CheckResult[];
}

export interface UserSummaryOut {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
}

export interface UserListOut {
  items: UserSummaryOut[];
  total: number;
}

export interface AssignmentCreateRequest {
  student_ids: string[];
}

export interface AssignmentOut {
  id: string;
  test_id: string;
  student: UserSummaryOut;
  created_at: string;
}

export interface AssignmentListOut {
  items: AssignmentOut[];
  total: number;
}

export interface MyAssignmentOut {
  id: string;
  test_id: string;
  test_title: string;
  test_status: TestStatus;
  created_at: string;
  result_id: string | null;
  result_status: ResultStatus | null;
}

export interface MyAssignmentListOut {
  items: MyAssignmentOut[];
  total: number;
}

export interface AttemptOptionOut {
  id: string;
  text: string;
  order_index: number;
}

export interface AttemptQuestionOut {
  id: string;
  type: QuestionType;
  text: string;
  points: number;
  order_index: number;
  options: AttemptOptionOut[];
}

export interface AttemptAnswerOut {
  question_id: string;
  selected_option_id: string | null;
  answer_text: string | null;
}

export interface AnswerSaveRequest {
  selected_option_id?: string;
  answer_text?: string;
}

export interface ResultOut {
  id: string;
  assignment_id: string;
  test_id: string;
  status: ResultStatus;
  auto_score: number | null;
  final_score: number | null;
}

export interface ResultDetailOut extends ResultOut {
  test_title: string;
  questions: AttemptQuestionOut[];
  answers: AttemptAnswerOut[];
}

export interface TeacherResultOut extends ResultOut {
  test_title: string;
  student: UserSummaryOut;
  graded_at: string | null;
  created_at: string;
}

export interface ResultListOut {
  items: TeacherResultOut[];
  total: number;
}

export interface TeacherAnswerOut {
  id: string;
  question_id: string;
  selected_option_id: string | null;
  answer_text: string | null;
  is_correct_auto: boolean | null;
  llm_score: number | null;
  llm_feedback: string | null;
  teacher_score: number | null;
  teacher_comment: string | null;
}

export interface ResultReviewItemOut {
  question: QuestionOut;
  answer: TeacherAnswerOut | null;
}

export interface ResultReviewOut extends TeacherResultOut {
  items: ResultReviewItemOut[];
}

export interface AnswerGradeRequest {
  teacher_score: number;
  teacher_comment?: string | null;
}

export interface HealthOut {
  status: string;
}
