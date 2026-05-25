import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { ReportPanel } from '../report/webview';
import { generateWeeklyReportText, getWeekOptions, AiConfigWithTemplate } from '../report/generate';
import { AiConfig } from '../ai/client';

export function registerGenerateReport(
  store: WorklogStore,
  changelog: Changelog,
  extensionUri: vscode.Uri,
): vscode.Disposable {
  return vscode.commands.registerCommand('worklog.generateReport', async () => {
    const config = getAiConfig();
    if (!config.apiKey) {
      vscode.window.showErrorMessage('请先配置 AI API Key（设置 > worklog.ai.apiKey）');
      return;
    }

    // Show week selector
    const weekOptions = await getWeekOptions(changelog);
    const picked = await vscode.window.showQuickPick(
      weekOptions.map(w => ({
        label: w.label,
        description: w.weekRange,
        weekOffset: w.weekOffset,
        weekRange: w.weekRange,
      })),
      { placeHolder: '选择要生成周报的周（默认本周）', title: '选择周' },
    );

    // If user cancelled, use current week (offset 0)
    const weekOffset = picked?.weekOffset ?? 0;
    const weekRange = picked?.weekRange ?? weekOptions[0]?.weekRange ?? '';

    const panel = ReportPanel.createOrShow(extensionUri);
    panel.setLoading(true);

    try {
      const result = await generateWeeklyReportText(store, changelog, config, weekOffset);
      panel.setLoading(false);
      panel.setReportContent(result.report, result.weekRange);
      panel.setWeekOptions(weekOptions, weekOffset);
    } catch (err) {
      panel.setLoading(false);
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`生成周报失败: ${msg}`);
    }
  });
}

function getAiConfig(): AiConfigWithTemplate {
  const cfg = vscode.workspace.getConfiguration('worklog.ai');
  return {
    provider: cfg.get<string>('provider', 'openai') as AiConfig['provider'],
    apiKey: cfg.get<string>('apiKey', ''),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    baseUrl: cfg.get<string>('baseUrl', ''),
    promptTemplate: cfg.get<string>('promptTemplate', ''),
  };
}
