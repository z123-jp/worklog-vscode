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
