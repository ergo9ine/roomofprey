# 개발·운영

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

> **범위 배너 (포스트 Wave-4, `wave-4-done` @ `d47a9d04c`)**: 이 문서는 실행·빌드·코드 위치와 런타임 호스트 계약(입력 적응, 프레임 페이스, 오프라인 로컬 응답)을 다룬다. 테스트·게이트·차등 검증의 깊은 세부(티어, 명령 총람, Domain B/C 러너, 래칫)는 [QA·검증](QA_AND_VERIFICATION.md)으로 분리했다. 아키텍처 경계는 [아키텍처](ARCHITECTURE.md), 팩별 구성은 [6팩 총람](PACKS_OVERVIEW.md)을 정본으로 한다.

Node.js 요구사항은 `^22.13.0 || >=24`다. 명령 정의는 [package.json](../package.json)과 통합 QA 게이트 [scripts/qa-gate.mjs](../scripts/qa-gate.mjs)가 기준이다.

## 1. 로컬 개발 서버

```powershell
npm ci
npm run dev
```

개발 서버([scripts/dev-server.mjs](../scripts/dev-server.mjs)) 기본 주소는 `http://127.0.0.1:4180`이며 `src/`의 원본 ESM을 직접 서빙한다. `PORT` 환경변수로 포트를 변경할 수 있다. 의존성이 준비된 작업트리에서는 설치를 반복할 필요가 없다.

| 쿼리 | 동작 |
|---|---|
| `/?game=1` ~ `/?game=6` | 작품별 진입 (정적 리터럴 동적 `import()`로 팩별 지연 청크 로드) |
| `/` 또는 `/?select=1` | 시리즈 선택 화면 (프런트도어) |
| `/?inspect=1` | 진단 모드 ([src/devtools/inspector.js](../src/devtools/inspector.js) 지연 로드 인스펙터) |
| `?patchMode=strict-original` (별칭 `?patch=strict-original`) | 승인된 원본 동작 개선 패치를 끄고 `strict-original` 정책으로 실행 |

Python 호출은 [scripts/run-python.mjs](../scripts/run-python.mjs)를 사용한다. 필요한 경우 `ROOMOFPREY_PYTHON`으로 실행 파일을 지정한다.

로컬 서버는 `server/`의 로컬 SQLite 세이브 서비스([server/local-save-service.js](../server/local-save-service.js), [server/lib/sqlite-worker.js](../server/lib/sqlite-worker.js), [server/save-api.js](../server/save-api.js)) 엔드포인트(`/api/session`, `/api/saves`)를 함께 서빙한다. 이는 개발용 로컬 서비스이며, 클라우드 세이브 UI 배선([src/storage/cloud-saves.js](../src/storage/cloud-saves.js), `server/*` 보존본)은 사용자 결정에 따라 **영구 유예(deferred)** 상태다. 빌드·로컬 미리보기 성공은 공개 배포 확인과 별개다.

## 2. 프로덕션 빌드 및 미리보기

```powershell
npm run build
npm run preview:pages -- --strict-subpath
```

### 2.1 정적 빌드 (`esbuild@0.28.2`)

- `npm run build`([scripts/build.mjs](../scripts/build.mjs))는 `devDependencies`의 공식 `esbuild@0.28.2`를 직접 호출해 정적 번들을 생성한다. 레거시 `$ROP_ESBUILD`·`--no-bundle` 폴백과 중복 `dist/src/` 통복사는 영구 폐지되었다.
- 생성 산출물: `dist/b/*.js` **32개 파일**(엔트리 + 팩 6 디코드 워커 + 6개 팩별 독립 지연 청크 등 `esbuild --splitting` 산출물), 스탬프된 `dist/sw.js`, 재작성된 `dist/index.html`, `dist/assets6/manifest.boot.json`, 통합 `dist/pack-manifest.v2.json`(`rop.pack-manifest/2`, 전 6팩 파일별 SHA-256·부트 프로젝션·배포 메타데이터; 추적 봉인 `public/assets*/manifest.json` 무수정).
- `< 1 GiB` 웹 배포 프로파일 (추적 `public/assets6/audio/` 잘린 컨텐츠 587곡 삭제 `0`건):
  - `node scripts/build.mjs --packs=1,2,3,4,5,6 --audio=core` (`1,041.28 MB` / `1 GiB` `SITE_LIMIT`의 `96.98%`)
  - 지원 플래그: `--packs=1..6`, `--audio=all|reachable|core|none`.
- 팩 5·6 트리는 매니페스트 드리븐으로 바이트 단위 SHA-256 검증 후 복사된다. `public/assets6.next/`는 배포 입력이 아니다.

### 2.2 서브패스 미리보기 (`4181`)

`npm run preview:pages`([scripts/preview-pages.mjs](../scripts/preview-pages.mjs))는 기본 포트 `4181`(`PAGES_PORT` 또는 `PORT`로 변경 가능)에서 `dist/`를 서빙한다. `--strict-subpath` 옵션을 주면 `/roomofprey/` 하위만 서빙하고 루트 `/`는 `404`를 반환한다.

검증 명령의 전체 총람은 이 문서에 두지 않는다. [QA·검증](QA_AND_VERIFICATION.md)의 명령 참조 표와 티어 게이트 절을 정본으로 한다.

## 3. 포스트-Wave-4 코드베이스 지도

`src/` = **675** 파일 / **432,551** 줄(`scripts/arch-baseline.json`: `srcFiles: 675`, `packCoreFiles: 168`, `entryRoots: 67`, `reachableModules: 741`, `layerInversions: 0`, `unreachableSrc: 0`).

| 경로 | 역할 |
|---|---|
| [public/index.html](../public/index.html), [src/entry.js](../src/entry.js) | 웹 진입점, 시리즈 선택 프런트도어 및 6팩 정적 리터럴 동적 `import()` 라우터 |
| [src/runtime](../src/runtime/) | 팩 런타임 커널: 선택 해석(`resolvePackSelection`), 6대 포트 검증, 생명주기 결속, 결정적 teardown |
| [src/platform](../src/platform/) | 공용 플랫폼 코어: `contracts/`(8대 포트·`PackPlugin`·저장 키), `primitives/`(무의존 순수 리프), `adapters/`(`storage-idb.js`·디코드 풀·`ResourceScope` 등), `event-vm/vm-core.js`(`createEventVmCore`), `shell/`(`boot.js`·`host-shell.js`·`host-audio.js`·`lifecycle.js`) |
| [src/packs/rop1/descriptor.js](../src/packs/rop1/descriptor.js), [src/packs/rop1/index.js](../src/packs/rop1/index.js), [src/packs/rop1/host/](../src/packs/rop1/host/) (**19**개 모듈) | **팩 1 전용 정본 호스트**. `src/app.js`는 Wave 4에서 **삭제·은퇴**되었고 그 역할은 `src/packs/rop1/{index,descriptor}.js` + `src/packs/rop1/host/*.js` 19개 모듈이 대체한다. 팩 2~6 코드와 내부 심은 0건이다. 선언적 패치/오버레이는 `src/packs/rop1/core/patches/`에 둔다. |
| [src/packs/rop2](../src/packs/rop2/) ~ [src/packs/rop6](../src/packs/rop6/) | 팩 2~6 자립 호스트(`descriptor.js`, `index.js`, `core/`, `render/`, `ui/`, `resources/`) — 교차 팩 import 0건, Tarjan SCC 순환 0건. 팩 1과 마찬가지로 각 팩의 `index.js`가 `bootPackN` 런처를 제공한다. |
| [src/game](../src/game/), [src/minigames](../src/minigames/), [src/render](../src/render/), [src/resources](../src/resources/), [src/ui](../src/ui/), [src/storage](../src/storage/) | 팩 1 도메인 모듈, 팩 레지스트리([registry.js](../src/game/registry.js)), 시리즈 선택·제스처 경계, 독립 클라우드 세이브·계정 모듈(런타임 배선 영구 유예) |
| [src/devtools/inspector.js](../src/devtools/inspector.js) | `?inspect=1` 전용 지연 로드 진단 인스펙터 |
| [server](../server/) | 로컬 SQLite 세이브 서비스(`local-save-service.js`, `lib/sqlite-worker.js`), 세이브 API(`save-api.js`), Worker(`save-worker.js`) |
| [scripts/](../scripts/) | 빌드·미리보기·개발 서버·QA 게이트 도구. 레거시 VFS는 `src/resources/vfs.js`에서 [scripts/lib/vfs.js](../scripts/lib/vfs.js)로 이동했다 |
| [tests/](../tests/) | 통합 추적 JS **322**파일(`tests/unit/` 264 + 루트 `tests/rop-audit-*.test.js` 55 + 루트 `tests/{minigames-view,native-network-menu}.test.js` 및 `tests/rop1-mini-difference-sets.test.mjs` 3), Python **14**파일(루트 6 + `tests/python/` 8), 헬퍼·픽스처·헤드리스 시나리오 **181**모듈 |
| [tools/apk-kb](../tools/apk-kb/), [tools/diff-harness](../tools/diff-harness/), [tools/rop-audit](../tools/rop-audit/) | 6-APK 참조 KB CLI, ARM32/Thumb-2 차등 하네스, 봉인된 원본 대조 도구 |
| [reference/](../reference/), [docs/](../docs/) | 역공학 참조 자료와 현재 문서 집합. 문서 허브는 [docs/README.md](README.md)를 정본으로 한다. |

계층 규칙과 도달성 래칫의 세부 판정 기준은 [아키텍처](ARCHITECTURE.md)와 [QA·검증](QA_AND_VERIFICATION.md#6-래칫--품질-규칙)를 참조한다.

## 4. 런타임 의미론 및 호스트 적응

> 아래 계약은 원본 게스트 관찰값과 승인된 브라우저 적응을 구분한다. 적응은 승인 목록에 기록된 경우에만 허용되며, 차단은 작품별 승인 문서([ROP1](rop1-original-bug-fixes.md)·[ROP2](rop2-original-bug-fixes.md)·[ROP3](rop3-original-bug-fixes.md)·[ROP4](rop4-original-bug-fixes.md))에 남긴다.

### 4.1 검은방 3 방 번호 스위치 인덱싱

검은방 3의 방별 스위치 뱅크(dg_u의 문·문 존재·상단/일반 오브젝트·존·파티클 뱅크)는 원본처럼 씬 번호가 아니라 방 번호(SCR 헤더 3번 바이트, `Map_getMapFileIdx` @0x72620: 100 이상은 (방 % 100) + 28)로 칸을 정한다. 같은 방의 여러 씬은 같은 칸을 쓴다. 이 수정 전에 만든 포트 저장은 씬끼리 칸이 겹쳐 되돌릴 수 없으므로 변환하지 않으며, 불러오면 일부 방의 문·오브젝트 상태가 원본 배치로 다시 읽힌다.

### 4.2 호스트 입력: v6 규칙과 브라우저 적응

2026-10-12 사용자 정책은 `browser-adaptive`이며 팩 1–4에 적용한다(팩 5도 `observeHostLayout`·`clientToLogical` 기반 `browser-adaptive` 레이아웃/좌표 적응을 채택하며, 팩 6은 기존 입력·수명주기를 유지한다). 정상 플레이에서 게스트가 관찰하는 입력은 v6를 따른다: 호스트 전체에서 두 포인터만 허용하고 미추적 MOVE/UP은 버리며 오래된 DOWN을 정리한다(DEX 197 @0x3c878). CANCEL·실제 숨김에서는 마지막 좌표의 UP을 포인터 ID 오름차순으로 모두 전달한 뒤 타이머·BGM·pause를 처리한다(181 @0x3cad0, 198 @0x3d1a4). 시작 전·일시정지·숨김 중 키 DOWN/UP은 실행 시점에도 버린다(188 @0x3cea8). 보이는 페이지의 blur는 해제·정지를 만들지 않는다(244 @0x3dacc: focus-loss 경로는 게스트 콜백 없이 반환). visibilitychange/pagehide의 정지, pump 동결, BGM 복원은 유지한다.

| 적응 항목 | v6 원본 | 브라우저 포트와 이유 |
|---|---|---|
| 실제 레이아웃 변경(F04) | View 크기 변경 시 터치를 취소한다(194 @0x3d070). | 현재 요소의 크기·위치와 DPR을 동기적으로 먼저 읽고 ResizeObserver, resize/회전/viewport 알림 및 입력 직전 재측정으로 변경을 확인한다. 실제 변경은 저장 좌표의 UP으로 정리하고 동일 레이아웃 알림은 유지한다. 요소만 재배치되거나 첫 observer 전에 바뀌어도 렌더와 입력이 어긋나지 않게 한다. |
| resize·회전·DPR/zoom 기하(F05) | 첫 양수 버퍼와 float32 scale/margin을 유지하고 이후 View를 그 버퍼에 맞춘다(159–162, 191 @0x3cfec). | 기존 논리 화면(팩 1–3: 240×400, 팩 4: 400×240)을 현재 브라우저 레이아웃에 맞추고 같은 rect로 터치를 변환한다. 첫 버퍼를 고정하면 창 크기·회전·줌 뒤의 DOM 버튼과 화면 hit 영역이 어긋나므로 고정하지 않는다. |
| fit 검증 범위(F07) | 유지 버퍼에 대한 연속 측정은 새 버퍼의 fit과 다르다. | 실제 DEX 159/160/161/162/191을 실행해 두 이력을 구분한다. 예: 540×800→320×568에서 원본 View는 320×474, 좌표는 (57,171); 현재 브라우저는 320×533.333…에서 (64,174)를 사용한다. 이 차이는 승인된 적응으로 기록하며 브라우저가 장치 전용 이력과 일치해야 한다고 주장하지 않는다. |
| DOM 키보드 접근성(F08) | 키 전달(188)은 터치 허용 상태(197)와 독립적이며 DOM 버튼은 없다. | 포커스된 버튼의 Enter/Space와 detail=0 접근성 클릭은 거절된 포인터 클릭 억제와 독립적으로 작동한다. 거절된 터치가 이후 키보드 조작을 막지 않게 한다. 숨김·pause 키 게이트는 그대로 적용한다. |

### 4.3 검은방 4 프레임 페이스

검은방 4의 게임·HUD pump는 프런트엔드의 `periodMs = Math.trunc(1000 / fps)`를 함께 사용한다. 새 프로필의 속도 옵션은 30 fps(33 ms)이며, 저장된 옵션 0–4는 15/20/30/40/50 fps(66/50/33/25/20 ms)로 적용된다. 속도 슬라이더는 옵션 바이트만 바꾸고 옵션 저장 시 `OptSetValue(k=8)`가 실제 주기를 변경한다. 프레임 수로 진행하는 연출·대기는 이 주기를 따르며, 초 단위 카운트다운은 실제 경과 시간을 사용한다. 숨김·pause에서 정지한 pump는 재개 시 현재 주기로 다시 시작한다. 팩 1–3과 5/6의 pump는 각각의 기존 주기를 유지한다.

### 4.4 검은방 4 오프라인 서버(로컬 응답)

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

### 4.5 검은방 3 오프라인 서버(로컬 응답)

2026-10-13 사용자 결정(ROP3-D1)에 따라 팩 3의 순위·캐시 구매·SMS 동의·설문도 서버 없이 운영한다. 원본에는 오프라인 답이 없으므로 아래 로컬 응답은 승인된 편차이며, [src/packs/rop3/ui/offline-service.js](../src/packs/rop3/ui/offline-service.js)와 패킷층 [src/packs/rop3/core/net-packet-codec.js](../src/packs/rop3/core/net-packet-codec.js)에 둔다. 모든 응답은 요청이 끝난 뒤 별도 틱에 전달하고, 성공한 원본 서버 답이 주는 것 이상은 절대 지급하지 않는다.

| 서버 종류(`Network_Connect`) | 로컬 응답 |
|---|---|
| 0 — 순위 | 이 브라우저의 플레이어(휴대폰 하나)가 게시판의 유일한 참가자다. 플레이 증거(종합: 완료율>0 또는 클리어 수>0, 타임어택: 랭크 기록 있음)가 있는 제출 중 마지막 1건만 보관하고, 응답은 원본 decoding이 채우는 자리 그대로 본인 순위(보관된 제출이면 1, 아니면 0)와 목록 1행을 준다. 가상 참가자·순위·점수를 만들지 않는다. 이 브라우저에 플레이 기록이 없으면 본인 순위 줄도 그리지 않는다. |
| 1 — 캐시 구매 | 즉시 성공한다(`MTX_Result_CB @0x7f9d4`의 완료값 0). 지급은 원본 체인 `setCashSwitch(sel,1)` 뒤 원본 자체 저장 경로 `saveType(1)`(캐시+아이템 기록)으로만 남긴다. 50초 시간 초과(상태 2) 뒤에 늦게 온 구매 성공도 원본 `MTX_Result_CB`처럼 적용한다. 지급하고 저장한 뒤 상태 12로 간다. 그때 프런트 화면이 이미 닫혀 있으면 지급과 저장만 하고 NetMenu는 다시 열지 않는다(원본은 실행 중인 화면 위에 NetMenu를 다시 띄운다). |
| 4 — SMS 동의 | 원본 파서가 받는 동의 바이트 2를 돌려준다. 21/22 상태는 플레이어 본인의 `smsAccept` 값으로 정해진다. |
| 5 — 설문 | GET_SERVER_DATE의 성공 응답으로 이 브라우저의 현재 연·월을 준다. 원본 setOpenSurvey는 2010.6–2011.9 밖의 날짜를 답 5(열린 설문 없음)로 바꾸므로 설문 문항은 열리지 않고, 설문 메뉴는 원본의 기간 종료 문구를 보인다. 문항이나 답을 지어내지 않는다. |

게임데이터관리(옵션 5행, DSP 업로드·다운로드)는 `Network_Connect` 서버가 아닌 별도 DSP 라이브러리다. D1의 로컬 응답 대상이 아니며, 원본 오프라인과 같이 응답 없이 50초 뒤 `checkConnTime`이 상태 43(접속이 원활하지 않습니다)으로 보낸다. 데이터를 지우거나 게임을 종료하지 않는다.

알 수 없는 서버 종류는 이름을 포함한 오류를 던진다. 이 정책은 팩 3에만 적용한다.

## 5. 문서 유지 기준

문서 허브는 [docs/README.md](README.md)를 정본으로 한다. 검증된 변경만 작업 단위로 `master`에 정상 푸시한다. 다른 작업의 변경을 포함하거나 강제 푸시하지 않는다. 작품별 감사 현황은 [ROP1](rop1-cleanroom-audit.md)·[ROP2](rop2-cleanroom-audit.md)·[ROP3](rop3-cleanroom-audit.md)·[ROP4](rop4-cleanroom-audit.md)·[ROP5](rop5-cleanroom-audit.md)·[ROP6](rop6-cleanroom-audit.md)에서 관리하고, 별도 실행 일지·중복 검사 목록을 만들지 않는다.

2026-11-25 기준 분리: 팩 1 클린룸 감사의 원본 버그 개선 대상은 **실제 동작·UX 결함**(진행 불가, 크래시, 범위 밖 메모리·터치, 입력·타이머·충돌·렌더·저장·오디오 오동작 등)으로 한정한다. 원작 대사·문구의 띄어쓰기·맞춤법 교정은 감사 결함 및 종료 조건에서 분리한다. 승인된 차이는 작품별 별도 목록([ROP1](rop1-original-bug-fixes.md)·[ROP2](rop2-original-bug-fixes.md)·[ROP3](rop3-original-bug-fixes.md)·[ROP4](rop4-original-bug-fixes.md))에 기록한다.

QA·검증 절차와 판정 기준의 정본은 [QA·검증](QA_AND_VERIFICATION.md)이다.
