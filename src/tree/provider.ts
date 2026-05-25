import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { ProjectNode, GoalNode, ItemNode, WorklogNode } from './items';
import { Item } from '../data/models';

const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

export class WorklogTreeProvider implements vscode.TreeDataProvider<WorklogNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<WorklogNode | undefined | null>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private _onDidChangeTodoCount = new vscode.EventEmitter<number>();
  readonly onDidChangeTodoCount = this._onDidChangeTodoCount.event;

  constructor(private store: WorklogStore) {}

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
    this.updateTodoCount();
  }

  private async updateTodoCount(): Promise<void> {
    try {
      let count = 0;
      const projects = await this.store.getProjects();
      for (const p of projects) {
        if (p.status !== 'active') continue;
        const goals = await this.store.getGoals(p.id);
        for (const g of goals) {
          const items = await this.store.getItems(p.id, g.id);
          count += items.filter(i => i.status === 'todo').length;
        }
      }
      this._onDidChangeTodoCount.fire(count);
    } catch {
      this._onDidChangeTodoCount.fire(0);
    }
  }

  getTreeItem(element: WorklogNode): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: WorklogNode): Promise<WorklogNode[]> {
    try {
      if (!element) {
        const projects = await this.store.getProjects();
        return projects
          .filter(p => p.status === 'active')
          .map(p => new ProjectNode(p));
      }

      if (element instanceof ProjectNode) {
        const goals = await this.store.getGoals(element.project.id);
        const nodes: GoalNode[] = [];
        for (const goal of goals) {
          const items = await this.store.getItems(element.project.id, goal.id);
          const doneCount = items.filter(i => i.status === 'done').length;
          nodes.push(new GoalNode(goal, doneCount, items.length));
        }
        return nodes;
      }

      if (element instanceof GoalNode) {
        const items = await this.store.getItems(element.goal.projectId, element.goal.id);
        return this.sortItems(items).map(i => new ItemNode(i, element.goal.projectId));
      }

      return [];
    } catch {
      return [];
    }
  }

  private sortItems(items: Item[]): Item[] {
    return [...items].sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;
      const pa = PRIORITY_ORDER[a.priority] ?? 1;
      const pb = PRIORITY_ORDER[b.priority] ?? 1;
      if (pa !== pb) return pa - pb;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }
}