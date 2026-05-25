import * as vscode from 'vscode';
import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { WorklogTreeProvider } from '../tree/provider';
import { buildSystemPrompt, buildDataContext } from './prompt';
import { parseAiResponse } from './parser';
import { executeActions } from './executor';
import { callAiApi, AiConfig } from '../ai/client';
import { ChatAction } from './types';

const CONFIRM_COMMAND = 'worklog.chat.confirm';

interface PendingActions {
  actions: ChatAction[];
  store: WorklogStore;
  changelog: Changelog;
  treeProvider: WorklogTreeProvider;
}

let pendingConfirmation: PendingActions | undefined;

export function registerChatParticipant(
  context: vscode.ExtensionContext,
  store: WorklogStore,
  changelog: Changelog,
  treeProvider: WorklogTreeProvider,
): vscode.Disposable {
  const participant = vscode.chat.createChatParticipant('worklog', async (request, context, stream, token) => {
    const userMessage = request.prompt;

    const dataContext = await buildCurrentDataContext(store);
    const systemPrompt = buildSystemPrompt(dataContext);

    const aiResponse = await callAi(systemPrompt, userMessage, token);
    if (!aiResponse) {
      stream.markdown('无法获取 AI 响应，请检查 AI 配置（需要 Copilot 或配置 worklog.ai.apiKey）。');
      return;
    }

    const parsed = parseAiResponse(aiResponse);
    stream.markdown(parsed.reply);

    if (parsed.actions.length > 0) {
      const hasMutatingAction = parsed.actions.some(a => a.type !== 'query');
      if (hasMutatingAction) {
        stream.markdown('\n\n');
        stream.button({
          title: '确认执行',
          command: CONFIRM_COMMAND,
          arguments: [JSON.stringify(parsed.actions)]
        });
        pendingConfirmation = { actions: parsed.actions, store, changelog, treeProvider };
      }
    }
  });

  // Set participant metadata
  participant.iconPath = vscode.Uri.file(context.asAbsolutePath('resources/icon.svg'));

  const confirmCmd = vscode.commands.registerCommand(CONFIRM_COMMAND, async (actionsJson: string) => {
    if (!pendingConfirmation) {
      vscode.window.showWarningMessage('没有待确认的操作');
      return;
    }

    const { actions, store: s, changelog: c, treeProvider: tp } = pendingConfirmation;
    pendingConfirmation = undefined;

    const results = await executeActions(actions, s, c);
    tp.refresh();

    const successCount = results.filter(r => r.success).length;
    const failCount = results.length - successCount;
    let msg = '执行结果：\n';
    for (const r of results) {
      msg += `- ${r.success ? '✅' : '❌'} ${r.message}\n`;
    }
    if (failCount > 0) {
      msg += `\n${successCount} 个成功，${failCount} 个失败`;
    }
    vscode.window.showInformationMessage(msg.trim());
  });

  context.subscriptions.push(participant, confirmCmd);
  return participant;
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

async function callAi(
  systemPrompt: string,
  userMessage: string,
  token: vscode.CancellationToken,
): Promise<string | undefined> {
  // Try VS Code Language Model first
  try {
    const models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
    if (models.length > 0) {
      const model = models[0];
      const messages = [
        vscode.LanguageModelChatMessage.Assistant(systemPrompt),
        vscode.LanguageModelChatMessage.User(userMessage),
      ];
      const response = await model.sendRequest(messages, {}, token);
      let text = '';
      for await (const chunk of response.text) {
        text += chunk;
      }
      return text;
    }
  } catch {
    // VS Code LM not available, fallback
  }

  // Fallback to OpenAI-compatible API
  const config = getAiConfig();
  if (!config.apiKey) {
    return undefined;
  }

  const fullPrompt = `${systemPrompt}\n\n用户：${userMessage}`;
  return callAiApi(config, fullPrompt);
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
