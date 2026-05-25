import * as vscode from 'vscode';
import { Project, Goal, Item } from '../data/models';

export class ProjectNode extends vscode.TreeItem {
  constructor(public readonly project: Project) {
    super(project.name, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = 'project';
    this.iconPath = new vscode.ThemeIcon('folder');
    this.description = project.status === 'archived' ? '(已归档)' : '';
  }
}

export class GoalNode extends vscode.TreeItem {
  constructor(public readonly goal: Goal, doneCount: number, totalCount: number) {
    super(goal.name, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = 'goal';
    this.iconPath = new vscode.ThemeIcon('target');
    this.description = `${doneCount}/${totalCount}`;
  }
}

export class ItemNode extends vscode.TreeItem {
  public readonly projectId: string;

  constructor(public readonly item: Item, projectId: string) {
    super(item.title, vscode.TreeItemCollapsibleState.None);
    this.projectId = projectId;
    this.contextValue = 'item';
    this.setDescription();
    this.setIcon();
  }

  private setDescription(): void {
    const priorityLabel = { high: '高优', medium: '中', low: '低' };
    if (this.item.status === 'done') {
      this.description = '✓ 已完成';
    } else if (this.item.status === 'in-progress') {
      this.description = `⟳ 进行中 · ${priorityLabel[this.item.priority]}`;
    } else {
      this.description = priorityLabel[this.item.priority];
    }
  }

  private setIcon(): void {
    if (this.item.status === 'done') {
      this.iconPath = new vscode.ThemeIcon('check', new vscode.ThemeColor('charts.green'));
    } else if (this.item.status === 'in-progress') {
      this.iconPath = new vscode.ThemeIcon('loading~spin');
    } else {
      this.iconPath = new vscode.ThemeIcon('circle-outline');
    }
  }
}

export type WorklogNode = ProjectNode | GoalNode | ItemNode;