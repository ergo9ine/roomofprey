# 전 6팩 총람 (6-Pack Encyclopedia)

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

> **기준 커밋**: `d47a9d04c` (`wave-4-done`) · **상태**: Wave 0–4 모듈 전환 완료 · 전 팩이 `src/entry.js` → `src/packs/ropN/{descriptor.js,index.js}` + 팩별 `host/` 레인 대칭 구조
> **Wave 4 당시 규모**: `src/` 675파일 / 432,551줄, 팩 디렉터리 합계 548파일, `host/` 레인 합계 78파일

이 문서는 여섯 팩의 정본 인코딩이다. 해상도·방향·데이터 베이스·오디오 버스는 각 팩 `descriptor.js`에서, 자산 파일/바이트 수는 배포 자산 트리 실측에서, 모듈·레인 수는 디스크 파일 수에서, PatchPolicy 수는 각 팩 `core/patches/policy.js` 카탈로그에서 확인했다. 구조의 일반 원리는 [아키텍처 설계서](ARCHITECTURE.md)를 참조한다.

## 1. 6팩 마스터 비교표

| ID | 작품명 | 진입 URL | 해상도/방향 | VM/UI 패밀리 | 자산 파일/바이트 | `src/packs/ropN/` 모듈 수 | Host 레인 수 | PatchPolicy ID 수 | 오프라인 정책 |
|---:|---|---|---|---|---|---:|---:|---:|---|
| 1 | 검은방 | `?game=1` | 240×400 세로 (`portrait`) | EventMgr VM 조합 코어 + 공용 도메인 렌더/UI | `assets/` 719파일 / 7,910,140 B | 27 | 19 | 403 사이트 (`ROP1-B01..B410`) | 로컬 전용, 클라우드 세이브 영구 보류(미배선) |
| 2 | 검은방 2 | `?game=2` | 240×400 세로 (`portrait`) | EventMgr VM 조합 코어 + 팩별 렌더/UI | `assets2/` 1,358파일 / 11,703,521 B | 85 | 15 | 26 (`ROP2-B01..B26`) | 로컬 저장 기본값(`storageMode: 'local'`) |
| 3 | 검은방 3 | `?game=3` | 240×400 세로 (`portrait`) | EventMgr VM 조합 코어 + 팩별 렌더/UI | `assets3/` 1,712파일 / 15,123,785 B | 98 | 16 | 36 (`ROP3-B01..B35` + `ROP3-D1`) | `ROP3-D1` 로컬 오프라인 서비스(종류 0·1·4·5) |
| 4 | 검은방 4 | `?game=4` | 400×240 가로 (`landscape`) | EventMgr VM 조합 코어 + 프레임 호스트 | `assets4/` 2,056파일 / 45,690,331 B | 165 | 12 | 46 (`ROP4-B01..B44` + `ROP4-D01..D02`) | `ROP4-D01` 로컬 응답(종류 0·1·2·4·5·6·20·21) |
| 5 | 회색도시 | `?game=5` | 960×640 가로 (`landscape`) | cflScript + `FormTree`/`TreePainter` + FTT | `assets5/` 6,004파일 / 419,390,288 B | 59 | 5 | 22 (`ROP5-B01..B22`) | 로컬 NetCB 스텁 정책 50개 콜백(`core/net.js`) |
| 6 | 회색도시 2 | `?game=6` | 1280×768 가로 (`landscape`) | cflScript + `FormTree`/`TreePainter` + FTT/SLM | `assets6/` 14,979파일 / 1,166,268,462 B | 133 | 14 | 24 (`ROP6-B01..B24`) | 로컬 오프라인 서버 재현(`core/offline-server.js`) |

범례:

- 진입 URL은 모두 `src/entry.js`가 해석한다. `?game=`이 없거나 비정규이면 선택 화면, `?game=7..99`이면 준비 중 화면이다.
- 모듈 수는 `src/packs/ropN/` 아래 `*.js` 총수(루트 2(`descriptor.js`·`index.js`) 포함)이며, Host 레인 수는 그중 `host/` 직속 파일 수다.
- PatchPolicy ID 수는 팩별 `policy.js` 카탈로그 기준이다. 팩 1은 범위 `B01..B410`에 숫자 간격이 있어 ID 번호 수(410)와 카탈로그 사이트 수(403)가 다르다.

## 2. 팩별 프로필

### Pack 1 — 검은방

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop1/index.js`의 `bootPack1()` / `ROP1_DESCRIPTOR`·`ROP1_PLUGIN` |
| 논리 해상도 | 240×400 세로 (`AndroidManifest.xml` screenOrientation=1) |
| 데이터 베이스 | `assets/` (719파일, 7,910,140 B) |
| 오디오 버스 | `bgm`, `sfx` |
| 저장 네임스페이스 | `roomofprey.` (`roomofprey.profile`, `roomofprey.save.`) |

- **네이티브 출처.** 시나리오 소스는 `mf-single`이고, 부트 파일은 `manifest.json`·`sprites.json`·`maps.json`·`font.json`·`catalogs.json`·`linked-text.json`이다(`src/game/registry.js`의 `ROP1_PACK`). 스프라이트 문법은 `rop1`, 폰트 팩은 `rft`, 카탈로그 배치는 `rop1-rdi`다. 오디오는 `snd/_S_BG_`·`snd/_S_EFF_` 접두에 2자리 패딩과 `.ogg` 확장자를 쓴다. 엔딩은 18개, 미니게임은 월·증기·슬라이드·석판·자물쇠 A/B/C 7슬롯이다.
- **디렉터리와 Host 레인(19).** `src/packs/rop1/`는 루트 2(`descriptor.js`·`index.js`) + `host/` 19 + `core/` 6(전부 `core/patches/`) = 27파일이다. 팩 1 도메인 본체는 공용 모듈(`src/game/vm.js`의 `GameSession`, `src/render/`, `src/resources/`, `src/ui/`, `src/minigames/`, `src/storage/saves.js`)이 함께 맡는다.
  `host/audio.js` · `host/boot.js` · `host/choice-terminal.js` · `host/chrome-frame.js` · `host/dialogue-reveal.js` · `host/frame-loop.js` · `host/input-router.js` · `host/keyboard-router.js` · `host/menus-secondary.js` · `host/minigames.js` · `host/minimap-hud.js` · `host/options-saves.js` · `host/room-paint.js` · `host/session-actions.js` · `host/session.js` · `host/stack.js` · `host/state.js` · `host/title-front.js` · `host/world-input.js`
- **렌더·오디오·저장·UI.** Wave 4에 구 `src/app.js`에서 추출된 레인(`options-saves`의 옵션/세이브/퀵세이브/타이머 등)이 VM·렌더·입력 레인과 공용 런타임 위에서 돈다. 팩 1 선택 시 `patchMode`를 해석해 `setActivePatchPolicy()`로 적용한 뒤 `bootPack1({ search, patchMode })`를 호출한다. 저장은 로컬 웹 저장소 전송 계약(`roomofprey.`)을 유지한다.
- **PatchPolicy와 오프라인.** `src/packs/rop1/core/patches/policy.js`는 얇은 계약(`DEFAULT_PATCH_POLICY`/`STRICT_ORIGINAL_POLICY`)이고, 오버레이는 같은 폴더의 `dialogue-overlay.js`·`catalog-overlay.js`·`help-overlay.js`·`script-overlay.js`·`index.js`가 맡는다. `ROP1-B01..B410` 카탈로그 사이트 403개가 100% 게이팅된다. 클라우드 세이브는 영구 보류다(§3).
- **감사·원장.** [rop1 클린룸 감사](rop1-cleanroom-audit.md) · [rop1 원본 버그 후보](rop1-original-bug-candidates.md) · [rop1 원본 버그 수정](rop1-original-bug-fixes.md) · [rop1 실동선 패리티 감사](rop1-live-parity-audit.md)

### Pack 2 — 검은방 2

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop2/index.js`의 `bootPack2()` / `ROP2_DESCRIPTOR`·`ROP2_PLUGIN` |
| 논리 해상도 | 240×400 세로 (`AndroidManifest.xml` screenOrientation=1) |
| 데이터 베이스 | `assets2/` (1,358파일, 11,703,521 B) |
| 오디오 버스 | `bgm`, `sfx` |
| 저장 네임스페이스 | `roomofprey2.` |

- **네이티브 출처.** 시나리오 소스는 `mf-plus-ms`, 부트 파일은 `manifest.json`·`maps.json`·`sprites.json`·`font.json`이다. 스프라이트 문법은 `rop2-sps`, 폰트 팩은 `hnf`, 카탈로그 배치는 `rop2-di`다. 엔딩은 30개(4바이트 LSB 뱅크)이고, 미니게임은 밸런스·아날로그·퍼즐·디지·클록·타이밍 계열 10슬롯(최대 ID 9)이며 Ana/Digi 정답은 이벤트 비트 50이 생성한다. 챕터 타이머는 분 단위로 무장해 만료 시 이벤트 비트 44와 조건 청크 13을 발화한다.
- **디렉터리와 Host 레인(15).** 루트 2 + `core/` 27 + `host/` 15 + `render/` 20 + `resources/` 3 + `ui/` 18 = 85파일이다.
  `host/boot.js` · `host/frame-loop.js` · `host/input-router.js` · `host/inspect-console.js` · `host/menus.js` · `host/minigames.js` · `host/options.js` · `host/quick-menu.js` · `host/run-lifecycle.js` · `host/save-flows.js` · `host/session-bridge.js` · `host/session.js` · `host/stack.js` · `host/state.js` · `host/world-input.js`
- **렌더·오디오·저장·UI.** `core/vm.js`가 EventMgr 조합 코어 위에 오피코드 너비(`core/opcode.js`)와 시나리오(`core/scenario.js`)를 얹고, `render/`가 방·제목·선택·텍스트박스 등을, `ui/`가 메뉴·퀵메뉴·네트 관리를 맡는다. 런처 `bootPack2()`는 기본 저장 방식을 `storageMode: 'local'`로 지정한다. 네이티브 세이브 레코드 3종(`at` 508B·`ia` 25B·`sob` 12B)은 `core/saves.js`가 순수 코덱으로 직렬화한다(브라우저 사본은 평문 레이아웃을 유지한다).
- **PatchPolicy와 오프라인.** `src/packs/rop2/core/patches/policy.js`의 `ROP2_APPROVED_PATCHES`가 `ROP2-B01..B26` 26규칙을 선언한다. 저장 실패를 성공으로 거짓 표시하지 않는 등의 거동 보정이 `patched` 기본값 아래에서 발화하고, `strict-original`은 원본 ARM32 거동을 재현한다.
- **감사·원장.** [rop2 클린룸 감사](rop2-cleanroom-audit.md) · [rop2 원본 버그 후보](rop2-original-bug-candidates.md) · [rop2 원본 버그 수정](rop2-original-bug-fixes.md) · [rop2 실동선 패리티 감사](rop2-live-parity-audit.md)

### Pack 3 — 검은방 3 (Room of Prey 3)

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop3/index.js`의 `bootPack3()` / `ROP3_DESCRIPTOR`·`ROP3_PLUGIN` |
| 논리 해상도 | 240×400 세로 (`AndroidManifest.xml` screenOrientation=1) |
| 데이터 베이스 | `assets3/` (1,712파일, 15,123,785 B) |
| 오디오 버스 | `bgm`, `sfx` |
| 저장 네임스페이스 | `roomofprey3.` (오프라인 랭킹 키 `rop3:offline:rankings:v1` 병용) |
| 문서 속성 | `html[data-pack]`을 생략한다(`setDataPack: false`) |

- **네이티브 출처.** 시나리오 소스는 `mf-plus-ms7`이다. SCR 프레이밍은 7바이트 헤더 `[wCond][wFunc][d2][room][music][b5][b6]`이며(팩 2는 8바이트), 헤더 3바이트 `room`이 소유 방을, 4바이트 `music`이 BGM ID를 운반한다. 부트 파일은 `manifest.json`·`maps.json`·`font.json`이고, 스프라이트 문법은 `rop3-sps3`, 폰트 팩은 `hnf`, 카탈로그는 제로 패딩 `d/DI_%02d` 그룹(`rop3-di02`)이다. 오디오는 `snd/S_BG_`·`snd/S_EFF_` + 2자리 패딩 + `.ogg`다. 엔딩은 30개, 미니게임은 룰·퍼즐·`grasp`·`release`·`press`·`digi`·`light`·`calendar`·`ana` 계열 16슬롯이다.
- **Room과 Scene 키잉.** 실행 단위는 방이 아니라 **씬(scene-keyed rooms)** 이다: 여러 씬이 하나의 방을 공유하고, `src/packs/rop3/core/scenario.js`의 `loadRoP3Scenario()`가 `mf/FILE_M_%02d` 방 코어와 `ms/SCR_M_%02d` 씬 스크립트 뱅크를 `header.room`(SCR[3])으로 조인해 `byRoom`·`byScene` 맵을 만든다. 맵 파일 인덱스는 씬 ID가 아니라 방 바이트로 키잉한다(`core/vm.js`의 `Map_getMapFileIdx` 주석 — "never by the scene id"). 렌더는 방 단위(`render/room.js`, `host/room-paint.js`)로, 입력 게이트는 방 유휴(room-idle) 단위로 돈다.
- **디렉터리와 Host 레인(16).** 루트 2 + `core/` 30 + `host/` 16 + `render/` 35 + `resources/` 5 + `ui/` 9 = 97파일이다. 방 설명자는 `resources/hud-descriptor.js`에서 온 HUD 기술자(`ROP3_HUD_DESCRIPTOR`)를 재노출한다.
  `host/art-saves.js` · `host/boot.js` · `host/collection-front.js` · `host/frame-loop.js` · `host/input-router.js` · `host/menus-shell.js` · `host/minigames.js` · `host/notebook.js` · `host/quick-menu.js` · `host/room-paint.js` · `host/run-lifecycle.js` · `host/session-bridge.js` · `host/session.js` · `host/stack.js` · `host/state.js` · `host/world-input.js`
- **렌더·오디오·저장·UI.** `render/` 35파일이 방·전투·수집·크레딧·노트북·HUD·선택 바 등을 그리고, `core/audio-policy.js`가 씬 헤더 음악 바이트를 BGM으로 해석한다. 퀵메뉴·노트북·컬렉션 프론트는 전용 호스트 레인이 맡는다.
- **패치와 오프라인 서비스.** `src/packs/rop3/core/patches/policy.js`에 `ROP3-B01..B35`와 오프라인 결정 `ROP3-D1`을 등록했다. `patched`에서 랭킹과 설문 제출, 상점 구매, SMS 동의, 날짜 요청은 브라우저 안에서 처리한다. 구매 결과는 저장에 성공해야 반영된다. `strict-original`은 해당 요청에 원본의 실패 화면을 표시한다. 어느 모드도 외부 서버를 호출하지 않는다.
- **감사·원장.** [rop3 클린룸 감사](rop3-cleanroom-audit.md) · [rop3 원본 버그 후보](rop3-original-bug-candidates.md) · [rop3 원본 버그 수정](rop3-original-bug-fixes.md) · [rop3 실동선 패리티 감사](rop3-live-parity-audit.md)

### Pack 4 — 검은방 4 (Room of Prey 4)

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop4/index.js`의 `bootPack4()` / `ROP4_DESCRIPTOR`·`ROP4_PLUGIN` |
| 논리 해상도 | 400×240 가로 (`landscape`, screenOrientation=0) |
| 데이터 베이스 | `assets4/` (2,056파일, 45,690,331 B) |
| 오디오 버스 | `bgm`, `sfx` |
| 저장 네임스페이스 | `roomofprey4.` |

- **네이티브 출처.** 시나리오 소스는 `rop4-scene-merged`다: 하나의 Band-B 에셋이 씬 전체를 담고(오프셋 7 이후 cond/func/text 뱅크), 팩 2·3의 mf/ms 분리가 병합돼 있다. 부트 파일은 `content.json`·`textbanks.json`·`audio.json`이다. 스프라이트 문법은 정수 에셋 ID 기반 `rop4-container`(컨테이너 코덱), 폰트 팩은 `efont`, 카탈로그는 `rop4-csv`다. 오디오는 단일 연속 밴드(기준 1596, BGM 최대 21, SFX 기준 1618, 총 87트랙, `.ogg`)다. 엔딩은 40개(11바이트 2비트 MSB 레코드), 미니게임은 블록 퍼즐·문 블록·키패드·자물쇠·현미경·싱크로 11인덱스이며, QTE(op38)와 배틀(op59/60)은 미니게임 슬롯과 별개 시스템이다.
- **디렉터리 구성.** 루트 2개, `core/` 58개, `host/` 12개, `render/` 35개, `resources/` 7개, `ui/` 51개로 총 165개 파일이다. `ui/frames/` 하위에 제목·인벤토리·컬렉션·옵션 등 화면 프레임이 들어 있다.
  `host/audio-bridge.js` · `host/boot.js` · `host/frontend-bridge.js` · `host/geometry.js` · `host/hud-controller.js` · `host/input-bridge.js` · `host/session.js` · `host/storage-bridge.js` · `host/surfaces.js`
- **렌더·오디오·저장·UI와 fps 속도 옵션.** `ui/framehost.js`의 `optionSetting()`이 옵션 바이트 7을 fps로 해석한다: 표 `[15, 20, 30, 40, 50]`(범위 밖은 30), 시작 프로파일 기본값 30fps이며 `SetMaxFPS` 요청으로 루프를 재동작한다. 프레임 주기는 `trunc(1000 / fps)`(30fps면 33ms)로 환산된다. `core/qte.js`와 `ui/qtehost.js`가 QTE를, `core/battle.js`와 `ui/battlehost.js`가 배틀을 맡는다.
- **PatchPolicy와 오프라인.** `src/packs/rop4/core/patches/policy.js`의 `ROP4_PATCH_CATALOG`는 `ROP4-B01..B44`와 `ROP4-D01`(Network_Connect 전 종류 로컬 응답)·`ROP4-D02`(번들 에피소드 패치 상태 50 완료 리맵)를 선언한다. `ui/offline-service.js`의 `ROP4_OFFLINE_POLICY`는 종류 0·1 랭킹(로컬 기록)·2 구매·4 타이틀 동의·5 에피소드 버전·6 쿠폰·20 타이틀 공통·21 공통 후속을 원본 결과 경로로 답한다.
- **[엔딩과 수집 기록](rop4-live-parity-audit.md#특전과-수집-기록)**. PC와 터치에서 각각 빈 저장으로 시작해 한 프로필에 엔딩 40개, 미션 24개, 프로필 80개, 키워드 200개를 모아 달성률 100%를 확인했다.
- **[기존 저장 호환성](rop4-live-parity-audit.md#부-번호를-저장하지-않은-기존-슬롯)**. 부 번호가 없는 예전 저장은 목록에 1부로 표시된다. 새로 2부나 3부를 시작해 저장하면 각 슬롯의 부 번호가 유지된다.
- [클린룸 감사](rop4-cleanroom-audit.md) · [원본 버그 후보](rop4-original-bug-candidates.md) · [원본 버그 보정](rop4-original-bug-fixes.md) · [포팅 결함과 수정 확인](rop4-live-parity-audit.md#포팅-결함과-수정-확인)

### Pack 5 — 회색도시 (Gray City 1)

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop5/index.js`의 `bootPack5()` / `ROP5_DESCRIPTOR`·`ROP5_PLUGIN` (`productSlug: 'gray-city-1'`) |
| 논리 해상도 | 960×640 가로 (`landscape`) |
| 데이터 베이스 | `assets5/` (6,004파일, 419,390,288 B) |
| 오디오 버스 | `bgm`, `sfx`, `voice` |
| 저장 네임스페이스 | `roomofprey5.` (런처 기본값 IndexedDB `roomofprey5-saves` / 스토어 `kv`) |

- **네이티브 출처.** `cflScript` 패밀리 첫 팩으로, 팩 1–4의 EventMgr VM과 별개다. 컨테이너는 `ftt` 계열 프리미티브와 어댑터가 맡고, 스크립트 실행은 팩 전용 `core/vm.js`와 `core/script.js`가 맡는다. 음성 버스(`voice`)가 설명자에 포함되는 첫 팩이다.
- **디렉터리와 Host 레인(5).** 루트 2 + `core/` 23 + `host/` 5 + `render/` 11 + `resources/` 2 + `ui/` 16 = 59파일이다. 호스트가 얇은 대신 상태와 렌더가 `core/`·`ui/`·`render/`로 나뉜다.
  `host/audio-bridge.js` · `host/boot.js` · `host/input-bridge.js` · `host/session.js` · `host/title-router.js`
- **렌더·오디오·저장·UI.** 유지형 `FormTree`(`ui/form-tree.js`의 `createRop5FormTree()`)와 `TreePainter`(`render/tree-painter.js`의 `createRop5TreePainter()`)가 파싱된 폼 트리를 프레임마다 재구축하지 않고 수화·더티만 갱신해 그린다. 공용 `ui-stack/`(폼 스택·프리페치 게이트·텍스트 레이아웃)과 `cfl-draw` 프리미티브 위에 선다. 세이브 코덱(`core/save.js`)은 네이티브 3파일 레인(SfA 인라인 슬롯·SfB 챕터별·SfDg 챕터)을 순수 코덱으로 옮기고, 런처 `bootPack5()`가 IndexedDB 저장소(`storageMode: 'idb'`, DB `roomofprey5-saves`, 스토어 `kv`)를 기본값으로 삼는다.
- **PatchPolicy와 오프라인.** `src/packs/rop5/core/patches/policy.js`의 `ROP5_PATCH_CATALOG`가 `ROP5-B01..B22` 22규칙을 선언한다. 오프라인 정책은 `core/net.js`의 순수 정책 테이블로, 50개 `NetCB_*` 콜백 전량을 로컬 데이터로 답하고(초기화 성공, 구매·소유권 소유로, 챕터 개방), 열거되지 않은 콜백은 이름과 함께 던져 침묵 성공을 만들지 않는다.
- **감사·원장.** [rop5 클린룸 감사](rop5-cleanroom-audit.md) · [rop5 원본 버그 후보](rop5-original-bug-candidates.md) · [rop5 원본 버그 수정](rop5-original-bug-fixes.md) · [팩 5 포팅 결함 18건과 화면 비교 수정](rop5-port-fixes.md) · [rop5 실동선 패리티 감사](rop5-live-parity-audit.md)

### Pack 6 — 회색도시 2 (Gray City 2)

| 항목 | 내용 |
|---|---|
| 진입 | `src/packs/rop6/index.js`의 `bootPack6()` / `ROP6_DESCRIPTOR`·`ROP6_PLUGIN` (`productSlug: 'gray-city-2'`) |
| 논리 해상도 | 1280×768 가로 (`landscape`, screenOrientation=0) |
| 데이터 베이스 | `assets6/` (배너 6개 포함 14,979파일, 1,166,268,462 B) |
| 오디오 버스 | `bgm`, `sfx`, `voice` |
| 저장 네임스페이스 | `roomofprey6.` (극장 상태 키 `rop6.theater.dat.v1` 병용) |

- **네이티브 출처.** `cflScript` 패밀리의 두 번째 팩으로, `libmyst2` 계열이다. 자산은 `ftt` 컨테이너와 SLM 인덱스/레코드 위에서 전송되고, 무거운 디코드는 전용 워커(`resources/decode-worker.js`, 클라이언트 `resources/decode-client.js`·코어 `resources/decode-core.js`)가 맡는다. 빌드는 얇은 부트 매니페스트(`resources/slim-manifest.js`가 읽는 축소 투영)를 함께 만든다.
- **디렉터리와 Host 레인(14).** 루트 2 + `core/` 24 + `host/` 24 + `render/` 36 + `resources/` 7 + `ui/` 40 = 133파일이다. `host/`에는 아래 14개 진입 모듈과 `boot-*.js`로 분리한 보조 모듈 10개가 있다.
  `host/assets-prefetch.js` · `host/boot.js` · `host/frame-input.js` · `host/hub-menus.js` · `host/ingame-menus.js` · `host/minigames.js` · `host/overlays.js` · `host/play-session.js` · `host/session-boot.js` · `host/stack.js` · `host/state.js` · `host/talent-qte.js` · `host/theater.js` · `host/tools-transfer.js`
- **렌더·오디오·저장·UI.** 유지형 `FormTree`(`ui/form-tree.js`)와 `TreePainter`(`render/tree-painter.js`)가 파싱 폼당 트리를 재사용하고 앵커 기하를 프레임마다 다시 만들지 않는다. `host/assets-prefetch.js`는 폰트·폼 블롭·info 프리페치, SLM 인덱스/레코드, 스프라이트·초상화 캐시를 소유하며 모든 비동기 로드를 공용 `createAsyncFormPrefetchGate()`(플랫폼 `prefetch-gate.js`)로 병합한다. 극장(Theater)은 `host/theater.js`와 `core/theater-{state,server,bundle,play}.js`가, 재능(Talent)과 QTE는 `host/talent-qte.js`가 맡는다: Talent는 거짓말 탐지 심문(폼 23, 하트비트와 5단계 게이지), QTE는 타이밍 판정과 단일 손가락 엣지 스트림으로 나뉜다(`core/minigames/talent.js`·`core/minigames/qte.js`·`ui/talent-screen.js`).
- **PatchPolicy와 오프라인.** `src/packs/rop6/core/patches/policy.js`의 `ROP6_PATCH_CATALOG`가 `ROP6-B01..B24` 24규칙을 선언한다. 오프라인 서버는 `core/offline-server.js`가 브리지 내장 HTTP 서버를 순수 상태 기계로 재현한다(원본 게임 서버는 종료됐고, 게스트가 보는 모든 서버 답변은 이 코드에서 나온다). 오디오 기본값은 공용 런타임 포트 `media`가 맡는다.
- **감사·원장.** [rop6 클린룸 감사](rop6-cleanroom-audit.md) · [rop6 원본 버그 후보](rop6-original-bug-candidates.md) · [rop6 원본 버그 수정](rop6-original-bug-fixes.md) · [rop6 포팅 결함 11건과 엔딩 검증](rop6-port-fixes.md) · [rop6 실동선 패리티 감사](rop6-live-parity-audit.md)

## 3. 잘린 컨텐츠와 영구 보류 클라우드 세이브

- [잘린 게임 컨텐츠 카탈로그](CUT_CONTENT_CATALOG.md) — 팩 1–6의 미사용·잘린 인게임 컨텐츠 목록이다. 삭제 대상이 아니라 보존 대상이며, 빌드 필터가 배포에서 제외하더라도 원본 트리에는 남는다.
- [ROP1 계정 세이브](ROP1_CLOUD_SAVES.md) — `src/storage/cloud-saves.js`와 `server/*` 독립 모듈의 구조와 **영구 보류(제품 런타임 미배선)** 경계를 기록한다. 전 팩의 기본 저장은 로컬이며, 팩 5만 런처 기본값으로 IndexedDB를 쓴다.
