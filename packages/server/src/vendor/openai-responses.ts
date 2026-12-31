// Generated from Toolkit packages/node-ts/src/openai-responses.ts sha256=8940eb804610af97313e7433aeca4c572d48ee50714e4885052a74c1f3887e69
/*
파일명: openai-responses.ts
경로: packages/node-ts/src/openai-responses.ts
목적: Responses 요청의 추론 예산·완료 응답·계량 및 결정론적 재시도 레일을 공유함
작성자: AI전략팀
작성일: 2026-12-25
수정일: 2026-12-26
*/

import {
  type BudgetGuard,
  type DataClassification,
  estimateMaxCallCostUsd,
  type PiiMode,
  preflightCloudPayload,
  type TokenPricing,
} from "./openai-preflight.js";

export const EFFORT_PRESETS = Object.freeze({
  low: Object.freeze({ maxOutputTokens: 4096, timeoutMs: 30_000 }),
  medium: Object.freeze({ maxOutputTokens: 8192, timeoutMs: 60_000 }),
  high: Object.freeze({ maxOutputTokens: 16_384, timeoutMs: 120_000 }),
  xhigh: Object.freeze({ maxOutputTokens: 32_768, timeoutMs: 180_000 }),
  max: Object.freeze({ maxOutputTokens: 36_000, timeoutMs: 240_000 }),
});

export type OpenAIReasoningEffort = keyof typeof EFFORT_PRESETS;

export interface OpenAIResponsesOptions {
  model: string;
  input: string | readonly object[];
  instructions?: string | undefined;
  effort?: OpenAIReasoningEffort | undefined;
  maxOutputTokens?: number | undefined;
  stream?: boolean | undefined;
  schema?: Record<string, unknown> | undefined;
  schemaName?: string | undefined;
  temperature?: number | undefined;
  top_p?: number | undefined;
}

export interface NormalizedOpenAIUsage {
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  reasoning_output_tokens: number;
}

export interface ValidatedOpenAIOptions extends OpenAIResponsesOptions {
  execute: (
    payload: ReturnType<typeof buildOpenAIResponsesPayload>,
    timeoutMs: number,
  ) => Promise<unknown>;
  validator?: ((text: string, body: unknown) => readonly string[]) | undefined;
  maxRetries?: number | undefined;
  preflight?: boolean | undefined;
  classification?: DataClassification | undefined;
  piiMode?: PiiMode | undefined;
  l3Markers?: readonly string[] | undefined;
  budget?: BudgetGuard | undefined;
  pricing?: TokenPricing | undefined;
  estimatedMaxUsd?: number | undefined;
}

export interface ValidatedOpenAIResult {
  text: string;
  usage: NormalizedOpenAIUsage | null;
  attempts: number;
  body: unknown;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 인증 정보와 EFFORT_PRESETS의 timeoutMs는 호출자가 전송 계층에만 적용함. */
export function buildOpenAIResponsesPayload(options: OpenAIResponsesOptions) {
  const {
    model,
    input,
    instructions,
    effort = "medium",
    stream,
    schema,
    schemaName = "toolkit_result",
    temperature,
    top_p,
  } = options;
  if (typeof model !== "string" || !model.trim() || !Object.hasOwn(EFFORT_PRESETS, effort)) {
    throw new TypeError("Invalid model or reasoning effort.");
  }
  if (/^gpt-[56]/i.test(model.trim()) && (temperature !== undefined || top_p !== undefined)) {
    throw new TypeError("temperature and top_p are unsupported for GPT-5 and GPT-6.");
  }
  const { maxOutputTokens = EFFORT_PRESETS[effort].maxOutputTokens } = options;
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens <= 0) {
    throw new RangeError("maxOutputTokens must be a positive integer.");
  }
  if (schema !== undefined && (!isObject(schema) || !/^[a-zA-Z0-9_-]{1,64}$/.test(schemaName))) {
    throw new TypeError("Invalid JSON schema or schema name.");
  }
  return {
    model: model.trim(),
    input,
    store: false as const,
    reasoning: { effort },
    max_output_tokens: maxOutputTokens,
    ...(instructions !== undefined && { instructions }),
    ...(stream !== undefined && { stream }),
    ...(temperature !== undefined && { temperature }),
    ...(top_p !== undefined && { top_p }),
    ...(schema && {
      text: { format: { type: "json_schema" as const, name: schemaName, strict: true as const, schema } },
    }),
  };
}

export class ResponseIncompleteError extends Error {
  readonly reason?: string | undefined;

  constructor(reason?: string) {
    super("OpenAI response is incomplete.");
    this.name = "ResponseIncompleteError";
    this.reason = reason;
  }
}

export class ResponseValidationError extends Error {
  readonly errors: readonly string[];
  readonly attempts: number;

  constructor(errors: readonly string[], attempts: number) {
    super(`OpenAI response validation failed: ${errors.join("; ")}`);
    this.name = "ResponseValidationError";
    this.errors = Object.freeze([...errors]);
    this.attempts = attempts;
  }
}

/** 부분 응답이나 거절이 포함된 경우 앞서 읽은 텍스트도 반환하지 않음. */
export function extractCompletedResponseText(body: unknown): string {
  if (!isObject(body)) throw new TypeError("Invalid OpenAI response.");
  if (body["status"] === "incomplete") {
    const details = body["incomplete_details"];
    throw new ResponseIncompleteError(
      isObject(details) && typeof details["reason"] === "string" ? details["reason"] : undefined,
    );
  }
  if (body["status"] !== "completed" || body["error"] || body["incomplete_details"]) {
    throw new Error("OpenAI response did not complete.");
  }
  if (body["refusal"]) throw new Error("OpenAI response contains a refusal.");
  if (
    body["output"] === undefined &&
    typeof body["output_text"] === "string" &&
    body["output_text"].trim()
  ) {
    return body["output_text"];
  }
  if (!Array.isArray(body["output"])) throw new TypeError("Invalid OpenAI output.");
  const parts: string[] = [];
  for (const item of body["output"]) {
    if (!isObject(item)) throw new TypeError("Invalid output item.");
    if (item["type"] === "reasoning") continue;
    if (item["type"] === "refusal") throw new Error("OpenAI response contains a refusal.");
    if (
      item["type"] !== "message" ||
      (item["role"] !== undefined && item["role"] !== "assistant") ||
      (item["status"] !== undefined && item["status"] !== "completed") ||
      !Array.isArray(item["content"])
    ) {
      throw new TypeError("Expected a completed assistant message.");
    }
    for (const part of item["content"]) {
      if (isObject(part) && part["type"] === "refusal") {
        throw new Error("OpenAI response contains a refusal.");
      }
      if (!isObject(part) || part["type"] !== "output_text" || typeof part["text"] !== "string") {
        throw new TypeError("Invalid output_text content.");
      }
      parts.push(part["text"]);
    }
  }
  const text = parts.join("");
  if (!text.trim()) throw new Error("Missing output_text.");
  return text;
}

function tokens(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new TypeError("Invalid token count.");
  }
  return value;
}

/** Toolkit 계량 필드와 동일하게 캐시와 추론은 각각 입력과 출력의 부분 집합으로 유지함. */
export function normalizeOpenAIUsage(rawUsage: unknown): NormalizedOpenAIUsage {
  if (!isObject(rawUsage)) throw new TypeError("Invalid OpenAI usage.");
  const input = tokens(rawUsage["input_tokens"] ?? rawUsage["prompt_tokens"]);
  const output = tokens(rawUsage["output_tokens"] ?? rawUsage["completion_tokens"]);
  const source = rawUsage["input_tokens_details"] ?? rawUsage["prompt_tokens_details"] ?? {};
  const target = rawUsage["output_tokens_details"] ?? rawUsage["completion_tokens_details"] ?? {};
  if (!isObject(source) || !isObject(target)) throw new TypeError("Invalid token details.");
  const cached = tokens(source["cached_tokens"] ?? rawUsage["cached_input_tokens"] ?? 0);
  const reasoning = tokens(target["reasoning_tokens"] ?? rawUsage["reasoning_output_tokens"] ?? 0);
  if (cached > input || reasoning > output) throw new RangeError("Token details exceed totals.");
  return {
    input_tokens: input,
    cached_input_tokens: cached,
    output_tokens: output,
    reasoning_output_tokens: reasoning,
  };
}

function appendFeedback(
  input: string | readonly object[],
  errors: readonly string[],
): string | readonly object[] {
  const feedback = `Fix these validation errors only:\n- ${errors.join("\n- ")}`;
  if (typeof input === "string") {
    return `${input}\n\n${feedback}`;
  }
  return [...input, { role: "user", content: feedback }];
}

function actualCostUsd(usage: NormalizedOpenAIUsage, pricing: TokenPricing): number {
  return estimateMaxCallCostUsd(usage.input_tokens, usage.output_tokens, pricing);
}

/**
 * 사전 검사(L3/PII)·예산 예약·완료 검증·결정론적 오류 피드백 1~2회 재시도를 통합 실행함.
 * 전송 함수는 호출자가 주입하며 네트워크 자동 호출을 수행하지 않음.
 */
export async function completeOpenAIWithValidator(
  options: ValidatedOpenAIOptions,
): Promise<ValidatedOpenAIResult> {
  const {
    execute,
    validator,
    maxRetries = 1,
    preflight = true,
    classification = "L1",
    piiMode = "block",
    l3Markers = [],
    budget,
    pricing,
    estimatedMaxUsd,
    ...requestOptions
  } = options;
  if (typeof execute !== "function") {
    throw new TypeError("execute function is required.");
  }
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0 || maxRetries > 2) {
    throw new RangeError("maxRetries must be 0, 1 or 2.");
  }
  if (validator !== undefined && typeof validator !== "function") {
    throw new TypeError("validator must be a function.");
  }
  const effort = requestOptions.effort ?? "medium";
  if (!Object.hasOwn(EFFORT_PRESETS, effort)) {
    throw new TypeError("Invalid reasoning effort.");
  }
  const timeoutMs = EFFORT_PRESETS[effort].timeoutMs;
  let currentInput = requestOptions.input;
  let lastErrors: readonly string[] = [];

  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    const rawPayload = buildOpenAIResponsesPayload({ ...requestOptions, input: currentInput });
    const checkedPayload = preflightCloudPayload(rawPayload, {
      preflight,
      classification,
      piiMode,
      l3Markers,
    });

    let reservationId: string | null = null;
    if (budget !== undefined) {
      if (estimatedMaxUsd !== undefined || pricing !== undefined) {
        const upperInputTokens = Math.ceil(
          Buffer.byteLength(JSON.stringify(checkedPayload), "utf8") / 3,
        );
        const cap =
          estimatedMaxUsd ??
          estimateMaxCallCostUsd(
            upperInputTokens,
            checkedPayload.max_output_tokens,
            pricing!,
          );
        reservationId = budget.reserve(cap);
      } else {
        budget.checkBeforeCall();
      }
    }

    let body: unknown;
    try {
      body = await execute(checkedPayload, timeoutMs);
    } catch (error) {
      throw error;
    }

    const usage =
      isObject(body) && body["usage"] !== undefined
        ? normalizeOpenAIUsage(body["usage"])
        : null;
    if (budget !== undefined && reservationId !== null && usage !== null && pricing !== undefined) {
      budget.settle(reservationId, actualCostUsd(usage, pricing));
    } else if (budget !== undefined && reservationId === null && usage !== null && pricing !== undefined) {
      budget.recordCost(actualCostUsd(usage, pricing));
    }

    const text = extractCompletedResponseText(body);
    if (validator === undefined) {
      return { text, usage, attempts: attempt, body };
    }
    const errors = validator(text, body).filter((item) => typeof item === "string" && item.trim());
    if (errors.length === 0) {
      return { text, usage, attempts: attempt, body };
    }
    lastErrors = errors;
    if (attempt <= maxRetries) {
      currentInput = appendFeedback(currentInput, errors);
    }
  }

  throw new ResponseValidationError(lastErrors, maxRetries + 1);
}
