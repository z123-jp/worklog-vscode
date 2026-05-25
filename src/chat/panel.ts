import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { buildSystemPrompt, buildDataContext } from './prompt';
import { parseAiResponse } from './parser';
import { executeActions, ExecutionResult } from './executor';
import { callAiApi, AiConfig } from '../ai/client';
import { ChatAction } from './types';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
  results?: ExecutionResult[];
}

export class ChatPanel {
  public static currentPanel: ChatPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private messages: ChatMessage[] = [];
  private pendingActions: ChatAction[] | undefined;
  private disposables: vscode.Disposable[] = [];

  private constructor(
    panel: vscode.WebviewPanel,
    private extensionUri: vscode.Uri,
    private store: WorklogStore,
    private changelog: Changelog,
    private treeProvider: WorklogTreeProvider,
  ) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage(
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
        }
      },
      null,
      this.disposables,
    );
    this.updateWebview();
  }

  public static createOrShow(
    extensionUri: vscode.Uri,
    store: WorklogStore,
    changelog: Changelog,
    treeProvider: WorklogTreeProvider,
  ): ChatPanel {
    if (ChatPanel.currentPanel) {
      ChatPanel.currentPanel.panel.reveal();
      return ChatPanel.currentPanel;
    }
    const panel = vscode.window.createWebviewPanel(
      'worklogChat',
      'WorkLog AI 助手',
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true },
    );
    ChatPanel.currentPanel = new ChatPanel(panel, extensionUri, store, changelog, treeProvider);
    return ChatPanel.currentPanel;
  }

  private async handleUserMessage(text: string): Promise<void> {
    this.messages.push({ role: 'user', content: text });
    this.sendMessages();

    const config = getAiConfig();
    if (!config.apiKey) {
      this.messages.push({
        role: 'assistant',
        content: '请先配置 AI API Key（设置 > worklog.ai.apiKey）',
      });
      this.sendMessages();
      return;
    }

    const dataContext = await buildCurrentDataContext(this.store);
    const systemPrompt = buildSystemPrompt(dataContext);
    const fullPrompt = `${systemPrompt}\n\n用户：${text}`;

    try {
      const aiResponse = await callAiApi(config, fullPrompt);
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

      this.messages.push(msg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.messages.push({
        role: 'assistant',
        content: `AI 调用失败：${errMsg}`,
      });
    }

    this.sendMessages();
  }

  private async handleConfirm(): Promise<void> {
    if (!this.pendingActions) {
      return;
    }

    const actions = this.pendingActions;
    this.pendingActions = undefined;

    const results = await executeActions(actions, this.store, this.changelog);
    this.treeProvider.refresh();

    // Append results to the last assistant message
    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg && lastMsg.role === 'assistant') {
      lastMsg.actions = undefined;
      lastMsg.results = results;
    }

    this.sendMessages();
  }

  private sendMessages(): void {
    this.panel.webview.postMessage({
      command: 'updateMessages',
      messages: this.messages,
      hasPendingActions: !!this.pendingActions,
    });
  }

  private async updateWebview(): Promise<void> {
    const webview = this.panel.webview;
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

  public dispose(): void {
    ChatPanel.currentPanel = undefined;
    this.panel.dispose();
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
