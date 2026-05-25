import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { WorklogStore } from '../data/store';

describe('WorklogStore', () => {
  let store: WorklogStore;
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'worklog-test-'));
    store = new WorklogStore(tmpDir);
    await store.init();
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  describe('projects', () => {
    it('should start with empty projects', async () => {
      const projects = await store.getProjects();
      expect(projects).toEqual([]);
    });

    it('should create a project', async () => {
      const project = await store.createProject('Test Project', 'A test');
      expect(project.name).toBe('Test Project');
      expect(project.description).toBe('A test');
      expect(project.status).toBe('active');

      const projects = await store.getProjects();
      expect(projects).toHaveLength(1);
      expect(projects[0].id).toBe(project.id);
    });

    it('should delete a project', async () => {
      const project = await store.createProject('To Delete', '');
      await store.deleteProject(project.id);
      const projects = await store.getProjects();
      expect(projects).toHaveLength(0);
    });
  });

  describe('goals', () => {
    it('should create a goal under a project', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'Goal 1', 'A goal');
      expect(goal.name).toBe('Goal 1');
      expect(goal.projectId).toBe(project.id);
      expect(goal.status).toBe('active');

      const goals = await store.getGoals(project.id);
      expect(goals).toHaveLength(1);
    });

    it('should delete a goal', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'G1', '');
      await store.deleteGoal(project.id, goal.id);
      const goals = await store.getGoals(project.id);
      expect(goals).toHaveLength(0);
    });
  });

  describe('items', () => {
    it('should create an item under a goal', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'G1', '');
      const item = await store.createItem(project.id, goal.id, 'Task 1', 'Do something', 'high');
      expect(item.title).toBe('Task 1');
      expect(item.status).toBe('todo');
      expect(item.priority).toBe('high');
      expect(item.completedAt).toBeNull();

      const items = await store.getItems(project.id, goal.id);
      expect(items).toHaveLength(1);
    });

    it('should update item status', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'G1', '');
      const item = await store.createItem(project.id, goal.id, 'T1', '', 'medium');

      const updated = await store.updateItemStatus(project.id, goal.id, item.id, 'in-progress');
      expect(updated.status).toBe('in-progress');

      const done = await store.updateItemStatus(project.id, goal.id, item.id, 'done');
      expect(done.status).toBe('done');
      expect(done.completedAt).not.toBeNull();
    });

    it('should delete an item', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'G1', '');
      const item = await store.createItem(project.id, goal.id, 'T1', '', 'low');
      await store.deleteItem(project.id, goal.id, item.id);
      const items = await store.getItems(project.id, goal.id);
      expect(items).toHaveLength(0);
    });

    it('should throw when updating nonexistent item', async () => {
      const project = await store.createProject('P1', '');
      const goal = await store.createGoal(project.id, 'G1', '');
      await expect(
        store.updateItemStatus(project.id, goal.id, 'nonexistent', 'done')
      ).rejects.toThrow();
    });
  });
});
