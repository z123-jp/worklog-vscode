import * as vscode from 'vscode';
import { WorklogStore } from './data/store';
import { Changelog } from './data/changelog';
import { WorklogTreeProvider } from './tree/provider';
import { registerAddProject } from './commands/addProject';
import { registerAddGoal } from './commands/addGoal';
import { registerAddItem } from './commands/addItem';
import { registerChangeStatus } from './commands/changeStatus';
import { registerDeleteNode } from './commands/deleteNode';
import { registerGenerateReport } from './commands/generateReport';
import { registerChatParticipant } from './chat/participant';

export async function activate(context: vscode.ExtensionContext) {
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) {
    vscode.window.showWarningMessage('WorkLog 需要一个工作区才能使用');
    return;
  }

  const store = new WorklogStore(workspaceRoot);
  const changelog = new Changelog(workspaceRoot);
  await store.init();
  await changelog.init();

  const treeProvider = new WorklogTreeProvider(store);

  const treeView = vscode.window.createTreeView('worklog-items', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });
  context.subscriptions.push(treeView);

  context.subscriptions.push(
    vscode.commands.registerCommand('worklog.refresh', () => treeProvider.refresh()),
    registerAddProject(store, changelog, treeProvider),
    registerAddGoal(store, changelog, treeProvider),
    registerAddItem(store, changelog, treeProvider),
    registerChangeStatus(store, changelog, treeProvider),
    registerDeleteNode(store, changelog, treeProvider),
    registerGenerateReport(store, changelog, context.extensionUri),
    registerChatParticipant(context, store, changelog, treeProvider),
  );
}

export function deactivate() {}
