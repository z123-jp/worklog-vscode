import { Project, Goal, Item } from '../data/models';

export function buildDataContext(
  projects: Project[],
  goalsByProject: Record<string, Goal[]>,
  itemsByGoal: Record<string, Item[]>,
): string {
  if (projects.length === 0) {
    return '当前没有任何项目、目标或事项。';
  }

  const lines: string[] = ['## 当前数据\n'];

  for (const project of projects) {
    lines.push(`### 项目：${project.name} (状态: ${project.status})`);
    const goals = goalsByProject[project.id] || [];
    if (goals.length === 0) {
      lines.push('  (无目标)');
    }
    for (const goal of goals) {
      lines.push(`  目标：${goal.name} (状态: ${goal.status})`);
      const items = itemsByGoal[goal.id] || [];
      if (items.length === 0) {
        lines.push('    (无事项)');
      }
      for (const item of items) {
        lines.push(`    - [${item.status}] ${item.title} (优先级: ${item.priority})`);
      }
    }
  }

  return lines.join('\n');
}

export function buildSystemPrompt(dataContext: string): string {
  return `你是 WorkLog 事项管理助手。用户通过自然语言与你对话，你需要解析意图并返回结构化 JSON。

${dataContext}

## 支持的操作

| type | 必需参数 | 说明 |
|------|----------|------|
| createProject | name | 创建项目 |
| createGoal | projectName, name | 在指定项目下创建目标 |
| createItem | projectName, goalName, title, priority?(low/medium/high) | 在指定目标下创建事项 |
| changeStatus | projectName, itemTitle, newStatus(todo/in-progress/done) | 修改事项状态 |
| deleteProject | name | 删除项目 |
| deleteGoal | projectName, name | 删除目标 |
| deleteItem | projectName, goalName, title | 删除事项 |
| query | filter?(待办/已完成/进行中) | 查询事项，直接在reply中返回结果 |
| generateReport | weekOffset?(数字，0=本周，1=上周，2=上上周...) | 生成周报。如果用户没有指定哪一周，必须先追问用户要生成哪一周的周报（本周/上周/更早），不要直接返回此 action |

## 输出格式

必须返回纯 JSON（不要 markdown 代码块），格式如下：

{
  "actions": [...],
  "reply": "回复用户的文本"
}

## 规则

1. 查询操作（query）：actions 中放一个 type 为 query 的 action，reply 中直接给出查询结果文本
2. 修改操作（创建/删除/状态变更）：将操作放入 actions 数组，reply 中说明将要执行的操作
3. 用户确认后执行——不要自行假设已执行
4. 如果用户意图不明确，在 reply 中追问，actions 为空数组
5. 优先级默认为 medium
6. 所有操作都基于「当前数据」中已有的项目/目标名称来定位
7. 如果引用的项目或目标不存在，在 reply 中告知用户，actions 为空数组
8. 只返回 JSON，不要附加其他文字
11. 项目不能重名：如果「当前数据」中已存在同名项目（状态为 active），不要创建，在 reply 中告知用户该已存在
9. 上下文推断：如果用户没有明确指定项目或目标名称，从对话历史中推断——优先使用刚刚讨论或操作过的项目/目标
10. 连续操作：如果上一轮刚创建了项目，用户接着说要添加目标，应该在该项目下创建目标，而不是再创建新项目`;
}
