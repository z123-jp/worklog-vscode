import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { ReportPanel } from '../report/webview';
import { getWeekRange } from '../report/generator';
import { generateWeeklyReportText, AiConfigWithTemplate } from '../report/generate';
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

    const panel = ReportPanel.createOrShow(extensionUri);
    panel.setLoading(true);

    try {
      const weekRange = getWeekRange();
      const report = await generateWeeklyReportText(store, changelog, config);
      panel.setLoading(false);
      panel.setReportContent(report, weekRange);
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
