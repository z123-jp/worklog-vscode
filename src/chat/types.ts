export type ActionType =
  | 'createProject'
  | 'createGoal'
  | 'createItem'
  | 'changeStatus'
  | 'deleteProject'
  | 'deleteGoal'
  | 'deleteItem'
  | 'query'
  | 'generateReport';

export interface CreateProjectAction {
  type: 'createProject';
  name: string;
}

export interface CreateGoalAction {
  type: 'createGoal';
  projectName: string;
  name: string;
}

export interface CreateItemAction {
  type: 'createItem';
  projectName: string;
  goalName: string;
  title: string;
  priority?: 'low' | 'medium' | 'high';
}

export interface ChangeStatusAction {
  type: 'changeStatus';
  projectName: string;
  goalName?: string;
  itemTitle: string;
  newStatus: 'todo' | 'in-progress' | 'done';
}

export interface DeleteProjectAction {
  type: 'deleteProject';
  name: string;
}

export interface DeleteGoalAction {
  type: 'deleteGoal';
  projectName: string;
  name: string;
}

export interface DeleteItemAction {
  type: 'deleteItem';
  projectName: string;
  goalName: string;
  title: string;
}

export interface QueryAction {
  type: 'query';
  filter?: string;
}

export interface GenerateReportAction {
  type: 'generateReport';
  weekOffset?: number;
}

export type ChatAction =
  | CreateProjectAction
  | CreateGoalAction
  | CreateItemAction
  | ChangeStatusAction
  | DeleteProjectAction
  | DeleteGoalAction
  | DeleteItemAction
  | QueryAction
  | GenerateReportAction;

export interface ParsedResponse {
  actions: ChatAction[];
  reply: string;
}
