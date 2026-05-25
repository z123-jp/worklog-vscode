# AI 对话助手（侧边栏内嵌）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有 ChatPanel 改造为侧边栏内嵌的 ChatSidebar，支持多轮对话和生成周报。

**Architecture:** 改造 `src/chat/panel.ts` 为 `WebviewViewProvider`，复用现有 AI 管道（prompt/parser/executor），扩展 actions 支持 `generateReport`，AI 调用走 Copilot 优先 + API 回退。

**Tech Stack:** VSCode Extension API (WebviewViewProvider), TypeScript, vitest

---

### Task 1: 扩展类型定义（generateReport action）

**Files:**
- Modify: `src/chat/types.ts:9` (ActionType union)
- Modify: `src/chat/types.ts:69` (ChatAction union)

- [ ] **Step 1: Add `generateReport` to ActionType and ChatAction**

In `src/chat/types.ts`, add to the `ActionType` union at line 9:

```typescript
export type ActionType =
  | 'createProject'
  | 'createGoal'
  | 'createItem'
  | 'changeStatus'
  | 'deleteProject'
  | 'deleteGoal'
  | 'deleteItem'
  | 'query'
  | 'generateReport';
```

Add new interface before `ChatAction` (after line 59):

```typescript
export interface GenerateReportAction {
  type: 'generateReport';
}
```

Add to `ChatAction` union (replace line 61-69):

```typescript
export type ChatAction =
  | CreateProjectAction
  | CreateGoalAction
  | CreateItemAction
  | ChangeStatusAction
  | DeleteProjectAction
  | DeleteGoalAction
  | DeleteItemAction
  | QueryAction
  | GenerateReportAction;
```

- [ ] **Step 2: Run existing tests to verify no breakage**

Run: `npx vitest run src/__tests__/parser.test.ts src/__tests__/executor.test.ts`
Expected: All existing tests PASS (generateReport not yet in VALID_ACTION_TYPES set, so it gets filtered — that's fine for now)

- [ ] **Step 3: Commit**

```bash
git add src/chat/types.ts
git commit -m "feat: add GenerateReportAction type"
```

---

### Task 2: 扩展 parser 支持 generateReport

**Files:**
- Modify: `src/chat/parser.ts:3-11` (VALID_ACTION_TYPES set)

- [ ] **Step 1: Add `generateReport` to VALID_ACTION_TYPES**

In `src/chat/parser.ts`, update the set at line 3:

```typescript
const VALID_ACTION_TYPES: Set<string> = new Set([
  'createProject',
  'createGoal',
  'createItem',
  'changeStatus',
  'deleteProject',
  'deleteGoal',
  'deleteItem',
  'query',
  'generateReport',
]);
```

- [ ] **Step 2: Write test for generateReport parsing**

Add to `src/__tests__/parser.test.ts`:

```typescript
it('should parse generateReport action', () => {
  const input = JSON.stringify({
    actions: [{ type: 'generateReport' }],
    reply: '我来为你生成本周周报',
  });
  const result = parseAiResponse(input);
  expect(result.actions).toHaveLength(1);
  expect(result.actions[0].type).toBe('generateReport');
});
```

- [ ] **Step 3: Run test to verify**

Run: `npx vitest run src/__tests__/parser.test.ts`
Expected: PASS (including new test)

- [ ] **Step 4: Commit**

```bash
git add src/chat/parser.ts src/__tests__/parser.test.ts
git commit -m "feat: parser supports generateReport action"
```

---

### Task 3: 扩展 system prompt 支持 generateReport

**Files:**
- Modify: `src/chat/prompt.ts:47` (操作表格)

- [ ] **Step 1: Add generateReport to the operations table in system prompt**

In `src/chat/prompt.ts`, add a row to the table inside `buildSystemPrompt` (after the `query` row, before `## 输出格式`):

```
| generateReport | (无) | 生成本周周报 |
```

- [ ] **Step 2: Write test for generateReport in prompt**

Add to `src/__tests__/prompt.test.ts`:

```typescript
it('should include generateReport in system prompt', () => {
  const dataContext = '当前没有任何项目、目标或事项。';
  const prompt = buildSystemPrompt(dataContext);
  expect(prompt).toContain('generateReport');
});
```

- [ ] **Step 3: Run test to verify**

Run: `npx vitest run src/__tests__/prompt.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/chat/prompt.ts src/__tests__/prompt.test.ts
git commit -m "feat: add generateReport to AI system prompt"
```

---

### Task 4: 提取周报生成逻辑为可复用函数

**Files:**
- Modify: `src/commands/generateReport.ts` (extract core logic)
- Create: `src/report/generate.ts`

- [ ] **Step 1: Create `src/report/generate.ts` with extracted logic**

```typescript
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { getWeekStartEnd, getWeekRange, aggregateWeeklyData } from './generator';
import { callAiApi, AiConfig } from '../ai/client';
import { buildPrompt } from '../ai/prompt';

export interface AiConfigWithTemplate extends AiConfig {
  promptTemplate: string;
}

export async function generateWeeklyReportText(
  store: WorklogStore,
  changelog: Changelog,
  config: AiConfigWithTemplate,
): Promise<string> {
  const { start, end } = getWeekStartEnd();
  const weekRange = getWeekRange();
  const entries = await changelog.getRange(start, end);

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
    return '本周没有工作记录。';
  }

  const prompt = buildPrompt(data, weekRange, config.promptTemplate || undefined);
  return callAiApi(config, prompt);
}
```

- [ ] **Step 2: Refactor `src/commands/generateReport.ts` to use the extracted function**

Replace the entire content of `src/commands/generateReport.ts`:

```typescript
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
```

- [ ] **Step 3: Run existing tests to verify no breakage**

Run: `npx vitest run`
Expected: All existing tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/report/generate.ts src/commands/generateReport.ts
git commit -m "refactor: extract weekly report generation into reusable function"
```

---

### Task 5: 扩展 executor 支持 generateReport

**Files:**
- Modify: `src/chat/executor.ts`

- [ ] **Step 1: Add generateReport case to executor**

In `src/chat/executor.ts`:

Add import at the top (after existing imports):

```typescript
import { GenerateReportAction } from './types';
import { generateWeeklyReportText, AiConfigWithTemplate } from '../report/generate';
import * as vscode from 'vscode';
```

Add case to the switch in `executeOne` (after the `query` case):

```typescript
case 'generateReport':
  return executeGenerateReport(action, store);
```

Add the implementation function (after `executeDeleteItem`):

```typescript
async function executeGenerateReport(
  _action: GenerateReportAction,
  store: WorklogStore,
): Promise<ExecutionResult> {
  const config = getAiConfig();
  if (!config.apiKey) {
    return { success: false, message: '请先配置 AI API Key（设置 > worklog.ai.apiKey）' };
  }

  try {
    // Need a Changelog instance — get workspace root from store
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      return { success: false, message: '无法获取工作区路径' };
    }
    const changelog = new Changelog(workspaceRoot);
    await changelog.init();
    const report = await generateWeeklyReportText(store, changelog, config);
    return { success: true, message: report };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `生成周报失败: ${msg}` };
  }
}

function getAiConfig(): AiConfigWithTemplate {
  const cfg = vscode.workspace.getConfiguration('worklog.ai');
  return {
    provider: cfg.get<string>('provider', 'openai') as import('../ai/client').AiConfig['provider'],
    apiKey: cfg.get<string>('apiKey', ''),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    baseUrl: cfg.get<string>('baseUrl', ''),
    promptTemplate: cfg.get<string>('promptTemplate', ''),
  };
}
```

Also add the `Changelog` import:

```typescript
import { Changelog } from '../data/changelog';
```

- [ ] **Step 2: Write test for generateReport execution**

Add to `src/__tests__/executor.test.ts`:

```typescript
it('should return failure for generateReport without API key', async () => {
  // No API key configured in test environment
  const actions: ChatAction[] = [
    { type: 'generateReport' } as any,
  ];
  const results = await executeActions(actions, store, changelog);
  expect(results).toHaveLength(1);
  expect(results[0].success).toBe(false);
  expect(results[0].message).toContain('API Key');
});
```

- [ ] **Step 3: Run tests to verify**

Run: `npx vitest run src/__tests__/executor.test.ts`
Expected: PASS (new test fails gracefully since no API key in test env)

- [ ] **Step 4: Commit**

```bash
git add src/chat/executor.ts src/__tests__/executor.test.ts
git commit -m "feat: executor supports generateReport action"
```

---

### Task 6: 扩展 AI client 支持多轮消息

**Files:**
- Modify: `src/ai/client.ts`

- [ ] **Step 1: Add multi-turn message type and overload callAiApi**

In `src/ai/client.ts`, add a message type and a new overloaded function signature. Add after the `AiConfig` interface:

```typescript
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
```

Add a new function after `callAiApi`:

```typescript
export async function callAiApiMultiTurn(
  config: AiConfig,
  messages: ChatMessage[],
): Promise<string> {
  const baseUrl = config.baseUrl || PROVIDER_BASE_URLS[config.provider] || PROVIDER_BASE_URLS.openai;
  const url = `${baseUrl}/v1/chat/completions`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    throw new Error(`AI API error: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0].message.content;
}
```

- [ ] **Step 2: Run existing AI client tests to verify no breakage**

Run: `npx vitest run src/__tests__/ai-client.test.ts`
Expected: All existing tests PASS (new function not called yet)

- [ ] **Step 3: Commit**

```bash
git add src/ai/client.ts
git commit -m "feat: add multi-turn AI API call support"
```

---

### Task 7: 改造 ChatPanel 为 ChatSidebar（WebviewViewProvider）

**Files:**
- Create: `src/chat/sidebar.ts`
- Modify: `src/extension.ts`

This is the core task. We create a new `ChatSidebar` class implementing `WebviewViewProvider`, replacing the `ChatPanel` approach. The existing `panel.ts` is kept (it's still used by the `@worklog` participant indirectly through shared code — but the `ChatPanel` class itself is not wired into `extension.ts`, so we don't need to remove it).

- [ ] **Step 1: Create `src/chat/sidebar.ts`**

```typescript
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { buildSystemPrompt, buildDataContext } from './prompt';
import { parseAiResponse } from './parser';
import { executeActions, ExecutionResult } from './executor';
import { callAiApiMultiTurn, ChatMessage as AiChatMessage, AiConfig } from '../ai/client';
import { ChatAction } from './types';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
  results?: ExecutionResult[];
}

const MAX_HISTORY_ROUNDS = 10;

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

    const dataContext = await buildCurrentDataContext(this.store);
    const systemPrompt = buildSystemPrompt(dataContext);

    try {
      const aiResponse = await this.callAiWithHistory(systemPrompt, text);
      if (!aiResponse) {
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

  private async callAiWithHistory(systemPrompt: string, newUserMessage: string): Promise<string | undefined> {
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
          if (m.role === 'user') {
            messages.push(vscode.LanguageModelChatMessage.User(m.content));
          } else {
            messages.push(vscode.LanguageModelChatMessage.Assistant(m.content));
          }
        }

        messages.push(vscode.LanguageModelChatMessage.User(newUserMessage));

        const response = await model.sendRequest(messages, {}, new vscode.CancellationTokenSource().token);
        let text = '';
        for await (const chunk of response.text) {
          text += chunk;
        }
        return text;
      }
    } catch {
      // Copilot not available, fallback
    }

    // Fallback to OpenAI-compatible API with multi-turn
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
      apiMessages.push({ role: m.role, content: m.content });
    }

    apiMessages.push({ role: 'user', content: newUserMessage });

    return callAiApiMultiTurn(config, apiMessages);
  }

  private async handleConfirm(): Promise<void> {
    if (!this.pendingActions) {
      return;
    }

    const actions = this.pendingActions;
    this.pendingActions = undefined;

    const results = await executeActions(actions, this.store, this.changelog);
    this.treeProvider.refresh();

    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg && lastMsg.role === 'assistant') {
      lastMsg.actions = undefined;
      lastMsg.results = results;
    }

    this.sendMessages();
  }

  private sendMessages(): void {
    if (!this.view) return;
    this.view.webview.postMessage({
      command: 'updateMessages',
      messages: this.messages,
      hasPendingActions: !!this.pendingActions,
    });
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
```

- [ ] **Step 2: Wire ChatSidebar into extension.ts**

Replace `src/extension.ts` with:

```typescript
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
import { ChatSidebar } from './chat/sidebar';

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

  // Register ChatSidebar as WebviewViewProvider
  const chatSidebar = new ChatSidebar(context.extensionUri, store, changelog, treeProvider);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ChatSidebar.viewId, chatSidebar),
  );

  // Command to focus the chat sidebar
  context.subscriptions.push(
    vscode.commands.registerCommand('worklog.openChat', () => {
      vscode.commands.executeCommand('worklog-chat.focus');
    }),
  );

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
```

- [ ] **Step 3: Update package.json to register the webview view and command**

In `package.json`, update the `views.worklog` array (line 33-37) to add the chat view:

```json
"views": {
  "worklog": [
    {
      "id": "worklog-items",
      "name": "我的事项"
    },
    {
      "id": "worklog-chat",
      "name": "AI 助手",
      "type": "webview"
    }
  ]
}
```

Add `worklog.openChat` command to the `commands` array (after the `worklog.refresh` command, around line 70):

```json
{
  "command": "worklog.openChat",
  "title": "WorkLog: 打开 AI 助手"
}
```

Add `onView:worklog-chat` to `activationEvents` (line 11):

```json
"activationEvents": ["onView:worklog-items", "onView:worklog-chat", "onParticipant:worklog"],
```

- [ ] **Step 4: Build and verify no compile errors**

Run: `npm run build`
Expected: Build succeeds with no errors

- [ ] **Step 5: Commit**

```bash
git add src/chat/sidebar.ts src/extension.ts package.json
git commit -m "feat: add ChatSidebar as WebviewViewProvider in activity bar"
```

---

### Task 8: 增强聊天 Webview UI 支持周报展示

**Files:**
- Modify: `webview/chat.js`
- Modify: `webview/chat.css`

- [ ] **Step 1: Update chat.js to support report results with copy button**

In `webview/chat.js`, replace the `renderMessages` function (lines 69-110) with:

```javascript
function renderMessages(messages, pending) {
  hasPendingActions = pending;
  messagesEl.innerHTML = '';

  for (const msg of messages) {
    const div = document.createElement('div');
    div.className = `msg ${msg.role}`;

    const label = document.createElement('div');
    label.className = 'msg-label';
    label.textContent = msg.role === 'user' ? '你' : 'AI 助手';
    div.appendChild(label);

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.content;
    div.appendChild(bubble);

    if (msg.actions && msg.actions.length > 0) {
      const panel = document.createElement('div');
      panel.className = 'actions-panel';
      panel.innerHTML = `<strong>待执行操作：</strong>${formatActions(msg.actions)}
        <div class="action-buttons">
          <button class="btn-confirm" onclick="confirmActions()">确认执行</button>
          <button class="btn-cancel" onclick="cancelActions()">取消</button>
        </div>`;
      div.appendChild(panel);
    }

    if (msg.results && msg.results.length > 0) {
      const panel = document.createElement('div');
      panel.className = 'results-panel';
      const resultsHtml = formatResults(msg.results);

      // Check if any result contains a long report
      const hasReport = msg.results.some(r => r.success && r.message.length > 200);
      const copyBtn = hasReport
        ? `<button class="btn-copy" onclick="copyReport(this)">复制周报</button>`
        : '';

      panel.innerHTML = `<strong>执行结果：</strong>${resultsHtml}${copyBtn}`;
      div.appendChild(panel);
    }

    messagesEl.appendChild(div);
  }

  messagesEl.scrollTop = messagesEl.scrollHeight;
  sendBtn.disabled = hasPendingActions;
}
```

Add the `copyReport` function at the end of the file (before the `window.addEventListener` block):

```javascript
function copyReport(btn) {
  const panel = btn.closest('.results-panel');
  const items = panel.querySelectorAll('li');
  let text = '';
  items.forEach(li => {
    // Remove emoji prefix for clean copy
    text += li.textContent.replace(/^[✅❌]\s*/, '') + '\n';
  });
  vscode.postMessage({ command: 'copyReport', text: text.trim() });
}
```

Add the `copyReport` case to the message handler in `ChatSidebar` (`src/chat/sidebar.ts`). Add a new case in the `onDidReceiveMessage` switch:

```typescript
case 'copyReport':
  await vscode.env.clipboard.writeText(msg.text);
  vscode.window.showInformationMessage('周报已复制到剪贴板');
  return;
```

- [ ] **Step 2: Add copy button styles to chat.css**

Add to `webview/chat.css` (at the end):

```css
.btn-copy {
  margin-top: 8px;
  padding: 4px 16px;
  border-radius: 4px;
  border: none;
  cursor: pointer;
  font-size: 13px;
  background: var(--vscode-button-secondaryBackground);
  color: var(--vscode-button-secondaryForeground);
}

.btn-copy:hover {
  background: var(--vscode-button-secondaryHoverBackground);
}

/* Typing indicator */
.typing {
  display: inline-block;
  padding: 10px 14px;
  background: var(--vscode-input-background);
  border-radius: 12px;
  border-bottom-left-radius: 4px;
  color: var(--vscode-descriptionForeground);
  font-size: 14px;
}

/* Disable send button */
#sendBtn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
```

Also add to `webview/chat.js` — add a typing indicator when waiting for AI response. Add after `sendMessage()` function sets `inputEl.value = ''`:

```javascript
function sendMessage() {
  const text = inputEl.value.trim();
  if (!text || hasPendingActions) return;
  vscode.postMessage({ command: 'sendMessage', text });
  inputEl.value = '';
  inputEl.style.height = 'auto';

  // Show typing indicator
  const typingEl = document.createElement('div');
  typingEl.className = 'msg assistant';
  typingEl.id = 'typing-indicator';
  typingEl.innerHTML = '<div class="msg-label">AI 助手</div><div class="msg-bubble typing">思考中...</div>';
  messagesEl.appendChild(typingEl);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
```

Update `renderMessages` to remove the typing indicator — add at the start of `renderMessages`:

```javascript
function renderMessages(messages, pending) {
  hasPendingActions = pending;
  messagesEl.innerHTML = '';
  // (rest remains the same)
```

The `messagesEl.innerHTML = '';` already clears the typing indicator since it's appended to `messagesEl`.

- [ ] **Step 3: Build and verify**

Run: `npm run build`
Expected: Build succeeds

- [ ] **Step 4: Commit**

```bash
git add webview/chat.js webview/chat.css src/chat/sidebar.ts
git commit -m "feat: enhance chat UI with report display, copy button, and typing indicator"
```

---

### Task 9: 端到端手动验证

**Files:** None (manual testing)

- [ ] **Step 1: Build and package**

Run: `npm run build`

- [ ] **Step 2: Launch Extension Development Host**

Press F5 in VSCode to launch Extension Development Host.

- [ ] **Step 3: Verify sidebar chat view appears**

- Open the WorkLog activity bar
- Confirm "AI 助手" view appears below "我的事项"
- Click on it to see the chat interface

- [ ] **Step 4: Test basic chat flow**

Type: `帮我创建一个项目叫"测试项目"`
Expected: AI responds with action to create project, "确认执行" and "取消" buttons appear.

- [ ] **Step 5: Test multi-turn conversation**

After confirming, type: `在这个项目下添加一个目标叫"登录模块"`
Expected: AI remembers the "测试项目" context and suggests creating the goal under it.

- [ ] **Step 6: Test report generation**

Type: `帮我生成本周周报`
Expected: AI responds with generateReport action, confirmation executes and shows report content.

- [ ] **Step 7: Test query**

Type: `我有哪些待办事项？`
Expected: AI queries current data and returns results in reply text.

- [ ] **Step 8: Verify tree view syncs after actions**

After confirming any CRUD action, check the tree view refreshes automatically.
