# 문서 허브

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

이 폴더는 현재 코드와 전 6개 팩(`검은방 1~4`, `회색도시 1~2`)의 작업·검증 기준만 설명한다. 기준선은 **Wave 4 완료(`wave-4-done` @ `d47a9d04c`)** 이후 구조이며, 레거시 단일 호스트(`src/app.js`)는 Wave 4에서 삭제됐다. 변경 연혁·과거 감사 보고서는 역사 스냅샷 카테고리(D)에 보존본으로만 남기고, 정본 문서는 현재 코드에 맞춰 갱신한다.

## 역할별 읽기 경로

| 역할 | 먼저 읽을 문서 | 이어서 읽을 문서 |
|---|---|---|
| 실행 / 배포 | [개발·운영 안내](DEVELOPMENT.md) — `npm ci`·`npm run dev`(`4180`)·빌드·미리보기 | [추출 자산 및 6-APK KB](EXTRACTED_ASSETS.md) — `< 1 GiB` 프로파일·`pack-manifest.v2.json` |
| 모듈 아키텍처 개발 | [아키텍처 설계서](ARCHITECTURE.md) — `src/runtime/`·`src/platform/` 커널 | [전 6팩 총람](PACKS_OVERVIEW.md) — 팩별 `host/`·`core/`·`render/`·`ui/` 지도 |
| 클린룸 / PatchPolicy 감사 | 카테고리 B의 팩별 [클린룸 감사](rop1-cleanroom-audit.md)·[원본 버그 후보](rop1-original-bug-candidates.md)·[승인 개선](rop1-original-bug-fixes.md) | `rop1`은 [B 복원 계획](rewrite/rop1-b-restoration-plan.md)까지 함께 확인 |
| QA / 릴리스 검증 | [QA·검증 가이드](QA_AND_VERIFICATION.md) — Domain A/B/C와 물리 기기 경계 | [포팅 완료·현대화 로드맵](PORT_COMPLETION_PLAN.md) — 완료 기준선 |

## 카테고리 A — 정본 아키텍처·개발·운영 문서

| 문서 | 내용 |
|---|---|
| [아키텍처 설계서](ARCHITECTURE.md) | `src/entry.js` 라우팅, `src/runtime/`(5파일)·`src/platform/`(32파일) 커널, 6팩 대칭 모듈 구조와 경계 규칙 |
| [전 6팩 총람](PACKS_OVERVIEW.md) | 팩별 해상도·자산·`host/` 진입점·PatchPolicy·청크 규모 총람 |
| [개발·운영 안내](DEVELOPMENT.md) | 실행·빌드·테스트 명령, 모듈 위치, 호스트 입력 정책, 오프라인 로컬 응답 |
| [QA·검증 가이드](QA_AND_VERIFICATION.md) | 3-도메인(Domain A/B/C) 검증 절차, 명령 매트릭스, 물리 기기 경계, 릴리스 게이트 |
| [팩 5 화면 검수 가이드](rop5-inspection-plan.md) | 화면별 검수 절차와 수정 전후 비교 결과 |
| [팩 6 화면 검수 가이드](rop6-inspection-plan.md) | 검수 패널 사용법, 원본과 웹의 화면·입력 대조, 자동 검사와 판정 범위 |
| [추출 자산 및 6-APK KB](EXTRACTED_ASSETS.md) | 6팩 추출 자산 계약 표, `reference/kb/` 6-APK 역공학 KB, `pack-manifest.v2.json` 및 `< 1 GiB` 프로파일 |
| [잘린 게임 컨텐츠 43건](CUT_CONTENT_CATALOG.md) | 팩 1~6 미사용·잘린 인게임 컨텐츠 43건(삭제 금지, 영구 보존 목록) |
| [ROP1 계정 세이브(영구 보류)](ROP1_CLOUD_SAVES.md) | 독립 저장·계정 모듈, 로컬 SQLite API, 검증 방법 및 **영구 보류(제품 런타임 미배선)** 상태 |

## 카테고리 B — 전 6팩 클린룸 감사 · 원본 버그 원장

원본 동작 개선은 `patched` / `strict-original` 선언적 PatchPolicy로 관리한다. 팩 1의 원작 대사·문구 띄어쓰기·맞춤법 교정은 동작 결함 범위에서 분리한다(기존 승인 반영분 유지).

| 팩 | 클린룸 감사 | 원본 버그 후보 | 승인된 원본 동작 개선 | 규모 |
|---|---|---|---|---|
| 1 · 검은방 | [rop1-cleanroom-audit.md](rop1-cleanroom-audit.md) | [rop1-original-bug-candidates.md](rop1-original-bug-candidates.md) | [rop1-original-bug-fixes.md](rop1-original-bug-fixes.md) | `ROP1-B01..B410` **403**개 사이트 카탈로그, 100% 게이팅 |
| 1 · 복원 계획 | — | [rewrite/rop1-b-restoration-plan.md](rewrite/rop1-b-restoration-plan.md) | — | 팩 1 B군 복원 실행 계획 |
| 2 · 검은방 2 | [rop2-cleanroom-audit.md](rop2-cleanroom-audit.md) | [rop2-original-bug-candidates.md](rop2-original-bug-candidates.md) | [rop2-original-bug-fixes.md](rop2-original-bug-fixes.md) | `ROP2-B01..B26` **26**규칙, **153/153** 트리아지 |
| 3 · 검은방 3 | [rop3-cleanroom-audit.md](rop3-cleanroom-audit.md) | [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) | [rop3-original-bug-fixes.md](rop3-original-bug-fixes.md) | `ROP3-B01..B35` + `ROP3-D1` **36**규칙, **108/108** 트리아지 |
| 4 · 검은방 4 | [rop4-cleanroom-audit.md](rop4-cleanroom-audit.md) | [rop4-original-bug-candidates.md](rop4-original-bug-candidates.md) | [rop4-original-bug-fixes.md](rop4-original-bug-fixes.md) | `ROP4-B01..B44` + `ROP4-D01..D02` **46**규칙, **59/59** 트리아지 |
| 5 · 회색도시 | [rop5-cleanroom-audit.md](rop5-cleanroom-audit.md) | [rop5-original-bug-candidates.md](rop5-original-bug-candidates.md) | [rop5-original-bug-fixes.md](rop5-original-bug-fixes.md) | `ROP5-B01..B22` + 오프라인 정책 4건, **24/24** 트리아지 |
| 6 · 회색도시 2 | [rop6-cleanroom-audit.md](rop6-cleanroom-audit.md) · [포팅 결함 11건과 엔딩 검증](rop6-port-fixes.md) | [rop6-original-bug-candidates.md](rop6-original-bug-candidates.md) | [rop6-original-bug-fixes.md](rop6-original-bug-fixes.md) | `ROP6-B01..B24` + 오프라인/호스트 정책 6건, **27/27** 트리아지 |

## 카테고리 C — 아키텍처 로드맵 및 완료 기준선

| 문서 | 내용 |
|---|---|
| [포팅 완료·현대화 로드맵](PORT_COMPLETION_PLAN.md) | Phase 0–5 현대화·포팅 완료 로드맵 및 `wave-0-done`~`wave-4-done` 실행 완료 기준선 |

## 카테고리 D — 실플레이 검증과 이전 감사 기록

팩별 문서에서 날짜와 기준 커밋을 확인한다. Wave 4 이전의 판정은 당시 버전에 적용된다. 현행 구조와 공통 검사 기준은 카테고리 A·B에 있다.

| 문서 | 내용 |
|---|---|
| [full-parity-audit-summary.md](full-parity-audit-summary.md) | 전 팩 통합 패리티 감사 요약 (Wave 4 이전 보존본) |
| [rop1-live-parity-audit.md](rop1-live-parity-audit.md) | 팩 1 실동선 패리티 감사 (보존본) |
| [rop2-live-parity-audit.md](rop2-live-parity-audit.md) | 팩 2 실동선 패리티 감사 (보존본) |
| [rop3-live-parity-audit.md](rop3-live-parity-audit.md) | 팩 3 실동선 패리티 감사 (보존본) |
| [검은방 4 실플레이 검증](rop4-live-parity-audit.md) | 2026-12-19 · PC와 터치에서 각각 엔딩 40개, 달성률 100%. [포팅 결함 14건](rop4-live-parity-audit.md#포팅-결함과-수정-확인)과 [기존 저장 복원](rop4-live-parity-audit.md#트루-엔딩-직후-이어하기) 검증 |
| [rop5-live-parity-audit.md](rop5-live-parity-audit.md) | 팩 5 실동선 패리티 감사 (보존본) |
| [rop6-live-parity-audit.md](rop6-live-parity-audit.md) | 팩 6 실동선 패리티 감사 (보존본) |
| [rop5-rop6-ui-audit-summary.md](rop5-rop6-ui-audit-summary.md) | 팩 5·6 UI 감사 요약 (보존본) |
| [rop5-ui-deep-audit.md](rop5-ui-deep-audit.md) | 팩 5 UI 심층 감사 (보존본) |
| [rop6-ui-deep-audit.md](rop6-ui-deep-audit.md) | 팩 6 UI 심층 감사 (보존본) |

## 카테고리 E — 추적 도구·픽스처 안내서 (`docs/` 외부)

| 문서 | 내용 |
|---|---|
| [tests/fixtures/rop2-routes/README.md](../tests/fixtures/rop2-routes/README.md) | 팩 2 라우트 픽스처 재생성 안내 (`npm run rop2:regen`) |
| [tests/fixtures/rop3-routes/README.md](../tests/fixtures/rop3-routes/README.md) | 팩 3 라우트 픽스처 재생성 안내 (`npm run rop3:regen`) |
| [tools/extract/README.md](../tools/extract/README.md) | APK 추출 도구 안내 |
| [tools/rop-audit/README.md](../tools/rop-audit/README.md) | 봉인 감사 도구 안내 |
| [tools/rop-audit/agy-readonly/README.md](../tools/rop-audit/agy-readonly/README.md) | 읽기 전용 감사 에이전트 안내 |

---

클린룸 감사 문서는 원본 APK 바이너리·차등 검증 결과와 사용자 결정만으로 작성하며, 자동 검증(Domain A/B/C) 통과만으로 실물 Android/iOS 단말의 1px 일치를 선언하지 않는다. 클라우드 세이브의 제품 엔트리·UI 배선은 **영구 보류** 상태다.
