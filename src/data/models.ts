export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  status: 'active' | 'archived';
}

export interface Goal {
  id: string;
  projectId: string;
  name: string;
  description: string;
  createdAt: string;
  status: 'active' | 'completed';
}

export type ItemStatus = 'todo' | 'in-progress' | 'done';
export type ItemPriority = 'low' | 'medium' | 'high';

export interface Item {
  id: string;
  goalId: string;
  title: string;
  description: string;
  status: ItemStatus;
  priority: ItemPriority;
  createdAt: string;
  completedAt: string | null;
}

export type EntityType = 'project' | 'goal' | 'item';
export type ChangeAction = 'created' | 'status_changed' | 'deleted';

export interface ChangelogEntry {
  id: string;
  entityType: EntityType;
  entityId: string;
  action: ChangeAction;
  oldValue: string | null;
  newValue: string | null;
  timestamp: string;
}
