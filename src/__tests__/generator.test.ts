import { describe, it, expect } from 'vitest';
import { aggregateWeeklyData, getWeekRange } from '../report/generator';
import { ChangelogEntry } from '../data/models';

describe('ReportGenerator', () => {
  describe('getWeekRange', () => {
    it('should return Monday to Sunday range', () => {
      // 2026-05-22 is a Friday
      const friday = new Date('2026-05-22T10:00:00Z');
      const range = getWeekRange(friday);
      expect(range).toContain('2026-05-18');
      expect(range).toContain('2026-05-24');
    });
  });

  describe('aggregateWeeklyData', () => {
    it('should group entries by entity', () => {
      const entries: ChangelogEntry[] = [
        {
          id: '1',
          entityType: 'item',
          entityId: 'item-1',
          action: 'created',
          oldValue: null,
          newValue: 'Task A',
          timestamp: new Date().toISOString(),
        },
        {
          id: '2',
          entityType: 'item',
          entityId: 'item-1',
          action: 'status_changed',
          oldValue: 'todo',
          newValue: 'done',
          timestamp: new Date().toISOString(),
        },
        {
          id: '3',
          entityType: 'item',
          entityId: 'item-2',
          action: 'created',
          oldValue: null,
          newValue: 'Task B',
          timestamp: new Date().toISOString(),
        },
      ];

      const entityNames = new Map<string, string>();
      entityNames.set('item:item-1', 'Task A');
      entityNames.set('item:item-2', 'Task B');

      const result = aggregateWeeklyData(entries, entityNames);
      expect(result).toContain('Task A');
      expect(result).toContain('Task B');
    });

    it('should return empty string for no entries', () => {
      const result = aggregateWeeklyData([], new Map());
      expect(result).toBe('');
    });
  });
});
