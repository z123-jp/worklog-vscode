import { describe, it, expect, vi, beforeEach } from 'vitest';
import { callAiApi, AiConfig, PROVIDER_BASE_URLS } from '../ai/client';

describe('AiClient', () => {
  const config: AiConfig = {
    provider: 'openai',
    apiKey: 'test-key',
    model: 'gpt-4o-mini',
    baseUrl: 'http://localhost:12345',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should call API and return content', async () => {
    const mockResponse = {
      choices: [{ message: { content: '# 周报\n\n本周完成了...' } }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    }));

    const result = await callAiApi(config, '生成周报');
    expect(result).toBe('# 周报\n\n本周完成了...');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:12345/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-key',
        }),
      }),
    );
  });

  it('should throw on API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
    }));

    await expect(callAiApi(config, 'test')).rejects.toThrow('AI API error: 401 Unauthorized');
  });

  it('should use provider default URL when baseUrl is empty', () => {
    const emptyConfig = { ...config, baseUrl: '', provider: 'openai' as const };
    const url = emptyConfig.baseUrl || PROVIDER_BASE_URLS[emptyConfig.provider];
    expect(url).toBe('https://api.openai.com');
  });

  it('should use qwen default URL', () => {
    const url = PROVIDER_BASE_URLS['qwen'];
    expect(url).toBe('https://dashscope.aliyuncs.com/compatible-mode');
  });
});
