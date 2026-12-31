// Generated from Toolkit packages/react-ts/src/primitives/cnPure.ts sha256=9b02cb4f5959753fd0af997f5a98e32ca33140df5699411f27760221e6babd06
/*
파일명: cnPure.ts
경로: packages/react-ts/src/primitives/cnPure.ts
목적: React 공통 동작과 표시 계약을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
type ClassValue = string | number | boolean | null | undefined | Record<string, unknown> | ClassValue[];
type ClassTuple = [cond: boolean, className: string];
/** @typedef {(ClassValue | ClassTuple | ClassInput[])} ClassInput */
export type ClassInput = ClassValue | ClassTuple | ClassInput[];

/**
 * tuple type guard
 */
function isTuple(v: unknown): v is ClassTuple {
  return Array.isArray(v) && v.length === 2 && typeof v[0] === 'boolean' && typeof v[1] === 'string';
}

/**
 * @function cnPure
 * @description
 * 외부 의존성 없는 순수 병합 함수. tailwind-merge를 사용하지 않기 때문에
 * 클래스 충돌 우선순위는 보장하지 않는다.
 * @param {...ClassInput[]} classes - 병합할 클래스 입력들
 * @returns {string} 병합된 className
 */
export function cnPure(...classes: ClassInput[]): string {
  const out: string[] = [];

  const push = (v: ClassInput): void => {
    if (!v) return;

    if (isTuple(v)) {
      if (v[0] && v[1]) out.push(v[1]);
      return;
    }

    if (Array.isArray(v)) {
      v.forEach(item => push(item as ClassInput));
      return;
    }

    if (typeof v === 'string' || typeof v === 'number') {
      if (v !== '') out.push(String(v));
      return;
    }

    if (typeof v === 'boolean' || v == null) {
      return; // 무시
    }

    // 객체 맵 { 'class-a': true, 'class-b': false }
    for (const [key, cond] of Object.entries(v as Record<string, unknown>)) {
      if (cond) out.push(key);
    }
  };

  classes.forEach(push);
  return out.join(' ');
}
