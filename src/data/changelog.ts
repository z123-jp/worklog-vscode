import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { ChangelogEntry, EntityType, ChangeAction } from './models';

export class Changelog {
  private filePath: string;

  constructor(workspaceRoot: string) {
    this.filePath = path.join(workspaceRoot, '.worklog', 'changelog.json');
  }

  async init(): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    try {
      await fs.access(this.filePath);
    } catch {
      await fs.writeFile(this.filePath, '[]', 'utf-8');
    }
  }

  async append(entry: {
    entityType: EntityType;
    entityId: string;
    action: ChangeAction;
    oldValue: string | null;
    newValue: string | null;
  }): Promise<ChangelogEntry> {
    const entries = await this.getAll();
    const newEntry: ChangelogEntry = {
      id: crypto.randomUUID(),
      ...entry,
      timestamp: new Date().toISOString(),
    };
    entries.push(newEntry);
    await fs.writeFile(this.filePath, JSON.stringify(entries, null, 2), 'utf-8');
    return newEntry;
  }

  async getAll(): Promise<ChangelogEntry[]> {
    const data = await fs.readFile(this.filePath, 'utf-8');
    return JSON.parse(data) as ChangelogEntry[];
  }

  async getRange(start: Date, end: Date): Promise<ChangelogEntry[]> {
    const entries = await this.getAll();
    return entries.filter(e => {
      const t = new Date(e.timestamp).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
  }

  async getByType(entityType: EntityType): Promise<ChangelogEntry[]> {
    const entries = await this.getAll();
    return entries.filter(e => e.entityType === entityType);
  }
}