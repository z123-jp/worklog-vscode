import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { WeekOption } from './generator';

export class ReportPanel {
  public static currentPanel: ReportPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel, private extensionUri: vscode.Uri) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage(
      async (msg) => {
        switch (msg.command) {
          case 'copy':
            await vscode.env.clipboard.writeText(msg.text);
            vscode.window.showInformationMessage('周报已复制到剪贴板');
            return;
          case 'save':
            await this.saveReport(msg.text, msg.weekRange);
            return;
          case 'selectWeek':
            vscode.commands.executeCommand('worklog.generateReport', msg.weekOffset);
            return;
        }
      },
      null,
      this.disposables,
    );
    this.update();
  }

  public static createOrShow(extensionUri: vscode.Uri): ReportPanel {
    if (ReportPanel.currentPanel) {
      ReportPanel.currentPanel.panel.reveal();
      return ReportPanel.currentPanel;
    }
    const panel = vscode.window.createWebviewPanel(
      'worklogReport',
      '周报',
      vscode.ViewColumn.One,
      { enableScripts: true },
    );
    ReportPanel.currentPanel = new ReportPanel(panel, extensionUri);
    return ReportPanel.currentPanel;
  }

  public setReportContent(content: string, weekRange: string): void {
    this.panel.webview.postMessage({ command: 'setContent', content, weekRange });
  }

  public setLoading(loading: boolean): void {
    this.panel.webview.postMessage({ command: 'setLoading', loading });
  }

  public setWeekOptions(weeks: WeekOption[], currentOffset: number): void {
    this.panel.webview.postMessage({
      command: 'setWeekOptions',
      weeks: weeks.map(w => ({
        label: w.label,
        weekOffset: w.weekOffset,
        weekRange: w.weekRange,
      })),
      currentOffset,
    });
  }

  private async saveReport(content: string, weekRange: string): Promise<void> {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) return;

    const reportsDir = path.join(workspaceRoot, '.worklog', 'reports');
    await fs.mkdir(reportsDir, { recursive: true });
    const filename = weekRange.replace(/\s*~\s*/, '-').replace(/\//g, '-');
    const filePath = path.join(reportsDir, `${filename}.md`);
    await fs.writeFile(filePath, content, 'utf-8');
    vscode.window.showInformationMessage(`周报已保存: ${filePath}`);
  }

  private async update(): Promise<void> {
    const webview = this.panel.webview;
    const htmlPath = path.join(this.extensionUri.fsPath, 'webview', 'report.html');
    let html = await fs.readFile(htmlPath, 'utf-8');

    const cssUri = webview.asWebviewUri(
      vscode.Uri.file(path.join(this.extensionUri.fsPath, 'webview', 'report.css')),
    );
    const jsUri = webview.asWebviewUri(
      vscode.Uri.file(path.join(this.extensionUri.fsPath, 'webview', 'report.js')),
    );
    html = html.replace('{{cssUri}}', cssUri.toString());
    html = html.replace('{{jsUri}}', jsUri.toString());

    webview.html = html;
  }

  public dispose(): void {
    ReportPanel.currentPanel = undefined;
    this.panel.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
