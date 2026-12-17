# 검은방 1~6편(Pack Selector + RoP 1~6) 전수 실동선·네이티브 정합성 감사 & 2차 독립 검증 종합 보고서

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

- **기준 커밋 (Repository Commit)**: `a051a8fdd` (`master`, **Docs-Only Audit Phase** — `src/`·`tests/` 무수정)
- **감사 대상 URL**: `http://127.0.0.1:4180/` (Pack Selector) + `?game=1..6` (순수 플레이어 모드, `?inspect=1` 및 내부 VM/라우터 강제 점프 훅 배제; `?patch=strict-original` / `?patchMode=strict-original` 교차 검증)
- **검수 뷰포트**: Desktop `1280x800`, Mobile Portrait `412x915` (Touch), Mobile Landscape `844x390` (Touch)
- **감사 수행 체계**: 1차 전수 라이브 감사(`fa-p1..6-audit`) → **2차 독립 적대적 검증(`fa-p1..6-v2`)** (전 캡처 PNG `read_file` 육안 검수 + ARM32 바이너리 역어셈블/KB 대조 + 정적 스텁 Grep 전수 스캔)
- **작성일**: `2026-11-30`

---

## 1. 전수 검사 총괄 스코어보드 (Cross-Pack Executive Scoreboard)

### 1.1 네이티브 화면·폼 전수 분류 (291 Native Forms / Screens / Sub-Engines)

1차 감사에서 실동선 미도달(`NOT-TESTED`) 항목을 `REAL-NATIVE`에 섞어 과대 계상했던 오류를 2차 독립 검증에서 전량 분리·정정(및 Pack 1 `Minigame ID 6`·`GameOver Kind 0/3`, Pack 2 `Ending 1 GameOver`·`NetManage 5→7→8`, Pack 3 `Room 2`, Pack 4 `RouteSelect`, Pack 6 `Map 1`·`Theater 43..47, 50` 추가 실플레이 돌파)한 최종 집계이다.

| 팩 (Pack) | 보고서 (Report) | 네이티브 감사 단위 | 라이브 `REAL-NATIVE` | `CODE-ONLY` / `NOT-TESTED` *(실기 미도달)* | `DEGRADED` | `WIREFRAME-STUB` | `NOT-WIRED` | `SERVER-ONLY-DEAD` | 합계 정합 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Selector + Pack 1** (`검은방 1`) | [rop1-live-parity-audit.md](rop1-live-parity-audit.md) | 37 units | **30** *(81.1%)* | **2** *(Kind 2, Credits)* | **2** | **0** | **1** *(Cloud/Acct)* | **2** | `30+2+2+0+1+2 = 37` |
| **Pack 2** (`검은방 2`) | [rop2-live-parity-audit.md](rop2-live-parity-audit.md) | 40 classes/forms | **34** *(85.0%)* | **2** *(MiniGame 0..9, Credits)* | **2** | **0** | **0** | **2** | `34+2+2+0+0+2 = 40` |
| **Pack 3** (`검은방 3`) | [rop3-live-parity-audit.md](rop3-live-parity-audit.md) | 41 entries | **27** *(65.9%)* | **8** *(MiniGame 16종, Battle 등)* | **5** | **0** | **0** | **1** *(Net s20)* | `27+8+5+0+0+1 = 41` |
| **Pack 4** (`검은방 4`) | [rop4-live-parity-audit.md](rop4-live-parity-audit.md) | 31 frames + 10 sub | **17** *(41.5%: 15+2)* | **13** *(32.0%: 5+8, `P4-G00` 차단)* | **10** *(10+0)* | **0** | **1** *(Form 30)* | **0** | `17+13+10+0+1+0 = 41` |
| **Pack 5** (`회색도시 1`) | [rop5-live-parity-audit.md](rop5-live-parity-audit.md) | 76 native forms | **0** *(0.0%)* | **6** *(`REAL-NATIVE CODE-ONLY`, `P5-G01` 차단)* | **11** | **18** | **16** | **25** | `0+6+11+18+16+25 = 76` |
| **Pack 6** (`회색도시 2`) | [rop6-live-parity-audit.md](rop6-live-parity-audit.md) | 56 native forms | **0** *(0.0%)* | **16** *(gameplay-gated)* | **17** | **17** *(7 live + 10 unreached)* | **2** *(24, 42)* | **4** | `0+16+17+17+2+4 = 56` |
| **전 팩 합계 (Total)** | **7개 문서** | **291** | **108** *(37.1%)* | **47** *(16.2%: 미도달 `41` + P5 `6`)* | **47** *(16.2%)* | **35** *(12.0%)* | **20** *(6.9%)* | **34** *(11.7%)* | **`291 / 291` (100%)** |

> **핵심 양극화 발견**:
> - **RoP 1~3**은 네이티브 UI·스크립트·오디오 파싱이 높은 비율로 이식(`66%~85% REAL-NATIVE`)되어 있으나 실동선 깊숙한 지점(`Bag #acquire-layer` z-order, `strict-original` 라우팅, 텍스트 뱅크 누락, `<50ms` 키 유실, `OptSnd` BGM 소실)에 `P1` 결함이 남아 있다.
> - **RoP 4**는 표면 메뉴만 보면 완성도가 높아 보였으나, 2차 검증 결과 `New Game` 메모리 초기화 1건 누락(`P4-G00`: `colAni 0x38d`) 때문에 제1장 `소각로`부터 `22/25`개 초반 씬이 진행 불능인 `P0` 소프트락 상태가 드러났다.
> - **RoP 5·6**은 `0% REAL-NATIVE`: **RoP 5**는 `HIDDEN(0x8000)` 전량 스킵·와이어프레임 대체(`18`개)·미연결(`16`개)·EP.1 필드 카메라 소프트락(`P5-G01`)·타이틀 우회(`P5-G02`) 상태이며, **RoP 6**은 실아트 기반으로 진입했으나 팝업/종료/로드/`InGameMenu`/15클릭 Theater 잠금(`P6-G04`)·디버그 `TWIN_EDGE`·Theater 스텁(`43..56`) 등 전 24개 라이브 진입 폼이 모두 결함(`DEGRADED 17` + `WIREFRAME-STUB 7`)을 보유한다.

### 1.2 1차 vs 2차 결함 심각도·판정 정합표 (Pass-1 vs Pass-2 Defect Ledger)

| 팩 | 1차 보고 결함 | `[V2-CONFIRMED]` | `[V2-RECLASSIFIED]` | `[V2-REJECTED-NATIVE]` | `[V2-ADDED]` | 최종 활성 결함 (`P0 / P1 / P2 / P3`) | 미해결 `[OPEN]` 태그 | 2차 릴리즈 게이트 (Sign-Off) |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Selector + Pack 1** | 4 | 4 | 0 *(walkthrough 2건)* | 0 | 1 (`P1-G05`) | **5** (`0 / 2 / 1 / 2`) | **0** | **`CONDITIONAL PASS`** (`P1-G01, P1-G02` 수정 + E16 종단 확인 필요) |
| **Pack 2** | 4 | 2 | 1 (`P2-G02`: P1→P2) | 1 (`P2-G03`) | 0 | **3** (`0 / 1 / 2 / 0`) | **0** | **`CONDITIONAL PASS`** (`P2-G01` 수정 권고) |
| **Pack 3** | 2 | 2 | 0 *(walkthrough/native 2건)* | 0 | 1 (`P3-G03`) | **3** (`0 / 3 / 0 / 0`) | **0** | **`CONDITIONAL FAIL`** (`P3-G01..G03` P1 3건 수정 필수) |
| **Pack 4** | 8 | 5 | 2 (`P4-G06, G08`) | 1 (`P4-G07`) | 4 (`P4-G00,09,10,11`) | **11** (`1 / 5 / 4 / 1`) | **0** | **`FAIL — NO-SHIP`** (`P4-G00` P0 + `P1` 5건) |
| **Pack 5** | 25 | 24 | 1 (`P5-G15`) | 0 | 6 (`P5-G26..G31`) | **31** (`2 / 20 / 7 / 2`) | **0** | **`FAIL — NO-SHIP`** (`P5-G01, P5-G02` P0 + `P1` 20건) |
| **Pack 6** | 24 | 16 | 6 (`P6-G04,11,14,17,19,20`) | 2 (`P6-G05, G10`) | 3 (`P6-G25..G27`) | **25** (`0 / 11 / 12 / 2`) | **0** | **`FAIL / REMEDIATION REQUIRED`** (`P1` 11건) |
| **전체 합계** | **67** | **53** | **10** | **4** | **15** | **78** (**`3 P0 / 42 P1 / 26 P2 / 7 P3`**) | **0** | **Pack 3~6 차단 / Pack 1~2 조건부 통과** |

### 1.3 런타임 콘솔·네트워크 건전성 (Live Runtime Error Ledger)

- **`console.error` / `pageerror` / HTTP `>= 400`**: **Pack 1~6 전 구간(Desktop `1280x800`, Mobile `412x915` / `844x390`, `strict-original`) 모두 `0`건**.
- 단, 비차단 오디오 수명주기 `net::ERR_ABORTED` 2종만 확인됨: Pack 3 급속 화면 전환 시 `b547cbbe.ogg` 2회(직접 요청 `200 OK`), Pack 6 Title 종료 시 `s471.mp3` 세션당 1회(`P6-G23`).

---

## 2. 왜 이전 감사들이 명백한 결함을 놓쳤는가 (Systemic Root Causes)

사용자가 지적한 *"왜 여러 번 감사했는데도 완료하지 못했는가?"* 에 대한 코드·프로세스 기반의 직접적 원인 분석이다:

1. **비시각(Headless) · 내부 점프 훅 기반 검증의 맹점**
   - 기존 자동화/스위트는 `window` 내부 훅·라우터 직접 호출·`playEnterBlock` 등 **플레이어가 누를 수 없는 내부 진입점**으로 테스트했고, PNG 스크린샷을 직접 눈으로(`read_file`) 확인하지 않았다. 그 결과 부팅 직후 타이틀이 생략되고(`P5-G02`), 라우트맵·옵션·게임메뉴가 전부 검은 사각 와이어프레임으로 그려지거나(`P5-G03`), `QuickSave` Mode 0이 100% 검정 화면으로 암전(`P4-G02`)되어도 테스트는 `PASS`를 반환했다.
2. **메모리 초기화 불변식 누락을 단위 테스트 오답으로 고착 (`P4-G00`)**
   - Pack 4 `New Game` 시 `libroomofprey4.arm32` `FS_InitDGameData @0x8f8e8`는 `memset(gd+0x38d, 0xff, 0x1c3)`로 `colAni` 오브젝트를 모두 켜지만, 포트(`state.js:904-908`, `vm.js:3699`)는 `0x38d`를 누락했고 기존 회귀 테스트(`rop4-cases.mjs:560-569`)마저 잘못된 `[0,0,0,0,0]`을 정답으로 단언해 제1장 `소각로` 소프트락을 가렸다.
3. **`HIDDEN(0x8000)` 일괄 스킵 및 와이어프레임 스탠드인 장기 방치 (`Pack 5/6`)**
   - Pack 5는 `form-paint.js:284`가 `idWord & 0x8000`을 무조건 스킵해 69~113개 폼 스프라이트 전량을 지운 뒤 `fillRect`/`strokeRect` + 원시 심볼명(`RouteNode#`, `CategoryTab_0`, `HelpBtn`)을 그렸고, Pack 6도 `Shop`/`CashShop`/`Postbox`에 디버그 `TWIN_EDGE` `#7fb2d9` 청록 박스(`P6-G13`)와 `Theater 43..56` `"theater N"` 임시 문자열(`P6-G14, G27`)을 그대로 남긴 채 통과 처리했다.
4. **로컬 자산을 `SERVER-ONLY` / `NOT-WIRED`로 허위 분류하여 기능 봉쇄 (`P5-G05, G07`, `P4-G09`)**
   - Pack 5 `Form 3`(인벤토리, `@0x14b82c..@0x14b8b2`)과 `Form 48..52`(엑스트라, `@0x135b30` 로컬 `GameSwitch`)가 스테이징 자산·로컬 호출 경로가 있음에도 오프라인 스텁으로 막혔고(`form-map.js`), 반대로 Pack 4 `DSPMenu`(`framehost.js:221-249`)는 오프라인 서버 응답이 연결되지 않아 60초 입력 동결(`P4-G09`)을 유발했다.
5. **비동기 로드 레이스 & 이벤트 상태 비정합 (`P5-G08, G15`, `P6-G04`, `P4-G01`)**
   - `cutData === null`을 즉시 `done=true`로 종결해 오프닝 `10초` 칠흑 정지(`P5-G08`), 1회 클릭마다 1블롭만 fetch해 Theater 진입에 **15연속 클릭**을 요구(`P6-G04`), `op75` append-only 로그 재사용(`P4-G01`), `quickScroll` `8`프레임 vs `args[1]=200` 오독(`P5-G15`) 등 런타임 타이밍 결함이 다수 누락됐다.
6. **모달 계층 Z-Order · 모드별 오버레이 분기 누락 (`P1-G01`, `P6-G01..G03, G06..G09`)**
   - Pack 1 `#acquire-layer` vs `#native-menu-layer` 동일 `z-index: 10` 및 `inert` 누락(`P1-G01`), Pack 6 `MainMenu`에서의 `rop6PopupPaint` 누락(`P6-G01`), `In-Game Option` `exitMain` 반환값 폐기(`P6-G02`), `CommonPop` `(640,384)` 원점 누락(`P6-G03`) 등 클릭 경로가 모드별로 갈라지며 소프트락을 일으켰다.
7. **공통 호스트·텍스트·모바일 계약 파편화 (`P1-G02..05`, `P2-G01`, `P3-G01..03`, `P4-G03..06,10,11`, `P5-G11..13,16,23`, `P6-G15..22,25..27`)**
   - Pack 1의 `?patch=strict-original` 우회(`P1-G02`), `ui/strings.json` 누락 폰트 베이킹으로 한글 11음절 공백(`P4-G04`), `t/T_CASH`·`T_NET` 병합 누락(`P3-G01`), `38px` measure를 `14px` 토스트에 재사용(`P5-G16`) + `Math.floor` + `ctx.clip()`(`P5-G11`), `#status` / `#rop4-shell` / `canvas:focus-visible` 등 Pack 1 전용 CSS·셀렉터 방치, 모바일 세로 `412px` 극소 레터박스(`P5-G13`, `P6-G22`)가 전 팩에 걸쳐 누적됐다.

---

## 3. 재발 방지 상시 QA 가드레일 (Permanent Anti-Blind-Spot Rules)

이후 모든 수정 및 재검증(`Pass-3+`)에서는 아래 5대 게이트를 강제 적용한다:

1. **Zero Cheat / Pure Player E2E 원칙**: 실브라우저 QA는 `?inspect=1`, `window.__*` 내부 점프 훅 없이 **오직 클릭·드래그·키보드 입력**으로만 부팅→메인→1챕터 진행·저장·리로드→엔딩/서브메뉴를 통과해야 한다.
2. **All-Screenshot Visual Gate (`read_file` / 이미지 해시+OCR 검사)**: 모든 상태 전이 PNG를 직접 검사하고, **100% 단색 암전 프레임(예: `4,710 B` 전영역 흑색)**, **`strokeRect`+원시 영문 심볼명(`*Btn`, `*Node#`, `theater N`)**, **글자 공백/클리핑** 검출 시 즉시 `FAIL` 처리한다.
3. **ARM32 바이너리 대조 검증 의무화**: `NOT-WIRED`/`SERVER-ONLY`/`NATIVE-PARITY` 분류 시 반드시 `.cache/apk-kb/rop*/binaries/` 역어셈블 주소 근거를 첨부하며, 낡은 소스 주석만 보고 스텁·미구현 판정하지 않는다(이번 `P2-G03`, `P4-G00`, `P5-G05`, `P5-G07` 교훈).
4. **미도달 구간 `NOT-TESTED` 정직 표기**: 실플레이로 도달·렌더링 확인하지 않은 폼/미니게임/엔딩/크레딧은 정적 코드만 근거로 `REAL-NATIVE`에 합산하지 않고 `NOT-TESTED (CODE-ONLY)`로 분리한다.
5. **Cross-Pack 공통 계약 통합**: `?patch=strict-original` URL 계약, `#boot-loading`·`canvas:focus-visible`·모바일 반응형 셸, `#status` `role="status"` 갱신, `Escape` 복귀 및 `roomofprey.series.last` 기록을 전 팩 공통 호스트 불변식으로 통합한다.

---

## 4. 우선순위 기반 통합 수정 로드맵 (Prioritized Remediation Roadmap)

### Phase 1: `P0-Blocker` 진행 불가 치명 결함 즉시 해소 (`3`건 — Pack 4, Pack 5)
1. **Pack 4 `P4-G00`**: `src/packs/rop4/core/state.js:904-908` `ROP4_OBJ_LANE_DEFAULT_ON`에 `0x38d`(`colAni`) 추가(`FS_InitDGameData @0x8f8e8` 정합), `vm.js:3699` 및 `rop4-cases.mjs:560-569` 단언 교정 후 `소각로(Scene 1)` 실물 습득·분해·조합·탈출 검증.
2. **Pack 5 `P5-G01`**: `boot.js:5017-5029` `op89/90/91` 카메라 명령을 `field.js:380` `createRoP5FieldCamera`에 연결하고, `boot.js:7695-7778` 포인터 드래그 패닝을 구현해 EP.1 `block 2002` `uid 14`(`x=1183`) 진행 차단 해제.
3. **Pack 5 `P5-G02`**: `src/packs/rop5/index.js:814` 부팅 우회를 제거하고 `Form 53/54` (`cFormTitle_B`/`S`) 정식 타이틀 상태 머신 및 `RouteMap`↔`Intro` 복귀 동선 복원.

### Phase 2: `P1-Major` 핵심 UI·렌더·기능 파손 수정 (`42`건 — 팩별 병렬 트랙)
- **Track A — Pack 1 (`2`건) & Pack 2 (`1`건) & Pack 3 (`3`건)**:
  - **Pack 1**: `P1-G01` (`#acquire-layer` > `#secondary-menu-layer` > `#native-menu-layer` z-index 계층 및 `menuAcquireQueue.length > 0` `inert` 차단), `P1-G02` (`src/entry.js:64` / `src/app.js:73,10087` `?patch=strict-original` 단일 URL 계약 연결). *(이후 E16 `GameOver Kind 2` & `Credits` 종단 검증)*
  - **Pack 2**: `P2-G01` (`rop2Status` 정상 모드 `#status` 동기화 & 공용 `#boot-loading` 셀렉터 통합).
  - **Pack 3**: `P3-G01` (`content.json` 13개 전 텍스트 뱅크 `t/T_CASH`, `t/T_NET`, `t/T_SURVEY` 부트 하이드레이션 통합), `P3-G02` (`KeywordMenu` `ROP3-B28` 지연 릴리즈 디스패처 통합), `P3-G03` (`audio-policy.js:470-476` `ROP3-B25` 옵션 닫기 시 유효 BGM `bgm:0`/`bgm:1` 복원).
- **Track B — Pack 4 (`5`건)**:
  - `P4-G01` (`vm.js` 3슬롯 `iconImg4` + `ops[3..4]` `s16` Y 디코딩 + `waitOp===78` 게이트), `P4-G02` (`QuickSave::PostRender @0xc5b6c` 캔버스 프레임 승격·데드 `strokeRect` 제거), `P4-G03` (`headerOfMap`을 `scenario.scenes[mapId].header.entry` + 라이브 `[cGVar+6]` 조회로 교체), `P4-G04` (`rop4-font-cpu.py`에 `ui/strings.json` 포함해 `font-mx.json` `mode 1/3` 11글자 재베이크), `P4-G09` (`Option → DSPMenu` `ROP4-D01` 즉시 응답·취소 가능 전환).
- **Track C — Pack 5 (`20`건)**:
  - 코어 렌더/스텁 제거: `P5-G03` (라우터 폼 실스프라이트/`HIDDEN` 해제 테이블 복원 & 와이어프레임 `paintFrameButtons` 제거), `P5-G04` (`RouteMap` `chapterStatus` 챕터 잠금/인트로 경유 복원), `P5-G29` (`RouteMap` `HScrollBar` 드래그 스크롤), `P5-G07` (`Extra Form 48..52` 로컬 구현).
  - 인게임·내비·텍스트: `P5-G05` (`Form 3` 인벤토리 구현 & HUD `itemBut` 연결), `P5-G06` (`Form 35` 월드맵 `op77` 연결), `P5-G08` (`cutData === null` 대기 + `op74` `mono` 유지), `P5-G09` (`Form 22, 28, 29, 31, 34`), `P5-G10` (`RBB1`/`StoryBut` 체크포인트 재개), `P5-G11` (`Math.ceil` + `bold` 반영 및 수평 하드클립 해제), `P5-G12` & `P5-G27` (`Options Form 14` 게임플레이/사운드 `opt.vol`·푸시·팝업 정상화), `P5-G13` (모바일 세로 반응형), `P5-G14` (`Form 27` `CurBigGoalIdx`), `P5-G15` (`quickScroll` 네이티브 `8`프레임 교정), `P5-G16` (`14px` 전용 `measure` 분리), `P5-G17` (서브메뉴 `Escape`/무반응 버튼 정리), `P5-G26` (`ObserveBtn req 0x13` 정책 연결·중복 `uid 30` 제거), `P5-G28` (`Collection Form 12/15` 탭·해금 동기화), `P5-G30` (`Form 41`/`Form 72` 누락 요소 복원).
- **Track D — Pack 6 (`11`건)**:
  - 오버레이·모달 통합: `P6-G01` (`MainMenu`/`Episode`/`Play` 공통 `rop6Popup` 페인트+탭 파이프라인), `P6-G02` (`rop6HandleOverlayPopupClose` `{ exitMain: true }` 전달), `P6-G03` (`showRoP6Popup` 기본 중심 `(640,384)` 복원), `P6-G06` (`InGameMenu::Draw @0x1785b4` 자식+크롬 중첩), `P6-G07` (`Shop` 구매 확인 Form 3 `CommonPop` 통합), `P6-G09` (`BackLog Form 29` 딤 배경·닫기·하위 `EventTalk` 차단).
  - 내비·루프·Theater: `P6-G04` (`rop6TmEnsure` `Promise.all` 프리워밍으로 15클릭 잠금·1탭 드롭 제거), `P6-G08` (`shop-close` `target === 'theater'` 분기), `P6-G11` (`AccountLoadBtn` `account_portability_active_flag` 게이팅), `P6-G12` (빈 필드 클릭 시 `mapFirstScript 21000` 재발사 제거 & `Form 6` 수명주기 복원), `P6-G27` (`Theater 43..56` `theater.js` 플래그 연동·`Board`/`Other`/`Edit`/`Form 50` UI 복원).

### Phase 3: `P2-Minor` / `P3-Polish` 품질 마감 및 미도달 심화 재검증 (`33`건 + `NOT-TESTED` 47건)
- 잔여 `P2`(`26`건)·`P3`(`7`건) 일괄 정리: `#status`/`#*-shell`/`canvas:focus-visible` 공통 호스트 정리(`P1-G03, G05`, `P4-G05, G11`, `P5-G23`), Pack 6 `TWIN_EDGE` 제거 및 패널 텍스트/명도 정합(`P6-G13..G22, G25, G26`), `SelSaveSlotFrame Bottom Back`(`P4-G10`), `Redeem` 키보드(`P4-G06`), `Option` 미러 동기화(`P2-G04`), `QTE op189(88)`(`P5-G31`), 모바일 가로/세로 시인성(`P1-G04`, `P5-G13`, `P6-G22`).
- **Pass-3 심화 검증 목표**: `P4-G00`·`P5-G01` 해소 후 미도달 상태(`NOT-TESTED` 47항목)인 Pack 1 E16 `Credits`/`Kind 2`, Pack 2~3 `MiniGame` 전 슬롯, Pack 4 `Timeline`/`MiniMap`/`Battle`/`QTE`/6종 미니게임, Pack 5 `Inventory`/`WorldMap`/7종 미니게임/`Form 72`, Pack 6 심문·QTE·`InvenGame`·미니게임까지 순수 플레이어 실동선(Pass-3)으로 최종 검증한다.

---

### 전체 감사 보고서 바로가기
1. [Pack Selector + Pack 1 (`검은방 1`) 감사 보고서](rop1-live-parity-audit.md)
2. [Pack 2 (`검은방 2`) 감사 보고서](rop2-live-parity-audit.md)
3. [Pack 3 (`검은방 3`) 감사 보고서](rop3-live-parity-audit.md)
4. [Pack 4 (`검은방 4`) 감사 보고서](rop4-live-parity-audit.md)
5. [Pack 5 (`회색도시 1`) 감사 보고서](rop5-live-parity-audit.md)
6. [Pack 6 (`회색도시 2`) 감사 보고서](rop6-live-parity-audit.md)
