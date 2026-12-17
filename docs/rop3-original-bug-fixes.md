# ROP3 승인된 원본 동작 개선 (Pack 3 Patch Policy & 105-Candidate Disposition)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 3(`Pack 3`)에서 **선언적 패치 정책(`src/packs/rop3/core/patches/policy.js`)** 하에 원본 ARM32 APK(`roomofprey3_64bit_v6.apk` / `assets/guest/libroomofprey3.arm32`)와 다르게 처리하는 승인된 동작 개선(`ROP3-B01`..`ROP3-B32`, `D1`)과, 클린룸 감사에서 수집된 105개 `ORIGINAL-BUG` 후보 전체의 행동-전용(behavioral-only) 분류 판정(2026-11-25 76건 + 2026-11-26 3차 2건 + 2026-11-28 4차 27건)을 기록한다.

## 런타임 정책 (RoP3PatchPolicy)

- **모듈**: `src/packs/rop3/core/patches/policy.js` (`createRoP3PatchPolicy`, `DEFAULT_ROP3_PATCH_POLICY`, `STRICT_ROP3_PATCH_POLICY`, `getActiveRoP3PatchPolicy`, `setActiveRoP3PatchPolicy`, `resolveRoP3PatchPolicy`, `isRoP3PatchEnabled`, `fireRoP3Patch`, `ROP3_APPROVED_PATCHES`, `ROP3_BEHAVIORAL_PATCH_IDS`)
- **`strict-original` 모드**: 모든 `ROP3-B01`..`ROP3-B32` 패치를 비활성화하여 ARM32 ELF 원본 동작을 1:1 재현한다(`onPatchFired` 이벤트 0건). `tools/diff-harness/pack3_adapter.py` 차등 검증과 20개 골든 루트 0-byte 일치 회귀 테스트에서 사용한다. 브라우저 호스트에서도 `?game=3&patchMode=strict-original`로 활성화할 수 있다.
- **`patched` 모드 (브라우저 호스트 `src/packs/rop3/index.js` 기본값)**: 승인된 행동 결함 보정 `ROP3-B01`..`ROP3-B32` 및 `D1`(`ROP3-D1`)을 활성화하고, 각 보정이 발동할 때마다 `onPatchFired({ id, site, detail, channels, paths })` 구조화 텔레메트리를 발행한다(`tools/diff-harness/comparator.mjs` write-set 계약 준수).
- **2026-11-25 행동-전용(Behavioral-Only) 분류 기준**:
  - **승인 (`Approved ROP3-Bxx`)**: 콜드 부트 세이브 덮어쓰기 및 플레이타임/미션 오염, 널 역참조 크래시, 수동 저장 모달·실패 오표시, 효과음/BGM 제어 무력화, 타임라인 OOB 메모리 노출, 미니게임/메뉴 입력 먹통·소프트락, 앱 복귀 FPS 강제 덮어쓰기 등 실제 플레이·세이브 무결성을 훼손하는 행동 결함.
  - **원본 유지 (`keep-native`)**: 비치명적 시각·외곽선·알파·커서 잔류·단일 프레임 레이아웃 quirk, OS 벽시계 추종 특성, 특수 엔딩 손상 문자열 원문 해석, 단일 포인터/공유 키 래치 등 원작 패리티를 보존하는 비파괴적 특성.

---

## 플랫폼/오프라인 결정 (D1)

| ID | 조건 | 원본 동작 | 승인된 제품 동작 |
|---|---|---|---|
| D1 | 서버와 통신하는 화면: 랭킹, 유료 결제, SMS 동의, 설문의 날짜 요청 | 지금은 없는 서버에 접속하므로 응답을 받지 못하고 시간 초과·실패 경로로 간다 | `src/packs/rop3/ui/offline-service.js`의 로컬 오프라인 서비스가 성공 응답을 원본의 수신 경로로 넘긴다. 랭킹 보드는 이 브라우저의 기록만 보여 준다. 유료 결제는 성공하고 지급 내용은 원본 저장 경로로 저장된다. SMS 동의는 수락 응답을, 날짜 요청은 브라우저의 현재 연·월을 받는다. 응답을 받은 뒤의 화면·문구·상태·저장·전환은 원본과 같다 |

옵션의 게임데이터관리(DSP) 항목에는 빈 서비스 연결부만 있다. 기본으로 아무 응답도 하지 않으므로, 서버가 없을 때의 원본과 똑같이 시간 초과·실패 경로로 간다.

---

## 승인된 동작 개선 목록 (`ROP3-B01`..`ROP3-B32`)

| ID | 원본 후보 ID | 심각도 | 원본 위치 / 포트 구현 | 원본 동작 (`strict-original`) | 승인된 제품 동작 (`patched`) |
|---|---|---|---|---|---|
| `ROP3-B01` | `P3L3-01` | CRITICAL | `TimeLine_OnMsgOpen @0x54fb4`, `GameFrame_PlaytimePause @0x4fc94` / `src/packs/rop3/index.js` | 콜드 타이틀에서 `_bInGame == 0` 상태로 타임라인 진입 시 `Date.now() - 0`을 `_lPlayTime`에 합산해 `99:59:59` 고정, 미션 9 오해금, `rankTimeMs`·`compPercent` 오염 | `!rop3GameStarted` 상태에서는 `rop3PauseForTitleTimeline`이 플레이타임 합산 및 미션 9 해금을 수행하지 않는다 |
| `ROP3-B02` | `S07-19` | CRITICAL | `OptMainMenu_KeyPressed @0x59da0`, `SysMenu_select @0x56774` / `src/packs/rop3/index.js` | 인게임 진입 전 타이틀 환경설정에서 `'1'/'3'` 탭 전환으로 시스템 메뉴에 진입해 저장하기(행 1)를 누르면 기존 `roomofprey3.save.run`(`kg_h`/`dg_u`/`it_e`)이 미초기화 전역변수로 덮어써짐 | `!rop3GameStarted` 상태에서 타이틀 옵션의 `'1'/'3'` 탭 전환을 차단하고, 인게임 전 `SysMenu` 저장/재개 실행을 거부해 기존 세이브를 보호한다 |
| `ROP3-B03` | `S07-R2-09` | CRITICAL | `KeywordMenu_OnMsgOpen`, `CSV_getByte @0x6a6b8` / `src/packs/rop3/index.js` | 콜드 부팅 직후 옵션에서 키워드 탭 진입 시 `CollMain_loadRes` 미호출로 `_pItemData[6]`(`DI_06`) 널 역참조 크래시 발생 | `rop3PreGameSelectTab(1)` 진입 시 미로드 상태면 컬렉션 리소스(`rop3CollResLoaded = true`)를 적재해 널 역참조 중단을 방지한다 |
| `ROP3-B04` | `S06-19`, `S07-R2-12`, `S15-01 (2차)` | HIGH | `SysMenu_KeyPressed @0x59600-@0x5977c` / `src/packs/rop3/index.js` | 수동 저장 안내가 비모달이라 CLR로 닫으면 저장이 조용히 취소되고, 저장 안내 중 방향키/OK/1/3이 숨은 시스템 메뉴를 조작함 | 수동 저장 안내를 모달로 처리한다. `BUSY`/`PROCESS` 동안 모든 키를 흡수하고, `DONE`/`BLOCKED`/`FAILED`에서는 OK/CLR로 안내만 닫으며 숨은 커서 이동·탭 전환을 막는다 |
| `ROP3-B05` | `S08-09`, `S17-V02` | HIGH | `SM_PlayEff @0x8a4b8`, `_isOnOffEff @0xbf2e8` / `src/packs/rop3/core/audio-policy.js` | 옵션 셀 2(효과음 OFF)를 저장해도 `SM_PlayEff`가 플래그를 읽지 않아 op 92·게임오버·큐·미니게임 팝업·옵션 피드백 효과음이 계속 재생됨 | `advanceRoP3Audio`의 모든 SFX 방출 경로에서 `s.sfxEnabled`를 검사해 OFF일 때 효과음 재생을 생략한다 |
| `ROP3-B06` | `S15-V02` | HIGH | `SysMenu_ProcessSave @0x531e8`, `MX_sdSaveData -1101` / `src/packs/rop3/ui/quicksave.js` | 스토리지 쓰기가 실패(`false`)해도 반환값을 검사하지 않고 `저장완료` 안내와 `SAVE_STEP.DONE`으로 전이함 | 쓰기가 명시적으로 `false`를 반환하면 `SAVE_STEP.FAILED`(5)와 실패 안내(`저장에 실패했습니다.`)를 표시하고 `저장완료`로 표시하지 않는다 |
| `ROP3-B07` | `S15-08` | HIGH | `OptMainMenu_checkTouchPoint @0x55f04/@0x55f90` / `src/packs/rop3/index.js` | 옵션 상단 탭 터치 시 `OptMainMenu_outMenu`를 거치지 않고 탭을 바꿔 변경한 옵션이 `o_g`에 저장되지 않고 유실됨 | `GameMenu_select` 실행 전에 `saveOptData`를 호출해 변경된 옵션을 먼저 저장한다 |
| `ROP3-B08` | `S07-R2-13`, `S12-V01 (2차)`, `S15-05 (2차)` | HIGH | `MainMenu_loadRes @0x711dc`, `TimeLine/Sys/Quit_OnMsgOpen` / `src/packs/rop3/index.js` | 타이틀 측 타임라인·시스템·종료 화면이 `td/T_D_MM` 터치 뱅크를 그대로 써서 저장/탭/종료 버튼 터치가 오작동함 | 타이틀 측 타임라인·시스템·종료 화면에서도 전용 터치 뱅크 `td/T_D_GM`을 바인딩한다 |
| `ROP3-B09` | `S16-R2-02` | HIGH | `SM_SetVolume @0x8a2c0`, `SetEffectVolume @0x8a27c` / `src/packs/rop3/core/audio-policy.js` | 사운드 옵션에서 볼륨을 0(OFF) 등으로 바꿔도 효과음 스트림만 갱신하고 재생 중인 BGM 볼륨은 갱신하지 않음 | 볼륨 레벨 변경 및 `adoptCells` 시 재생 중인 `live.bgmEl`에도 즉시 `applyVolume`을 적용한다 |
| `ROP3-B10` | `S06-21`, `S12-02 (2차)` | HIGH | `TimeLine_timeSetCurPage @0x53f74`, `TimeLine_drawTimeLine @0x54cbc` / `src/packs/rop3/render/notebook.js` | `timeCurIdx` 대신 `charCurIdx`를 `0x1b`와 비교해 뷰포트가 28/29로 밀리고, 오버스크롤 셀 터치 시 `_iTimeLData[133]`(`_iGmPaperSprMot`) 경계 밖 메모리를 읽어 잘못된 설명 13을 표시함 | `timeCurIdx` 기준으로 `timeStart <= 27`을 클램프하고, 슬롯 32 초과 셀 터치 무시 및 `0..131` 범위 검사로 OOB 읽기를 차단한다 |
| `ROP3-B11` | `S13-01` | MEDIUM-HIGH | `MiniGame_Press_gagePlus @0x7b684` / `src/packs/rop3/core/minigames/native.js` | Press 미니게임 게이지가 정확히 100이 되어도 `v <= 100`으로 반환해 추가 입력이나 시간 초과 전까지 성공 판정이 나지 않음 | 게이지가 `100`에 도달한 입력에서 즉시 `checkSucFail(s)`를 호출한다 |
| `ROP3-B12` | `S14-01 (2차)` | MEDIUM-HIGH | `MiniGame_Process @0x7dd74`, `initTouchPoint @0x7d1d4` / `src/packs/rop3/index.js` | 미니게임 유휴 프레임이 `_tReleaseX`를 지우지 않아 다음 짧은 탭의 UP이 버려지고 Release 홀드가 고착됨 | 유휴 미니게임 프레임에서 잔류 `touchReleaseX` 래치를 `-1`로 초기화한다 |
| `ROP3-B13` | `S05-07 (2차)` | MEDIUM-HIGH | `GameFrame_Process @0x51efc` / `src/packs/rop3/core/vm.js` | 메뉴 종료 직후 첫 방 프레임에서 열린 문 OK 확인 모션이 first-draw `checkObject`에 의해 취소되면서 `CUR.ARMED`가 1로 남아 추가 OK 입력이 막힘 | `CUR.ARMED !== 0`인 동안에는 `_parFirstDrawReset`의 `cursorCheckObject`를 건너뛰어 진행 중인 확인 모션을 보호한다 |
| `ROP3-B14` | `S02-V02 (2차)` | MEDIUM-HIGH | `GameFrame_TimerTimePlus @0x51d60` / `src/packs/rop3/core/vm.js` | 페널티로 챕터 타이머 제한 시간이 정확히 0이 되면 음수 검사만 통과해 만료되지 않고 영구 비활성화됨 | `limitMs <= 0`(정확히 0 포함)에서 만료/알람 경로를 즉시 실행한다 |
| `ROP3-B15` | `S06-06` | MEDIUM | `QuickMenu_KeyPressed @0x89b18-@0x89b54` / `src/packs/rop3/render/quickmenu.js` | 상위 ID 분해 경로가 `bag[-1]`을 읽고 마지막 안내 종료 시 무조건 `bag[count-1]`을 다시 무장함 | `0 <= idx < count` 범위의 유효한 슬롯만 `Cursor_setItemCursor`로 재무장한다 |
| `ROP3-B16` | `S09-15` | MEDIUM | `MiniGame_DrawPopUp @0x7b148-@0x7b150` / `src/packs/rop3/core/minigames/native.js` | 팝업 오른쪽 화살표 좌표를 `lcdW + 0x58 = 328`로 계산해 240px 화면 밖에 그려져 보이지 않음 | `(lcdW >> 1) + 0x58 = 208`(`CX + 0x58`)에 그려 화면 안에 표시한다 |
| `ROP3-B17` | `S15-02 (2차)` | MEDIUM | `QuickSave_Render @0x53380`, `LoadFrame lw5 @0x6d914` / `src/packs/rop3/index.js` | 엔딩 스크립트 저장 state 1이 `EventMgr_Render`를 호출해 플레이타임 시계를 재개하고, 타이틀 복귀 후에도 시계가 계속 누적됨 | 스크립트 저장 state 1 중 플레이타임을 재개하지 않고, 타이틀 복귀(`rop3ReturnToMainMenu`) 시 플레이타임 시계를 일시정지한다 |
| `ROP3-B18` | `S08-V02 (2차)` | MEDIUM | `NetMenu_KeyPressed @0x83234-@0x8323c` / `src/packs/rop3/index.js` | 게임 데이터 관리 안내(NetMenu state 30)가 `-5`·`'1'`만 받고 숫자 키 `'5'`(`0x35`) 확인 입력을 무시함 | NetMenu 프론트에서 숫자 키 `'5'`를 확인(`-5`)으로 전달한다 |
| `ROP3-B19` | `S21-11` | MEDIUM | `MainFrame_ShowNotify @0x6e5c4`, `MyTimer_setFrameRateMenu @0x7e934` / `src/packs/rop3/index.js` | 앱 복귀 시 플레이어가 설정한 게임 속도를 무시하고 20 fps(50ms)로 덮어씀 | `rop3OnAppShow`에서 플레이어 설정 게임 속도(`ROP3_OPTION_SPEED[opt[6]]`)를 유지한다 |
| `ROP3-B20` | `S07-22` | MEDIUM | `CharMenu_loadSprite` / `src/packs/rop3/index.js` | 타이틀 컬렉션 캐릭터 4 프로필이 영구 수집 스위치(`listUpChar 10`) 대신 현재 회차 스위치(`switchChar 10`)를 참조해 재시작 후 대체 스프라이트가 풀림 | 컬렉션 캐릭터 스프라이트 조회 시 영구 수집 스위치 `listUpChar(10)`를 사용한다 |
| `ROP3-B21` | `S05-04 (2차)` | MEDIUM | `Cursor_moveCenter @0x361ec` / `src/packs/rop3/core/world.js` | 스크립트 카메라 이동 후 커서를 중앙으로 옮길 때 `checkMapEdge`를 호출하지 않아 내부 위치에서 이전 방 가장자리 이동이 발동함 | `cursorMoveCenter`에서 `cursorCheckMapEdge(w)`를 호출해 새 위치의 가장자리 상태를 갱신한다 |
| `ROP3-B22` | `S07-24`, `S08-15` | MEDIUM | `NetMenu_goMainMenu`, `MainFrame_ShowNotify @0x6e534` / `src/packs/rop3/ui/index.js`, `src/packs/rop3/core/audio-policy.js`, `src/packs/rop3/index.js` | 게임데이터 관리 복귀(`S07-24`)나 타이틀 도움말/환경설정 중 앱 숨김→복귀(`S08-15`) 시 메인 메뉴 BGM이 무음으로 고착됨 | 데이터 관리 복귀 및 아웃게임 도움말/환경설정 복귀 시 메인 메뉴 BGM을 정상 재개한다 |
| `ROP3-B23` | `S02-01 (2차)`, `S02-05`, `S06-26`, `S13-07`, `S18-01`, `S18-02`, `S18-09 (2차)` | HIGH | `Pause gameplay, STimer, and minigame clocks on app hide across EventMgr, QuickMenu, MiniMap, LoadFrame, and Minigame / EventMgr/QuickMenu/MiniMap/LoadFrame/Minigame Hide/ShowNotify / `src/packs/rop3/index.js`` | 원본 동작 재현: Pause gameplay, STimer, and minigame clocks on app hide across EventMgr, QuickMenu, MiniMap, LoadFrame, and Minigame | 승인된 제품 동작: Freeze playtime, chapter/R, STimer, and minigame countdown clocks while hidden across all screen owners. |
| `ROP3-B24` | `S06-14`, `S18-02 (2차)`, `S18-07`, `S18-07 (2차)` | HIGH | `Use monotonic non-negative elapsed deltas and clamp negative countdown timer HUD display to zero / scheduler/timers/particles monotonic clock / `src/packs/rop3/index.js`, `src/packs/rop3/render/timerhud.js`` | 원본 동작 재현: Use monotonic non-negative elapsed deltas and clamp negative countdown timer HUD display to zero | 승인된 제품 동작: Clamp negative wall-clock deltas to 0 across scheduler/timers/particles and clamp expired countdown min/sec display to 00:00. |
| `ROP3-B25` | `S12-07 (2차)`, `S16-05`, `S16-10`, `S16-13`, `S16-16`, `S16-18`, `S16-R2-04`, `S16-R4-01 (4차)` | HIGH | `Enforce silent-room requestedBgmIdx tracking, reload freed BGM, update all SFX tails, and restore Title/Options BGM after NetMenu / SM_PlayBg/SM_SetVolume/NetMenu_dspClear / `src/packs/rop3/core/audio-policy.js`, `src/packs/rop3/index.js`` | 원본 동작 재현: Enforce silent-room requestedBgmIdx tracking, reload freed BGM, update all SFX tails, and restore Title/Options BGM after NetMenu | 승인된 제품 동작: Prevent stale loadedBgmIdx resurrection across silent rooms and CharMenu resume, coalesce sound-menu back PlayBg, update all overlapping SFX volumes, and restore Title BGM after NetMenu_dspClear. |
| `ROP3-B26` | `S05-01 (2차)`, `S05-10`, `S05-V02 (2차)`, `S22-05 (2차)`, `S05-R4-01 (4차)`, `S05-R4-02 (4차)`, `S05-R4-03 (4차)` | HIGH | `Fix world cursor centering, LAST_DIR order, key-release double-click latch, edge bag-key pause leak, and HUD act/xy desync / Cursor_moveCenter/Cursor_moveAndCheck/GameFrame_KeyReleased / `src/packs/rop3/core/world.js`, `src/packs/rop3/core/vm.js`` | 원본 동작 재현: Fix world cursor centering, LAST_DIR order, key-release double-click latch, edge bag-key pause leak, and HUD act/xy desync | 승인된 제품 동작: Omit DPY viewport offset in Cursor_moveCenter, store LAST_DIR before cursor move, clear _isDoubleClick on key release, restore timer on rejected edge bag key, and sync stu act with accepted touch coordinates. |
| `ROP3-B27` | `S11-R4-01 (4차)`, `S11-R4-02 (4차)`, `S11-R4-03 (4차)`, `S11-R4-04 (4차)` | HIGH | `Fix QuickMenu pass blocklist bypass, pass carousel touch, merge/empty counter, and full-bag two-output disassembly / QuickMenu_PassKey / td/T_D_IG page 9 / Item_processItemMerge / `src/packs/rop3/render/quickmenu.js`, `src/packs/rop3/core/items.js`` | 원본 동작 재현: Fix QuickMenu pass blocklist bypass, pass carousel touch, merge/empty counter, and full-bag two-output disassembly | 승인된 제품 동작: Enforce special-item transfer blocklist in Pass mode, wire td/T_D_IG page 9 carousel touch zones, show live merge/empty bag index, and guard full-bag two-output disassembly against item loss. |
| `ROP3-B28` | `S06-10 (2차)`, `S10-13 (2차)`, `S12-06`, `S12-06 (2차)`, `S12-09 (2차)`, `S12-15`, `S12-15 (2차)`, `S12-K01 (3차)`, `S22-10 (2차)`, `S12-R4-01 (4차)` | HIGH | `Fix notebook touch-page sync, KeywordMenu footer ink/len, Pascal lineCount, key latch leakage, and pointer isolation / stuSetPage / KeywordMenu_drawBg / MenuFrame_initPageText / `src/packs/rop3/render/notebook.js`, `src/packs/rop3/ui/keyword.js`` | 원본 동작 재현: Fix notebook touch-page sync, KeywordMenu footer ink/len, Pascal lineCount, key latch leakage, and pointer isolation | 승인된 제품 동작: Sync touch pages on keyboard paging and close-up exit, guard KeywordDscMenu act 15000 page restore, preserve KeywordMenu room highlight color and full text length, fix Pascal lineCount, preserve short TimeLine taps, and isolate multi-touch releases. |
| `ROP3-B29` | `S17-03 (2차)`, `S07-R4-01 (4차)`, `S07-R4-02 (4차)`, `S15-R4-01 (4차)`, `S15-R4-02 (4차)`, `S15-R4-03 (4차)` | HIGH | `Fix full-bag collection/cashshop key drops, blocked-save touch softlock, opt-net save loss, SurveyQ stride-2 display and persistence, and QuickSave black flash / CollMain_Proc / SysMenu_checkTouchPoint / OptMainMenu_select / SurveyQ_Render / `src/packs/rop3/index.js`, `src/packs/rop3/render/frontmenu.js`` | 원본 동작 재현: Fix full-bag collection/cashshop key drops, blocked-save touch softlock, opt-net save loss, SurveyQ stride-2 display and persistence, and QuickSave black flash | 승인된 제품 동작: Guard collection/cashshop key grants on full bags, let taps dismiss SAVE_STEP.BLOCKED, save options before NetMenu row 4, use stride-2 SurveyQ question/answer indexing, and skip spurious gameover cleanup frame on non-death QuickSave close. |
| `ROP3-B30` | `S03-01`, `S03-04`, `S08-10`, `S03-R4-01 (4차)`, `S03-R4-02 (4차)`, `S03-R4-03 (4차)`, `S03-R4-04 (4차)`, `S03-R4-05 (4차)`, `S17-R4-01 (4차)` | MEDIUM | `Fix room camera/tone skips, overlay hold=0 loop, particle double-step, kind-3 motion reset, misc-effect gate, and ending/gameover fades / Map_procCamera / Map_EffdrawMap / Objects_drawObject / EventMgr_drawGameOver / `src/packs/rop3/core/world.js`, `src/packs/rop3/core/vm.js`` | 원본 동작 재현: Fix room camera/tone skips, overlay hold=0 loop, particle double-step, kind-3 motion reset, misc-effect gate, and ending/gameover fades | 승인된 제품 동작: Fix Map_procCamera state-18/19 overflow, op80/83/86 skip color/target, op82 SCROLL_FRAME reset, sao hold=0 freeze, op20 particle double-step, kind-3 resource reset, sTone own step clamp, cell-5 particle gate, credits 70..100 gradient, and gameover state-0 fade. |
| `ROP3-B31` | `S01-V02 (2차)`, `S05-18`, `S06-22`, `S07-16`, `S09-07`, `S09-08`, `S09-11`, `S10-05`, `S07-R4-03 (4차)`, `S09-R4-01 (4차)`, `S09-R4-02 (4차)`, `S09-R4-03 (4차)`, `S10-R4-01 (4차)` | MEDIUM | `Fix text wrap/width/centering, select box sizing, outline colors, alpha conversions, cold speaker side, and OOB glyph 쫒 / HF_DrawTextAnchorH2ForPanicR / HF_GetWidth / EventMgr_setSelect / `src/packs/rop3/render/textbox.js`, `src/packs/rop3/render/selectbar.js`` | 원본 동작 재현: Fix text wrap/width/centering, select box sizing, outline colors, alpha conversions, cold speaker side, and OOB glyph 쫒 | 승인된 제품 동작: Measure CTT/controls before wrap and in centered width/lines, fix selectbar double 0x1d subtraction, pass RGB outline colors, convert alpha percents once, reset +0x9c on new textboxes, init cold pdir=-1, and render authentic HNF glyph 쫒. |
| `ROP3-B32` | `S13-K01 (3차)`, `S13-R4-01 (4차)`, `S13-R4-02 (4차)` | MEDIUM | `Fix minigame Release/Press idle anim & gauge fill, stuck keyCode latch clears, and Grasp swapStage=1 pick wipe / MiniGame_Press_Release_draw / Analog Lock / Grasp / `src/packs/rop3/core/minigames/native.js`` | 원본 동작 재현: Fix minigame Release/Press idle anim & gauge fill, stuck keyCode latch clears, and Grasp swapStage=1 pick wipe | 승인된 제품 동작: Pause pressReleaseDraw spriteFrame on popups and use gauge < 100 fill, clear keyCode latch on Analog/Digi/Intro early returns, and clear Grasp held only on swapStage=2. |

---

## 105개 원본 버그 후보 전체 판정표 (2026-11-28 4차 반영)

요약: `docs/rop3-original-bug-candidates.md`의 **105/105** 후보 전체 분류 완료 — **승인 (`Approved`) 100건** (32개 정책 규칙 `ROP3-B01..ROP3-B32`, 플랫폼 결정 `D1` 별도) / **원본 유지 (`keep-native`) 5건** (비치명적 시각·코스메틱·저위험 네이티브 타이밍/벽시계/입력 래치 특성).

| # | 후보 ID | 판정 | 규칙 ID | 판정 근거 |
|---:|---|---|---|---|
| 1 | `P3L3-01` | Approved | `ROP3-B01` | 치명적 세이브/플레이타임(99:59:59)·미션 9·랭킹 오염 |
| 2 | `S01-13` | keep-native | — | 출하 특수 문자열의 원본 대사 속도 타이밍 재현(소프트락 없음) |
| 3 | `S01-V02 (2차)` | Approved | `ROP3-B31` | 콜드 컨티뉴 첫 화자 이름표 좌/우 배치 시각 특성 |
| 4 | `S02-01 (2차)` | Approved | `ROP3-B23` | 짧은 미니게임 로더 구간 숨김 중 벽시계 누적(네이티브 `LoadFrame` 라이프사이클 특성) |
| 5 | `S02-02 (2차)` | keep-native | — | 특수 엔딩 의도적 깨진 대사(`SCR_M_131` 32번) 원문 CP949 바이트 해석 |
| 6 | `S02-05` | Approved | `ROP3-B23` | 이벤트 소유 중 백그라운드 STimer/플레이타임 벽시계 특성(`P3L2c` 회귀 핀 유지) |
| 7 | `S02-V02 (2차)` | Approved | `ROP3-B14` | scene23 20회 페널티 정확히 0초 시 카운트다운 영구 정지(규칙 붕괴) |
| 8 | `S03-01` | Approved | `ROP3-B30` | 오브젝트 모션 리셋 시각 잔상(게임 진행 차단 없음) |
| 9 | `S03-04` | Approved | `ROP3-B30` | sTone 종료 1프레임 목표치 미세 초과(시각 연출 특성) |
| 10 | `S05-01 (2차)` | Approved | `ROP3-B26` | 동일 프레임 내 2회 HUD 탭 시 stu act 덮어쓰기(원본 `MainFrame_PointPress` 입력 모델) |
| 11 | `S05-04 (2차)` | Approved | `ROP3-B21` | 카메라 재배치 후 방 중앙에서 이전 가장자리 퇴장이 발동하는 조작 오류 |
| 12 | `S05-07 (2차)` | Approved | `ROP3-B13` | 메뉴 닫기 직후 열린 문 OK 모션 취소 및 `ARMED` 고착(입력 먹통) |
| 13 | `S05-10` | Approved | `ROP3-B26` | `MainFrame_PointPress`의 stu act 덮어쓰기(단일 프레임 경합, `S05-01`/`S22-05`와 동일 계열) |
| 14 | `S05-18` | Approved | `ROP3-B31` | 새 텍스트박스 첫 틱 이전 OK 1프레임 지연(`P3L2c` 핀 및 텍스트박스 원작 타이밍 유지) |
| 15 | `S05-V02 (2차)` | Approved | `ROP3-B26` | 방 가장자리에서 거부된 인벤토리 키의 1프레임(50ms) 타이머 정지(미세 타이밍) |
| 16 | `S06-06` | Approved | `ROP3-B15` | 분해 음수 인덱스 `bag[-1]` 읽기 및 잘못된 슬롯 강제 재무장 |
| 17 | `S06-10 (2차)` | Approved | `ROP3-B28` | 타임라인 `KeyReleased` 래치 해제 특성(원본 입력 폴링 모델) |
| 18 | `S06-14` | Approved | `ROP3-B24` | 타이머 0 미만 음수 크롭 시각 특성(만료 로직은 별도 동작) |
| 19 | `S06-19` | Approved | `ROP3-B04` | 수동 저장 안내 CLR 닫기 시 저장 조용히 취소(세이브 유실) |
| 20 | `S06-21` | Approved | `ROP3-B10` | 타임라인 뷰포트 계산 `charCurIdx` 오참조로 오버스크롤·OOB 유발 |
| 21 | `S06-22` | Approved | `ROP3-B31` | 미션 팝업 구분선 알파 이중 변환(시각 밝기 특성) |
| 22 | `S06-26` | Approved | `ROP3-B23` | 가방/미니맵 숨김 중 플레이타임 벽시계 누적(`P3L2c` 라이프사이클 특성) |
| 23 | `S07-16` | Approved | `ROP3-B31` | 예/아니오 외곽선 색상 바이트 길이 전달(시각 코스메틱) |
| 24 | `S07-19` | Approved | `ROP3-B02` | 타이틀 환경설정 단축키 우회로 인게임 전 시스템 저장이 기존 세이브 덮어씀(치명적 세이브 손실) |
| 25 | `S07-22` | Approved | `ROP3-B20` | 컬렉션 캐릭터 4 영구 수집 해금이 앱 재시작 후 풀리는 상태 버그 |
| 26 | `S07-24` | Approved | `ROP3-B22` | 게임데이터 관리 복귀 후 메인 메뉴 BGM 영구 무음 |
| 27 | `S07-R2-09` | Approved | `ROP3-B03` | 콜드 옵션 탭 전환 시 미로드 `DI_06` `CSV_getByte` 널 역참조 크래시 |
| 28 | `S07-R2-12` | Approved | `ROP3-B04` | 타이틀 측 수동 저장 알림 비모달 키 라우팅 및 보류 취소 |
| 29 | `S07-R2-13` | Approved | `ROP3-B08` | 타이틀 측 타임라인·시스템·종료가 `td/T_D_MM`을 유지해 터치 오동작 |
| 30 | `S08-09` | Approved | `ROP3-B05` | 효과음 OFF 설정이 완전히 무시되어 효과음이 계속 재생됨 |
| 31 | `S08-10` | Approved | `ROP3-B30` | 기타효과 OFF 시 커서 클릭 파티클 시각 잔류(게임 플레이/설정 치명도 낮음) |
| 32 | `S08-15` | Approved | `ROP3-B22` | 메인메뉴 도움말/환경설정 숨김→복귀 후 BGM 영구 무음 |
| 33 | `S08-V02 (2차)` | Approved | `ROP3-B18` | 게임 데이터 관리 안내 화면에서 숫자 키 `'5'` 확인 입력 무시 |
| 34 | `S09-05 (2차)` | keep-native | — | 특수 엔딩 `SCR_M_131` 32번 원문 손상 문자열의 네이티브 CP949 소비 재현 |
| 35 | `S09-07` | Approved | `ROP3-B31` | `HF_SetAlpha` 원시 바이트 도메인(HUD/미션 페이드 밝기 시각 특성) |
| 36 | `S09-08` | Approved | `ROP3-B31` | 비완성형 `a6 69`(쫒) 1글자 글리프 시각 특성(출하 폰트 아틀라스 범위) |
| 37 | `S09-11` | Approved | `ROP3-B31` | 예/아니오 외곽선 색상 바이트 길이 전달(시각 코스메틱, `S07-16` 계열) |
| 38 | `S09-15` | Approved | `ROP3-B16` | 미니게임 팝업 오른쪽 화살표가 화면 밖(x=328)에 그려져 다음 페이지 안내 소실 |
| 39 | `S10-05` | Approved | `ROP3-B31` | 선택지 프롬프트 첫 틱 이전 `+0x9c` 캐시 1프레임 지연(`S05-18` 동일 계열) |
| 40 | `S10-13 (2차)` | Approved | `ROP3-B28` | `MenuFrame_initPageText` 파스칼 `length+1` 줄 수 계산(프로필 51 여백 1줄 차이) |
| 41 | `S12-02 (2차)` | Approved | `ROP3-B10` | 타임라인 오버스크롤 `_iTimeLData[133]` OOB 메모리(`_iGmPaperSprMot`) 노출 |
| 42 | `S12-06` | Approved | `ROP3-B28` | 키보드 페이징 후 캐릭터 터치 페이지 유지(원본 키보드/터치 분리 설계) |
| 43 | `S12-06 (2차)` | Approved | `ROP3-B28` | 키보드 페이징 후 목록/상세 터치 페이지 유지(`S12-06` 2차 재확인) |
| 44 | `S12-07 (2차)` | Approved | `ROP3-B25` | 컬렉션 인물 목록 복귀 시 타이틀 BGM 재생(비치명적 사운드 특성) |
| 45 | `S12-09 (2차)` | Approved | `ROP3-B28` | 노트북 탭 전환 시 공유 키 래치 잔류(원본 단일 `_iKeyCode` 모델) |
| 46 | `S12-15` | Approved | `ROP3-B28` | 키워드 확대 그림 키보드 닫기 후 터치 페이지 유지(원본 키보드/터치 분리 설계) |
| 47 | `S12-15 (2차)` | Approved | `ROP3-B28` | 키워드 상세 일러스트 키보드 닫기 후 터치 페이지 유지(`S12-15` 2차 재확인) |
| 48 | `S12-V01 (2차)` | Approved | `ROP3-B08` | 타이틀 측 타임라인이 `td/T_D_MM`을 참조해 탭 시 엉뚱한 화면으로 이동 |
| 49 | `S13-01` | Approved | `ROP3-B11` | Press 미니게임 게이지 정확히 100 도달 시 판정 없이 보류(오실패 유발) |
| 50 | `S13-07` | Approved | `ROP3-B23` | 미니게임 팝업 중 숨김→복귀 시 챕터/R 시계 재개(`P3L2c` 라이프사이클 특성) |
| 51 | `S14-01 (2차)` | Approved | `ROP3-B12` | 유휴 프레임 `_tReleaseX` 잔류로 다음 짧은 탭 UP 누락·Release 홀드 고착 |
| 52 | `S15-01 (2차)` | Approved | `ROP3-B04` | 수동 저장 완료 안내 중 방향키/OK/1/3이 숨은 시스템 메뉴를 조작함 |
| 53 | `S15-02 (2차)` | Approved | `ROP3-B17` | 엔딩 스크립트 저장 및 타이틀 체류 시간이 플레이타임/랭크 시간에 누적됨 |
| 54 | `S15-05 (2차)` | Approved | `ROP3-B08` | 타이틀 측 시스템 화면이 `td/T_D_MM`을 써서 저장 행 탭이 키워드로 이동함 |
| 55 | `S15-08` | Approved | `ROP3-B07` | 옵션 상단 탭 터치 전환 시 변경한 설정이 저장되지 않고 유실됨 |
| 56 | `S15-V02` | Approved | `ROP3-B06` | 저장 실패(`-1101`)에도 `저장완료` 안내를 띄워 진행 유실을 숨김 |
| 57 | `S16-05` | Approved | `ROP3-B25` | 사운드 옵션 닫기 시 해제된 BGM 로드 래치 복원(원본 `SoundMgr` 래치 구조) |
| 58 | `S16-10` | Approved | `ROP3-B25` | 인게임 무음 구간 앱 복귀 시 로드 래치 재개(원본 `SoundMgr` 래치 구조) |
| 59 | `S16-13` | Approved | `ROP3-B25` | `op91(-1)` 이후 첫 드로우 `PlayBg` 로드 래치 재개(원본 `SoundMgr` 래치 구조) |
| 60 | `S16-16` | Approved | `ROP3-B25` | 같은 ID BGM 재요청 시 다음 폴 지연 재생(원본 2-폴 `SM_CheckReloadBg` 구조) |
| 61 | `S16-18` | Approved | `ROP3-B25` | 겹친 효과음 이전 꼬리 볼륨 미갱신(Android `SoundPool` 단일 streamId 특성) |
| 62 | `S16-R2-02` | Approved | `ROP3-B09` | 음량 OFF(0) 변경 시 재생 중인 BGM이 음소거되지 않는 사운드 설정 버그 |
| 63 | `S16-R2-04` | Approved | `ROP3-B25` | 인게임 사운드 메뉴 닫기 시 `SM_PlayBg` 중복 호출(시청각 미세 리셋) |
| 64 | `S17-03 (2차)` | Approved | `ROP3-B29` | 비사망 스크립트 퀵세이브 종료 시 1프레임 검은 정리 화면(시각 깜빡임) |
| 65 | `S17-V02` | Approved | `ROP3-B05` | 스크립트 게임오버 효과음이 효과음 OFF 설정을 무시함 |
| 66 | `S18-01` | Approved | `ROP3-B23` | 미니게임 숨김 중 미니게임 제한시간 벽시계 진행(원본 `MiniGame_SetElementFunc` 특성) |
| 67 | `S18-02` | Approved | `ROP3-B23` | 이벤트/메뉴 숨김 중 플레이타임·STimer 벽시계 진행(원본 `GameHideNotifySM` 특성) |
| 68 | `S18-02 (2차)` | Approved | `ROP3-B24` | 메인 타이머 마감 시각의 벽시계 기준 스케줄링(원본 `MIDASKernelManager` 특성) |
| 69 | `S18-05` | keep-native | — | 선택지 제한시간 표시 내림 초 기준 만료(원본 `drawSTimer` 판정 규칙) |
| 70 | `S18-07` | Approved | `ROP3-B24` | 경과 시간의 `MC_knlCurrentTime` 벽시계 추종(원본 커널 시계 도메인) |
| 71 | `S18-07 (2차)` | Approved | `ROP3-B24` | 파티클 경과 시간의 벽시계 추종(시각 효과 타이밍 특성) |
| 72 | `S18-09 (2차)` | Approved | `ROP3-B23` | 미니게임 로더 숨김 중 플레이타임 누적(`S02-01 (2차)`와 동일 계열) |
| 73 | `S21-11` | Approved | `ROP3-B19` | 앱 재개 시 플레이어 설정 게임 속도가 20 fps(50ms)로 덮어써짐 |
| 74 | `S22-01 (2차)` | keep-native | — | `FCVTZU` 반 여백 정수 절삭 1픽셀 오프셋(브리지 뷰포트 픽셀 정렬 특성) |
| 75 | `S22-05 (2차)` | Approved | `ROP3-B26` | 동일 프레임 내 2회 HUD 탭 액트 덮어쓰기(`S05-01`/`S05-10`과 동일 계열) |
| 76 | `S22-10 (2차)` | Approved | `ROP3-B28` | 멀티터치 릴리스 시 단일 `stu` 슬롯 초기화(원본 단일 포인터 터치 모델) |
| 77 | `S12-K01 (3차)` | Approved | `ROP3-B28` | 키워드 목록 `KeywordMenu_drawBg` 하단 출처 색상 `0x353535` 덮어쓰기 및 `len - 1` 절단(비파괴 시각 quirk) |
| 78 | `S13-K01 (3차)` | Approved | `ROP3-B32` | Press·Release 미니게임 `MiniGame_Press_Release_draw` 일시정지 중 프레임 진행 및 `s8(gauge) !== 100` 채우기(슬롯 6..9 비파괴 시각 quirk) |
| 79 | `S16-R4-01 (4차)` | Approved | `ROP3-B25` | OptMainMenu -> NetMenu 게임 데이터 관리 NetMenu_dspClear 복귀 시 타이틀/옵션 BGM 영구 무음 |
| 80 | `S05-R4-01 (4차)` | Approved | `ROP3-B26` | GameFrame_KeyReleased에서 _isDoubleClick 미초기화로 이후 단발 방향키에 40px 대시 잔류 |
| 81 | `S05-R4-02 (4차)` | Approved | `ROP3-B26` | Cursor_moveAndCheck가 CUR.LAST_DIR을 이동 호출 뒤에 기록해 옛 방향 복원 |
| 82 | `S05-R4-03 (4차)` | Approved | `ROP3-B26` | Cursor_moveCenter가 월드 Y에 Map_getDPY()(+45px)를 중복 가산 |
| 83 | `S11-R4-01 (4차)` | Approved | `ROP3-B27` | QuickMenu_PassKey가 수갑/권총 전달 금지 목록 검사 누락으로 미션 2 조기 해금 |
| 84 | `S11-R4-02 (4차)` | Approved | `ROP3-B27` | QuickMenu 전달 모드 상단 캐러셀 터치 td/T_D_IG page 9 act 15009..15015 무반응 |
| 85 | `S11-R4-03 (4차)` | Approved | `ROP3-B27` | QuickMenu 조합 모드 슬롯 카운터 고정 및 빈 가방 "00/16" 표시 |
| 86 | `S11-R4-04 (4차)` | Approved | `ROP3-B27` | 16/16 가득 찬 가방 2출력 분해 시 2번째 출력 아이템 영구 소실·-1 커서 오염 |
| 87 | `S12-R4-01 (4차)` | Approved | `ROP3-B28` | 인게임 KeywordDscMenu_checkTouchPoint act 15000에서 stuGetPage() 가드 누락으로 부모 KeywordMenu 터치 페이지 (8,9) 덮어쓰기 |
| 88 | `S07-R4-01 (4차)` | Approved | `ROP3-B29` | SurveyQ_Render 질문 인덱스 stride-1 (curSel + qNum) * 4 오계산으로 40% 설문 문항 도달 불가 |
| 89 | `S07-R4-02 (4차)` | Approved | `ROP3-B29` | SurveyQ_getSurveyQIdx curSel * 3 오계산으로 답변 슬롯 [2,5,8] 누락 및 4/5기 답변 손실 |
| 90 | `S15-R4-01 (4차)` | Approved | `ROP3-B29` | 가득 찬 16/16 가방에서 CollMain_Proc/GameData_setCashSwitch 영구 열쇠(166..169) 소실 및 재획득 영구 차단 |
| 91 | `S15-R4-02 (4차)` | Approved | `ROP3-B29` | SysMenu_checkTouchPoint가 _iSaveStep == 4 저장 불가 안내에서 모든 캔버스 터치를 무시해 터치 소프트락 |
| 92 | `S15-R4-03 (4차)` | Approved | `ROP3-B29` | OptMainMenu_select(4)가 OptMainMenu_outMenu 미호출로 변경 옵션 o_g 저장 유실 |
| 93 | `S03-R4-01 (4차)` | Approved | `ROP3-B30` | Map_procCamera state 18(op86)/19 종료 프레임 이중 스텝 오버플로로 100% 톤이 44.7%로 붕괴 |
| 94 | `S03-R4-02 (4차)` | Approved | `ROP3-B30` | # 스킵 모드에서 op80/op83/op86이 COLOR·TARGET 기록을 누락 |
| 95 | `S03-R4-03 (4차)` | Approved | `ROP3-B30` | Map_setEffScroll(op82)가 CAM.SCROLL_FRAME을 0으로 초기화하지 않아 2번째 이후 스크롤 wipe-in 생략 |
| 96 | `S03-R4-04 (4차)` | Approved | `ROP3-B30` | Objects_drawObject kind-1(sao) hold=0 1회 재생 완료 후 정지/클램프 누락으로 무한 루프 |
| 97 | `S03-R4-05 (4차)` | Approved | `ROP3-B30` | Map_EffdrawMap(op20) 중 kind=5 파티클 hold=1 무시로 프레임당 2배속 진행 |
| 98 | `S17-R4-01 (4차)` | Approved | `ROP3-B30` | 크레딧 하단 그라데이션 80% 상한 및 게임오버 state-0 페이드 60%->0% 급단절 |
| 99 | `S07-R4-03 (4차)` | Approved | `ROP3-B31` | MainMenu_drawSKTYesNo 선택 외곽선 색상 인자에 문자열 바이트 길이 전달 |
| 100 | `S09-R4-01 (4차)` | Approved | `ROP3-B31` | HF_DrawTextAnchorH2ForPanicR가 CTT/제어 코드 건너뛰기 전에 pen + w > width 줄바꿈 검사 수행 |
| 101 | `S09-R4-02 (4차)` | Approved | `ROP3-B31` | HF_GetLineWidth/HF_GetWidth2가 제어 문자를 폭으로 합산하고 start 오프셋 누락 |
| 102 | `S09-R4-03 (4차)` | Approved | `ROP3-B31` | mode-2 중앙 정렬 텍스트박스 세로 줄수 계산이 PanicR 200px 대신 일반 211px 사용 |
| 103 | `S10-R4-01 (4차)` | Approved | `ROP3-B31` | EventMgr_setSelect가 폭 0x1d를 이중 차감(135px)해 선택창 세로 중앙 어긋남 |
| 104 | `S13-R4-01 (4차)` | Approved | `ROP3-B32` | Analog Lock count==4 비선택 셀 탭 및 Digi/인트로 조기 반환 시 _iKeyCode 래치 고착 |
| 105 | `S13-R4-02 (4차)` | Approved | `ROP3-B32` | Grasp 미니게임 swapStage === 1 프레임에 고른 타일이 s.held = -1로 지워짐 |

---

## 검증 참고

- `tests/unit/platform/platform-tooling-p1.test.js` (`p4-pack3-fixes` 스위트)가 모든 `ROP3-B01`..`ROP3-B32` 규칙을 `strict-original`(원본 재현 + `patchFired` 0건) 및 `patched`(수정 동작 + `onPatchFired` 텔레메트리 검증) 양쪽 모드에서 검증하며, 위 105/105 후보 ID가 [rop3-original-bug-candidates.md](rop3-original-bug-candidates.md) 및 `ROP3_APPROVED_PATCHES`(`src/packs/rop3/core/patches/policy.js`)와 1:1 일치함을 자동 확인한다.
- [rop3-cleanroom-audit.md](rop3-cleanroom-audit.md)는 R1–R2 역사적 표(`S09` 보류 3, `S10` 보류 1) 보존, Phase 4 R3 자동 ARM32 차등 검증·행동 종결 결과, 및 2026-11-26 3차 클린룸 감사 추록(도달 가능 신규 `keep-native` 2건·도달 불가/휴면 8건·봉인 자산/반박 항목)을 기록한다.
