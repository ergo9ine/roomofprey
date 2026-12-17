# ROP2 승인된 원본 동작 개선 (Pack 2 Patch Policy & 152-Candidate Disposition)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 2(`Pack 2`)에서 **선언적 패치 정책(`src/packs/rop2/core/patches/policy.js`)** 하에 원본 ARM32 APK(`assets/guest/libroomofprey2.arm32`)와 다르게 처리하는 승인된 동작 개선(`ROP2-B01`..`ROP2-B25`)과, 1–7차 클린룸 감사에서 수집된 152개 `ORIGINAL-BUG` 후보 전체의 2026-11-27 최종 행동·품질 통합 분류 판정을 기록한다.

## 런타임 정책 (`RoP2PatchPolicy`)

- **모듈**: `src/packs/rop2/core/patches/policy.js` (`createRoP2PatchPolicy`, `DEFAULT_ROP2_PATCH_POLICY`, `STRICT_ORIGINAL_ROP2_POLICY`, `applyRoP2Patch`, `ROP2_APPROVED_PATCHES`)
- **`strict-original` 모드**: 모든 `ROP2-B01`..`ROP2-B25` 패치를 비활성화하여 ARM32 ELF 원본 동작을 1:1 재현한다 (`onPatchFired` 이벤트 0건). `tools/diff-harness/pack2_adapter.py` 차등 검증과 ARM32 패리티 회귀 테스트에서 사용한다. 브라우저 호스트에서도 `?game=2&patchMode=strict-original`로 활성화할 수 있다.
- **`patched` 모드 (브라우저 호스트 `src/packs/rop2/index.js` 기본값)**: 승인된 행동·품질 개선 `ROP2-B01`..`ROP2-B25`를 활성화하고, 각 보정이 발동할 때마다 `onPatchFired({ id, site, detail, channels, paths })` 구조화 텔레메트리를 발행한다(`tools/diff-harness/comparator.mjs` write-set 계약 준수).
- **2026-11-27 7차 클린룸 통합 분류 기준**:
  - **승인 (`Approved ROP2-Bxx`, 142건)**: 1–6차 승인 45건(`ROP2-B05`..`ROP2-B16`) + 기존 `keep-native`에서 UX·저장·시계·시각·미니게임 완결성을 위해 승격된 75건(`ROP2-B17`..`ROP2-B24`) + 7차 클린룸 감사에서 신규 발굴된 22건(`ROP2-B17`..`ROP2-B25`) = **142건** (사전 승인 `ROP2-B01`..`ROP2-B04` 4건 별도 → 총 **25개** 정책 규칙).
  - **원본 유지 (`keep-native`, 10건)**: JS 포트에서 이미 메모리 안전한 C 힙 초과 읽기/C 리소스 누수(2건: `S01-03 (2차)`, `S10-R6-01 (6차)`), 의도된 원작 타이머 내림 만료/판정 기하(4건: `S10-04`, `S13-01`, `S14-05`, `S14-03 (3차)`), 오프라인 60초 네트워크 타임아웃 본체(1건: `S18-17`), 호스트 디스플레이 투영/서브픽셀 패리티(2건: `S22-02`, `S22-03`), 전수 코퍼스 4줄 넘침 0건인 비파괴 줄바꿈 경계 quirk(1건: `S09-R6-02 (6차)`).

---

## 승인된 동작 개선 목록 (`ROP2-B01`..`ROP2-B25`)

| ID | 대상 후보 ID | 구현 위치 | 원본 ARM32 동작 (`strict-original`) | 승인된 제품 동작 (`patched`) |
|---|---|---|---|---|
| **ROP2-B01** | `op63-udada-skip` (사전 승인) | `src/packs/rop2/core/vm.js` | 방 진입 op63 화면 깜빡임 중 `#`/소프트키 건너뛰기 시 방 그리기가 생략되어 카운터가 멈추고 이벤트가 영구 정지(소프트락) | `Map_drawMap` 건너뛰기 분기로 카운터를 즉시 종료(-1)하고 이벤트 스프라이트 2를 해제해 다음 프레임에 이벤트를 정상 재개 |
| **ROP2-B02** | `S15-V03` (사전 승인) | `src/packs/rop2/ui/host/gameover.js`, `src/packs/rop2/index.js` | 빠른 저장·시스템 저장·콜렉션 저장에서 쓰기가 실패해도 `저장완료` 팝업을 표시하고 진행 | 저장소 쓰기가 실제로 성공한 경우에만 완료 팝업을 표시하고, 실패 시 오류 알림/실패 팝업을 표시(Pack 1 `ROP1-B08` 동일 정책) |
| **ROP2-B03** | `S07-15`, `S08-22` (사전 승인) | `src/packs/rop2/ui/menu.js`, `src/packs/rop2/index.js` | 옵션 변경 후 데이터 관리(state 4)를 열었다가 `CLR`로 닫으면 `OptMenu_synch`가 변경 전 값을 덮어써 저장이 유실됨 | 데이터 관리 왕복 시 변경된 옵션 스냅샷을 유지해 옵션 종료 시 `sob`에 정상 저장 |
| **ROP2-B04** | `S23-23` (사전 승인 · 오프라인 정책 확정) | `src/packs/rop2/ui/host/title.js` | 랭킹 접속 중(state 2) 화면에 취소 버튼이 그려져 있으나 `CLR`과 취소 터치가 모두 무시되어 60,000 ms 시간 초과까지 대기 | 오프라인 랭킹 접속 중 `CLR` 및 오른쪽 아래 취소 코너 터치로 접속 시도를 즉시 중단하고 원본 시간 초과와 동일한 state 1(재시도 안내)로 복귀(60,000 ms 타임아웃 및 5 FPS 연결 연출 유지, Pack 1 `ROP1-B09` 동일 정책) |
| **ROP2-B05** | `S05-03 (3차)` | `src/packs/rop2/index.js` (`rop2GameSlice`) | 수첩 닫기 직후 첫 프레임(`SetFirstDraw`)에서 `GameFrame_KeyProc`가 먼저 OK를 처리하고 뒤이어 `Cursor_checkObject`가 `door >= 1`에 `motion=0`을 덮어써 문 이동이 취소되고 `+0x21` OK 래치가 영구 잠김 | 첫 프레임 `Cursor_checkObject` 재검사를 터치·`GameFrame_KeyProc` 입력 처리보다 먼저 실행해 열린 문 확인 입력과 애니메이션·이동을 정상 수행 |
| **ROP2-B06** | `S05-06 (2차)` | `src/packs/rop2/core/boot.js` (`toggleRoomCursorType`), `src/packs/rop2/index.js` (`rop2IdleCursorReset`) | 아이템 장착 상태에서 조사 애니메이션 중 `1` 키로 커서를 전환하면 `Cursor_changeCursor`가 `cursor[+0x21]` OK 래치를 지우지 않아 커서 이동 전까지 모든 OK 입력이 먹통이 됨 | `1` 키 커서 전환으로 조사 애니메이션을 취소할 때 `okLatch`도 `0`으로 함께 초기화 |
| **ROP2-B07** | `S02-03`, `S02-V01 (2차)`, `S10-02 (3차)`, `S13-V01 (2차)`, `S18-04` | `src/packs/rop2/index.js` (`accrueHiddenEventClockAtShow`, `rop2OnAppShow`) | `EventMgr`, `QuickMenu`, `op48` 방 제목 배너, 타이머 없는 선택지, `op20` 미니게임 로더에서 백그라운드 전환 시 Hide/Show 콜백이 시계를 멈추지 않아 선택지 제한시간·챕터 타이머·플레이타임이 계속 소모됨 | 백그라운드 전환 구간 동안 `EventMgr`/배너/퀵메뉴/선택지/로더가 물려받은 모든 게임플레이 시계(선택지 타이머, 챕터 타이머, 플레이타임)를 동결하고 복귀 시 멈춘 지점에서 재개 |
| **ROP2-B08** | `S18-09`, `S13-06` | `src/packs/rop2/index.js` (`rop2OnAppShow`) | 시간제한 미니게임 중 앱 숨김 시 미니게임 카운트다운이 계속 흘러 복귀 즉시 실패하고, 결과/인트로 팝업 위에서 앱 복귀 시 `GameFrame_ShowNotify`가 챕터 타이머 일시정지를 무조건 풀어버림 | 앱 숨김 중 미니게임 카운트다운(`clockMs`)을 동결하고, 미니게임이 `PLAY` 외 팝업 상태인 동안에는 복귀 시 챕터 타이머 일시정지를 유지 |
| **ROP2-B09** | `S06-20` | `src/packs/rop2/core/audio.js` (`withSfxEnabled`, `pushSfxIntent`), `src/packs/rop2/ui/host/audio.js`, `src/packs/rop2/index.js` | 옵션 2번 행(효과음) OFF 설정 시 `_isOnOffEff=0`만 저장되고 `PlayLoadedEffect`가 플래그를 검사하지 않아 모든 메뉴·픽업·스크립트 효과음이 계속 재생됨 | `sfxEnabled === false`일 때 모든 SFX 인텐트(`cue`, `op67`, `minigame pop`)를 차단해 효과음 OFF 옵션을 정상 적용 |
| **ROP2-B10** | `S23-02`, `S08-21`, `S09-31`, `S23-07` | `src/packs/rop2/ui/net-manage.js` (`netManageKey`, `netManageTap`, `netManageFrame`), `src/packs/rop2/index.js` (`rop2GameSlice`) | 데이터 관리 state 8(DSP 업로드)이 모든 키/터치를 무시하는 영구 소프트락이며, state 4/6 안내 화면에서 오른쪽 아래 취소 코너를 눌러도 OK로 처리되어 다음 단계로 강제 진행됨 | 오프라인 데이터 관리 정책: state 8에서 `CLR`·취소 코너 터치 또는 60,000 ms 타임아웃으로 state 4로 안전 탈출하고, state 4/6에서 취소 코너 터치를 `CLR` 취소 동작으로 매핑 |
| **ROP2-B11** | `S08-01 (5차)` | `src/packs/rop2/index.js` (인게임·타이틀 `exit-root` 경로) | 세이브 없는 상태에서 데이터 관리 state 6을 `CLR`로 빠져나올 때 `OptMenu_ifChangeThenSave`가 호출되지 않아 직전에 수정한 환경설정 옵션이 저장소에 기록되지 않고 유실됨 | state 6 `CLR` 종료 경로에서도 변경된 환경설정 옵션을 `ifChangeThenSave`로 저장 |
| **ROP2-B12** | `S21-V01`, `S24-01 (4차)`, `S05-08 (2차)`, `S05-V03` | `src/packs/rop2/ui/key-latch.js`, `src/packs/rop2/index.js` (`rop2OnAppHide`, `rop2KeyReleaseRoute`) | 앱 숨김 중 뗀 키가 복귀 후 눌린 채 남고(`S21-V01`), 월드 틱 사이 짧은 탭이 `KeyReleased`로 즉시 버려지며(`S24-01`), 프로세스 시작 슬롯이 `0`으로 초기화되어 첫 입력이 유실되고(`S05-08`), 키 해제 시 `_isDoubleClick`이 남아 다른 방향키에서 40px 오점프 발생(`S05-V03`) | 프로세스 시작 래치를 빈 센티넬(`-9999`)로 초기화하고, 앱 숨김 시 래치를 강제 해제하며, 키 해제 시 `doubleClick`을 초기화하고 미소비 원샷 비방향키 짧은 탭을 다음 `KeyProc`까지 보존 |
| **ROP2-B13** | `S11-V01`, `S11-19`, `S10-V01`, `S10-05 (4차)`, `S10-06 (4차)`, `S13-02`, `S14-01 (2차)` | `src/packs/rop2/ui/quick-menu.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/core/minigames/{timing,puzzle,index}.js` | 퀵 전달에서 좌측 방향키(`-3`)가 앞으로 이동(`S11-V01`), 퀵 인벤토리 음수 래핑이 +11을 더해 슬롯 11 누락(`S11-19`), 빈 키워드 카테고리에서 커서 255/상세 진입 허용(`S10-V01`/`S10-05`/`S10-06`), 타이밍 미니게임 라운드 완료 후 추가 키가 HP 차감(`S13-02`), 퍼즐 교환 직후 선택한 타일 유지 실패(`S14-01`) | 퀵 전달 좌측 방향키 역방향 이동 및 12슬롯 정상 래핑(+12), 빈 키워드 카테고리 커서 이동/상세 진입 차단, 타이밍 라운드 완료 후 입력 무시, 퍼즐 지연 교환 시 새로 잡은 타일(`held`) 보존 |
| **ROP2-B14** | `S16-07`, `S16-08`, `S16-09`, `S16-12`, `S16-V01 (2차)`, `S07-13 (2차)`, `S16-02 (2차)`, `S16-01 (3차)`, `S16-02 (4차)`, `S16-01 (2차)`, `S16-11` | `src/packs/rop2/core/audio.js`, `src/packs/rop2/ui/host/audio.js` | 정지된 BGM 동일 트랙 재요청 무음(`S16-07`/`S16-08`), BGM 재활성화 시 오래된 트랙 복원(`S16-09`), 무음/컬렉션 CharMenu 복귀 시 캐시된 타이틀 BGM 0 유령 재생(`S16-12`/`S16-V01`/`S07-13`), 타이틀 옵션 CLR 시 이전 방 BGM 재생(`S16-02`), 덮어쓴 이전 BGM 핸들 정지 누락(`S16-01`/`S16-02 (4차)`), 중첩 SFX 볼륨 미갱신(`S16-01 (2차)`/`S16-11`) | 해제된 트랙 재요청 정상 로드, BGM 재활성화 시 최신 `requestedBgmIdx` 복원, NULL-클립/비게임 CharMenu 복귀 시 유령 BGM 0 억제, 타이틀 옵션 CLR 시 메인메뉴 BGM 0 유지, 해제/숨김 시 고아 BGM 핸들 정지 및 모든 활성 SFX/BGM 플레이어 볼륨 일괄 동기화 |
| **ROP2-B15** | `S10-04 (3차)`, `S07-02 (3차)`, `S15-05`, `P2-S06-18`, `S06-18`, `S13-V01`, `S10-01 (2차)` | `src/packs/rop2/core/saves.js`, `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/index.js` | 터치로 연 선택지 수첩에서 선택지 타이머가 계속 흐름(`S10-04 (3차)`), 새 게임이 이전 `clearCount`와 캐릭터 목록(`_switchListUpChar`)을 계승(`S07-02 (3차)`/`S15-05`), 앱 복귀마다 사용자 게임 속도 옵션이 20fps(50ms)로 강제 덮어쓰기됨(`P2-S06-18`/`S06-18`/`S13-V01`/`S10-01 (2차)`) | 터치 수첩 진입 시 선택지 타이머 일시정지 유지, 새 게임 자동 저장 전 `clearCount=0` 및 `listUpCharBytes` 초기화, 게임 중 앱 복귀 시 사용자가 설정한 기본 프레임 속도(`getRoP2DefaultFrameSliceMs`) 유지 |
| **ROP2-B16** | `S12-R6-01 (6차)` | `src/packs/rop2/ui/menu.js`, `src/packs/rop2/ui/host/collection-hub.js` | 인물 프로필 격자(`CharInfoMenu_KeyPressed @0x2fb48`)에서 UP/DOWN 입력 시 `MenuFrame_keyUpDownRow @0x61690` 직후 `KeywordMenu_init @0x5a4d8`로 분기(`0x2fb98 -> 0x2fbdc`)해 `_iKeyOpenCnt`와 `_keyWordMenu` 배열 상태를 덮어써 손상시킴 | `CharInfoMenu` 상하 이동 시 `KeywordMenu_init` 호출을 건너뛰어 프로필 격자 이동 중 키워드 열람 상태와 목록 배열을 온전히 보존 |
| **ROP2-B17** | `S05-01 (3차)`, `S05-04 (3차)`, `S05-04 (2차)`, `S05-V02`, `S21-10`, `S22-01`, `S02-08`, `S19-11`, `S18-13`, `S21-V03 (3차)`, `S05-R7-01 (7차)` | `src/packs/rop2/core/{camera,cursor,boot}.js`, `src/packs/rop2/render/{select,sprite}.js`, `src/packs/rop2/ui/{key-latch,quick-menu}.js`, `src/packs/rop2/ui/host/select.js`, `src/packs/rop2/index.js` | 카메라 재정렬 후 이전 가장자리 커서 잔류/`DPY(50)` 오프셋, 거부된 `'3'` 키 타이머 일시정지 잔류, `x==0` 대기 터치 덮어쓰기, `colX=-1` 유령 충돌체, 500ms 2중 시계 읽기 이동 누락, 렌더 꼬리 타이머 경고 소실, 문/가장자리 이탈 시 `lastDir` 지연 기록 반대 돌진 및 선택지 막대 포함 경계/여백 초과 | `Cursor_moveCenter` `checkMapEdge` 선행 및 `DPY(50)` 제거, 거부된 `'3'` 키 타이머 복원, `x>=0` 대기 터치 보호, `colX=-1` 충돌체 무효화, 500ms 단일 시계 샘플, 렌더 꼬리 경고 보류·재무장, `lastDir` 선행 기록 및 배타적 선택지 히트박스(비선택 4px 여백) 적용 |
| **ROP2-B18** | `S06-04 (2차)`, `S11-04`, `S11-R7-01 (7차)`, `S11-R7-02 (7차)`, `S11-R7-03 (7차)`, `S11-R7-04 (7차)` | `src/packs/rop2/core/vm.js`, `src/packs/rop2/ui/{quick-menu,item-menu}.js`, `src/packs/rop2/index.js` | 조합 실패 명령줄 `'분해'` 오표시, 2결과 조합 후 커서 범위 초과, 12칸 만석 시 `op31`/`op32`/분해 아이템 소실·가짜 팝업·`_quick[1]=-1`, 단독방 `전달` 진입·3번째 조합 슬롯 누락·`bagByte` 바이트 인덱싱, 장착 슬롯/스크롤/팝업 탭/`transferFlag==-2`/거절 시 `initUseData` 결함, `Recipe 27` 조합 불가 | 조합 실패 라벨 `'조합'` 보정, 2결과 커서 `countAll-2`, 만석 `op31`/`op32` 대기열 지연 지급 및 분해 공간 가드, `total`/하프워드/3슬롯 조합 미리보기/장착 슬롯·비방향키·상단 6탭·거절 시 조기 해제 보정, 대칭 `content.recipes` 폴백으로 `Recipe 27` 활성화 |
| **ROP2-B19** | `S07-V01 (4차)`, `S17-02 (2차)`, `S17-04 (3차)`, `S17-05 (2차)`, `S21-19`, `S22-11`, `S15-R7-01 (7차)`, `S15-R7-02 (7차)`, `S15-R7-03 (7차)`, `S08-R7-01 (7차)` | `src/packs/rop2/core/{collection,saves}.js`, `src/packs/rop2/ui/host/{saves,collection-hub,gameover,title}.js`, `src/packs/rop2/index.js` | 0바이트 `"at"` 헤더 유무 오판, 게임오버 저장중 터치의 완료 팝업 즉시 확인·닫힘 프레임 `-1` 뱅크·`op70` 완료 대기 생략, 만석 컬렉션/캐시샵 열쇠 아이템 소실·`_switchColl` 선점·무`"at"` 신규 `"at"` 생성, `'처음부터'` `"ia"` 계승, `SaveEndSwitch` `showHero` 누락, `NewGame`/`ResReQ`/`OptMenu` 저장 실패 무시 | 유효 양수 `"at"` 검사, 저장완료 터치·텍스트·확인 대기 보정, 만석 시 `_switchColl` 보류·`"ia"` 단독 저장·캐시샵 거절 안내, `'처음부터'` `"ia"` 초기화, `showHero` 영속화, 저장/삭제 실패 반환값 검사 및 오류 안내 |
| **ROP2-B20** | `S07-03`, `S07-07`, `S07-08`, `S09-06`, `S07-30`, `S23-13`, `S08-05 (2차)`, `S08-09 (2차)`, `S10-11`, `S12-01`, `S12-02 (2차)`, `S01-V02 (2차)`, `S10-V01 (4차)`, `S12-R7-01 (7차)`, `S12-R7-02 (7차)`, `S12-R7-03 (7차)`, `S09-R7-01 (7차)` | `src/packs/rop2/core/boot.js`, `src/packs/rop2/render/{title,secondary,collection,menu,textbox}.js`, `src/packs/rop2/ui/{menu,secondary}.js`, `src/packs/rop2/ui/host/collection-hub.js`, `src/packs/rop2/index.js` | 시작 메뉴 숨은 행 4/5 터치·타이틀 알파 폐기·방 제목 ASCII 절단·구매버튼 Y=311·도움말 62px·state 5 우측 편향 정렬, 키워드 탭 포커스 매 프레임 리셋, 대사창 이전 `+0x8c` 상속 및 닫힌 상자 틱, 컬렉션 허브 키워드 푸터 공백, `'9'` 단축메뉴 닫기/누수/취소 코너 무반응, 오기재 미니맵 `b7`, 나레이션 mode 2 226px 폭/라인폭 오측정 | 메뉴/타이틀/도움말/구매 히트박스·정렬·타이틀 알파·방 제목 전장 복원, `kwTab` 포커스 유지, 대사창 `+0x8c` 초기화 및 닫힌 상자 틱 생략, 허브 키워드 `accessByte==0` 우회, `'9'` 단축메뉴 닫기·탭 차단·취소 코너 활성화, 미니맵 `b7` 재매핑, mode 2 `tb.width` 및 `[start+a, start+b)` 보정 |
| **ROP2-B21** | `P2-S08-11`, `S01-01 (4차)`, `S06-01 (4차)`, `S07-01 (4차)`, `S07-02 (4차)`, `S07-V01 (3차)`, `S07-V02 (4차)`, `S08-11`, `S08-28`, `S09-13`, `S09-37`, `S10-04 (4차)`, `S12-02 (4차)`, `S15-13`, `S19-03 (3차)`, `S21-06 (4차)`, `S21-08 (4차)`, `S23-02 (3차)` | `src/packs/rop2/render/{title,secondary,collection,menu}.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/ui/host/{title,collection-hub}.js`, `src/packs/rop2/index.js` | `NetMenu_drawBox`/`drawOk`, `ResReQ_Render`, `CharDscMenu_drawText` 등이 `HF_SetColor` 없이 직전 화면(타이틀·옵션·퀵메뉴·입수/세이브 팝업·컬렉션 등)의 전역 `_fontColor` 펜 색상을 상속해 1프레임 또는 본문 색상이 회색/금색/녹색으로 변색됨 | `NetMenu`(상태 4/6/8/23), `ResReQ`(상태 1 본문), `CharDscMenu` 제목 및 컬렉션/메뉴 경계 렌더 진입 시 명시적으로 흰색(`#ffffff`) HF 펜을 초기화해 전역 펜 누출을 근절 |
| **ROP2-B22** | `S03-01 (2차)`, `S03-09`, `S04-04`, `S03-V01 (2차)`, `S04-06`, `S04-09`, `S04-V01 (2차)`, `S21-09 (4차)`, `S22-05 (3차)`, `S03-R7-01 (7차)`, `S04-R7-01 (7차)`, `S17-R7-01 (7차)` | `src/packs/rop2/core/{vm,boot,sky}.js`, `src/packs/rop2/render/{room,effects,gameover,credits}.js`, `src/packs/rop2/index.js` | `op33` kind 3 엉뚱한 슬롯 초기화, 대화 중 효과 2회 합성, `op53` 반복 `on` 색상 무시, 알파 0 톤 블렌드 암화, 서클 100px 급암전, `op18` 다음 셀 고스트, 복귀 시 빈 LCD 텍스처 노출, `EvtSpr` 2슬롯 상한·조기 0 초기화, `op62` 종료 프레임 `step` 이중 가산·스킵 색상 누락, `op25` 하늘 `u8` 음수 붕괴·게임오버 90% 급암전·스태프롤 80% 밴드 캡 | kind 3 리소스 슬롯 초기화, 대화 중복 효과 억제, `op53` 색상 갱신, 알파 0 생략, 서클 20스텝 완주, `op18` `drawnCell` 재사용, 복귀 텍스처 보존, `EvtSpr` 슬롯 재사용·선해제, `op62` 조기 반환·스킵 색상/타겟 저장, `op25` 16비트 높이(50프레임 하한)·게임오버 0..100% 페이드·스태프롤 하단 밴드 대칭 `[70,80,90,100]` 적용 |
| **ROP2-B23** | `S13-07`, `S13-08`, `S14-01`, `S14-02`, `S14-R6-01 (6차)`, `S16-10`, `S13-R7-01 (7차)`, `S13-R7-02 (7차)`, `S13-R7-03 (7차)`, `S13-R7-04 (7차)` | `src/packs/rop2/core/minigames/{ana,balance,puzzle,timing,touch,index}.js`, `src/packs/rop2/ui/key-latch.js` | 아날로그 4번째 셀 누락·행 경계 토글·행 전환 시 회전 전이, 밸런스 우측 반동 3프레임 오이동, 퍼즐 1px 경계 중복·커서 상단 테두리 겹침, 타이밍 동일 프레임 승/패 SFX 중복·`OK`/방향키 오답 `100` 처리, `MiniGame_KeyReleased` 짧은 탭 유실 및 인트로 비게이트 키 입력 잠김 | 아날로그 마지막 셀 표시·배타적 행 터치·행 전환 회전 정산, 밸런스 반동 좌측 보정, 퍼즐 배타적 격자·`dy=1` 커서, 타이밍 승리 시 타임아웃 억제 및 미매핑 키(`100`) 무시, 미니게임 짧은 탭 보존 및 인트로 비게이트 키 래치 해제 |
| **ROP2-B24** | `S01-01 (5차)`, `S02-01 (5차)`, `S02-02 (5차)`, `S02-V01 (5차)`, `S02-V02 (5차)`, `S18-01 (4차)`, `S18-03 (4차)`, `S18-04 (4차)`, `S18-07 (3차)`, `S18-18`, `S18-V02` | `src/packs/rop2/core/{vm,saves}.js`, `src/packs/rop2/render/{room,select}.js`, `src/packs/rop2/ui/host/{saves,select}.js`, `src/packs/rop2/index.js` | OS 벽시계(`ftime`) 역행 시 선택지·챕터·플레이타임·프레임 타이머에 음수 경과 시간이 누적·저장되거나 17초/만료 유예 발생, 오버듀 HUD 음수 초가 스프라이트 열 `-9`/콜론 픽셀로 깨져 그려짐 | 모든 시계 델타·저장/로드 플레이타임·랭크 워드에 비음수(`>= 0`) 클램프·단조 경과 보장을 적용하고, 오버듀 타이머 HUD 표시 전 잔여 시간을 `0`으로 고정 |
| **ROP2-B25** | `S16-R7-01 (7차)`, `S16-R7-02 (7차)` | `src/packs/rop2/core/audio.js`, `src/packs/rop2/ui/menu.js`, `src/packs/rop2/index.js` | 무음 방(`requestedBgmIdx < 0`/`NULL` 클립)에서 수첩 닫기나 옵션 `CLR` 시 이전 BGM이 부활하고, 옵션 탭에서 `'1'`/`'3'` 키 또는 상단 탭 터치 이탈 시 `SM_loadBgSoundClip` 누락으로 수첩 전체 무음(`ROP2-B14` 우회) 및 `SM_ReleaseMenuSnd` 누락 발생 | 무음 방의 수첩 닫기·옵션 `CLR`·탭 전환 시 무음을 유지하고, 유음 방에서 옵션 탭 이탈 시에도 `SM_loadBgSoundClip`으로 BGM을 정상 복원하며 상단 탭 터치 시 메뉴 효과음을 정리 |

### Pack 2 NetMenu 오프라인 정책 확정 (`ROP2-B04` + `ROP2-B10`)

원작 검은방 2의 SKT/KT 휴대폰 네트워크 서버(`DSP_Connect`, 랭킹 서버, SMS 동의 서버, 유료 아이템 결제 서버)는 웹 환경에서 오프라인이다. Pack 2는 다음의 일관된 **오프라인 연결-취소 정책**을 확정한다:

1. **랭킹 접속 (`ROP2-B04`, `S23-23`)**: `patched` 모드에서 state 2(접속 중)의 `CLR` 키 및 오른쪽 아래 취소 코너 터치는 즉시 접속 시도를 중단하고 원본 타임아웃과 동일한 state 1(접속 실패/재시도 화면)로 전환한다. 60,000 ms 자동 타임아웃(`S18-17` 원본 타임아웃 주기)과 5 FPS `SPR_CONN` 애니메이션은 그대로 유지한다.
2. **데이터 관리 DSP 업로드 (`ROP2-B10`, `S23-02`)**: `patched` 모드에서 state 8(DSP 업로드 중)은 `CLR` 키, 취소 코너 터치, 또는 60,000 ms 경과 시 state 4(데이터 관리 안내)로 안전 탈출한다(원본 영구 소프트락 해소).
3. **데이터 관리 취소 터치 (`ROP2-B10`, `S08-21` / `S09-31` / `S23-07`)**: `patched` 모드에서 state 4/6의 오른쪽 아래 취소 코너 터치는 `CLR` 취소 동작으로 처리되며, 그 외 영역 터치는 원본과 동일하게 `OK`로 진행한다.
4. **결제 / SMS 동의 (`S23-01` / `S23-03`)**: 오프라인 캐시 샵 구매 거절(`T_CASH[11]`)과 SMS 동의 실패 카운트(`sob` byte 11, 최대 3회)는 원본 흐름 그대로 유지한다.
5. **`strict-original` 모드**: 위 1~3번 보정을 모두 비활성화해 ARM32 ELF의 원본 state 2/4/6/8 동작을 100% 재현한다.

---

## 전체 152개 `ORIGINAL-BUG` 후보 분류 판정표 (2026-11-27)

요약: `docs/rop2-original-bug-candidates.md`의 **152/152** 후보 전체 분류 완료 — **승인 (`Approved`) 142건** (`ROP2-B05`..`ROP2-B25`, 사전 승인 `ROP2-B01`..`ROP2-B04` 4건 별도 → 총 **25개** 정책 규칙) / **원본 유지 (`keep-native`) 10건**.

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
| 10 | `S02-08` | `Approved` | `ROP2-B17` — 스프라이트 `colX=-1` 센티넬 무효화로 유령 충돌체 제거 |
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
| 40 | `S07-30` | `Approved` | `ROP2-B20` — 구매 확인 버튼 터치 Y 좌표 `312` 정렬 |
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
| 71 | `S13-02` | `Approved` | `ROP2-B13` — 타이밍 미니게임 라운드 완료 애니메이션 중 추가 입력 HP 차감 방지 |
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
| 125 | `S23-13` | `Approved` | `ROP2-B20` — 구매 확인 버튼 히트박스 `Y=312` 정렬 |
| 126 | `S24-01 (4차)` | `Approved` | `ROP2-B12` — 월드 틱 사이 눌렀다 뗀 원샷 키를 다음 `KeyProc`까지 보존 |
| 127 | `S09-R6-02 (6차)` | `keep-native` | `HF_GetByteLenPrintable` vs `HF_DrawTextAnchorH2` Loop 2 CTT 이스케이프·폭 초과 순서 불일치 (코퍼스 4줄 넘침 0건, 비파괴 1줄 경계 quirk) |
| 128 | `S10-R6-01 (6차)` | `keep-native` | `EventMgr_drawSelect @0x3dc24 bls` 분기로 `EventMgr_STimerOff` 미도달 (`i/IMG_STIMER` C 리소스 누수, JS 포트 안전·비파괴) |
| 129 | `S12-R6-01 (6차)` | `Approved` | `ROP2-B16` — 인물 프로필 격자(`CharInfoMenu`) UP/DOWN 입력 시 `KeywordMenu_init` 호출에 의한 키워드 상태 손상 방지 |
| 130 | `S14-R6-01 (6차)` | `Approved` | `ROP2-B23` — 퍼즐 커서 상단 내부 하이라이트 `dy=1` 보정으로 외곽 테두리 보존 |
| 131 | `S03-R7-01 (7차)` | `Approved` | `ROP2-B22` — `EventMgr_loadEvtSpr` 2슬롯 상한(`sid 141` `op13` 3/4번 누락) 슬롯 재사용 및 `EventMgr_initValue` 선해제 |
| 132 | `S04-R7-01 (7차)` | `Approved` | `ROP2-B22` — `Map_procCamera` state 18(`op62`) 종료 `step` 이중 가산 방지 및 `#` 스킵 중 `color`/`target` 저장 |
| 133 | `S05-R7-01 (7차)` | `Approved` | `ROP2-B17` — `Cursor_moveAndCheck` `lastDir` 선행 기록(반대 돌진 방지) 및 `EventMgr_checkTouchSelect` 배타적 경계/비선택 4px 여백 |
| 134 | `S08-R7-01 (7차)` | `Approved` | `ROP2-B19` — `NewGame` `"at"` 삭제·`ResReQ` 자동저장·`OptMenu` `sob` 저장소 실패 반환값 검사 및 오류 안내 |
| 135 | `S09-R7-01 (7차)` | `Approved` | `ROP2-B20` — `EventMgr_drawText` mode 2 `tb.width`(`200px`) 폭 측정 및 `HF_GetLineWidth` `start` 오프셋 반영 |
| 136 | `S11-R7-01 (7차)` | `Approved` | `ROP2-B18` — 12칸 만석 시 `op31`/`op32` 대기열 지연 지급 및 `ItemPop_processItemDisAsm` 공간 가드 |
| 137 | `S11-R7-02 (7차)` | `Approved` | `ROP2-B18` — 단독방 `QuickMenu` `전달` 진입 차단, 3번째 조합 슬롯 미리보기 복원 및 하프워드(`itemAt`) 검사 |
| 138 | `S11-R7-03 (7차)` | `Approved` | `ROP2-B18` — `QuickMenu` 장착 슬롯·`useData[1]`·스크롤 비방향키 및 `ItemMenu` 팝업 6탭·`transferFlag==-2`·거절 시 조기 해제 보정 |
| 139 | `S11-R7-04 (7차)` | `Approved` | `ROP2-B18` — 대칭 `content.recipes` 폴백으로 출하 누락 `Recipe 27`(`118+114 -> 133`) 조합 활성화 |
| 140 | `S12-R7-01 (7차)` | `Approved` | `ROP2-B20` — 무`"at"` 컬렉션 허브 키워드 스토리 분류 `0/1/2` 푸터 `accessByte==0` 우회 표시 |
| 141 | `S12-R7-02 (7차)` | `Approved` | `ROP2-B20` — `'9'` 키워드 단축메뉴 `'9'` 닫기·`'1'`/`'3'` 탭 차단(`_isQuickIn`) 및 `취소` 코너 터치 활성화 |
| 142 | `S12-R7-03 (7차)` | `Approved` | `ROP2-B20` — 출하 씬 헤더 `header.b7`(`_iMiniMapIdx`) 오기재 재매핑(갑판 `->40`, `sid 63->26`, `sid 150->28`) |
| 143 | `S13-R7-01 (7차)` | `Approved` | `ROP2-B23` — `MiniGame_KeyReleased` 미소비 짧은 키 입력 보존(`ROP1-B45` 계통) |
| 144 | `S13-R7-02 (7차)` | `Approved` | `ROP2-B23` — `MiniGame_KeyProc` 인트로 팝업 비게이트 키 입력 후 `_iKeyCode` 래치 해제 |
| 145 | `S13-R7-03 (7차)` | `Approved` | `ROP2-B23` — 타이밍(`slots 4/8`) `OK`/방향키 등 미매핑 키(`100`) 무시로 오답 HP 차감 방지 |
| 146 | `S13-R7-04 (7차)` | `Approved` | `ROP2-B23` — 아날로그 자물쇠(`slots 0/1`) 행 전환 시 진행 중 회전 정산(`mode=-1`) |
| 147 | `S15-R7-01 (7차)` | `Approved` | `ROP2-B19` — 12칸 만석 시 `Collection_Proc`/`NetMenu_buySuc` 열쇠 아이템 보류(`_switchColl` 비선점·`"ia"` 단독 저장·구매 거절) |
| 148 | `S15-R7-02 (7차)` | `Approved` | `ROP2-B19` — `'처음부터'`(`NewGame`) 시 이전 런 `"ia"` 열쇠 아이템·`_switchColl` 초기화 |
| 149 | `S15-R7-03 (7차)` | `Approved` | `ROP2-B19` — `GameData_SaveEndSwitch` 엔딩/게임오버 저장 시 `_switchShowHero` 영속화 |
| 150 | `S16-R7-01 (7차)` | `Approved` | `ROP2-B25` — 무음 방 수첩 닫기 및 옵션 `CLR` 시 이전 BGM 부활 차단 |
| 151 | `S16-R7-02 (7차)` | `Approved` | `ROP2-B25` — 옵션 `'1'`/`'3'` 키·상단 탭 터치 이탈 시 BGM 재로드/복원 및 메뉴 효과음 정리 |
| 152 | `S17-R7-01 (7차)` | `Approved` | `ROP2-B22` — `EventMgr_loadSkyImg` 16비트 높이(50프레임 하한), 게임오버 `0..100%` 페이드 및 스태프롤 하단 밴드 대칭 |

---

## 검증 참고

- `tests/unit/platform/platform-tooling-p1.test.js`(구 `tests/p4-pack2-fixes.test.js`)가 모든 `ROP2-B01`..`ROP2-B25` 규칙을 `strict-original`(원본 재현 + `patchFired` 0건) 및 `patched`(수정 동작 + `onPatchFired` 텔레메트리 검증) 양쪽 모드에서 검증하며, 위 152/152 후보 ID가 `docs/rop2-original-bug-candidates.md` 및 `src/packs/rop2/core/patches/policy.js`와 1:1 일치함을 자동 확인한다.
- `tests/unit/rop2/rop2-round6-cleanroom.test.js`는 6차 클린룸 감사의 `ROP2-B16`(`S12-R6-01 (6차)`) 이중 모드 동작과 6차 회귀 불변식을 검증한다.
- `tests/rop2-parity-vm.test.js`는 `ROP2-B01`의 원본 멈춤 경로와 5개 op63 스크립트 지점을 고정한다.
- `tests/rop2-title-network.test.js` 및 `tests/unit/platform/platform-tooling-p1.test.js`는 `ROP2-B04` 오프라인 랭킹 취소 정책과 `ROP2-B10` NetMenu state 4/6/8 오프라인 탈출 정책을 고정한다.
