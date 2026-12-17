# 팩1 클린룸 감사 현황
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

검은방 1(팩1) 웹 포팅을 원본 APK(`roomofprey1_64bit_v6.apk`)와 대조하는 클린룸 감사의 현재 상태다. 이 문서와 [원본 버그 후보](rop1-original-bug-candidates.md)는 1회차 클린룸 감사·검증 기록에서 생성된다.

[2026-12-16 후속 감사](#review-20261216)에서 웹 포팅 수정, [실기 보고 5건](#live-recheck), [정규 엔딩 18개](#ending-checks), [남은 미관측 명령](#unobserved-commands)을 따로 정리했다. 아래 1회차 기록은 당시 범위와 판정을 유지한다.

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
  - `ROP1-B409` (`S05-R1-01`, `src/game/vm.js:3338`): `applyScriptedCursorDelta`에서 `axis === 'y'`일 때도 `camera !== 0`에서 `candidate < PLAYER_CURSOR_MIN(4)`이면 `patched` 모드에서 `4`로 보정하고 `patchFired('ROP1-B409', ...)`를 발행한다(`strict-original`은 `Cursor_moveY @ 0x30f4c..0x30f5c`대로 하한 클램프 생략).
  - `ROP1-B410` (`S04-R1-01`, `src/packs/rop1/host/room-paint.js` (구 `src/app.js`에서 이관), `src/render/renderer.js:2085`): `drawMap` 상태 4 세로 흔들림 검은 띠를 `patched` 모드에서 카메라 여유분(`dy - cameraY` / `cameraY - dy - maxY`)만큼 줄여 노출 행만 채우고 `patchFired('ROP1-B410', ...)`를 발행한다(`strict-original`은 \|shakeY\| 전체 채움 유지).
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

<a id="review-20261216"></a>

## 2026-12-16 포팅 수정과 회귀 검증

2026-12-14~16에 기존 판정과 실패 사례를 기준으로 원본 APK와 웹을 다시 대조했다. 최초 감사의 기준은 `992df7c20`이며 수정 직전 `ebb14df91`에서 재현 여부를 다시 확인했다. 아래 결과는 팩 1 최종 검증본 `967ecb695`까지의 기록이다.

| 현재 Git 이력 | 감사 당시 커밋 | 변경 범위 |
|---|---|---|
| `ca6dcd4aa` | `59f821d2e` · `e753d27f7` | WEB-01~09와 QA-02를 제외한 진단·검사 수정, 타이틀 입력 검사 |
| `e92ffb6bd` | `c71104438` · `b004f12a5` · `967ecb695` | 키보드·오디오·저장과 회귀 검사 보강, CSS 대조, WEB-10 수정 |

| 구분 | 판정 | 관리 위치 |
|---|---|---|
| 최초 목록 22건 | 웹 9건과 검사·진단 11건을 수정했다. `QA-02`는 기준본에서 이미 통과했고 `ORIG-01`은 의도된 동작으로 종결했다. | [웹 수정 이력](rop1-original-bug-fixes.md#pack1-port-20261216) · [검사·진단](#qa-recheck) · [‘태현의 비밀’](rop1-original-bug-candidates.md#orig-01) |
| 후속 발견 | 타이틀 음악을 중복 요청하는 `WEB-10`을 추가로 수정했다. 검사 보완 11건은 별도 집계했다. | [타이틀 재생 검사](../tests/unit/rop1/rop1-title-bgm-dismiss.test.js) |
| 원작 결함 | 검사한 경로에서 새로 확정한 원작 버그는 없다. 기존 후보 6건은 승인 2건·원본 유지 4건이며 승인 보정은 총 402건이다. | [후보 재검토](rop1-original-bug-candidates.md#review-20261216) · [관측하지 못한 명령](#unobserved-commands) |

<a id="live-recheck"></a>

### 기존 실기 보고 5건 재검사

[최초 실기 보고서](rop1-live-parity-audit.md)의 번호를 따랐다. ‘미재현’은 아래 입력과 환경에서 확인한 범위에 한한다.

| 항목 | 판정 | 관찰 결과 |
|---|---|---|
| `P1-G01` 획득 팝업 | 미재현 | 엔딩 1까지 조합·분해 결과 10번 모두 획득 창의 확인 버튼이 입력을 받았고 한 번에 한 항목씩 닫혔다. |
| `P1-G02` 원본 모드 URL | 미재현 | 기본값은 `patched`이며 `patch=strict-original`과 `patchMode=strict-original` 모두 원본 재현 모드로 진입했다. 도움말 6개 주제의 화면이 두 URL에서 같았다. 모드 내 개별 오류는 WEB-03~06·08에서 고쳤다. |
| `P1-G03` 상태 안내 잔류 | 미재현 | 조합 안내가 두 번 모두 약 349ms 후 사라졌다. 맵 2 진입 뒤와 빠른 저장 확인 뒤에도 `#status`가 비었다. |
| `P1-G04` 가로 화면 한글 획 소실 | 기본 모드 수정 | 800×360, DPR 1에서 재현했다. [WEB-01](rop1-original-bug-fixes.md#pack1-port-20261216) 적용 뒤 주 메뉴와 저장 안내에서 사라진 픽셀이 0개였다. |
| `P1-G05` 최근 플레이 누락 | 미재현 | 직접 진입한 세 URL 모두 메인 메뉴에서 게임 종료를 확정하면 시리즈 선택으로 돌아왔다. `roomofprey.series.last=1`, ‘최근 플레이’ 표시와 `?game=1` 링크를 확인했다. |

<a id="qa-recheck"></a>

### 검사·진단 12건

| 항목 | 검증한 동작과 결과 |
|---|---|
| [QA-01 진단 갱신](../tests/unit/rop1/rop1-inspect-session.test.js) | `?inspect=1`과 `?game=1&inspect=1`에서 맵과 대사가 갱신됐다. `?game=1`에서는 진단 화면이 숨겨졌다. |
| [QA-02 공용 로딩](../tests/unit/rop1/rop1-host-input-p6.test.js) | 팩 1 전용 선택자를 기대하던 2건이 별도 작업에서 수정됐다. `ebb14df91`에서 [공용 로딩](../tests/unit/shared/boot-loading-retire.test.js) 관련 130건이 이미 통과해 종결했다. |
| [QA-03 빠른 저장 경계](../tests/unit/rop1/rop1-browser-p6.test.js) | 맵과 대기·진행 상태로 입력 가능 시점을 확인했다. DPR 1.25에서 물리 픽셀 x=871과 872의 안팎을 구분하고 저장 실패 뒤 재시도까지 검사했다. |
| [QA-04 키보드 조사](../tests/unit/rop1/rop1-keyboard-fast.test.js) | Enter와 숫자 키패드 5로 조사한 뒤 대사 종료와 이동을 기다렸다. 미니맵을 닫은 뒤의 좌표도 확인했다. |
| [QA-05 접촉 범위](../tests/unit/rop1/rop1-audit-projection.test.js) | 전체 세션 복제로 인한 메모리 부족을 피하도록 한 시점씩 검증했다. 부호 있는 폭·높이와 발 커서를 반영했다. 원본과 71개 맵의 물체 161개, 사각형 332개가 일치했다. |
| [QA-06 저장 실패](../tests/unit/rop1/rop1-save-diagnostics.test.js) | 쓰기 오류를 주입해 한국어 안내와 진단 1건을 확인했다. 재시도해 598자 저장에 성공했다. 엔딩 프로필 쓰기 실패도 한 번만 보고했다. |
| [QA-07 원본 입력 고정](../tools/rop-audit/rop1-native-story-review.mjs) | 검토한 입력 101개의 SHA-256(`d3f7b101…`)과 35번째 좌표 `[118,146]`을 고정했다. 양쪽 모두 스프라이트 6의 이벤트 9를 선택하고, 이벤트 16을 지정한 과거 입력은 거부했다. |
| [QA-08 엔딩 7](../tests/headless/fresh-ending7-route.mjs) | 맵 102 대사 97에서 Enter를 놓고 다음 두 선택지를 읽은 뒤 ‘자리를 지켰다’를 선택했다. 엔딩 7 제목·저장값·타이틀 복귀를 확인했다. |
| [QA-09 커서와 숫자 1](../tests/unit/rop1/rop1-story-contact.test.js) | 실제 커서 접촉을 읽고 135단계의 1키로 사용 대상을 지웠다. 150단계 맵 24에서 원본과 원본 재현은 명령을 실행하지 않았고 기본은 B207에 따라 이벤트 10을 골랐다. |
| [QA-10 잘림·흔들림](../tests/unit/rop1/rop1-sprite-clip-policy.test.js) | RGB565에서 잘림 36프레임과 흔들림 18프레임이 일치했다. 구형 클립을 적용하면 1,324픽셀, 흔들림을 빼면 36,546픽셀이 달랐다. 32비트 RGBA 변환 결과에는 차이가 남는다. |
| [QA-11 터치 해제](../tests/unit/rop1/rop1-clock-lifecycle.test.js) | 일시정지 직전 Android가 보낸 해제 20을 반영했다. 원본 재현에서 DEX 43건과 76개 경로의 16,644개 시점이 일치했다. 기본 모드의 차이 2,500건은 B379만 끄면 사라졌다. |
| [QA-12 엔딩 1](../tests/headless/fresh-ending1-driver.mjs) | 진행 중 ‘엔딩1 [종극]’ 전체를 읽고 맵 109 `F1`, 게임 오버 1, 대사 종료와 저장값을 함께 확인했다. 번호가 10~17인 엔딩을 1로 인정하지 않는다. |

추가 검사 보완 11건은 다음 세 묶음이다.

- **실행 준비 2건** — 브라우저가 거부한 미니게임 서버 포트를 다시 고르고, INT-11에서 타이틀 입력 전 두 화면 크기를 확인한다.
- **입력 동기화 7건** — 벽 파괴 후 상태, 거울의 가열과 발견, 팝업 수신, 대사 Enter, 엔딩 5 연속 질문을 각각 기다린다. 드라이어에서 마우스·터치 해제도 확인하고 엔딩 7에서 확정한 답을 다시 누르지 않는다.
- **CSS 대조 2건** — 수첩의 이전 스타일을 대조군으로 복원하고 팩 5·6의 회전 안내가 팩 1~4로 번지지 않는지 확인한다.

<a id="ending-checks"></a>

### 엔딩 18개와 검증 범위

기본 모드의 브라우저에서 **엔딩 18개의 전체 제목과 저장 비트**를 확인했다. 아래 저장값은 해당 경로를 끝낸 프로필의 3바이트를 저장 순서대로 쓴 16진수다. 엔딩 1을 먼저 연 경로에는 첫 바이트의 `02` 비트도 남는다. 조작·명령 수는 원본 재현 모드의 모델 대조에서 센 값으로, 경로마다 공통 구간을 다시 센다.

| 번호 | 화면 제목 | 도착 맵 | 저장값 | 조작 수 | 명령 수 |
|---:|---|---:|---|---:|---:|
| 0 | 타임 오버 | 19 | `01 00 00` | 104 | 1,942 |
| 1 | 종극 | 109 | `02 00 00` | 155 | 2,834 |
| 2 | 시작되는 악몽 | 110 | `06 00 00` | 159 | 3,046 |
| 3 | 남겨진 자 | 107 | `0A 00 00` | 193 | 3,583 |
| 4 | 호기심의 최후 | 102 | `12 00 00` | 241 | 4,273 |
| 5 | 시체들의 방 | 108 | `22 00 00` | 267 | 4,985 |
| 6 | 그게 나야 | 112 | `42 00 00` | 254 | 4,672 |
| 7 | 불신의 끝 | 114 | `82 00 00` | 268 | 4,988 |
| 8 | 백일몽 | 21 | `00 01 00` | 127 | 2,265 |
| 9 | 불청객 | 115 | `02 02 00` | 270 | 5,042 |
| 10 | 오발탄 | 109 | `02 04 00` | 327 | 5,823 |
| 11 | 어긋난 칼날 | 108 | `02 08 00` | 329 | 5,875 |
| 12 | 때늦은 후회 | 26 | `02 10 00` | 329 | 5,917 |
| 13 | 추락 | 31 | `02 20 00` | 416 | 6,422 |
| 14 | 전기구이 | 31 | `02 40 00` | 417 | 6,429 |
| 15 | 오판의 결말 | 33 | `02 80 00` | 436 | 6,597 |
| 16 | 눈부신 하늘 | 33 | `02 00 01` | 444 | 6,880 |
| 17 | 까만 방 | 50 | `02 00 02` | 471 | 6,681 |

- **브라우저** — 기본 모드 49/49건을 한 번에 통과했다. 실동선 41건, 렌더링 6건, 연동 2건이다. 엔딩 기록 파일 54개, 이벤트 35,124행을 검산했다. HTTP·페이지·콘솔 오류는 없었고 취소된 미디어 요청 20건은 다시 받아 디코딩했다. 종료 시 Chrome이 20초 안에 닫히지 않아 실행기가 종료했다. 검사 종료 코드는 0이었다.
- **원본 기록 재생** — 기존 ARM32 기록 68개 구간과 상위 구간의 연결을 확인하고 웹 모델을 다시 실행했다. 정규 18경로의 5,207개 조작에 회차 시작 33회를 더한 5,240개 지점에서 명령 88,254개의 순서와 상태 묶음 62,880개가 일치했다. [맵 50의 게임 오버와 맵 51 진입](rop1-original-bug-candidates.md#orig-01)은 대조 경로 2개로 따로 확인했다.
- **원본 재실행** — 처음부터 2·7·20·101단계까지 확인 입력을 각각 1프레임과 4프레임 간격으로 실행한 8건에서 268개 시점의 명령 5,200개와 선택 이벤트·상태 묶음 3,216개를 대조했다. [첫 회차 155단계](../tools/rop-audit/rop1-native-cycle-review.mjs)도 두 간격으로 실행했다. 원본 재현에서 명령·상태·미니게임 차이는 0건이었다. 기본 모드와의 차이는 B42(드라이어), B129(가방), B199·B270(40·46단계), B172(맵 22), B207(맵 24)을 개별로 켜고 꺼서 재현했다.
- **타이틀 음악** — 팩 1 단독 `--audio=core` 빌드에서 진단 화면을 끄고 엔딩 1 ‘종극’까지 진행했다. WEB-10 수정 후 실제 재생이 요청 파일과 일치한 횟수는 기본 모드 251/251, 원본 재현 모드 304/304였다.
- **단위·정적 검사** — 팩 1은 98개 파일 8,183/8,183건을 통과했다. 실패·취소·건너뜀은 0건이며 T0와 TypeScript도 통과했다. 기준본과 비교한 56개 파일 중 양쪽 통과 52개, 양쪽 실패 4개로 신규 실패는 없었다.
- **남은 실패** — 당시 공용 검사는 645/650건이었다. 팩 6의 다운로드·시작 오류 처리, 오디오 정리와 검사 등급, 공용 CSS 범위에서 총 5건이 실패했다. 감사 도구는 3,207/3,223건으로 과거 Git 참조 8개를 찾지 못해 16건이 실패했다. 두 묶음의 실패는 수정 전에도 있었다.

<a id="unobserved-commands"></a>

### 기본 모드에서 일치 여부를 확인하지 못한 18곳

수정 전 감사에서 원본 71개 맵의 명령 9,540곳 중 **9,522곳**은 웹 기본 모드에서 맵·함수·바이트 오프셋·명령·피연산자가 모두 일치했다. 나머지는 아래와 같다. 후속 재검토에서 추가로 관측한 일반 진행 명령은 없었다. `F`는 함수 번호, `@` 뒤는 바이트 오프셋이다.

| 구분 | 위치 | 확인한 조건 |
|---|---|---|
| 승인 보정 10곳 | 맵 5 `F17@21,25`(B199), 맵 12 `F19@0`(B144), 맵 22 `F0@48`·`F25@62`(B172), 맵 25 `F0@7`·`F1@7`·`F2@7`(B276), 맵 31 `F13@0,5`(B168) | 9곳은 원본 재현 모드에서 원래 명령을 관측했다. 맵 22 `F25@62`는 원래 분기에서도 진입 경로를 찾지 못했다. 아래 8곳에 중복으로 세지 않는다. |
| 경로 미확인 2곳 | 맵 0 `F3@0,2` | 맵 106의 두 진입 경로가 모두 이벤트 1을 켠 뒤 맵 0으로 보낸다. |
| 경로 미확인 1곳 | 맵 2 `F12@0` | 조명 이벤트 14가 13보다 먼저 켜진다. 13만 켜진 조합을 찾지 못했다. |
| 경로 미확인 2곳 | 맵 15 `F13@0,5` | 마네킹 이벤트 61을 켜기 전에 구역 5가 꺼진다. 스프라이트 0에도 유효한 충돌 영역이 없다. |
| 경로 미확인 3곳 | 맵 23 `F2@0`·`F3@0,3` | 확인한 진입 경로에서는 장면 처리 후 맵 115로 바로 이동한다. |

### 같은 범위로 다시 검사하기

저장소 루트에서 [QA 환경](QA_AND_VERIFICATION.md)을 준비한 뒤 실행한다. 첫 명령은 팩 1 단위·정적 검사, 둘째는 엔딩 0~17의 실제 도달을 요구하는 브라우저 검사다. 원본 실행 기록과의 별도 대조는 이 두 명령에 포함되지 않는다.

```sh
node scripts/qa-gate.mjs --pack 1 --unit-jobs 1 --timeout-scale 4 --no-browser --no-sweep
node scripts/qa-headless.mjs --game 1 --workers 3 --filter '^(boot-title|opening-newgame-map0|mobile-touch-first-room|mobile-softkey-menu-skip|rop1-|series-select-|pause-resume-remount|item-character-transfer-room0|keyboard-|minimap-modal-map0|legal-map1-combine-map2|native-menu-smoke|native-choice-menu|native-overview-lifecycle|first-chapter-minigame0|save-reload-idle|seam-|render-)|^fresh-(chain-)?ending[0-9]+-(timeout-)?native\b' --require-ending all
```
