> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

# ROP1 계정 세이브 (독립 모듈 · 로컬 API)

> **⏸️ 영구 보류 (Permanently Deferred)**
>
> 사용자 결정에 따라 **클라우드 세이브 UI·런타임 배선은 영구 보류**한다. 후속 트랙에서 다시 연결하지 않는다.
> `src/app.js`는 Wave 4에서 폐지되어 ROP1 호스트가 [`src/packs/rop1/host/boot.js`](../src/packs/rop1/host/boot.js) 등 모듈들로 분해되었으며, 현재 진입점 [src/entry.js](../src/entry.js)와 선택 화면 [src/ui/game-select.js](../src/ui/game-select.js)에는 클라우드 세이브 배선이 없다. 아래 모듈·API·테스트는 디스크에 실재하는 독립 자산으로만 기록한다.

## 현재 디스크 레이아웃 (Wave 4, 검증 완료)

| 모듈 | 역할 | 상태 |
| --- | --- | --- |
| [src/storage/cloud-saves.js](../src/storage/cloud-saves.js) | 계정 세이브 전송 코어: `isCloudSaveKey()` 허용 목록, `createCloudSaveStorage()`(계정별 캐시·지속 저널·리비전 CAS·충돌/오류 보존). 임포트만으로는 스토리지·네트워크에 접근하지 않는다. | 실재. 진입점에서 생성되지 않음(영구 보류) |
| [src/storage/profile.js](../src/storage/profile.js) | ROP1 로컬 프로필 영속화(엔딩 비트·옵션의 브라우저 봉투) | 실재, 로컬 저장 경로에서 사용 |
| [src/storage/saves.js](../src/storage/saves.js) | ROP1 로컬 퀵/수동 세이브 봉투(런 체크포인트) | 실재, 로컬 저장 경로에서 사용 |
| [src/storage/safe-storage.js](../src/storage/safe-storage.js) | 브라우저 `localStorage` 접근 안전 판정 헬퍼 | 실재 |
| [src/ui/game-select.js](../src/ui/game-select.js) | 시리즈 선택 화면(프론트 도어). 계정 패널·로그인 UI 없음 | 실재, 클라우드 배선 없음 |
| [src/ui/gesture-gate.js](../src/ui/gesture-gate.js) | 호스트 제스처 경계. `installHostGestureBoundary()`의 `ignore` 술어 인자는 실재하나 계정 패널 예외는 전달되지 않음 | 실재 |
| [src/entry.js](../src/entry.js) | 웹 진입점. `createCloudSaveStorage()`를 호출하지 않음 | 실재, 클라우드 배선 없음 |
| [src/packs/rop1/host/options-saves.js](../src/packs/rop1/host/options-saves.js) · [src/packs/rop1/host/session.js](../src/packs/rop1/host/session.js) | Wave 4 ROP1 호스트의 로컬 옵션·세이브 표면 | 실재, 클라우드 동기화 없음 |
| [server/save-api.js](../server/save-api.js) | `/api/session`·`/api/saves` 핸들러. `isCloudSaveKey`를 `src/storage/cloud-saves.js`에서 임포트 | 실재 |
| [server/save-worker.js](../server/save-worker.js) | 독립 Worker 진입점(`handleSaveApi` 위임). 게임에 마운트되지 않음 | 실재 |
| [server/local-save-service.js](../server/local-save-service.js) · [server/lib/sqlite-worker.js](../server/lib/sqlite-worker.js) · [server/lib/http-redirect.js](../server/lib/http-redirect.js) | 로컬 개발용 SQLite 단일 라이터 워커 HTTP 서비스와 안전 리다이렉트 | 실재 |
| [server/migrations/0000_cloud_saves.sql](../server/migrations/0000_cloud_saves.sql) | 로컬 DB 스키마(체크섬 검증 후 적용) | 실재 |
| [public/sw.js](../public/sw.js) | 서비스 워커. API/인증 경로 비캐시와 `rop-account-api-safe` 핸드셰이크 문자열을 포함하나, 현재 클라이언트(`src/`)에서 이를 호출하는 코드는 없음 | 실재, 클라이언트 미연결 |

### 디스크에 없는 구 모듈 (링크하지 않음)

Wave 4 저장소에는 다음 파일·심볼이 **존재하지 않는다**. 구 문서에 있던 링크는 제거했다.

- 파일 없음: `src/storage/rop1-storage.js`, `src/storage/rop1-worker-ready.js`, `src/ui/account.js`, `src/ui/account-session.js`, `src/ui/account-input.js`, `src/packs/rop1/storage.js`, `src/platform/storage/cloud-saves.js`, `src/platform/auth/account-session.js`
- 심볼 없음: `connectRoP1Storage()`, `createAccountSession()`, `isAccountPanelEvent()` (실재하는 진입점은 `createCloudSaveStorage()`뿐이다)

## 설계 계약 (보류 중인 설계 기록)

아래는 배선했다면 따랐을 계약을 보존한 기록이다. 현재 런타임 동작을 설명하지 않는다.

- 비로그인 플레이는 기존 브라우저 세이브를 사용한다.
- 로그인한 플레이는 ROP1 계정별 데이터를 읽고 변경 사항을 DB에 전송한다.
- 게스트 데이터를 자동 업로드하지 않으며 계정 데이터와 분리한다.
- 로그인·로그아웃 UI는 게임 선택 화면에서만 표시한다. 선택 화면은 로그인 세션만 확인하고 게임 세이브를 읽거나 전송하지 않는다.
- 게임에 진입하면 계정 패널을 생성하지 않는다. ROP1 저장 동기화는 백그라운드에서 유지한다.
- 다른 작품은 ROP1 계정 저장을 초기화하지 않는다.
- 통신 실패·동일 키 충돌·로그인 변경 시 대기 사본과 오류 상태를 보존한다. 저장 위치 선택창과 충돌 해결 UI는 별도로 추가하지 않는다.

대상 키는 `roomofprey.profile`, `roomofprey.rank`, `roomofprey.endings`, `roomofprey.save.quick:0`, `roomofprey.save.manual:0`부터 `manual:2`까지이며, `isCloudSaveKey()`의 허용 목록이 이 키들을 포함한다(목록에는 타 팩 키도 함께 등재되어 있다). 수동 슬롯 키는 기존 데이터 호환용이며 새로운 슬롯 UI는 없다.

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
  - [tests/unit/platform/platform-cloud-saves.test.js](../tests/unit/platform/platform-cloud-saves.test.js): `local-save-service`, `save-api` 및 실제 SQLite HTTP 서비스 왕복, 계정 바인딩·오리진·JSON·본문 제한 검증.
  - [tests/unit/rop1/rop1-vm-fast-p2.test.js](../tests/unit/rop1/rop1-vm-fast-p2.test.js): `rop1-cloud-sw` 스위트 — [public/sw.js](../public/sw.js)의 API/인증 비캐시와 `rop-account-api-safe` 핸드셰이크 검증.
  - [tests/unit/platform/platform-native.test.js](../tests/unit/platform/platform-native.test.js): `safeReturnTo` 리다이렉트 자격증명 URL 차단 및 `local-save-service` SQLite 워커 종료 검증.
- **참고 (이전 시점 브라우저 시나리오 기록)**: 2026-10-25 선택 화면 전용 로그인 연결 시점의 별도 브라우저 시나리오(`QA_HEADLESS_CASES=tests/headless/rop1-cloud-save-cases.mjs`, 단위·통합 110개 + 브라우저 3케이스 통과, `.analysis/qa/rop1-cloud-save-20261025-selector-final`)는 당시 배선 브랜치 기준 결과이며, 현재 Wave 4 `master`에서는 UI/엔트리 배선이 영구 보류되어 있다.

## 운영 상태

저장소에 포함된 것은 독립 클라이언트 모듈(`src/storage/cloud-saves.js`)과 로컬 개발용 SQLite API 서비스(`server/*`)다. 제품 진입점([src/entry.js](../src/entry.js), [src/packs/rop1/host/boot.js](../src/packs/rop1/host/boot.js)) 배선과 실제 ChatGPT 로그인·클라우드 저장 운영 전환은 사용자 결정으로 **영구 보류**한다. 로컬 모의 인증(`ROP_LOCAL_AUTH=1`)은 운영에 포함하지 않는다.
