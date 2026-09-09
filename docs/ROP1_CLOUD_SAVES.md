# ROP1 계정 세이브 연결

`?game=1`과 게임 번호 없는 `?inspect=1`은 저장소를 초기화한 다음 게임을
시작한다. 기존 퀵세이브·종료 저장·이어하기·프로필·엔딩·랭킹을 연결했다.
저장 위치 선택창은 추가하지 않았다.

- 비로그인 플레이는 기존 브라우저 세이브를 사용한다.
- 로그인한 플레이는 ROP1 계정별 데이터를 읽고 변경 사항을 DB에 전송한다.
- 게스트 데이터를 자동 업로드하지 않으며 계정 데이터와 분리한다.
- 로그인·로그아웃은 게임 선택 화면에서만 표시한다. 선택 화면은 로그인
  세션만 확인하고 게임 세이브를 읽거나 전송하지 않는다.
- 게임에 진입하면 계정 패널을 생성하지 않는다. ROP1 저장 동기화는 계속 동작한다.
- 다른 작품은 계정 저장을 초기화하지 않는다.
- 통신 실패·동일 키 충돌·로그인 변경 시 대기 사본과 오류 상태를 보존한다.
  저장 위치 선택창과 충돌 해결 UI는 별도로 추가하지 않았다.

## 연결 구조

`src/entry.js` → `connectRoP1Storage()` → `src/app.js`의 기존 저장 함수 순서다.
`src/storage/rop1-storage.js`는 ROP1 키 필터와 별도 저널 네임스페이스를
사용한다. 다른 작품의 저장소 객체와 경로는 기존 동작을 유지한다.

대상 키는 `roomofprey.profile`, `roomofprey.rank`, `roomofprey.endings`,
`roomofprey.save.quick:0`, `roomofprey.save.manual:0`부터 `manual:2`까지다.
수동 슬롯 키는 기존 데이터 호환용이며 새로운 슬롯 UI는 없다.

선택 화면의 `createAccountSession()`은 `/api/session`만 호출한다.
로그인 후에는 같은 선택 화면으로 돌아오며, ROP1 진입 시 계정 세이브를 복원한다.

서비스 워커는 API·인증 경로를 캐시하지 않고 이전 사본을 정리한다.
기존 서비스 워커가 있으면 안전한 버전인지 확인한 뒤 계정 API를 호출한다.
안전한 버전으로 갱신하지 못하면 API 통신을 중지하고 게스트 데이터를 보존한다.

## 로컬 DB 실행

`npm run dev`는 같은 출처의 `/api/session`, `/api/saves`를 제공한다.
DB 기본 파일은 `.analysis/local-saves/saves.sqlite`다. `ROP_LOCAL_SAVE_DB`로
위치를 바꿀 수 있다. 스키마는 `server/migrations/`에서 적용하며 적용된
마이그레이션의 체크섬을 확인한다. 기본 실행에서는 모의 인증과 로그인 링크가 없다.

개발용 로그인과 DB 저장 왕복을 확인하려면 PowerShell에서 다음처럼 실행한다.

```powershell
$env:ROP_LOCAL_AUTH = '1'
npm run dev
```

이 옵션은 **실제 ChatGPT 인증이 아닌 루프백 전용 모의 로그인**이다.
서버가 발급한 쿠키만 인정하며 요청으로 전달한 인증 헤더는 제거한다.
서버를 다시 시작하면 로그인은 만료되지만 DB 세이브는 남는다.

## 검증

검증 파일: `tests/rop1-cloud-storage.test.js`, `tests/rop1-cloud-sw.test.js`,
`tests/rop1-account-input.test.js`, `tests/local-save-service.test.js` 및 기존
계정 API·저장·UI 테스트. 실제 ROP1 저장 코덱과 SQLite HTTP 서비스를 포함한다.

브라우저 시나리오는 실제 게임 에셋과 원래 게임 입력을 사용하고, 계정 HTTP
서비스만 테스트용으로 대체한다. 미리 설정한 엔딩 비트는 프로필 복원용 자료다.

```powershell
$env:QA_HEADLESS_CASES = 'tests/headless/rop1-cloud-save-cases.mjs'
node scripts/qa-headless.mjs --workers 2
```

2026-10-25 선택 화면 전용 로그인 변경 검증: 관련 단위·통합 테스트 110개 통과,
브라우저 시나리오 3개 통과. 로그인 후 선택 화면 복귀·게임 진입, 게임 내
계정 UI 부재, 퀵세이브 전송·새 접속 이어하기, 다른 작품의 API 제외를 확인했다.
최종 브라우저 결과는 `.analysis/qa/rop1-cloud-save-20261025-selector-final`에 있다.
실행 중 소스 변경은 없었다. 네이티브 키 입력은 원래 게임 처리 주기에 맞춰
150ms 유지한다. 초기 저장 연결 단계에서는 전체 에셋 빌드도 성공했다.

전체 회귀 테스트 통과를 의미하지는 않는다. 기존
`rop1-quicksave-process-render.test.js`의 DONE 터치 검증에서 발생한
`null.pointerDown`은 이번 연결 전 HEAD의 `app.js`로도 같은 오류가 재현됐다.
이 테스트의 기존 픽스처는 수정하지 않았다. 에셋 빌드는 esbuild가 없어
기존 비번들 방식으로 완료됐으며, 별도 `.analysis/rop1-save-connection/dist`를
사용해 기존 `dist/`를 덮어쓰지 않았다.

## 운영 상태

이번 변경은 게임 소스와 로컬 개발 API 연결이다. 기존 정적 배포 설정은
변경하지 않았으며 운영 사이트 배포와 운영 D1 생성은 수행하지 않았다.
실제 ChatGPT 로그인·클라우드 저장 반영에는 게임 에셋을 유지한 Worker 전환,
Sites `DB` 바인딩, 호스팅용 마이그레이션 설정과 배포가 필요하다.
로컬 모의 인증은 운영에 포함하지 않는다.
