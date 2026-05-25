import { WorklogStore } from '../data/store';
import { Changelog } from '../data/changelog';
import { getWeekStartEnd, getWeekRange, aggregateWeeklyData, getWeekMonday, getAvailableWeeks, WeekOption } from './generator';
import { callAiApi, AiConfig } from '../ai/client';
import { buildPrompt } from '../ai/prompt';

export interface AiConfigWithTemplate extends AiConfig {
  promptTemplate: string;
}

export async function generateWeeklyReportText(
  store: WorklogStore,
  changelog: Changelog,
  config: AiConfigWithTemplate,
  weekOffset: number = 0,
): Promise<{ report: string; weekRange: string }> {
  const monday = getWeekMonday(weekOffset);
  const { start, end } = getWeekStartEnd(monday);
  const weekRange = getWeekRange(monday);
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
    return { report: `${weekRange} 没有工作记录。`, weekRange };
  }

  const prompt = buildPrompt(data, weekRange, config.promptTemplate || undefined);
  const report = await callAiApi(config, prompt);
  return { report, weekRange };
}

export async function getWeekOptions(changelog: Changelog): Promise<WeekOption[]> {
  const allEntries = await changelog.getAll();
  return getAvailableWeeks(allEntries);
}
