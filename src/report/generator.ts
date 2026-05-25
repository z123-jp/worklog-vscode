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

/** Get the Monday of the week that is `weekOffset` weeks from now (0=this week, 1=last week, etc.) */
export function getWeekMonday(weekOffset: number = 0): Date {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(now);
  monday.setDate(now.getDate() - diffToMonday - weekOffset * 7);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export interface WeekOption {
  label: string;
  weekOffset: number;
  start: Date;
  end: Date;
  weekRange: string;
}

/** Build a list of recent weeks that have changelog entries, plus the current week */
export function getAvailableWeeks(entries: ChangelogEntry[], count: number = 8): WeekOption[] {
  const weeks: WeekOption[] = [];

  // Always include current week
  const currentStart = getWeekMonday(0);
  const currentEnd = new Date(currentStart);
  currentEnd.setDate(currentStart.getDate() + 6);
  currentEnd.setHours(23, 59, 59, 999);

  weeks.push({
    label: `本周 (${getWeekRange(new Date())})`,
    weekOffset: 0,
    start: currentStart,
    end: currentEnd,
    weekRange: getWeekRange(new Date()),
  });

  // Find the earliest entry date to know how far back to go
  if (entries.length === 0) {
    // Just add a few empty past weeks
    for (let i = 1; i < Math.min(count, 4); i++) {
      const start = getWeekMonday(i);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      weeks.push({
        label: getWeekLabel(i, start),
        weekOffset: i,
        start,
        end,
        weekRange: getWeekRange(start),
      });
    }
    return weeks;
  }

  const earliest = new Date(entries.reduce((min, e) => {
    const t = new Date(e.timestamp).getTime();
    return t < min ? t : min;
  }, Date.now()));

  // Calculate how many weeks back the earliest entry is
  const weeksBack = Math.ceil((currentStart.getTime() - earliest.getTime()) / (7 * 24 * 60 * 60 * 1000));

  for (let i = 1; i <= Math.min(weeksBack + 1, count - 1); i++) {
    const start = getWeekMonday(i);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    // Check if this week has any entries
    const hasEntries = entries.some(e => {
      const t = new Date(e.timestamp).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });

    weeks.push({
      label: hasEntries ? getWeekLabel(i, start) : `${getWeekLabel(i, start)} (无记录)`,
      weekOffset: i,
      start,
      end,
      weekRange: getWeekRange(start),
    });
  }

  return weeks;
}

function getWeekLabel(offset: number, monday: Date): string {
  if (offset === 0) return `本周`;
  if (offset === 1) return `上周`;
  return `${getWeekRange(monday)}`;
}

export function aggregateWeeklyData(
  entries: ChangelogEntry[],
  entityNames: Map<string, string>,
): string {
  if (entries.length === 0) return '';
  return formatChangelogForPrompt(entries, entityNames);
}
