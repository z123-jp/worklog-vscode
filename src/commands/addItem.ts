import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { GoalNode } from '../tree/items';
import { ItemPriority } from '../data/models';

const PRIORITIES: { label: string; value: ItemPriority }[] = [
  { label: '高优', value: 'high' },
  { label: '中', value: 'medium' },
  { label: '低', value: 'low' },
];

export function registerAddItem(
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.addItem', async (node: GoalNode) => {
    const title = await vscode.window.showInputBox({
      prompt: '事项标题',
      placeHolder: '输入事项标题',
    });
    if (!title) return;

    const priorityPick = await vscode.window.showQuickPick(
      PRIORITIES.map(p => p.label),
      { placeHolder: '选择优先级' },
    );
    if (!priorityPick) return;
    const priority = PRIORITIES.find(p => p.label === priorityPick)!.value;

    const item = await store.createItem(
      node.goal.projectId,
      node.goal.id,
      title,
      '',
      priority,
    );
    await changelog.append({
      entityType: 'item',
      entityId: item.id,
      action: 'created',
      oldValue: null,
      newValue: title,
    });
    treeProvider.refresh();
  });
}
