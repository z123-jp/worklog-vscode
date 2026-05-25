import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { Project, Goal, Item, ItemPriority, ItemStatus } from './models';

export class WorklogStore {
  private rootPath: string;

  constructor(workspaceRoot: string) {
    this.rootPath = path.join(workspaceRoot, '.worklog');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.rootPath, { recursive: true });
    await fs.mkdir(path.join(this.rootPath, 'reports'), { recursive: true });
    await this.ensureFile(path.join(this.rootPath, 'projects.json'), '[]');
    await this.ensureFile(path.join(this.rootPath, 'changelog.json'), '[]');
  }

  private async ensureFile(filePath: string, defaultContent: string): Promise<void> {
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, defaultContent, 'utf-8');
    }
  }

  private async readJson<T>(filePath: string): Promise<T> {
    const data = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(data) as T;
  }

  private async writeJson<T>(filePath: string, data: T): Promise<void> {
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  // --- Projects ---

  async getProjects(): Promise<Project[]> {
    return this.readJson<Project[]>(path.join(this.rootPath, 'projects.json'));
  }

  async createProject(name: string, description: string): Promise<Project> {
    const project: Project = {
      id: crypto.randomUUID(),
      name,
      description,
      createdAt: new Date().toISOString(),
      status: 'active',
    };
    const projects = await this.getProjects();
    projects.push(project);
    await this.writeJson(path.join(this.rootPath, 'projects.json'), projects);
    const projectDir = path.join(this.rootPath, `project-${project.id}`);
    await fs.mkdir(projectDir, { recursive: true });
    await fs.writeFile(path.join(projectDir, 'goals.json'), '[]', 'utf-8');
    return project;
  }

  async deleteProject(projectId: string): Promise<void> {
    const projects = await this.getProjects();
    await this.writeJson(
      path.join(this.rootPath, 'projects.json'),
      projects.filter(p => p.id !== projectId),
    );
    await fs.rm(path.join(this.rootPath, `project-${projectId}`), { recursive: true, force: true });
  }

  // --- Goals ---

  async getGoals(projectId: string): Promise<Goal[]> {
    return this.readJson<Goal[]>(
      path.join(this.rootPath, `project-${projectId}`, 'goals.json'),
    );
  }

  async createGoal(projectId: string, name: string, description: string): Promise<Goal> {
    const goal: Goal = {
      id: crypto.randomUUID(),
      projectId,
      name,
      description,
      createdAt: new Date().toISOString(),
      status: 'active',
    };
    const goals = await this.getGoals(projectId);
    goals.push(goal);
    await this.writeJson(
      path.join(this.rootPath, `project-${projectId}`, 'goals.json'),
      goals,
    );
    const goalDir = path.join(this.rootPath, `project-${projectId}`, `goal-${goal.id}`);
    await fs.mkdir(goalDir, { recursive: true });
    await fs.writeFile(path.join(goalDir, 'items.json'), '[]', 'utf-8');
    return goal;
  }

  async deleteGoal(projectId: string, goalId: string): Promise<void> {
    const goals = await this.getGoals(projectId);
    await this.writeJson(
      path.join(this.rootPath, `project-${projectId}`, 'goals.json'),
      goals.filter(g => g.id !== goalId),
    );
    await fs.rm(
      path.join(this.rootPath, `project-${projectId}`, `goal-${goalId}`),
      { recursive: true, force: true },
    );
  }

  // --- Items ---

  async getItems(projectId: string, goalId: string): Promise<Item[]> {
    return this.readJson<Item[]>(
      path.join(this.rootPath, `project-${projectId}`, `goal-${goalId}`, 'items.json'),
    );
  }

  async createItem(
    projectId: string,
    goalId: string,
    title: string,
    description: string,
    priority: ItemPriority,
  ): Promise<Item> {
    const item: Item = {
      id: crypto.randomUUID(),
      goalId,
      title,
      description,
      status: 'todo',
      priority,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    const items = await this.getItems(projectId, goalId);
    items.push(item);
    await this.writeJson(
      path.join(this.rootPath, `project-${projectId}`, `goal-${goalId}`, 'items.json'),
      items,
    );
    return item;
  }

  async updateItemStatus(
    projectId: string,
    goalId: string,
    itemId: string,
    newStatus: ItemStatus,
  ): Promise<Item> {
    const items = await this.getItems(projectId, goalId);
    const item = items.find(i => i.id === itemId);
    if (!item) throw new Error(`Item ${itemId} not found`);
    item.status = newStatus;
    item.completedAt = newStatus === 'done' ? new Date().toISOString() : null;
    await this.writeJson(
      path.join(this.rootPath, `project-${projectId}`, `goal-${goalId}`, 'items.json'),
      items,
    );
    return item;
  }

  async deleteItem(projectId: string, goalId: string, itemId: string): Promise<void> {
    const items = await this.getItems(projectId, goalId);
    await this.writeJson(
      path.join(this.rootPath, `project-${projectId}`, `goal-${goalId}`, 'items.json'),
      items.filter(i => i.id !== itemId),
    );
  }
}
