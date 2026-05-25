import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, buildDataContext } from '../chat/prompt';
import { Project, Goal, Item } from '../data/models';

describe('chat/prompt', () => {
  const projects: Project[] = [
    { id: 'p1', name: '用户系统', description: '', createdAt: '2026-01-01T00:00:00Z', status: 'active' },
  ];
  const goals: Goal[] = [
    { id: 'g1', projectId: 'p1', name: '登录模块', description: '', createdAt: '2026-01-01T00:00:00Z', status: 'active' },
  ];
  const items: Item[] = [
    { id: 'i1', goalId: 'g1', title: '实现注册页面', description: '', status: 'todo', priority: 'high', createdAt: '2026-01-01T00:00:00Z', completedAt: null },
  ];

  describe('buildDataContext', () => {
    it('should format projects, goals, and items into context string', () => {
      const result = buildDataContext(projects, { p1: goals }, { g1: items });
      expect(result).toContain('用户系统');
      expect(result).toContain('登录模块');
      expect(result).toContain('实现注册页面');
      expect(result).toContain('todo');
      expect(result).toContain('high');
    });

    it('should handle empty data', () => {
      const result = buildDataContext([], {}, {});
      expect(result).toContain('当前没有任何项目');
    });
  });

  describe('buildSystemPrompt', () => {
    it('should contain action type instructions', () => {
      const prompt = buildSystemPrompt('');
      expect(prompt).toContain('createProject');
      expect(prompt).toContain('changeStatus');
      expect(prompt).toContain('query');
      expect(prompt).toContain('generateReport');
      expect(prompt).toContain('JSON');
    });

    it('should include generateReport in system prompt', () => {
      const dataContext = '当前没有任何项目、目标或事项。';
      const prompt = buildSystemPrompt(dataContext);
      expect(prompt).toContain('generateReport');
    });

    it('should include data context', () => {
      const dataContext = '项目：用户系统';
      const prompt = buildSystemPrompt(dataContext);
      expect(prompt).toContain(dataContext);
    });
  });
});
