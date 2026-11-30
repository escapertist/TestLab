import { request } from "./http";
import type { AssignmentCreateRequest, AssignmentListOut, MyAssignmentListOut } from "./types";

export function listTestAssignments(testId: string): Promise<AssignmentListOut> {
  return request<AssignmentListOut>(`/tests/${testId}/assignments`);
}

export function assignStudents(testId: string, studentIds: string[]): Promise<AssignmentListOut> {
  const body: AssignmentCreateRequest = { student_ids: [...new Set(studentIds)] };
  return request<AssignmentListOut>(`/tests/${testId}/assignments`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function cancelAssignment(assignmentId: string): Promise<void> {
  return request<void>(`/assignments/${assignmentId}`, { method: "DELETE" });
}

export function listMyAssignments(): Promise<MyAssignmentListOut> {
  return request<MyAssignmentListOut>("/assignments/my");
}
