import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { ProjectNode } from '../tree/items';

export function registerAddGoal(
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.addGoal', async (node: ProjectNode) => {
    const name = await vscode.window.showInputBox({
      prompt: '目标名称',
      placeHolder: '输入目标名称',
    });
    if (!name) return;

    const goal = await store.createGoal(node.project.id, name, '');
    await changelog.append({
      entityType: 'goal',
      entityId: goal.id,
      action: 'created',
      oldValue: null,
      newValue: name,
    });
    treeProvider.refresh();
  });
}
