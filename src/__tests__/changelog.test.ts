import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { Changelog } from '../data/changelog';

describe('Changelog', () => {
  let changelog: Changelog;
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'worklog-cl-test-'));
    changelog = new Changelog(tmpDir);
    await changelog.init();
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('should append an entry', async () => {
    await changelog.append({
      entityType: 'project',
      entityId: 'p1',
      action: 'created',
      oldValue: null,
      newValue: 'Test Project',
    });
    const entries = await changelog.getAll();
    expect(entries).toHaveLength(1);
    expect(entries[0].entityId).toBe('p1');
    expect(entries[0].action).toBe('created');
  });

  it('should get entries for a date range', async () => {
    const now = new Date();
    const lastWeek = new Date(now);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);

    await changelog.append({
      entityType: 'item',
      entityId: 'i1',
      action: 'status_changed',
      oldValue: 'todo',
      newValue: 'done',
    });

    const entries = await changelog.getRange(lastWeek, nextWeek);
    expect(entries).toHaveLength(1);

    const futureEntries = await changelog.getRange(
      new Date(now.getTime() + 86400000),
      new Date(now.getTime() + 172800000),
    );
    expect(futureEntries).toHaveLength(0);
  });

  it('should filter entries by entity type', async () => {
    await changelog.append({ entityType: 'project', entityId: 'p1', action: 'created', oldValue: null, newValue: 'P1' });
    await changelog.append({ entityType: 'item', entityId: 'i1', action: 'created', oldValue: null, newValue: 'I1' });

    const items = await changelog.getByType('item');
    expect(items).toHaveLength(1);
    expect(items[0].entityType).toBe('item');
  });
});