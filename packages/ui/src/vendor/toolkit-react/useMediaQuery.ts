// Generated from Toolkit packages/react-ts/src/primitives/useMediaQuery.ts sha256=a72bdf4a2b81877e8e2d7b726977633c41e0f541f33ac16bef977c6f6f9d0304
/*
파일명: useMediaQuery.ts
경로: packages/react-ts/src/primitives/useMediaQuery.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useEffect, useState } from 'react';

// CSS 미디어쿼리 매칭 훅
export function useMediaQuery(query: string, defaultValue = false) {
  const isServer = typeof window === 'undefined';
  const [matches, setMatches] = useState<boolean>(
    isServer ? defaultValue : window.matchMedia(query).matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
