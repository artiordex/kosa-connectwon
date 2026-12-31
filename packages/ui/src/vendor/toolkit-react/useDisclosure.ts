// Generated from Toolkit packages/react-ts/src/primitives/useDisclosure.ts sha256=3ffab5132f86ec90bf0956e40559e179b52fc3e9c5eb8d3d031195ed8b51dd45
/*
파일명: useDisclosure.ts
경로: packages/react-ts/src/primitives/useDisclosure.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
"use client";

import { useCallback, useState } from 'react';
import type { UseDisclosureOptions } from './ui-types.js';

// 모달/드롭다운 열림 상태 관리 훅
export function useDisclosure(opts: UseDisclosureOptions = {}) {
  const { defaultOpen = false, onOpenChange } = opts;
  const [open, setOpen] = useState<boolean>(defaultOpen);
  const set = useCallback(
    (v: boolean) => {
      setOpen(v);
      onOpenChange?.(v);
    },
    [onOpenChange],
  );
  const openFn = useCallback(() => set(true), [set]);
  const closeFn = useCallback(() => set(false), [set]);
  const toggle = useCallback(() => set(!open), [open, set]);

  return { isOpen: open, open: openFn, close: closeFn, toggle, set };
}
