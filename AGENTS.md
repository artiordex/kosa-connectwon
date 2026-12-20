<!--
=============================================================================
파일명: AGENTS.md
경로: AGENTS.md
목적: ConnectWon 프로젝트 작업 범위와 안전 경계를 정의함
작성자: AI전략팀
작성일: 2026-12-20
수정일: 2026-12-20
=============================================================================
-->

# ConnectWon · connectwon

## Agent

- Owner = ConnectWon · 청년·지역 커뮤니티 공간·프로그램·멘토링·재진입 연결 플랫폼
- Origin = `artiordex/connectwon` (기존 `kosa-mvp-connectwon` MVP 팀 이력·코드 보존)
- Boundary = 개인정보(PII)·시크릿(`.env`)·내부 지식(`knowledge`) 접근·커밋 금지 · 앱 간 직접 import 금지
- Safety = 심리·의료·법률 자문 대체 표기 금지 · 위기 징후 감지 시 공식 상담 창구(109 · 1388) 안내
- Read = 요청/계약 → entry(`apps/web`, `apps/admin`, `apps/api`) → owner → test
- Verify = 변경 범위별 `pnpm` 테스트·타입체크·E2E 실행 결과 확인
