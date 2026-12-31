// Generated from Toolkit packages/react-ts/src/primitives/useIsMounted.ts sha256=1cba39b7f58c1f9bfa7efe322b86ed9cee48d01b6b57cfccd07a7c9af7e84a01
/*
파일명: useIsMounted.ts
경로: packages/react-ts/src/primitives/useIsMounted.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useCallback, useEffect, useRef } from 'react';

// 마운트 여부 조회 훅
export function useIsMounted() {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}
