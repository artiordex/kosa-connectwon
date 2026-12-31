// Generated from Toolkit packages/node-ts/src/openai-preflight.ts sha256=6dc56f79691a7838baa2ff3ddd2731d4eed9b7c246986ece11dc4b70cb621589
/*
파일명: openai-preflight.ts
경로: packages/node-ts/src/openai-preflight.ts
목적: 클라우드 모델 전송 전 기밀·개인정보 차단 및 호출·비용 예산을 관리함
작성자: AI전략팀
작성일: 2026-12-26
수정일: 2026-12-26
*/

import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type DataClassification = "L1" | "L2" | "L3";
export type PiiMode = "block" | "redact";

export interface PreflightOptions {
  classification?: DataClassification | undefined;
  piiMode?: PiiMode | undefined;
  l3Markers?: readonly string[] | undefined;
}

export interface PayloadPreflightOptions extends PreflightOptions {
  preflight?: boolean | undefined;
}

export interface TokenPricing {
  inputPer1M: number;
  outputPer1M: number;
}

export interface BudgetGuardOptions {
  maxCalls?: number | undefined;
  maxUsd?: number | undefined;
  ledgerPath?: string | undefined;
}

const L3_PATTERN = /biz-archive|(?<![a-z0-9])l3(?![a-z0-9])/u;

// Python toolkit.llm.preflight / toolkit.memory.redact와 동일한 차단·마스킹 우선순위 유지
const PII_RULES: readonly (readonly [string, RegExp])[] = [
  [
    "PRIVATE_KEY",
    /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|$)/g,
  ],
  ["DATABASE_URL", /\b[a-z][a-z0-9+.-]{1,30}:\/\/[^/\s:@]+:[^\s/]+@[^\s]+/gi],
  ["BEARER", /\bbearer\s+[a-z0-9_.~+/=-]+/gi],
  [
    "ASSIGNMENT",
    /(?<![\w-])["']?[\w.-]*?(?:api[_-]?key|token|secret|password|passwd|access[_-]?key|authorization|credential|cookie)["']?\s*[:=]\s*(?:"(?:\\.|[^"\\\n])*"|'[^'\n]*'|[^\s,;]+)/gi,
  ],
  [
    "EMAIL",
    /(?<![\w.%+-])[\w.%+-]+(?:'[\w.%+-]+)*@[\w-]+(?:\.[\w-]+)*\.[a-zA-Z0-9-]+/gu,
  ],
  ["API_KEY", /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]+/g],
  ["ANTHROPIC", /\bsk-ant-[A-Za-z0-9_-]{8,}/g],
  ["OPENAI", /\bsk-[A-Za-z0-9_-]{10,}/g],
  ["GITHUB", /\b(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{10,}/g],
  ["AWS", /\b(?:AKIA|ASIA)[A-Z0-9]{16}/g],
  ["GOOGLE", /\b(?:AIza[\w-]{20,}|ya29\.[\w.-]{10,})/g],
  ["SLACK", /\bxox[baprs]-[a-zA-Z0-9-]{8,}/g],
  ["JWT", /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g],
  ["RRN", /(?<![0-9])[0-9]{6}[ -]?[1-8][0-9]{6}(?![0-9])/g],
  [
    "PHONE",
    /(?<![0-9])(?:\+82[- .]?1[016789]|01[016789])[- .]?[0-9]{3,4}[- .]?[0-9]{4}(?![0-9])/g,
  ],
  ["CARD", /(?<![0-9a-fA-F])(?:[0-9][ -]?){12,18}[0-9](?![0-9a-fA-F])/g],
];

/** 원문을 노출하지 않고 전송 차단 사유 코드만 보존함. */
export class PreflightBlockedError extends Error {
  readonly code: string;
  readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = "PreflightBlockedError";
    this.code = reason;
    this.reason = reason;
  }
}

function checkL3(
  text: string,
  classification: string,
  l3Markers: readonly string[] = [],
): void {
  const level = classification.normalize("NFKC").trim().toUpperCase();
  if (level !== "L1" && level !== "L2" && level !== "L3") {
    throw new TypeError("invalid_classification");
  }
  const folded = text.normalize("NFKC").toLowerCase();
  if (
    level === "L3" ||
    L3_PATTERN.test(folded) ||
    l3Markers.some((marker) => marker && folded.includes(marker.normalize("NFKC").toLowerCase()))
  ) {
    throw new PreflightBlockedError("l3_confidential_blocked");
  }
}

/** L3와 추가 기밀 표식은 항상 차단하고 전송 가능한 문자열과 치환 건수를 반환함. */
export function checkCloudPreflight(
  text: string,
  options: PreflightOptions = {},
): { text: string; redactedCount: number } {
  if (typeof text !== "string") {
    throw new TypeError("invalid_text");
  }
  const { classification = "L1", piiMode = "block", l3Markers = [] } = options;
  checkL3(text, classification, l3Markers);
  if (piiMode !== "block" && piiMode !== "redact") {
    throw new TypeError("invalid_pii_mode");
  }
  let cleaned = text;
  let redactedCount = 0;
  for (const [name, pattern] of PII_RULES) {
    let matches = 0;
    cleaned = cleaned.replace(pattern, () => {
      matches += 1;
      return `[REDACTED_${name}]`;
    });
    if (matches > 0 && piiMode === "block") {
      throw new PreflightBlockedError("pii_blocked");
    }
    redactedCount += matches;
  }
  return { text: cleaned, redactedCount };
}

/** 본문 전체에 기밀 차단을 먼저 적용하고 중첩 객체·배열·13자리 정수를 검사함. */
export function preflightCloudPayload<T>(
  payload: T,
  options: PayloadPreflightOptions = {},
): T {
  const {
    preflight = true,
    classification = "L1",
    piiMode = "block",
    l3Markers = [],
  } = options;
  const serialized = JSON.stringify(payload);
  if (serialized !== undefined) {
    checkL3(serialized, classification, l3Markers);
  } else {
    checkL3("", classification, l3Markers);
  }
  if (!preflight) {
    return payload;
  }
  const visit = (value: unknown): unknown => {
    if (typeof value === "string") {
      return checkCloudPreflight(value, { classification, piiMode, l3Markers }).text;
    }
    if (Array.isArray(value)) {
      return value.map(visit);
    }
    if (typeof value === "object" && value !== null) {
      const out: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) {
        const safeKey = checkCloudPreflight(key, { classification, piiMode, l3Markers }).text;
        out[safeKey] = visit(item);
      }
      return out;
    }
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 1_000_000_000_000) {
      const { text, redactedCount } = checkCloudPreflight(String(value), {
        classification,
        piiMode,
        l3Markers,
      });
      if (redactedCount > 0) {
        return text;
      }
    }
    return value;
  };
  return visit(payload) as T;
}

const MICRO_SCALE = 1_000_000_000n; // 1e-9 USD precision (nano-USD)

function toNanoUsd(value: number, roundUp = false): bigint {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RangeError("invalid_usd");
  }
  if (value === 0) return 0n;
  const fixed = value.toFixed(12);
  const [wholePart = "0", fracPart = ""] = fixed.split(".");
  const mainFrac = fracPart.slice(0, 9).padEnd(9, "0");
  const tailFrac = fracPart.slice(9);
  let nano = BigInt(wholePart) * MICRO_SCALE + BigInt(mainFrac);
  if (roundUp && /[1-9]/.test(tailFrac)) {
    nano += 1n;
  }
  return nano;
}

function fromNanoUsd(nano: bigint): number {
  return Number(nano) / Number(MICRO_SCALE);
}

/** 비캐시 입력 상한과 최대 출력에 대한 최악 USD를 올림 계산함. */
export function estimateMaxCallCostUsd(
  inputTokensUpper: number,
  maxOutputTokens: number,
  pricing: TokenPricing,
): number {
  if (
    !Number.isSafeInteger(inputTokensUpper) ||
    inputTokensUpper < 0 ||
    !Number.isSafeInteger(maxOutputTokens) ||
    maxOutputTokens < 0
  ) {
    throw new RangeError("invalid_token_count");
  }
  const inputRateNano = toNanoUsd(pricing.inputPer1M, true);
  const outputRateNano = toNanoUsd(pricing.outputPer1M, true);
  const numerator =
    BigInt(inputTokensUpper) * inputRateNano + BigInt(maxOutputTokens) * outputRateNano;
  const million = 1_000_000n;
  const costNano = (numerator + million - 1n) / million;
  const result = fromNanoUsd(costNano);
  if (!Number.isFinite(result)) {
    throw new RangeError("invalid_usd");
  }
  return result;
}

interface LedgerState {
  maxCalls: number | null;
  maxUsdNano: string | null;
  calls: number;
  spentNano: string;
  reservedNano: string;
  reservations: Record<string, string>;
}

/**
 * Python toolkit.llm.preflight.BudgetGuard와 동일한 호출·USD 사전예약 계약을 제공함.
 * ledgerPath를 지정하면 임시 파일 원자 교체로 원장을 유지함.
 */
export class BudgetGuard {
  private readonly maxCalls: number | null;
  private readonly maxUsdNano: bigint | null;
  private readonly ledgerPath: string | null;
  private callsCount = 0;
  private spentNano = 0n;
  private reservedNano = 0n;
  private readonly pending = new Map<string, bigint>();

  constructor(options: BudgetGuardOptions = {}) {
    const { maxCalls, maxUsd, ledgerPath } = options;
    if (maxCalls !== undefined && (!Number.isSafeInteger(maxCalls) || maxCalls < 0)) {
      throw new RangeError("invalid_max_calls");
    }
    this.maxCalls = maxCalls ?? null;
    this.maxUsdNano = maxUsd !== undefined ? toNanoUsd(maxUsd, false) : null;
    this.ledgerPath = ledgerPath !== undefined ? resolve(ledgerPath) : null;
    if (this.ledgerPath !== null) {
      mkdirSync(dirname(this.ledgerPath), { recursive: true, mode: 0o700 });
      if (existsSync(this.ledgerPath)) {
        const state = this.readLedger();
        const savedMaxUsd = state.maxUsdNano !== null ? BigInt(state.maxUsdNano) : null;
        if (state.maxCalls !== this.maxCalls || savedMaxUsd !== this.maxUsdNano) {
          throw new Error("budget_limit_mismatch");
        }
        this.applyState(state);
      } else {
        this.writeLedger();
      }
    }
  }

  private readLedger(): LedgerState {
    if (this.ledgerPath === null) {
      throw new Error("ledger_unavailable");
    }
    const raw = JSON.parse(readFileSync(this.ledgerPath, "utf8")) as Partial<LedgerState>;
    if (
      typeof raw !== "object" ||
      raw === null ||
      typeof raw.calls !== "number" ||
      typeof raw.spentNano !== "string" ||
      typeof raw.reservedNano !== "string" ||
      typeof raw.reservations !== "object" ||
      raw.reservations === null
    ) {
      throw new Error("invalid_budget_ledger");
    }
    return {
      maxCalls: raw.maxCalls ?? null,
      maxUsdNano: raw.maxUsdNano ?? null,
      calls: raw.calls,
      spentNano: raw.spentNano,
      reservedNano: raw.reservedNano,
      reservations: raw.reservations,
    };
  }

  private applyState(state: LedgerState): void {
    this.callsCount = state.calls;
    this.spentNano = BigInt(state.spentNano);
    this.reservedNano = BigInt(state.reservedNano);
    this.pending.clear();
    for (const [id, amount] of Object.entries(state.reservations)) {
      this.pending.set(id, BigInt(amount));
    }
  }

  private syncFromDisk(): void {
    if (this.ledgerPath !== null && existsSync(this.ledgerPath)) {
      this.applyState(this.readLedger());
    }
  }

  private writeLedger(): void {
    if (this.ledgerPath === null) return;
    const reservations: Record<string, string> = {};
    for (const [id, amount] of this.pending.entries()) {
      reservations[id] = amount.toString();
    }
    const payload: LedgerState = {
      maxCalls: this.maxCalls,
      maxUsdNano: this.maxUsdNano !== null ? this.maxUsdNano.toString() : null,
      calls: this.callsCount,
      spentNano: this.spentNano.toString(),
      reservedNano: this.reservedNano.toString(),
      reservations,
    };
    const tmpPath = `${this.ledgerPath}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: "utf8", mode: 0o600 });
    chmodSync(tmpPath, 0o600);
    renameSync(tmpPath, this.ledgerPath);
  }

  get calls(): number {
    this.syncFromDisk();
    return this.callsCount;
  }

  get spentUsd(): number {
    this.syncFromDisk();
    return fromNanoUsd(this.spentNano);
  }

  get reservedUsd(): number {
    this.syncFromDisk();
    return fromNanoUsd(this.reservedNano);
  }

  private assertWithinLimit(estimateNano: bigint | null): void {
    if (this.maxCalls !== null && this.callsCount >= this.maxCalls) {
      throw new PreflightBlockedError("budget_exceeded");
    }
    if (this.maxUsdNano !== null) {
      const remaining = this.maxUsdNano - this.spentNano - this.reservedNano;
      const exhausted = estimateNano === null ? remaining <= 0n : estimateNano > remaining;
      if (exhausted) {
        throw new PreflightBlockedError("budget_exceeded");
      }
    }
  }

  checkBeforeCall(): void {
    this.syncFromDisk();
    this.assertWithinLimit(null);
    this.callsCount += 1;
    this.writeLedger();
  }

  recordCost(usd: number): void {
    const amount = toNanoUsd(usd, true);
    this.syncFromDisk();
    this.spentNano += amount;
    this.writeLedger();
  }

  reserve(estimatedMaxUsd: number): string {
    const amount = toNanoUsd(estimatedMaxUsd, true);
    this.syncFromDisk();
    this.assertWithinLimit(amount);
    const id = randomUUID().replaceAll("-", "");
    this.pending.set(id, amount);
    this.callsCount += 1;
    this.reservedNano += amount;
    this.writeLedger();
    return id;
  }

  private take(reservationId: string): bigint {
    if (typeof reservationId !== "string" || !reservationId) {
      throw new Error("unknown_reservation");
    }
    const amount = this.pending.get(reservationId);
    if (amount === undefined) {
      throw new Error("unknown_reservation");
    }
    this.pending.delete(reservationId);
    this.reservedNano -= amount;
    return amount;
  }

  settle(reservationId: string, actualUsd: number): number {
    const actual = toNanoUsd(actualUsd, true);
    this.syncFromDisk();
    const reserved = this.take(reservationId);
    this.spentNano += actual;
    const exceeded =
      this.maxUsdNano !== null && this.spentNano + this.reservedNano > this.maxUsdNano;
    const refund = reserved > actual ? reserved - actual : 0n;
    this.writeLedger();
    if (exceeded) {
      throw new PreflightBlockedError("budget_exceeded");
    }
    return fromNanoUsd(refund);
  }

  release(reservationId: string): void {
    this.syncFromDisk();
    this.take(reservationId);
    this.callsCount -= 1;
    this.writeLedger();
  }
}
