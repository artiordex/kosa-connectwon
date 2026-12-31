// Generated from Toolkit packages/react-ts/src/browser-store.ts sha256=d30a5dd0584e7fcd1f35bca49475dd51b5988c94a84bc7e2ced8429f1723f3b7
/*
파일명: browser-store.ts
경로: packages/react-ts/src/browser-store.ts
목적: 브라우저 저장소 JSON 입출력과 사용자 에이전트 표시명을 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
export const parseBrowser = () => {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Edg\//.test(ua)) return 'Microsoft Edge (Web)';
  if (/Chrome\//.test(ua)) return 'Chrome (Web)';
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'Safari (Web)';
  if (/Firefox\//.test(ua)) return 'Firefox (Web)';
  return 'Browser (Web)';
};

type StoreLike = Storage;

export function load<T>(key: string, fallback: T, useSession = true): T {
  try {
    const store: StoreLike = useSession ? sessionStorage : localStorage;
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    // 저장소 제한 또는 JSON 오류에서 키와 본문은 기록하지 않음
    return fallback;
  }
}

export function save<T>(key: string, value: T, useSession = true) {
  try {
    const store: StoreLike = useSession ? sessionStorage : localStorage;
    store.setItem(key, JSON.stringify(value));
  } catch {
    // 저장소 제한 또는 JSON 오류에서 키와 본문은 기록하지 않음
  }
}

export function remove(key: string, useSession = true) {
  try {
    const store: StoreLike = useSession ? sessionStorage : localStorage;
    store.removeItem(key);
  } catch {
    // 저장소 제한 또는 JSON 오류에서 키와 본문은 기록하지 않음
  }
}
