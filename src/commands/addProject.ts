import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';

export function registerAddProject(
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.addProject', async () => {
    const name = await vscode.window.showInputBox({
      prompt: '项目名称',
      placeHolder: '输入项目名称',
    });
    if (!name) return;

    const projects = await store.getProjects();
    if (projects.some(p => p.name === name && p.status === 'active')) {
      vscode.window.showWarningMessage(`项目「${name}」已存在`);
      return;
    }

    const project = await store.createProject(name, '');
    await changelog.append({
      entityType: 'project',
      entityId: project.id,
      action: 'created',
      oldValue: null,
      newValue: name,
    });
    treeProvider.refresh();
  });
}
