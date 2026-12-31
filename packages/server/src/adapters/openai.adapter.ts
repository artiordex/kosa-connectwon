/**
 * Description : openai.adapter.ts - 📌 OpenAI GPT API 어댑터
 * Author : Shiwoo Min
 * Date : 2025-09-30
 */
import type { AIChatInput, AIChatResult, AIClient, AIClientOptions } from '@connectwon/core/ports/ai.port.js';
import type { ChatCompletionCreateParamsNonStreaming } from 'openai/resources/chat/completions';
import type { ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses';
import {
  buildOpenAIResponsesPayload,
  EFFORT_PRESETS,
  extractCompletedResponseText,
  normalizeOpenAIUsage,
  type OpenAIReasoningEffort,
} from '../vendor/openai-responses.js';

// Toolkit node-ts 원본을 scripts/shared_sources.py로 배포해 바이트 일치 계약을 유지함.
export {
  buildOpenAIResponsesPayload,
  completeOpenAIWithValidator,
  EFFORT_PRESETS,
  extractCompletedResponseText,
  normalizeOpenAIUsage,
  ResponseIncompleteError,
  ResponseValidationError,
  type NormalizedOpenAIUsage,
  type OpenAIReasoningEffort,
  type OpenAIResponsesOptions,
  type ValidatedOpenAIOptions,
  type ValidatedOpenAIResult,
} from '../vendor/openai-responses.js';

export type OpenAIChatInput = AIChatInput & {
  params?: { effort?: OpenAIReasoningEffort };
};

/**
 * @class OpenAIAdapter
 * @description OpenAI API 어댑터 클래스
 * @implements {AIClient}
 */
export class OpenAIAdapter implements AIClient {
  constructor(private readonly opts: AIClientOptions) {}

  /**
   * @description OpenAI 모델과 채팅
   */
  async chat(input: OpenAIChatInput): Promise<AIChatResult> {
    const OpenAI = (await import('openai')).default;
    const client = new OpenAI({ apiKey: this.opts.apiKey, baseURL: this.opts.baseURL });

    const model = input.params?.model ?? this.opts.defaultModel ?? 'gpt-4o-mini';
    if (/^gpt-[56]/i.test(model.trim())) {
      // 기존 호출부의 샘플링 옵션은 Responses에 전달하지 않음.
      const payload = buildOpenAIResponsesPayload({
        model,
        input: input.messages,
        effort: input.params?.effort ?? 'medium',
        ...(input.system !== undefined && { instructions: input.system }),
        ...(input.params?.maxTokens !== undefined && { maxOutputTokens: input.params.maxTokens }),
      });
      // openai 5.x의 타입에는 Toolkit의 xhigh, max가 아직 없음.
      const res = await client.responses.create(payload as ResponseCreateParamsNonStreaming, {
        timeout: EFFORT_PRESETS[payload.reasoning.effort].timeoutMs,
      });
      const content = extractCompletedResponseText(res);
      const usage = res.usage == null ? undefined : normalizeOpenAIUsage(res.usage);
      const promptTokens = usage?.input_tokens ?? 0;
      const completionTokens = usage?.output_tokens ?? 0;
      return {
        content,
        finishReason: 'stop',
        usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens },
        raw: res,
      };
    }

    const messages = input.system ? [{ role: 'system', content: input.system }, ...input.messages] : input.messages;

    const body: ChatCompletionCreateParamsNonStreaming = {
      model,
      messages: messages as any,
      ...(input.params?.temperature !== undefined && { temperature: input.params.temperature }),
      ...(input.params?.maxTokens !== undefined && { max_tokens: input.params.maxTokens }),
      ...(input.params?.topP !== undefined && { top_p: input.params.topP }),
    };

    const res = await client.chat.completions.create(body);
    const choice = res.choices?.[0];
    const content = choice?.message?.content ?? '';

    return {
      content,
      finishReason: choice?.finish_reason ?? 'stop',
      usage: {
        promptTokens: res.usage?.prompt_tokens ?? 0,
        completionTokens: res.usage?.completion_tokens ?? 0,
        totalTokens: res.usage?.total_tokens ?? 0,
      },
      raw: res,
    };
  }
}
