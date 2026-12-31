// Generated from Toolkit packages/react-ts/src/primitives/useBoolean.ts sha256=c88b33018f5551f63d2566cb32001a4da0e7b9f793b3ac8b24446cf5caea7424
/*
파일명: useBoolean.ts
경로: packages/react-ts/src/primitives/useBoolean.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useCallback, useState } from 'react';
import type { UseBooleanActions } from './ui-types.js';

// boolean 상태 토글 훅
export function useBoolean(initial = false): [boolean, UseBooleanActions] {
  const [value, setValue] = useState<boolean>(initial);
  const set = useCallback((v: boolean) => setValue(v), []);
  const on = useCallback(() => setValue(true), []);
  const off = useCallback(() => setValue(false), []);
  const toggle = useCallback(() => setValue(v => !v), []);

  return [value, { set, on, off, toggle }];
}
