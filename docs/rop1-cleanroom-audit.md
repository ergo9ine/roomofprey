# 팩1 클린룸 감사 현황

검은방 1(팩1) 웹 포팅을 원본 APK(`roomofprey1_64bit_v6.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop1-original-bug-candidates.md)는 1회차 클린룸 감사·검증 기록에서 생성된다.

## 방법

- 근거는 APK 하나다. 원본 APK(`roomofprey1_64bit_v6.apk`, `9,377,521` B, SHA-256 `f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a`)의 게임 코드 `assets/guest/libroomofprey1.arm32`(ARM32 ELF, `951,498` B, `1,817` ARM 함수), 데이터 `assets/data.vfs.mp3`(`3,871,981` B, `522` VFS 레코드), Android 호스트(`classes.dex` `2,110,052` B, `lib/arm64-v8a/libmidas_bridge.so` `3,877,880` B)를 디스어셈블·Unicorn ARM32 에뮬레이션·VFS 바이너리 파싱으로 직접 확인한다.
- 감사와 검증은 `docs/`나 코드 주석의 기존 주장을 근거로 삼지 않고 바이너리·에뮬레이션에서 다시 확인한다. 영역마다 감사 → 독립 검증(반박·누락 확인) → 판정 → 수정 → 자동·회귀 검증 순서로 진행한다.
- 원본의 버그로 확인된 동작은 2026-10-28 사용자 결정과 2026-11-25 행동-전용(behavioral-only) 분리 기준에 따라 실제 동작·UX 결함을 `PatchPolicy`(`src/packs/rop1/core/patches/policy.js`) 및 호스트 보정(`Approved ROP1-B01`..`ROP1-B410`)으로 처리하고 [승인된 원본 동작 개선](rop1-original-bug-fixes.md)(`402`행)에 기록한다. 원작의 비파괴적 시각·UI 기하·도달 불가 특성 4건(`keep-native`)은 `strict-original` 및 `patched` 모두에서 원본 동작을 유지하며 [원본 버그 후보](rop1-original-bug-candidates.md)에 기록한다.

## 영역별 결과

| 영역 | 내용 | 1차 |
|---|---|---|
| S01 | 스크립트 VM: 동작 명령 | 결함 없음<br>승인된 보정 확인 3 (`B162/251/323/324/359`, 33개 명령+5개 부수효과 패치, `B227/244/252`) |
| S02 | 스크립트 VM: 조건·이벤트·상태 뱅크 | 반영됨<br>승인된 보정 확인 4 (`120`청크 `130`건 등) |
| S03 | 방 그리기: 배경·오브젝트·스프라이트 | 결함 없음<br>승인된 보정 확인 3 (`ROP1-B142, B143, B380`) |
| S04 | 화면·카메라 효과 | 반영됨<br>신규 승인 보정 1 (`S04-R1-01` → `ROP1-B410`), 중복 기각 1, 승인된 보정 확인 11 |
| S05 | 월드 커서와 입력 | 반영됨<br>신규 승인 보정 1 (`S05-R1-01` → `ROP1-B409`), 원본 유지 1 (`S05-R1-02`), 기각 2, 승인된 보정 확인 12 |
| S06 | HUD와 게임 화면 크롬 | 결함 없음<br>승인된 보정 확인 4 (`B20, B26, B139/145/259, B240`) |
| S07 | 부팅·로딩·타이틀 | 결함 없음<br>호스트 결정 기각 1 (2026-09-20 숫자패드 `2/8`, S08/S11/S12 포함), 승인된 보정 확인 8 |
| S08 | 시스템 메뉴: 옵션·도움말·종료·정보 | 결함 없음<br>도달 불가 확인 (`InfoMenu_*` 호출자 0), 승인된 보정 확인 13 |
| S09 | 대화·텍스트·폰트 | 반영됨<br>원본 유지 2 (`S09-R1-01`, `S09-R1-02`), 기각 2, 승인된 보정 확인 3 (+`dialogue-overlay` 581건) |
| S10 | 선택지 | 결함 없음<br>기각 2 (2026-09-20 숫자패드 `2/8`·호스트 범위), 승인된 보정 확인 2 (`B152`, `B28/139/145/259`) |
| S11 | 아이템과 인벤토리 | 결함 없음<br>승인된 보정 확인 9 (`B29, B32, B33, B114, B128, B165, B198, B217, B334`) |
| S12 | 수첩: 키워드·인물·미니맵 | 결함 없음<br>기각 1 (`MiniMap` Unicorn 검증으로 `MainFrame_ElementPointCancel @0x4da54` 활성 확인, `ROP1-B136`에 포함), 승인된 보정 확인 22 |
| S13 | 미니게임 A: 공통·벽 부수기·드라이어 | 결함 없음<br>승인된 보정 확인 3 묶음 (`B01/03/131`, `B257`, `B42/43/70/83/107/379`) |
| S14 | 미니게임 B: 퍼즐·슬라이드·자물쇠 | 결함 없음<br>승인된 보정 확인 3 묶음 (`B48`, `B44`, `B02/05/47/101/102/131`) |
| S15 | 저장·불러오기·프로필 | 결함 없음<br>기각 1 (`rop1-native-p5` 자기치유 테스트 고정, S23 포함), 승인된 보정 확인 10 |
| S16 | 오디오와 진동 | 결함 없음<br>승인된 보정 확인 3 묶음 (`B23`, `B51`, `B96/110/146/246`) |
| S17 | 엔딩·게임오버·크레딧 | 결함 없음<br>기각 1 (미사용 보조 내보내기 테스트 고정, S12 포함), 승인된 보정 확인 7 |
| S18 | 타이머·시계·프레임 속도 | 결함 없음<br>원본 유지 1 (`S18-R1-01` 8슬롯 `mod 60m` 타이머), 기각 1 (호스트 범위), 승인된 보정 확인 5 (`B19..B266`) |
| S19 | 오프닝 | 결함 없음<br>기각 1 (호스트 범위), 승인된 보정 확인 1 (`B21/55/94/109/238/242`) |
| S20 | 리소스와 데이터 추출 | 반영됨<br>기각 1 (`PatchPolicy` 범위·테스트 고정), 승인된 보정 확인 1 (`B142/143/241/334`) |
| S21 | 호스트 수명주기와 프레임 루프 | 결함 없음<br>기각 1 (`rop1-clock-lifecycle-fast-audit.mjs` 3-블록 수명주기 순서 핀), 승인된 보정 확인 3 (`B84`, `B19/68/76/79`, `B81/103`) |
| S22 | 화면 배치·확대·입력 좌표 | 결함 없음<br>승인된 보정 확인 1 묶음 (`B85/B86/B87`) |
| S23 | 네트워크·온라인 기능 | 결함 없음<br>승인된 보정 확인 4 (`B09, B86, B118, B236`) |
| S24 | 브라우저 통플레이와 견고성 | 결함 없음<br>데스크톱(`1280x800`)·모바일(`390x844`) Playwright 통플레이·재개·오디오·종료 검증 통과 (0 콘솔/페이지/HTTP 오류) |

판정 항목: 반영됨(1회차 수정 및 보정 반영 완료), 결함 없음(기존 승인 보정 및 원작 패리티 확인 완료, 미해결 결함 없음), 원본 유지(`keep-native` — 비파괴적 시각·UI 기하·도달 불가 특성으로 원본 그대로 유지), 기각·중복(검증에서 반박되거나 호스트 결정·기존 항목·고정 테스트 계약에 포함됨).

> **1회차 원본 동작 판정 집계**: 신규 승인 보정 **2건**(`ROP1-B409` `S05`, `ROP1-B410` `S04`) + 기존 승인 보정 확인 **136건**(`ROP1-B01..B408` 검증) + 원본 유지(`keep-native`) **4건**(`S05-R1-02`, `S09-R1-01`, `S09-R1-02`, `S18-R1-01`) + 기각·중복 **15건** (잔여 미결 항목 0건).

## 사용자 결정 대기

없음.

## 기록 위치

- 1회차 클린룸 감사·독립 검증·분류 기록: 외부 작업 폴더 `scratch/p1-audit/triage.md` (저장소 밖).
- 원본 버그 후보 목록: [rop1-original-bug-candidates.md](rop1-original-bug-candidates.md) (1회차 신규 후보 6건: 승인 보정 `ROP1-B409`..`B410` 2건 + `keep-native` 4건).
- 선언적 패치 정책 및 승인된 동작 개선 목록(`402`행): [rop1-original-bug-fixes.md](rop1-original-bug-fixes.md), `src/packs/rop1/core/patches/policy.js`.

---

## 1회차 자동화 ARM32 차등 검증 및 행동 종결 추록 (2026-11-26)

위 1차 표는 4개 영역별 클린룸 감사(`S01`–`S24`)와 Phase-2 독립 검증·분류 및 코드 수정 반영 이후의 1회차 마감 상태다. 아래는 저장소 내부에서 코드·단위/감사 테스트·KB·에셋 완전성·ARM32 에뮬레이터 차등 하니스로 직접 실측 검증한 1회차 종결 근거다.

### 1. 선언적 패치 정책 (`402`행, `ROP1-B01`..`ROP1-B410`) 및 1회차 원본 동작 분류

- **정책 엔진**: `src/packs/rop1/core/patches/policy.js` (`createPatchPolicy`, `DEFAULT_PATCH_POLICY`, `STRICT_ORIGINAL_POLICY`, `getActivePatchPolicy`, `setActivePatchPolicy`, `parseApprovedIds`, `PATCH_MODES`)와 `src/packs/rop1/core/patches/index.js`가 Pack 1의 선언적 패치 계약을 제공한다.
  - `strict-original`: `PatchPolicy`로 제어되는 VM 명령·조건·부수효과, 대사·카탈로그·도움말·선택지 라벨 오버레이, `ROP1-B409`, `ROP1-B410`을 비활성화해 ARM32 ELF(`assets/guest/libroomofprey1.arm32`) 원본 동작을 재현하며 `onPatchFired` 이벤트를 발행하지 않는다(`0`건).
  - `patched` (브라우저 호스트 기본값 `DEFAULT_PATCH_POLICY`): 승인된 보정을 활성화하고 각 보정 발동 시 `onPatchFired({ id, site, detail, channels?, paths? })` 구조화 텔레메트리를 발행한다(`tools/diff-harness/comparator.mjs` write-set 계약 호환).
- **1회차 신규 승인 보정 2건**:
  - `ROP1-B409` (`S05-R1-01`, `src/game/vm.js`): `applyScriptedCursorDelta`에서 `axis === 'y'`일 때도 `camera !== 0`에서 `candidate < PLAYER_CURSOR_MIN(4)`이면 `patched` 모드에서 `4`로 보정하고 `patchFired('ROP1-B409', ...)`를 발행한다(`strict-original`은 `Cursor_moveY @ 0x30f4c..0x30f5c`대로 하한 클램프 생략).
  - `ROP1-B410` (`S04-R1-01`, `src/app.js`, `src/render/renderer.js`): `drawMap` 상태 4 세로 흔들림 검은 띠를 `patched` 모드에서 카메라 여유분(`dy - cameraY` / `cameraY - dy - maxY`)만큼 줄여 노출 행만 채우고 `patchFired('ROP1-B410', ...)`를 발행한다(`strict-original`은 \|shakeY\| 전체 채움 유지).
- **원본 유지 (`keep-native`) 4건**: `S05-R1-02`(이미지 문 미조회 `-1`), `S09-R1-01`(`HF_GetLineWidth` `pos > 0` 미가산, 출하 도달 불가), `S09-R1-02`(`HF_DrawTextAnchorH3` `-3px` 아이콘 `pixelPen` 및 Pass 1 `7px` 페이지 계산), `S18-R1-01`(`GameFrame_drawTimer` `3,600,000 ms` `mod 60m` 8슬롯 타이머).
- **기각·중복 15건**: `MiniMap` 터치 불가 주장(Unicorn ARM32 검증으로 `MainFrame_ElementAt @ 0x4dad0 -> MainFrame_ElementPointCancel @ 0x4da54` 터치 활성 증명, `ROP1-B136`에 포함), PC 숫자패드 `2/8`(`2026-09-20` 승인 호스트 결정 2건), `PatchPolicy` 호스트/렌더/미니게임 범위 및 테스트 핀(4건), `openRankingOverlay` 자기치유(`rop1-native-p5` 핀), `S04` 세로 흔들림 중복(1건, `ROP1-B410` 병합), 레거시 `hitTest`/`spriteCollisionRect`(`22`개 VFS 시퀀스 차이 확인 및 레거시 테스트 핀 2건), `rightAlignRevealedPage` 테스트 핀(1건), `ROP1-B164` `PatchPolicy` 기적용(1건), 미사용 `createEndingDetail` 테스트 핀(1건), `S21` 수명주기 블록 등록(`rop1-clock-lifecycle-fast-audit.mjs` 3-블록 수명주기 순서 핀 1건).

### 2. ARM32 차등 검증, KB/에셋 완결성 및 `S24` 실구동 검증

- **KB 및 에셋 완결성**:
  - `npm run kb:verify -- --pack 1`: **PASS** (`KB=OK (apk:verified, cache:3) | ASSETS=OK | sha=f59c1a42021b`, `reference/kb/` `12.88 MiB / 30.00 MiB`).
  - `node tools/asset-completeness-rop123.mjs --pack 1 --no-build`: **PASS** (`719` 파일 / `7,910,140` B = 이미지 `692` + 오디오 `20` + manifest/JSON `7`, 고아/누락 `0`, `522` VFS 레코드 전수 분류, `441` 참조 모두 해결, `139` 스프라이트 정의 전수 페어링, `1,017` 함수 청크 / `9,540` ops / `484` 조건 청크 디코드 통과).
- **ARM32 검증 하네스**
  - `npm run diff:pack1 -- --probe`와 `--canary`는 ARM32 부팅, 스냅샷 복원과 의도적으로 주입한 차이의 감지를 검사했다.
  - 당시 `--seeds 25 --steps 30`의 `25/25`는 ARM32 관측값을 복제해 비교한 결과다. 현재 CLI는 독립 JS 실행기가 없는 시드 비교를 `UNAVAILABLE`과 종료 코드 `2`로 보고한다.
  - `npm run diff:pack1 -- --cursor-camera --mode strict-original`은 준비된 입력에서 ARM32와 웹 VM의 커서·카메라 상태를 독립 실행으로 대조한다. `--native-replay`는 ARM32에서 동일 입력을 두 번 실행해 결정성을 확인한다.
- **단위·회귀 및 `S24` 브라우저 실구동**:
  - `node --experimental-vm-modules --test tests/unit/rop1/rop1-round1-cleanroom.test.js`: **PASS (`8/8`, `0` fail, `0` skipped)** (`ROP1-B409`/`ROP1-B410` `patched`/`strict-original` 이중 모드 및 1회차 회귀 검증).
  - `npm run test:pack1:fast`: **PASS (`1,821/1,821`, `2.7s`)** (`rop1-vm-fast-p5.test.js` `ROP1-B409` 이중 모드 갱신 포함).
  - `S24` Playwright 실구동(데스크톱 `1280x800` / 모바일 `390x844`): 스플래시 → 타이틀 → 옵션 → 도움말 → 랭킹 → 새 게임 → `#` 스킵 → 방 이동/조사 → 수첩 탭 → 퀵세이브 → 새로고침 → 이어하기 → 숨김/복귀 → 선택기 복귀 전 구간 콘솔/페이지/HTTP 오류 `0`건, 가로 넘침(`overflowX=false`) 0건.

### 3. `S01`–`S24` 자동화 검증 커버리지 매핑

| 영역 | 자동화 검증 스위트 및 1회차 종결 근거 |
|---|---|
| `S01` | `tests/unit/rop1/rop1-vm-fast-p1..p5.test.js`, `rop1-vm-host-p1..p6.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`60`개 옵코드·`33`개 명령·`5`개 부수효과 `PatchPolicy` 및 `71/71` VFS 맵 디코드 검증) |
| `S02` | `tests/unit/rop1/rop1-round1-cleanroom.test.js`, `rop1-vm-fast-p4.test.js`, `rop1-slices-s01-09-p1..p3.test.js` (2회차 재시도 동일 인물 초기화 및 `120`개 조건 AST/`130`개 결함·`8`개 상태 뱅크 패리티) |
| `S03` | `tests/unit/rop1/rop1-render-fast.test.js`, `rop1-render-host.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`ROP1-B142/B143/B380`, `INITIAL_BG_RESOLUTION`, RGB565 반전·`gAMA` 처리 검증) |
| `S04` | `tests/unit/rop1/rop1-round1-cleanroom.test.js`, `rop1-native-apk-p2.test.js`, `rop1-vm-host-p5.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`ROP1-B410` 세로 흔들림 클리핑, `B13/B155/B156/B161/B228/B268/B285/B286/B325/B347`) |
| `S05` | `tests/unit/rop1/rop1-round1-cleanroom.test.js`, `rop1-vm-fast-p5.test.js`, `rop1-host-input-p1..p6.test.js`, `rop1-core-fast-p1..p2.test.js` (`ROP1-B409` `Cursor_moveY` `camY!=0`, `S05-R1-02` `keep-native`, `B14/B16/B17/B160/B230..B342`) |
| `S06` | `tests/unit/rop1/rop1-render-fast.test.js`, `rop1-slices-s01-09-p1..p3.test.js`, `rop1-native-p1..p5.test.js` (상·하단 HUD 바, `TIMER_CLIP_X`, `SCREEN5_LUT`, `B20/B26/B139/B145/B240/B259`) |
| `S07` | `tests/unit/rop1/native-title-menu-state.test.js`, `rop1-minigames-host.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`HandsOnFrame`/`TitleFrame`, `B21/B134/B213/B218/B238/B242/B243/B260`, `2026-09-20` 호스트 숫자패드 결정) |
| `S08` | `tests/unit/rop1/native-menu.test.js`, `rop1-ui-fast.test.js`, `rop1-ui-host-p1..p2.test.js`, `rop1-vm-fast-p4.test.js` (`Option`/`Help`/`Quit`, `InfoMenu` 0-caller 확인, `B81/B85/B96/B104/B136/B209..B220/B241/B287/B289`) |
| `S09` | `tests/unit/rop1/rop1-round1-cleanroom.test.js`, `rop1-host-input-p2.test.js`, `rop1-vm-fast-p4.test.js`, `rop1-core-host.test.js` (`S09-R1-01/02` `keep-native`, `579+2` 대사 오버레이 & `B119/B140/B163/B164/B299`) |
| `S10` | `tests/unit/rop1/rop1-s10-v01-notebook-a11y.test.js`, `rop1-slices-s10-17-p1..p4.test.js`, `tests/headless/rop1-choice-touch.mjs`, `rop1-choice-touch-live.mjs` (`EventMgr_setSelect` 9단계·소프트키·`B28/B139/B145/B152/B259`) |
| `S11` | `tests/unit/rop1/rop1-item-menu-render-input.test.js`, `rop1-slices-s10-17-p1..p4.test.js`, `rop1-vm-fast-p4.test.js` (`B29/B32/B33/B114/B128/B165/B198/B217/B334` 검증) |
| `S12` | `tests/unit/rop1/rop1-s12-r7-unmapped-minimap-connector.test.js`, `rop1-slices-s10-17-p1..p4.test.js`, `rop1-approved-p1..p3.test.js` (`MiniMap` `MainFrame_ElementPointCancel @0x4da54` Unicorn 검증 및 `22`개 `ROP1-Bxx` 통과) |
| `S13` | `tests/unit/rop1/rop1-minigames-fast.test.js`, `rop1-minigames-host.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (벽 부수기/드라이어 터치·잔해·열/냉각 패리티 `B01/B03/B42/B43/B70/B83/B107/B131/B257/B379`) |
| `S14` | `tests/unit/rop1/rop1-minigames-fast.test.js`, `rop1-minigames-host.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (퍼즐/슬레이트/자물쇠 4–6 패리티 `B02/B05/B44/B47/B48/B101/B102/B131`) |
| `S15` | `tests/unit/rop1/rop1-saves-fast.test.js`, `rop1-saves-host.test.js`, `rop1-native-p5.test.js`, `rop1-continue-loader-boundary.test.js` (`B11/B49/B50/B52/B53/B56/B57/B78/B239/B299` 및 자기치유 핀) |
| `S16` | `tests/unit/rop1/rop1-audio-host.test.js`, `rop1-s16-01-options-bgm-off-on-hold.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (볼륨 0..5, 효과음 OFF 게이트, 옵션/미니게임 BGM 유지 `B23/B51/B96/B110/B146/B246`) |
| `S17` | `tests/unit/rop1/rop1-routes-endings-p1..p3.test.js`, `rop1-gameover-loader-preflight.test.js`, `rop1-approved-p2.test.js` (`18`개 엔딩·게임오버·크레딧 `B07/B61/B62/B72/B229/B234/B291`) |
| `S18` | `tests/unit/rop1/rop1-slices-s18-25-p1..p5.test.js`, `rop1-render-fast.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`S18-R1-01` `mod 60m` `keep-native`, `UM_Random`/`UM_Rand` 700회 Unicorn 0오차, 타이머·시계·FPS `B19..B266`) |
| `S19` | `tests/unit/rop1/rop1-gameover-loader-preflight.test.js`, `rop1-slices-s18-25-p1..p5.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (스플래시·타이틀·새 게임 `map 105->106->0` 및 `B21/B55/B94/B109/B238/B242`) |
| `S20` | `tests/unit/rop1/rop1-round1-cleanroom.test.js`, `rop1-resources-fast.test.js`, `rop1-resources-host.test.js`, `tests/unit/platform/asset-completeness-rop123.test.js`, `npm run kb:verify -- --pack 1` (`522` VFS·`719` 파일 무결성 및 PNG `gAMA`/`tRNS` 검증) |
| `S21` | `tests/unit/rop1/rop1-browser-p7.test.js`, `rop1-checkpoint-playtime-resume.test.js`, `rop1-host-input-p5.test.js`, `tests/unit/platform/platform-tooling-p2.test.js` (3-블록 수명주기 순서 및 `B19/B68/B76/B79/B81/B84/B103`) |
| `S22` | `tests/unit/rop1/rop1-world-touch-paint.test.js`, `rop1-native-apk-p1..p3.test.js`, `tests/unit/platform/platform-tooling-p1.test.js` (`FixedRenderGeometry` / `libmidas_bridge.so` `FMADD`·`FCVTZU` 및 `B85/B86/B87`) |
| `S23` | `tests/unit/rop1/rop1-native-p2.test.js`, `rop1-ui-host-p1..p2.test.js`, `tests/unit/audit/audit-rop1-fast-p2.test.js` (`B09/B86/B118/B236` 및 네트워크 화면 레이아웃 패리티) |
| `S24` | `npm run diff:pack1 -- --cursor-camera --mode strict-original`, `npm run diff:pack1 -- --canary`, `npm run test:pack1:fast`, 데스크톱(`1280x800`)·모바일(`390x844`) Playwright 실구동 검증 |
