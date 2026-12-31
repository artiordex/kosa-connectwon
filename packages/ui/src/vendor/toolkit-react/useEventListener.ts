// Generated from Toolkit packages/react-ts/src/primitives/useEventListener.ts sha256=6c9074348b694c7908b7c5660dda6672d670573b84547a3554d61155014686c6
/*
파일명: useEventListener.ts
경로: packages/react-ts/src/primitives/useEventListener.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useEffect, useRef } from 'react';
import type { TargetLike } from './ui-types.js';

// 대상이 함수일 경우 호출하여 실제 대상을 반환
function getTarget(target: TargetLike) {
  return (
    (typeof target === 'function' ? (target as unknown as () => TargetLike)() : target) ?? null
  );
}

// 안전한 이벤트 리스너 훅
export function useEventListener<TTarget extends TargetLike, TType extends string>(
  target: TTarget,
  type: TType,
  listener: (ev: Event) => void,
  options?: AddEventListenerOptions | boolean,
) {
  const saved = useRef(listener);
  useEffect(() => {
    saved.current = listener;
  }, [listener]);

  useEffect(() => {
    const t = getTarget(target);
    if (!t || typeof (t as any).addEventListener !== 'function') return;

    const handler = (e: Event) => saved.current(e);
    (t as any).addEventListener(type, handler, options);
    return () => (t as any).removeEventListener(type, handler, options);
  }, [target, type, options]);
}
