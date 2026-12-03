# ROP1 계정 세이브 (독립 모듈 · 로컬 API)

> **현재 연결 상태 (의도적 유예)**
>
> 사용자 지시에 따라 `src/entry.js`, `src/ui/game-select.js`, `src/app.js`로의 **클라우드 세이브 UI·엔트리 런타임 배선은 Phase 0–5 범위에서 의도적으로 유예(deferred)**되어 있다.
> 아래에 문서화된 독립 클라이언트 모듈(`src/storage/*`, `src/ui/account*.js`), 로컬 SQLite/Worker HTTP API(`server/*`), 서비스 워커 비캐시 가드(`public/sw.js`), 제스처 경계 예외(`src/ui/gesture-gate.js`의 `ignore` 술어)는 저장소에 완비·검증된 상태로 보존되며, 후속 클라우드 세이브 배선 트랙에서 진입점에 연결한다.

## 설계 계약 (후속 배선 시 기준)

독립 모듈은 `?game=1`과 게임 번호 없는 `?inspect=1`이 저장소를 초기화한 뒤 기존 퀵세이브·종료 저장·이어하기·프로필·엔딩·랭킹을 동기화하도록 설계되어 있다. 저장 위치 선택창은 추가하지 않는다.

- 비로그인 플레이는 기존 브라우저 세이브를 사용한다.
- 로그인한 플레이는 ROP1 계정별 데이터를 읽고 변경 사항을 DB에 전송한다.
- 게스트 데이터를 자동 업로드하지 않으며 계정 데이터와 분리한다.
- 로그인·로그아웃 UI는 게임 선택 화면에서만 표시한다. 선택 화면은 로그인 세션만 확인하고 게임 세이브를 읽거나 전송하지 않는다.
- 게임에 진입하면 계정 패널을 생성하지 않는다. ROP1 저장 동기화는 백그라운드에서 유지한다.
- 다른 작품은 ROP1 계정 저장을 초기화하지 않는다.
- 통신 실패·동일 키 충돌·로그인 변경 시 대기 사본과 오류 상태를 보존한다. 저장 위치 선택창과 충돌 해결 UI는 별도로 추가하지 않는다.

## 독립 모듈 및 연결 구조

| 모듈 | 역할 |
|---|---|
| [src/storage/rop1-storage.js](../src/storage/rop1-storage.js) | `connectRoP1Storage()` 진입 계약, ROP1 키 필터 및 별도 저널 네임스페이스 |
| [src/storage/cloud-saves.js](../src/storage/cloud-saves.js) | 계정 세이브 동기화·저널·충돌/오류 보존 코어 |
| [src/storage/rop1-worker-ready.js](../src/storage/rop1-worker-ready.js) | 안전한 서비스 워커 버전 확인 후 계정 API 통신 허용 |
| [src/ui/account-session.js](../src/ui/account-session.js) | 선택 화면용 `createAccountSession()` (`/api/session` 조회) |
| [src/ui/account.js](../src/ui/account.js) · [src/ui/account-input.js](../src/ui/account-input.js) | 선택 화면 계정 패널 UI 및 제스처 경계 판별(`isAccountPanelEvent`) |
| [src/ui/gesture-gate.js](../src/ui/gesture-gate.js) | 호스트 제스처 경계의 `ignore` 술어 지원 (배선 시 `.rop-account` 예외 전달용) |
| [server/local-save-service.js](../server/local-save-service.js) · [server/lib/sqlite-worker.js](../server/lib/sqlite-worker.js) | 로컬 개발용 SQLite 단일 라이터 워커 기반 HTTP 세이브 서비스 |
| [server/save-api.js](../server/save-api.js) · [server/save-worker.js](../server/save-worker.js) | `/api/session`·`/api/saves` API 핸들러 및 독립 Worker 진입점 |

배선 완료 시 호출 순서는 `src/entry.js` → `connectRoP1Storage()` → `src/app.js`의 기존 저장 함수다(현재 `src/entry.js`/`src/app.js`에는 의도적으로 미배선).

대상 키는 `roomofprey.profile`, `roomofprey.rank`, `roomofprey.endings`, `roomofprey.save.quick:0`, `roomofprey.save.manual:0`부터 `manual:2`까지다. 수동 슬롯 키는 기존 데이터 호환용이며 새로운 슬롯 UI는 없다.

[public/sw.js](../public/sw.js)는 API·인증 경로를 캐시하지 않고 이전 사본을 정리한다. 기존 서비스 워커가 있으면 안전한 버전인지 확인한 뒤 계정 API를 호출하며, 안전한 버전으로 갱신하지 못하면 API 통신을 중지하고 게스트 데이터를 보존한다.

## 로컬 DB 실행

`npm run dev`는 같은 출처의 `/api/session`, `/api/saves`를 로컬 SQLite 서비스로 제공한다. DB 기본 파일은 `.analysis/local-saves/saves.sqlite`다. `ROP_LOCAL_SAVE_DB`로 위치를 바꿀 수 있다. 스키마는 [server/migrations/0000_cloud_saves.sql](../server/migrations/0000_cloud_saves.sql)에서 적용하며 적용된 마이그레이션의 체크섬을 확인한다. 기본 실행에서는 모의 인증과 로그인 링크가 없다.

개발용 로그인과 DB 저장 왕복을 확인하려면 PowerShell에서 다음처럼 실행한다.

```powershell
$env:ROP_LOCAL_AUTH = '1'
npm run dev
```

이 옵션은 **실제 ChatGPT 인증이 아닌 루프백 전용 모의 로그인**이다. 서버가 발급한 쿠키만 인정하며 요청으로 전달한 인증 헤더는 제거한다. 서버를 다시 시작하면 로그인은 만료되지만 DB 세이브는 남는다.

## 검증

- **통합 단위·API 테스트**:
  - [tests/unit/platform/platform-cloud-saves.test.js](../tests/unit/platform/platform-cloud-saves.test.js): `local-save-service`, `save-api`, `cloud-saves`, `account-session`, `account-ui` 및 실제 SQLite HTTP 서비스 왕복 검증.
  - [tests/unit/rop1/rop1-vm-fast-p2.test.js](../tests/unit/rop1/rop1-vm-fast-p2.test.js): `rop1-cloud-storage`, `rop1-cloud-sw` 검증.
  - [tests/unit/platform/platform-native.test.js](../tests/unit/platform/platform-native.test.js): `safeReturnTo` 리다이렉트 자격증명 URL 차단 및 `local-save-service` SQLite 워커 종료 검증.
- **참고 (이전 시점 브라우저 시나리오 기록)**: 2026-10-25 선택 화면 전용 로그인 연결 시점의 별도 브라우저 시나리오(`QA_HEADLESS_CASES=tests/headless/rop1-cloud-save-cases.mjs`, 단위·통합 110개 + 브라우저 3케이스 통과, `.analysis/qa/rop1-cloud-save-20261025-selector-final`)는 당시 배선 브랜치 기준 결과이며, 현재 `master`에서는 UI/엔트리 배선이 유예되어 있다. 또한 당시 메모에 남아 있던 `rop1-quicksave-process-render`([tests/unit/rop1/rop1-host-input-p1.test.js](../tests/unit/rop1/rop1-host-input-p1.test.js)) 및 `esbuild` 비번들 제약은 Phase 0–5에서 모두 해소되었다.

## 운영 상태

저장소에 포함된 것은 독립 클라이언트 모듈과 로컬 개발용 SQLite API 서비스다. 제품 진입점(`src/entry.js`/`src/app.js`) 배선, 실제 ChatGPT 로그인·클라우드 저장 운영 전환(게임 에셋을 유지한 Worker 전환, Sites `DB` 바인딩, 호스팅용 마이그레이션 설정 및 배포)은 별도 후속 작업으로 남겨두었다. 로컬 모의 인증(`ROP_LOCAL_AUTH=1`)은 운영에 포함하지 않는다.
