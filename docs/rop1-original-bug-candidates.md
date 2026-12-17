# 원본 버그 후보 (팩1 클린룸 감사)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.

팩1(검은방 1) 1회차 클린룸 감사에서 확인된 **원본 APK(`roomofprey1_64bit_v6.apk`) 자체의 버그로 보이거나 원본 고유의 제약으로 판별된 동작**을 모은 문서다. 정책상 포트는 `strict-original` 모드에서 이 동작을 원본 그대로 재현하며, 보정 승인과 원작 유지(`keep-native`) 판정을 구분해 기록한다.

- 2026-10-28 사용자 결정과 2026-11-25 행동-전용(behavioral-only) 분리 기준에 따라 실제 동작·UX 결함으로 승인된 항목은 [승인된 원본 동작 개선](rop1-original-bug-fixes.md) 표에 `ROP1-Bxx`로 올리고 `PatchPolicy`(`src/packs/rop1/core/patches/policy.js`)로 제어한다.
- 이미 기존 라운드에서 승인되어 `ROP1-B01..B408`로 반영된 400개 항목은 이 문서에 중복 등재하지 않는다. 모두 [승인된 원본 동작 개선](rop1-original-bug-fixes.md)에 기록되어 있다.
- 원본 코드에는 있지만 출하된 게임 데이터로는 일어나지 않는 동작(도달 불가)은 단순 비파괴 특성으로 분류한 항목 외에는 이 문서에 넣지 않는다. 그 판정과 근거는 감사 기록에만 남긴다.
- 위 분류와 아래 후보 6건은 1회차 클린룸 감사 및 Phase-2 검증 기록을 따른다. [2026-12-16 재검토 결과](#review-20261216)와 [‘태현의 비밀’ 판정](#orig-01)을 뒤에 덧붙였다.

> **1회차 클린룸 감사 신규 후보 6건 — 승인 보정 2건 (ROP1-B409, ROP1-B410) + 원본 유지(keep-native) 4건 = 6건, 잔여 미결정 0건** (기존 승인 항목 `ROP1-B01..B408` 400건은 [승인된 원본 동작 개선](rop1-original-bug-fixes.md)에 이미 등재). 상세 보정 위치·정책은 [승인된 원본 동작 개선](rop1-original-bug-fixes.md) 및 `src/packs/rop1/core/patches/policy.js` 참고.

| ID | 항목 | 원본 동작 | 버그로 보는 이유 | 현재 포트 | 보정안 | 판정 |
|---|---|---|---|---|---|---|
| S04-R1-01 | 세로 화면 흔들림(`drawMap` state 4) 검은 여백 띠가 카메라 스크롤 여유분을 빼지 않고 \|shakeY\| 전체를 채움 | `drawMap`(@0x4fea0..0x4ff1c, 0x50364..0x503c4)은 `shakeY != 0`일 때 카메라 여유(`cameraY` 또는 `maxY - cameraY`)로 일부 행이 배경으로 채워지더라도 항상 전체 \|shakeY\| 높이로 `DM_FillRectRGB` 검은 띠를 덮어쓴다(가로 축 `ROP1-B325`의 Y축 대칭 결함; 출하 맵 71종은 `maxY = 0`이라 미발현). | 실제로 배경 이미지가 덮은 행까지 검은 사각형으로 지워 버려 흔들림 시 화면 위아래가 실제 이동량보다 과도하게 가려진다(`ROP1-B325` X축 보정과 대칭). | patched: ROP1-B410 보정 / strict-original: 원본 재현 | `patched`(`ROP1-B410`)에서 상단은 `dy - cameraY`, 하단은 `cameraY - dy - maxY`만큼 실제로 노출된 행만 검은색으로 채우고 `patchFired('ROP1-B410', ...)`를 기록한다. `strict-original`은 원본 \|shakeY\| 전체 채움을 유지한다. | `Approved (ROP1-B410)` |
| S05-R1-01 | `Cursor_moveY`가 세로 스크롤 중(`camY != 0`) 커서 상단 하한(`>= 4`) 클램프를 생략함 | `Cursor_moveY`(@0x30f48..0x30fd0, 분기 0x30f4c..0x30f5c)는 `[camera + 0x2c]`(`camY`)가 0일 때만 `cursorY >= 4`로 제한하고, `camY != 0`이면 `-9`/`-40` 이동 뒤에도 상단 하한(`4`)을 검사하지 않는다(`Cursor_moveX`의 `ROP1-B160`과 동일한 축 대칭 결함; 출하 맵 71종은 전부 높이 206px 이하라 미발현). | 가로 축(`Cursor_moveX`, `ROP1-B160`)과 달리 세로 축만 카메라가 0이 아닐 때 커서 최소 좌표 `4` 제한을 건너뛰어, 세로 스크롤 맵에서 커서가 상단 경계(`y < 4`) 밖으로 밀려날 수 있다. | patched: ROP1-B409 보정 / strict-original: 원본 재현 | `patched`(`ROP1-B409`)에서 `axis === 'y'`일 때도 `camY != 0`에서 `cursorY < 4`이면 `4`로 보정하고 `patchFired('ROP1-B409', ...)`를 기록한다. `strict-original`은 원본 동작을 유지한다. | `Approved (ROP1-B409)` |
| S05-R1-02 | 이미지 문(`imageIndex != -1`)에서 이미지 조회 실패(`getObjImgIdx == -1`) 시 `door.w`/`door.h` 대신 `-1`을 반환 | `getEvtObjColW`(@0x39c10..0x39cfc), `getEvtObjColH`(@0x39ab0..0x39b9c), `getEvtObjColX`(@0x39eec..0x39ff4), `getEvtObjColY`(@0x39d70..0x39e74)는 `imageIndex != -1`이고 `getObjImgIdx == -1`이면 문 크기 `[r1, #0x20]`/`[r1, #0x24]`로 폴백하지 않고 네 함수 모두 `-1`을 반환한다(출하 VFS 문 69개는 전부 `imageIndex == -1`이라 미발현). | 문에 명시된 폴백 크기 대신 미초기화/실패 센티넬 `-1`을 네 좌표 게터 전체가 반환해 해당 문 충돌 판정이 무효화된다. | 원본 그대로 재현 (keep-native) | `getObjImgIdx == -1`일 때 fail-closed(`{ x: -1, y: -1, w: -1, h: -1 }`) 대신 `door.w`/`door.h` 기준 폴백을 사용한다. | `keep-native` |
| S09-R1-01 | `HF_GetLineWidth`가 `pos > 0`(`startOffset != 0`)일 때 시작 오프셋 `r7`을 더하지 않고 인덱스 `0`부터 폭을 계산 | `HF_GetLineWidth`(@0x47490..0x474f8)는 `HF_GetByteLenPrintable`(@0x473c0)이 `r2 = pos` 기준 상대 바이트 수를 반환하는데도 `HF_GetWidth2`(0x474dc..0x474f4)에 `r1 = B_end + B_prev`만 넘기고 `r7`(`pos`)을 더하지 않는다. 단, APK의 모든 `align == 2` 호출부(`EventMgr_setTextScript` @0x37740..0x37768, `HF_DrawText3` @0x48f2c)는 `startOffset = 0`만 전달해 도달 불가하다. | 다중 페이지 오른쪽 정렬 문자열(`startOffset > 0`)이 들어오면 이전 페이지 구간부터 길이를 재서 정렬 좌표가 어긋날 수 있다. | 원본 그대로 재현 (keep-native) — 출하 `align == 2` 호출부는 모두 `startOffset = 0`이고 JS는 줄별 `line.items` 폭 합산(`ROP1-B299`) 사용 | `HF_GetWidth2` 호출 시 `B_end + B_prev + pos`와 `B_prev + pos`로 시작 오프셋 `r7`을 더한다. | `keep-native` |
| S09-R1-02 | `HF_DrawTextAnchorH3`가 아이콘 그리기 `pixelPen`을 `(iconW - 3)`으로 이동시키면서 줄바꿈 `pen`은 `+iconW` 전진, Pass 1은 아이콘당 `7px`로 계산 | `HF_DrawTextAnchorH3` Pass 1(@0x47c70..0x47d34)은 ASCII 아이콘 바이트를 모두 `7px`(`0x47ce4`)로 합산하고, Pass 2(@0x48480..0x484ec)는 아이콘을 `r7 = pixelPen - 3`에 그린 뒤 논리 `pen`은 `+iconW`, `pixelPen`은 `pixelPen - 3 + iconW`로 갱신해 이후 글자가 `3px` 왼쪽으로 당겨진다. | 줄바꿈 폭 계산(`7px` 또는 `pen + iconW`)과 실제 그리기 시작 X(`pixelPen - 3`)가 어긋나 아이콘이 포함된 줄의 문자 배치가 `3px`씩 겹치거나 이동한다. | 원본 그대로 재현 (keep-native) | Pass 1과 Pass 2 모두 실제 아이콘 폭을 동일 기준으로 합산하고 `-3px` `pixelPen` 이동을 제거한다. | `keep-native` |
| S18-R1-01 | `GameFrame_drawTimer`가 `3,600,000 ms` 이상 시간을 `mod 60m`으로 절사해 시(hour) 단위를 생략함 | `GameFrame_drawTimer`(@0x3d2a8..0x3d2f8)는 남은 시간에서 `hours`(`3,600,000 ms`)를 뺀 뒤 `MM:SS.CC`만 그린다(예: `3,723,450 ms` = `1h02m03.45s` → `02:03.45`). 물리 HUD `TIMER_CLIP_X = [178, 187, 196, 199, 208, 217, 222, 231]`가 8글리프 슬롯만 제공하기 때문이며, 팩 1 출하 타이머는 모두 60분 미만이다. | 60분 이상 남은 값이 들어오면 시간 단위가 잘려 60분 미만 카운트다운처럼 표시된다. | 원본 그대로 재현 (keep-native) | 8슬롯 HUD 제한 밖 별도 시간 자릿수를 추가하거나 59:59.99로 포화한다. | `keep-native` |

## 항목별 위치

### S04-R1-01 세로 화면 흔들림(`drawMap` state 4) 검은 여백 띠가 카메라 스크롤 여유분을 빼지 않고 \|shakeY\| 전체를 채움

- 원본 위치: `drawMap` @0x4f71c (`0x4fea0..0x4ff1c`, `0x50364..0x503c4`)
- 포트 재현 지점: `src/render/renderer.js:2085` (`paintVerticalShakeStrip`), `src/packs/rop1/host/room-paint.js:1486` (`buildSceneState`, 구 `src/app.js:10083-10089`에서 이관) — `strict-original` 모드에서 원본 \|shakeY\| 전체 채움 재현
- 보정 방법: `patched` 모드(`ROP1-B410`)에서 상단 띠는 `dy - cameraY`, 하단 띠는 `cameraY - dy - maxY`만큼 실제로 배경이 덮지 않는 노출 행만 검은색으로 채우고, 높이가 줄어든 경우 `patchFired('ROP1-B410', ...)`를 발행한다.
- 상태: `Approved (ROP1-B410)` — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R1-01 `Cursor_moveY`가 세로 스크롤 중(`camY != 0`) 커서 상단 하한(`>= 4`) 클램프를 생략함

- 원본 위치: `Cursor_moveY` @0x30f48..0x30fd0 (`0x30f4c..0x30f5c`)
- 포트 재현 지점: `src/game/vm.js:3338` (`applyScriptedCursorDelta`) — `strict-original` 모드에서 `camY != 0`일 때 `>= 4` 하한 클램프 생략 재현
- 보정 방법: `patched` 모드(`ROP1-B409`)에서 `axis === 'y'`일 때도 `camera !== 0`에서 `candidate < PLAYER_CURSOR_MIN(4)`이면 `4`로 보정하고 `patchFired('ROP1-B409', ...)`를 발행한다.
- 상태: `Approved (ROP1-B409)` — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R1-02 이미지 문(`imageIndex != -1`)에서 이미지 조회 실패(`getObjImgIdx == -1`) 시 `door.w`/`door.h` 대신 `-1`을 반환

- 원본 위치: `getEvtObjColW` @0x39c10, `getEvtObjColH` @0x39ab0, `getEvtObjColX` @0x39eec, `getEvtObjColY` @0x39d70
- 포트 재현 지점: `src/game/player-actions.js:818-821` (`checkNativeCursorContact`) — 의도적으로 `{ x: -1, y: -1, w: -1, h: -1 }` fail-closed 유지(출하 VFS 문 69개 중 `imageIndex !== -1` 0건)
- 보정 방법: 미조회 시 문 데이터 `door.w`/`door.h`로 폴백할 수 있으나 원작 실패 경로 및 충돌 정합성을 위해 유지한다.
- 상태: `keep-native` (출하 데이터 미발현·fail-closed 원작 패리티 유지)

### S09-R1-01 `HF_GetLineWidth`가 `pos > 0`(`startOffset != 0`)일 때 시작 오프셋 `r7`을 더하지 않고 인덱스 `0`부터 폭을 계산

- 원본 위치: `HF_GetLineWidth` @0x47490..0x474f8, `HF_GetByteLenPrintable` @0x473c0
- 포트 재현 지점: `src/packs/rop1/host/dialogue-reveal.js:167` (`slicePageForReveal`, 구 `src/app.js:680-682`에서 이관)는 `ROP1-B299`에 따라 줄별 `line.items` 폭을 직접 합산하며, APK `align == 2` 호출부는 모두 `startOffset = 0`
- 보정 방법: `HF_GetLineWidth`가 `pos > 0`일 때 `r7`을 더하도록 보정하는 안이 있으나 출하 데이터에서 도달 불가능하다.
- 상태: `keep-native` (출하 호출 경로 도달 불가)

### S09-R1-02 `HF_DrawTextAnchorH3`가 아이콘 그리기 `pixelPen`을 `(iconW - 3)`으로 이동시키면서 줄바꿈 `pen`은 `+iconW` 전진, Pass 1은 아이콘당 `7px`로 계산

- 원본 위치: `HF_DrawTextAnchorH3` @0x47c70..0x47d34, @0x48480..0x484ec
- 포트 재현 지점: `src/render/text.js:529-546` (`ICON_PIXEL_OFFSET`, `drawX = P - ICON_PIXEL_OFFSET`, `P = drawX + drawAdv`, Pass 1 `7px` 페이지 분할)
- 보정 방법: `ICON_PIXEL_OFFSET` 차감을 제거하면 원작 대화창 줄바꿈·페이지 분할 위치가 달라지므로 원작 시각·레이아웃을 유지한다.
- 상태: `keep-native` (비파괴 시각·페이지 분할 패리티 유지)

### S18-R1-01 `GameFrame_drawTimer`가 `3,600,000 ms` 이상 시간을 `mod 60m`으로 절사해 시(hour) 단위를 생략함

- 원본 위치: `GameFrame_drawTimer` @0x3d2a8..0x3d2f8
- 포트 재현 지점: `src/render/native-hud.js:130-145` (`timerDigitDraws`, `TIMER_CLIP_X = [178, 187, 196, 199, 208, 217, 222, 231]`, `Math.trunc((ms % 3600000) / 60000)`)
- 보정 방법: 8슬롯 HUD 자산(`i/_IMG_TN`) 구조상 시(hour) 자릿수가 없고 출하 타이머가 모두 60분 미만이므로 단위 테스트(`rop1-render-fast.test.js`, `audit-rop1-fast-p2.test.js`)로 고정된 원작 동작을 유지한다.
- 상태: `keep-native` (물리 HUD 8슬롯 기하 제약·단위 테스트 고정)

<a id="review-20261216"></a>

## 2026-12-16 원본 후보 재검토

기존 후보 6건의 판정을 유지한다. `S04-R1-01`과 `S05-R1-01`은 각각 [ROP1-B410과 ROP1-B409](rop1-original-bug-fixes.md)로 이미 보정했다. 나머지 네 건은 아래 조건에서 다시 확인했다. 이번 [포팅 회귀 감사](rop1-cleanroom-audit.md#review-20261216)에서 새로 확정한 원작 버그는 없다.

| 원본 유지 항목 | 재확인한 근거 | 다시 확인할 조건 |
|---|---|---|
| `S05-R1-02` 문 충돌 영역 | 맵 71개의 문 69개가 모두 기본 경로(`imageIndex = -1`)를 사용한다. 출하 데이터에서는 이미지 문 조회 실패가 발생하지 않았다. | 이미지 문을 추가하거나 문 리소스를 바꿀 때 |
| `S09-R1-01` 오른쪽 정렬 | 자막 명령 51곳의 서로 다른 문구 39개를 폭 218로 원본 ARM에서 그렸다. `HF_GetLineWidth` 호출 67회 모두 시작 인덱스가 0이었고 원본 재현 모드의 39개 화면이 일치했다. | 오른쪽 정렬을 0보다 큰 오프셋에서 시작할 때 |
| `S09-R1-02` 문장 안의 아이콘 | 폭 218에서 원본 재현 모드의 아이콘 62개와 기본 모드의 12개가 첫 폭 7px, 아이콘마다 그리기 위치 −3px인 원래 규칙을 따랐다. | 아이콘 폭이나 줄바꿈 규칙을 변경할 때 |
| `S18-R1-01` 시간 표시 | 0ms와 3,600,000ms가 같은 8칸으로 표시된다. 출하 명령의 타이머 설정은 맵 17의 10·5·5분과 맵 21의 0분뿐이다. | 한 시간 이상의 타이머가 도입될 때 |

<a id="orig-01"></a>

### ORIG-01 · ‘태현의 비밀’은 게임 오버로 끝나는 이스터 에그

맵 50에서 ‘태현의 비밀’을 두 번 선택하면 `F8@73`에서 게임 오버 3으로 이어진 뒤 메인 메뉴로 돌아간다. 새 엔딩 비트는 기록하지 않는다. 2026-12-15에 의도된 이스터 에그로 확인해 동작을 유지했다. 원본 후보 6건과 승인 보정 수에는 포함하지 않는다.
