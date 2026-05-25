import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { executeActions } from '../chat/executor';
import { ChatAction } from '../chat/types';

// Mock vscode
vi.mock('vscode', () => ({
  workspace: {
    getConfiguration: vi.fn(() => ({
      get: vi.fn((key: string, defaultValue: any) => defaultValue),
    })),
    workspaceFolders: undefined,
  },
}));

describe('chat/executor', () => {
  let store: WorklogStore;
  let changelog: Changelog;
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'worklog-exec-test-'));
    store = new WorklogStore(tmpDir);
    changelog = new Changelog(tmpDir);
    await store.init();
    await changelog.init();
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('should execute createProject action', async () => {
    const actions: ChatAction[] = [
      { type: 'createProject', name: '测试项目' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].message).toContain('测试项目');

    const projects = await store.getProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe('测试项目');
  });

  it('should execute createGoal action', async () => {
    const project = await store.createProject('P1', '');
    const actions: ChatAction[] = [
      { type: 'createGoal', projectName: 'P1', name: '目标1' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);

    const goals = await store.getGoals(project.id);
    expect(goals).toHaveLength(1);
  });

  it('should execute createItem action', async () => {
    const project = await store.createProject('P1', '');
    const goal = await store.createGoal(project.id, 'G1', '');
    const actions: ChatAction[] = [
      { type: 'createItem', projectName: 'P1', goalName: 'G1', title: '任务1', priority: 'high' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);

    const items = await store.getItems(project.id, goal.id);
    expect(items).toHaveLength(1);
    expect(items[0].priority).toBe('high');
  });

  it('should execute changeStatus action', async () => {
    const project = await store.createProject('P1', '');
    const goal = await store.createGoal(project.id, 'G1', '');
    await store.createItem(project.id, goal.id, 'T1', '', 'medium');
    const actions: ChatAction[] = [
      { type: 'changeStatus', projectName: 'P1', itemTitle: 'T1', newStatus: 'done' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);

    const items = await store.getItems(project.id, goal.id);
    expect(items[0].status).toBe('done');
  });

  it('should execute deleteItem action', async () => {
    const project = await store.createProject('P1', '');
    const goal = await store.createGoal(project.id, 'G1', '');
    await store.createItem(project.id, goal.id, 'T1', '', 'medium');
    const actions: ChatAction[] = [
      { type: 'deleteItem', projectName: 'P1', goalName: 'G1', title: 'T1' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);

    const items = await store.getItems(project.id, goal.id);
    expect(items).toHaveLength(0);
  });

  it('should return failure for nonexistent project', async () => {
    const actions: ChatAction[] = [
      { type: 'createGoal', projectName: '不存在', name: 'G1' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(false);
    expect(results[0].message).toContain('不存在');
  });

  it('should skip query actions', async () => {
    const actions: ChatAction[] = [
      { type: 'query', filter: '待办' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].message).toContain('查询');
  });

  it('should execute deleteProject action', async () => {
    await store.createProject('ToDelete', '');
    const actions: ChatAction[] = [
      { type: 'deleteProject', name: 'ToDelete' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);

    const projects = await store.getProjects();
    expect(projects).toHaveLength(0);
  });

  it('should execute deleteGoal action', async () => {
    await store.createProject('P1', '');
    const actions: ChatAction[] = [
      { type: 'deleteGoal', projectName: 'P1', name: 'G1' },
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(false);
  });

  it('should return failure for generateReport without API key', async () => {
    const actions: ChatAction[] = [
      { type: 'generateReport' } as any,
    ];
    const results = await executeActions(actions, store, changelog);
    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(false);
    expect(results[0].message).toContain('API Key');
  });
});
