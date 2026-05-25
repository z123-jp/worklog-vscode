import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { ItemNode } from '../tree/items';
import { ItemStatus } from '../data/models';

const STATUS_CYCLE: ItemStatus[] = ['todo', 'in-progress', 'done'];
const STATUS_LABELS: Record<ItemStatus, string> = {
  'todo': '待办',
  'in-progress': '进行中',
  'done': '已完成',
};

export function registerChangeStatus(
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.changeStatus', async (node: ItemNode) => {
    const currentIndex = STATUS_CYCLE.indexOf(node.item.status);
    const nextStatus = STATUS_CYCLE[(currentIndex + 1) % STATUS_CYCLE.length];
    const nextLabel = STATUS_LABELS[nextStatus];

    const confirm = await vscode.window.showQuickPick(
      [`切换为「${nextLabel}」`, '选择其他状态...'],
      { placeHolder: `当前状态：${STATUS_LABELS[node.item.status]}` },
    );
    if (!confirm) return;

    let newStatus: ItemStatus = nextStatus;
    if (confirm === '选择其他状态...') {
      const pick = await vscode.window.showQuickPick(
        STATUS_CYCLE.map(s => STATUS_LABELS[s]),
        { placeHolder: '选择新状态' },
      );
      if (!pick) return;
      newStatus = STATUS_CYCLE.find(s => STATUS_LABELS[s] === pick)!;
    }

    await store.updateItemStatus(node.projectId, node.item.goalId, node.item.id, newStatus);
    await changelog.append({
      entityType: 'item',
      entityId: node.item.id,
      action: 'status_changed',
      oldValue: node.item.status,
      newValue: newStatus,
    });
    treeProvider.refresh();
  });
}
