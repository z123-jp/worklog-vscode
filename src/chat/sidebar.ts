import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { buildSystemPrompt, buildDataContext } from './prompt';
import { parseAiResponse } from './parser';
import { executeActions, ExecutionResult } from './executor';
import { callAiApiStream, ChatMessage as AiChatMessage, AiConfig } from '../ai/client';
import { ChatAction } from './types';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
  results?: ExecutionResult[];
}

const MAX_HISTORY_ROUNDS = 10;

function enrichContentForAi(msg: ChatMessage): string {
  let text = msg.content;
  if (msg.actions && msg.actions.length > 0) {
    const summary = msg.actions
      .map(a => {
        switch (a.type) {
          case 'createProject': return `创建项目「${a.name}」`;
          case 'createGoal': return `在项目「${a.projectName}」下创建目标「${a.name}」`;
          case 'createItem': return `在目标「${a.goalName}」下创建事项「${a.title}」`;
          case 'changeStatus': return `将事项「${a.itemTitle}」状态改为${a.newStatus}`;
          case 'deleteProject': return `删除项目「${a.name}」`;
          case 'deleteGoal': return `删除目标「${a.name}」`;
          case 'deleteItem': return `删除事项「${a.title}」`;
          case 'generateReport': return '生成本周周报';
          default: return a.type;
        }
      })
      .join('；');
    text += `\n[待执行操作：${summary}]`;
  }
  if (msg.results && msg.results.length > 0) {
    const summary = msg.results
      .map(r => `${r.success ? '✓' : '✗'} ${r.message}`)
      .join('；');
    text += `\n[执行结果：${summary}]`;
  }
  return text;
}

export class ChatSidebar implements vscode.WebviewViewProvider {
  public static readonly viewId = 'worklog-chat';
  private view?: vscode.WebviewView;
  private messages: ChatMessage[] = [];
  private pendingActions: ChatAction[] | undefined;
  private disposables: vscode.Disposable[] = [];

  constructor(
    private extensionUri: vscode.Uri,
    private store: WorklogStore,
    private changelog: Changelog,
    private treeProvider: WorklogTreeProvider,
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.onDidReceiveMessage(
      async (msg) => {
        switch (msg.command) {
          case 'sendMessage':
            await this.handleUserMessage(msg.text);
            return;
          case 'confirm':
            await this.handleConfirm();
            return;
          case 'cancel':
            this.pendingActions = undefined;
            this.sendMessages();
            return;
          case 'copyReport':
            await vscode.env.clipboard.writeText(msg.text);
            vscode.window.showInformationMessage('周报已复制到剪贴板');
            return;
        }
      },
      null,
      this.disposables,
    );

    this.updateWebview(webviewView.webview);
  }

  private async handleUserMessage(text: string): Promise<void> {
    this.messages.push({ role: 'user', content: text });
    this.sendMessages();

    // Notify webview to show streaming placeholder
    this.postToWebview({ command: 'streamStart' });

    const dataContext = await buildCurrentDataContext(this.store);
    const systemPrompt = buildSystemPrompt(dataContext);

    let streamedText = '';

    const onChunk = (chunk: string) => {
      streamedText += chunk;
      this.postToWebview({ command: 'streamChunk', text: streamedText });
    };

    try {
      const aiResponse = await this.callAiWithHistory(systemPrompt, text, onChunk);
      if (!aiResponse) {
        this.postToWebview({ command: 'streamEnd' });
        this.messages.push({
          role: 'assistant',
          content: '无法获取 AI 响应，请检查 AI 配置（需要 Copilot 或配置 worklog.ai.apiKey）。',
        });
        this.sendMessages();
        return;
      }

      const parsed = parseAiResponse(aiResponse);
      const msg: ChatMessage = {
        role: 'assistant',
        content: parsed.reply,
      };

      const hasMutatingAction = parsed.actions.some(a => a.type !== 'query');
      if (hasMutatingAction) {
        msg.actions = parsed.actions;
        this.pendingActions = parsed.actions;
      }

      this.postToWebview({ command: 'streamEnd' });
      this.messages.push(msg);
    } catch (err) {
      this.postToWebview({ command: 'streamEnd' });
      const errMsg = err instanceof Error ? err.message : String(err);
      this.messages.push({
        role: 'assistant',
        content: `AI 调用失败：${errMsg}`,
      });
    }

    this.sendMessages();
  }

  private async callAiWithHistory(
    systemPrompt: string,
    newUserMessage: string,
    onChunk: (chunk: string) => void,
  ): Promise<string | undefined> {
    // Try VS Code Language Model (Copilot) first
    try {
      const models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
      if (models.length > 0) {
        const model = models[0];
        const messages: vscode.LanguageModelChatMessage[] = [
          vscode.LanguageModelChatMessage.Assistant(systemPrompt),
        ];

        // Add history (last N rounds)
        const historyStart = Math.max(0, this.messages.length - MAX_HISTORY_ROUNDS * 2);
        for (let i = historyStart; i < this.messages.length; i++) {
          const m = this.messages[i];
          const content = enrichContentForAi(m);
          if (m.role === 'user') {
            messages.push(vscode.LanguageModelChatMessage.User(content));
          } else {
            messages.push(vscode.LanguageModelChatMessage.Assistant(content));
          }
        }

        messages.push(vscode.LanguageModelChatMessage.User(newUserMessage));

        const cts = new vscode.CancellationTokenSource();
        const response = await model.sendRequest(messages, {}, cts.token);
        let text = '';
        for await (const chunk of response.text) {
          text += chunk;
          onChunk(text);
        }
        return text;
      }
    } catch {
      // Copilot not available, fallback
    }

    // Fallback to OpenAI-compatible API with streaming
    const config = getAiConfig();
    if (!config.apiKey) {
      return undefined;
    }

    const apiMessages: AiChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    const historyStart = Math.max(0, this.messages.length - MAX_HISTORY_ROUNDS * 2);
    for (let i = historyStart; i < this.messages.length; i++) {
      const m = this.messages[i];
      apiMessages.push({ role: m.role, content: enrichContentForAi(m) });
    }

    apiMessages.push({ role: 'user', content: newUserMessage });

    return callAiApiStream(config, apiMessages, onChunk);
  }

  private async handleConfirm(): Promise<void> {
    if (!this.pendingActions) {
      return;
    }

    let actions = this.pendingActions;
    this.pendingActions = undefined;

    // If generateReport has no weekOffset, ask the user which week
    const reportAction = actions.find(a => a.type === 'generateReport');
    if (reportAction && (reportAction as import('./types').GenerateReportAction).weekOffset === undefined) {
      const weekOffset = await this.pickWeek();
      if (weekOffset === undefined) {
        this.pendingActions = actions;
        this.sendMessages();
        return;
      }
      (reportAction as import('./types').GenerateReportAction).weekOffset = weekOffset;
    }

    // Show "executing..." state
    this.postToWebview({ command: 'executing' });

    const results = await executeActions(actions, this.store, this.changelog);
    this.treeProvider.refresh();

    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg && lastMsg.role === 'assistant') {
      lastMsg.actions = undefined;
      lastMsg.results = results;
    }

    this.sendMessages();
  }

  private async pickWeek(): Promise<number | undefined> {
    const { getAvailableWeeks } = await import('../report/generator');
    const allEntries = await this.changelog.getAll();
    const weeks = getAvailableWeeks(allEntries);

    const items = weeks.map(w => ({
      label: w.label,
      description: w.weekRange,
      weekOffset: w.weekOffset,
    }));

    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: '选择要生成周报的周',
      title: '选择周',
    });

    return picked?.weekOffset;
  }

  private sendMessages(): void {
    if (!this.view) return;
    this.view.webview.postMessage({
      command: 'updateMessages',
      messages: this.messages,
      hasPendingActions: !!this.pendingActions,
    });
  }

  private postToWebview(msg: object): void {
    if (!this.view) return;
    this.view.webview.postMessage(msg);
  }

  private async updateWebview(webview: vscode.Webview): Promise<void> {
    const htmlPath = path.join(this.extensionUri.fsPath, 'webview', 'chat.html');
    let html = await fs.readFile(htmlPath, 'utf-8');

    const cssUri = webview.asWebviewUri(
      vscode.Uri.file(path.join(this.extensionUri.fsPath, 'webview', 'chat.css')),
    );
    const jsUri = webview.asWebviewUri(
      vscode.Uri.file(path.join(this.extensionUri.fsPath, 'webview', 'chat.js')),
    );
    html = html.replace('{{cssUri}}', cssUri.toString());
    html = html.replace('{{jsUri}}', jsUri.toString());

    webview.html = html;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}

async function buildCurrentDataContext(store: WorklogStore): Promise<string> {
  const projects = await store.getProjects();
  const goalsByProject: Record<string, import('../data/models').Goal[]> = {};
  const itemsByGoal: Record<string, import('../data/models').Item[]> = {};

  for (const project of projects) {
    goalsByProject[project.id] = await store.getGoals(project.id);
    for (const goal of goalsByProject[project.id]) {
      itemsByGoal[goal.id] = await store.getItems(project.id, goal.id);
    }
  }

  return buildDataContext(projects, goalsByProject, itemsByGoal);
}

function getAiConfig(): AiConfig {
  const cfg = vscode.workspace.getConfiguration('worklog.ai');
  return {
    provider: cfg.get<string>('provider', 'openai') as AiConfig['provider'],
    apiKey: cfg.get<string>('apiKey', ''),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    baseUrl: cfg.get<string>('baseUrl', ''),
  };
}
