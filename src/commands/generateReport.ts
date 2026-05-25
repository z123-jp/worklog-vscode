import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { ReportPanel } from '../report/webview';
import { getWeekStartEnd, getWeekRange, aggregateWeeklyData } from '../report/generator';
import { callAiApi, AiConfig } from '../ai/client';
import { buildPrompt } from '../ai/prompt';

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
      const { start, end } = getWeekStartEnd();
      const weekRange = getWeekRange();
      const entries = await changelog.getRange(start, end);

      // Build entity names map for display
      const entityNames = new Map<string, string>();
      const projects = await store.getProjects();
      for (const p of projects) {
        entityNames.set(`project:${p.id}`, p.name);
        const goals = await store.getGoals(p.id);
        for (const g of goals) {
          entityNames.set(`goal:${g.id}`, g.name);
          const items = await store.getItems(p.id, g.id);
          for (const i of items) {
            entityNames.set(`item:${i.id}`, i.title);
          }
        }
      }

      const data = aggregateWeeklyData(entries, entityNames);
      if (!data) {
        panel.setLoading(false);
        panel.setReportContent('本周没有工作记录。', weekRange);
        return;
      }

      const prompt = buildPrompt(data, weekRange, config.promptTemplate || undefined);
      const report = await callAiApi(config, prompt);

      panel.setLoading(false);
      panel.setReportContent(report, weekRange);
    } catch (err) {
      panel.setLoading(false);
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`生成周报失败: ${msg}`);
    }
  });
}

function getAiConfig(): AiConfig & { promptTemplate: string } {
  const cfg = vscode.workspace.getConfiguration('worklog.ai');
  return {
    provider: cfg.get<string>('provider', 'openai') as AiConfig['provider'],
    apiKey: cfg.get<string>('apiKey', ''),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    baseUrl: cfg.get<string>('baseUrl', ''),
    promptTemplate: cfg.get<string>('promptTemplate', ''),
  };
}
