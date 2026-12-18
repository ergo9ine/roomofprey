# ROP2 승인된 원본 동작 개선 (Pack 2 Patch Policy & 153-Candidate Disposition)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 2(`Pack 2`)에서 **선언적 패치 정책(`src/packs/rop2/core/patches/policy.js`)** 하에 원본 ARM32 APK(`assets/guest/libroomofprey2.arm32`)와 다르게 처리하는 승인된 동작 개선(`ROP2-B01`..`ROP2-B26`)과 전체 후보 판정을 기록한다. 1차부터 7차까지 152건은 2026년 11월 27일에 분류했다. 전체 후보는 153건이다.

## 런타임 정책 (`RoP2PatchPolicy`)

- **모듈**: `src/packs/rop2/core/patches/policy.js` (`createRoP2PatchPolicy`, `DEFAULT_ROP2_PATCH_POLICY`, `STRICT_ORIGINAL_ROP2_POLICY`, `applyRoP2Patch`, `ROP2_APPROVED_PATCHES`)
- **`strict-original` 모드** 모든 `ROP2-B01`..`ROP2-B26` 패치를 비활성화하여 ARM32 ELF 원본 동작을 그대로 재현한다 (`onPatchFired` 이벤트 0건). `tools/diff-harness/pack2_adapter.py` 차등 검증과 ARM32 패리티 회귀 테스트에서 사용한다. 브라우저 호스트에서도 `?game=2&patchMode=strict-original`로 활성화할 수 있다.
- **`patched` 모드 (브라우저 호스트 `src/packs/rop2/index.js` 기본값)** 승인된 행동·품질 개선 `ROP2-B01`..`ROP2-B26`을 활성화하고 각 보정이 발동할 때마다 `onPatchFired({ id, site, detail, channels, paths })` 구조화 텔레메트리를 발행한다(`tools/diff-harness/comparator.mjs` write-set 계약 준수).
- **2026-11-27 7차 클린룸 통합 분류 기준**:
  - **승인 (`Approved ROP2-Bxx`, 142건)**: 1–6차 승인 45건(`ROP2-B05`..`ROP2-B16`) + 기존 `keep-native`에서 UX·저장·시계·시각·미니게임 완결성을 위해 승격된 75건(`ROP2-B17`..`ROP2-B24`) + 7차 클린룸 감사에서 신규 발굴된 22건(`ROP2-B17`..`ROP2-B25`) = **142건** (사전 승인 `ROP2-B01`..`ROP2-B04` 4건 별도 → 총 **25개** 정책 규칙).
  - **원본 유지 (`keep-native`, 10건)**: JS 포트에서 이미 메모리 안전한 C 힙 초과 읽기/C 리소스 누수(2건: `S01-03 (2차)`, `S10-R6-01 (6차)`), 의도된 원작 타이머 내림 만료/판정 기하(4건: `S10-04`, `S13-01`, `S14-05`, `S14-03 (3차)`), 오프라인 60초 네트워크 타임아웃 본체(1건: `S18-17`), 호스트 디스플레이 투영/서브픽셀 패리티(2건: `S22-02`, `S22-03`), 전수 코퍼스 4줄 넘침 0건인 비파괴 줄바꿈 경계 quirk(1건: `S09-R6-02 (6차)`).
- **2026년 12월 18일 현재 집계** 승인 143건, 원본 유지 10건, 총 153건이다. 정책 규칙은 26개다.

---

## 승인된 동작 개선 목록 (`ROP2-B01`..`ROP2-B26`)

| ID | 대상 후보 ID | 구현 위치 | 원본 ARM32 동작 (`strict-original`) | 승인된 제품 동작 (`patched`) |
|---|---|---|---|---|
| **ROP2-B01** | `op63-udada-skip` (사전 승인) | `src/packs/rop2/core/vm.js` | 방 진입 op63 화면 깜빡임 중 `#`/소프트키 건너뛰기 시 방 그리기가 생략되어 카운터가 멈추고 이벤트가 영구 정지(소프트락) | `Map_drawMap` 건너뛰기 분기로 카운터를 즉시 종료(-1)하고 이벤트 스프라이트 2를 해제해 다음 프레임에 이벤트를 정상 재개 |
| **ROP2-B02** | `S15-V03` (사전 승인) | `src/packs/rop2/ui/host/gameover.js`, `src/packs/rop2/host/save-flows.js`, `src/packs/rop2/ui/host/collection-hub.js` | 빠른 저장·시스템 저장·콜렉션 저장에서 쓰기가 실패해도 `저장완료` 팝업을 표시하고 진행 | 저장소 쓰기가 실제로 성공한 경우에만 완료 팝업을 표시하고, 실패 시 오류 알림/실패 팝업을 표시(Pack 1 `ROP1-B08` 동일 정책) |
| **ROP2-B03** | `S07-15`, `S08-22` (사전 승인) | `src/packs/rop2/ui/menu.js`, `src/packs/rop2/host/{menus,options}.js` | 옵션 변경 후 데이터 관리(state 4)를 열었다가 `CLR`로 닫으면 `OptMenu_synch`가 변경 전 값을 덮어써 저장이 유실됨 | 데이터 관리 왕복 시 변경된 옵션 스냅샷을 유지해 옵션 종료 시 `sob`에 정상 저장 |
| **ROP2-B04** | `S23-23` (사전 승인 · 오프라인 정책 확정) | `src/packs/rop2/ui/host/title.js` | 랭킹 접속 중(state 2) 화면에 취소 버튼이 그려져 있으나 `CLR`과 취소 터치가 모두 무시되어 60,000 ms 시간 초과까지 대기 | 오프라인 랭킹 접속 중 `CLR` 및 오른쪽 아래 취소 코너 터치로 접속 시도를 즉시 중단하고 원본 시간 초과와 동일한 state 1(재시도 안내)로 복귀(60,000 ms 타임아웃 및 5 FPS 연결 연출 유지, Pack 1 `ROP1-B09` 동일 정책) |
| **ROP2-B05** | `S05-03 (3차)` | `src/packs/rop2/host/frame-loop.js` (`rop2GameSlice`, `runRop2PreKeyFirstDrawRescan`) | 수첩 닫기 직후 첫 프레임(`SetFirstDraw`)에서 `GameFrame_KeyProc`가 먼저 OK를 처리하고 뒤이어 `Cursor_checkObject`가 `door >= 1`에 `motion=0`을 덮어써 문 이동이 취소되고 `+0x21` OK 래치가 영구 잠김 | 첫 프레임 `Cursor_checkObject` 재검사를 `boot.js`가 노출한 `cursorHandoffRescan` 호출로 터치·`GameFrame_KeyProc` 입력 처리보다 먼저 실행하고 열린 문 확인 입력과 애니메이션·이동을 정상 수행 |
| **ROP2-B06** | `S05-06 (2차)` | `src/packs/rop2/host/boot.js` (`toggleRoomCursorType`), `src/packs/rop2/host/world-input.js` (`rop2IdleCursorReset`) | 아이템 장착 상태에서 조사 애니메이션 중 `1` 키로 커서를 전환하면 `Cursor_changeCursor`가 `cursor[+0x21]` OK 래치를 지우지 않아 커서 이동 전까지 모든 OK 입력이 먹통이 됨 | `1` 키 커서 전환으로 조사 애니메이션을 취소할 때 `okLatch`도 `0`으로 함께 초기화 |
| **ROP2-B07** | `S02-03`, `S02-V01 (2차)`, `S10-02 (3차)`, `S13-V01 (2차)`, `S18-04` | `src/packs/rop2/host/frame-loop.js` (`accrueHiddenEventClockAtShow`, `rop2OnAppShow`) | `EventMgr`, `QuickMenu`, `op48` 방 제목 배너, 타이머 없는 선택지, `op20` 미니게임 로더에서 백그라운드 전환 시 Hide/Show 콜백이 시계를 멈추지 않아 선택지 제한시간·챕터 타이머·플레이타임이 계속 소모됨 | 백그라운드 전환 구간 동안 `EventMgr`/배너/퀵메뉴/선택지/로더가 물려받은 모든 게임플레이 시계(선택지 타이머, 챕터 타이머, 플레이타임)를 동결하고 복귀 시 멈춘 지점에서 재개 |
| **ROP2-B08** | `S18-09`, `S13-06` | `src/packs/rop2/host/frame-loop.js` (`rop2OnAppShow`) | 시간제한 미니게임 중 앱 숨김 시 미니게임 카운트다운이 계속 흘러 복귀 즉시 실패하고, 결과/인트로 팝업 위에서 앱 복귀 시 `GameFrame_ShowNotify`가 챕터 타이머 일시정지를 무조건 풀어버림 | 앱 숨김 중 미니게임 카운트다운(`clockMs`)을 동결하고, 미니게임이 `PLAY` 외 팝업 상태인 동안에는 복귀 시 챕터 타이머 일시정지를 유지 |
| **ROP2-B09** | `S06-20` | `src/packs/rop2/core/audio.js` (`withSfxEnabled`, `pushSfxIntent`), `src/packs/rop2/ui/host/audio.js`, `src/packs/rop2/host/{menus,options}.js` | 옵션 2번 행(효과음) OFF 설정 시 `_isOnOffEff=0`만 저장되고 `PlayLoadedEffect`가 플래그를 검사하지 않아 모든 메뉴·픽업·스크립트 효과음이 계속 재생됨 | `sfxEnabled === false`일 때 모든 SFX 인텐트(`cue`, `op67`, `minigame pop`)를 차단해 효과음 OFF 옵션을 정상 적용 |
| **ROP2-B10** | `S23-02`, `S08-21`, `S09-31`, `S23-07` | `src/packs/rop2/ui/net-manage.js` (`netManageKey`, `netManageTap`, `netManageFrame`), `src/packs/rop2/host/{frame-loop,options,menus}.js` | 데이터 관리 state 8(DSP 업로드)이 모든 키/터치를 무시하는 영구 소프트락이며, state 4/6 안내 화면에서 오른쪽 아래 취소 코너를 눌러도 OK로 처리되어 다음 단계로 강제 진행됨 | 오프라인 데이터 관리 정책에 따라 state 8에서 `CLR`·취소 코너 터치 또는 60,000 ms 타임아웃으로 state 4로 안전 탈출하고, state 4/6에서 취소 코너 터치를 `CLR` 취소 동작으로 매핑 |
| **ROP2-B11** | `S08-01 (5차)` | `src/packs/rop2/host/{menus,options}.js` (인게임·타이틀 `exit-root` 경로) | 세이브 없는 상태에서 데이터 관리 state 6을 `CLR`로 빠져나올 때 `OptMenu_ifChangeThenSave`가 호출되지 않아 직전에 수정한 환경설정 옵션이 저장소에 기록되지 않고 유실됨 | state 6 `CLR` 종료 경로에서도 변경된 환경설정 옵션을 `ifChangeThenSave`로 저장 |
| **ROP2-B12** | `S21-V01`, `S24-01 (4차)`, `S05-08 (2차)`, `S05-V03` | `src/packs/rop2/ui/key-latch.js`, `src/packs/rop2/host/frame-loop.js` (`rop2OnAppHide`), `src/packs/rop2/host/world-input.js` (`rop2KeyReleaseRoute`) | 앱 숨김 중 뗀 키가 복귀 후 눌린 채 남고(`S21-V01`), 월드 틱 사이 짧은 탭이 `KeyReleased`로 즉시 버려지며(`S24-01`), 프로세스 시작 슬롯이 `0`으로 초기화되어 첫 입력이 유실되고(`S05-08`), 키 해제 시 `_isDoubleClick`이 남아 다른 방향키에서 40px 오점프 발생(`S05-V03`) | 프로세스 시작 래치를 빈 센티넬(`-9999`)로 초기화하고, 앱 숨김 시 래치를 강제 해제하며, 키 해제 시 `doubleClick`을 초기화하고 미소비 원샷 비방향키 짧은 탭을 다음 `KeyProc`까지 보존 |
| **ROP2-B13** | `S11-V01`, `S11-19`, `S10-V01`, `S10-05 (4차)`, `S10-06 (4차)`, `S13-02`, `S14-01 (2차)` | `src/packs/rop2/ui/quick-menu.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/core/minigames/{timing,puzzle,index}.js` | 퀵 전달에서 좌측 방향키(`-3`)가 앞으로 이동(`S11-V01`), 퀵 인벤토리 음수 래핑이 +11을 더해 슬롯 11 누락(`S11-19`), 빈 키워드 카테고리에서 커서 255/상세 진입 허용(`S10-V01`/`S10-05`/`S10-06`), 타이밍 라운드 완료 후 추가 키가 HP·첫 판정 바이트 덮어쓰기(`S13-02`), 퍼즐 교환 직후 선택한 타일 유지 실패(`S14-01`) | 퀵 전달 좌측 방향키 역방향 이동 및 12슬롯 정상 래핑(+12), 빈 키워드 카테고리 커서 이동/상세 진입 차단, 타이밍 라운드 완료 후 입력 무시, 퍼즐 지연 교환 시 새로 잡은 타일(`held`) 보존 |
| **ROP2-B14** | `S16-07`, `S16-08`, `S16-09`, `S16-12`, `S16-V01 (2차)`, `S07-13 (2차)`, `S16-02 (2차)`, `S16-01 (3차)`, `S16-02 (4차)`, `S16-01 (2차)`, `S16-11` | `src/packs/rop2/core/audio.js`, `src/packs/rop2/ui/host/audio.js` | 정지된 BGM 동일 트랙 재요청 무음(`S16-07`/`S16-08`), BGM 재활성화 시 오래된 트랙 복원(`S16-09`), 무음/컬렉션 CharMenu 복귀 시 캐시된 타이틀 BGM 0 유령 재생(`S16-12`/`S16-V01`/`S07-13`), 타이틀 옵션 CLR 시 이전 방 BGM 재생(`S16-02`), 덮어쓴 이전 BGM 핸들 정지 누락(`S16-01`/`S16-02 (4차)`), 중첩 SFX 볼륨 미갱신(`S16-01 (2차)`/`S16-11`) | 해제된 트랙 재요청 정상 로드, BGM 재활성화 시 최신 `requestedBgmIdx` 복원, NULL-클립/비게임 CharMenu 복귀 시 유령 BGM 0 억제, 타이틀 옵션 CLR 시 메인메뉴 BGM 0 유지, 해제/숨김 시 고아 BGM 핸들 정지 및 모든 활성 SFX/BGM 플레이어 볼륨 일괄 동기화 |
| **ROP2-B15** | `S10-04 (3차)`, `S07-02 (3차)`, `S15-05`, `P2-S06-18`, `S06-18`, `S13-V01`, `S10-01 (2차)` | `src/packs/rop2/core/saves.js`, `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/host/{frame-loop,menus}.js` | 터치로 연 선택지 수첩에서 선택지 타이머가 계속 흐름(`S10-04 (3차)`), 새 게임이 이전 `clearCount`와 캐릭터 목록(`_switchListUpChar`)을 계승(`S07-02 (3차)`/`S15-05`), 앱 복귀마다 사용자 게임 속도 옵션이 20fps(50ms)로 강제 덮어쓰기됨(`P2-S06-18`/`S06-18`/`S13-V01`/`S10-01 (2차)`) | 터치 수첩 진입 시 선택지 타이머 일시정지 유지, 새 게임 자동 저장 전 `clearCount=0` 및 `listUpCharBytes` 초기화, 게임 중 앱 복귀 시 사용자가 설정한 기본 프레임 속도(`getRoP2DefaultFrameSliceMs`) 유지 |
| **ROP2-B16** | `S12-R6-01 (6차)` | `src/packs/rop2/ui/menu.js`, `src/packs/rop2/ui/host/collection-hub.js` | 인물 프로필 격자(`CharInfoMenu_KeyPressed @0x2fb48`)에서 UP/DOWN 입력 시 `MenuFrame_keyUpDownRow @0x61690` 직후 `KeywordMenu_init @0x5a4d8`로 분기(`0x2fb98 -> 0x2fbdc`)해 `_iKeyOpenCnt`와 `_keyWordMenu` 배열 상태를 덮어써 손상시킴 | `CharInfoMenu` 상하 이동 시 `KeywordMenu_init` 호출을 건너뛰어 프로필 격자 이동 중 키워드 열람 상태와 목록 배열을 온전히 보존 |
| **ROP2-B17** | `S05-01 (3차)`, `S05-04 (3차)`, `S05-04 (2차)`, `S05-V02`, `S21-10`, `S22-01`, `S02-08`, `S19-11`, `S18-13`, `S21-V03 (3차)`, `S05-R7-01 (7차)` | `src/packs/rop2/core/{camera,cursor}.js`, `src/packs/rop2/render/{select,sprite}.js`, `src/packs/rop2/ui/{key-latch,quick-menu}.js`, `src/packs/rop2/ui/host/select.js`, `src/packs/rop2/host/{boot,world-input,frame-loop}.js` | 카메라 재정렬 후 이전 가장자리 커서 잔류/`DPY(50)` 오프셋, 거부된 `'3'` 키 타이머 일시정지 잔류, `x==0` 대기 터치 덮어쓰기, `colX=-1` 유령 충돌체/혼합 센티넬, 500ms 2중 시계 읽기 이동 누락, 렌더 꼬리 타이머 경고 소실, 문/가장자리 이탈 시 `lastDir` 지연 기록 반대 돌진 및 선택지 막대 포함 경계/여백 초과 | `Cursor_moveCenter` `checkMapEdge` 선행 및 `DPY(50)` 제거, 거부된 `'3'` 키 타이머 복원, `x>=0` 대기 터치 보호, 비활성 `colX=-1` 유령 충돌체 무효화 및 상호작용 배치 혼합 센티넬 유효 첫 셀 복원, 500ms 단일 시계 샘플, 렌더 꼬리 경고 보류·재무장, `lastDir` 선행 기록 및 배타적 선택지 히트박스(비선택 4px 여백) 적용 |
| **ROP2-B18** | `S06-04 (2차)`, `S11-04`, `S11-R7-01 (7차)`, `S11-R7-02 (7차)`, `S11-R7-03 (7차)`, `S11-R7-04 (7차)` | `src/packs/rop2/core/vm.js`, `src/packs/rop2/ui/{quick-menu,item-menu}.js`, `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/host/{quick-menu,frame-loop,input-router}.js` | 조합 실패 명령줄 `'분해'` 오표시, 2결과 조합 후 커서 범위 초과, 12칸 만석 시 `op31`/`op32`/분해 아이템 소실·가짜 팝업·`_quick[1]=-1`, 단독방 `전달` 진입·3번째 조합 슬롯 누락·`bagByte` 바이트 인덱싱, 장착 슬롯/스크롤/팝업 탭/`transferFlag==-2`/거절 시 `initUseData` 결함, `Recipe 27` 조합 불가 | 조합 실패 라벨 `'조합'` 보정, 2결과 커서 `countAll-2`, 만석 `op31`/`op32` 대기열(`pendingBagPickups`) 런 영속·재진입 중복 방지·재시작/초기화 비움 및 분해 공간 가드, `total`/하프워드/3슬롯 조합 미리보기/장착 슬롯·웹 퀵메뉴 `state.qm.active` 터치 복구(`P2-11`)·비방향키·상단 6탭·거절 시 조기 해제 보정, 대칭 `content.recipes` 폴백으로 `Recipe 27` 활성화 |
| **ROP2-B19** | `S07-V01 (4차)`, `S17-02 (2차)`, `S17-04 (3차)`, `S17-05 (2차)`, `S21-19`, `S22-11`, `S15-R7-01 (7차)`, `S15-R7-02 (7차)`, `S15-R7-03 (7차)`, `S08-R7-01 (7차)` | `src/packs/rop2/core/{collection,saves}.js`, `src/packs/rop2/ui/host/{saves,collection-hub,gameover,title}.js`, `src/packs/rop2/host/{state,save-flows,options,menus,run-lifecycle,input-router,session}.js` | 0바이트 `"at"` 헤더 유무 오판, 게임오버 저장중 터치의 완료 팝업 즉시 확인·닫힘 프레임 `-1` 뱅크·`op70` 완료 대기 생략, 만석 컬렉션/캐시샵 열쇠 아이템 소실·`_switchColl` 선점·무`"at"` 신규 `"at"` 생성, `'처음부터'` 삭제 후 첫 자동저장·`ResReQ`·`OptMenu`·캐시샵 저장/읽기 실패(`P2-10`) 처리 누락, `SaveEndSwitch` `showHero` 누락 | 유효 양수 `"at"` 검사, 저장완료 터치·텍스트·`op70` 확인 대기(배경 방 터치 선소비) 보정, 가방이 가득해 아직 지급하지 못한 허브 보상은 보류하고 `_switchColl` 비트를 세우지 않으며 실행 중인 게임이 없으면 `"ia"`만 저장하고, 저장이 거절된 타이틀 오프라인 상점 구매만 임시 열쇠와 수집 비트를 되돌리고, `'처음부터'` 컬렉션 열쇠(`130`..`132`)·`_switchColl` 유지 및 첫 자동저장 실패 시 `ia`/엔딩 보존/알림, `ResReQ`의 이전 방 재기록 제거(오프셋 7..9 `0` 고정), `showHero` 영속화, 저장·읽기(`P2-10`) 거부 알림 및 옵션 재시도 |
| **ROP2-B20** | `S07-03`, `S07-07`, `S07-08`, `S09-06`, `S07-30`, `S23-13`, `S08-05 (2차)`, `S08-09 (2차)`, `S10-11`, `S12-01`, `S12-02 (2차)`, `S01-V02 (2차)`, `S10-V01 (4차)`, `S12-R7-01 (7차)`, `S12-R7-02 (7차)`, `S12-R7-03 (7차)`, `S09-R7-01 (7차)` | `src/packs/rop2/host/boot.js`, `src/packs/rop2/render/{title,secondary,collection,menu,textbox}.js`, `src/packs/rop2/ui/{menu,secondary}.js`, `src/packs/rop2/ui/host/collection-hub.js` | 시작 메뉴 숨은 행 4/5 터치·타이틀 알파 폐기·방 제목 ASCII 절단·구매 확인/오프라인 버튼 Y=311·도움말 62px·state 5 우측 편향 정렬, 키워드 탭 포커스 매 프레임 리셋, 대사창 이전 `+0x8c` 상속 및 닫힌 상자 틱, 컬렉션 허브 키워드 푸터 공백, `'9'` 단축메뉴 닫기/누수/취소 코너 무반응, 오기재 미니맵 `b7`, 나레이션 mode 2 226px 폭/라인폭 오측정 | 메뉴/타이틀/도움말/구매 확인·오프라인 히트박스(`Y=312..328`, 상세 `311..328` 유지)·정렬·타이틀 알파·방 제목 전장 복원, `kwTab` 포커스 유지, 대사창 `+0x8c` 초기화 및 닫힌 상자 틱 생략, 허브 키워드 `accessByte==0` 우회, `'9'` 단축메뉴 닫기·탭 차단·취소 코너 활성화, 미니맵 `b7` 재매핑, mode 2 `tb.width` 및 `[start+a, start+b)` 보정 |
| **ROP2-B21** | `P2-S08-11`, `S01-01 (4차)`, `S06-01 (4차)`, `S07-01 (4차)`, `S07-02 (4차)`, `S07-V01 (3차)`, `S07-V02 (4차)`, `S08-11`, `S08-28`, `S09-13`, `S09-37`, `S10-04 (4차)`, `S12-02 (4차)`, `S15-13`, `S19-03 (3차)`, `S21-06 (4차)`, `S21-08 (4차)`, `S23-02 (3차)` | `src/packs/rop2/render/{title,secondary,collection,menu}.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/ui/host/{title,collection-hub}.js`, `src/packs/rop2/host/{options,run-lifecycle}.js` | `NetMenu_drawBox`/`drawOk`, `ResReQ_Render`, `CharDscMenu_drawText` 등이 `HF_SetColor` 없이 직전 화면(타이틀·옵션·퀵메뉴·입수/세이브 팝업·컬렉션 등)의 전역 `_fontColor` 펜 색상을 상속해 1프레임 또는 본문 색상이 회색/금색/녹색으로 변색됨 | `NetMenu`(상태 4/6/8/23), `ResReQ`(상태 1 본문), `CharDscMenu` 제목 및 컬렉션/메뉴 경계 렌더 진입 시 명시적으로 흰색(`#ffffff`) HF 펜을 초기화해 전역 펜 누출을 근절 |
| **ROP2-B22** | `S03-01 (2차)`, `S03-09`, `S04-04`, `S03-V01 (2차)`, `S04-06`, `S04-09`, `S04-V01 (2차)`, `S21-09 (4차)`, `S22-05 (3차)`, `S03-R7-01 (7차)`, `S04-R7-01 (7차)`, `S17-R7-01 (7차)` | `src/packs/rop2/core/{vm,sky}.js`, `src/packs/rop2/render/{room,effects,gameover,credits}.js`, `src/packs/rop2/host/frame-loop.js` | `op33` kind 3 엉뚱한 슬롯 초기화, 대화 중 효과 2회 합성, `op53` 반복 `on` 색상 무시, 알파 0 톤 블렌드 암화, 서클 100px 급암전, `op18` 다음 셀 고스트, 복귀 시 빈 LCD 텍스처 노출, `EvtSpr` 2슬롯 상한·조기 0 초기화, `op62` 종료 프레임 `step` 이중 가산·스킵 색상 누락, `op25` 하늘 `u8` 음수 붕괴·게임오버 90% 급암전·스태프롤 80% 밴드 캡 | kind 3 리소스 슬롯 초기화, 대화 중복 효과 억제, `op53` 색상 갱신, 알파 0 생략, 서클 20스텝 완주, `op18` `drawnCell` 재사용, 복귀 텍스처 보존, `EvtSpr` 슬롯 재사용·선해제, `op62` 조기 반환·스킵 색상/타겟 저장, `op25` 16비트 높이(50프레임 하한)·게임오버 0..100% 페이드·스태프롤 하단 밴드 대칭 `[70,80,90,100]` 적용 |
| **ROP2-B23** | `S13-07`, `S13-08`, `S14-01`, `S14-02`, `S14-R6-01 (6차)`, `S16-10`, `S13-R7-01 (7차)`, `S13-R7-02 (7차)`, `S13-R7-03 (7차)`, `S13-R7-04 (7차)` | `src/packs/rop2/core/minigames/{ana,balance,puzzle,timing,touch,index}.js`, `src/packs/rop2/ui/key-latch.js` | 아날로그 4번째 셀 누락·행 경계 토글·행 전환 시 회전 전이, 밸런스 우측 반동 3프레임 오이동, 퍼즐 1px 경계 중복·커서 상단 테두리 겹침, 타이밍 동일 프레임 승/패 SFX 중복·`OK`/방향키 오답 `100` 처리, `MiniGame_KeyReleased` 짧은 탭 유실 및 인트로 비게이트 키 입력 잠김 | 아날로그 마지막 셀 표시·배타적 행 터치·행 전환 회전 정산, 밸런스 반동 좌측 보정, 퍼즐 배타적 격자·`dy=1` 커서, 타이밍 승리 시 타임아웃 억제 및 미매핑 키(`100`) 무시, 미니게임 짧은 탭 보존 및 인트로 비게이트 키 래치 해제 |
| **ROP2-B24** | `S01-01 (5차)`, `S02-01 (5차)`, `S02-02 (5차)`, `S02-V01 (5차)`, `S02-V02 (5차)`, `S18-01 (4차)`, `S18-03 (4차)`, `S18-04 (4차)`, `S18-07 (3차)`, `S18-18`, `S18-V02` | `src/packs/rop2/core/{vm,saves}.js`, `src/packs/rop2/render/{room,select}.js`, `src/packs/rop2/ui/host/{saves,select}.js`, `src/packs/rop2/host/{frame-loop,save-flows,world-input,state}.js` | OS 벽시계(`ftime`) 역행 시 선택지·챕터·플레이타임·프레임 타이머에 음수 경과 시간이 누적·저장되거나 17초/만료 유예 발생, 오버듀 HUD 음수 초가 스프라이트 열 `-9`/콜론 픽셀로 깨져 그려짐 | 모든 시계 델타·저장/로드 플레이타임·랭크 워드에 비음수(`>= 0`) 클램프·단조 경과 보장을 적용하고, 오버듀 타이머 HUD 표시 전 잔여 시간을 `0`으로 고정 |
| **ROP2-B25** | `S16-R7-01 (7차)`, `S16-R7-02 (7차)` | `src/packs/rop2/core/audio.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/host/{menus,options}.js` | 무음 방(`requestedBgmIdx < 0`/`NULL` 클립)에서 수첩 닫기나 옵션 `CLR` 시 이전 BGM이 부활하고, 옵션 탭에서 `'1'`/`'3'` 키 또는 상단 탭 터치 이탈 시 `SM_loadBgSoundClip` 누락으로 수첩 전체 무음(`ROP2-B14` 우회) 및 `SM_ReleaseMenuSnd` 누락 발생 | 무음 방의 수첩 닫기·옵션 `CLR`·탭 전환 시 무음을 유지하고, 유음 방에서 옵션 탭 이탈 시에도 `SM_loadBgSoundClip`으로 BGM을 정상 복원하며 상단 탭 터치 시 메뉴 효과음을 정리 |
| **ROP2-B26** | [`P2-24`](rop2-original-bug-candidates.md#p2-24) | `src/packs/rop2/host/boot.js` (`paintDialogue`, `ending15TitleContrast`) | 내부 ID 15에서는 엔딩16이 주황색으로 보이고 `[농락]`은 흰색이라 흰 배경에 묻힌다. | 기본 모드에서는 흰 배경 위의 `[농락]`만 검은색으로 그린다. 엔딩16은 주황색을 유지하며, `strict-original` 모드이거나 `ROP2-B26`을 끄면 제목도 원래의 흰색으로 표시된다. |

### Pack 2 NetMenu 오프라인 정책 확정 (`ROP2-B04` + `ROP2-B10`)

원작 검은방 2의 SKT/KT 휴대폰 네트워크 서버(`DSP_Connect`, 랭킹 서버, SMS 동의 서버, 유료 아이템 결제 서버)는 웹 환경에서 오프라인이다. Pack 2는 다음의 일관된 **오프라인 연결-취소 및 상점·동의 처리 정책**을 확정한다.

1. **랭킹 접속 (`ROP2-B04`, `S23-23`)** — `patched` 모드에서 state 2(접속 중)의 `CLR` 키 및 오른쪽 아래 취소 코너 터치는 즉시 접속 시도를 중단하고 원본 타임아웃과 동일한 state 1(접속 실패/재시도 화면)로 전환한다. 60,000 ms 자동 타임아웃(`S18-17` 원본 타임아웃 주기)과 5 FPS `SPR_CONN` 애니메이션은 그대로 유지한다.
2. **데이터 관리 DSP 업로드 (`ROP2-B10`, `S23-02`)** — `patched` 모드에서 state 8(DSP 업로드 중)은 `CLR` 키, 취소 코너 터치, 또는 60,000 ms 경과 시 state 4(데이터 관리 안내)로 안전 탈출한다(원본 영구 소프트락 해소).
3. **데이터 관리 취소 터치 (`ROP2-B10`, `S08-21` / `S09-31` / `S23-07`)** — `patched` 모드에서 state 4/6의 오른쪽 아래 취소 코너 터치는 `CLR` 취소 동작으로 처리되며, 그 외 영역 터치는 원본과 동일하게 `OK`로 진행한다.
4. **오프라인 시뮬레이션 타이틀 캐시 샵·SMS 동의 (`S23-01` / `S23-03`, `ROP2-B19`)** — 제공된 APK의 오프라인 상점은 성공 응답으로 열쇠를 지급한다. ARM64 브리지가 두 번째 인자로 `0`을 전달하고 ARM32 `MTX_Result_CB`(`0x696f8`)는 `0` 또는 `-9`를 수락한다. 그러면 `NetMenu_buySuc`이 열쇠 `130`/`131`을 지급하고 상태 `37`/`38`로 진행하며 외부 결제는 일어나지 않는다. 웹 `patched` 모드는 오프라인 불가 안내(`T_CASH[11]`)와 지급 실패 경로인 만석(`bag-full`), 쓰기 거부(`save-failed`), 읽기 거부(`storage-read-failed`, `P2-10`)를 구분한다. 저장이 거절된 상점 구매만 임시로 넣은 열쇠와 `_switchColl` 비트를 되돌리며, 허브 보상 경로는 따로 둔다. SMS 동의는 `NetMenu_select` state 6에서 `<= 2`이면 state 20 안내를 열고 3 이상이면 건너뛴다. `sob` 바이트 11(`_iDidAgreeSmsCnt`)은 그대로 증가시키며 3으로 묶지 않는다.
5. **`strict-original` 모드** — 위 1~3번 보정과 `ROP2-B19` 상점 롤백을 비활성화해 원본 ARM32 state 2/4/6/8 및 상점·SMS 분기 흐름을 재현한다.

---

## 전체 153개 `ORIGINAL-BUG` 후보 분류 판정표 (2026-12-18)

요약 — 현재 승인 **143건**, 원본 유지 **10건**이다. 사전 승인 네 건을 포함한 정책 규칙은 **26개**다.

후속 후보 [P2-24 엔딩16 ‘농락’ 제목이 흰 배경에 가려지는 문제](rop2-original-bug-candidates.md#p2-24)는 2026년 12월 18일에 승인됐다.

| # | 후보 ID | 판정 | 매핑 규칙 / 분류 사유 |
|---|---|---|---|
| 1 | `P2-S06-18` | `Approved` | `ROP2-B15` — 앱 복귀 시 사용자 FPS 설정 유지 |
| 2 | `P2-S08-11` | `Approved` | `ROP2-B21` — ResReQ 완료 첫 프레임 HF 펜 흰색(`#ffffff`) 명시 설정 |
| 3 | `S01-01 (4차)` | `Approved` | `ROP2-B21` — NetMenu 본문 HF 펜 명시 초기화로 대화 색상 상속 차단 |
| 4 | `S01-01 (5차)` | `Approved` | `ROP2-B24` — OS 벽시계 역행 시 선택지·챕터·플레이타임 음수 경과 시간 `0` 클램프 |
| 5 | `S01-03 (2차)` | `keep-native` | C 힙 텍스트 뱅크 초과 복사 (JS 포트 `scenario.js`는 이미 안전, 비행동) |
| 6 | `S01-V02 (2차)` | `Approved` | `ROP2-B20` — 새 대사창 열기 시 이전 `+0x8c` 페이지 길이 초기화 |
| 7 | `S02-01 (5차)` | `Approved` | `ROP2-B24` — 시간제한 선택지 경과 시간 음수 클램프 |
| 8 | `S02-02 (5차)` | `Approved` | `ROP2-B24` — 수첩 진입 시 챕터 타이머·플레이타임 음수 증분 `0` 클램프 |
| 9 | `S02-03` | `Approved` | `ROP2-B07` — EventMgr 백그라운드 전환 시 시계 동결 |
| 10 | `S02-08` | `Approved` | `ROP2-B17` — 비활성 `colX=-1` 유령 충돌체 무효화 및 상호작용 배치 혼합 센티넬 유효 첫 셀 복원 |
| 11 | `S02-V01 (2차)` | `Approved` | `ROP2-B07` — `op48` 방 제목 배너 백그라운드 전환 시 시계 동결 |
| 12 | `S02-V01 (5차)` | `Approved` | `ROP2-B24` — 방 타이머 2차 샘플 역행 시 음수 델타 `0` 클램프로 만료 유예 방지 |
| 13 | `S02-V02 (5차)` | `Approved` | `ROP2-B24` — 챕터 경고 알람 일시정지 3차 샘플 음수 누적 `0` 클램프 |
| 14 | `S03-01 (2차)` | `Approved` | `ROP2-B22` — `Objects_setMotion` kind 3 오브젝트 자신의 스프라이트 리소스 슬롯 초기화 |
| 15 | `S03-09` | `Approved` | `ROP2-B22` — 대화 프레임 중복 `drawScreenEffect` 합성·진행 억제 |
| 16 | `S03-V01 (2차)` | `Approved` | `ROP2-B22` — `Map_setMapDelete` 연속 `on=1` 호출 시 새 색상 워드 갱신 |
| 17 | `S04-04` | `Approved` | `ROP2-B22` — 대화 프레임 이펙트 2회 합성 억제(프레임당 1회) |
| 18 | `S04-06` | `Approved` | `ROP2-B22` — 카메라 톤 알파 `0` 블렌딩 생략으로 투명 프레임버퍼 보존 |
| 19 | `S04-09` | `Approved` | `ROP2-B22` — 서클 클로즈 20스텝 완주(반지름 0까지 닫기) |
| 20 | `S04-V01 (2차)` | `Approved` | `ROP2-B22` — `op18` 지도 효과 재그리기 시 `drawnCell` 재사용(고스트 해소) |
| 21 | `S05-01 (3차)` | `Approved` | `ROP2-B17` — `Cursor_moveCenter` 후 `checkMapEdge` 선행으로 이전 가장자리 커서 잔류 해소 |
| 22 | `S05-03 (3차)` | `Approved` | `ROP2-B05` — 첫 프레임 `Cursor_checkObject` 선행으로 열린 문 OK 잠금 해소 |
| 23 | `S05-04 (2차)` | `Approved` | `ROP2-B17` — 거부된 `'3'` 퀵메뉴 키 시 챕터 타이머 일시정지 즉시 복원 |
| 24 | `S05-04 (3차)` | `Approved` | `ROP2-B17` — `Cursor_moveCenter` 월드 Y `DPY(50)` 오프셋 제거로 방 중앙 배치 |
| 25 | `S05-06 (2차)` | `Approved` | `ROP2-B06` — `1` 키 커서 전환 시 취소된 OK 래치(`+0x21`) 초기화 |
| 26 | `S05-08 (2차)` | `Approved` | `ROP2-B12` — 프로세스 시작 키 래치를 빈 값(`-9999`)으로 초기화 |
| 27 | `S05-V02` | `Approved` | `ROP2-B17` — `x == 0` 대기 터치 덮어쓰기 차단(좌측 경계 터치 보존) |
| 28 | `S05-V03` | `Approved` | `ROP2-B12` — 키 해제 시 `_isDoubleClick` 초기화로 오점프 방지 |
| 29 | `S06-01 (4차)` | `Approved` | `ROP2-B21` — 퀵메뉴 황금색 HF 펜 NetMenu 유출 차단 |
| 30 | `S06-04 (2차)` | `Approved` | `ROP2-B18` — 조합 실패(state 4) 명령줄 `'조합'`(인덱스 2) 정상 표시 |
| 31 | `S06-18` | `Approved` | `ROP2-B15` — 앱 복귀 시 사용자 게임 속도(FPS) 설정 유지 |
| 32 | `S06-20` | `Approved` | `ROP2-B09` — 옵션 효과음 OFF(`_isOnOffEff`) 설정 정상 적용 |
| 33 | `S07-01 (4차)` | `Approved` | `ROP2-B21` — 타이틀 설정 빠른 진입 시 NetMenu 흰색 HF 펜 명시 설정 |
| 34 | `S07-02 (3차)` | `Approved` | `ROP2-B15` — 새 게임 시작 시 진엔딩 클리어 플래그(`clearCount`) 초기화 |
| 35 | `S07-02 (4차)` | `Approved` | `ROP2-B21` — 컬렉션→빠른 다시하기 ResReQ 본문 흰색 HF 펜 명시 설정 |
| 36 | `S07-03` | `Approved` | `ROP2-B20` — 시작 메뉴 터치 영역 4행 제한으로 숨은 4/5번 행 입력 차단 |
| 37 | `S07-07` | `Approved` | `ROP2-B20` — 타이틀 프롬프트/PRESS 페이드 알파 계산값 정상 적용 |
| 38 | `S07-08` | `Approved` | `ROP2-B20` — 세이브 확인창 방 이름 전체 길이 표시(끝 ASCII 절단 해소) |
| 39 | `S07-13 (2차)` | `Approved` | `ROP2-B14` — 게임 시작 전 컬렉션 CharMenu 복귀 시 유령 BGM 0 재생 방지 |
| 40 | `S07-30` | `Approved` | `ROP2-B20` — 구매 확인·오프라인 버튼 터치 Y 좌표 `312..328` 정렬(상세 `311..328` 유지) |
| 41 | `S07-V01 (3차)` | `Approved` | `ROP2-B21` — 빠른 키보드 재시작 저장 완료 첫 프레임 흰색 HF 펜 설정 |
| 42 | `S07-V01 (4차)` | `Approved` | `ROP2-B19` — `GameData_isExistKGData` 유효 양수 `"at"` 데이터 존재 검사 |
| 43 | `S07-V02 (4차)` | `Approved` | `ROP2-B21` — `CharDscMenu` 프로필 상세 제목 흰색(`#ffffff`) 명시 설정 |
| 44 | `S08-01 (5차)` | `Approved` | `ROP2-B11` — NetMenu state-6 CLR 종료 시 수정된 옵션 `sob` 저장 |
| 45 | `S08-05 (2차)` | `Approved` | `ROP2-B20` — 도움말 본문 터치 높이 `90px`(`y<=302`) 확장으로 6번째 줄 포함 |
| 46 | `S08-09 (2차)` | `Approved` | `ROP2-B20` — NetMenu state 5 안내문 실제 인쇄 폭 기준 중앙 정렬 |
| 47 | `S08-11` | `Approved` | `ROP2-B21` — ResReQ 완료 첫 프레임 흰색 본문 펜 명시 설정 |
| 48 | `S08-21` | `Approved` | `ROP2-B10` — 데이터 관리 안내 취소 터치를 CLR 취소로 정상 처리 |
| 49 | `S08-28` | `Approved` | `ROP2-B21` — 옵션→데이터 관리 빠른 키 진입 시 흰색 HF 펜 명시 설정 |
| 50 | `S09-06` | `Approved` | `ROP2-B20` — 저장 미리보기 방 제목 끝 ASCII 글자 보존 |
| 51 | `S09-13` | `Approved` | `ROP2-B21` — Restart 완료 첫 프레임 흰색 HF 펜 명시 설정 |
| 52 | `S09-31` | `Approved` | `ROP2-B10` — 데이터 관리 안내 Cancel 영역 터치 시 CLR 취소 동작 |
| 53 | `S09-37` | `Approved` | `ROP2-B21` — SMS 실패 안내 첫 프레임 흰색 HF 펜 명시 설정 |
| 54 | `S10-01 (2차)` | `Approved` | `ROP2-B15` — 앱 복귀 시 50ms 강제 해제하여 선택지 수첩 종료 후에도 사용자 속도 유지 |
| 55 | `S10-02 (3차)` | `Approved` | `ROP2-B07` — 타이머 없는 선택지 백그라운드 전환 시 플레이타임 동결 |
| 56 | `S10-04` | `keep-native` | 15초 선택지 0초 내림 표시 시점 확정 (원본 초 내림 표시/타이밍 규칙) |
| 57 | `S10-04 (3차)` | `Approved` | `ROP2-B15` — 터치로 연 선택지 수첩에서 선택지 타이머 일시정지 유지 |
| 58 | `S10-04 (4차)` | `Approved` | `ROP2-B21` — 프로필 상세 고속 진입 시 흰색 제목 펜 명시 설정 |
| 59 | `S10-05 (4차)` | `Approved` | `ROP2-B13` — 빈 키워드 카테고리 진입 차단으로 `256` 비정상 번호 방지 |
| 60 | `S10-06 (4차)` | `Approved` | `ROP2-B13` — 빈 키워드 카테고리 상세 진입/커서 255 상태 방지 |
| 61 | `S10-11` | `Approved` | `ROP2-B20` — 키워드 첫 줄 UP 카테고리 탭 포커스(`_keyWordTab`) 유지 |
| 62 | `S10-V01` | `Approved` | `ROP2-B13` — 빈 키워드 카테고리 비정상 커서 이동 및 상세 진입 차단 |
| 63 | `S10-V01 (4차)` | `Approved` | `ROP2-B20` — 선택지 닫힘 페이드 중 닫힌 텍스트박스 `tickTextBox` 생략 |
| 64 | `S11-04` | `Approved` | `ROP2-B18` — 2개 결과 조합 후 선택 커서 `countAll-2` 보정으로 빈 슬롯 초과 방지 |
| 65 | `S11-19` | `Approved` | `ROP2-B13` — 퀵 인벤토리 음수 래핑 `+12` 보정으로 슬롯 11 누락 해소 |
| 66 | `S11-V01` | `Approved` | `ROP2-B13` — 퀵 전달 좌측 방향키(`-3`) 역방향 이동 보정 |
| 67 | `S12-01` | `Approved` | `ROP2-B20` — 키워드 렌더 프롤로그의 카테고리 탭 포커스 강제 리셋 제거 |
| 68 | `S12-02 (2차)` | `Approved` | `ROP2-B20` — 키워드 첫 줄 UP 시 `_keyWordTab` 유지로 탭 포커스 UI 표시 |
| 69 | `S12-02 (4차)` | `Approved` | `ROP2-B21` — 컬렉션·공책 자식 렌더러 경계 HF 펜 흰색 복원 |
| 70 | `S13-01` | `keep-native` | 타이밍 미니게임 1초 미만 정수 초 내림 만료 (`S14-05` 동일, 원본 난이도/타이밍 규칙) |
| 71 | `S13-02` | `Approved` | `ROP2-B13` — 미니게임 8번에서 다섯 키를 모두 입력한 직후 한 번 더 누른 키의 HP·첫 판정 바이트 덮어쓰기 방지 |
| 72 | `S13-06` | `Approved` | `ROP2-B08` — 미니게임 팝업 상태 앱 복귀 시 챕터 타이머 일시정지 유지 |
| 73 | `S13-07` | `Approved` | `ROP2-B23` — 아날로그 자물쇠 회전 마지막 셀(`frame <= maxFrame`) 정상 표시 |
| 74 | `S13-08` | `Approved` | `ROP2-B23` — 아날로그 자물쇠 비행간 행 경계·선택 행 건너뜀 해소 |
| 75 | `S13-V01` | `Approved` | `ROP2-B15` — 미니게임 복귀 시 20fps 강제 고정 대신 사용자 프레임 속도 유지 |
| 76 | `S13-V01 (2차)` | `Approved` | `ROP2-B07` — 미니게임 로더(`op20`) 백그라운드 전환 시 플레이타임 동결 |
| 77 | `S14-01` | `Approved` | `ROP2-B23` — 밸런스 미니게임 우측 벽 반동(`mode -2..-4`) 좌측 이동 보정 |
| 78 | `S14-01 (2차)` | `Approved` | `ROP2-B13` — 퍼즐 지연 교환 직후 새로 잡은 타일 선택(`held`) 보존 |
| 79 | `S14-02` | `Approved` | `ROP2-B23` — 퍼즐 내부 격자 경계 배타적(`x < x0+34, y < y0+34`) 타일 히트박스 |
| 80 | `S14-03 (3차)` | `keep-native` | 밸런스 성공 판정 우측 첫 빨간 픽셀 허용 (플레이어 유리 원본 판정 기하) |
| 81 | `S14-05` | `keep-native` | 1초 미만 미니게임 타이머 조기 만료 (`S13-01` 동일, 원본 난이도/타이밍 규칙) |
| 82 | `S15-05` | `Approved` | `ROP2-B15` — 새 게임 시작 시 이전 런 `listUpCharBytes` 목록 초기화 |
| 83 | `S15-13` | `Approved` | `ROP2-B21` — 다시 시작 저장 완료 첫 프레임 흰색 폰트 색상 설정 |
| 84 | `S16-01 (2차)` | `Approved` | `ROP2-B14` — 사운드 옵션 토글 시 모든 활성 중첩 SFX 볼륨 일괄 갱신 |
| 85 | `S16-01 (3차)` | `Approved` | `ROP2-B14` — 새 BGM 핸들 로드 후 정지/해제/숨김 시 이전 고아 BGM 핸들도 정지 |
| 86 | `S16-02 (2차)` | `Approved` | `ROP2-B14` — 타이틀 설정 BGM ON→CLR 시 이전 방 BGM 대신 메인메뉴 BGM 0 유지 |
| 87 | `S16-02 (4차)` | `Approved` | `ROP2-B14` — 고아 BGM 핸들 차단 및 볼륨 변경 시 살아있는 BGM/SFX 일관 동기화 |
| 88 | `S16-07` | `Approved` | `ROP2-B14` — 정지된 BGM과 동일한 트랙 재요청 시 클립 재로드·재생 |
| 89 | `S16-08` | `Approved` | `ROP2-B14` — 50번 방 미니게임 복귀 시 무음 헤더 뒤 진입 스크립트 op66(2) 정상 재생 |
| 90 | `S16-09` | `Approved` | `ROP2-B14` — BGM 비활성화 구간 경과 후 재활성화 시 최신 `requestedBgmIdx` 복원 |
| 91 | `S16-10` | `Approved` | `ROP2-B23` — 타이밍 마지막 순간 성공(`success`) 시 동일 프레임 실패 팝업·중복 SFX 억제 |
| 92 | `S16-11` | `Approved` | `ROP2-B14` — 중첩 동일 SFX 음소거/볼륨 변경 시 이전 스트림 포함 전체 제어 |
| 93 | `S16-12` | `Approved` | `ROP2-B14` — 무음 구간/인게임 메뉴 앱 복귀 시 NULL 클립 유령 BGM 0 재시작 차단 |
| 94 | `S16-V01 (2차)` | `Approved` | `ROP2-B14` — 비게임 컬렉션 CharMenu 앱 복귀 시 메인메뉴 BGM 0 유령 재생 차단 |
| 95 | `S17-02 (2차)` | `Approved` | `ROP2-B19` — 저장중(`saveStep!=1`) 래치 터치 무시로 완료 팝업 조기 닫힘 방지 |
| 96 | `S17-04 (3차)` | `Approved` | `ROP2-B19` — 콜렉션 저장 완료 팝업 닫힘 프레임 유효 완료 문구 유지 |
| 97 | `S17-05 (2차)` | `Approved` | `ROP2-B19` — 엔딩 `op70` 콜렉션 저장 완료 팝업 확인 대기 후 `op24` 복귀 |
| 98 | `S18-01 (4차)` | `Approved` | `ROP2-B24` — 저장·로드·Continue·방 이동 시 음수 플레이타임/랭크 `0` 하한 |
| 99 | `S18-03 (4차)` | `Approved` | `ROP2-B24` — 오버듀 타이머 HUD 남은 시간 `0` 클램프로 콜론 픽셀 래핑 방지 |
| 100 | `S18-04` | `Approved` | `ROP2-B07` — EventMgr·사운드 전용 메뉴 앱 숨김 동안 물려받은 시계 동결 |
| 101 | `S18-04 (4차)` | `Approved` | `ROP2-B24` — 앱 숨김/복귀 시 벽시계 역행 음수 델타 `0` 클램프 |
| 102 | `S18-07 (3차)` | `Approved` | `ROP2-B24` — 프레임 도중 벽시계 역행 시 음수 경과 `0` 클램프 |
| 103 | `S18-09` | `Approved` | `ROP2-B08` — 백그라운드 전환 중 시간제한 미니게임 카운트다운 동결 |
| 104 | `S18-13` | `Approved` | `ROP2-B17` — `Cursor_moveAndCheck` 500ms 단일 시계 샘플로 0px 이동 누락 방지 |
| 105 | `S18-17` | `keep-native` | 오프라인 네트워크 60초 타임아웃 대기 (`ROP2-B04`/`ROP2-B10` 즉시 취소 제공, 타임아웃 본체는 원본 유지) |
| 106 | `S18-18` | `Approved` | `ROP2-B24` — 프레임 타이머 스케줄링 단조/비음수 경과 보장 |
| 107 | `S18-V02` | `Approved` | `ROP2-B24` — 만료 첫 렌더 남은 시간 `0` 클램프로 음수 스프라이트 열(`-9`) 방지 |
| 108 | `S19-03 (3차)` | `Approved` | `ROP2-B21` — 옵션 재진입 미렌더 상태 NetMenu 흰색 HF 펜 설정 |
| 109 | `S19-11` | `Approved` | `ROP2-B17` — 가스실 NPC `colX=-1` 센티넬 무효화로 환풍구 가림 해소 |
| 110 | `S21-06 (4차)` | `Approved` | `ROP2-B21` — 월드 퀵세이브 팝업 경계 전역 HF 펜 오염 차단 |
| 111 | `S21-08 (4차)` | `Approved` | `ROP2-B21` — 입수 팝업 경계 전역 HF 펜 오염 차단 |
| 112 | `S21-09 (4차)` | `Approved` | `ROP2-B22` — 숨김·복귀 시 이전 LCD 프레임 보존으로 빈 텍스처 덮어쓰기 방지 |
| 113 | `S21-10` | `Approved` | `ROP2-B17` — 좌측 끝 `x=0` 대기 터치 덮어쓰기 차단(좌측 경계 보존) |
| 114 | `S21-19` | `Approved` | `ROP2-B19` — 엔딩 콜렉션 저장 완료 팝업 확인 입력 대기 후 메인메뉴 복귀 |
| 115 | `S21-V01` | `Approved` | `ROP2-B12` — 백그라운드 전환 시 눌려있던 방향키 래치 강제 해제 |
| 116 | `S21-V03 (3차)` | `Approved` | `ROP2-B17` — 렌더 꼬리 월드 OK 이벤트 시작 시 챕터 타이머 경고 보류·재무장 |
| 117 | `S22-01` | `Approved` | `ROP2-B17` — 좌측 가장자리 `x=0` 대기 터치 덮어쓰기 차단 |
| 118 | `S22-02` | `keep-native` | DEX float32 터치 투영 반올림 1px 경계 (1px 터치 투영 패리티) |
| 119 | `S22-03` | `keep-native` | 그리기 오프셋 정수 절단 vs 터치 여백 float 차이 (서브픽셀 패리티) |
| 120 | `S22-05 (3차)` | `Approved` | `ROP2-B22` — 일시정지 복귀 시 빈 LCD 텍스처 1프레임 표시 방지 |
| 121 | `S22-11` | `Approved` | `ROP2-B19` — 저장중 마지막 프레임 터치의 완료 팝업 즉시 확인 차단 |
| 122 | `S23-02` | `Approved` | `ROP2-B10` — 데이터 관리 DSP 업로드 state 8 소프트락 탈출(CLR/취소 터치/60s 타임아웃) |
| 123 | `S23-02 (3차)` | `Approved` | `ROP2-B21` — NetMenu state 4/6/8/23 본문 명시적 흰색 HF 펜 설정 |
| 124 | `S23-07` | `Approved` | `ROP2-B10` — 데이터 관리 안내 취소 코너 터치를 CLR 취소로 보정 |
| 125 | `S23-13` | `Approved` | `ROP2-B20` — 구매 확인·오프라인 히트박스 `Y=312..328` 정렬(상세 `311..328` 유지) |
| 126 | `S24-01 (4차)` | `Approved` | `ROP2-B12` — 월드 틱 사이 눌렀다 뗀 원샷 키를 다음 `KeyProc`까지 보존 |
| 127 | `S09-R6-02 (6차)` | `keep-native` | `HF_GetByteLenPrintable` vs `HF_DrawTextAnchorH2` Loop 2 CTT 이스케이프·폭 초과 순서 불일치 (코퍼스 4줄 넘침 0건, 비파괴 1줄 경계 quirk) |
| 128 | `S10-R6-01 (6차)` | `keep-native` | `EventMgr_drawSelect @0x3dc24 bls` 분기로 `EventMgr_STimerOff` 미도달 (`i/IMG_STIMER` C 리소스 누수, JS 포트 안전·비파괴) |
| 129 | `S12-R6-01 (6차)` | `Approved` | `ROP2-B16` — 인물 프로필 격자(`CharInfoMenu`) UP/DOWN 입력 시 `KeywordMenu_init` 호출에 의한 키워드 상태 손상 방지 |
| 130 | `S14-R6-01 (6차)` | `Approved` | `ROP2-B23` — 퍼즐 커서 상단 내부 하이라이트 `dy=1` 보정으로 외곽 테두리 보존 |
| 131 | `S03-R7-01 (7차)` | `Approved` | `ROP2-B22` — `EventMgr_loadEvtSpr` 2슬롯 상한(`sid 141` `op13` 3/4번 누락) 슬롯 재사용 및 `EventMgr_initValue` 선해제 |
| 132 | `S04-R7-01 (7차)` | `Approved` | `ROP2-B22` — `Map_procCamera` state 18(`op62`) 종료 `step` 이중 가산 방지 및 `#` 스킵 중 `color`/`target` 저장 |
| 133 | `S05-R7-01 (7차)` | `Approved` | `ROP2-B17` — `Cursor_moveAndCheck` `lastDir` 선행 기록(반대 돌진 방지) 및 `EventMgr_checkTouchSelect` 배타적 경계/비선택 4px 여백 |
| 134 | `S08-R7-01 (7차)` | `Approved` | `ROP2-B19` — `NewGame` 삭제·`ResReQ` 자동저장(이전 방 재기록 제거)·`OptMenu` 저장 실패 안내/재시도 및 `P2-10` 거부된 읽기 처리 |
| 135 | `S09-R7-01 (7차)` | `Approved` | `ROP2-B20` — `EventMgr_drawText` mode 2 `tb.width`(`200px`) 폭 측정 및 `HF_GetLineWidth` `start` 오프셋 반영 |
| 136 | `S11-R7-01 (7차)` | `Approved` | `ROP2-B18` — 12칸 만석 시 `op31`/`op32` 대기열 지연 지급 및 `ItemPop_processItemDisAsm` 공간 가드 |
| 137 | `S11-R7-02 (7차)` | `Approved` | `ROP2-B18` — 단독방 `QuickMenu` `전달` 진입 차단, 3번째 조합 슬롯 미리보기 복원 및 하프워드(`itemAt`) 검사 |
| 138 | `S11-R7-03 (7차)` | `Approved` | `ROP2-B18` — `QuickMenu` 장착 슬롯·`useData[1]`(`Cursor_changeItem`→`GameData_changeUseItem`)·스크롤 비방향키·`P2-11` 웹 터치 복구 및 `ItemMenu` 팝업/거절 보정 |
| 139 | `S11-R7-04 (7차)` | `Approved` | `ROP2-B18` — 대칭 `content.recipes` 폴백으로 출하 누락 `Recipe 27`(`118+114 -> 133`) 조합 활성화 |
| 140 | `S12-R7-01 (7차)` | `Approved` | `ROP2-B20` — 무`"at"` 컬렉션 허브 키워드 스토리 분류 `0/1/2` 푸터 `accessByte==0` 우회 표시 |
| 141 | `S12-R7-02 (7차)` | `Approved` | `ROP2-B20` — `'9'` 키워드 단축메뉴 `'9'` 닫기·`'1'`/`'3'` 탭 차단(`_isQuickIn`) 및 `취소` 코너 터치 활성화 |
| 142 | `S12-R7-03 (7차)` | `Approved` | `ROP2-B20` — 출하 씬 헤더 `header.b7`(`_iMiniMapIdx`) 오기재 재매핑(갑판 `->40`, `sid 63->26`, `sid 150->28`) |
| 143 | `S13-R7-01 (7차)` | `Approved` | `ROP2-B23` — `MiniGame_KeyReleased` 미소비 짧은 키 입력 보존(`ROP1-B45` 계통) |
| 144 | `S13-R7-02 (7차)` | `Approved` | `ROP2-B23` — `MiniGame_KeyProc` 인트로 팝업 비게이트 키 입력 후 `_iKeyCode` 래치 해제 |
| 145 | `S13-R7-03 (7차)` | `Approved` | `ROP2-B23` — 타이밍(`slots 4/8`) `OK`/방향키 등 미매핑 키(`100`) 무시로 오답 HP 차감 방지 |
| 146 | `S13-R7-04 (7차)` | `Approved` | `ROP2-B23` — 아날로그 자물쇠(`slots 0/1`) 행 전환 시 진행 중 회전 정산(`mode=-1`) |
| 147 | `S15-R7-01 (7차)` | `Approved` | `ROP2-B19` — 가방 만석으로 아직 지급하지 못한 허브 보상 보류·`_switchColl` 비트 미설정·`"ia"` 단독 저장, 저장이 거절된 타이틀 오프라인 상점 구매의 임시 열쇠·수집 비트 롤백 |
| 148 | `S15-R7-02 (7차)` | `Approved` | `ROP2-B19` — `'처음부터'` 열쇠(`130`..`132`)와 수집 비트(`_switchColl`) 유지, 일반 아이템 초기화 및 첫 자동저장 실패 시 `ia`·엔딩 보존/알림 |
| 149 | `S15-R7-03 (7차)` | `Approved` | `ROP2-B19` — `GameData_SaveEndSwitch` 엔딩/게임오버 저장 시 `_switchShowHero` 영속화 |
| 150 | `S16-R7-01 (7차)` | `Approved` | `ROP2-B25` — 무음 방 수첩 닫기 및 옵션 `CLR` 시 이전 BGM 부활 차단 |
| 151 | `S16-R7-02 (7차)` | `Approved` | `ROP2-B25` — 옵션 `'1'`/`'3'` 키·상단 탭 터치 이탈 시 BGM 재로드/복원 및 메뉴 효과음 정리 |
| 152 | `S17-R7-01 (7차)` | `Approved` | `ROP2-B22` — `EventMgr_loadSkyImg` 16비트 높이(50프레임 하한), 게임오버 `0..100%` 페이드 및 스태프롤 하단 밴드 대칭 |
| 153 | `P2-24` | `Approved` | `ROP2-B26` — `[농락]`만 검은색으로 그린다. |

---

## 2026-12-17 후속 검증

당시 기준 후보 152건 중 `Approved` 142건과 `keep-native` 10건으로 집계했다. 사전 승인 4건(`ROP2-B01`~`ROP2-B04`)은 이 집계에서 제외했다. 보정 규칙 25개(`ROP2-B01`~`ROP2-B25`)와 각 후보의 판정은 그대로였다.

### P2-10 저장을 읽지 못한 뒤 기존 기록을 덮어쓰는 문제

`S08-R7-01`을 검토하다가 원본의 저장 오류를 추가로 확인했다. 소스 주석과 테스트에서는 이를 `P2-10`으로 부르며 기존 `ROP2-B19` 안에서 보정한다. 원본 ARM32 바이너리를 에뮬레이터에서 모의 파일 오류 조건으로 실행한 결과도 함께 확인했다. 실험은 읽기 1회 실패 뒤 쓰기 성공 조건으로 한정한다. 발생 빈도 추정이나 가능한 모든 오류 조건에 대한 결론으로 넓히지 않는다.

- **상점 구매** 밸브(4)가 든 가방으로 `130`번 열쇠를 받으면 정상적으로는 `[4, 130]`이 저장된다. 그러나 25B `ia` 읽기가 먼저 실패하면 `GameData_LoadItemData` 주소 `0x40d8c`에서 가방이 비워지고 `NetMenu_buySuc`이 `[130]`만 저장한다. `131` 구매도 `[131]`만 남는다. `MX_sdLoadData` 오류는 헤더에서 `-1102`, 열기에서 `-1106`이다.
- **게임 오버** `GameData_SaveEndSwitch` 경로는 주소 `0x41558`, `0x41694`, `0x4164c` 순으로 이어진다. `at` 읽기가 실패하면 508B `at`를 다시 써 직전 31번, 49번 위치가 0으로 바뀔 수 있다.
- **sob 옵션** `sob`만 읽을 수 없으면 기본값이 기존 옵션을 덮는다.
- **웹판 저장** 원본의 `at`·`ia`·`sob`는 각각 파일이다. 웹판은 `at`와 `ia`를 JSON 저장값 `roomofprey2.save.at` 한 키에 함께 둔다. 읽기가 거절됐는데도 빈 기록으로 간주해 새 값을 쓰면 가방과 진행 기록을 함께 잃을 수 있다.
- **보정 범위** `patched`는 읽기 중 예외를 `status === 'error'`로 보고 실제 저장 없음 `status === 'absent'`·손상과 구분한다. 병합·덮어쓰기를 막고 실패를 알리며 `throwOnError` 옵션을 쓴다. `strict-original`은 원본 누락 흐름을 유지한다.
- **복원 한계** 복원 쓰기까지 연달아 실패하면 여러 저장 키를 함께 되돌리지 못할 수 있다.

**관련 파일** `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/ui/host/title.js`, `src/packs/rop2/host/state.js`, `src/platform/adapters/storage-local.js`, `tests/unit/rop2/rop2-host-stack.test.js`, `tests/unit/rop2/rop2-host-acquisition-title.test.js`.

### 새 게임·다시하기·옵션 저장 `ROP2-B19`

- **열쇠 승계 `S15-R7-02`** 원본, `strict-original`, `patched` 모두 `처음부터` 시작 때 수집 열쇠 `130`, `131`, `132`를 유지했다. `ia[24]`의 `_switchColl`도 유지했고 빈 가방에서도 플래그만 따로 보존했다. 시작에 성공하면 일반 아이템만 초기화했다.
- **정책 호출** 실제 열쇠 유지 동작은 원본과 웹 양쪽에서 발생한다. `patched` 새 게임은 읽기가 성공한 뒤 `GameData_LoadGame:newgame-preserve-ia` 기록을 남긴다. 저장된 아이템과 진행 기록이 없어도 이 기록은 남는다. 이때 `hasStoredItem`과 `hasStoredRun`은 모두 거짓이다. 그래서 이 기록만으로 키가 있었다고 말할 수는 없다. `GameData_LoadGame:newgame-reset-ia`는 남은 열쇠나 수집 플래그가 있을 때만 남는다. 두 기록은 가방을 바꾸지 않는다. 보존된 열쇠에 관한 개발자 의도는 미확인이다.
- **삭제 확인과 첫 저장** `처음부터` 진행 삭제를 승인하면 `confirm:newGame:delete` 확인 뒤 첫 자동저장에 앞서 기존 `at` 진행 기록이 지워진다. `patched`에서 첫 자동저장이 거절되면 `ia` 열쇠, 기존 프로필, `sob` 엔딩을 보존하며 사용자가 이미 확인한 이전 진행 삭제는 되돌리지 않는다. `저장 실패` 알림을 표시한다.
- **다시하기 안내 `ResReQ`** 자동저장이 성공한 뒤 `저장했습니다.` 안내가 떠 있다. 안내 도중 화면을 닫아도 저장 레코드 오프셋 7..9는 `0, 0, 0`으로 유지된다. `mapId`, `mapTitleIdx`, `miniMapIdx`가 모두 0이다. 이전 방 정보를 다시 쓰던 웹 전용 후속 쓰기는 제거했다.
- **OptMenu 저장 거절** 옵션 저장이 거절되면 `patched`는 `저장 실패`를 알린다. 재시도 값 `pendingProfileSave`를 둔다. 손대지 않은 엔딩, SMS 카운트, 토글은 보존한다.

**관련 파일** `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/host/run-lifecycle.js`, `src/packs/rop2/ui/host/title.js`, `src/packs/rop2/host/state.js`, `src/packs/rop2/host/save-flows.js`, `src/packs/rop2/host/options.js`, `src/packs/rop2/host/menus.js`, `src/packs/rop2/host/session.js`.

### 오프라인 상점과 허브 보상 `ROP2-B19`

- **오프라인 모의 지급** 제공된 APK의 ARM64 브리지는 값 `0`을 전달한다. ARM32 콜백 `MTX_Result_CB` 주소 `0x696f8`는 `0` 또는 `-9`를 성공으로 처리한다. 구매 항목에 따라 열쇠 `130` 또는 `131` 중 하나를 받고 상태 `37` 또는 `38`로 간다.
- **웹판 실패 구분** 웹판 `patched`는 `T_CASH[11]` 오프라인 불가 안내, 가방 만석 `bag-full`, 쓰기 거절 `save-failed`, 읽기 거절 `storage-read-failed`를 별개 결과로 구분한다. 저장이 거절된 구매만 임시 열쇠·`_switchColl` 비트를 되돌린다.
- **허브 보상 `S15-R7-01`** 상점 구매와 별도로 처리한다. 가방이 가득하면 아직 지급하지 못한 보상을 보류하고 `_switchColl` 비트는 세우지 않는다. 공간이 생겨 지급한 보상은 이후 저장이 실패해도 세션에 남는다. 실패 표시·재저장 요청이 남으면 다음 저장에 포함될 수 있다.

### 퀵메뉴와 입력 처리

- **P2-11 웹 퀵메뉴 `ROP2-B18`** 웹 퀵메뉴는 래퍼 `state.qm`을 받았다. 활성 요소 `state.qm.active`를 받지 못해 실제 터치 장착·조합이 되지 않았다. 지금은 `state.qm.active`를 넘겨 복구했다. 레거시 `ItemMenu` QA 순서는 그대로 따로 둔다. 전달은 `routeRop2SavedInputTap`이 맡는다.
- **장착 주소 `S11-R7-03` `ROP2-B18`** 주소 `0x6e428`은 `QuickMenu_getItemIdx` 내부 주소이고 이 함수는 `0x6e3f4`에서 시작한다. 실제 장착 변경은 `Cursor_changeItem` 주소 `0x31198`에서 `GameData_changeUseItem` 주소 `0x4202c`로 이어진다. 기존 정책 항목 이름은 유지했다.
- **가방 12칸 만석 지연 지급 `ROP2-B18`** 가방 12칸을 모두 채운 시험 조건에서 지연 획득 `pendingBagPickups`는 진행 기록과 함께 저장된다. 장면에 다시 들어가면 중복을 제거한다. 다시하기·초기화에서는 비워진다.
- **미니게임 8번 추가 입력 `S13-02` `ROP2-B13`** 사용자가 다섯 키를 모두 입력한 직후 한 번 더 누르면 원본은 `pos=5`에서 경계를 넘는다. `flag[5]`는 체력 바이트 `+0x56`을 덮고 `frame[5]`는 첫 판정 바이트 `+0x51`을 0으로 만든다. `ROP2-B13`은 이 입력을 차단한다.
- **문 재검사 `S05-03` `ROP2-B05`** 첫 프레임 문 재검사가 건너뛰어졌다. `boot.js`가 `cursorHandoffRescan`을 노출하지 않았고 `frame-loop.js`의 기존 호출이 실행되지 않았다. 이제 연결되어 `patched`에서는 터치보다 먼저 실행되고 `GameFrame_KeyProc`보다도 먼저 실행된다.
- **엔딩 완료 터치 `S21-19` `ROP2-B19`** `patched`는 엔딩 컬렉션 저장 완료 팝업의 확인 터치를 배경 방보다 먼저 소비한다.

**관련 파일** `src/packs/rop2/host/input-router.js`, `tests/unit/rop2/rop2-host-input.test.js`, `src/packs/rop2/core/vm.js`, `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/core/minigames/timing.js`, `src/packs/rop2/host/boot.js`, `src/packs/rop2/host/frame-loop.js`, `src/packs/rop2/host/run-lifecycle.js`.

### 화면 좌표와 시계

- **69번 방 event13 `S02-08`·`S19-11`·`ROP2-B17`** `69`번 방에서 기어를 맨손으로 조사해 스위치 `382`가 켜진 뒤에도 인물 `5`가 아이템 `88`을 사용해 `event13`을 실행할 수 있다. 성공하면 스위치 `303`이 켜진다. `resolvePlacedSpriteCollision`은 배치별 혼합 `colX=-1` 센티넬에서 첫 셀의 유효한 충돌 영역을 복원하고 비활성 영역은 구분해 억제한다.
- **구매 버튼 좌표 `S07-30`·`S23-13`·`ROP2-B20`** 구매 확인·오프라인 버튼은 `y=312..328`이다. 상세 `detail`은 `311..328`을 유지한다.
- **DEX 투영 `S22-02`·`S22-03`** 팩 2 전용 DEX 입력·표시 변환을 연결했다. 판정은 `keep-native`로 유지했다.
- **프레임 중 시계 역행 `S18-07`·`ROP2-B24`** 프레임 중간에 시계가 거꾸로 가면 `MC_knlSetTimer:align-rollback-sample` 재샘플 보정을 적용한다.
- **옵션 재진입 글자색 `S19-03`·`ROP2-B21`** 미니맵에서 옵션으로 이동한 직후 옵션 화면이 그려지기 전에 `NetMenu`에 들어간다. 이 경우 `strict-original`은 이전 HF 펜 색상을 이어받고 `patched`는 흰색으로 다시 지정한다. 별도 경로에서는 `NetMenu` 상태 `5`에서 `아니오`를 고르고 `CLR`로 돌아온 뒤 옵션 화면이 다시 그려지기 전에 바로 다시 들어간다. 원본 ARM32는 흰색 `0xffff`를 이어받았지만 기존 `strict-original` 웹판은 회색 `#4c4c4c`를 잘못 유지했고 `patched`는 흰색으로 다시 지정했다. `src/packs/rop2/ui/menu.js`의 닫기 함수는 `NetMenu` 펜 색상을 옵션과 HF 펜 양쪽에 복사한다. 고정색으로 되돌리지는 않으므로 이 경로도 원본처럼 양쪽 모드에서 흰색으로 보인다.

**관련 파일** `src/packs/rop2/render/sprite.js`, `src/packs/rop2/render/title.js`, `src/render/rop1-display.js`, `src/runtime/shell.js`, `src/packs/rop2/host/session.js`, `src/packs/rop2/host/frame-loop.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/host/options.js`.

---

## 검증 참고

- `tests/unit/platform/platform-tooling-p1.test.js`는 규칙 26개가 등록됐는지 검사한다. `patched`에서는 규칙이 켜지고 `strict-original`에서는 규칙이 꺼지는지도 검사한다. [rop2-original-bug-candidates.md](rop2-original-bug-candidates.md)와 이 문서의 후보 ID 153개는 서로 같고 승인된 ID 143개는 `src/packs/rop2/core/patches/policy.js`의 목록과 같다. 또한 `ROP2-B15`의 명단 초기화와 `clearCount` 초기화를 `ROP2-B19`의 새 게임 저장 기록과 함께 검사한다.
- `tests/unit/rop2/rop2-native-p1.test.js` B26 렌더링 회귀 검사는 통과했다. 실제 스크립트, 폰트를 쓴 별도 브라우저 검사에서도 검은색 제목과 주황색 유지를 확인했다. `strict-original`과 `ROP2-B26` 끔 상태는 서로 일치했다.
- `tests/unit/rop2/rop2-round6-cleanroom.test.js`는 6차 클린룸 감사의 `ROP2-B16`(`S12-R6-01 (6차)`) 이중 모드 동작과 6차 회귀 불변식을 검증한다.
- `tests/unit/rop2/rop2-round7-original-bug-fixes.test.js`, `tests/unit/rop2/rop2-host-stack.test.js`, `tests/unit/rop2/rop2-host-input.test.js`, `tests/unit/rop2/rop2-host-acquisition-title.test.js`는 7차 클린룸 보정(`ROP2-B17`..`ROP2-B25`), `P2-10` 저장소 읽기·쓰기 거부 및 복구, `P2-11` 웹 퀵메뉴 터치 라우팅, `S15-R7-02` 새 게임·`ResReQ`·`OptMenu`·오프라인 샵 분기, `S21-19` 완료 팝업 터치 선소비를 검증한다.
- `tests/unit/rop2/rop2-parity-p2.test.js`는 `ROP2-B01`의 원본 멈춤 경로와 5개 op63 스크립트 지점을 고정한다.
- `tests/unit/rop2/rop2-domain-p8.test.js`, `tests/unit/rop2/rop2-host-acquisition-title.test.js`, `tests/unit/platform/platform-tooling-p1.test.js`는 `ROP2-B04` 오프라인 랭킹 취소 정책과 `ROP2-B10` NetMenu state 4/6/8 오프라인 탈출 정책을 고정한다.
