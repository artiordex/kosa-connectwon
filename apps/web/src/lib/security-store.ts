/*
파일명: security-store.ts
경로: apps/web/src/lib/security-store.ts
목적: 제품의 저장 키와 공통 저장소 함수를 제공함
작성자: AI전략팀
작성일: 2026-12-22
수정일: 2026-12-22
*/
// 브라우저 전용: 서버에서 import 하지 않도록 주의
export const STORAGE_KEYS = {
  LOGIN_HISTORY: 'sec:loginHistory',
  TRUSTED_DEVICES: 'sec:trustedDevices',
  SSO_CONNECTED: 'sec:ssoConnected',
} as const;

export { load, save, remove } from './vendor/browser-store';
