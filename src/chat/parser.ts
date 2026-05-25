import { ChatAction, ParsedResponse } from './types';

const VALID_ACTION_TYPES: Set<string> = new Set([
  'createProject',
  'createGoal',
  'createItem',
  'changeStatus',
  'deleteProject',
  'deleteGoal',
  'deleteItem',
  'query',
  'generateReport',
]);

export function parseAiResponse(raw: string): ParsedResponse {
  const jsonStr = extractJson(raw);
  if (!jsonStr) {
    return { actions: [], reply: raw };
  }

  try {
    const parsed = JSON.parse(jsonStr);
    const actions: ChatAction[] = Array.isArray(parsed.actions)
      ? parsed.actions.filter((a: any) => a && typeof a.type === 'string' && VALID_ACTION_TYPES.has(a.type))
      : [];
    const reply: string = typeof parsed.reply === 'string' ? parsed.reply : raw;
    return { actions, reply };
  } catch {
    return { actions: [], reply: raw };
  }
}

function extractJson(raw: string): string | null {
  const trimmed = raw.trim();

  if (trimmed.startsWith('{')) {
    return trimmed;
  }

  const codeBlockMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  const braceMatch = trimmed.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    return braceMatch[0];
  }

  return null;
}
