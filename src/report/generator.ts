import { ChangelogEntry } from '../data/models';
import { formatChangelogForPrompt } from '../ai/prompt';

export function getWeekRange(date: Date = new Date()): string {
  const day = date.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(date);
  monday.setDate(date.getDate() - diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return `${fmt(monday)} ~ ${fmt(sunday)}`;
}

export function getWeekStartEnd(date: Date = new Date()): { start: Date; end: Date } {
  const day = date.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(date);
  monday.setDate(date.getDate() - diffToMonday);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { start: monday, end: sunday };
}

export function aggregateWeeklyData(
  entries: ChangelogEntry[],
  entityNames: Map<string, string>,
): string {
  if (entries.length === 0) return '';
  return formatChangelogForPrompt(entries, entityNames);
}
