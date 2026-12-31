// Generated from Toolkit packages/node-ts/src/pagination.ts sha256=c40d4786229b5ac0c644183ce514236246951312c6569039c066c714f5cf266b
/*
파일명: pagination.ts
경로: packages/node-ts/src/pagination.ts
목적: 앱이 제공한 항목 파서로 커서 기반 성공 응답을 검증함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-23
*/

export interface CursorPaginationResponse {
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export interface CursorPaginatedResponse<T> {
  success: true;
  data: { items: T[]; pagination: CursorPaginationResponse };
  message?: string;
  timestamp: string;
}

// 두 앱의 UTC 시각은 분까지 필수이며 초와 소수 초는 선택임. 달력에 없는 날짜는 거부함.
function utcTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?Z$/.test(value)) {
    return false;
  }
  const date = value.slice(0, 10);
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPage(value: unknown): value is CursorPaginatedResponse<unknown> {
  if (!isObject(value)) return false;
  const { success, data, message, timestamp } = value;
  if (success !== true || !isObject(data) ||
      (message !== undefined && typeof message !== "string") ||
      typeof timestamp !== "string" || !utcTimestamp(timestamp)) {
    return false;
  }
  const { items, pagination } = data;
  if (!Array.isArray(items) || !isObject(pagination)) return false;
  const { next_cursor, has_more, limit } = pagination;
  return (next_cursor === null || typeof next_cursor === "string") &&
    typeof has_more === "boolean" && Number.isFinite(limit);
}

/** 동기 parse를 제공하는 항목 스키마를 받음. 입력을 변경하지 않고 공개 필드만 반환함. */
export function CursorPaginatedResponseSchema<T>(itemSchema: { parse(value: unknown): T }) {
  if (typeof itemSchema?.parse !== "function") {
    throw new TypeError("An item parser is required.");
  }
  function parse(page: unknown): CursorPaginatedResponse<T> {
    if (!isPage(page)) throw new TypeError("Invalid cursor response.");
    const { next_cursor, has_more, limit } = page.data.pagination;
    return {
      success: true,
      data: {
        items: Array.from(page.data.items, (item) => itemSchema.parse(item)),
        pagination: { next_cursor, has_more, limit },
      },
      ...("message" in page && { message: page.message }),
      timestamp: page.timestamp,
    };
  }
  return {
    parse,
    safeParse(value: unknown) {
      try {
        return { success: true, data: parse(value) } as const;
      } catch (error) {
        return { success: false, error } as const;
      }
    },
  };
}
