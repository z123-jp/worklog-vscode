import { ChangelogEntry } from '../data/models';

const DEFAULT_PROMPT_TEMPLATE = `你是一个周报生成助手。根据以下本周的工作事项数据，生成一份结构清晰的中文周报。

要求：
1. 按项目 > 目标分组
2. 标注完成、进行中、待办状态
3. 在末尾添加「下周计划」部分，基于待办事项推断
4. 语言简洁专业，不要冗余

## 本周数据

{{data}}

## 输出格式

# 周报 {{weekRange}}

## 项目名称
### 目标名称
- ✅ 已完成的事项
- ⟳ 进行中的任务
- 📌 待办事项

## 下周计划
- 计划内容`;

export function buildPrompt(
  data: string,
  weekRange: string,
  customTemplate?: string,
): string {
  const template = customTemplate || DEFAULT_PROMPT_TEMPLATE;
  return template
    .replace('{{data}}', data)
    .replace('{{weekRange}}', weekRange);
}

export function formatChangelogForPrompt(
  entries: ChangelogEntry[],
  entityNames: Map<string, string>,
): string {
  const lines: string[] = [];

  const grouped = new Map<string, ChangelogEntry[]>();
  for (const entry of entries) {
    const key = `${entry.entityType}:${entry.entityId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(entry);
  }

  for (const [key, keyEntries] of grouped) {
    const name = entityNames.get(key) || key;
    lines.push(`### ${name}`);
    for (const e of keyEntries) {
      const time = new Date(e.timestamp).toLocaleDateString('zh-CN');
      if (e.action === 'created') {
        lines.push(`- [${time}] 新建 (值: ${e.newValue})`);
      } else if (e.action === 'status_changed') {
        lines.push(`- [${time}] 状态变更: ${e.oldValue} → ${e.newValue}`);
      } else if (e.action === 'deleted') {
        lines.push(`- [${time}] 删除 (值: ${e.oldValue})`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
