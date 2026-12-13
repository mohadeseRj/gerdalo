/**
 * User profile tasks list – GET /api/{lang}/v1/users/profile/tasks
 * and PATCH /api/{lang}/v1/users/profile/tasks/{task_id}/status
 */
export type ProfileTaskStatus = "To do" | "In progress" | "Done";

export interface UserProfileTask {
  task_id: number;
  ongoing_project: string;
  task: string;
  due_date: string | null;
  status: ProfileTaskStatus;
}

export interface UserProfileTasksResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: UserProfileTask[];
}

export interface UserProfileTaskStatusUpdateResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: UserProfileTask;
}
