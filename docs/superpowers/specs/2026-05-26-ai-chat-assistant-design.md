# AI 对话助手（侧边栏内嵌）设计

## 概述

将现有 ChatPanel（WebviewPanel）改造为 ChatSidebar（WebviewView），嵌入 WorkLog 侧边栏。用户通过自然语言完成所有插件功能。

## 需求

- 侧边栏内嵌聊天界面
- 基础 CRUD 操作（创建/删除项目、目标、事项，修改状态）
- 智能查询与筛选
- 通过自然语言触发周报生成
- 多轮对话上下文（保留历史，AI 记住上下文）
- Copilot 优先 + 自定义 API 回退

## 架构

改造现有 `ChatPanel` → `ChatSidebar`，实现 `WebviewViewProvider` 接口。复用现有 AI 管道（prompt.ts / parser.ts / executor.ts）。

## 文件变更

| 文件 | 变更 |
|------|------|
| `src/chat/panel.ts` | 改造为 ChatSidebar，实现 WebviewViewProvider，增加多轮上下文 + Copilot 优先 |
| `src/chat/prompt.ts` | 增加 generateReport 操作到 system prompt |
| `src/chat/types.ts` | 增加 GenerateReportAction 类型 |
| `src/chat/executor.ts` | 增加 generateReport 执行逻辑 |
| `src/extension.ts` | 注册 WebviewViewProvider + openChat 命令 |
| `package.json` | 添加 views 配置和 openChat 命令 |
| `webview/chat.js` | 支持显示周报结果（带复制按钮） |
| `webview/chat.css` | 周报结果样式 |

## 详细设计

### 1. ChatSidebar（WebviewViewProvider）

替换现有 ChatPanel，核心差异：

- 使用 `vscode.window.registerWebviewViewProvider` 注册
- `resolveWebviewView` 中初始化 webview（加载 HTML、绑定消息监听）
- 单例模式：视图由 VSCode 管理生命周期，不需要手动 createOrShow
- 多轮对话：维护 `messages: ChatMessage[]`，每次发送时将最近 10 轮上下文发给 AI

```typescript
class ChatSidebar implements vscode.WebviewViewProvider {
  public static readonly viewId = 'worklog-chat';
  private view?: vscode.WebviewView;
  private messages: ChatMessage[] = [];
  private pendingActions: ChatAction[] | undefined;

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.view = webviewView;
    // 设置 webview 选项、加载 HTML、绑定消息
  }
}
```

### 2. 多轮对话机制

每次用户发送消息时：

1. 重新构建 `dataContext`（从 store 读取最新数据）
2. 构建 `systemPrompt`（含最新 dataContext + 操作说明）
3. 组装消息列表：systemPrompt + 最近 10 轮历史 + 新用户消息
4. 发给 AI（Copilot 优先 → 自定义 API 回退）
5. 解析响应，展示回复和待确认操作

Copilot 路径使用 `vscode.LanguageModelChatMessage` 数组发送；API 路径将多轮消息拼接为 OpenAI chat completions 格式。

### 3. 扩展 Actions：generateReport

新增 action 类型：

```typescript
interface GenerateReportAction {
  type: 'generateReport';
}
```

System prompt 中增加说明：

```
| generateReport | (无) | 生成周报 |
```

执行逻辑：提取 `generateReport.ts` 中的核心逻辑为独立函数 `generateWeeklyReportText(store, changelog, config)`，在 executor 中调用该函数，将生成的周报 Markdown 文本作为执行结果返回到聊天界面。

### 4. 侧边栏视图配置

package.json views 配置：

```json
{
  "views": {
    "worklog": [
      { "id": "worklog-items", "name": "事项列表" },
      { "id": "worklog-chat", "name": "AI 助手", "type": "webview" }
    ]
  }
}
```

添加命令 `worklog.openChat`，用于从命令面板聚焦到聊天视图。

### 5. AI 调用策略

```
1. 尝试 vscode.lm.selectChatModels({ vendor: 'copilot' })
2. 如有可用模型 → 使用 Copilot 发送多轮消息
3. 如 Copilot 不可用 → 读取 worklog.ai 配置
4. 如有 apiKey → 使用自定义 API（OpenAI chat completions 格式）
5. 如都不可用 → 提示用户配置
```

### 6. Webview 消息协议

扩展 → Webview：
- `updateMessages`：更新消息列表和待确认状态

Webview → 扩展：
- `sendMessage`：用户发送文本
- `confirm`：确认执行操作
- `cancel`：取消待执行操作

### 7. 周报结果展示

当执行结果包含周报内容时，webview 中以卡片形式展示，带"复制到剪贴板"按钮。

## 不做的事

- 不实现流式输出（首次版本先同步返回完整响应）
- 不实现聊天历史持久化（重启后清空）
- 不改造现有 @worklog Chat Participant（保持独立）
- 不增加新的 AI provider（复用现有配置）
