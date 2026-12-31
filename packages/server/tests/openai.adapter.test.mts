import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildOpenAIResponsesPayload,
  normalizeOpenAIUsage,
  OpenAIAdapter,
  ResponseIncompleteError,
} from '../src/adapters/openai.adapter.js';
import { AiService } from '../src/services/ai.service.js';

const { responses, completions } = vi.hoisted(() => ({ responses: vi.fn(), completions: vi.fn() }));
vi.mock('openai', () => ({
  default: class {
    responses = { create: responses };
    chat = { completions: { create: completions } };
  },
}));

const adapter = new OpenAIAdapter({ apiKey: 'offline' });
const messages = [{ role: 'user' as const, content: '질문' }];
const completed = { status: 'completed', output_text: '답변' };

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe('OpenAIAdapter', () => {
  it.each([
    ['low', 4096, 30_000],
    ['medium', 8192, 60_000],
    ['high', 16384, 120_000],
    ['xhigh', 32768, 180_000],
    ['max', 36000, 240_000],
  ] as const)('uses the %s Responses budget without sampling options', async (effort, limit, timeout) => {
    responses.mockResolvedValue(completed);
    await adapter.chat({
      messages, system: '지침', params: { model: 'gpt-6-luna', effort, temperature: 0, topP: 1 },
    });
    expect(responses).toHaveBeenCalledWith({
      model: 'gpt-6-luna', input: messages, instructions: '지침', store: false,
      reasoning: { effort }, max_output_tokens: limit,
    }, { timeout });
    expect(completions).not.toHaveBeenCalled();
  });

  it('uses the service model, defaults to medium and counts nested usage only once', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'offline');
    vi.stubEnv('OPENAI_MODEL', 'gpt-5-mini');
    const usage = {
      input_tokens: 10, input_tokens_details: { cached_tokens: 4 },
      output_tokens: 8, output_tokens_details: { reasoning_tokens: 6 },
    };
    const raw = {
      status: 'completed', usage,
      output: [
        { type: 'reasoning' },
        { type: 'message', content: [{ type: 'output_text', text: '답' }, { type: 'output_text', text: '변' }] },
      ],
    };
    responses.mockResolvedValue(raw);
    const service = new AiService();
    expect(await service.chatWithOpenAI({ messages })).toEqual({
      content: '답변', finishReason: 'stop', raw,
      usage: { promptTokens: 10, completionTokens: 8, totalTokens: 18 },
    });
    expect(responses).toHaveBeenCalledWith({
      model: 'gpt-5-mini', input: messages, store: false, reasoning: { effort: 'medium' }, max_output_tokens: 8192,
    }, { timeout: 60_000 });
    expect(normalizeOpenAIUsage(usage)).toEqual({
      input_tokens: 10, cached_input_tokens: 4, output_tokens: 8, reasoning_output_tokens: 6,
    });
    expect(() => normalizeOpenAIUsage({ ...usage, output_tokens: 5 })).toThrow(RangeError);
  });

  it('rejects partial output with the reason and never retries via chat', async () => {
    responses.mockResolvedValue({
      status: 'incomplete', output_text: '부분 응답', incomplete_details: { reason: 'max_output_tokens' },
    });
    const result = adapter.chat({ messages, params: { model: 'gpt-6-luna', maxTokens: 1000 } });
    await expect(result).rejects.toBeInstanceOf(ResponseIncompleteError);
    await expect(result).rejects.toMatchObject({ reason: 'max_output_tokens' });
    expect(responses.mock.calls[0]?.[0]).toMatchObject({ max_output_tokens: 1000 });
    expect(responses.mock.calls[0]?.[0]).not.toHaveProperty('max_tokens');
    expect(completions).not.toHaveBeenCalled();
  });

  it('rejects a refusal even after receiving text', async () => {
    responses.mockResolvedValue({
      ...completed,
      output: [{ type: 'message', content: [{ type: 'output_text', text: '부분' }, { type: 'refusal' }] }],
    });
    await expect(adapter.chat({ messages, params: { model: 'gpt-5' } })).rejects.toThrow('refusal');
  });

  it('rejects unsupported options in the shared payload contract', () => {
    const options = { model: 'gpt-6-luna', input: messages };
    expect(() => buildOpenAIResponsesPayload({ ...options, temperature: 0 })).toThrow(TypeError);
    expect(() => buildOpenAIResponsesPayload({ ...options, top_p: 1 })).toThrow(TypeError);
    expect(() => buildOpenAIResponsesPayload({ ...options, maxOutputTokens: 0 })).toThrow(RangeError);
  });

  it('preserves Chat Completions defaults, messages, parameters and usage', async () => {
    const raw = {
      choices: [{ message: { content: '결과' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
    };
    completions.mockResolvedValue(raw);
    const result = await adapter.chat({ messages, system: '지침', params: { temperature: 0, topP: 0.8, maxTokens: 4 } });
    expect(completions).toHaveBeenCalledWith({
      model: 'gpt-4o-mini', messages: [{ role: 'system', content: '지침' }, ...messages],
      temperature: 0, top_p: 0.8, max_tokens: 4,
    });
    expect(result).toEqual({
      content: '결과', finishReason: 'length', raw, usage: { promptTokens: 3, completionTokens: 4, totalTokens: 7 },
    });
    expect(responses).not.toHaveBeenCalled();
  });
});
