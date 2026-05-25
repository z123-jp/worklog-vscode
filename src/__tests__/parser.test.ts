import { describe, it, expect } from 'vitest';
import { parseAiResponse } from '../chat/parser';

describe('chat/parser', () => {
  it('should parse valid JSON response', () => {
    const input = JSON.stringify({
      actions: [
        { type: 'createProject', name: '用户系统' },
        { type: 'createGoal', projectName: '用户系统', name: '登录模块' },
      ],
      reply: '我将创建项目「用户系统」和目标「登录模块」',
    });
    const result = parseAiResponse(input);
    expect(result.actions).toHaveLength(2);
    expect(result.actions[0].type).toBe('createProject');
    expect(result.reply).toContain('用户系统');
  });

  it('should parse query with no actions', () => {
    const input = JSON.stringify({
      actions: [{ type: 'query', filter: '待办' }],
      reply: '当前有 2 个待办事项',
    });
    const result = parseAiResponse(input);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].type).toBe('query');
  });

  it('should extract JSON from markdown code block', () => {
    const input = '```json\n{"actions":[],"reply":"你好"}\n```';
    const result = parseAiResponse(input);
    expect(result.actions).toEqual([]);
    expect(result.reply).toBe('你好');
  });

  it('should return empty actions for unparseable response', () => {
    const input = 'This is not JSON at all';
    const result = parseAiResponse(input);
    expect(result.actions).toEqual([]);
    expect(result.reply).toBe(input);
  });

  it('should handle missing actions field gracefully', () => {
    const input = JSON.stringify({ reply: 'just a reply' });
    const result = parseAiResponse(input);
    expect(result.actions).toEqual([]);
    expect(result.reply).toBe('just a reply');
  });

  it('should filter out invalid action types', () => {
    const input = JSON.stringify({
      actions: [
        { type: 'createProject', name: 'Test' },
        { type: 'invalidAction', foo: 'bar' },
      ],
      reply: 'test',
    });
    const result = parseAiResponse(input);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].type).toBe('createProject');
  });

  it('should parse generateReport action', () => {
    const input = JSON.stringify({
      actions: [{ type: 'generateReport' }],
      reply: '我来为你生成本周周报',
    });
    const result = parseAiResponse(input);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].type).toBe('generateReport');
  });
});
