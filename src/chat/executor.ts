import { ChatAction, CreateProjectAction, CreateGoalAction, CreateItemAction, ChangeStatusAction, DeleteProjectAction, DeleteGoalAction, DeleteItemAction, QueryAction, GenerateReportAction } from './types';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { generateWeeklyReportText, AiConfigWithTemplate } from '../report/generate';
import * as vscode from 'vscode';

export interface ExecutionResult {
  success: boolean;
  message: string;
}

export async function executeActions(
  actions: ChatAction[],
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];
  for (const action of actions) {
    results.push(await executeOne(action, store, changelog));
  }
  return results;
}

async function executeOne(
  action: ChatAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  switch (action.type) {
    case 'createProject':
      return executeCreateProject(action, store, changelog);
    case 'createGoal':
      return executeCreateGoal(action, store, changelog);
    case 'createItem':
      return executeCreateItem(action, store, changelog);
    case 'changeStatus':
      return executeChangeStatus(action, store, changelog);
    case 'deleteProject':
      return executeDeleteProject(action, store, changelog);
    case 'deleteGoal':
      return executeDeleteGoal(action, store, changelog);
    case 'deleteItem':
      return executeDeleteItem(action, store, changelog);
    case 'query':
      return { success: true, message: '查询操作已在回复中展示' };
    case 'generateReport':
      return executeGenerateReport(action, store);
    default:
      return { success: false, message: '未知操作类型' };
  }
}

async function findProject(store: WorklogStore, name: string) {
  const projects = await store.getProjects();
  return projects.find(p => p.name === name && p.status === 'active');
}

async function findGoal(store: WorklogStore, projectId: string, name: string) {
  const goals = await store.getGoals(projectId);
  return goals.find(g => g.name === name);
}

async function findItem(store: WorklogStore, projectId: string, goalId: string, title: string) {
  const items = await store.getItems(projectId, goalId);
  return items.find(i => i.title === title);
}

async function executeCreateProject(
  action: CreateProjectAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await store.createProject(action.name, '');
  await changelog.append({ entityType: 'project', entityId: project.id, action: 'created', oldValue: null, newValue: action.name });
  return { success: true, message: `项目「${action.name}」已创建` };
}

async function executeCreateGoal(
  action: CreateGoalAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.projectName);
  if (!project) return { success: false, message: `项目「${action.projectName}」不存在` };
  const goal = await store.createGoal(project.id, action.name, '');
  await changelog.append({ entityType: 'goal', entityId: goal.id, action: 'created', oldValue: null, newValue: action.name });
  return { success: true, message: `目标「${action.name}」已在项目「${action.projectName}」下创建` };
}

async function executeCreateItem(
  action: CreateItemAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.projectName);
  if (!project) return { success: false, message: `项目「${action.projectName}」不存在` };
  const goal = await findGoal(store, project.id, action.goalName);
  if (!goal) return { success: false, message: `目标「${action.goalName}」在项目「${action.projectName}」下不存在` };
  const item = await store.createItem(project.id, goal.id, action.title, '', action.priority || 'medium');
  await changelog.append({ entityType: 'item', entityId: item.id, action: 'created', oldValue: null, newValue: action.title });
  return { success: true, message: `事项「${action.title}」已在目标「${action.goalName}」下创建` };
}

async function executeChangeStatus(
  action: ChangeStatusAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.projectName);
  if (!project) return { success: false, message: `项目「${action.projectName}」不存在` };

  const goals = await store.getGoals(project.id);
  if (action.goalName) {
    const goal = goals.find(g => g.name === action.goalName);
    if (!goal) return { success: false, message: `目标「${action.goalName}」不存在` };
    const item = await findItem(store, project.id, goal.id, action.itemTitle);
    if (!item) return { success: false, message: `事项「${action.itemTitle}」不存在` };
    const oldStatus = item.status;
    await store.updateItemStatus(project.id, goal.id, item.id, action.newStatus);
    await changelog.append({ entityType: 'item', entityId: item.id, action: 'status_changed', oldValue: oldStatus, newValue: action.newStatus });
    return { success: true, message: `事项「${action.itemTitle}」状态已变更为${action.newStatus}` };
  }

  for (const goal of goals) {
    const item = await findItem(store, project.id, goal.id, action.itemTitle);
    if (item) {
      const oldStatus = item.status;
      await store.updateItemStatus(project.id, goal.id, item.id, action.newStatus);
      await changelog.append({ entityType: 'item', entityId: item.id, action: 'status_changed', oldValue: oldStatus, newValue: action.newStatus });
      return { success: true, message: `事项「${action.itemTitle}」状态已变更为${action.newStatus}` };
    }
  }
  return { success: false, message: `事项「${action.itemTitle}」在项目「${action.projectName}」下未找到` };
}

async function executeDeleteProject(
  action: DeleteProjectAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.name);
  if (!project) return { success: false, message: `项目「${action.name}」不存在` };
  await store.deleteProject(project.id);
  await changelog.append({ entityType: 'project', entityId: project.id, action: 'deleted', oldValue: action.name, newValue: null });
  return { success: true, message: `项目「${action.name}」已删除` };
}

async function executeDeleteGoal(
  action: DeleteGoalAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.projectName);
  if (!project) return { success: false, message: `项目「${action.projectName}」不存在` };
  const goal = await findGoal(store, project.id, action.name);
  if (!goal) return { success: false, message: `目标「${action.name}」不存在` };
  await store.deleteGoal(project.id, goal.id);
  await changelog.append({ entityType: 'goal', entityId: goal.id, action: 'deleted', oldValue: action.name, newValue: null });
  return { success: true, message: `目标「${action.name}」已删除` };
}

async function executeDeleteItem(
  action: DeleteItemAction,
  store: WorklogStore,
  changelog: Changelog,
): Promise<ExecutionResult> {
  const project = await findProject(store, action.projectName);
  if (!project) return { success: false, message: `项目「${action.projectName}」不存在` };
  const goal = await findGoal(store, project.id, action.goalName);
  if (!goal) return { success: false, message: `目标「${action.goalName}」不存在` };
  const item = await findItem(store, project.id, goal.id, action.title);
  if (!item) return { success: false, message: `事项「${action.title}」不存在` };
  await store.deleteItem(project.id, goal.id, item.id);
  await changelog.append({ entityType: 'item', entityId: item.id, action: 'deleted', oldValue: action.title, newValue: null });
  return { success: true, message: `事项「${action.title}」已删除` };
}

async function executeGenerateReport(
  _action: GenerateReportAction,
  store: WorklogStore,
): Promise<ExecutionResult> {
  const config = getAiConfig();
  if (!config.apiKey) {
    return { success: false, message: '请先配置 AI API Key（设置 > worklog.ai.apiKey）' };
  }

  try {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      return { success: false, message: '无法获取工作区路径' };
    }
    const changelog = new Changelog(workspaceRoot);
    await changelog.init();
    const report = await generateWeeklyReportText(store, changelog, config);
    return { success: true, message: report };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `生成周报失败: ${msg}` };
  }
}

function getAiConfig(): AiConfigWithTemplate {
  const cfg = vscode.workspace.getConfiguration('worklog.ai');
  return {
    provider: cfg.get<string>('provider', 'openai') as import('../ai/client').AiConfig['provider'],
    apiKey: cfg.get<string>('apiKey', ''),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    baseUrl: cfg.get<string>('baseUrl', ''),
    promptTemplate: cfg.get<string>('promptTemplate', ''),
  };
}
