// Generated from Toolkit packages/react-ts/src/primitives/useDebounce.ts sha256=596f7b8ff8efd0f0ec94e68906f2f0bda2fad1e3ff6facb00c767cc866ccca78
/*
파일명: useDebounce.ts
경로: packages/react-ts/src/primitives/useDebounce.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useEffect, useState } from 'react';

/**
 * @function useDebounce
 * @description
 * 특정 값(value)이 바뀔 때마다 일정 시간(delay) 대기 후 반영하는 디바운스 훅.
 * 입력 필터링, API 호출 최적화 등에 유용.
 * @param value - 디바운스 처리할 원본 값
 * @param delay - 지연 시간(ms), 기본 300ms
 * @returns {T} 디바운스된 값
 */
export function useDebounce<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    // cleanup: 값이 바뀌면 이전 타이머 취소
    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

export default useDebounce;
