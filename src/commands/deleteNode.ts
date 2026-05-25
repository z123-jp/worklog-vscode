import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { ProjectNode, GoalNode, ItemNode, WorklogNode } from '../tree/items';

export function registerDeleteNode(
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.deleteNode', async (node: WorklogNode) => {
    let confirmMsg: string;
    if (node instanceof ProjectNode) {
      confirmMsg = `确定删除项目「${node.project.name}」及其下所有目标和事项？`;
    } else if (node instanceof GoalNode) {
      confirmMsg = `确定删除目标「${node.goal.name}」及其下所有事项？`;
    } else if (node instanceof ItemNode) {
      confirmMsg = `确定删除事项「${node.item.title}」？`;
    } else {
      return;
    }

    const answer = await vscode.window.showWarningMessage(confirmMsg, '删除', '取消');
    if (answer !== '删除') return;

    if (node instanceof ProjectNode) {
      await store.deleteProject(node.project.id);
      await changelog.append({
        entityType: 'project',
        entityId: node.project.id,
        action: 'deleted',
        oldValue: node.project.name,
        newValue: null,
      });
    } else if (node instanceof GoalNode) {
      await store.deleteGoal(node.goal.projectId, node.goal.id);
      await changelog.append({
        entityType: 'goal',
        entityId: node.goal.id,
        action: 'deleted',
        oldValue: node.goal.name,
        newValue: null,
      });
    } else if (node instanceof ItemNode) {
      await store.deleteItem(node.projectId, node.item.goalId, node.item.id);
      await changelog.append({
        entityType: 'item',
        entityId: node.item.id,
        action: 'deleted',
        oldValue: node.item.title,
        newValue: null,
      });
    }

    treeProvider.refresh();
  });
}
