# 개발·검사 안내

## 실행 및 빌드

Node.js 요구사항은 `^22.13.0 || >=24`다. 명령 정의는 [package.json](../package.json)과 통합 QA 게이트 [scripts/qa-gate.mjs](../scripts/qa-gate.mjs)가 기준이다.

```powershell
npm ci
npm run dev
```

개발 서버 기본 주소는 `http://127.0.0.1:4180`이며 `src/`의 원본 ESM을 직접 서빙한다. 작품별 진입은 `/?game=1` ~ `/?game=6`, 시리즈 선택 화면은 `/` 또는 `/?select=1`, 진단 모드는 `/?inspect=1`이다. `PORT` 환경변수로 포트를 변경할 수 있다. 의존성이 준비된 작업트리에서는 설치를 반복할 필요가 없다.

### 정적 빌드 (`esbuild@0.28.2`) 및 서브패스 미리보기

```powershell
npm run build
npm run preview:pages -- --strict-subpath
```

- `npm run build`([scripts/build.mjs](../scripts/build.mjs))는 `devDependencies`의 공식 `esbuild@0.28.2`를 직접 호출해 병렬 I/O(`~11.9 s`)로 정적 번들을 생성한다. 레거시 `$ROP_ESBUILD`·`--no-bundle` 폴백과 중복 `dist/src/` 통복사는 영구 폐지되었다.
- 생성 산출물: `dist/b/*.js`(엔트리 + 팩 6 디코드 워커 + 6개 팩별 독립 지연 청크), 스탬프된 `dist/sw.js`, 재작성된 `dist/index.html`, `dist/assets6/manifest.boot.json`, 통합 `dist/pack-manifest.v2.json`(`rop.pack-manifest/2`, 전 6팩 파일별 SHA-256·부트 프로젝션·배포 메타데이터; 추적 봉인 `public/assets*/manifest.json` 무수정).
- `< 1 GiB` 웹 배포 프로파일 (추적 `public/assets6/audio/` 잘린 컨텐츠 587곡 삭제 `0`건):
  - `node scripts/build.mjs --packs=1,2,3,4,5,6 --audio=core` (`1,041.28 MB` / `1 GiB` `SITE_LIMIT`의 `96.98%`)
  - 지원 플래그: `--packs=1..6`, `--audio=all|reachable|core|none`.
- `npm run preview:pages`([scripts/preview-pages.mjs](../scripts/preview-pages.mjs))는 기본 포트 `4181`(`PAGES_PORT` 또는 `PORT`로 변경 가능)에서 `dist/`를 서빙한다. `--strict-subpath` 옵션을 주면 `/roomofprey/` 하위만 서빙하고 루트 `/`는 `404`를 반환한다.

### 주요 검증 명령어

| 명령 | 용도 |
|---|---|
| `npm test` | 통합 추적 JS 테스트 전체 실행 (`279`파일, `22,844+` 런타임 TAP 테스트 / `19,253` 정적 블록 / `140,252` 정적 어서션) |
| `node --test tests/unit/platform/platform-shell-host.test.js` | 영향받은 통합 테스트 파일만 선택 실행하는 예시 |
| `npm run test:shared` | 공용 플랫폼·인프라 고속 순수 JS 테스트 (T1) |
| `npm run test:pack1:fast` ~ `test:pack6:fast` | 팩 1~6 고속 순수 JS 단위 테스트 (T1, 무음 skip 0건) |
| `npm run test:pack1` ~ `test:pack6` | 팩별 전체 단위 테스트 (T2) |
| `npm run test:native` / `test:audit-tools` / `test:python` | 네이티브 연동 JS / 감사 도구 / 전체 14개 Python 테스트 (T3) |
| `npm run test:extract` | Python 추출기 테스트 (`tests/python/test_extract_assets.py`, 로컬 APK 필요) |
| `npm run qa:static` | ESLint + 스트리밍 AST 링크/DAG + 자산 스키마 검사 |
| `npm run qa:static -- --complexity-strict` | 정적 검사 + 복잡도 하향 래칫 (`maxDepth <= 6`, 회귀 0건) |
| `npm run qa:standards` | 코딩 표준 게이트 ([eslint.standards.config.mjs](../eslint.standards.config.mjs)) |
| `npm run typecheck` | Zero-dep TypeScript 타입 검사 ([tsconfig.check.json](../tsconfig.check.json)) |
| `npm run check:py-resources` | Python 파일·Unicorn 컨텍스트 매니저 자원 누수 검사 |
| `npm run qa:quick` / `qa:regression` / `qa:release` | 통합 멀티팩 QA 게이트 프리셋 (`T0`–`T4`, 목록: `node scripts/qa-gate.mjs --list`) |
| `npm run assets:verify` | 추출 자산 무결성 검증 (APK 불필요) |
| `npm run kb:build` / `kb:query` / `kb:verify` | 6-APK 역공학 참조 KB 빌드·조회·완결성 검증 ([tools/apk-kb/](../tools/apk-kb/)) |
| `npm run diff:pack1 -- --cursor-camera` | 원본 ARM32와 Pack 1 웹 VM에서 커서·카메라 상태 대조 ([하네스](../tools/diff-harness/cli.mjs)) |
| `npm run diff:pack1 -- --native-replay` ~ `diff:pack4 -- --native-replay` | ARM32 입력 재생의 결정성 검사 |
| `npm run build` / `npm run preview:pages -- --strict-subpath` | 정본 `esbuild` 정적 빌드 및 `/roomofprey/` 엄격 서브패스 미리보기 |

Python 호출은 [scripts/run-python.mjs](../scripts/run-python.mjs)를 사용한다. 필요한 경우 `ROOMOFPREY_PYTHON`으로 실행 파일을 지정한다. 빌드·로컬 미리보기 성공은 공개 배포 확인과 별개다.

## 코드 위치

| 경로 | 역할 |
|---|---|
| [public/index.html](../public/index.html), [src/entry.js](../src/entry.js) | 웹 진입점, 시리즈 선택 프런트도어 및 6팩 정적 리터럴 동적 `import()` 라우터 |
| [src/platform](../src/platform/) | 공용 플랫폼 코어: `contracts/`(8대 포트·`PackPlugin`·저장 키), `primitives/`(무의존 순수 리프), `adapters/`(`storage-idb.js`·디코드 풀·`ResourceScope` 등), `event-vm/vm-core.js`(`createEventVmCore`), `shell/`(`boot.js`·`host-shell.js`·`host-audio.js`·`lifecycle.js`) |
| [src/app.js](../src/app.js) (`22,689 L`), [src/game/vm.js](../src/game/vm.js) (`3,553 L`), [src/packs/rop1](../src/packs/rop1/) | **팩 1 전용 정본 호스트** 및 선언적 패치/오버레이(`src/packs/rop1/core/patches/`). 팩 2~6 코드와 내부 심은 0건이며, `.gitattributes` 봉인 Pack 1 감사 테스트(14개 `app.js` + 10개 `vm.js` 참조) 호환을 위해 정본 위치에 보존 |
| [src/packs/rop2](../src/packs/rop2/) ~ [src/packs/rop6](../src/packs/rop6/) | 팩 2~6 자립 호스트(`descriptor.js`, `index.js`, `core/`, `render/`, `ui/`, `resources/`) — 교차 팩 import 0건, Tarjan SCC 순환 0건 |
| [src/game](../src/game/), [src/minigames](../src/minigames/), [src/render](../src/render/), [src/resources](../src/resources/), [src/ui](../src/ui/), [src/storage](../src/storage/) | 팩 1 도메인 모듈, 팩 레지스트리([registry.js](../src/game/registry.js)), 시리즈 선택·제스처 경계, 독립 클라우드 세이브·계정 모듈(런타임 배선 유예) |
| [src/devtools/inspector.js](../src/devtools/inspector.js) | `?inspect=1` 전용 지연 로드 진단 인스펙터 |
| [server](../server/) | 로컬 SQLite 세이브 서비스(`local-save-service.js`, `lib/sqlite-worker.js`), 세이브 API(`save-api.js`), Worker(`save-worker.js`) |
| [tests](../tests/) | 통합 추적 JS `279`파일(`tests/unit/{platform,rop1..rop6,audit}/` `221` + `.gitattributes` 봉인 루트 `56` + 봉인 입력 핀 정본 루트 `tests/{minigames-view,native-network-menu}.test.js` `2`), Python `14`파일(`6` 봉인 루트 `tests/test_rop1_*.py` + `8` `tests/python/test_*.py`), 헬퍼·픽스처·헤드리스 시나리오 |
| [tools/apk-kb](../tools/apk-kb/), [tools/diff-harness](../tools/diff-harness/), [tools/rop-audit](../tools/rop-audit/) | 6-APK 참조 KB CLI, ARM32/Thumb-2 차등 하네스, 봉인된 원본 대조 도구 |

## 실제 게임 대조 (Domain B / C)

- **Packs 1–4**의 `--native-replay`는 Unicorn Python 워커에서 동일한 ARM32 입력을 두 번 실행해 결정성을 검사한다. CLI의 시드 기반 ARM32·웹 비교에는 독립 JS 드라이버가 필요하며, 제공되지 않으면 `UNAVAILABLE`(종료 코드 2)로 보고한다. Pack 1의 `--cursor-camera`는 준비된 커서·카메라 입력에 대해 원본 ARM32와 웹 VM을 독립 실행해 대조한다. [ARM32 하네스](../tools/diff-harness/cli.mjs)
- **Packs 5–6 (Thumb-2 VM 서브오라클)**: [tools/diff-harness/pack5_vm_oracle.py](../tools/diff-harness/pack5_vm_oracle.py) 및 [tools/diff-harness/pack6_vm_oracle.py](../tools/diff-harness/pack6_vm_oracle.py)가 `cflScript`/스위치/앵커/QTE·미니게임 수식을 원본 Thumb-2 ELF와 직접 대조한다(GLES2 픽셀 영역은 Domain C 헤드리스 브라우저 검증으로 분리).
- **헤드리스 브라우저 검증 (Domain C)**:

```powershell
npm run qa:headless -- --list
npm run qa:headless -- --workers 1 --filter series-select-portrait-click
```

`--list`는 케이스 목록 조회다. 실행에는 Chrome/Edge가 필요하며 `QA_HEADLESS_CHROME_PATH`로 지정할 수 있다. 기본 케이스는 [tests/headless/cases.mjs](../tests/headless/cases.mjs), 결과 위치는 `.analysis/qa/<실행별 디렉터리>/`다. `QA_HEADLESS_CASES`는 `cases` 배열을 내보내는 별도 모듈을 지정한다.

검은방 3의 방별 스위치 뱅크(dg_u의 문·문 존재·상단/일반 오브젝트·존·파티클 뱅크)는 원본처럼 씬 번호가 아니라 방 번호(SCR 헤더 3번 바이트, `Map_getMapFileIdx` @0x72620: 100 이상은 (방 % 100) + 28)로 칸을 정한다. 같은 방의 여러 씬은 같은 칸을 쓴다. 이 수정 전에 만든 포트 저장은 씬끼리 칸이 겹쳐 되돌릴 수 없으므로 변환하지 않으며, 불러오면 일부 방의 문·오브젝트 상태가 원본 배치로 다시 읽힌다.

## 호스트 입력: v6 규칙과 브라우저 적응

2026-10-12 사용자 정책은 `browser-adaptive`이며 팩 1–4에 적용한다(팩 5도 `observeHostLayout`·`clientToLogical` 기반 `browser-adaptive` 레이아웃/좌표 적응을 채택하며, 팩 6은 기존 입력·수명주기를 유지한다). 정상 플레이에서 게스트가 관찰하는 입력은 v6를 따른다: 호스트 전체에서 두 포인터만 허용하고 미추적 MOVE/UP은 버리며 오래된 DOWN을 정리한다(DEX 197 @0x3c878). CANCEL·실제 숨김에서는 마지막 좌표의 UP을 포인터 ID 오름차순으로 모두 전달한 뒤 타이머·BGM·pause를 처리한다(181 @0x3cad0, 198 @0x3d1a4). 시작 전·일시정지·숨김 중 키 DOWN/UP은 실행 시점에도 버린다(188 @0x3cea8). 보이는 페이지의 blur는 해제·정지를 만들지 않는다(244 @0x3dacc: focus-loss 경로는 게스트 콜백 없이 반환). visibilitychange/pagehide의 정지, pump 동결, BGM 복원은 유지한다.

| 적응 항목 | v6 원본 | 브라우저 포트와 이유 |
|---|---|---|
| 실제 레이아웃 변경(F04) | View 크기 변경 시 터치를 취소한다(194 @0x3d070). | 현재 요소의 크기·위치와 DPR을 동기적으로 먼저 읽고 ResizeObserver, resize/회전/viewport 알림 및 입력 직전 재측정으로 변경을 확인한다. 실제 변경은 저장 좌표의 UP으로 정리하고 동일 레이아웃 알림은 유지한다. 요소만 재배치되거나 첫 observer 전에 바뀌어도 렌더와 입력이 어긋나지 않게 한다. |
| resize·회전·DPR/zoom 기하(F05) | 첫 양수 버퍼와 float32 scale/margin을 유지하고 이후 View를 그 버퍼에 맞춘다(159–162, 191 @0x3cfec). | 기존 논리 화면(팩 1–3: 240×400, 팩 4: 400×240)을 현재 브라우저 레이아웃에 맞추고 같은 rect로 터치를 변환한다. 첫 버퍼를 고정하면 창 크기·회전·줌 뒤의 DOM 버튼과 화면 hit 영역이 어긋나므로 고정하지 않는다. |
| fit 검증 범위(F07) | 유지 버퍼에 대한 연속 측정은 새 버퍼의 fit과 다르다. | 실제 DEX 159/160/161/162/191을 실행해 두 이력을 구분한다. 예: 540×800→320×568에서 원본 View는 320×474, 좌표는 (57,171); 현재 브라우저는 320×533.333…에서 (64,174)를 사용한다. 이 차이는 승인된 적응으로 기록하며 브라우저가 장치 전용 이력과 일치해야 한다고 주장하지 않는다. |
| DOM 키보드 접근성(F08) | 키 전달(188)은 터치 허용 상태(197)와 독립적이며 DOM 버튼은 없다. | 포커스된 버튼의 Enter/Space와 detail=0 접근성 클릭은 거절된 포인터 클릭 억제와 독립적으로 작동한다. 거절된 터치가 이후 키보드 조작을 막지 않게 한다. 숨김·pause 키 게이트는 그대로 적용한다. |

## 결과를 판단하는 기준

검은방 4의 게임·HUD pump는 프런트엔드의 `periodMs = Math.trunc(1000 / fps)`를 함께 사용한다. 새 프로필의 속도 옵션은 30 fps(33 ms)이며, 저장된 옵션 0–4는 15/20/30/40/50 fps(66/50/33/25/20 ms)로 적용된다. 속도 슬라이더는 옵션 바이트만 바꾸고 옵션 저장 시 `OptSetValue(k=8)`가 실제 주기를 변경한다. 프레임 수로 진행하는 연출·대기는 이 주기를 따르며, 초 단위 카운트다운은 실제 경과 시간을 사용한다. 숨김·pause에서 정지한 pump는 재개 시 현재 주기로 다시 시작한다. 팩 1–3과 5/6의 pump는 각각의 기존 주기를 유지한다.

- **Domain A(단위·정적·자산·모델)**, **Domain B(ARM32/Thumb-2 차등)**, **Domain C(헤드리스 Chromium)**, 그리고 **물리 모바일 단말(실물 Android/iOS OpenGL 1px 표시·물리 터치·스피커 PCM 파형)** 결과를 엄격히 구분한다.
- 픽셀은 같은 입력·상태·렌더 위상·해상도에서 전 영역을 비교한다. 가까운 프레임 선택, 시간 보정, 마스크, 허용 오차를 쓰지 않는다.
- RGB565 및 그 UNORM 변환의 일치는 실제 Android/브라우저 표시 일치가 아니다. 출력 오디오도 호출 순서와 별도로 확인한다.
- 저장이나 상태를 공급한 실행은 그 시작 조건을 명시한다. 분리된 구간을 전체 연속 플레이로 합산하지 않는다.
- 소스·입력·검증 조건이 같고 새 확인 사항이 없는 검사는 반복하지 않는다. 수정 영향 범위와 필요한 통합 회귀를 검사한다.
- 실패한 실행을 통과로 덮어쓰지 않는다. 다른 소스에서 얻은 결과를 현재 수정본의 결과로 바꾸지 않는다.

## 검은방 4 오프라인 서버(로컬 응답)

2026-10-13 사용자 결정에 따라 팩 4의 상점·보너스·에피소드, 커뮤니티 순위, 문의, 독립 미니게임, 쿠폰 화면을 서버 없이 운영한다. v6 원본은 오프라인 요청에 응답하지 않는다(BS-008: 결제는 30초 후 원래 오류 경로). 아래 로컬 응답은 승인된 호스트 차이(`ROP4-D01`/`ROP4-D02`)이며, [src/packs/rop4/ui/offline-service.js](../src/packs/rop4/ui/offline-service.js)에서 네이티브 사실과 포트 정책을 구분한다. 모든 응답은 요청 호출이 끝난 뒤 별도 틱에 전달한다.

| Network_Connect 종류 | 로컬 응답 |
|---|---|
| 0 — 전체 순위 | 이 브라우저가 실제로 기록한 완료율·플레이 시간·최종 클리어 횟수만 반환한다. `Network_setMyData`의 두 번째 인자는 `gd+0x192a`의 완료율이며 엔딩 수가 아니다. 최종 클리어 횟수가 정확히 1일 때만 시간을 표시한다. 기록이 없으면 빈 목록이다. |
| 1 — 미니게임 순위 | 이 브라우저의 실제 Synchro 기록만 반환한다. 새 프로필의 기본 1단계·미기록 시간 `0x15752618`은 등록하지 않는다. 실제 실패 결과는 도달 단계만 등록하고 그 미기록 값을 경과 시간으로 표시하지 않는다. 가상 플레이어나 점수를 만들지 않는다. |
| 2 — 결제 | MTX_Result_CB의 성공값 `result=0,error=0`을 전달한다. 슬롯 2/3·보너스·에피소드 구매는 네이티브 구매 비트만 설정하고 Cash에 저장한다. 코스튬은 기존 구매 페이지의 성공 상태가 선택한 부위만 지급·저장한다. |
| 4 — 타이틀 동의 확인 | 원본에서 허용하는 응답 바이트 2와 기존 SMS 동의 결과 경로를 사용한다. |
| 5 — 버전/패치 | `Patch_Result(50)`으로 이미 최신이라고 답한다. 다운로드 버전 레코드를 새로 만들지 않는다. 이미 포함된 에피소드 자산의 카탈로그 완료만 `EpisodePatchResult(episode,0,null)`에 연결한다. 원본에는 직접적인 `EpisodePatchResult(50)` 분기가 없으므로 이 연결도 명시적인 호스트 적응이다. |
| 6 — 쿠폰 | 코드 목록이 없으므로 모든 입력에 원본의 미등록 코드 응답 `-37 → SetPopupState(3,-1)`을 반환한다. 보상을 지급하지 않는다. |
| 20 — 타이틀 공통 확인 | 원래 후속 확인 요청 21로 진행한다. |
| 21 — 공통 후속 확인 | 성공·빈 메시지를 기존 사용자 확인 결과로 전달한다. |

알 수 없는 요청 종류는 이름을 포함한 오류를 던진다. 이 정책은 팩 4에만 적용한다. Cash는 기존 저장 계층의 38바이트 레코드(구매 3바이트·코스튬 해금 35바이트)를 사용하며, 타이틀에서도 상주 GameData의 구매 비트를 읽는다. 독립 미니게임은 원본의 별도 31바이트 기록을 저장한다. 다섯 온라인 프레임 모듈([src/packs/rop4/ui/frames/](../src/packs/rop4/ui/frames/))과 공용 오프라인 서비스는 모두 구현·검증 완료 상태다.

## 검은방 3 오프라인 서버(로컬 응답)

2026-10-13 사용자 결정(D1)에 따라 팩 3의 순위·캐시 구매·SMS 동의·설문도 서버 없이 운영한다. 원본에는 오프라인 답이 없으므로 아래 로컬 응답은 승인된 편차이며, [src/packs/rop3/ui/offline-service.js](../src/packs/rop3/ui/offline-service.js)와 패킷층 [src/packs/rop3/core/net-packet-codec.js](../src/packs/rop3/core/net-packet-codec.js)에 둔다. 모든 응답은 요청이 끝난 뒤 별도 틱에 전달하고, 성공한 원본 서버 답이 주는 것 이상은 절대 지급하지 않는다.

| 서버 종류(`Network_Connect`) | 로컬 응답 |
|---|---|
| 0 — 순위 | 이 브라우저의 플레이어(휴대폰 하나)가 게시판의 유일한 참가자다. 플레이 증거(종합: 완료율>0 또는 클리어 수>0, 타임어택: 랭크 기록 있음)가 있는 제출 중 마지막 1건만 보관하고, 응답은 원본 decoding이 채우는 자리 그대로 본인 순위(보관된 제출이면 1, 아니면 0)와 목록 1행을 준다. 가상 참가자·순위·점수를 만들지 않는다. 이 브라우저에 플레이 기록이 없으면 본인 순위 줄도 그리지 않는다. |
| 1 — 캐시 구매 | 즉시 성공한다(`MTX_Result_CB @0x7f9d4`의 완료값 0). 지급은 원본 체인 `setCashSwitch(sel,1)` 뒤 원본 자체 저장 경로 `saveType(1)`(캐시+아이템 기록)으로만 남긴다. 50초 시간 초과(상태 2) 뒤에 늦게 온 구매 성공도 원본 `MTX_Result_CB`처럼 적용한다. 지급하고 저장한 뒤 상태 12로 간다. 그때 프런트 화면이 이미 닫혀 있으면 지급과 저장만 하고 NetMenu는 다시 열지 않는다(원본은 실행 중인 화면 위에 NetMenu를 다시 띄운다). |
| 4 — SMS 동의 | 원본 파서가 받는 동의 바이트 2를 돌려준다. 21/22 상태는 플레이어 본인의 `smsAccept` 값으로 정해진다. |
| 5 — 설문 | GET_SERVER_DATE의 성공 응답으로 이 브라우저의 현재 연·월을 준다. 원본 setOpenSurvey는 2010.6–2011.9 밖의 날짜를 답 5(열린 설문 없음)로 바꾸므로 설문 문항은 열리지 않고, 설문 메뉴는 원본의 기간 종료 문구를 보인다. 문항이나 답을 지어내지 않는다. |

게임데이터관리(옵션 5행, DSP 업로드·다운로드)는 `Network_Connect` 서버가 아닌 별도 DSP 라이브러리다. D1의 로컬 응답 대상이 아니며, 원본 오프라인과 같이 응답 없이 50초 뒤 `checkConnTime`이 상태 43(접속이 원활하지 않습니다)으로 보낸다. 데이터를 지우거나 게임을 종료하지 않는다.

알 수 없는 서버 종류는 이름을 포함한 오류를 던진다. 이 정책은 팩 3에만 적용한다.

## 문서 유지

검증된 변경만 작업 단위로 `master`에 정상 푸시한다. 다른 작업의 변경을 포함하거나 강제 푸시하지 않는다. 작품별 감사 현황은 [ROP1](rop1-cleanroom-audit.md)·[ROP2](rop2-cleanroom-audit.md)·[ROP3](rop3-cleanroom-audit.md)·[ROP4](rop4-cleanroom-audit.md)·[ROP5](rop5-cleanroom-audit.md)·[ROP6](rop6-cleanroom-audit.md)에서 관리하고, 별도 실행 일지·중복 검사 목록을 만들지 않는다.

2026-11-25 기준 분리: 팩 1 클린룸 감사의 원본 버그 개선 대상은 **실제 동작·UX 결함**(진행 불가, 크래시, 범위 밖 메모리·터치, 입력·타이머·충돌·렌더·저장·오디오 오동작 등)으로 한정한다. 원작 대사·문구의 띄어쓰기·맞춤법 교정은 감사 결함 및 종료 조건에서 분리한다. 승인된 차이는 작품별 별도 목록([ROP1](rop1-original-bug-fixes.md)·[ROP2](rop2-original-bug-fixes.md)·[ROP3](rop3-original-bug-fixes.md)·[ROP4](rop4-original-bug-fixes.md))에 기록한다.
