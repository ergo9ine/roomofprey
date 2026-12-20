# 원본 버그 후보 (팩2 클린룸 감사)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.
>
> ※ 후보 목록 아래 '항목별 위치'의 파일 경로는 Wave 4 모듈 경로(`src/packs/rop1|2|3/...`)로 표기했으며, 행 번호는 이관 전 구 파일 기준 기록이다.

팩2(검은방 2) 클린룸 감사에서 **원본 APK 자체의 버그로 보이는 동작**을 모은 문서다. 기본 `patched`는 승인된 보정을 따르고 `strict-original`은 원본 동작을 그대로 재현한다. 보정 여부는 사용자가 정한다.

- 보정하기로 하면 해당 항목을 [승인된 원본 동작 개선](rop2-original-bug-fixes.md) 표에 ROP2-Bxx로 올리고, 코드의 `ORIGINAL-BUG <ID>` 표시 지점을 보정안대로 고친다.
- 아래 표는 1차부터 7차까지 152건과 2026년 12월 18일 승인된 P2-24 한 건을 합친 153건이다. 사전 승인 규칙 ROP2-B01부터 ROP2-B04까지 네 건은 이 153건 집계에서 제외하며 [승인된 원본 동작 개선](rop2-original-bug-fixes.md)에 있다.
- 원본 코드에는 있지만 출하된 게임 데이터로는 일어나지 않는 동작(도달 불가)은 이 문서에 넣지 않는다. 그 판정과 근거는 감사 기록에만 남긴다.
- 감사 라운드마다 ID가 새로 매겨진다. 2차 이후 항목은 ID 뒤에 `(2차)`처럼 라운드를 붙인다. 코드의 `ORIGINAL-BUG` 표시는 라운드 없이 원래 ID를 쓰므로, 같은 ID의 표시가 두 곳이면 항목별 위치의 파일 경로로 구분한다.
- 이 문서는 클린룸 감사 기록에서 생성된다. 이전 감사 문서를 근거로 쓰지 않는다.

> **2026년 11월 27일 기준 1차부터 7차까지 152건** 승인 142건, 원본 유지 10건이다. 승인 142건은 기존 승인 45건, 기존 원본 유지 승격 75건, 7차 신규 22건의 합이다. 상세 내용은 [승인된 원본 동작 개선](rop2-original-bug-fixes.md) 및 `src/packs/rop2/core/patches/policy.js`를 참고한다.

[P2-24 엔딩16 ‘농락’ 제목이 흰 배경에 가려지는 문제](#p2-24)는 2026년 12월 18일에 `ROP2-B26`으로 승인됐다.

| ID | 항목 | 원본 동작 | 버그로 보는 이유 | 현재 포트 | 보정안 | 판정 |
|---|---|---|---|---|---|---|
| P2-S06-18 | 앱 복귀 때마다 프레임 속도가 20fps(50ms)로 강제된다 | MainFrame_ShowNotify @0x5c048가 MyTimer_setTimer @0x68c04를 호출하고, 그 안에서 MyTimer_setFrameRateMenu @0x68b4c가 mov r0,#0x14(20fps)를 넘겨 50ms를 무조건 설정한다. 미니게임 중이 아닌 일반 방이나 타이틀에서 복귀해도 사용자가 옵션에서 고른 속도가 50ms로 덮어써진다. | 일시정지에서 복귀할 때는 화면 갱신만 재개하면 되는데, 복귀할 때마다 사용자가 고른 프레임 속도를 무시하고 20fps로 되돌린다. 미니게임 복귀용 규칙이 모든 복귀에 적용된 것으로 보인다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 복귀 시에는 저장된/선택된 프레임 속도를 유지하고, 미니게임에서 복귀할 때만 50ms를 강제한다. | `Approved (ROP2-B15)` |
| P2-S08-11 | ResReQ 완료 첫 프레임이 이전 선택지의 회색 펜 색을 물려받는다 | ResReQ_Render 상태 1은 본문 텍스트를 @0x74cf8에서 그린 뒤에야 @0x74d2c에서 HF_SetColor로 흰색을 설정한다. 그래서 완료 화면의 첫 프레임은 직전 선택지(아니오)의 회색(#4c4c4c) 펜으로 그려지고, 다음 프레임부터 흰색이 된다. | 본문을 그리기 전에 펜 색을 설정하지 않아 이전 화면의 색이 그대로 새어 나온다. 같은 프레임 안에서 색을 먼저 지정하면 사라질 단순한 순서 실수다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 상태 1 첫 프레임부터 본문을 흰색(p.msg.color)으로 그린다. | `Approved (ROP2-B21)` |
| S01-01 (4차) | 대화 색상 제어 문자가 데이터 관리 메뉴로 상속되는 공유 HF 펜을 갱신하지 않는 현상 | HF 텍스트 그리기가 처리한 색상 제어 문자(CTT 이스케이프)는 프로세스 전역의 단일 HF 펜(_fontColor @0xa18ac)을 변경합니다. EventMgr_drawTextFrame(@0x3c830)은 본문 그리기(0x3c98c) 전 0x3c87c에서 흰색으로 설정하지만 그리기 후에는 색상을 초기화하지 않습니다. 따라서 리셋(&)이 없는 금색 대사(}잠긴 철문이다.)가 출력된 후 펜 색상은 0xc4eb(#c69f59)로 남습니다. 주인공이 선택된 상태의 필드 화면 및 루트 메뉴는 이 펜을 보존하며, 옵션 메뉴 진입 직후 렌더링 전 UP, OK 입력으로 NetMenu state 4에 진입하면 NetMenu_drawBox(@0x6abb8)는 HF_SetColor 없이 HF_DrawTextAnchorH2를 호출하여 해당 금색 펜으로 데이터 관리 안내문을 그립니다. | NetMenu_drawBox가 텍스트 박스를 그릴 때 자체적으로 HF_SetColor를 호출하여 펜 색상을 초기화하지 않아, 직전에 실행된 대화의 색상 제어 문자가 전혀 관계없는 시스템/네트워크 팝업 메뉴의 텍스트 색상에 영향을 미치는 것은 의도되지 않은 원작의 결함으로 보입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_drawBox(@0x6abb8)에서 안내문 텍스트를 그리기 전에 명시적으로 HF_SetColor(0xffffff)를 호출하여 팝업 안내문 텍스트가 항상 흰색으로 렌더링되도록 수정합니다. | `Approved (ROP2-B21)` |
| S01-01 (5차) | OS 벽시계 역행(rollback) 시 선택지·챕터·플레이타임 시계의 부호 있는 경과 시간 반영 | 게스트 MIDASKernelManager::currentTime(0x80a14)은 단조 시계가 아닌 ftime(ARM64 브리지 0x1bc080의 system_clock::now)을 호출하며, EventMgr_drawSTimer(0x3d77c-0x3d7e0), EventMgr_STimerPause(0x3a2a8-0x3a2cc), GameFrame_PlaytimePause(0x42fd4-0x42ff8), GameFrame_TimerPause(0x43100-0x4311c) 모두 0 하한 클램프 없이 부호 있는 64비트 뺄셈(elapsed - anchor + now)으로 경과 시간을 누적한다. 예를 들어 100000 ms에 시작해 105000 ms에 관측된 15초 선택지(SCR_M_02 action 25 op65)가 시계 보정으로 103000 ms에 숨김(hide)되고 104000 ms에 복귀(show)하면 경과 시간 4000 ms(잔여 11초) 및 플레이타임 4000 ms가 되며, 시작 시각 이전인 98000 ms로 역행하면 경과 시간 -2000 ms가 그대로 유지되어 화면에 17초와 65px 배경 위 73px 게이지 막대를 그리고 자동 선택 시점도 늦춰진다. 유휴 GameFrame의 10분 챕터 타이머(SCR_M_24 action 0 op28) 역시 hide 직전 역행분(-2000 ms)을 반영해 3000 ms 경과(597000 ms 잔여)와 플레이타임 3000 ms를 기록한 뒤 숨김 구간 동안 일시정지한다. | OS 시간 동기화(NTP 등)로 벽시계가 뒤로 이동할 때 플레이타임이나 챕터 타이머 경과 시간이 줄어들고, 제한시간 선택지 카운트다운이 설정된 최대 시간(예: 15초)을 초과해 17초 및 배경 폭(65px)을 넘기는 73px 막대로 렌더링되며 타임아웃 자동 선택이 지연되는 것은 단조 시계 대신 벽시계(ftime)를 사용하고 음수 경과 시간을 클램프하지 않아 발생한 의도치 않은 동작이다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 벽시계 보정으로 인해 플레이타임·챕터 경과 시간이 감소하거나 제한시간 선택지 잔여 시간이 초기 설정 시간을 초과하지 않도록 단조 경과 시간(performance.now 기반 단조 클록 또는 비음수 델타/경과 시간 하한 0 클램프)을 사용한다. | `Approved (ROP2-B24)` |
| S01-03 (2차) | 씬 로더가 텍스트 뱅크 크기(Sum(len)+count) 대신 Sum(len)+2*count 바이트를 복사하여 힙 버퍼 끝을 count 바이트 초과 읽기함 | 문자열이 있는 154개 씬(전체 156개 중 문자열이 0개인 99번, 152번 제외)을 로드할 때, Interpreter_initialize(0x56460)가 길이 합산(0x5652c~0x56544) 후 0x56548의 `add sl, sl, r4, lsl #1`로 복사 크기를 `Sum(len)+2*count`로 계산하여 UM_LoadRes(0x75f98/0x75fc8)가 정확한 VFS 레코드 크기로 할당한 `ms/SCR_M_NN` 버퍼 끝 너머 `count`(최대 255) 바이트를 문자열 테이블 `[G+0x70]`에 초과 복사한다. 단, EventMgr_getStringOffset/getString/getStringSize(0x39114~0x391c8)는 `id < count` 범위만 참조하므로 초과 복사된 꼬리 영역은 절대 읽히지 않는다. | 텍스트 뱅크의 개수 바이트 뒤 실제 유효 데이터는 `[길이 테이블 count 바이트] + [문자열 본문 Sum(len) 바이트]` 즉 `Sum(len)+count` 바이트인데, `count`를 두 번 더하는 산술 실수로 할당된 레코드 버퍼 경계 밖 힙 메모리를 읽는다. | 원본 그대로 재현 (keep-native) | 0x56548의 `lsl #1`을 제거하여 유효한 텍스트 뱅크 길이인 `Sum(len)+count` 바이트만 할당 및 복사하도록 수정한다. | `keep-native` |
| S01-V02 (2차) | 새 대사창이 이전 대사창의 CP949 바이트 단위 페이지 길이(+0x8c)를 그대로 물려받아 첫 tickTextBox 전 연속 OK 두 번 시 바이트 경계로 페이지를 넘기거나 닫음 | 대사창을 닫는 EventMgr_initTextBox(0x3a3b8, 0x3a3e8~0x3a42c)와 새 대사창을 여는 EventMgr_setTextBox(0x3c5a4, `+0x84 = EventMgr_getStringSize(id) - 1` 바이트 길이 저장)가 모두 페이지 바이트 길이 필드 `+0x8c`를 초기화하지 않으며, `+0x8c`는 다음 프레임의 EventMgr_tickTextBox(0x3dc94) -> EventMgr_setCurLineLength(0x3d140)에서야 갱신된다. 그 사이에 OK 키 두 번이 연속 입력되면 EventMgr_keyPressedInTextBox(0x3d1f8)가 첫 번째 OK에서 `+0x88 := +0x8c`(이전 박스의 CP949 바이트 페이지 길이, 0x3d270~0x3d274)로 설정하고, 두 번째 OK에서 `+0x80 + +0x88`을 새 문자열의 전체 CP949 바이트 길이 `+0x84`와 비교(0x3d23c~0x3d250)한다. 예를 들어 씬 0 함수 19 자판기 이벤트에서 53번 대사(28바이트, 17글자)를 닫은 직후 열린 54번 대사(29바이트, 17글자)에 첫 tickTextBox 전 OK 두 번이 들어오면 첫 OK로 28바이트까지 표시한 뒤 두 번째 OK에서 `28 < 29`이므로 창을 닫지 않고 마지막 1바이트(`?`)만 남은 2페이지(`+0x80 = 28`, `+0xbf = 1`, `+0x8c = 1`)로 넘긴다. | 이전 대사창의 페이지 길이가 초기화되지 않은 채 새 대사창에 잔류하여, 새 문자열의 실제 줄바꿈/페이지 길이와 무관한 임의의 CP949 바이트 위치에서 페이지가 잘리거나 조기 종료될 수 있다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 대사창을 닫거나 새로 설치할 때 `+0x8c`를 0으로 초기화하거나(또는 키 입력 처리 전에 현재 문자열의 첫 페이지 길이를 먼저 측정하여), 이전 박스의 바이트 길이가 새 박스의 페이지 판정에 영향을 주지 않게 한다. | `Approved (ROP2-B20)` |
| S02-01 (5차) | 시스템 시각이 뒤로 보정되면 시간제한 선택지의 남은 시간이 원작처럼 늘어남 | EventMgr_drawSTimer(0x3d77c~0x3d7e4)와 EventMgr_STimerPause(0x3a2a8~0x3a2cc)는 CLOCK_REALTIME 기반의 MC_knlCurrentTime 샘플에서 기준 시각(anchor)을 부호 있는 64비트로 감산하며 0 하한 클램프를 두지 않는다. 따라서 100000ms에 시작된 15초 선택지가 시스템 시각 역행으로 98000ms에서 측정되면 경과 시간이 -2000ms가 되어 표시 초가 17초로 늘어나고, 112001ms에서는 아직 2초가 남아 확정되지 않으며 114001ms에 이르러서야 0초가 되어 선택 스위치 비트 0을 기록한다. | 선택지 제한 시간은 단조 증가(monotonic) 시계로 측정해야 시스템 시간 자동 보정의 영향을 받지 않는데, 원작이 실시간 벽시계(CLOCK_REALTIME) 차이를 부호 있는 정수로 누적해 음수 경과 시간이 발생하고 제한 시간이 의도보다 길어진다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 시간제한 선택지의 경과 시간 산출과 일시정지 누적에서 단조 시계를 사용하거나 음수 경과 증분을 0 이상으로 제한하여 벽시계 역행으로 제한 시간이 늘어나지 않게 한다. | `Approved (ROP2-B24)` |
| S02-02 (5차) | 수첩 메뉴를 열 때 시스템 시각 역행분이 챕터 타이머와 플레이타임에 그대로 반영됨 | GameFrame_KeyProc의 CLR/7/9 분기(0x44ec4)는 수첩을 열기 전에 GameFrame_TimerPause(1)(0x430c0)와 GameFrame_PlaytimePause(1)(0x42f98)를 순서대로 호출한다. 두 함수 모두 CLOCK_REALTIME 샘플과 기준 시각의 차이를 0 하한 없이 부호 있는 64비트로 합산하므로, 기준 시각이 100000ms인 10분(600000ms) 챕터에서 98000ms/98010ms 샘플로 수첩을 열면 챕터 경과 시간은 -2000ms(남은 시간 602000ms), 플레이타임은 10000-1990=8010ms로 누적된 채 일시정지된다. | 수첩 진입 시점의 경과 시간 측정이 단조 시계가 아닌 실시간 벽시계를 사용해, 프레임 선두와 수첩 진입 사이에 시스템 시각이 뒤로 이동하면 플레이타임이 줄어들고 챕터 남은 시간이 원래 제한 시간보다 길어진다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 수첩 메뉴 진입 시 챕터 타이머와 플레이타임 일시정지 증분을 단조 시계로 계산하거나 음수 증분을 0으로 제한하여 벽시계 역행으로 누적 시간이 감소하지 않게 한다. | `Approved (ROP2-B24)` |
| S02-03 | 웹 게임 백그라운드 전환 시 EventMgr 소유의 선택지 제한시간, 챕터 타이머, 플레이타임 시계가 정지되지 않는 원작 버그 | 시간제한 선택지(STimer), 이벤트, 또는 EventMgr 소유의 터미널 화면(GameOver 연출, 스태프롤)이 활성화되어 있을 때 앱을 백그라운드로 전환하면 프레임 렌더링은 중지되지만 EventMgr_HideNotify/ShowNotify가 빈 함수(bx lr)여서 타이머가 일시정지되지 않습니다. 다시 포그라운드로 복귀할 때 실제 경과한 실제 벽시계 시간이 그대로 차감되어 선택지가 첫 렌더 프레임에서 만료 확정되거나 챕터 타이머 및 누적 플레이타임에 백그라운드 시간이 그대로 합산됩니다. 단, GameOver에서 QuikSave 모달이 열리는 직후 1프레임 동안은 QuikSave_OnMsgOpen(0x45b48)의 PlaytimePause(1)로 인해 플레이타임이 일시정지되지만, 다음 렌더 프레임에서 QuikSave_Render(0x4667c)->EventMgr_Render(0x3fcd0)가 PlaytimePause(0)으로 재개하여 저장 완료 모달 대기 중에는 백그라운드 시간이 플레이타임에 정상 합산됩니다. | GameFrame_HideNotify/ShowNotify는 TimerPause 및 PlaytimePause를 정상 호출하여 시계를 일시정지하도록 설계되었으나, EventMgr의 콜백은 아무런 일시정지 처리를 하지 않아 이벤트, 선택지, 터미널 진행 중에만 의도치 않게 시계가 계속 흐르는 불일치가 발생합니다. | patched: ROP2-B07 보정 / strict-original: 원본 재현 | EventMgr이 활성화된 상태에서 hide가 발생했을 때도 GameFrame처럼 선택지 타이머, 챕터 타이머, 플레이타임을 일시정지하고 show 시점에 재개하도록 수정합니다. | `Approved (ROP2-B07)` |
| S02-08 | 스프라이트 충돌 박스의 X 오프셋이 -1일 때 유효한 충돌 영역이 비활성화되는 원작 버그 | SP_loadSprite(0x72440)에서 각 셀마다 충돌 X 오프셋을 덮어쓰지만 Y, W, H는 X!=-1일 때 첫 번째 셀에서만 기록됩니다. 이에 따라 SNO164 모션 2 등에서 X=-1, Y=-25, W=23, H=23과 같은 충돌 박스가 생성됩니다. 원작의 Objects_getEvtObjCol 및 Cursor_checkObject/Cursor_checkCollision(0x3033c)은 X=-1을 결측치로 보지 않고 부호 있는 오프셋(-1)으로 처리하며, 너비나 높이가 0일 때만 무효화하므로 월드 좌표 (27, 13, 23, 23)에 대해 커서 조사가 여전히 유효하게 동작합니다. | 원작 스프라이트 로더가 셀 루프를 돌면서 마지막 셀의 X 오프셋(-1)으로 이전 셀의 유효한 충돌 박스 X 좌표를 덮어쓰는 반면, Y/W/H는 보존되는 비정상적인 데이터 파이프라인 불일치로 인해 발생한 버그입니다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 스프라이트 로더에서 첫 번째 셀의 일관된 충돌 사각형을 유지하거나, 충돌이 없음을 나타낼 때 4개 필드(X, Y, W, H)를 모두 0으로 초기화하도록 수정합니다. | `Approved (ROP2-B17)` |
| S02-V01 (2차) | 방 제목 배너(op48)가 떠 있는 동안 앱을 백그라운드로 보내면 챕터 제한 시간과 플레이 시간이 계속 흘러간다 | op48 지도 제목 배너가 떠 있는 동안에도 프레임 소유자는 EventMgr이고, EventMgr_OnMsgEvent @0x39b9c가 설치하는 HideNotify/ShowNotify는 MainFrame_GameHideNotifySM @0x5c01c / GameShowNotifySM @0x5bfe8로 사운드만 정지·재개한다. 그래서 홈이나 백그라운드로 내려도 GameFrame_getCurRemainTime @0x43058의 running arm(@0x4308c-@0x430b0)이 계속 현재 시각을 빼고, GameFrame_PlaytimePause @0x42f98은 호출되지 않아 _lPlayTime도 계속 누적된다. 복귀하면 숨겨져 있던 전체 구간이 챕터 남은 시간과 플레이/랭킹 시간에 그대로 반영된다. | 배너는 방 진입 연출일 뿐인데, 대사/선택/페이드 같은 다른 EventMgr 대기와 달리 시계를 멈추지 않는다. 플레이어가 잠깐 앱을 내려놓는 것만으로 챕터 제한 시간이 줄고 랭킹용 플레이 시간이 늘어나며, 같은 게임의 GameFrame 소유 프레임은 HideNotify에서 TimerPause(1)/PlaytimePause(1)로 시계를 멈춘다는 점과 규칙이 다르다. 소유자에 따라 시간이 흐르는지가 갈리는 것은 의도된 사양으로 보기 어렵다. | patched: ROP2-B07 보정 / strict-original: 원본 재현 | 백그라운드로 내려간 동안에는 op48 배너를 포함한 모든 게임플레이 시계를 일관되게 멈추고, 복귀하면 멈춘 지점에서 재개한다(GameFrame 소유 프레임과 동일한 규칙). | `Approved (ROP2-B07)` |
| S02-V01 (5차) | 방 타이머 렌더링 중 두 번째 시계 샘플이 역행하면 타이머 만료가 유예되고 남은 시간이 늘어남 | GameFrame_drawTimer(0x45108)는 0x4511c에서 첫 번째 샘플로 표시 및 경고 알람용 남은 시간을 구해 [sp+0x68](0x45120)에 보존한 뒤, 실행 중 분기(0x457f8~0x4581c)의 0x45800에서 두 번째 MC_knlCurrentTime(CLOCK_REALTIME) 샘플을 다시 읽어 부호 있는 누적값(accum + now - anchor)을 [sp+0x50](0x4581c)에 별도로 저장하고 0 하한이나 첫 샘플과의 최댓값 처리 없이 제한 시간과 비교(0x457c0~0x45834)한다. 따라서 100000ms에 시작된 3분(180000ms) 타이머가 첫 샘플 280001ms에서 마감 시각을 넘겼더라도 두 번째 샘플이 시각 역행으로 277001ms가 되면 해당 프레임 HUD 숫자는 첫 샘플 기준 00:00:00을 그리되 만료 경과 시간은 177001ms(<180000ms)가 되어 이벤트 스위치 44가 0으로 유지되고 타임아웃 이벤트가 실행되지 않으며 2999ms가 남은 채 타이머가 계속 동작한다. | 방 타이머 만료 판정이 단조 시계가 아닌 두 번째 실시간 벽시계 샘플을 그대로 사용해, 두 샘플 사이에 시스템 시각이 뒤로 보정되면 이미 마감에 도달한 타이머가 만료되지 않고 남은 시간이 다시 늘어난다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 방 타이머 렌더링 및 만료 판정에 단조 시계를 사용하거나 두 번째 샘플 증분을 0 이상으로 제한하여 벽시계 역행으로 만료가 유예되지 않게 한다. | `Approved (ROP2-B24)` |
| S02-V02 (5차) | 챕터 경고 알람 일시정지 시 세 번째 시계 샘플 역행으로 음수 경과 시간이 누적됨 | GameFrame_drawTimer(0x45108)의 경고 알람 분기(0x4576c~0x45788)는 첫 번째 샘플로 경고 임계값 돌파를 판정한 뒤 0x45798에서 알람을 해제하고 0x4579c에서 GameFrame_TimerPause(1)(0x430c0)를 호출해 세 번째 실시간 샘플을 읽은 다음 0x457b0에서 알람 조건 청크를 실행한다. GameFrame_TimerPause(0x43100~0x4311c)는 0 하한 없이 부호 있는 64비트로 elapsed + now - anchor를 저장하므로, 100000ms에 시작된 10분(600000ms) 챕터의 8분 알람이 220001ms/220002ms에서 발생하고 세 번째 샘플이 시각 역행으로 98000ms가 되면 경과 시간 -2000ms(남은 시간 602000ms)가 저장된 채 일시정지되고 EventMgr_onConditions(0x3f528~0x3f5b0)도 602000ms 기준으로 조건을 평가한다. | 알람 발동 시점의 일시정지 누적이 단조 시계가 아닌 세 번째 실시간 벽시계 샘플을 부호 있는 정수로 합산해, 시스템 시각 역행이 일어나면 경과 시간이 음수가 되고 남은 챕터 시간이 원래 제한 시간보다 길어진다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 챕터 경고 알람 일시정지 시 단조 시계를 사용하거나 누적 경과 시간의 음수 하한을 0으로 고정하여 벽시계 역행으로 남은 시간이 원래 제한 시간보다 늘어나지 않게 한다. | `Approved (ROP2-B24)` |
| S03-01 (2차) | Objects_setMotion(kind 3)이 오브젝트 자신의 스프라이트 리소스 슬롯이 아니라 리소스 테이블 슬롯 [오브젝트 인덱스]의 셀 카운터(+0x44)를 0으로 초기화함 | Objects_loadObject(0x6e100-0x6e1d0)는 각 kind-3 배치 레코드(_cAniObj[i])의 rec.s16[4](0x6e114)에 스프라이트 리소스 ID를, rec.s16[8](0x6e1b4)에 오브젝트 배치 인덱스 i를 저장한다. Objects_drawObject(0x6d728-0x6d794)는 매 프레임 _iIDAniSpr 테이블(stride 0x48, 개수 map.s16[0xc])에서 s16[entry+0] == rec.s16[4] 값을 스캔하여 해당 리소스 슬롯을 찾고 그 [entry+0x44] 셀 카운터를 그리고 증가시킨다. 그러나 op33에서 호출되는 Objects_setMotion(0x6d2d8-0x6d328, 0x6d37c-0x6d384)은 rec[0x19]=hold, rec[0x17]=action을 기록한 뒤 map.s16[0xc] > rec.s16[8]일 때 _iIDAniSpr[rec.s16[8]].+0x44(즉 슬롯 [배치 인덱스 i])를 0으로 초기화한다. 그 결과 방의 sprites 배치 순서와 spriteResources 순서가 다르면 스크립트가 지정한 오브젝트 자신의 카운터는 이전 값(예: 1셀 액션 직후 1)을 유지한 채 새 액션이 시작되고, 엉뚱한 리소스 슬롯 i를 사용하는 다른 오브젝트의 애니메이션이 셀 0으로 되감긴다(Scene 20 chunk 13 op33[3,4,2,1], Scene 69 chunk 19 op33[3,0,2,0], Scene 69 chunk 22 op33[3,0,3,1] 등). | Objects_setMotion이 리소스 테이블 인덱스로 착각하고 배치 인덱스(rec.s16[8])를 그대로 _iIDAniSpr 인덱스로 사용하여, 정작 모션을 변경한 오브젝트 자신의 애니메이션은 셀 0부터 시작하지 않고 무관한 다른 오브젝트의 프레임 카운터가 초기화되거나(i < map.s16[0xc]), i >= map.s16[0xc]인 배치(예: Room 35의 idx 16)에서는 아무 슬롯도 초기화되지 않는다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | op33(Objects_setMotion kind 3)가 오브젝트 배치 인덱스 i가 아니라 해당 오브젝트가 실제로 참조하는 스프라이트 리소스 슬롯(spriteResources에서 s.resourceId와 일치하는 슬롯, 또는 배치별 독립 카운터)의 셀 카운터를 0으로 초기화하도록 하여, 모션이 바뀐 오브젝트 자신이 셀 0부터 재생되고 다른 오브젝트의 애니메이션에는 영향을 주지 않게 한다. | `Approved (ROP2-B22)` |
| S03-09 | 대화 프레임에서 효과 스프라이트가 두 번 렌더링 및 진행됨 | 대화(talk) 상태일 때 EventMgr_Render는 0x3fbe8에서 drawScreenEffect를 호출한 후, 0x3fde0에서 다시 한 번 drawScreenEffect를 호출하여 프레임당 효과 스프라이트를 두 번 합성하고 애니메이션 카운터도 두 번 전진시킵니다. | 대화 상자가 떠 있는 동안 효과 스프라이트가 의도치 않게 두 배 속도로 진행되고 동일한 스프라이트가 한 프레임에 중복 합성되어 블렌딩 결과와 파티클 잔상이 왜곡됩니다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 대화 상태(isTalkState)에서의 중복 drawScreenEffect 호출을 제거하여 효과 스프라이트가 프레임당 한 번만 합성되고 전진하도록 수정합니다. | `Approved (ROP2-B22)` |
| S03-V01 (2차) | Map_setMapDelete가 이미 활성화된 상태에서 들어온 반복 'on' 요청을 무시하여 맵 삭제 구간의 색상 변경이 반영되지 않음 | EventMgr_setScreenEffect의 op53 분기(0x3ac78-0x3aca8)는 on = (s8[ev+0xe] == 1)과 colour = UM_ByteToInt32(ev+0xe, 1)을 구해 Map_setMapDelete(on, colour)를 호출한다. Map_setMapDelete(0x5cc74)는 r3 = [_iIDCamera](0xa2d10)에서 현재 플래그 [camera+0x3b]를 읽어 요청된 on과 같으면(0x5cc88-0x5cc90 `ldrb r2,[r3,#0x3b]; cmp r2,r0; bxeq lr`) 즉시 반환하므로, 이미 on == 1인 상태에서는 새 색상 워드 [camera+0x48]을 갱신하지 않는다. 이 때문에 중간에 off 없이 서로 다른 색상의 op53 on을 연속 호출하는 정식 스크립트 5곳(Scene 41 chunk 36, Scene 42 chunk 38, Scene 51 chunk 4의 0x000000 -> 0x00c00008, Scene 38 chunk 14의 0x00820005 -> 0x000000, Scene 95 chunk 0의 0x00ffffff -> 0x000000)에서 두 번째 색상이 무시되고 첫 번째 색상이 그대로 유지된다. | 연출 스크립트 작성자가 암전/단색 채우기 상태에서 다른 배경 단색(예: 검정 0x000000 뒤 남색 0x00c00008, 흰색 0x00ffffff 뒤 검정 0x000000)으로 전환하려고 두 번째 op53(on=1, 새 색상)을 명시적으로 넣었으나, 플래그 동일 비교 조기 반환 때문에 색상 인자가 버려진다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 맵 삭제 플래그가 이미 켜져 있더라도 on == 1 요청이 들어오면 새 채우기 색상 워드(this.mapDelete.color)를 갱신하여 Map_drawMap이 변경된 단색으로 화면을 채우도록 한다. | `Approved (ROP2-B22)` |
| S04-04 | 대화 프레임에서 이펙트 스프라이트가 두 번 합성되는 원작 버그 | EventMgr_Render는 0x3fbe8에서 drawScreenEffect를 호출하여 첫 번째 이펙트 패스를 렌더링하고 카운터를 전진시킨 후, isTalkState가 1(대화/선택지 활성)일 때 0x3fde0에서 drawScreenEffect를 한 번 더 호출하여 두 번째 이펙트 패스를 렌더링하고 카운터를 한 번 더 전진시킵니다. 그 후 0x3fdf4에서 drawText를 호출합니다. 이로 인해 대화 프레임마다 이펙트 스프라이트가 2회 합성되고 카운터가 2회 진행되며, 홀드된(mode 2) 이펙트는 동일 프레임버퍼에 2회 중복 블렌딩됩니다. | 대화 도중에만 이펙트 스프라이트 렌더링과 카운터 전진이 2배로 일어나는 것은 불필요한 중복 호출이며, 특히 홀드된 이펙트의 과도한 중복 블렌딩 및 애니메이션 속도 불일치를 유발하는 비의도적인 원작 버그입니다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 대화 상태(isTalkState == 1)에서의 중복 drawScreenEffect 호출(@0x3fde0)을 제거하여 프레임당 1회만 이펙트를 렌더링하고 카운터를 전진시킵니다. | `Approved (ROP2-B22)` |
| S04-06 | 카메라 톤 블렌드에서 알파가 0일 때도 프레임버퍼가 어두워지는 원작 버그 | 0이 아닌 블렌드 모드의 카메라 톤이 시작될 때 초기 알파는 0이지만, Map_drawMap(0x60400)이 알파 0 가드 없이 DM_FillRectBlendingAlphaRGB(0x34024)를 호출합니다. RGB565 블렌딩 루틴은 a5=0, a6=0일 때 목적지 가중치로 31과 62를 사용하고 각각 32와 64로 나누기 때문에, 명목상 알파가 0임에도 대상 채널이 약간 어두워지고 최하위 비트가 탈락합니다(예: 565 픽셀 0x5ab5가 0x5274로 변함). | 알파가 0일 때는 완전히 투명하여 프레임버퍼에 아무런 변화가 없어야 하지만, 고정소수점 가중치 연산(31/32, 62/64) 오차 및 조기 반환 가드 누락으로 인해 시각적으로 어두워지는 원작 버그입니다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 알파가 0일 때 목적지 가중치로 32와 64를 적용하거나, 알파 0일 때 블렌딩 루틴을 거치지 않고 즉시 반환하도록 수정합니다. | `Approved (ROP2-B22)` |
| S04-09 | 서클 클로즈가 반지름 100픽셀을 남긴 채 갑자기 검은 화면으로 전환되는 원작 버그 | 원작은 op50 서클 닫기 시 Map_setCircleOnOff(0x5cb8c)에서 count를 10으로, 반지름 step을 10으로 고정합니다. Map_procCamera(0x60698)의 state 14(0x609b4)는 progress가 count(10)에 도달할 때까지 진행한 후 종료 분기(0x60eb8)로 넘어가 covered=1로 화면을 즉시 검은색으로 덮습니다. DM_ProcLcdShape(0x3785c)는 최대 거리 200에서 (20 - progress) * 10으로 반지름을 계산하므로, 마지막으로 그려지는 progress 10 프레임의 반지름은 100픽셀이며, 90..0픽셀의 닫히는 과정 없이 갑자기 완전히 검은 화면(covered=1)으로 전환됩니다. | 아이리스 닫기 효과는 화면 중심에서 반지름 0까지 완전히 닫혀야 자연스러우나, count가 10으로 하드코딩되어 반지름이 100픽셀이나 남은 상태에서 불연속적으로 검은 화면으로 전환되는 불완전한 원작 구현 버그입니다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 아이리스가 완전히 닫혀 반지름이 0이 될 때까지(progress가 maxDist/step에 도달할 때까지) 진행한 후 covered=1로 전환하도록 count를 계산하거나 종료 조건을 수정합니다. | `Approved (ROP2-B22)` |
| S04-V01 (2차) | op18 지도 효과 재그리기가 기준 프레임 셀이 아니라 이미 진행된 다음 셀을 그린다 | 한 프레임에 Map_drawMap이 오브젝트를 정상적으로 그린 뒤 각 오브젝트의 카운터를 SP_drawSprite 반환값으로 저장하고 +1 한다(종류 3: rec+0x44 @0x6da14, @0x6d820-0x6d830 / 종류 1: desc+0x1a, 짝수 MainFrame 워드에서만 @0x6d97c-0x6d9a8). 이어서 op18 래치가 켜져 있으면 Map_EffdrawMap @0x5e64c가 Objects_drawObject를 effect=종류, alpha=파라미터, 최종 플래그 1로 다시 호출하고(@0x5e8d8-0x5e8e4), 이 두 번째 호출은 방금 +1 된 카운터를 그대로 셀 값으로 읽어(종류 3 @0x6d7cc, 종류 1 @0x6d948) SP_drawSpriteEff로 그린다. 반환값은 다시 카운터에 저장되지만(@0x6d7f4/@0x6d970) 최종 플래그 1이라 추가 증가는 없다(@0x6d7f8-0x6d7fc / @0x6d974-0x6d978). 따라서 셀이 여러 장인 애니메이션은 같은 프레임의 정상 패스와 반전 패스가 서로 다른 셀을 그릴 수 있고, 이전 셀의 일부가 남는 고스트 이미지가 보인다. 카운터가 마지막 셀을 넘으면 SP_drawSpriteEff가 0으로 정규화해 첫 셀을 그린다(@0x71a94-0x71ad0). 렌더는 매 틱 실행된다: timerCB @0x68c80/@0x68c84가 MainFrame_Process/MainFrame_Render를 조건 없이 호출하고, MainFrame_Render @0x5b80c가 현재 엘리먼트의 Render(이벤트 중에는 EventMgr_Render @0x3fb08)를 부르므로, op18 래치가 켜져 있는 동안에는 기준 셀이 움직이지 않는 프레임에도 매 프레임 이 반전 재그리기가 화면에 나간다. op19(@0x3ecb8 strb 0 -> [ev+0x3b1])가 래치를 내리면 EventMgr_Render @0x3fbbc-@0x3fbc4가 Map_EffdrawMap을 건너뛰어 이후 유휴 프레임에서는 추가 재그리기가 일어나지 않는다. | 한 프레임 안에서 같은 오브젝트를 두 번 그리는데 두 번째 패스가 첫 번째 패스가 이미 소비한 카운터를 다시 읽는다. 원래 의도라면 두 패스가 같은 셀을 그려 반전 효과만 입혀야 자연스러운데, 실제로는 반전 패스가 다음 셀(또는 마지막 셀을 넘으면 첫 셀)을 그려 정상 패스와 어긋난 잔상을 남긴다. op18은 화면 전체를 반전시키는 연출이라 플레이 중 눈에 띄는 깜빡임/고스트로 보이며, 기준 셀이 멈춘 프레임에서도 반전 패스만 다음 셀로 바뀌어 매 프레임 잔상이 갱신된다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 두 패스가 같은 셀을 그리도록 고친다. 즉 op18 재그리기 패스도 정상 패스가 그린 셀(state.drawnCell)을 사용하고, SP_drawSpriteEff의 반환값을 카운터에 다시 쓰지 않아 다음 프레임의 카운터 증가가 한 번만 일어나게 한다. | `Approved (ROP2-B22)` |
| S05-01 (3차) | 카메라 중앙 재정렬(Cursor_moveCenter) 후 이전 가장자리 이동 커서가 그대로 남는 현상 | 커서가 화면 가장자리 이동 구간(예: 하단 후퇴 edgeDir=1, 발바닥 커서)에 있는 상태에서 이벤트 카메라 이동 종료 시 Cursor_moveCenter(1)로 커서가 방 중앙 근처로 재배치되면, Cursor_moveCenter는 Cursor_checkMapEdge를 호출하지 않고 Cursor_checkObject만 호출합니다. Cursor_checkObject(0x30734..0x30754)는 edgeDir != 100일 때 hover만 비우고 조기 반환하므로 중앙 좌표에서도 이전 edgeDir=1과 발바닥 커서가 유지되며, 실제 방향키 이동이나 터치가 일어나기 전까지 확인(OK) 입력 시 가장자리 이동 이벤트가 다시 실행됩니다. | 재배치된 커서 좌표(예: SCR_M_51의 (175, 160))는 더 이상 맵 가장자리 영역 안에 있지 않은데도 이전 가장자리 상태와 발바닥 커서가 남아 중앙 오브젝트 조사 대신 후퇴 이벤트가 재발생하기 때문에 의도치 않은 누락으로 보입니다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 카메라 중앙 재정렬 직후에도 일반 축 이동과 동일하게 Cursor_checkMapEdge를 먼저 실행한 뒤 Cursor_checkObject를 실행하여, 가장자리 밖으로 옮겨진 커서의 이전 edgeDir과 발바닥 커서를 해제하고 새 중앙 좌표의 오브젝트를 판정하도록 합니다. | `Approved (ROP2-B17)` |
| S05-03 (3차) | 메뉴 복귀 등 첫 프레임(SetFirstDraw)에서 인덱스 1 이상의 열린 문 확인 입력이 취소되고 OK 래치가 굳는 현상 | 수첩(GameMenu_Close) 등을 닫아 GameFrame_SetFirstDraw(1)이 예약된 직후의 첫 GameFrame_Process(0x458b4)에서는 GameFrame_KeyProc(0x458e4)이 먼저 실행되고 첫 프레임 전용 Cursor_checkObject(0x45910)가 그 뒤에 실행됩니다. 인덱스 1 이상의 열린 문 위에서 이 프레임에 확인(OK)을 누르면 Cursor_pressOkKey가 먼저 motion=1과 OK 래치(+0x21)=1을 설정하지만, 뒤이어 실행되는 Cursor_checkObject가 앞선 문(door 0) 불일치 시 Cursor_setBeforeCursor(0x308a8)로 복원한 뒤 열린 문(door >= 1)에서 Cursor_changeFootCursor(0x30c08)를 다시 호출해 motion을 0으로 덮어쓰고 +0x21 래치만 1로 남깁니다. 그 결과 문 이동 이벤트가 발생하지 않으며 커서를 실제로 움직이거나 터치하기 전까지 추가 OK 입력도 무시됩니다. | 수첩을 닫자마자 정당하게 열린 문에서 확인 키를 눌렀는데 확인 애니메이션과 문 이동이 사라지고 이후 확인 키 입력까지 먹통이 되므로 입력 처리와 첫 프레임 재검사 순서에서 비롯된 의도치 않은 버그로 보입니다. | patched: ROP2-B05 보정 / strict-original: 원본 재현 | GameFrame_Process의 SetFirstDraw 전용 Cursor_checkObject 재검사를 터치 및 GameFrame_KeyProc 입력 처리보다 먼저 실행하여, 같은 프레임의 확인 입력이 설정한 motion=1이 덮어써지지 않고 정상적으로 문 이벤트를 실행하도록 합니다. | `Approved (ROP2-B05)` |
| S05-04 (2차) | 월드 0/3 키가 모달을 열기 전에 챕터 시계를 멈추고, 퀵메뉴가 거부되어도 되돌리지 않는다 | GameFrame_KeyProc의 '3' 갈래(0x44fbc-0x44fc8)는 QuickMenu_OnMsgOpen(0x7090c)을 부르기 전에 항상 GameFrame_TimerPause(1)(0x430c0)을 실행한다. '0' 갈래(0x44f68-0x44f7c)도 QuikSave_OnMsgOpen 앞에서 TimerPause(1)과 PlaytimePause(1)을 실행한다. QuickMenu_OnMsgOpen은 커서가 숨겨졌거나 발 커서(type 2)면 0x7092c-0x70940에서 거부하고 0x7096c로 돌아가며, 방금 건 일시정지를 풀지 않는다. 시계를 다시 재개하는 GameFrame_Process의 TimerPause(0)(0x45948)은 다음 타이머 콜백에서야 실행되고 새 시작 시각만 찍으므로 그 재개 프레임은 약 0ms만 청구한다. 따라서 거부된 '3' 한 번도 이번 프레임의 알람/만료 폴링을 건너뛰게 하고, 반복하면 폴링이 계속 미뤄질 수 있다. | 거부된 키가 게임 규칙상 아무 동작도 하지 않는데도 챕터 시계를 한 프레임 멈추고 알람/만료 검사를 미룬다. 의도된 규칙이라면 거부 시 즉시 되돌리거나 성공한 뒤에만 멈춰야 한다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 거부된 경우 일시정지를 즉시 되돌리거나, QuickMenu_OnMsgOpen이 성공한 뒤에만 챕터 시계를 멈춘다. | `Approved (ROP2-B17)` |
| S05-04 (3차) | 커서 중앙 배치(Cursor_moveCenter) 시 커서가 방 세로 중앙보다 50픽셀 아래에 놓이는 현상 | 방 진입 초기화(Cursor_initValue -> Cursor_moveCenter(0)) 및 카메라 중앙 재정렬(Cursor_moveCenter)은 커서의 월드 Y 좌표를 cameraY + DPY(50) + (showH >> 1)로 저장합니다(0x3124c..0x31254). 이후 Cursor_drawCursor(0x30f6c..0x30f78)가 화면 그리기 시 다시 showY - cameraY를 더하므로, 모든 방(높이 220, showY=90, cameraY=0)에서 월드 Y는 160, 화면 앵커 Y는 250이 되어 실제 방 표시 영역(90..310)의 세로 중앙(200)보다 50픽셀 아래에 커서가 위치합니다. | 함수 이름이 Cursor_moveCenter임에도 화면 여백 오프셋 성격의 DPY(50)를 월드 좌표에 더한 뒤 렌더링에서 showY(90)를 또 더해 세로 중앙에서 50픽셀 아래로 치우치므로 화면 좌표계와 월드 좌표계를 혼동한 원본 버그로 보입니다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | Cursor_moveCenter 계열에서 월드 Y 좌표를 계산할 때 화면 오프셋 DPY(50)를 제외하고 cameraY + (showH >> 1)만 저장하여, 그리기 시 화면 앵커 Y가 방 표시 영역의 정확한 세로 중앙(showY + (showH >> 1) = 200)에 오도록 합니다. | `Approved (ROP2-B17)` |
| S05-06 (2차) | 아이템을 든 채 1 키로 커서를 바꾸면 취소된 확인 애니메이션의 OK 래치가 남아 이후 OK 키가 먹통이 된다 | 장착 아이템이 남아 있는 상태(아이템 인덱스 +0x16 != -1)에서 Cursor_changeCursor(0x30198)는 0x301f0-0x30208에서 Cursor_setCursorMot(type,0,0)만 호출하고 cursor[+0x21] OK 래치는 건드리지 않는다. 그래서 손 커서의 확인 애니메이션(motion 1) 도중 1 키를 누르면 애니메이션은 취소되지만 +0x21은 1로 남고, 첫 프레임 재스캔(Cursor_checkObject 0x306fc)도 +0x21을 건드리지 않는다. Cursor_pressOkKey(0x30c2c)는 +0x21이 0이 아니면 무조건 반환하므로(0x30c44-0x30c4c) 이후 Enter/5 키는 커서가 움직이거나 터치가 들어올 때까지 전부 무시된다. | 취소된 애니메이션의 래치가 상태로 남아, 플레이어가 방향키나 터치로 커서를 움직이기 전까지 OK 입력이 조용히 죽는다. 의도된 규칙이라면 커서 변경이 애니메이션을 취소할 때 래치도 함께 지워야 한다. | patched: ROP2-B06 보정 / strict-original: 원본 재현 | 커서 변경이 확인 애니메이션을 취소할 때 대기 중인 OK 래치도 함께 지운다. | `Approved (ROP2-B06)` |
| S05-08 (2차) | 새 실행의 첫 입력 슬롯이 빈 값(-9999)이 아니라 0으로 시작해, 첫 월드 입력이 버려진다 | GameFrame_extern_init(0x42938)은 AndroidInit_initGlobal(0x2e5c8)에서 프로세스당 한 번 불리며 _iKeyCode에 0을 저장한다(0x429c4 mov r3,#0, 0x429cc str r3,[r4]). 0은 빈 값 -9999가 아니므로 GameFrame_KeyPressed(0x43430)는 0x43460-0x43468에서 입력을 거부한다. 첫 GameFrame_KeyProc(0x44d3c)이 기본 갈래(0x44ddc → 0x44ef8 → 0x44f3c)로 0을 소비해 -9999를 저장한 뒤에야 일반 입력이 들어간다. 타이틀/로더/이벤트 소유자는 이 슬롯을 건드리지 않는다. | 프로세스 시작 상태가 입력 슬롯의 빈 값이 아니라 유효하지 않은 키 코드 0이라, 첫 방 진입 직후의 방향키나 터치가 게임 규칙과 무관하게 한 프레임 동안 조용히 무시된다. 의도된 규칙이라면 처음부터 -9999로 시작해야 한다. | patched: ROP2-B12 보정 / strict-original: 원본 재현 | 프로세스 시작 시 입력 슬롯을 -9999(빈 값)로 초기화해 첫 월드 입력이 정상적으로 접수되게 한다. | `Approved (ROP2-B12)` |
| S05-V02 | MainFrame_setTouchPoint의 대기 터치 좌표 x == 0 덮어쓰기 허용 | MainFrame_setTouchPoint에서 대기 중인 좌표가 존재할 때 ip > 0인지 비교(cmp ip, #0; bxgt lr)하므로, 대기 중인 터치 X 좌표가 정확히 0이면 새 터치로 덮어쓰기가 허용됨. | 터치 좌표 미입력 상태는 (-1, -1)로 표현되며 유효 터치는 0 이상의 좌표를 가질 수 있으므로, x == 0인 터치는 유효 터치임에도 불구하고 무시되지 않고 덮어써짐. MainFrame_isTouchState(0x5bf60)는 x >= 0을 유효한 터치로 판별하므로 두 함수의 유효 조건이 불일치함. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | latch.touch.x >= 0 일 때 새 터치를 거부하도록 변경 | `Approved (ROP2-B17)` |
| S05-V03 | GameFrame_KeyPressed와 KeyReleased에서 _isDoubleClick 플래그 미해제 | 방향키 더블클릭 시 GameFrame_KeyPressed(0x43518)에서 _isDoubleClick을 1로 설정하지만, 키 해제(GameFrame_KeyReleased 0x45068) 시 해당 플래그를 0으로 초기화하지 않음. 이로 인해 두 번째 방향키를 릴리즈하여 입력을 포기했더라도, 이후 전혀 다른 방향키가 입력될 때 기존 더블클릭 플래그가 소비되어 40픽셀 점프가 발생함. | 더블클릭 상태 플래그가 키 릴리즈 시에도 초기화되지 않고 남아있어, 의도치 않은 방향 전환 시점에 이전 방향키의 더블클릭 점프 동작이 엉뚱하게 발동함. | patched: ROP2-B12 보정 / strict-original: 원본 재현 | GameFrame_KeyReleased 시 latch.doubleClick = false 추가 | `Approved (ROP2-B12)` |
| S06-01 (4차) | 퀵메뉴 텍스트 색상(0xcea32d)이 전역 HF 펜에 남아 미렌더링 네트웍 관리 화면으로 누출됨 | 빈 가방을 포함한 일반 퀵메뉴 프레임은 HF 펜 색상을 0xcea32d(#cea229)로 설정한 후 리셋하지 않고 종료합니다. 퀵메뉴를 닫고 MENU를 열어 옵션을 선택한 뒤, OptMenu_Render 전에 7행으로 이동하여 OK를 누르면 최초 로컬 네트웍 관리 본문 1. 데이타 저장하기가 황금색으로 출력됩니다. | QuickMenu_drawItemName은 아이템 명 및 빈 슬롯 텍스트를 출력하기 위해 HF_SetColor(0xcea32d)를 호출하지만, QuickMenu_Render 종료 시 원래 펜 색상으로 복원하지 않아 이후 펜 색상을 직접 지정하지 않는 NetMenu_drawBox가 이 색상을 의도치 않게 상속받습니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 원래 의도된 정상 동작은 네트웍 관리 본문 출력 전에 HF 펜을 흰색 등으로 명시적으로 리셋하거나, QuickMenu_Render 종료 시 펜을 기본값으로 복원하는 것입니다. | `Approved (ROP2-B21)` |
| S06-04 (2차) | 조합 실패 화면이 선택한 명령을 '분해'로 표시한다 | 퀵메뉴 상태 4(조합 실패)와 상태 5(분해 실패)는 0x70d3c의 같은 그리기 분기로 들어가 QuickMenu_drawCommandLine @0x70514 에 명령 인덱스 3을 넘긴다(0x70da8 `mov r2,#3`, 호출 0x70db4). T_GM[3]은 '분해'이므로, 조합이 실패하면 아이콘과 오류 화면은 조합 상태 그대로인데 명령줄만 '분해'로 표시된다. 정상 조합 분기(상태 2)는 0x70fd4에서 인덱스 2('조합')를 넘긴다. 실패한 조합은 두 아이템 중 어느 것도 제거하지 않는다. | 조합 실패(상태 4)는 '조합' 명령에서 진입했는데도 명령줄이 '분해'로 바뀐다. 상태 4와 5가 한 분기를 공유하면서 상태 5용 라벨을 함께 쓰는 복사-붙여넣기 실수로 보인다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | 상태 4에서는 명령 인덱스 2('조합')를, 상태 5에서만 인덱스 3('분해')를 표시해야 한다. | `Approved (ROP2-B18)` |
| S06-18 | 앱 복귀(Resume) 시 사용자가 설정한 게임 속도 대신 20fps로 강제 초기화되는 문제 | 앱이 백그라운드에서 포그라운드로 복귀할 때 MainFrame_ShowNotify(0x5c048)가 호출되고, 내부에서 MyTimer_setTimer(0x68c04) -> MyTimer_setFrameRateMenu(0x68b4c)를 호출하여 라이브 프레임 주기를 무조건 20fps(50ms)로 강제 설정합니다. _mTimer+0x10에 저장된 기본 속도 설정값은 유지되지만, 이후 메뉴를 닫거나 방을 전환하여 GameFrame_SetElementFunc(0x43304)가 호출될 때까지 게임이 20fps로 동작합니다. | 사용자가 설정 메뉴에서 느린 게임 속도(예: 7fps / 142ms) 등을 지정해 두었더라도 앱을 나갔다 돌아오면 의도치 않게 일시적으로 20fps로 빨라져 설정값과 실제 동작 속도가 불일치하게 됩니다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 앱 복귀 시 20fps로 강제하지 않고 사용자가 설정해 둔 기본 프레임 속도를 유지하도록 MyTimer_setFrameRateDefault를 호출하거나 기존 라이브 주기를 유지합니다. | `Approved (ROP2-B15)` |
| S06-20 | 효과음 OFF 설정 시에도 메뉴 및 픽업 효과음이 계속 재생되는 문제 | 설정 메뉴 2번 행(효과음)을 OFF로 설정하면 SM_SetPlayEff(0x71164)가 호출되어 _isOnOffEff에 0이 저장되지만, 실제 효과음을 재생하는 PlayLoadedEffect(0x714f8) 및 관련 함수들은 _isOnOffEff 플래그를 전혀 확인하지 않고 마스터 볼륨만 적용하여 MC_mdaPlay로 효과음을 무조건 재생합니다. | 사용자가 설정에서 효과음을 OFF로 껐음에도 불구하고 메뉴 조작 효과음이나 아이템 획득 효과음이 그대로 계속 재생되어, ON/OFF 설정의 본래 의도와 다르게 동작합니다. | patched: ROP2-B09 보정 / strict-original: 원본 재현 | PlayLoadedEffect 또는 효과음 재생 큐 발행 시 _isOnOffEff(sfxEnabled) 플래그를 검사하여 비활성화된 경우 재생하지 않도록 수정합니다. | `Approved (ROP2-B09)` |
| S07-01 (4차) | 타이틀 설정 빠른 진입 시 프로세스 HF 펜 대신 회색 펜이 사용되는 문제 | 타이틀 화면의 대기 텍스트 렌더러(Title_Render 0x38910)는 HF 색상을 RGB 0x333333으로 설정합니다. 메인 메뉴에서 설정(Options)으로 진입한 뒤 설정 화면이 렌더링되기 전에 즉시 7번 행(게임데이터 관리)을 선택하여 NetMenu에 진입하면, OptMenu_OnMsgOpen(0x46d60)이나 키 처리 루틴에서 HF_SetColor를 호출하지 않고 NetMenu_drawBox(0x6ac4c) 본문 텍스트가 바로 그려지므로 타이틀에서 상속된 0x333333 색상으로 표시됩니다. | NetMenu 진입 시 이전 화면에서 렌더링된 텍스트 색상을 그대로 상속받아 사용하도록 방치되어 있어, 설정 화면이 한 번이라도 그려졌는지 여부에 따라 본문 텍스트 색상이 회색(0x4c4c4c) 또는 어두운 회색(0x333333)으로 달라지는 의도치 않은 동작입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu 진입 시 이전 화면의 HF 펜을 임의로 상속받지 않고, 항상 정해진 본문 색상(예: #4c4c4c 또는 흰색)으로 명시적 설정하도록 수정합니다. | `Approved (ROP2-B21)` |
| S07-02 (3차) | 새 게임이 진엔딩 클리어 플래그를 그대로 이어받는다 | GameData_LoadGame @0x42698이 missing-at 새 게임 갈래에서 GameData_SaveGame @0x41750을 먼저 호출해 _isFileExist를 1로 만든다(@0x41a30..0x41a3c). 이어 LoadFrame_Process @0x5b7c0..0x5b7c8이 _isFileExist를 검사해 0이 아니면 GameFrame_newGame @0x45954를 건너뛰므로 setClearCnt(0) @0x4597c가 실행되지 않는다. 그래서 진엔딩 뒤 새 게임을 시작해도 _iClearCnt=1이 남고, 이후 저장에서 GameData_SaveGame @0x419b8..0x419c4 / @0x41a50..0x41a5c가 _lPlayTime을 _lRankTime으로 복사한다. | 새 게임은 클리어 기록을 0으로 되돌리는 것이 의도로 보이는데(NewGame 로더가 GameFrame_newGame -> setClearCnt(0)를 호출하도록 배치되어 있다), 로더 직전의 자동 저장이 그 가드를 무력화해 직전 진엔딩의 클리어 카운트와 랭크 시간 복사가 새 회차에까지 남는다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 새 게임을 시작할 때 _iClearCnt를 0으로 초기화하고, 첫 자동 저장 뒤에도 0을 유지해 이후 저장의 _lRankTime 복사가 일어나지 않게 한다. | `Approved (ROP2-B15)` |
| S07-02 (4차) | 컬렉션 화면 렌더링 후 빠른 다시하기 저장 완료 안내 진입 시 공유 HF 펜 색상이 갱신되지 않는 문제 | 초기 컬렉션 화면(Collection_Render 0x744c0)의 3행 루프(0x7467c)는 행별 텍스트 색상을 설정하며, 기본 커서 0일 때 마지막 2번 행은 선택되지 않은 회색 리터럴 0x4c4c4c(0x7490c)로 그려집니다. 이후 화면 렌더링 없이 타이틀 시작 메뉴로 돌아와 다시하기(Restart) 및 확인 팝업을 거쳐 저장 완료 안내(ResReQ_Render state 1 @0x74a34)로 빠르게 진입하면, 안내 본문(0x74cf8)이 HF_SetColor 호출 전에 먼저 그려지므로 컬렉션에서 남긴 회색(0x4c4c4c) 펜을 상속받아 표시됩니다. | ResReQ 저장 완료 안내 문구가 자체 색상을 지정하지 않고 이전 화면이 전역 HF 펜에 남긴 색상을 그대로 상속받아 사용하도록 방치되어 있어, 중간 확인 창들의 렌더링 여부나 직전 화면에 따라 본문 색상이 회색 또는 다른 색상으로 달라지는 의도치 않은 동작입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | ResReQ 안내 화면 진입 또는 렌더링 시 이전 화면의 HF 펜을 임의로 상속받지 않고, 항상 정해진 본문 색상(예: 흰색)으로 명시적 설정하도록 수정합니다. | `Approved (ROP2-B21)` |
| S07-03 | 시작 메뉴에서 보이지 않는 추가 터치 영역 4, 5번이 입력되는 원본 버그 | 게임 시작 메뉴에는 4개의 메뉴 항목만 표시되지만(0x74040 렌더 루프 바운드 4), 터치 판정 함수 StartMenu_checkTouchPoint(0x73e54)는 6개 행을 순회(0x73ebc 바운드 6)하여 보이지 않는 4번, 5번 행 위치의 터치를 인식하고 커서를 해당 위치로 이동시킵니다. | 화면에 그려지는 메뉴 항목은 4개뿐인데 터치 감지 루프의 상한이 6으로 설정되어 있어, 빈 공간을 터치하면 화면에 아무 항목도 선택되지 않은 상태처럼 보이고 재터치 시 아무 동작도 실행되지 않습니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | StartMenu_checkTouchPoint의 루프 반복 횟수를 4로 수정하여 렌더링되는 메뉴 항목 수와 일치시킵니다. | `Approved (ROP2-B20)` |
| S07-07 | 타이틀 대기 상태에서 프롬프트 페이드 알파 계산 결과가 버려져 불투명하게 그려지는 원본 버그 | 타이틀 대기 상태(idle)에서 _iTitleFrm(0..21)을 기반으로 40%~100%까지 알파 페이드 값을 계산하고 DM_change255Alpha(0x386fc)를 호출하지만, 반환된 계산 결과를 저장하거나 사용하지 않고 바로 뒤이어 0xff0000(HF_SetColor) 및 PRESS 스프라이트 알파 255를 고정값으로 설정하여 불투명하게 그립니다. | 22단계에 걸쳐 프롬프트 알파 페이드 계산을 매 프레임 수행하고 카운터를 순환시키면서도 바로 다음 그리기 단계에서 반환값을 무시하고 불투명 고정값을 주입하므로, 의도되었던 페이드 효과가 전혀 나타나지 않습니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | DM_change255Alpha에서 계산된 알파 값을 보존하여 프롬프트 텍스트 및 PRESS 이미지의 알파로 전달하도록 수정합니다. | `Approved (ROP2-B20)` |
| S07-08 | 세이브 확인창에서 방 이름의 마지막 ASCII 문자가 잘리는 원본 버그 | NewGame_Render(0x75774)에서 층수와 방 이름이 포함된 1행 문자열의 길이를 Text_getTextSize로 구한 뒤 1을 빼서(len - 1) HF_DrawTextAnchorH에 전달합니다. 이로 인해 '1층 파이프의 방2'와 같이 마지막 문자가 1바이트 ASCII 문자인 경우 마지막 문자('2')가 너비 계산 및 렌더링에서 누락됩니다. | 2행(팀 이름 및 플레이 시간)은 Text_getTextSize의 전체 크기를 그대로 전달하는 반면(0x75824), 1행만 1을 빼는 오프바이원(off-by-one) 연산이 들어가 있어 마지막 글자가 잘립니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | NewGame_Render에서 1행 문자열을 그릴 때 1을 빼지 않고 전체 길이(Text_getTextSize)를 그대로 전달하도록 수정합니다. | `Approved (ROP2-B20)` |
| S07-13 (2차) | 게임 시작 전 컬렉션 인물정보(CharMenu) 화면 복귀 시 해제된 타이틀 BGM 0이 다시 장전·재생됨 | 타이틀 종료 애니메이션으로 타이틀 BGM(클립 0)이 해제된 뒤 메인 메뉴에서 컬렉션 허브로 들어가면 다른 하위 화면은 무음으로 유지되지만, CharMenu_OnMsgOpen(0x2fabc, 0x2faf4/0x2fb08)만 _bInGame 검사가 없는 MainFrame_ShowNotifySM(0x5c014)을 등록한다. 따라서 게임 시작 전 인물정보 화면에서 앱을 백그라운드로 내렸다 복귀하면 SM_PlayBg(1)(0x71618) -> PlayBgmSound(0x715d0..0x715f4)가 해제된 _iBgIdx(클립 0)를 다시 장전하고, 이후 두 번의 CheckAndPlayBGM(0x7189c)을 거쳐 타이틀 BGM 0이 컬렉션 위에서 루프 재생된다. | 같은 컬렉션 허브에 속한 다른 하위 메뉴들은 게임 외 진입 시 BGM을 무음으로 유지하거나 _bInGame != 0 조건이 있는 MainFrame_GameShowNotifySM(0x5bfe8)을 사용하는데, CharMenu_OnMsgOpen만 무조건부 콜백인 MainFrame_ShowNotifySM(0x5c014)을 등록하여 백그라운드 복귀 후에만 해제된 타이틀 BGM이 되살아난다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 게임 시작 전(_bInGame == 0) 컬렉션 허브의 CharMenu에서도 다른 컬렉션 하위 메뉴와 동일하게 화면 복귀 시 해제된 타이틀 BGM을 재장전하지 않고 무음을 유지한다. | `Approved (ROP2-B14)` |
| S07-30 | 구매 확인창에서 터치 영역이 그려진 버튼보다 1픽셀 위(Y=311)부터 감지되는 원본 버그 | 구매 확인 상태(33/34) 및 오프라인 알림(35)에서 버튼은 Y=312에 그려지지만(NetMenu_drawCash 0x6b6f8..0x6b728), 터치 판정 함수 NetMenu_checkTouchPoint(0x6a5a4)는 CY+111=311을 기준 Y 좌표로 계산하여 버튼 바로 위 1픽셀(Y=311) 위치의 터치도 확인 버튼으로 인식합니다. | 상세 화면(31/32)은 버튼이 Y=311에 그려지지만 확인 화면(33/34)은 버튼이 Y=312에 그려지는데, 공용 터치 핸들러가 항상 CY+111=311을 기준으로 판정하도록 고정되어 있어 화면에 그려지지 않은 1픽셀 상단 영역이 터치로 감지됩니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 확인 상태(33/34)의 터치 판정 영역 Y 좌표를 312로 수정하여 렌더링된 버튼 위치와 일치시킵니다. | `Approved (ROP2-B20)` |
| S07-V01 (3차) | 빠른 키보드 재시작이 회색 HF 펜을 '저장했습니다.' 첫 프레임에 물려받는다 | NewGame_Render @0x75650은 예가 선택된 확인창에서 예를 흰색으로 그린 뒤 HF_SetColor(0x4c4c4c) @0x759ac..0x759b0으로 아니오를 그려 전역 HF 펜을 회색으로 남긴다. 예를 누르면 NewGame_selectNewGame @0x753f4가 ResReQ_OnMsgOpen @0x73000으로 분기하지만 여기서도, 이어 OK를 처리하는 ResReQ_KeyPressed @0x752d4도 HF_SetColor를 호출하지 않는다. 그래서 상태 1의 ResReQ_Render @0x74c54가 '저장했습니다.'를 HF_DrawTextAnchorH2 @0x74cf8로 그릴 때 회색 #4c4c4c가 그대로 쓰이고, 그 뒤 OK 라벨을 위해서야 흰색으로 바꾼다(@0x74d28..0x74d2c). | 확인창에서 아니오를 그리기 위해 남긴 색이 다음 화면의 본문 텍스트로 새어 나가는 것은 그리기 상태 초기화 누락으로 보인다. 아니오가 선택된 확인창을 거치면 첫 통지문이 흰색으로 나오는 것과 대비되어 같은 화면이 입력 경로에 따라 다른 색으로 보인다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | ResReQ_OnMsgOpen 또는 ResReQ_Render 상태 1의 본문 그리기 직전에 HF_SetColor(0xffffff)를 호출해 이전 소유자가 남긴 펜 색을 쓰지 않게 한다. | `Approved (ROP2-B21)` |
| S07-V01 (4차) | 새 게임 시작 시 삭제 알림 중 중단된 세이브의 데이터 관리 진입 판정 문제 | 새 게임 시작 확인 후 삭제 안내 문구에서 앱을 종료하고 재시작하면, Continue(이어하기)에는 로드할 수 있는 유효 세이브가 없으나, 설정의 게임데이터 관리(NetMenu state 4)에서 확인을 누를 때 GameData_isExistKGData(0x40cd0)는 MX_sdGetSize("at") >= 0 여부만을 검사합니다. NewGame_selectNewGame(0x753bc)이 호출한 MX_sdRemove("at")(0x75400)는 레코드 헤더의 크기를 0으로 기록하므로 크기 0 >= 0 판정이 참이 되어 데이터 없음 안내(state 6, T_SKT[2]) 대신 업로드 확인 화면(state 5, T_SKT[1])이 열립니다. | GameData_isExistKGData가 0보다 큰 유효 세이브 데이터 크기를 요구하지 않고 0 이상의 크기를 유효한 세이브로 취급함으로써, 삭제되어 내용이 비어있는 0바이트 레코드 파일 헤더가 남아있을 때에도 유효한 데이터가 존재하는 것으로 오판하는 의도치 않은 동작입니다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | GameData_isExistKGData에서 단순 0 이상 크기가 아니라 실제 로드 가능한 양수 크기의 세이브 데이터가 존재하는지 검사하도록 수정합니다. | `Approved (ROP2-B19)` |
| S07-V02 (4차) | 프로필 상세 제목이 프로세스 HF 펜을 상속하지 않고 흰색으로 고정되는 문제 | 오프닝 퀵세이브 후 타이틀에서 컬렉션 -> 캐릭터 파일 -> 캐릭터 선택 -> 프로필 상세로 중간 화면 렌더링 없이 빠르게 진입하면, CharDscMenu_drawText(0x2e90c)는 HF_SetColor(0xffffff)(0x2e968)를 호출하기 전에 KeywordMenu_drawTitle(0x2e960)을 먼저 호출합니다. KeywordMenu_drawTitle에는 색상 설정 명령이 없어 타이틀에서 상속된 0x333333 색상으로 제목 번호 및 제목이 그려지고, 그 후 본문만 흰색으로 그려집니다. 반면 부모 화면(CharInfo)이 먼저 렌더링된 경우에는 부모가 설정한 흰색 펜이 상속됩니다. | CharDscMenu_drawText가 번호/제목 렌더링 전에 명시적으로 텍스트 색상을 설정하지 않고 이전 화면이 전역 HF 펜에 남긴 색상을 그대로 상속받아 사용하도록 방치되어 있어, 진입 경로 및 중간 화면 렌더링 여부에 따라 프로필 제목 색상이 어두운 회색(0x333333) 또는 흰색(0xffffff)으로 달라지는 의도치 않은 동작입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | CharDscMenu_drawText에서 KeywordMenu_drawTitle을 호출하기 전에 제목 색상을 명시적으로 설정하도록 수정합니다. | `Approved (ROP2-B21)` |
| S08-01 (5차) | 세이브 없는 상태에서 게임데이터관리 안내창(NetMenu 상태 6)을 CLR로 빠져나올 때 변경한 환경설정 옵션이 sob에 저장되지 않음 | 런 세이브(at)가 없는 프로필에서 환경설정(OptMenu)에 진입해 옵션을 변경한 뒤, 8번째 행(게임데이터관리) 확인(0x47a28..0x47a4c -> NetMenu_OnStateMsgOpen(1, 4)) -> 진입 안내 확인(NetMenu_select @0x6ca8c..0x6ca94 -> 상태 6) 후 세이브 없음 안내창(상태 6)에서 CLR을 누르면 NetMenu_clearKey(@0x6c888 -> @0x6c900..0x6c918)가 DSP_Close(0, 1), NetMenu_FreeRes(), MenuFrame_OnMsgOpen(1)만 호출하고 OptMenu_ifChangeThenSave(@0x46724)나 OptMenu_saveFile(@0x46690)을 호출하지 않는다(마찬가지로 _iDidAgreeSmsCnt > 2일 때 상태 6 OK @0x6cae8..0x6caf0도 저장 없이 MenuFrame_OnMsgOpen(1)로 복귀하며, 상태 23 OK @0x6ce44만 OptMenu_saveFile을 호출한다). 그 결과 변경된 값은 현재 실행 중인 프로세스의 _iOptionSel RAM에만 남고 sob 파일에는 이전 값이 유지되어, 앱을 종료 후 재실행하면 이전 설정으로 되돌아간다. | 일반 환경설정 닫기(CLR @0x4799c)와 인게임 탭 전환(@0x4797c)에서는 OptMenu_ifChangeThenSave(@0x46724)를 호출해 변경된 옵션을 sob에 영구 저장하지만, 하위 메뉴인 게임데이터관리 분기를 거쳐 메인 메뉴(MenuFrame_OnMsgOpen(1))로 곧바로 복귀할 때만 변경분 저장 호출이 누락되어 사용자가 방금 바꾼 설정이 재실행 시 유실된다. | patched: ROP2-B11 보정 / strict-original: 원본 재현 | 게임데이터관리(NetMenu)에서 메인 메뉴 루트로 빠져나올 때도(상태 6 CLR 및 _iDidAgreeSmsCnt > 2 상태 6 OK 포함) 환경설정 진입 시 스냅샷 대비 변경된 옵션이 있으면 OptMenu_ifChangeThenSave와 동일하게 sob 및 프로필에 저장하도록 한다. | `Approved (ROP2-B11)` |
| S08-05 (2차) | 도움말 본문 터치 영역이 화면에 그려지는 여섯 줄 중 마지막 줄을 포함하지 않는다 | 도움말 기본 주제 1페이지는 여섯 줄을 y212부터 16px 간격으로 그린다(여섯째 줄의 실제 글자 픽셀은 y292..302). 그런데 HelpMenu_setText @0x45f28이 MenuFrame_initPageText @0x61f94에 넘기는 본문 사각형은 (24,212,190,62)이고 MenuFrame_touchPageText @0x61e60이 그 값을 그대로 다음-페이지 히트 영역으로 쓴다(양끝 포함이므로 y212..274). 그래서 (60,296)처럼 보이는 마지막 줄을 누르면 페이지가 그대로이고, (60,260)을 누르면 다음 페이지로 넘어간다. | 플레이어가 화면에 보이는 본문 마지막 줄을 눌러도 아무 반응이 없어 페이지 넘김 조작을 찾기 어렵다. 표시되는 줄 수(6줄, 약 96px)와 터치용 높이(62px)가 서로 다른 값에서 왔다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 본문 터치 영역을 실제로 그려지는 여섯 줄 전체(적어도 마지막 줄 잉크 y302)를 포함하도록 넓힌다. 스크롤바와 위/아래 화살표 조작은 그대로 둔다. APK와 동일하게 재현하려면 현재의 62px 높이를 유지한다. | `Approved (ROP2-B20)` |
| S08-09 (2차) | 게임데이타 보호 안내(state 5) 본문 앞 네 줄이 원본의 캡 측정 중심 맞춤 때문에 오른쪽으로 치우친다 | state 5의 본문 T_SKT[1]은 여섯 줄로 인쇄된다. HF_DrawTextAnchorH2 @0x55188 mode 1은 각 줄의 시작 x를 `120 - (HF_GetWidth2(남은 문자열, cap=200) >> 1)`로 잡는데, HF_GetWidth2 @0x523cc는 다음 글자의 advance가 200을 넘으면 그 글자를 빼고 이전 폭을 돌려준다. 반면 인쇄 랩 판정은 마지막 글자를 포함 extent(advance-1)로 맞춰 인쇄하므로, 앞 네 줄은 실제 인쇄 폭 201/201/201/202px인데 190/190/190/191px로 중심을 잡아 실제 잉크가 중심보다 5,5,5,6px 오른쪽에 놓인다. 마지막 두 줄(29/113px)은 차이가 없다. | 같은 줄의 측정 폭과 실제 인쇄 폭이 서로 달라 줄이 가운데에서 살짝 오른쪽으로 밀려 보인다. 사용자가 읽기 어려울 정도는 아니지만 원본 자체의 정렬 불일치다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 중심을 잡을 때 캡에 걸린 마지막 글자까지 포함한 실제 인쇄 폭(201/201/201/202px)으로 잰다. 그러면 네 줄이 모두 정확히 가운데에 온다. | `Approved (ROP2-B20)` |
| S08-11 | 리소스 재요청 완료 안내 첫 프레임 회색 텍스트 버그 | 리소스 재요청 팝업에서 '예'를 선택하여 저장 완료 화면(상태 1)으로 진입할 때, 첫 번째 렌더 프레임에서 '저장했습니다.' 문구가 이전 '아니오' 버튼 렌더링 시 설정된 비선택 펜 색상(#4c4c4c)을 그대로 상속받아 회색으로 그려지고, OK 버튼 렌더 시 흰색으로 설정된 후 다음 프레임부터 흰색으로 그려집니다. | 상태 1 진입 후 본문 텍스트(T_MAINM[36])를 그리기 전에 HF_SetColor로 펜 색상을 흰색(#ffffff)으로 명시적으로 초기화하지 않아 직전 상태 0의 비선택 라벨 색상이 누출된 것입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 상태 1에서 본문 텍스트를 그리기 전에 펜 색상을 항상 #ffffff로 설정하도록 수정합니다. | `Approved (ROP2-B21)` |
| S08-21 | 데이터 관리 안내 화면 취소 터치가 확인으로 동작하는 버그 | 데이터 관리 화면 상태 4(안내) 및 6(데이터 없음)에서 화면 우측 하단에 취소(Cancel) 라벨이 표시됨에도 불구하고, NetMenu_checkTouchPoint에서 MenuFrame_selectClear를 호출하지 않고 모든 화면 터치에 대해 무조건 OK(-5) 키를 발생시켜 취소 라벨 터치 시에도 취소되지 않고 다음 화면으로 진행됩니다. | 상태 4와 상태 6의 터치 분기 테이블(0x6a3a0/0x6a3a8)이 selectClear를 호출하지 않고 무조건 0x6a654(MainFrame_KeyPressed(-5))로 바로 점프하도록 잘못 작성되어, 화면에 표시된 취소 버튼 터치 영역이 무시되고 OK로 처리되는 버그입니다. | patched: ROP2-B10 보정 / strict-original: 원본 재현 | 상태 4와 6에서 취소 영역 터치 시 selectClear를 먼저 호출하여 CLR 키를 발생시키도록 수정합니다. | `Approved (ROP2-B10)` |
| S08-28 | 환경설정에서 빠른 키 입력으로 데이터 관리 진입 시 안내 문구 회색 텍스트 버그 | 환경설정 렌더링 시 마지막 7번 행이 비선택 상태이면 HF 펜 색상이 0x4c4c4c로 남게 됩니다. 위(Up) 키를 눌러 7번 행으로 이동한 직후 화면이 다시 렌더링되기 전에 확인(OK)을 누르면, NetMenu_drawBox @0x6abb8가 펜 색상을 초기화하지 않고 T_SKT[0] 본문을 그려 이전 비선택 펜 색상(#4c4c4c)을 상속받아 회색으로 출력됩니다. 7번 행이 선택된 상태로 렌더링된 후 진입하면 흰색(#ffffff)으로 출력됩니다. | NetMenu_drawBox에서 안내 텍스트를 그리기 전에 HF_SetColor로 펜 색상을 흰색으로 설정하지 않고, 색상 제어 문자가 없는 T_SKT[0] 문자열을 그대로 그려 직전 OptMenu_Render의 비선택 펜 색상이 누출된 버그입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_drawBox에서 안내 텍스트를 그리기 전에 항상 펜 색상을 흰색(#ffffff)으로 설정하도록 수정합니다. | `Approved (ROP2-B21)` |
| S09-06 | 저장 미리보기 첫 줄이 방 제목의 마지막 ASCII 글자를 빠뜨린다 | NewGame_Render는 0x7576c에서 Text_getTextSize(널 미포함 바이트 수)를 구한 뒤 0x75774에서 1을 빼 그 길이를 0x7578c의 HF_DrawTextAnchorH에 넘긴다. 그래서 방 제목 '파이프의 방2'는 '1층 파이프의 방'으로 그려져 마지막 ASCII '2'가 사라진다. 마지막 글자가 한글이면 첫 바이트가 잘린 범위 안에 남아 두 바이트가 함께 그려지므로 정상으로 보인다. | Text_getTextSize는 이미 NUL을 제외한 길이를 반환하므로 추가로 1을 빼는 것은 의도되지 않은 오프바이원 오류다. ASCII로 끝나는 방 제목만 잘린다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 0x75774에서 1을 빼지 않고 Text_getTextSize의 반환값을 그대로 그리기 길이로 넘기면 마지막 ASCII 글자가 보존된다. | `Approved (ROP2-B20)` |
| S09-13 | Restart 완료 첫 프레임이 직전 회색 펜을 이어받는다 | 질문 화면에서 아니오 라벨을 마지막으로 그리며 남긴 펜 0x4c4c4c이 유지된 채, 상태1 완료 본문이 0x74cb4-0x74cf8에서 HF_SetColor 없이 그려진다. 그래서 '저장했습니다.' 첫 프레임은 회색(RGB565 0x4a69)이고, 그 뒤 0x74d28의 OK 라벨이 흰색을 설정하므로 다음 프레임부터 흰색이 된다. | 상태1 본문 렌더가 자기 펜을 초기화하지 않아 이전 화면의 색이 새어 나오는 것으로, 의도된 색상 관리가 아니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 상태1 완료 본문을 그리기 전에 HF_SetColor(0xffffff)를 명시적으로 호출하면 첫 프레임부터 흰색이 된다. | `Approved (ROP2-B21)` |
| S09-31 | 데이터 관리 안내의 보이는 Cancel 영역을 터치해도 OK로 처리된다 | 상태4/6에서 화면의 어느 지점을 터치해도 0x6a654의 MainFrame_KeyPressed(-5)로 OK가 되어 다음 안내로 넘어간다. 화면 하단/우측에 그려지는 Cancel 아이콘 영역도 예외가 아니며, 물리 CLR 키만 Options/루트로 돌아간다. | NetMenu_Render는 상태4/6에서 GameMenu_drawCancel로 Cancel 코너를 그리지만, checkTouchPoint의 4/6 점프(0x6a3a0/0x6a3a8)가 MenuFrame_selectClear를 거치지 않아 보이는 Cancel 라벨과 터치 동작이 모순된다. | patched: ROP2-B10 보정 / strict-original: 원본 재현 | 터치 판정에서 MenuFrame_selectClear를 먼저 호출해 보이는 Cancel 영역이 물리 CLR과 같은 동작을 하게 하면 된다. | `Approved (ROP2-B10)` |
| S09-37 | SMS 실패 안내 첫 프레임이 직전 회색 펜을 이어받는다 | NetMenu_drawOk는 0x6acbc-0x6acf0에서 본문을 H2로 그리면서 HF_SetColor를 호출하지 않고, 그 뒤 0x6ad20에서야 OK 라벨용 흰색을 설정한다. 직전 drawOkCancel은 예/아니오 라벨을 차례로 그리며 마지막 아니오 라벨의 펜을 남기므로, 예를 선택한 일반적인 실패 경로에서는 상태23 첫 프레임 본문이 회색(RGB565 0x4a69)이고 다음 프레임부터 흰색이 된다. | 실패 안내 본문 렌더가 자기 펜을 초기화하지 않아 이전 화면의 색이 한 프레임 새어 나오는 것으로 의도된 색상 관리가 아니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_drawOk가 본문을 그리기 전에 HF_SetColor(0xffffff)를 호출하면 첫 프레임부터 흰색이 된다. | `Approved (ROP2-B21)` |
| S10-01 (2차) | 선택지 위에서 연 수첩을 닫아도 ShowNotify 이후의 50ms(20fps) 프레임 속도가 그대로 유지됨 (저장된 게임 속도가 복구되지 않음) | GameMenu_Close(0x49940)는 0x49964에서 EventMgr_isSelectPopup을 호출하고, 결과가 0이 아니면(0x4996c bne) EventMgr_OnMsgEvent(0x39b9c)로만 분기해 GameFrame_SetElementFunc(0x432f4, 0x4997c)를 호출하지 않는다. MyTimer_setFrameRateDefault(0x68b2c)의 유일한 호출처가 GameFrame_SetElementFunc 0x43304이므로, 앱을 숨겼다가 다시 보여 MainFrame_ShowNotify -> MyTimer_setTimer(0x68c04)가 프레임 주기를 50ms(20fps)로 둔 뒤 대기 중인 선택지(op64/65) 위에서 수첩을 열고 닫으면 저장된 속도(예: 7fps = 142ms)가 복구되지 않고 선택지가 계속 50ms/프레임으로 진행된다. | 선택지 위에서 연 수첩을 닫을 때만 저장된 게임 속도 재설치가 빠진다. 수첩을 다른 곳(필드)에서 닫으면 GameFrame_SetElementFunc가 저장 속도를 복구하므로 일관되지 않다. 설정한 속도 옵션이 앱 숨김/복귀 이후 선택지 구간에서 무시되는 것은 의도로 보기 어렵다 (ShowNotify가 저장 속도를 다시 설치하지 않는 원본 버그와 맞물려 있음). | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 선택지 위에서 수첩을 닫을 때도 다른 닫기와 똑같이 저장된 기본 프레임 속도를 다시 설치하고 GameFrame_SetElementFunc 부작용(gameFrameSetElement)을 실행한다. 또는 ShowNotify 시 저장 속도를 다시 설치한다. | `Approved (ROP2-B15)` |
| S10-02 (3차) | 타이머 없는 선택지에서 앱을 숨겨도 플레이타임이 계속 흐른다 | EventMgr_setSelect @0x3c6c4는 timer==0인 선택지에 limit=-1000과 SEL+0x18=-1을 넣어 타이머를 없앤다. EventMgr_OnMsgEvent @0x39bb8가 설치하는 MainFrame_GameHideNotifySM @0x5c01c와 GameShowNotifySM @0x5bfe8는 소리만 멈추고 다시 재생할 뿐, 선택지 시계·플레이타임·챕터 시계를 멈추거나 다시 앵커하지 않는다. 그래서 타이머 없는 선택지가 떠 있는 동안 앱을 백그라운드로 보내면 숨겨진 구간 전체가 복귀 후 플레이타임에 그대로 더해진다. | 선택지를 읽는 동안에는 게임 진행이 없는데도 화면이 꺼져 있던 시간이 플레이타임으로 누적되어 저장되는 것은 의도된 동작으로 보이지 않는다. 같은 선택지를 키보드 CLR로 연 노트북 아래에 둘 때는 STimer가 멈추지만, 숨김 콜백은 아무 시계도 멈추지 않는다는 점도 일관되지 않는다. | patched: ROP2-B07 보정 / strict-original: 원본 재현 | 숨김 동안 타이머 없는 선택지의 플레이타임(과 상속된 챕터 시계)을 멈추고, 복귀할 때 다시 시작해야 한다. | `Approved (ROP2-B07)` |
| S10-04 | 15초 제한시간 선택지가 내림 표시 초가 0에 도달하자마자 확정됨 | 공칭 15000ms 타이머에서 남은 밀리초가 0 이하인지 검사하지 않고 남은 시간을 초 단위로 내림한 값이 0 이하인지 검사하여, 14000ms가 경과한 시점(남은 시간 1000ms 미만)에 바로 기본 선택지가 확정됩니다. | 남은 시간이 아직 1초 가까이 남아있음에도 불구하고 표시용으로 내림한 초 숫자가 0이 되었다는 이유로 선택지를 즉시 타임아웃 확정해 버려 실제 제한시간이 15초가 아닌 14초 남짓만 주어집니다. | 원본 그대로 재현 (keep-native) | 타임아웃 만료 판정은 남은 밀리초(remaining)가 0 이하인지 여부(remaining <= 0)로 검사하고, 초 단위 내림 값은 화면 표시 용도로만 사용해야 합니다. | `keep-native` |
| S10-04 (3차) | 터치로 연 선택지 노트북에서 선택지 타이머가 계속 흘러 자동 확정된다 | 선택지 위에서 CLR 영역을 터치하면 MenuFrame_selectClear @0x61c28이 MainFrame_KeyPressed(-16)을 보내고, EventMgr_KeyPressed @0x3d44c..0x3d464가 STimerPause(1)·TimerPause(1) 후 GameMenu_OnMsgOpen(-1)로 노트북을 연다. 이어 EventMgr_Render @0x3fcb8가 그 터치를 소비한 뒤 0x3fb5c로 복귀해 이미 진입한 렌더를 마저 수행하는데, 그 안의 EventMgr_drawSelect가 일시정지된 STimer를 @0x3dc54에서 즉시 재개한다. 그래서 노트북이 화면을 차지한 동안에도 선택지 카운트다운이 계속 흐르고, 만료되면 그 렌더의 끝(@0x3d728..0x3d770)에서 플레이어가 고르지 않은 기본 선택지가 자동 확정된다. 키보드 CLR은 이 진입 렌더를 타지 않으므로 STimer가 계속 정지해 있다. | 노트북을 열어 선택지를 읽는 동안 남은 시간이 줄어들고, 0이 되면 확인하지도 않은 선택지가 확정되어 버린다. 같은 노트북을 키보드 CLR로 열면 타이머가 멈춰 있는 것과도 일관되지 않으므로 원본의 의도된 규칙으로 보기 어렵다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 터치로 노트북을 열 때도 STimer를 정지 상태로 유지하고, 노트북을 닫아 선택지 렌더로 돌아왔을 때만 다시 재개해야 한다. | `Approved (ROP2-B15)` |
| S10-04 (4차) | 인물 프로필 상세 화면 고속 진입 시 제목 색상이 이전 HFont 펜 색상을 상속하는 문제 | 인물 목록(CharMenu_drawBg @0x2f874)에서 일반 행들을 그릴 때 HFont 펜 색상이 0x888888(RGB565 0x8c51)로 설정됩니다. 이후 렌더링을 거치지 않고 빠르게 프로필 상세 화면(CharDscMenu)으로 진입하면, CharDscMenu_drawText @0x2e90c가 HF_SetColor(0xffffff) @0x2e964를 호출하기 전에 KeywordMenu_drawTitle @0x2e960을 먼저 호출하므로 첫 번째 프레임의 상세 제목 번호와 텍스트가 이전의 회색(#888888)으로 그려집니다. 본문 텍스트를 그린 뒤에야 펜이 흰색(#ffffff)으로 갱신되어 다음 프레임부터 흰색으로 표시됩니다. | 프로필 상세 화면의 제목은 본문과 마찬가지로 흰색(#ffffff)으로 의도된 것이 분명하지만, CharDscMenu_drawText에서 KeywordMenu_drawTitle을 HF_SetColor(0xffffff) 이전에 호출하는 순서 착오로 인해 직전 화면의 HFont 펜 색상이 첫 프레임 제목에 그대로 노출되는 버그입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | CharDscMenu_drawText에서 KeywordMenu_drawTitle을 호출하기 전에 HF_SetColor(0xffffff)를 호출하여 첫 프레임부터 일관되게 흰색 제목으로 그리도록 수정합니다. | `Approved (ROP2-B21)` |
| S10-05 (4차) | 빈 키워드 상세 화면에서 커서 255일 때 제목 번호가 00 대신 256으로 표시되는 문제 | 초기 접근 가능한 시스템 키워드 목록이 빈 상태에서 왼쪽 방향키를 누르면 커서가 255로 래핑되고, 확인 키를 누르면 빈 키워드 상세 화면이 열립니다. KeywordMenu_drawTitle @0x594e8에서는 0x59504에서 커서 번호에 1을 더한 후 0x59508에서 0xff로 비트 마스크(& 0xff)를 적용하여 sprintf '%02d.'로 서식화하므로, (255 + 1) & 0xff = 0이 되어 '00.'으로 인쇄됩니다. | 빈 키워드 그리드에서 0번 커서에서 왼쪽 키를 누르면 요소 개수가 0임에도 래핑 나눗셈 루틴에 의해 커서가 255(0xff)가 되고, 이를 u8 1바이트 덧셈 후 마스킹하여 서식화함으로써 '00.'이라는 비정상적인 번호가 표시되는 버그입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 빈 키워드 목록에서는 상세 화면 진입을 방지하거나, 커서 번호가 올바른 유효 범위 내에 있을 때만 상세 화면 번호를 표시하도록 수정합니다. | `Approved (ROP2-B13)` |
| S10-06 (4차) | 빈 키워드 상세 화면에서 좌우 방향키 탐색이 작동하지 않던 문제 | 접근 가능한 키워드가 전혀 없는 빈 카테고리 상세 화면(KeywordDscMenu)에서도 KeywordDscMenu_KeyPressed @0x5af10 및 KeywordDscMenu_DscLeftRight @0x58fc4는 요소 개수(total) 검사 없이 좌우 방향키 입력을 MenuFrame_keyLeftRight @0x612f4로 전달합니다. 0으로 나누는 래핑 계산에서 피제수가 그대로 유지되어 u8 커서가 0에서 오른쪽 키로 1, 왼쪽 키로 255로 변경되고, selectKeyword를 다시 실행하여 제목 번호가 각각 '02.', '00.'으로 갱신됩니다. | 요소 개수가 0인 빈 상세 화면에서는 좌우 이동이 의미가 없으므로 키 입력을 무시해야 하지만, 키 처리 함수에 요소 개수 검사가 누락되어 u8 산술 연산에 의해 비정상적인 커서 변경과 번호 표시가 발생하는 버그입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 키워드 요소 개수가 0 이하일 경우 좌우 방향키 입력을 무시하거나 커서 이동을 차단하도록 수정합니다. | `Approved (ROP2-B13)` |
| S10-11 | 키워드 메뉴 첫 줄에서 위 방향키 입력 시 프레임 렌더링 간격 동안만 카테고리 포커스가 유지됨 | 키워드 메뉴 첫 번째 행(0~7번 인덱스)에서 위(UP) 방향키를 누르면 목록이 비어 있더라도 카테고리 탭 포커스(_keyWordTab = 1)가 설정됩니다. 그러나 KeywordMenu_Render가 매 프레임마다 _keyWordTab을 0으로 강제 초기화하므로, 다음 화면 렌더링이 실행되기 전까지의 짧은 시간 동안에만 좌우 방향키로 카테고리를 전환할 수 있습니다. | Up 키로 카테고리 탭에 포커스를 맞추도록 의도했으나, 렌더링 함수가 매 프레임마다 포커스 플래그를 지워버려 프레임 사이의 짧은 입력 윈도우에서만 카테고리 전환이 동작하는 비정상적인 동작입니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 카테고리 탭 포커스(_keyWordTab)는 렌더링 시점에 초기화하지 않고, 사용자가 명시적으로 아래(DOWN) 키를 눌러 목록으로 진입하거나 취소(CLR)할 때만 해제해야 합니다. | `Approved (ROP2-B20)` |
| S10-V01 | 빈 키워드 카테고리에서 비정상 커서 이동 및 세부 내용 진입이 허용됨 | 획득한 키워드가 없는 빈 카테고리(total == 0)에서 좌/우 방향키 입력 시 total 검사 없이 MenuFrame_keyLeftRight를 호출하여 커서 번호가 각각 255 및 1로 오버플로/언더플로됩니다. 또한 카테고리 접근 권한이 2이면 total이 0이더라도 OK 입력 시 KeywordDscMenu로 진입하여 초기화되지 않은 0번 키워드(switch == 0)의 세부 화면을 열고, 인게임에서 언로드된 4번 텍스트 뱅크를 참조합니다. | 목록이 비어 있는 경우 좌우 방향키 및 OK 입력을 차단해야 하지만, 개수(total) 검사가 누락되어 잘못된 커서 인덱스로 변경되거나 언로드된 텍스트 뱅크를 읽는 세부 화면으로 진입하는 버그입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 빈 카테고리(total <= 0)에서는 좌우 방향키 및 확인(OK) 입력을 무시하여 커서 이동 및 세부 화면 진입을 방지해야 합니다. | `Approved (ROP2-B13)` |
| S10-V01 (4차) | 선택지 닫힘 페이드 중 닫힌 텍스트 상자를 틱하여 pageLen을 0으로 초기화하고 다음 대사의 첫 OK 동작을 변경하는 문제 | 선택지가 확인(commit)되어 본문 텍스트 상자가 닫힌 후에도 닫힘 페이드(closePhase 1..8)가 진행되는 동안 EventMgr_tickMovie @0x3dfb8는 팝업이 존재하면 무조건 EventMgr_tickTextBox @0x3dfc4를 호출합니다. tickTextBox는 setCurLineLength @0x3d140을 호출하고, 닫힌 텍스트 상자(textId=-1)의 출력 가능 길이가 0이므로 +0x8c(pageLen)과 +0x88(cursor)에 0을 씁니다. 이로 인해 선택지 페이드 종료 후 새로 열리는 다음 대사는 이전 선택지의 38바이트 길이가 아닌 0바이트를 상속받습니다. 따라서 새 대사가 첫 타이핑 틱을 실행하기 전에 빠른 확인(OK) 키가 입력되면 cursor(0) >= pageLen(0) 조건이 성립하여 대사를 즉시 전부 표시(reveal)하는 대신 첫 페이지를 계측하고 cursor를 0으로 유지합니다. | 이미 닫힌 텍스트 상자는 더 이상 틱할 필요가 없음에도 선택지 닫힘 페이드 중에 무조건 tickTextBox를 호출하여 pageLen을 0으로 초기화하고, 이로 인해 다음 대사의 첫 OK 키 입력 시 즉시 표시(reveal) 대신 빈 페이지 전진으로 작동하게 만드는 버그입니다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 선택지 닫힘 페이드 중 닫힌 텍스트 상자에 대한 불필요한 tickTextBox 호출을 방지하거나, 새 대사가 열릴 때 이전 텍스트 상자의 남은 pageLen 대신 새 대사의 첫 페이지 길이를 올바르게 계산하여 첫 OK 입력 시 정상적으로 대사가 reveal되도록 수정합니다. | `Approved (ROP2-B20)` |
| S11-04 | 2개 결과 아이템 조합 후 선택 커서가 생성된 아이템 범위를 초과하는 현상 | 결과물이 2개인 아이템 조합(예: 라이터 13 + 철사 19 -> 곧은 철사 25 및 라이터 13)을 완료하면 초기 선택 커서가 countAll()-1로 설정된 후, 첫 번째 입수 알림 창을 확인(OK)할 때 커서가 1 증가하여 countAll() 위치(비어 있는 다음 슬롯)를 가리키게 되고, 두 번째 알림 창을 닫은 뒤에도 빈 슬롯이 선택된 상태로 남습니다. | 새로 생성된 아이템 2개 중 하나가 선택되어야 하지만, 첫 번째 알림 창 확인 시 커서가 증가하는 동작과 초기 커서 위치 계산(countAll()-1)이 맞물려 생성된 아이템 범위를 벗어난 빈 슬롯이 선택되므로 의도치 않은 동작으로 보입니다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | 결과물이 2개인 조합 시 첫 알림 창 표시 전 선택 커서를 countAll()-2로 초기화하여, 첫 번째 알림 확인 시 두 번째 결과물 아이템 슬롯으로 커서가 이동하도록 수정합니다. | `Approved (ROP2-B18)` |
| S11-19 | 퀵 인벤토리 좌측 미리보기 인덱스가 음수 랩 어라운드 시 11을 더해 11번 슬롯이 누락되는 현상 | 퀵 인벤토리 0번 슬롯이 선택된 상태에서 9개의 아이템 미리보기를 그릴 때, 상대 오프셋 -4..4에 대해 QuickMenu_getItemIdx가 음수 인덱스에 12가 아닌 11을 더하여 [-4,-3,-2,-1,0,1,2,3,4]가 [7,8,9,10,0,1,2,3,4]로 계산되고, 11번 슬롯이 누락된 채 7번 슬롯부터 미리보기가 표시됩니다. | 12개 슬롯 순환 링에서 0번 슬롯의 좌측 4개 이웃 슬롯은 [8,9,10,11]이어야 하지만, 음수 판별 후 11을 더하는 오프바이원 오류로 인해 11번 슬롯을 건너뛰고 7번 슬롯이 노출되므로 명백한 원작 버그입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 음수 랩 어라운드 시 11 대신 12를 더하도록 수정하여 12슬롯 순환 링과 일치시킵니다. | `Approved (ROP2-B13)` |
| S11-V01 | 퀵 전달 캐릭터 선택 창에서 방향키 좌측이 아이템을 뒤가 아닌 앞으로 순환시키는 현상 | 퀵 전달 캐릭터 선택 화면에서 0번 아이템이 선택된 상태로 방향키 좌측(-3)을 입력하면 0x6f8cc에서 0x34('4') 키만 비교하여 -3 키가 -4(우측)로 변환되어 다음 아이템(1번)으로 진행되고, 숫자 '4' 키를 눌러야만 이전 아이템(마지막 아이템)으로 순환합니다. | 가로 방향키 처리에서 -3(좌측 화살표)에 대한 분기 비교가 누락되어 모든 가로 방향키가 우측(+1)으로 이동하고 숫자 4 키만 역방향(-1)으로 동작하므로 원작의 누락 버그입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 0x34뿐만 아니라 -3(좌측 화살표) 입력도 -3(역방향)으로 전달하도록 수정합니다. | `Approved (ROP2-B13)` |
| S12-01 | 키워드 메뉴 렌더링 시 카테고리 탭 포커스가 그리드 포커스로 강제 리셋됨 | KeywordMenu_Render(0x5a84c-0x5a858) 진입 시 _keyWordTab이 0이 아니면 무조건 0으로 초기화하므로, 방향키 위(Up)로 카테고리 탭에 포커스를 맞추더라도 다음 렌더링 시 그리드 포커스로 즉시 되돌아감. | 카테고리 탭 포커스 상태에서 좌우 키로 카테고리를 전환하도록 설계되어 있으나, 렌더링 함수가 화면을 그릴 때마다 탭 포커스 상태(_keyWordTab)를 0으로 강제 초기화하여 사용자의 탭 조작 상태를 취소해 버림. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 렌더링 시 _keyWordTab을 0으로 덮어쓰지 않고 사용자가 조작한 탭/그리드 포커스 상태를 유지하도록 수정. | `Approved (ROP2-B20)` |
| S12-02 (2차) | 키워드 첫 줄에서 UP 입력 시 렌더링 프롤로그가 _keyWordTab을 즉시 초기화하여 카테고리 포커스 화면이 표시되지 않음 | 키워드 목록 첫 번째 줄에서 UP 키를 누르면 KeywordMenu_KeyPressed(@0x5ae18-0x5ae34)가 내부적으로 _keyWordTab = 1을 설정하지만, MainFrame_KeyPressed(@0x5b834)는 nBASE_KeyPressed(@0x5b84c)만 호출하고 즉시 반환(@0x5b850)하며 별도의 렌더링을 수행하지 않는다. 이후 다음 정규 오너 프레임에서 호출되는 KeywordMenu_Render(@0x5a830)는 KeywordMenu_drawBg(@0x5a87c)를 그리기 전에 프롤로그(0x5a84c-0x5a858)에서 0이 아닌 _keyWordTab을 무조건 0으로 덮어쓰므로, 실제 화면에는 카테고리 커서(kw-tab-cursor)와 카테고리 캡션 하단 문구가 결코 그려지지 않는다. | KeywordMenu_KeyPressed가 첫 줄 UP 입력으로 카테고리 탭 포커스 상태(_keyWordTab = 1)와 좌우 탭 전환 분기(KeywordMenu_KeyPressedInTab @0x5aa80), 그리고 KeywordMenu_drawBg 내부의 카테고리 포커스 전용 커서 및 #cea35d 하단 캡션 렌더링 분기를 모두 구현해 두었음에도, KeywordMenu_Render 프롤로그가 매 프레임 그리기 직전에 _keyWordTab을 0으로 초기화해 버려 정상 플레이 중 카테고리 포커스 UI가 한 프레임도 보이지 않게 만든다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 첫 줄에서 UP 키로 진입한 카테고리 탭 포커스(kwTab = 1)를 사용자가 좌/우로 카테고리를 바꾸거나 OK/DOWN으로 다시 목록에 내려올 때까지 렌더링 프레임 너머로 유지하여, 카테고리 커서(kw-tab-cursor)와 카테고리 하단 캡션이 화면에 정상 표시되도록 한다. | `Approved (ROP2-B20)` |
| S12-02 (4차) | 컬렉션 및 공책 자식 렌더러가 설정한 전역 HF 펜 색상이 다른 화면으로 유출되는 현상 | Collection_Render 및 하위 메뉴(등장인물, 키워드, 엔딩) 렌더러는 화면을 그릴 때 전역 _fontColor를 변경한 후 기본값(#ffffff)으로 복원하지 않고 반환합니다. 이로 인해 컬렉션 허브는 #4c4c4c, 등장인물 목록은 #888888, 키워드 목록은 #fdff9a, 엔딩 목록은 #959595를 전역 펜에 남기게 되며, CharDscMenu_drawText는 제목을 그리기 전에 HF_SetColor를 호출하지 않아 직전 전역 펜 색상을 그대로 상속받고, 타이틀 화면으로 복귀한 뒤 빠른 재시작 확인 창을 거칠 때도 저장 알림 텍스트('저장했습니다.')가 컬렉션에서 남긴 #4c4c4c 펜으로 렌더링됩니다. | 각 서브메뉴가 텍스트 렌더링을 마친 후 전역 HF 펜 색상을 초기화하지 않아, 이후 렌더링되는 상세 화면의 제목 및 타이틀 복귀 후의 다른 UI 요소가 의도치 않은 회색/노란색 계열 색상으로 그려지는 부작용이 발생합니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 각 컬렉션 뷰 렌더링 완료 시 HF_SetColor(0xffffff)를 호출하여 전역 펜을 흰색으로 복원하고, CharDscMenu_drawText에서도 제목을 그리기 전에 명시적으로 흰색(#ffffff)으로 펜을 설정하도록 변경합니다. | `Approved (ROP2-B21)` |
| S13-01 | 타이밍 미니게임에서 타이머가 최대 999ms 남았음에도 조기 실패 처리됨 | MiniGame_Timing_drawTimer(0x65d2c)는 0x66030..0x66060에서 남은 밀리초를 1000으로 나누어 정수 초(seconds)를 구한 뒤, 0x65fb0..0x65fb8에서 이 정수 초가 0인지 검사하여 SetPop(2)(0x660a0..0x660ac)를 호출합니다. 이로 인해 25000ms 타이머가 재개된 경우 남은 시간이 999ms 남아있더라도 정수 초가 0이 되는 첫 렌더 프레임에서 실패 팝업이 발생합니다. | 남은 시간이 아직 0에 도달하지 않았고 최대 999ms가 남아있음에도 불구하고, 화면 표시용으로 내림 계산된 정수 초가 0이라는 이유로 게임이 조기 실패 처리되는 것은 의도되지 않은 타이머 검사 오류입니다. | 원본 그대로 재현 (keep-native) | 표시용 정수 초가 아닌 남은 밀리초가 실제로 0 이하인지(remainingMs <= 0) 검사하여 실패 팝업을 발생시키도록 수정합니다. | `keep-native` |
| S13-02 | 타이밍 미니게임에서 커맨드 완료 애니메이션 중 추가 키 입력 시 표시되지 않은 커맨드에 대해 HP 차감 | MiniGame_Timing_pressKey(0x6430c)는 0x64348..0x64350에서 pos가 seqLen에 도달했거나 roundDone인지 확인하지 않고 command[pos]를 읽어 키 값과 비교합니다. 이로 인해 한 라운드의 커맨드를 모두 올바르게 입력한 직후 완료 애니메이션이 재생되는 동안 추가 키를 입력하면 미사용 0xff 바이트와 비교되어 오답으로 처리되며, 패널티(2 HP) 차감 및 플래그 작성이 일어납니다. | 화면에 표시된 커맨드가 모두 입력되어 완료 애니메이션이 진행 중일 때는 다음 커맨드가 생성될 때까지 입력을 무시해야 하나, 경계 검사 없이 커맨드 배열 바깥을 읽어 플레이어의 HP를 부당하게 차감하는 것은 원래 게임의 로직 오류입니다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | pos >= seqLen 이거나 roundDone 상태일 때는 다음 커맨드 시퀀스가 생성될 때까지 키 입력을 무시하도록 수정합니다. | `Approved (ROP2-B13)` |
| S13-06 | 미니게임 팝업 상태에서 앱 복귀 시 챕터 타이머가 일시정지 해제되어 시간이 흐르는 버그 | 미니게임 인트로 또는 결과 팝업이 표시된 상태에서 앱이 백그라운드로 전환되었다가 복귀(ShowNotify)하면, GameFrame_ShowNotify(0x43138)의 0x4314c..0x43154에서 GameFrame_TimerPause(0)을 무조건 호출하여 챕터 타이머의 일시정지를 해제합니다. MiniGame_Render의 팝업 처리에는 타이머를 다시 정지시키는 코드가 없으므로, 팝업 뒤에서 챕터 타이머가 계속 흐르게 됩니다. 예를 들어 3분 타이머 인트로에서 복귀 후 60초를 대기했다가 팝업을 닫으면 남은 시간이 180초가 아닌 120초가 됩니다. | 팝업이 표시되는 동안에는 원래 챕터 타이머가 정지되어 있어야 하지만, 앱 복귀 시 ShowNotify 콜백이 팝업 상태 여부를 확인하지 않고 무조건 GameFrame_TimerPause(0)을 호출함으로써 팝업 중에도 시간이 흘러버리는 원래 게임의 라이프사이클 버그입니다. | patched: ROP2-B08 보정 / strict-original: 원본 재현 | 미니게임 팝업이 떠 있는 상태에서 앱이 복귀하더라도 챕터 타이머의 일시정지 상태(paused)를 유지하도록 수정합니다. | `Approved (ROP2-B08)` |
| S13-07 | 아날로그 자물쇠 회전 애니메이션의 마지막 셀 누락 및 1프레임 동안 숫자 공백 발생 버그 | MiniGame_Ana_Render(0x67784)는 회전 모드(0/1) 동안 선택된 행의 정적 숫자 그리기를 생략합니다. SP_getMaxFrame(0x719b4)은 스프라이트의 셀 수 - 1(즉 3)을 반환하는데, 0x67934..0x6793c의 비교문이 frame < maxFrame으로 엄격하게 되어 있어 frame이 3일 때 스프라이트를 그리지 않고 0x67948에서 모드를 -1로 전환합니다. 이로 인해 4셀 애니메이션 중 3번 셀이 건너뛰어지며, 전환되는 1프레임 동안 해당 위치에 스프라이트도 정적 숫자도 그려지지 않아 공백으로 남습니다. | 4개의 셀로 제작된 회전 스프라이트(s/SPR_MINI_00_0)의 마지막 셀이 렌더러의 off-by-one 비교문(frame < maxFrame)으로 인해 한 번도 그려지지 않고, 정적 숫자가 복원되기 전 1프레임 동안 빈 공간이 노출되는 것은 원래 게임의 그래픽 렌더링 버그입니다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | frame <= maxFrame 동안 스프라이트를 그리고 정적 숫자로 부드럽게 전환하도록 비교식을 수정합니다. | `Approved (ROP2-B23)` |
| S13-08 | 아날로그 자물쇠 행 경계 터치 시 현재 선택된 행 건너뜀으로 인해 행 선택이 번갈아 전환되는 버그 | MiniGame_checkTouchPoint(0x643e8)는 0x648c4에서 첫 번째 행 y를 centerY-28로 설정하고 높이 21(0x15), 간격 21을 사용합니다. MainFrame_isPointInZone(0x5ba4c)은 직사각형 경계점을 포함(<=)하므로 인접한 행들이 경계 y좌표(y=193, 214, 235)를 1픽셀씩 공유합니다. 0x64918..0x64920에서 현재 이미 선택된 행에 히트하면 이를 건너뛰고 다음 행을 검사하므로, 행 0이 선택된 상태에서 (10, 193)을 탭하면 행 1이 선택되고, 다시 동일한 (10, 193)을 탭하면 행 0이 선택되는 교대 토글이 발생합니다. | 동일한 터치 좌표를 연속해서 탭했음에도 불구하고 이전 선택 상태에 따라 선택되는 행이 계속 교대로 뒤바뀌는 것은, 인접 행 판정 영역의 1픽셀 중복과 현재 선택 행 건너뛰기 로직이 결합되어 발생한 원래 게임의 터치 판정 버그입니다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 인접 행의 터치 영역이 겹치지 않도록 높이를 조정하거나, 현재 선택된 행에 히트하더라도 다음 행으로 넘어가지 않고 무시하도록 수정합니다. | `Approved (ROP2-B23)` |
| S13-V01 | 미니게임 진행 중 앱 복귀 시 설정된 게임 속도 대신 강제로 20 fps(50ms)로 고정되는 현상 | 옵션에서 10 fps(100ms) 등 다른 게임 속도를 선택한 상태에서 미니게임을 열고, 앱을 백그라운드로 전환(Hide)했다가 다시 복귀(Show)하면 MainFrame_ShowNotify(0x5c048)가 0x5c078에서 MyTimer_setTimer(0x68c04)를 호출합니다. MyTimer_setTimer는 MyTimer_setFrameRateMenu(0x68b4c)를 호출하여 활성 프레임 주기를 무조건 20 fps(50ms)로 덮어씁니다. MiniGame_SetElementFunc(0x67d40)는 프레임 레이트 복원 루틴을 가지고 있지 않으므로, 미니게임이 끝날 때까지 20 fps(50ms)로 빠르게 애니메이션이 진행됩니다. 사용자가 저장한 속도 기본값(10 fps)은 보존되며, 미니게임 종료 후 GameFrame_SetElementFunc(0x43304)가 MyTimer_setFrameRateDefault(0x68b2c)를 호출할 때 비로소 복원됩니다. | 미니게임 중에 앱에 복귀했을 때 사용자가 지정한 원래 게임 속도로 복원되어야 하지만, MainFrame_ShowNotify가 메뉴 기본 주기인 20 fps(50ms)를 무조건 적용하여 미니게임 애니메이션이 의도된 속도보다 빠르게 실행되는 버그입니다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 미니게임 복귀 시 50ms로 강제 설정하지 않고, 사용자가 선택한 게임 속도(기본 슬라이스 주기)를 그대로 유지하도록 합니다. | `Approved (ROP2-B15)` |
| S13-V01 (2차) | 미니게임 로더(op20) 도중 백그라운드로 가면 숨겨진 시간이 플레이타임에 그대로 합산된다 (포트 마커: P2-S13-R2-V01) | op20이 넘겨준 로더(loadWhat 6)는 LoadFrame_SetElementFunc(0x5b53c, 0x5b568..0x5b578)에서 숨김/복귀 두 콜백에 모두 MainFrame_Null을 설치한다. MiniGame_LoadMiniGame(0x67ce0)은 챕터 타이머만 멈추므로(0x67cec..0x67cf4) 상속된 GameFrame 플레이타임 시계는 계속 돈다. 로더가 미니게임을 설치하기 전(리소스/초기화 콜백 전)에 앱을 백그라운드로 보냈다가 돌아오면, 이후 GameFrame_PlaytimePause(0x42fd4..0x42ff8)가 now-start를 _lPlayTime에 더할 때 숨겨져 있던 시간 전체가 플레이타임(저장/클리어 기록)에 포함된다. 포트는 이를 그대로 재현한다: 숨김 구간 전체를 playTimeMs에 더한다. | 이미 설치된 미니게임이나 일반 GameFrame은 HideNotify(0x43158)에서 PlaytimePause(1)로 플레이타임을 멈추는데, 로더 구간만 콜백이 MainFrame_Null이라 같은 백그라운드 상황에서도 숨겨진 시간이 플레이타임에 들어간다. 소유자(요소)마다 일관되지 않은 시간 누적이며, 의도된 설계로 보기 어렵다. | patched: ROP2-B07 보정 / strict-original: 원본 재현 | 로더 구간에서도 숨김 시 플레이타임을 멈추고 복귀 시 재개한다(GameFrame_HideNotify/ShowNotify와 동일하게). 즉 숨겨진 시간은 플레이타임에 더하지 않는다. | `Approved (ROP2-B07)` |
| S14-01 | 밸런스 미니게임에서 오른쪽 벽 반동 직후 3프레임 동안 커서가 오른쪽으로 이동 | 오른쪽 벽(pos 50)에 도달해 mode가 -1로 설정된 후, 다음 3프레임 동안 mode가 -2, -3, -4로 감소하며 x 좌표에 1씩 더해져 51, 52, 53으로 오른쪽으로 3픽셀 더 전진함. 4번째 프레임(mode -5)부터 비로소 왼쪽으로 2픽셀씩 이동함. | 오른쪽 벽에 부딪혀 왼쪽으로 방향을 전환해야 하는 구간인데 0x6709c에서 rsb(감산) 대신 add(가산)를 사용하여 커서가 반사 경계를 넘어 오른쪽으로 3픽셀 튀어나감. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | mode가 -2..-4일 때 1을 더하지 않고 1을 빼도록 수정. | `Approved (ROP2-B23)` |
| S14-01 (2차) | 퍼즐: 교환 직후 프레임에서 새로 선택한 타일 선택이 버려짐 | MiniGame_Puzzle_Render 0x668f8..0x66904 는 교환 명령(state+0x12)이 0이 아닌 모든 프레임에서 명령을 1 감소시키고 held(state+0x10)를 무조건 -1로 덮어쓴다. 교환 프레임(명령 2→1) 직후의 다음 프레임에서는 명령 1→0 정리가 같은 위치(0x668f8..0x66904)를 지나가는데, MiniGame_KeyProc 0x68318..0x6832c 는 held가 -1이면 명령 값을 확인하지 않고 OK 키로 cursor를 held에 기록한다. 따라서 교환 직후 프레임에 OK를 누르면 방금 선택한 타일이 같은 프레임의 명령 1 정리에서 즉시 -1로 지워지고, 선택 강조도 남지 않아 플레이어가 다시 선택해야 한다. | KeyProc은 명령 정리(복구) 중인 프레임에서도 선택 입력을 받아들이지만 Render의 정리 코드가 그 입력을 조건 없이 지우므로 입력이 소실된다. 명령 1 프레임에서 선택을 거부하거나 정리 시 held를 보존했어야 하는 의도치 않은 입력 손실이다. | patched: ROP2-B13 보정 / strict-original: 원본 재현 | 교환 직후 명령 1 정리 프레임에서 새로 선택된 held를 지우지 않고 유지하거나, 정리가 끝날 때까지 선택 입력을 보류한다. | `Approved (ROP2-B13)` |
| S14-02 | 퍼즐 미니게임 내부 격자 경계 터치 시 이전 타일이 선택됨 | 34x34 크기의 타일들이 pitch 34로 배치되어 있을 때, MainFrame_isPointInZone(@0x5ba4c)이 네 모서리를 모두 포함(inclusive)하여 검사하므로 x=86, y=117과 같은 내부 경계 픽셀에서 타일 1 대신 이전 타일 0이 먼저 히트되어 선택됨. | 타일의 너비와 높이가 34인데 pitch도 34이면서 검사 영역이 x <= x0 + w, y <= y0 + h로 inclusive 판정을 하여 인접 타일 간 경계 1픽셀이 중복됨. 행우선 탐색에서 앞선 타일이 우선 선택됨. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 경계 픽셀 중복이 없도록 너비/높이를 33으로 하거나 x < x0 + 34, y < y0 + 34와 같이 exclusive로 판정. | `Approved (ROP2-B23)` |
| S14-03 (3차) | 밸런스 미니게임 성공 판정이 오른쪽 빨간 트랙의 첫 좌표를 성공으로 받는다 | MiniGame_CheckSucFail @0x641a8-0x641b8은 pos와 left+zoneWidth를 비교해 pos <= left+zoneWidth이면 movge r0,#1로 성공(1)을 반환한다. 즉 성공 구간의 오른쪽 경계 좌표 하나가 오른쪽 빨간(실패) 트랙의 첫 좌표와 겹치는데도 성공으로 판정된다. | 성공 존의 오른쪽 끝을 포함하는 <= 비교 때문에 바로 옆 실패 트랙의 첫 픽셀 좌표가 성공으로 처리된다. 경계에 커서를 정확히 맞춘 플레이어가 빨간 트랙 위에서 성공 판정을 받는 모순이 생긴다. | 원본 그대로 재현 (keep-native) | 성공 판정을 pos < left+zoneWidth(또는 실패 트랙 시작 좌표를 별도로 제외)로 바꿔 오른쪽 빨간 트랙의 첫 좌표가 실패가 되게 한다. | `keep-native` |
| S14-05 | 제한시간 1초 미만 남았을 때 타이머 미니게임이 조기 종료됨 | 남은 시간이 0ms 이하가 될 때까지 기다리지 않고 표시 초(표시용 정수 초)가 0이 되는 순간(남은 시간 < 1000ms) 0x66cb4(Balance) 및 0x65fb8(Timing)에서 즉시 판정/종료 처리함. 따라서 10초/40초/20초 제한시간 게임이 각각 9초, 39초, 19초 경과 시점에 조기 종료됨. | 남은 밀리초 단위가 완전히 소진(remaining <= 0)되었는지 검사해야 하는데, UI 표시용 초 단위 정수(secs)가 0인지(secs == 0) 검사하여 최대 999ms가 남은 상태에서 조기 종료됨. | 원본 그대로 재현 (keep-native) | 남은 시간이 0ms 이하일 때만 종료/실패 판정을 수행하고, 화면 카운트다운 표시와 만료 조건을 분리. | `keep-native` |
| S15-05 | 새 게임 시작 시 이전 런의 컬렉션 캐릭터 목록이 유지되는 현상 | 새 게임 시작 확인 시 T_MAINM[4] ('저장 데이터와 컬렉션을 모두 초기화하고 새로 시작합니다') 메시지가 표시되지만, GameData_initSwitch(0x407bc)는 _switchListUpChar(0xa145c)를 초기화하지 않으므로 이전 회차에서 만난 캐릭터 목록이 타이틀 컬렉션에 계속 표시됩니다 (프로필 항목은 정상 초기화됨). | 새 게임 확인 메시지에서 컬렉션을 모두 초기화한다고 명시하고 프로필 및 엔딩 등 다른 컬렉션 항목은 모두 초기화되지만, 캐릭터 해금 목록인 _switchListUpChar만 누락되어 이전 런의 캐릭터가 그대로 노출되므로 의도치 않은 누락 버그로 보입니다. | patched: ROP2-B15 보정 / strict-original: 원본 재현 | 새 게임 초기화(GameData_initSwitch) 시 다른 컬렉션 데이터와 함께 _switchListUpChar 배열도 초기화하도록 수정합니다. | `Approved (ROP2-B15)` |
| S15-13 | 다시 시작 확인 후 저장 완료 안내의 첫 번째 프레임 폰트 색상이 회색으로 표시되는 현상 | 다시 시작(Restart) 재확인(ResReQ)에서 '예'를 선택한 후, 첫 번째 렌더링 프레임의 '저장했습니다.' 안내 문구(T_MAINM[36])가 이전 '아니오' 버튼의 비선택 색상인 #4c4c4c(0x74bfc)를 상속하여 회색으로 표시되고, OK 버튼 렌더링(0x74d2c)에서 흰색으로 설정된 이후 다음 프레임부터 흰색(#ffffff)으로 정상 표시됩니다. | ResReQ_Render의 state 1 분기(0x74c54..0x74cf8)에서 안내 문구를 그리기 전에 HF_SetColor로 폰트 색상을 흰색으로 리셋하지 않아 직전 프레임의 마지막 펜 색상이 유출된 것으로 명백한 리셋 누락 버그입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | state 1 진입 시 첫 프레임에서도 안내 문구를 그리기 전에 흰색(#ffffff)으로 폰트 색상을 명시적으로 리셋합니다. | `Approved (ROP2-B21)` |
| S16-01 (2차) | 빠른 사운드 옵션 토글 시 이전 중첩 효과음 스트림의 볼륨이 갱신되지 않고 유지됨 | 옵션 사운드 행(row 0)을 효과음(snd/S_EFF_00.ogg, 약 470.2 ms) 재생 중 연속 토글하면, AudioBridge.playSound(classes.dex @0x3c480/@0x3c4c0)가 샘플당 단일 SoundClip.streamId 필드를 매 재생마다 덮어쓰고 AudioBridge.applySoundVolume(@0x3c1d4/@0x3c226)은 그 마지막 streamId 하나만 SoundPool.setVolume으로 갱신한다. 따라서 사운드 ON 상태에서 3회 연속 우측 입력(OFF/ON/OFF) 시 첫 번째 스트림은 두 번째 재생에서 고아 상태가 되어 볼륨 1로 남고 최종 게인이 [1, 0, 0]이 된다. | 동일 효과음이 중첩 재생될 때 샘플당 마지막 streamId 하나만 저장하기 때문에, 사운드를 OFF로 꺼도 이전에 시작되어 아직 재생 중인 중첩 효과음 스트림은 음소거되지 않거나 이전 음량으로 남는다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 볼륨 변경 시 각 효과음 ID의 최신 스트림만이 아니라 현재 재생 중인 모든 활성 효과음 스트림(live.sfx)의 볼륨을 함께 갱신한다. | `Approved (ROP2-B14)` |
| S16-01 (3차) | 새 BGM 핸들 로드 시 이전 재생 핸들이 덮어써져 백그라운드 전환 및 정지·해제에서도 이전 곡이 계속 재생됨 | CharMenu에서 백그라운드 복귀 후 두 번의 CheckPlayBGM을 거쳐 BGM 0 핸들 A가 재생 중인 상태에서 CLR/CLR/CLR로 메인 메뉴에 돌아오면, MenuFrame_OnMsgOpen(@0x63bbc)이 SM_loadBgSoundClip(0) -> LoadBGMSound(@0x717fc/@0x7180c)를 호출해 기존 핸들 A를 정지하지 않은 채 새 핸들 B로 _pBgmClip을 덮어쓴다. 첫 MenuFrame_Render(@0x63fac) 이전에 앱을 숨기면 MainFrame_HideNotify(@0x5c0f4) -> StopBgmSound(@0x71498-@0x714a4)가 새 핸들 B만 MC_mdaStop -> AudioBridge.stopMusic(DEX 0x3bf34-0x3bf40)에 전달하고, 브리지는 playingMusicHandle(A) != B이므로 정지 없이 -1을 반환하여 숨김 중과 복귀 직후에도 핸들 A가 계속 들린다. 같은 상태에서 FreeBGMSound(@0x7141c-@0x71428 -> AudioBridge.freeMusic DEX 0x3baa0)나 ResumeSound(@0x7127c-@0x71288 -> AudioBridge.resumeMusic DEX 0x3beb4) 역시 B만 대상으로 하므로, 새 핸들이 AudioBridge.playMusic(DEX 0x3bc0e-0x3bc3c)으로 실제 재생되기 전까지 핸들 A가 계속 재생된다. | 단일 전역 포인터 _pBgmClip을 이전 핸들을 정리하지 않고 덮어쓰기 때문에 기존 재생 핸들 A의 소유권이 유실되며, 그 결과 앱을 백그라운드로 전환(HideNotify)하거나 메뉴 이동으로 BGM을 해제(res_freeBGMSound)해도 화면 뒤에서 이전 MediaPlayer 음성이 멈추지 않고 누수된다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 새 BGM 클립을 로드해 _pBgmClip을 교체하거나 앱 숨김(suspend)·정지/해제(releaseBgm/reloadBgm)를 수행할 때, 핸들 일치 여부와 무관하게 현재 재생 중인 이전 BGM 플레이어도 함께 정지·해제하여 백그라운드 전환 시 소리가 남지 않게 한다. | `Approved (ROP2-B14)` |
| S16-02 (2차) | 게임 중 BGM을 끄고 메인메뉴로 나온 뒤 타이틀 설정에서 BGM을 켜고 CLR로 닫으면 이전 방 BGM이 메인메뉴에서 재생됨 | 트랙 n(!=0)이 로드된 방에서 설정을 열어 배경음을 OFF로 끈 뒤 메인메뉴로 복귀하면, LoadBGMSound(@0x717d0)가 _isOnOffBg==0 동안 조기 반환하므로 _iBgIdx는 여전히 n으로 남는다. 이후 타이틀 설정 진입 시 OptMenu_OnMsgOpen(@0x46dc0)이 _iRealBg:=n을 저장하고, 배경음을 ON으로 켠 뒤 CLR로 닫으면 OptMenu_KeyPressed(@0x47a20 -> @0x479bc)가 MenuFrame_OnMsgOpen(0)으로 트랙 0을 로드한 직후 다시 SM_loadBgSoundClip(_iRealBg)와 SM_PlayBg(1)(@0x479c8/@0x479d8)을 실행하여 메인메뉴에서 이전 방 트랙 n이 반복 재생된다. | 비게임 상태(_bInGame==0)에서 OptMenu_KeyPressed의 CLR 분기가 MenuFrame_OnMsgOpen(0) 호출 후 함수 끝으로 반환하지 않고 인게임 복귀용 _iRealBg 재로드 블록(0x479bc)으로 다시 합류하기 때문에, 메인메뉴 테마(트랙 0)가 이전에 남아 있던 인게임 트랙으로 덮어써진다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 비게임 타이틀 설정을 CLR로 닫을 때는 인게임에서 남아 있던 _iRealBg를 다시 로드하지 않고 MenuFrame_OnMsgOpen이 로드한 메인메뉴 트랙 0을 그대로 재생한다. | `Approved (ROP2-B14)` |
| S16-02 (4차) | 사운드 OFF 설정 시 살아남은 고아 BGM의 볼륨이 함께 변경되는 현상 | 환경설정의 사운드 0번 행(사운드)을 OFF로 변경하면 SM_SetVolume(0) -> SetEffectVolume(0x71338)이 호출되어 _pEffectClip[0] 및 SoundPool 효과음 음량만 0으로 갱신되고, MediaPlayer 재생 볼륨은 갱신되지 않습니다. 그 결과 이전 메뉴에서 미해제되어 살아남은 고아 BGM 플레이어가 존재하는 경우, 사운드를 OFF로 설정하더라도 고아 BGM은 기존 볼륨(100)을 유지하며 계속 재생됩니다. | 환경설정에서 사운드를 껐음에도 불구하고 이전에 누수된 고아 BGM 트랙이 음소거되지 않고 계속해서 최대 음량으로 재생되는 것은 개발자의 의도와 다른 오디오 상태 잔류 버그입니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 사운드 OFF 시 live.bgmEl의 볼륨도 0으로 음소거하거나, 메뉴 전환 시 이전 BGM 핸들을 확실히 정지/해제하여 고아 BGM 플레이어가 남지 않도록 합니다. | `Approved (ROP2-B14)` |
| S16-07 | 스크립트 대화 중 정지된 BGM과 동일한 트랙 재요청 시 재생되지 않는 원작 버그 | 스크립트에서 현재 재생 중인 BGM을 정지한 후 동일한 BGM 트랙을 다시 요청하면, SM_CheckReloadBg(0x71184)가 클립 해제 여부(_pBgmClip)를 확인하지 않고 캐시된 _iBgIdx만 비교하여 0을 반환하므로 재생 요청이 무시되어 계속 무음으로 남습니다. 126번 씬 F0 등에서 의도된 두 번째 BGM 6 재생 구간이 무음으로 유지됩니다. | BGM이 정지/해제되었음에도 불구하고 _iBgIdx 캐시가 리셋되지 않아, 동일한 트랙을 다시 시작하려는 정상적인 스크립트 명령이 완전히 무시되는 결함입니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | BGM을 해제(FreeBGMSound / releaseBgm)할 때 loadedBgmIdx를 -1로 무효화하거나, loadedBgmIdx 일치 검사 시 bgmClipLoaded가 참인지 함께 검사하여 클립이 해제된 상태라면 다시 로드 및 재생하도록 수정합니다. | `Approved (ROP2-B14)` |
| S16-08 | 50번 방 미니게임 복귀 시 방 무음 헤더를 건너뛰지 않고 적용하여 BGM이 무음으로 남는 원작 버그 | 50번 방 단어 맞추기 퍼즐(미니게임 5) 종료 후 복귀할 때 원작은 loader 4를 통해 50번 방을 다시 로드하며 Map_eventSceneInfo(0x5de70)를 호출합니다. 50번 방의 헤더 음악 바이트가 255이므로 재생 중이던 BGM 2가 즉시 정지/해제됩니다. 이후 F1의 op66(2) 요청은 stale cache 버그(S16-07)로 인해 억제되어 5프레임 페이드 및 진입 대사 구간이 무음으로 유지됩니다. | 미니게임 복귀 시 50번 방 헤더의 무음 설정(255)이 적용되어 음악이 정지된 후, F1에서 BGM 2를 다시 재생하려 하지만 원작의 _iBgIdx 캐시 미초기화 버그 때문에 트랙 2가 재개되지 않아 의도치 않게 무음 상태가 지속됩니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 미니게임 복귀 후 재진입 시 BGM을 해제하지 않고 유지하거나, op66(2) 요청 시 캐시된 id를 무시하고 정상적으로 BGM 2를 다시 로드 및 재생하도록 수정합니다. | `Approved (ROP2-B14)` |
| S16-09 | BGM 비활성화 상태로 진행 후 BGM 활성화 시 이전의 오래된 트랙이 복원되는 원작 버그 | BGM을 OFF로 설정한 상태에서 게임을 시작하여 진행하면, 씬이나 스크립트의 BGM 요청이 변경되더라도 LoadBGMSound(0x717a0)가 _isOnOffBg == 0일 때 early return하면서 _iBgIdx를 갱신하지 않아 타이틀 트랙인 0번으로 유지됩니다. 이후 임의의 방(예: 헤더 음악 2번인 5번 씬)에서 옵션 메뉴를 열어 BGM을 ON으로 켜고 CLR로 나가면, 현재 방 트랙(2번)이 아니라 오래된 타이틀 트랙 0번이 로드 및 재생됩니다. | BGM이 꺼져 있는 동안 새로운 맵/스크립트 요청(_iBgmIdx)이 들어와도 _iBgIdx가 갱신되지 않고, 옵션 메뉴가 종료될 때 _iBgmIdx나 현재 씬의 기본 음악이 아닌 과거에 성공적으로 로드되었던 _iRealBg(_iBgIdx)를 복원하기 때문에 발생하는 결함입니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | BGM 활성화 시 또는 옵션 종료 시 _iRealBg(마지막 성공 로드 트랙) 대신 현재 스크립트/씬이 요청한 최신 트랙(_iBgmIdx / requestedBgmIdx)을 복원하도록 수정합니다. | `Approved (ROP2-B14)` |
| S16-10 | 타이밍 미니게임에서 마지막 순간 성공 시 동일 프레임에 결과 효과음이 두 번 재생되는 원작 버그 | 타이밍 미니게임(슬롯 4/8)에서 마지막 입력이 남은 초가 0초가 되는 프레임에 정착하여 성공할 경우, createNum(0x665d0)이 성공 팝업(SetPop(1))을 호출한 뒤 동일 프레임에서 무조건 호출되는 drawTimer(0x66354)가 표시 초 0초를 감지하여 실패 팝업(SetPop(2))을 연속으로 호출합니다. MiniGame_SetPop은 이전과 다른 팝업 ID인 경우 효과음(S_EFF_00)을 요청하므로, 한 프레임에 두 번의 효과음이 중복 요청되어 재생됩니다. | 한 프레임 내에서 성공 판정이 확정되었음에도 불구하고 이후 타이머 렌더링 단계에서 타임아웃 검사를 생략하지 않고 팝업을 덮어씀으로써, 성공 팝업 효과음과 실패 팝업 효과음이 겹쳐서 재생되는 결함입니다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 프레임당 결과를 한 번만 판정하여, 성공 팝업(SetPop(1))이 이미 발동된 상태라면 drawTimer의 secs === 0에 의한 실패 팝업(SetPop(2)) 호출을 억제하고 단일 효과음만 요청하도록 수정합니다. | `Approved (ROP2-B23)` |
| S16-11 | 동일 효과음 중복 재생 시 원작이 이전 스트림의 볼륨 제어권을 잃어 음소거 후에도 재생되는 원작 버그 | 동일한 효과음 샘플을 빠르게 연속 재생할 경우, AudioBridge.playSound(DEX 0x3c480)에서 SoundPool.play가 반환한 새로운 스트림 ID를 SoundClip.streamId에 덮어씁니다(0x3c4c0). 이후 AudioBridge.applySoundVolume(0x3c1d4)은 SoundClip당 마지막으로 기록된 단일 streamId만 읽어 볼륨을 조절하므로, 마스터 볼륨을 OFF(음소거)로 변경하더라도 이전에 시작된 오래된 스트림은 볼륨 변경 없이 원래 게인 그대로 끝까지 재생됩니다. | 동일 샘플의 다중 인스턴스가 동시 재생될 때 모든 활성 스트림 ID를 보관하지 않고 마지막 스트림 ID만 단일 필드에 덮어써서 이전 스트림에 대한 볼륨 조절 능력을 상실하는 결함입니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 샘플별로 모든 활성 스트림 ID 목록을 보관하고, 볼륨 갱신(applySoundVolume) 또는 음소거 시 재생 중인 모든 복사본의 볼륨을 함께 갱신하도록 수정합니다. | `Approved (ROP2-B14)` |
| S16-12 | 무음 경로 선택지나 인게임 메뉴에서 앱 복귀 시 캐시된 타이틀 BGM이 재시작되는 원작 버그 | 엔딩 26을 획득한 후 새 게임을 시작하여 0번 씬 F31의 무음 분기(op66 255)에서 앱을 백그라운드로 전환했다가 복귀하면, 인게임 표시 콜백(MainFrame_GameShowNotifySM 0x5bfe8 / GameFrame_ShowNotify 0x43138)이 _bInGame != 0일 때 무조건 SM_PlayBg(1)을 호출합니다. PlayBgmSound는 클립이 NULL이어도 캐시된 _iBgIdx(타이틀 BGM 0)로 재생 상태를 무조건 무장(_bBgmPlaying = 1, _currentBgmClipIdx = 0, _currentEffClipIdx = 1)시키며, 이후 주기적인 CheckAndPlayBGM 워치독 검사 2회를 거쳐 스크립트가 의도한 무음을 무시하고 타이틀 BGM 0을 루프로 다시 로드 및 재생합니다. 단, 옵션 메뉴(OptMenu_OnMsgOpen 0x46dc4)는 BGM을 해제한 후 MainFrame_Null(0x5b884)을 등록하므로 앱 복귀 시 무음을 유지합니다. | 스크립트가 op66(255)로 명시적으로 무음을 요청하여 BGM 클립을 해제했음에도 불구하고, 인게임 앱 복귀 콜백(EventMgr, GameMenu, GameFrame, MiniGame)이 클립 존재 여부나 무음 요청 상태를 확인하지 않고 과거의 타이틀 BGM 캐시를 강제로 재무장하여 의도치 않은 음악이 재생되는 결함입니다. 옵션 메뉴 등 MainFrame_Null을 등록하는 화면은 원작에서도 재무장되지 않고 무음으로 유지됩니다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | 인게임 복귀 시 클립이 해제된 상태이거나 스크립트에 의해 무음이 설정된 경우 SM_PlayBg(1) 호출을 생략하거나, PlayBgmSound에서 NULL 클립일 때 재생 플래그를 무장하지 않도록 수정합니다. | `Approved (ROP2-B14)` |
| S16-V01 (2차) | 비게임 컬렉션의 캐릭터 파일(CharMenu) 화면에서 백그라운드 전환 후 복귀하면 무음이어야 할 컬렉션에서 메인메뉴 BGM이 재생됨 | 메인메뉴에서 시작 메뉴로 진입할 때 MenuFrame_selectMainMenu(@0x6389c/@0x638ac)가 res_freeBGMSound로 _pBgmClip을 해제하지만 _iBgIdx는 0(메인메뉴 테마)으로 남는다. 다른 비게임 컬렉션 화면들은 _bInGame!=0 조건이 있는 MainFrame_GameShowNotifySM(@0x5bfe8) 또는 MainFrame_Null(@0x5b884)을 등록해 복귀 시 무음을 유지하지만, CharMenu_OnMsgOpen(@0x2fabc/@0x2fb18)만은 _bInGame 검사가 없는 MainFrame_ShowNotifySM(@0x5c014)을 등록한다. 따라서 캐릭터 파일 목록에서 앱을 백그라운드로 보냈다 복귀하면 SM_PlayBg(1)이 NULL 클립에 대해 _bBgmPlaying=1, _currentBgmClipIdx=0을 무장시키고 이후 두 번의 timerCB(@0x68c60 -> CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c)에서 S_BG_00을 다시 로드해 반복 재생한다. | 동일한 비게임 컬렉션 하위 메뉴들(KeywordMenu, KeywordDscMenu, CharInfoMenu, CharDscMenu)은 모두 _bInGame 게이트가 있는 MainFrame_GameShowNotifySM을 사용하는데 CharMenu_OnMsgOpen 하나만 게이트 없는 MainFrame_ShowNotifySM을 등록하여, 캐릭터 파일 목록에서만 백그라운드 복귀 시 의도치 않게 메인메뉴 BGM이 켜진다. | patched: ROP2-B14 보정 / strict-original: 원본 재현 | CharMenu도 다른 컬렉션 메뉴들과 동일하게 _bInGame!=0일 때만 ShowNotify에서 BGM을 재무장하도록 게이트를 적용하여 비게임 컬렉션 복귀 시 무음을 유지한다. | `Approved (ROP2-B14)` |
| S17-02 (2차) | 게임오버 저장중(saveStep 2) 프레임에 입력된 터치가 완료(saveStep 1) 전환 직후 같은 렌더 말미에서 확인 입력으로 소비됨 | 게임오버 엔딩 저장 모달에서 QuikSave_OnMsgOpen(0x45b08, 0x45b9c)이 MainFrame_setTouchPoint(0x5be18)를 등록하므로 '저장중'(saveStep == 2) 동안 들어온 터치가 _tPoint에 래치된다. 다음 프레임의 QuikSave_Render(0x465e4)는 렌더 선두에서 SysMenu_ProcessSave(0x465f0)를 먼저 실행해 saveStep을 1('콜렉션 저장완료')로 전환하고 완료 팝업을 그린 뒤, 같은 프레임 말미(0x46654)에서 MainFrame_isTouchState -> QuikSave_checkTouchPoint(0x45a78) -> QuikSave_KeyPressed(0x45a8c)를 호출해 방금 전환된 완료 팝업을 즉시 닫아버린다. | 키보드 입력은 저장중(saveStep == 2)일 때 즉시 무시되는 반면, 터치 입력은 렌더 말미에서 상태 전환 이후에 검사되기 때문에 저장중 화면을 탭했을 뿐인데 '콜렉션 저장완료' 팝업이 한 프레임만 스쳐 지나가고 곧바로 닫힌다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | 저장중(saveStep != 1) 상태에서 래치된 터치는 완료 전환 프레임에서 소비하더라도 완료 확인으로 처리하지 않고 무시하여, 사용자가 '콜렉션 저장완료' 화면을 본 뒤 다시 탭하거나 키를 눌러 닫게 한다. | `Approved (ROP2-B19)` |
| S17-04 (3차) | 콜렉션 저장 완료 팝업을 닫은 프레임이 유효하지 않은 텍스트 뱅크를 그린다 | 저장 중 프레임에 눌린 터치는 SysMenu_ProcessSave 2→1 이후 QuikSave_KeyPressed @0x45ae0에서 소비되어 MenuFrame_closePopupList @0x6148c로 _popMsg를 bank/id -1, gate 0으로 닫는다. 그러나 같은 QuikSave_Render의 래퍼(0x46648/0x46650)는 그 프레임을 계속 그리며 MenuFrame_drawPopupOnlyMsg @0x62f58이 Text_getText(-1,-1) @0x75c48을 검사 없이 호출한다. 이 조회는 _iIDTextArray 앞 워드를 읽어 게스트 0x464c를 돌려주고, 그 바이트는 cb 03 00 00이다. HF_DrawTextAnchorH2 @0x5584c는 cb03을 CP949 리드/트레일로 계산해 HIT 인덱스 2380(바이트 오프셋 4760)을 읽는데, t/HIT는 4700바이트뿐이라 60바이트 넘어선 _itemMenu+8(ItemMenu_extern_init 후 0)을 읽는다. 그 결과 j=0이 되어 HFK 컴포넌트 셀 0(22바이트 전부 0)이 선택되고, 래퍼는 배너만 그리고 글리프 픽셀은 0개 그린다. | 팝업을 닫은 뒤에도 같은 프레임의 래퍼가 다시 그려지면서, 유효한 완료 문구(t/T_SYS 19) 대신 음수 뱅크 인덱스로 메모리 밖 HIT 항목을 읽는다. 플레이어는 '콜렉션 저장완료' 문구 없이 빈 배너만 보게 되므로 원래 게임의 의도하지 않은 동작으로 보인다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | 닫기 전에 마지막 유효 완료 문구를 스냅샷으로 보관해 그 프레임에 그리거나, 닫힌 팝업에서는 메시지 그리기를 생략하고, 텍스트 뱅크 인덱스가 음수이면 조회를 거부해야 한다. | `Approved (ROP2-B19)` |
| S17-05 (2차) | 엔딩 스크립트 op70 콜렉션 저장 팝업이 키 확인을 기다리지 않고 op24 메인 메뉴 복귀로 1프레임 만에 자동 종료됨 | 엔딩 스크립트의 op70(EventMgr_setSwitch @0x3a964 -> QuikSave_OnMsgOpen(1) @0x45b08)은 완료 확인 핸들러 QuikSave_KeyPressed(0x45a8c)를 갖춘 콜렉션 저장 모달을 열지만, 뒤이은 op24 꼬리 처리에서 EventMgr_tickEvent(0x3fabc-0x3fad0)가 _saveStep이나 키 확인 여부를 전혀 검사하지 않고 곧바로 LoadFrame_setLoadWhat(5)(0x5b598)를 설치한다. 그 결과 '콜렉션 저장완료' 화면이 단 한 프레임 그려진 뒤 사용자 확인 없이 메인 메뉴로 복귀한다. | QuikSave_KeyPressed(0x45a8c)에는 완료된 콜렉션 저장(_saveStep == 1)에서 키/터치 확인을 받아 다음 상태로 넘기는 분기가 구현되어 있음에도, EventMgr_tickEvent의 op24 복귀 분기가 모달 활성 여부를 확인하지 않아 완료 안내 팝업이 사실상 무시된다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | op70 콜렉션 저장이 완료(rop2CollSaveStep === 1)된 뒤 사용자가 키 또는 터치로 확인(QuikSave_KeyPressed)할 때까지 loadWhat-5 메인 메뉴 복귀를 보류한다. | `Approved (ROP2-B19)` |
| S18-01 (4차) | Continue와 방 이동이 부호 있는 플레이타임·랭크 워드를 하한 없이 그대로 유지해, 벽시계 롤백으로 생긴 음수 누적값이 저장 후에도 살아남는다 | 벽시계가 뒤로 가면서 PlaytimePause @0x42fe8-@0x42ff8에 쌓인 음수 플레이타임(예: -51)은 저장 기록(+0x1ea)뿐 아니라 Continue 이후에도 그대로 유지된다. GameData_LoadGame @0x42834는 UM_ByteToInt64(@0x42844/@0x4286c)로 읽은 부호 있는 play/rank 워드를 부호 검사나 하한 없이 strd @0x42858(_lPlayTime)/@0x4287c(_lRankTime)로 설치하고, GameFrame_PlaytimeStart @0x43008은 현재 시각을 앵커(@0x43018)에 다시 찍을 뿐 두 누적값을 건드리지 않는다. 따라서 재개 후 시간은 음수 누적값 위에서 다시 쌓인다. | 단조가 아닌 벽시계 기반 누적에 하한이 없어, 시스템 시계 보정만으로 플레이타임과 랭크 기록이 0 아래로 내려가고 그 음수가 저장·불러오기·방 이동을 모두 통과해 랭크 슬롯까지 오염되므로 의도된 동작으로 보기 어렵다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 단조 시계를 사용하거나, 로드·방 이동 시 음수 누적값을 0으로 올림하면 벽시계 롤백이 저장·랭크·Continue에 남지 않는다(-51 대신 0 유지). | `Approved (ROP2-B24)` |
| S18-03 (4차) | 오버듀 타이머 HUD 그리기 시 음수 스프라이트 열이 이전 행 끝의 콜론 픽셀로 래핑됨 | 만료 초과(-1000ms) 프레임에서 챕터 타이머가 꺼지기 전에 부호 있는 -1 초 일의 자리 열(srcX=-9)을 그립니다. 원본의 4비트 패킹 행 주소 지정 방식(GM_DrawImageMirrorClip565 @0x51c58..0x5231c)에 따라 음수 열 인덱스는 이전 행의 마지막 바이트(스트라이드 50바이트의 바이트 45~49, x=91~98 콜론 영역)를 참조하여 y=34, 35, 40, 41, x=118, 119 위치에 8개의 0xd000 픽셀을 결정론적으로 그립니다. | 남은 시간이 음수일 때 0으로 클램핑하지 않고 signed idiv 결과를 그대로 스프라이트 시트의 인덱스로 사용하여, 스프라이트 이미지의 음수 x 좌표를 참조하는 메모리 래핑 및 의도치 않은 이전 행 그래픽이 화면에 출력됩니다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | GameFrame_drawTimer에서 자릿수를 계산하기 전에 남은 시간을 0으로 클램핑하여 음수 스프라이트 열이 발생하지 않도록 수정합니다. | `Approved (ROP2-B24)` |
| S18-04 | EventMgr와 사운드 전용 메뉴 소유자는 앱 숨김 동안 물려받은 실행 중 시계를 멈추지 않는다 | EventMgr_OnMsgEvent(0x39b9c)는 MainFrame 요소 콜백으로 MainFrame_GameHideNotifySM(0x5c01c)/GameShowNotifySM(0x5bfe8)을 설치하는데, 이 둘은 조건부 사운드 정지/재생만 하고 타이머를 건드리지 않는다. 그래서 EventMgr가 소유한 대사/선택/크레딧/게임오버 화면에서 앱을 숨기면 프레임 콜백만 멈추고 STimer, 챕터 타이머, 플레이타임은 계속 흐른다. 15초 선택지를 20초 숨겼다 돌아오면 첫 렌더에서 곧바로 시간 초과가 된다. QuickMenu_OnMsgOpen(0x7090c)도 같은 사운드 전용 콜백을 설치하고, QuickMenu의 '3' 진입은 챕터 타이머만 일시정지(0x44fbc)하므로 플레이타임은 계속 흐른다. 선택지 위에서 EventMgr_KeyPressed(0x3d44c)로 연 노트북도 STimer와 챕터만 멈추고 플레이타임은 그대로 둔다. | 숨김 동안 사용자는 화면을 볼 수도 입력할 수도 없는데 선택지 제한 시간이 계속 줄어 복귀 즉시 실패하는 것은 의도된 규칙으로 보기 어렵다. 모든 활성 시계를 멈추는 것이 자연스러운 라이프사이클 처리이며, 사운드만 멈추는 콜백을 공용으로 쓴 것이 원인으로 보인다. | patched: ROP2-B07 보정 / strict-original: 원본 재현 | EventMgr와 QuickMenu/선택지 기원 메뉴의 hide/show 콜백도 활성화된 모든 시계(선택 카운트다운, 플레이타임, 실행 중 챕터 타이머)를 일시정지/재개해야 한다. | `Approved (ROP2-B07)` |
| S18-04 (4차) | 앱 숨김 상태에서 시스템 시계가 뒤로 롤백될 경우 경과 시간이 감소함 | 안드로이드 게스트 currentTime(@0x79b6c)은 ftime을 호출하여 wall-clock 시간을 반환합니다. 앱이 백그라운드로 전환(GameFrame_HideNotify @0x43158)된 후 포그라운드로 복귀(GameFrame_ShowNotify @0x43138)할 때 또는 drawSTimer/getCurRemainTime 계산 시 부호 있는 뺄셈(subs @0x3d7b4, subs @0x430a4, subs @0x4307c)을 수행하므로, 시스템 시계가 과거로 수정(롤백)된 경우 음수 시간차가 발생하여 선택지 경과 시간, 챕터 경과 시간 또는 플레이타임 경과 시간을 줄이게 됩니다. | 모노토닉 클록(CLOCK_MONOTONIC) 대신 시스템 벽시계(ftime)를 사용하고 경과 시간 계산 시 음수 방지 클램핑 없이 부호 있는 정수 연산을 그대로 적용하여, 시스템 시간 수정 시 타이머가 거꾸로 흐르거나 시간이 줄어드는 현상이 발생합니다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 벽시계 시간차(dt)가 음수인 경우 0으로 클램핑하여 시간이 거꾸로 흐르지 않도록 보호합니다. | `Approved (ROP2-B24)` |
| S18-07 (3차) | 프레임 도중 시스템 시계가 뒤로 가면 프레임 타이머가 늦게 풀린다 | MyTimer_setTimerAfterPaint @0x68b64는 0x68b6c에서 after-paint 비용을 위해 시계를 다시 읽고, 0x68b84-0x68b94에서 프레임 시작 시각과의 차이를 signed 64-bit subs/sbc로 계산한다. 그 결과 delay = period - (after - frameStart)이며, after < frameStart인 시계 역행에서는 음수 경과가 그대로 더해져 delay가 period보다 커진다. 10 ms 하한(@0x68bc8/0x68bd0)은 이 signed delay에만 적용된다. 새 마감은 MC_knlSetTimer @0x79bb4의 두 번째 시계 읽기 + delay로 잡힌다. | 시계가 뒤로 조정되는 것은 외부 환경 변화인데, signed 뺄셈 결과를 그대로 쓰면 프레임 간격이 period + 역행 폭만큼 늘어나 게임이 잠시 멈춘 것처럼 보인다. 경과 시간을 0으로 클램프하는 것이 일반적인 프레임 타이머의 의도로 보인다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | after-paint 경과를 0 이상으로 클램프해 시계 역행 시에도 다음 프레임을 정상 period로 예약한다. | `Approved (ROP2-B24)` |
| S18-09 | 시간제한 미니게임의 카운트다운이 앱이 백그라운드로 간 동안에도 계속 흘러 복귀 즉시 실패한다 | MiniGame_SetElementFunc(0x67d40)는 MainFrame 요소 콜백으로 GameFrame_HideNotify(0x43158)/ShowNotify(0x43138)를 설치한다. HideNotify는 소리를 멈추고 GameFrame의 플레이타임/챕터 타이머만 일시정지하며(0x43164, 0x43170) MiniGame_TimerPause(0x64ccc)는 호출하지 않는다. 따라서 슬롯 4/6/8/9의 시간제한 미니게임 PLAY 중에는 백그라운드에서도 ctx 시작 시각(+0x48)이 그대로라 복귀 후 첫 drawTimer(0x660b8/0x660dc)가 남은 시간을 실제 경과 시간으로 계산해 곧바로 실패/결과 판정으로 간다. 인트로/결과 팝업 구간은 이미 일시정지되어 있어 시간을 잃지 않는다. | 사용자가 화면을 볼 수 없는 동안 제한 시간이 계속 소모되어, 복귀하는 순간 이미 실패한 상태가 되는 것은 의도된 게임 규칙으로 보기 어렵다. 다른 모든 게임 클록은 HideNotify에서 멈추는데 미니게임 ctx 타이머만 빠져 있어 라이프사이클 처리 누락으로 보인다. | patched: ROP2-B08 보정 / strict-original: 원본 재현 | 백그라운드 전환 시 MiniGame_TimerPause(1)로 ctx 카운트다운을 멈추고, 복귀 시 MiniGame_TimerPause(0)로 재개해 숨은 시간을 차감하지 않는다. | `Approved (ROP2-B08)` |
| S18-13 | 방향키를 누른 채 이동할 때 두 번의 시계 읽기가 500ms 경계를 사이에 두면 그 프레임의 이동이 사라진다 | Cursor_moveAndCheck는 이동 전에 현재 시각을 한 번 읽어 500ms 이하이면 느린 이동(6px) 경로로 간다. 그 경로에서 시각을 다시 한 번 읽는데(위쪽 0x32068, 나머지 방향 0x31fc8/0x32018/0x320b8), 두 번째 읽기에서 경과가 500ms를 넘으면 0x3208c가 0x31ed0으로 분기해 이동 함수(Cursor_moveY 등)를 호출하지 않고 반환한다. 즉 같은 프레임의 두 시계 읽기가 1500/1501처럼 500ms 경계를 걸치면 그 프레임은 0px 이동하고, 다음 프레임에 9px 고속 이동으로 넘어간다. | 첫 번째 읽기에서 이미 500ms 이하로 판정했는데 같은 프레임의 두 번째 읽기에서 다시 경계를 검사해 이동을 통째로 버리는 것은 의도된 규칙으로 보기 어렵다. 시계를 한 번만 읽고 6px 또는 9px 중 하나를 일관되게 고르면 경계에서 0px 프레임이 생기지 않는다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 시각을 한 번만 샘플링해 500ms 이하이면 6px, 초과이면 9px을 일관되게 적용한다. 경계를 걸친 프레임에도 6px 이동이 남는다. | `Approved (ROP2-B17)` |
| S18-17 | 라디오가 없는 기기에서도 네트워크 시도가 즉시 실패하지 않고 5FPS 연결 화면으로 60초를 기다린 뒤에야 재시도 화면이 뜬다 | Network_Connect(0x69fcc)는 MyTimer_setFrameRateNet(0x68b58)으로 5FPS(200ms)를 걸고 ChangeNetState(2) 후 시도 시작 시각을 저장한다(0x6a090/0x6a0d4). 배포된 ARM64 브리지의 isNetworkAvailable은 실제 라디오가 없어 0을 돌려주고 MC_netConnect(0x7a048)는 이를 -1로 매핑하는데, 100ms 연결 콜백 _midas_funcLibConnectTimerCB(0x2cf60)는 -10만 처리하고 -1은 무시한다(0x2cf88). 그래서 시도는 계속 pending으로 남고, Network_CheckConnTime(0x6978c)이 경과를 unsigned로 비교해 60000ms를 엄격히 초과할 때만(0x69808-0x69814 BLS) Network_Error(0x6941c)로 state1(랭킹)/23(SMS)이 된다. 타임아웃이 일어난 그 렌더도 연결 화면(NetMenu_Render 0x6b9e0의 0x6c2a4 분기)을 계속 그리고, 다음 프레임에 실패 팝업이 뜬다. Hide 시에는 NetMenu_HideNotify(0x6aae8)가 진행 중인 시도를 즉시 에러로 바꾼다. 재시도는 이전 시도의 SPR_CONN 셀을 유지한다(ChangeNetState는 +0x40을 리셋하지 않음). SMS 동의는 Network_SMS_Con_Agree(0x6a18c)에서 두 인자 모두 Connect(0,0)→state24(연결 중)로 들어간 뒤 60초 후 state23이 된다. | 라디오가 없어 즉시 실패(-1)를 돌려줬는데도 콜백이 그 값을 무시해 사용자가 60초 동안 아무 정보 없는 연결 화면을 보게 된다. -10만 처리하는 콜백의 분기 누락으로 보이며, 정상적인 오류 전파라면 즉시 재시도/실패 화면을 보여야 한다. | 원본 그대로 재현 (keep-native) | 연결 콜백이 모든 음수 결과(적어도 -1)를 즉시 오류로 전파해 Network_Error를 호출하고, 연결 화면 대신 곧바로 재시도/실패 팝업을 보여준다. SMS 동의도 즉시 state23으로 간다. 5FPS/60초 대기는 사라진다. | `keep-native` |
| S18-18 | 시스템 시계가 뒤로 보정되면 원본 프레임 타이머가 그만큼 멈춘다 | MIDASKernelManager::currentTime(0x80a14)은 ftime(0x1d89c)을 읽어 초*1000+밀리초로 시간을 만든다. 배포된 ARM64 브리지의 ftime 구현(0x1bc080)은 chrono::system_clock::now(GOT 0x3b1f48)를 쓰므로 단조 시계가 아니다. MC_knlSetTimer(0x79b7c)는 0x79bb4에서 현재 시각을 샘플링해 절대 만기(now+duration)를 저장하고, timerLoop(0x80a48)는 unsigned(now+10) > due일 때만 콜백을 디스패치한다. 그래서 100000에 52ms로 예약된 타이머는 시스템 시계가 1초 뒤로 보정되면 실제 시각이 100043에 도달할 때까지 실행되지 않고, 그동안 게임은 프레임 처리/렌더를 멈춘다. | 타이머 스케줄링에 단조 시계가 아니라 시스템 벽시계를 사용해, 네트워크 시간 보정 같은 정상적인 시각 조정이 게임을 일시적으로 멈추게 한다. 의도된 게임 규칙이라기보다 호스트 시계 사용의 부작용이다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 프레임 타이머 스케줄링에 monotonic 시계(예: performance.now)를 사용해 뒤로 가는 시스템 시계 보정의 영향을 받지 않게 한다. | `Approved (ROP2-B24)` |
| S18-V02 | 카운트다운이 만료된 뒤 첫 렌더에서 초의 일의 자리가 음수 스프라이트 열(-9)을 골라 마지막 프레임이 깨진다 | GameFrame_drawTimer의 시/분/초 분해는 부호 있는 나눗셈(0x451b0, 0x451e8, 0x45218 → 0x82f50 idiv)을 쓰고, 0보다 작은 값에서 0으로 클램프되는 것은 밀리초 나머지뿐이다(0x45248-0x45258). 그래서 남은 시간이 -1000ms이면 초 몫이 -1이 되고 초의 일의 자리 셀이 스프라이트 시트의 열 -9를 가리킨다. GM_CalcClipLCD(0x4a958)는 음수 sourceX를 클램프하지 않으므로 만료 직전 마지막 카운트다운 프레임이 깨져 그려진다. -999ms까지는 초가 0이라 00:00:00으로 보인다. 음수 sourceX에서 실제로 읽히는 픽셀은 할당에 따라 달라질 수 있지만, 부호 있는 숫자와 음수 좌표 자체는 바이너리가 고정한다. | 매 프레임 0으로 클램프되는 밀리초 나머지와 달리 초/분은 부호 있는 나눗셈 결과를 그대로 스프라이트 셀로 쓰기 때문에, 만료 후 첫 렌더에서만 음수 열을 읽는다. 시계가 0을 지난 뒤에도 숫자를 그리려는 의도된 표현으로 보기 어렵고, 음수 인덱스로 버퍼 밖을 읽는 전형적인 경계 처리 누락이다. | patched: ROP2-B24 보정 / strict-original: 원본 재현 | 남은 시간을 숫자로 분해하기 전에 0 이상으로 클램프하거나, 만료된 타이머는 아예 그리지 않아 마지막 프레임이 깨지지 않게 한다. | `Approved (ROP2-B24)` |
| S19-03 (3차) | 옵션 메뉴 재진입 시 미그려진 상태에서 직전 전역 HF 펜 색상이 유지된다 | 옵션 메뉴에서 다른 화면(예: 미니맵 1층 또는 옵션 0번 항목)이 그려진 후, 타이머 렌더링 없이 즉시 옵션 메뉴로 이동하여 UP/OK를 누르면 NetMenu_Render 상태 4가 HF_SetColor 없이 HF_DrawTextAnchorH2 @0x6ac4c를 호출해 직전 화면이 남긴 전역 _fontColor 펜(미니맵 1층의 경우 0x3226/#374430, 옵션 0번 항목의 경우 0x4a69/#4c4c4c)으로 데이터 관리 본문을 그린다. 반면 오버뷰에서 처음 옵션으로 진입하여 즉시 UP/OK를 누르면 이전 오버뷰/게임프레임이 남긴 흰색(0xffff/#ffffff) 펜이 유지된다. | NetMenu 상태 4 진입 시 자체 텍스트 색상을 HF_SetColor로 설정하지 않고 이전 렌더러가 남긴 전역 폰트 펜 색상을 그대로 상속받아 그리기 때문에, 직전 렌더링 경로에 따라 본문 색상이 흰색, 회색 또는 미니맵 층 라벨 색상 등으로 달라진다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_OnStateMsgOpen 또는 NetMenu_Render 상태 4 진입 시 HF_SetColor(0xffffff)를 명시적으로 호출해 일관되게 흰색 텍스트를 그리도록 한다. | `Approved (ROP2-B21)` |
| S19-11 | 가스실 NPC의 colX=-1 충돌체가 남아 뒤쪽 환풍구를 막는 원본 버그 | 장면9 NPC4를 EventMgr_setObjScript(33,[3,4,3,1])로 action3으로 바꾸면 SPR_NO_10의 현재 action 충돌체가 (-1,-69,24,50)로 남는다. Objects_getEvtObjCol kind3(0x6d518)는 SP_getColX/Y/W/H(0x719e0-0x71a1c)를 센티널 검사 없이 그대로 돌려주고, Cursor_checkObject(0x309d0)는 이 사각형을 포함 경계로 검사한다. 그래서 커서가 월드 (103,172)에 있으면 이 NPC의 -999 이벤트가 걸려 뒤쪽 환풍구 zone(event4)을 선택할 수 없다. | colX=-1은 원래 '충돌 없음'을 뜻하는 센티널인데, 마지막 셀이 colX만 -1로 덮어쓰고 colY/W/H는 이전 셀 값이 남는다. 그 결과 화면에 보이지 않는 유령 충돌체가 정상 핫스팟을 가로막는다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | colX=-1이면 colY/W/H까지 함께 무효화해 충돌체를 없애야 한다. | `Approved (ROP2-B17)` |
| S21-06 (4차) | 월드 퀵세이브 팝업이 전역 HFont 펜을 흰색으로 남김 | 월드 퀵세이브 팝업(저장중/저장완료) 렌더링 시 MenuFrame_drawPopupOnlyMsg(0x62f58)를 호출하며, 이 함수는 HF_SetColor(0x52c50)를 호출하여 전역 HFont 펜을 0x00ffffff(흰색)로 설정합니다. 이후 메뉴의 옵션 등 다른 소유자가 명시적으로 글자 색상을 지정하지 않고 텍스트를 출력할 경우(예: NetMenu_drawBox) 이전에 남겨진 흰색 펜이 그대로 상속되어 적용됩니다. | 퀵세이브 팝업에서 사용한 글자 색상이 이후 무관한 다른 메뉴 화면(네트워크/SMS 등)의 본문 글자 색상에 의도치 않게 영향을 미치는 원작의 전역 폰트 상태 오염 버그입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_drawBox 등 각 화면 및 메뉴에서 본문 텍스트를 그리기 전에 명시적으로 필요한 색상으로 HF_SetColor를 호출하여 독립적인 색상을 설정해야 합니다. | `Approved (ROP2-B21)` |
| S21-08 (4차) | 입수 팝업이 공유 HFont 펜을 흰색으로 남김 | 모든 아이템/캐릭터/키워드/프로필 입수 팝업(EventMgr_drawEvtPopup 0x39f58)은 팝업 메시지를 출력하기 전 0x3a068-0x3a06c에서 HF_SetColor(0x52c50)를 호출하여 전역 HFont 펜을 0x00ffffff(흰색)로 설정합니다. 이후 뒤따르는 화살표 스프라이트 출력은 폰트 색상을 변경하지 않으므로 전역 펜이 흰색으로 유지됩니다. 이후 옵션 메뉴 진입 후 옵션 본문이 렌더링되기 전에 네트워크 메뉴로 전환될 경우, NetMenu_drawBox(0x6abb8)의 0x6ac4c는 색상 지정 없이 텍스트를 출력하므로 이전에 남겨진 흰색 펜을 상속받아 첫 본문이 흰색으로 그려집니다. | 입수 팝업에서 사용한 흰색 폰트 색상이 전역 HFont 상태에 남아, 이후 명시적인 색상 설정을 생략한 다른 UI 화면(네트워크 메뉴 등)의 텍스트 색상에 의도치 않게 전파되는 원작의 상태 누수 버그입니다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | 각 UI 화면 및 메뉴(NetMenu_drawBox 등)에서 텍스트를 출력하기 전에 항상 명시적으로 필요한 색상으로 HF_SetColor를 호출하여 독립적인 색상을 보장해야 합니다. | `Approved (ROP2-B21)` |
| S21-09 (4차) | 숨김 이전 프레임이 복귀 후 생성된 빈 텍스처를 덮어씀 | 네이티브에서는 nativeLoop(0x7cdec)가 midas_mutex(0x981e0)를 획득한 상태에서 timerLoop와 updateScreen을 수행하며, nativePauseApp(0x7cf58)과 nativeResumeApp(0x7cfbc) 역시 동일한 뮤텍스를 획득하므로 프레임 처리 도중에 일시정지나 복귀가 끼어들 수 없습니다. 복귀 시 nativeResumeApp은 빈(NULL) LCD 텍스처를 생성하며, 동일 밀리초 타이머 기준 첫 복귀 루프에서는 게스트 렌더링이 실행되지 않아 화면이 빈 텍스처 상태로 유지됩니다. | 복귀 시 이전 프레임의 결과물을 유지하지 않고 빈 텍스처로 재생성하여 다음 프레임 플러시까지 순간적으로 빈 화면이 노출되는 원작의 안드로이드 텍스처 수명주기 버그입니다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 복귀 시 이전 프레임 버퍼를 다시 업로드하여 빈 화면 깜빡임 없이 이전 화면이 즉각 유지되도록 할 수 있습니다. | `Approved (ROP2-B22)` |
| S21-10 | 왼쪽 끝(x=0)에 대기 중인 터치가 다음 터치로 덮어써진다 | 프레임이 대기 터치를 소비하기 전에 두 번째 press가 들어오면, 대기 중인 x가 0일 때만 첫 좌표를 유지하지 못하고 두 번째 좌표로 덮어쓴다. first(0,100) then (200,200) leaves (200,200); first(1,100) then (200,200) keeps (1,100). MainFrame_setTouchPoint @0x5be28-0x5be30 and setTouchPointTime @0x5be64-0x5be6c only return for a signed pending x > 0, while MainFrame_isTouchState @0x5bf70-0x5bf78 treats every nonnegative x (including 0) as a valid pending touch. | '하나의 대기 터치만 유지한다'는 게이트가 x>0만 검사해 논리 LCD 왼쪽 경계 x=0을 예외로 남긴다. 같은 코드의 isTouchState는 x>=0을 유효한 터치로 보므로 의도한 규칙과 모순된다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 대기 중인 터치가 x>=0이면 새 점을 거부해 첫 press를 유지해야 한다. | `Approved (ROP2-B17)` |
| S21-19 | 엔딩의 컬렉션 저장 완료 팝업이 원작에는 없는 확인 입력을 기다린다 | 여섯 개 정상 엔딩 꼬리는 모두 opcode70, endingId, opcode24 순서다. opcode70이 skip을 멈추고 엔딩을 기록한 뒤 QuikSave_OnMsgOpen(1)을 설치한다(0x3a964-0x3a97c). QuikSave_Render @0x465f0는 매 렌더 선두에서 SysMenu_ProcessSave @0x46514를 실행한다: 첫 렌더에 step3->2(0x465ac), 두 번째 렌더에 엔딩 플래그를 저장하고 완료 문구를 표시하며 step1로 바꾼다(0x46560-0x46598). 같은 렌더의 EventMgr_Render가 opcode24의 return-to-menu 바이트(0x3efc0)를 보고 대기열이 비면 EventMgr_tickEvent @0x3fabc-0x3fad0에서 곧바로 LoadFrame_setLoadWhat(5)을 설치한다. 저장 완료 팝업은 마지막 한 렌더에서만 보이고, 다음 프레임부터 로더/메인메뉴가 화면을 가진다. 키나 터치 확인은 필요 없다. | QuikSave_KeyPressed @0x45a8c에는 완료 팝업을 확인하면 게임으로 돌아가는 경로가 구현되어 있지만, 엔딩 스크립트는 그 경로를 거치지 않고 opcode24 테일로 프레임 소유권을 로더에 넘긴다. 저장 완료 확인 입력이 한 번도 소비되지 않는 상태가 되므로 의도하지 않은 흐름으로 보인다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | 저장 완료 팝업을 확인 입력으로 닫은 뒤에만 메인메뉴로 돌아가야 한다. 즉 확인 입력 전에는 loadWhat5 핸드오프를 보류하는 것이 자연스러운 수정이다. | `Approved (ROP2-B19)` |
| S21-V01 | 백그라운드로 간 사이에 뗀 방향키가 복귀 후에도 눌린 채로 남는다 | 방향키를 누른 채 액티비티를 백그라운드로 보내고 그 상태에서 키를 떼면, DEX queueKey 람다가 started/failed/guestPaused/activityPauseRequested 중 하나라도 서 있으면 즉시 return해 UP(type3) 이벤트를 버린다. GameFrame_HideNotify @0x43158은 StopSound+PlaytimePause(1)+TimerPause(1)만, ShowNotify @0x43138은 PlayBg(1)+PlaytimePause(0)+TimerPause(0)만 실행하며 _iKeyCode를 지우지 않는다. 복귀 후 GameFrame_KeyProc @0x44f0c-0x44f14는 mouse press time이 0이 아니면 계속 눌린 것으로 보고 Cursor_moveAndCheck를 호출한다. | 일시정지 중 들어온 키 릴리스를 입력 게이트가 버리면서 게스트의 held-key 래치와 press 시각은 그대로 남는다. 물리적으로 누르지 않은 방향으로 커서가 계속 움직이는 상태가 되고, 이후 실제 릴리스가 배달될 때까지 풀리지 않는다. | patched: ROP2-B12 보정 / strict-original: 원본 재현 | 일시정지 시점에 눌린 키 래치와 press 시각을 지우거나, 입력 게이트가 닫히기 전에 현재 눌린 키의 릴리스를 합성해야 한다. | `Approved (ROP2-B12)` |
| S21-V03 (3차) | 렌더 꼬리에서 월드 OK가 이벤트를 시작하면 그 프레임에 걸친 챕터 타이머 경고가 영구히 사라진다 | GameFrame_Render @0x45850는 Map_drawMap @0x45858에서 Cursor_drawCursor/Cursor_doingOkKey가 EventMgr를 설치해도 소유자를 다시 검사하지 않고 곧바로 GameFrame_drawTimer(0) @0x45880를 호출한다. GameFrame_drawTimer @0x45108는 일시정지된 시계도 은행된 남은 시간으로 경고 검사를 수행하며(@0x45124..@0x4513c), 임계값을 넘으면 분 바이트를 -1로 지우고(@0x45798) 타이머를 멈추고(@0x4579c) EventMgr_checkAndDoEvent @0x457b0를 호출한 뒤, 성공 여부와 무관하게 키를 놓고(@0x457b8) 이벤트 바이트를 -1로 지운다(@0x457bc). 방금 시작된 이벤트의 스크립트 토큰 [em+0x34]가 0이 아니므로 EventMgr_checkEvent @0x3f7a8는 새 조건을 거부하고(@0x3f7d4..@0x3f7dc → 0 반환 @0x3f800), 경고 이벤트는 큐에 들어가지 못한 채 사라진다. | 같은 프레임에서 시작한 이벤트가 아직 첫 렌더를 마치지도 않았는데 그 이벤트가 경고를 거부하도록 만들고, 거부된 경고의 알람 바이트를 이미 지워 버린다. 플레이어는 3분 챕터 타이머의 1분 경고(SCR_M_126의 event 5: 손전등/화면 효과)를 정상 플레이에서 한 번도 보지 못하고, 이후 타이머가 다시 돌아도 그 경고는 재발화하지 않는다. 원래 의도라면 경고를 이벤트가 끝날 때까지 보류하거나 최소한 거부 시 알람을 유지해야 한다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 거부된 경고를 잃지 않도록, 다른 이벤트가 활성인 동안에는 임계 경고를 보류했다가 이벤트가 끝난 뒤 발화시키거나(또는 거부 시 알람 바이트를 복원), 최소한 조용히 사라지지 않게 한다. | `Approved (ROP2-B17)` |
| S22-01 | 왼쪽 가장자리(x=0) 대기 터치가 다음 접촉에 덮어써짐 | MainFrame_setTouchPoint @0x5be18은 대기 중인 X가 0보다 클 때만 새 접촉을 거부한다(0x5be28 ldrsh, 0x5be2c cmp #0, 0x5be30 bxgt). X=0은 잠금으로 보지 않으므로 두 번째 접촉이 X/Y를 덮어쓴다. 반면 MainFrame_isTouchState @0x5bf60은 X=-1만 빈 상태로 본다(0x5bf70 ldrh, 0x5bf74 eor #0x8000). 따라서 (0,100) 뒤 (10,200)이 오면 저장된 점은 (10,200)이 되어 첫 접촉이 사라진다. | 첫 접촉이 유효한 화면 좌표(0,d)인데도 두 번째 손가락이 이를 덮어써 입력이 유실된다. 경계값 0만 예외로 두어 규칙이 일관되지 않다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | 대기 X가 0 이상이면 새 접촉을 거부하여 첫 접촉을 보존한다. | `Approved (ROP2-B17)` |
| S22-02 | 팩2 터치 투영이 DEX float32 반올림을 그대로 재현함(원본 경계 오프바이원) | FixedRenderGeometry.touchX/touchY(DEX code_off 0x3c4f8/0x3c548, 명령 0x3c516..0x3c530/0x3c566..0x3c580)는 각 mul/div/sub/div를 float32로 반올림하고 float-to-int로 절단한 뒤 0..239/399로 클램프한다. 490x980 표면에서 (404.25,878)은 (197,390)이 되어 x>=198 SKIP 영역에 들어가지 않는다. 393x852에서 (330,725.6625)는 (201,382)가 된다. | 같은 경계가 double 계산으로는 198이 되어 SKIP으로 처리되고, float32 계산으로는 197이 되어 일반 OK로 처리된다. 원본 자체가 부동소수 경계에서 한 픽셀 차이를 만든다. | 원본 그대로 재현 (keep-native) | 경계 정의를 일관되게 맞추려면 터치 투영을 정수 격자 기준으로 계산한다. | `keep-native` |
| S22-03 | 원본은 그리기 오프셋을 정수로 절단하지만 터치 여백은 float로 유지함 | NativeBridge surface display configuration(arm64 0x1a9dc0)은 scale=min(W/240,H/400)을 float로 계산하고 FCVTZU(0x1a9eb8/0x1a9ec0)로 그리기 오프셋을 정수 절단한다. Texture2D C1 0x81310..0x81378은 이 정수 오프셋으로 쿼드를 배치한다. 반면 DEX FixedRenderGeometry(0x3c62c)는 marginY를 97.5/98.5 같은 float로 유지한다. 390x845에서 흰 픽셀은 97행에서 시작하고, 393x852에서는 98행에서 시작한다. | 그리기와 터치가 서로 다른 반픽셀 원점을 사용해 같은 화면 요소의 시각 위치와 히트 위치가 최대 1px 어긋난다. | 원본 그대로 재현 (keep-native) | 그리기와 터치가 동일한 원점(정수 또는 float 중 하나)을 쓰도록 맞춘다. | `keep-native` |
| S22-05 (3차) | 일시정지 후 복귀할 때 원본은 새로 만든 빈 LCD 텍스처를 그대로 보여준다 | nativePauseApp 0x7cf58 이 0x7cf84 에서 deleteTextures 로 화면 텍스처를 지우고 GL 상태를 해제한다. nativeResumeApp 0x7cfa4 는 0x7cfc8 에서 투영을 초기화하고 0x7cfd0 에서 createTextures 0x806f0 을 다시 호출한다. Texture2D::createTexture 0x819c8 은 0x81a84..0x81a8c 에서 데이터 포인터 NULL 로 glTexImage2D 를 호출하며, 복귀 과정에는 glTexSubImage2D 로 기존 LCD 픽셀을 되살리는 경로가 없다. MainFrame_ShowNotify 0x5c048 이 0x68c04 로 첫 콜백을 10ms 뒤에 예약하므로, 그 전에 그려지는 첫 프레임은 방금 할당한 미정의(NULL) 텍스처를 샘플링한다. | 일시정지 직전의 화면을 보존하지 않고 매번 빈 텍스처를 새로 할당하므로, 복귀 직후 최대 한 프레임 동안 게임 화면 대신 미정의 내용(테스트한 WebGL 드라이버에서는 검정)이 보인다. 사용자가 연속으로 전환하면 깜빡임처럼 보이며, 원래 화면을 복원하는 것이 자연스러운 의도로 보인다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | 일시정지 시 보존한 소프트웨어 LCD 프레임을 복귀 시 새 텍스처에 업로드한 뒤 그리거나, 복귀 후 첫 게임 프레임 업로드가 끝날 때까지 화면을 갱신하지 않아야 한다. | `Approved (ROP2-B22)` |
| S22-11 | 저장 중 마지막 프레임의 터치가 완료 팝업을 즉시 확인함 | QuikSave_OnMsgOpen @0x45b08은 상태를 3(저장중)으로 두고 ElementPointXY를 설치한다(0x45b9c). QuikSave_Render @0x465e4는 SysMenu_ProcessSave @0x465f0를 먼저 실행하고, 그 다음 MainFrame_isTouchState @0x46654로 대기 터치를 확인해 QuikSave_checkTouchPoint @0x45a78로 -5를 보낸다. QuikSave_KeyPressed @0x45a8c는 현재 step이 1일 때만 확인한다(0x45aa4). 따라서 step 2에서 저장된 터치는 다음 프레임의 2->1 저장 완료 직후 완료 팝업을 확인하고 게임으로 돌아간다. | 완료 팝업이 화면에 나타나기 전에 누른 터치가 완료를 확인해 버려, 플레이어가 보지도 못한 팝업이 사라지고 추가 입력 없이 게임이 재개된다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | 완료 팝업이 표시된 뒤의 새 입력만 확인하도록 한다. | `Approved (ROP2-B19)` |
| S23-02 | 데이타 관리의 DSP 업로드 8 상태가 영구 정지한다 | 저장 파일이 있으면 게임데이터관리 4 상태에서 OK를 눌렀을 때 5(업로드 설명) -> 7(전송 확인) -> 8(전송 시도)로 들어간다. 8 상태는 T_SKT[4] 상자만 그리고 타임아웃 검사가 없으며, 모든 키와 터치를 무시하고, 앱을 숨겨도 _bNetConnecting이 0이라 Network_Error로 빠지지 않는다. 배터리를 빼기 전까지 화면이 그대로 멈춘다. | DSP_Connect @0x32664는 연결 시각만 기록하고 _bNetConnecting을 세우지 않으며, 8 상태의 Render @0x6bf0c에는 Network_CheckConnTime 호출이 없다. 그래서 정상 진행도, 실패로 빠져나가는 경로도 없는 도달 가능한 소프트락이 된다. | patched: ROP2-B10 보정 / strict-original: 원본 재현 | 8 상태에서도 연결 실패를 감지해 오류/복귀 화면(예: 15)으로 넘어가거나, 60000ms 타임아웃 뒤 이전 화면으로 돌아가야 한다. | `Approved (ROP2-B10)` |
| S23-02 (3차) | NetMenu 본문이 직전에 렌더된 화면이 남긴 전역 HFont 펜을 그대로 이어받는다 | HF_SetColor @0x52c50은 프로세스 전역 HFont 펜 하나만 저장하고, 이후 모든 텍스트 그리기는 새 SetColor가 나올 때까지 그 펜을 쓴다. NetMenu_drawBox @0x6abb8(상태 4/8)와 NetMenu_drawOk @0x6ac60(상태 6/23)는 본문을 HF_SetColor 없이 그리므로 직전에 렌더된 화면이 남긴 펜을 그대로 상속한다. NetMenu_drawOk는 본문 후에 OK 라벨을 그리며 흰색(@0x6ad24)을 설정한다. NetMenu_drawOkCancel @0x6ad74는 본문 전에 흰색을 설정하지만(0x6add4), 마지막으로 그리는 아니오 라벨이 예 선택 시 #4c4c4c(0x6ae90..0x6ae9c), 아니오 선택 시 흰색(0x6aee8)을 남긴다. 상태 24 타임아웃 프레임(NetMenu_Render @0x6bcc0)은 연결 팝업과 스프라이트만 그리고 텍스트를 그리지 않으므로 펜을 소모하지 않는다. 또한 상태 4에서 CLR로 옵션 복귀 후 옵션 렌더 없이 즉시 OK로 재진입할 때도 전역 펜이 유지된다. | 메뉴 본문 색이 메뉴 자체의 의미나 선택 상태가 아니라, 같은 프레임에 마지막으로 그려진 다른 라벨의 색에 따라 결정된다. 같은 화면이라도 직전 렌더 순서와 키 입력 타이밍에 따라 본문이 회색 또는 흰색으로 바뀌므로 원래 의도한 고정 본문 색이 아니라 렌더 부작용이 남은 것으로 보인다. | patched: ROP2-B21 보정 / strict-original: 원본 재현 | NetMenu_drawBox와 NetMenu_drawOk가 본문을 그리기 전에 원하는 본문 색(예: 흰색)을 HF_SetColor로 명시해, 직전 화면의 라벨 색을 상속하지 않게 한다. | `Approved (ROP2-B21)` |
| S23-07 | 데이타 관리 안내 화면이 취소 코너를 포함한 아무 터치나 OK로 처리한다 | NetMenu_checkTouchPoint의 4/6/23 상태 분기(@0x6a654)는 터치 좌표와 취소 영역을 전혀 검사하지 않고 MainFrame_KeyPressed(-5)를 보낸다. 그래서 화면 어디를 눌러도 확인으로 처리되고, 화면에 그려진 취소 코너를 눌러도 취소되지 않고 확인된다. 하드웨어 CLR 키만 취소로 동작한다. | 그려진 취소 버튼과 실제 터치 결과가 반대로 동작해 플레이어가 취소하려다 진행하게 된다. | patched: ROP2-B10 보정 / strict-original: 원본 재현 | 취소 코너 터치를 별도로 검사해 CLR(-16)로 매핑하고, 나머지 화면 터치는 OK로 처리해야 한다. | `Approved (ROP2-B10)` |
| S23-13 | 구매 확인 버튼 히트박스가 실제로 그려진 버튼보다 1픽셀 위까지 잡힌다 | 상태 33~35의 확인/취소 버튼은 Y312에서 17줄(312..328)로 그려지는데, 터치 영역은 CY+0x6f=311에서 높이 17의 포함 범위(311..328)로 검사한다. 그래서 버튼 위 1픽셀 띠(Y311)도 눌리고, 그려진 마지막 줄 바로 아래 Y329는 눌리지 않는다. | 그려진 사각형과 터치 사각형이 1픽셀 어긋나 보이지 않는 띠가 클릭된다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 히트박스를 그려진 버튼과 정확히 일치하도록 Y312에서 시작하게 맞춘다. | `Approved (ROP2-B20)` |
| S24-01 (4차) | 월드 틱 사이에 눌렀다 뗀 키가 버려진다 | 키 다운은 _iKeyCode가 -9999일 때만 키 코드와 누른 시각을 저장하고 동작은 실행하지 않는다(0x43460/0x43478/0x43484). 같은 월드 틱 사이에 키 업이 도착하면 GameFrame_KeyReleased가 _iKeyCode를 무조건 -9999로 덮어쓰고(0x450cc와 0x450e8 두 커서 경로 모두), 다음 GameFrame_KeyProc는 -9999를 보고 동작 표에 들어가기 전에 즉시 반환한다(0x44d60 → 0x44d84). 따라서 OK, 이동, 메뉴, 저장 단축키를 빠르게 눌렀다 떼면 아무 동작도 실행되지 않는다. | 입력이 유실되는지는 키를 누르고 있던 시간이나 게임 규칙이 아니라, 키 다운과 키 업이 같은 게스트 틱(기본 19fps, 약 52ms) 안에 도착했는지로 결정된다. 플랫폼이 두 이벤트를 연속으로 전달하는 정상적인 짧은 탭이 무시되므로 의도된 입력 규칙으로 보기 어렵다. | patched: ROP2-B12 보정 / strict-original: 원본 재현 | 키 업이 도착해도 아직 어떤 GameFrame_KeyProc도 소비하지 않은 원샷 키를 다음 월드 틱까지 보존하고, 그 틱의 KeyProc가 동작을 실행한 뒤에 지운다. | `Approved (ROP2-B12)` |
| S09-R6-02 (6차) | 대사 줄바꿈 측정(HF_GetByteLenPrintable)과 실제 그리기(HF_DrawTextAnchorH2 Loop 2)의 색상 이스케이프 판정 순서 불일치 | HF_GetByteLenPrintable(@0x526f0, HF_GetLineCount/@0x3d178 페이지 길이 산출)는 폭 초과 검사(pen+5>width, @0x5281c)보다 먼저 HF_IsEscape(@0x527b8)를 처리하지만, HF_DrawTextAnchorH2(@0x55188) Loop 2는 폭 초과 검사(@0x5559c..@0x555d4)를 HF_GetColorBy(@0x555d8)보다 먼저 수행한다. 코퍼스 6,425개 대사 중 w=220에서 138건(w=200: 187건, w=190: 219건)이 줄 끝 이스케이프 위치에서 다르게 꺾이며, 전수 검사상 4줄 이상 넘침(over3ByW)은 0건이다. | 페이지 분할·줄 수 계산 함수와 실제 그리기 루프가 이스케이프 검사 순서를 다르게 구현해, 줄 끝 경계의 `&` 등 앞에서 예상치 못한 줄바꿈이나 다음 줄 첫 공백 밀림이 발생한다. | 원본 그대로 재현 (keep-native) | HF_DrawTextAnchorH2 Loop 2 또는 HF_GetByteLenPrintable 중 한쪽 순서를 일치시켜 줄바꿈 계산과 그리기 기준을 통일한다(비파괴 1줄 경계 quirk로 원본 유지). | `keep-native` |
| S10-R6-01 (6차) | 선택지 닫힘 단계 7->8 전환 시 분기 명령(bls)으로 인해 EventMgr_STimerOff가 도달 불가 되어 i/IMG_STIMER 이미지가 누수됨 | EventMgr_drawSelect(@0x3d8fc)의 0x3dc10..0x3dc2c에서 closePhase(r3=1..7)를 +1한 뒤 `0x3dc24: bls #0x3dc30`이 항상 분기하므로 뒤따르는 `0x3dc28: cmp r3, #8; beq #0x3dc6c -> EventMgr_STimerOff(@0x3a378)`가 절대 실행되지 않는다. 다음 프레임 phase==8 진입 시 `0x3dc60 -> EventMgr_closeEvtPopup(@0x39780)`만 실행되어 코퍼스의 25개 시간제한 선택지마다 i/IMG_STIMER 이미지 핸들이 해제되지 않고 누수된다. | 7->8 증가 직후 아직 8과 비교하려는 분기 앞에 `bls`(<=7) 점프가 놓여 타이머 리소스 해제 호출이 영구히 건너뛰어지는 C 코드 제어흐름 실수다. | 원본 그대로 재현 (keep-native) | `bls` 점프 전에 `r3 == 8`일 때 EventMgr_STimerOff를 호출하도록 수정하거나 closeEvtPopup에서 함께 해제한다(JS 포트는 phase 8에서 session.select를 안전하게 정리하며 비파괴 C 메모리 누수이므로 원본 유지). | `keep-native` |
| S12-R6-01 (6차) | 인물 프로필 격자(CharInfoMenu)에서 UP/DOWN 입력 시 KeywordMenu_init이 호출되어 키워드 목록 상태가 손상됨 | CharInfoMenu_KeyPressed(@0x2fb48)가 0x2fb90에서 MenuFrame_keyUpDownRow(@0x61690)를 호출한 뒤 0x2fb98 -> `0x2fbdc: b #0x5a4d8 (KeywordMenu_init)`로 분기한다. Unicorn 에뮬레이션으로 UP(-1) 입력 시 `_iKeyOpenCnt`가 0으로 초기화되고 `_keyWordMenu` 배열이 덮어써짐(`_bInGame=0`일 때 `[0, 47, ...]`, `_bInGame=1`일 때 `_keyWordMenu[1] -> 1`)을 확인했다. | 프로필 격자 상하 이동에서 전혀 다른 메뉴인 KeywordMenu_init을 호출해 이미 열린 키워드 수와 키워드 메뉴 배열 상태를 조용히 망가뜨리는 명백한 원본 행동 결함이다. | patched: ROP2-B16 보정 / strict-original: 원본 재현 | CharInfoMenu UP/DOWN 입력 처리에서 KeywordMenu_init 호출을 제거해 프로필 격자 이동 시 키워드 상태를 보존한다(strict-original에서는 네이티브 덮어쓰기 재현). | `Approved (ROP2-B16)` |
| S14-R6-01 (6차) | 퍼즐 미니게임 커서 그리기(MiniGame_Puzzle_drawCursor)에서 상단 내부 하이라이트가 외곽 상단 테두리를 덮어씀 | MiniGame_Puzzle_drawCursor(@0x65598)의 0x656ac..0x656c4 다섯 번째 `DM_FillRectBlendingRGB` 호출이 `(x+1, y+0, 32, 1, 4, 0x3d3d3d)`(`dy=0`)를 넘겨 첫 번째 호출이 그린 외곽 상단 테두리 `(x+0, y+0, 34, 1, 4, 0x848484)` 위 32픽셀을 덮어쓴다(Unicorn으로 검증). | 나머지 세 변의 내부 하이라이트는 1px 안쪽(`dx=1`, `dx=0x20`, `dy=0x20`)에 그려지는데 상단 내부선만 `dy=1` 대신 `dy=0`을 전달한 1px 좌표 오타다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 다섯 번째 사각형의 y 오프셋을 `dy=0`에서 `dy=1`로 옮겨 상단 테두리와 내부 하이라이트를 분리한다(비파괴 1px 시각 quirk로 원본 유지). | `Approved (ROP2-B23)` |
| S03-R7-01 (7차) | EventMgr_loadEvtSpr 2슬롯 상한(sid 141 op13 3/4번 누락) 및 EventMgr_initValue 조기 카운트 초기화 | EventMgr_loadEvtSpr @0x3e7b4는 evtSprCount > 1일 때(0x3e7e8 cmp #1 / ble) 3번째 이상 로드를 무시해 스튜디오 sid 141 cid 0의 3/4번 op13(act2/act3)이 누락된다. 또한 EventMgr_initValue @0x3e710은 방 로드 시 활성 슬롯을 해제하기 전에 evtSprCount를 0으로 초기화한다. | 이미 재생을 마친 mode 2 슬롯이나 동일 ID 슬롯이 비어 있지 않다는 이유로 이후 이벤트 연출(act2/act3)을 통째로 버리고, 맵 전환 시 이전 EvtSpr 핸들을 먼저 정리하지 않아 상태가 불일치한다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | EventMgr_initValue에서 카운트를 0으로 만들기 전에 freeAllEvtSpr로 활성 슬롯을 먼저 해제하고, 2슬롯이 찬 상태에서 loadEvtSpr 시 동일 id 슬롯 또는 가장 오래된 완료(mode 2) 슬롯을 재사용한다. | `Approved (ROP2-B22)` |
| S04-R7-01 (7차) | Map_procCamera state 18(op62) 종료 프레임 step 이중 가산 및 스킵 중 color/target 미저장 흑화(26곳) | Map_procCamera @0x60830..0x60894의 state 18(op62)은 종료 프레임(count == 0)에서 alpha = target(@0x6084c) 및 Map_setCameraEffOff(@0x60850) 실행 후 즉시 반환하지 않고 fall-through해 @0x60868에서 step을 한 번 더 가산하므로 alpha=200(alpha255=114)으로 세피아 회상(sid 142/143/144/146)이 감쇄된다. 또한 `#` 스킵 중 on != 0일 때 EventMgr_setPTone과 Map_setToneAlpha가 color와 target을 저장하지 않아 26곳이 검은색(color=0)으로 덮인다. | 종료 스냅과 스킵 스냅 모두 스크립트가 지정한 목표 톤 색상과 투명도를 유지해야 하는데, 종료 프레임 fall-through 이중 가산과 스킵 분기 color/target 저장 누락으로 회상 톤이 어긋나거나 화면이 검게 덮인다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | state 18 종료 프레임의 터미널 스냅 직후 즉시 반환해 step 이중 가산을 막고, 스킵 중 on != 0 분기에서도 color와 target을 함께 저장한다. | `Approved (ROP2-B22)` |
| S05-R7-01 (7차) | Cursor_moveAndCheck lastDir 뒤늦은 기록(반대 돌진) 및 EventMgr_checkTouchSelect 선택지 막대 포함/4px 여백 초과 | Cursor_moveAndCheck @0x31c94는 문이나 화면 가장자리를 벗어날 때 cursorSetBefore로 저장된 모션을 복원한 뒤에야 lastDir을 기록해 반대 방향 돌진 스프라이트가 출력된다(ROP1-B14 계통). 또한 EventMgr_checkTouchSelect @0x3999c는 선택지 막대의 우측·하단 경계를 포함(<=) 검사하고 비선택 막대의 4px 여백을 두지 않는다(ROP1-B28 계통). | 커서 이동 복원 순서 오차로 엉뚱한 방향 스프라이트가 잠깐 표시되며, 선택지 막대 외곽·비선택 여백까지 터치로 인식해 화면 표시 영역과 판정 영역이 일치하지 않는다. | patched: ROP2-B17 보정 / strict-original: 원본 재현 | cursorSetBefore로 모션을 복원하기 전에 현재 이동 방향을 lastDir에 먼저 기록하고, 선택지 막대 터치 판정을 배타적 영역([x+inset, x+w-inset) x [y, y+h), 비선택 막대 inset=4)으로 보정한다. | `Approved (ROP2-B17)` |
| S08-R7-01 (7차) | NewGame "at" 삭제, ResReQ 자동저장, OptMenu sob 저장이 저장소 실패 반환값을 무시하고 허위 성공 안내 또는 무음 유실 | NewGame의 "at" 삭제(NewGame_selectNewGame), ResReQ 다시하기 자동저장(ResReQ_KeyPressed), OptMenu sob 옵션 저장이 저장소 쓰기/삭제 실패 반환값이나 예외를 확인하지 않고 완료 화면("삭제되었습니다."/"저장했습니다.")으로 진행하거나 변경사항을 조용히 유실한다(ROP1-B10/ROP1-B11 계통). | 저장소 I/O가 실패했는데도 플레이어에게 정상 삭제·저장되었다는 거짓 안내를 띄우거나 옵션 변경이 무음으로 사라져 데이터 무결성을 훼손한다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | NewGame 삭제, ResReQ 자동저장, OptMenu sob 저장 경로 모두 저장소 결과와 예외를 검사해 실패 시 명시적 오류 알림을 발행하고 성공 진행을 중단한다. | `Approved (ROP2-B19)` |
| S09-R7-01 (7차) | EventMgr_drawText mode 2 226px 폭 오계산(8px 하향 치우침) 및 HF_GetLineWidth start 무시 오측정 | EventMgr_drawText mode 2(op37/op41)는 수직 중앙 정렬 줄 수를 계산할 때 tb.width(lcdW - 40 = 200px) 대신 lcdW - 14(226px)로 줄바꿈을 측정해 15개 나레이션 블록이 수직 중앙보다 8px 아래로 치우친다. 또한 HF_GetLineWidth @0x528d0는 start부터 잰 바이트 스팬 a, b를 GetWidth2(a+b, a)에 그대로 넘겨 start 오프셋을 누락한다. | 실제 그리기 폭(200px)과 줄 수 산출 폭(226px)이 다르고 GetLineWidth가 start를 빼먹어 나레이션 중앙 배치와 우측 정렬(anchor 2) 시작 좌표가 왜곡된다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | EventMgr_drawText mode 2 줄 수 측정 폭을 tb.width(lcdW - 40)로 맞추고, HF_GetLineWidth(rop2GetLineWidth)에서 [start + a, start + b) 구간을 측정하도록 보정한다. | `Approved (ROP2-B20)` |
| S11-R7-01 (7차) | 12칸 만석 시 op31/op32 및 ItemPop_processItemDisAsm 아이템 영구 소실·가짜 팝업·QuickMenu _quick[1]=-1 팬텀 장착 | 가방 12칸이 가득 찬 상태에서 op31 @0x3afec 또는 op32 @0x3f040이 실행되면 추가 아이템이 영구 소실되는데도 op31은 가짜 "아이템 입수" 팝업을 띄운다(ROP1-B30 계통). 또한 ItemPop_processItemDisAsm @0x57e4c는 남은 빈 칸이 분해 결과(n-1)보다 적어도 원본 아이템을 파괴하고 초과 결과물을 버리며 QuickMenu에서는 _quick[1]=-1로 팬텀 아이템 0이 장착된다. | 만석 상황에서 아이템이 조용히 증발하고 없는 아이템이 장착·입수 안내되는 치명적인 게임플레이 진행 결함이다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | 만석 시 op31/op32 획득을 즉시 폐기하지 않고 pendingBagPickups 대기열에 적재해 빈 슬롯이 생기면 지급·팝업하며, ItemMenu/QuickMenu 분해 전 `freeSlots < n - 1`이면 분해를 거부한다. | `Approved (ROP2-B18)` |
| S11-R7-02 (7차) | QuickMenu 단독방 비활성 전달 2연탭 진입, 3번째 조합 미리보기 누락 및 _bag 바이트 인덱싱(bagByte) | 동료가 없는 단독방(countOnChar == 0, menu.total == 2)에서도 QuickMenu_checkTouchPoint @0x6ecc8이 3개 슬롯을 고정 순회해 비활성화된 "전달" 2연탭으로 state 3에 진입한다. 또한 QuickMenu_drawMergeItem @0x700fc가 st.menu.total(2)만 순회해 3번째 조합 대상 미리보기가 빠지고, @0x6ed68이 16비트 itemAt 대신 부호 있는 바이트(bagByte)로 아이템 존재를 검사한다. | 단독방에서 존재하지 않는 전달 명령이 열리고 3번째 조합 슬롯이 그려지지 않으며 128 이상 아이템 ID가 8비트 잘림으로 오판된다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | state 0 명령 터치 루프를 `st.menu.total`로 제한하고 `countOnChar == 0` 전달 전환을 차단하며, `drawMergeItem`은 항상 3슬롯을 그리고 `@0x6ed68`은 16비트 `itemAt`으로 판정한다. | `Approved (ROP2-B18)` |
| S11-R7-03 (7차) | QuickMenu 장착 슬롯/useData/스크롤 비방향키 및 ItemMenu 팝업 상단 6탭/transferFlag==-2/거절 시 조기 해제 | QuickMenu_OnMsgOpen이 장착 중인 슬롯에 q[1]을 맞추지 않고, QuickMenu_changeItem이 useData[1]을 기록하지 않으며, 터치 스크롤(loop!=0) 중 비방향키 입력 시 왼쪽으로 이동한다. ItemMenu에서는 팝업/서브상태(itemState!=0) 중 상단 6탭 터치가 허용되고, ItemPop_keyPressed(transferFlag==-2)에서 미매핑 키가 왼쪽으로 이동하며, ItemPop_select가 거절(분해 불가/전달 차단) 시에도 initUseData로 장착 아이템을 조기 해제한다. | 메뉴 열기·스크롤·팝업 조작·거절 처리 전반의 상태 동기화와 입력 게이트가 누락되어 의도치 않은 탭 이탈, 커서 오이동, 장착 아이템 해제가 일어난다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | QuickMenu 열기 시 장착 슬롯 동기화, changeItem 시 `useData[1]` 기록, 스크롤 중 L/R 외 키 무시, ItemMenu 팝업 중 상단 탭 차단, `transferFlag==-2` 비L/R 키 무시, 거절 시 `initUseData` 생략을 적용한다. | `Approved (ROP2-B18)` |
| S11-R7-04 (7차) | 출하 데이터 Recipe 27 (118:검은색 칩 + 114:칩 리더기 -> 133:블랙 리더기) Item 114 포화·Item 118.mix 누락으로 조합 불가 | 출하 VFS 데이터에서 `Recipe 27`(118: 검은색 칩 + 114: 칩 리더기 -> 133: 블랙 리더기)은 `Item 114`의 3칸 `mix` 슬롯이 이미 포화 상태이고 `Item 118.mix`에도 해당 레시피가 누락되어 게임 내 어떤 조합 순서로도 도달할 수 없다(`reachable: false`). | 아이템 정의 테이블의 3슬롯 한도와 누락으로 정식 출하 레시피 하나가 영구히 조합 불가능 상태에 빠진다. | patched: ROP2-B18 보정 / strict-original: 원본 재현 | ItemMenu와 QuickMenu의 `setMergedItem` 및 `processItemMerge`에서 3칸 `mix` 테이블에 없으면 `content.recipes`를 대칭(`in0 === held` 또는 `in1 === held`) 스캔해 `Recipe 27`을 정상 조합 가능하게 한다. | `Approved (ROP2-B18)` |
| S12-R7-01 (7차) | KeywordMenu_drawBg _isGameMode==0 가드 누락으로 무"at" 컬렉션 허브 키워드 스토리 분류 0/1/2 하단 푸터 공백 | KeywordMenu_drawBg @0x59d58(@0x5a118..0x5a14c)은 `_isGameMode == 0` 여부를 확인하지 않고 `_iKeywordAccessStatus[cat] == 0`이면 푸터 박스만 그리고 즉시 반환한다. 따라서 세이브 `"at"`이 없는 타이틀 컬렉션 허브에서는 키워드 스토리 분류 0/1/2의 제목·설명이 전부 공백으로 나온다. | 인게임 전용 접근 상태 바이트를 비게임 컬렉션 허브에도 그대로 적용해 플레이어가 열람 가능한 키워드 분류 하단 안내가 비어 보이는 결함이다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 컬렉션 허브 키워드 푸터 렌더러(`collectionKeywordFooterDraws`)에서 `accessByte === 0` 조기 반환을 우회해 스토리 분류 0/1/2 하단 제목·설명을 정상 출력한다. | `Approved (ROP2-B20)` |
| S12-R7-02 (7차) | '9' 키워드 단축메뉴 '9' 닫기 누락, '1'/'3' 탭 누수 및 취소 코너 (190..240, 370..390) 무반응 | '9' 키로 연 키워드 단축메뉴(`_isQuickIn`)에서 KeywordMenu_KeyPressed @0x5ac30은 그리드 모드에서 '9' 재입력 닫기를 처리하지 않고 '1'/'3' 키로 다른 수첩 탭으로 이탈을 허용하며, KeywordMenu_checkTouchPoint @0x5a580은 화면 오른쪽 아래에 그려진 `취소` 코너 `(190..240, 370..390)` 터치를 무시한다. | 단축키 토글 닫기와 단축메뉴 격리, 그리고 화면에 보이는 취소 버튼 터치가 동작하지 않아 일관된 수첩 조작이 깨진다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | 단축메뉴(`state.quick`) 그리드에서 `'9'` 닫기를 허용하고 `'1'`/`'3'` 탭 전환을 차단하며, 키워드 목록과 컬렉션 허브에서 취소 코너 `(190..240, 370..390)` 터치를 활성화한다. | `Approved (ROP2-B20)` |
| S12-R7-03 (7차) | 출하 씬 헤더 header.b7(_iMiniMapIdx) 오기재로 갑판 씬(36->40), sid 63(27->26), sid 150(31->28) 미니맵 오표시 | 출하된 씬 데이터의 `header.b7`(`_iMiniMapIdx`)에 갑판 씬들(`95, 116, 122, 123, 124, 125, 145, 155` 등)이 `40` 대신 `36`으로, `sid 63`이 `26` 대신 `27`로, `sid 150`이 `28` 대신 `31`로 잘못 기록되어 미니맵에 현재 방이 엉뚱한 위치·층으로 표시된다. | 데이터 헤더 오기재로 인해 플레이어가 현재 위치와 층을 확인하려고 미니맵을 열었을 때 잘못된 방이 강조된다. | patched: ROP2-B20 보정 / strict-original: 원본 재현 | `MiniMap` 렌더(`resolvePatchedMiniMapIdx`)에서 오기재된 씬/방 ID를 올바른 미니맵 인덱스(갑판 `40`, `sid 63 -> 26`, `sid 150 -> 28`)로 재매핑한다. | `Approved (ROP2-B20)` |
| S13-R7-01 (7차) | MiniGame_KeyReleased가 프레임 사이 짧은 키 입력을 NOKEY로 즉시 지워 전 10종 미니게임 빠른 입력 유실 | MiniGame_KeyReleased @0x64104는 아직 `MiniGame_KeyProc`가 소비하지 않은 키 코드도 키 해제 즉시 `NOKEY(-9999)`로 덮어써, 한 프레임(50ms) 안에 눌렸다 뗀 짧은 입력이 전 10종 미니게임에서 통째로 유실된다(ROP1-B45 계통). | 타이밍/퍼즐/자물쇠 등 빠른 입력이 필요한 미니게임에서 정상적인 짧은 탭이 프레임 경계에 걸리면 무반응으로 처리된다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | `rop2MiniGameKeyReleased`에서 아직 소비되지 않은 짧은 탭(`latch.code !== ROP2_NOKEY`)을 다음 `rop2MiniGameProcessFrame` 소비 시점까지 보존한다(`forceClear=true` 제외). | `Approved (ROP2-B23)` |
| S13-R7-02 (7차) | MiniGame_KeyProc 인트로 팝업에서 비게이트 키 입력 시 _iKeyCode 미초기화로 OK/CLR/터치 차단 | MiniGame_KeyProc @0x67f98의 인트로 팝업 분기(@0x68118)는 OK/CLR 외 비게이트 키가 들어오면 `_iKeyCode`를 `NOKEY`로 비우지 않고 반환한다. 이로 인해 `MiniGame_KeyPressed @0x640d4`가 비어 있지 않은 슬롯을 보고 후속 OK/CLR/터치 입력을 모두 거부한다. | 인트로 화면에서 방향키나 숫자키를 한 번 잘못 누르면 팝업을 닫거나 진행하는 모든 후속 입력이 먹통이 되는 입력 잠금 버그다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 인트로 팝업에서 비게이트 키를 1패스 처리한 뒤에도 `miniKeyProcClearsLatch`가 `true`를 반환해 `_iKeyCode` 래치를 즉시 비운다. | `Approved (ROP2-B23)` |
| S13-R7-03 (7차) | 타이밍(slots 4/8) MiniGame_KeyProc -> Timing_pressKey가 OK/방향키를 오답 100으로 처리해 HP 차감 및 글리프 실패 유발 | 타이밍 미니게임(슬롯 4/8) PLAY 중 `MiniGame_KeyProc @0x682c8`가 `OK(-5)`나 방향키 등 비숫자·비특수 키를 `Timing_pressKey @0x6430c`에 그대로 전달하고, `pressKey`는 이를 `v = 100`으로 매핑한 뒤 `command[pos]`와 불일치로 판정해 HP를 차감하고 글리프를 실패(`flag = 3`) 처리한다. | 커맨드 입력 키(`0..9`, `*`, `#`)가 아닌 확인·방향키를 실수로 눌렀을 뿐인데 오답 패널티로 HP가 깎이고 라운드가 망가진다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | `Timing_pressKey`에서 매핑되지 않은 키(`v === 100`)는 즉시 무시해 HP 차감과 글리프 실패를 막는다. | `Approved (ROP2-B23)` |
| S13-R7-04 (7차) | 아날로그 자물쇠(slots 0/1) 회전 중 행 전환 시 회전 미정산으로 새 행 숫자 공백 및 회전 전이 | 아날로그 자물쇠(슬롯 0/1)에서 숫자가 회전 중(`mode <= 1`)일 때 상하 방향키나 다른 행 터치로 `cursor`를 바꾸면 `mode`를 정산(`-1`)하지 않아, 방금 선택한 새 행의 정적 숫자가 공백으로 사라지고 이전 행의 회전 애니메이션이 새 행으로 옮겨간다. | 회전 애니메이션 상태가 이전 행에 종속되지 않고 전역 `mode`에 묶여 있으면서 행 전환 시 초기화되지 않아 시각·상태 불일치를 일으킨다. | patched: ROP2-B23 보정 / strict-original: 원본 재현 | 키보드 또는 터치로 아날로그 자물쇠 행(`cursor`)이 바뀔 때 진행 중이던 회전 `mode <= 1`을 즉시 `-1`로 정산한다. | `Approved (ROP2-B23)` |
| S15-R7-01 (7차) | Collection_Proc 및 NetMenu_buySuc 12칸 만석 시 열쇠 아이템(130/131/132) 영구 소실·_switchColl 선점·무"at" 신규 "at" 생성 | 가방 12칸이 가득 찬 상태에서 컬렉션 달성 보상(`Collection_Proc @0x7491c`, 아이템 `130/131/132`)이나 캐시샵 구매(`NetMenu_buySuc @0x6ab28`)가 실행되면 삽입이 실패해도 열쇠 아이템을 버린 채 `_switchColl` 비트를 먼저 세우고 거짓 완료 팝업을 띄운다. 또한 런 세이브 `"at"`이 없는 컬렉션 허브에서도 `Collection_Proc @0x74998`이 `GameData_SaveGame`을 호출해 허위 `"at"` 세이브를 생성한다. | 만석으로 인해 열쇠 아이템을 실제로 받지 못했는데도 영구 수령 처리되어 해당 회차에서 다시 획득할 수 없게 되고, 빈 프로필에 가짜 진행 세이브가 생겨난다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | 가방이 가득해 아직 지급하지 못한 컬렉션 보상은 보류하고 `_switchColl` 비트를 세우지 않으며, 캐시샵은 만석 거절 안내로 복귀하고, 런이 없을 때는 `"at"` 대신 `"ia"`만 단독 저장한다. | `Approved (ROP2-B19)` |
| S15-R7-02 (7차) | NewGame_selectNewGame / GameData_LoadGame '처음부터'의 "ia" 열쇠와 수집 비트 유지(2026-12-17 정정) 및 첫 자동저장 실패 보호 | 원본 '처음부터'(`NewGame_selectNewGame @0x75400` 삭제는 첫 자동저장 전 직전 `"at"`만 제거, `GameData_LoadGame(1)` @0x42350 -> `Item_removeAllExceptCollItem` @0x57074)는 성공 시작 시 일반 아이템만 비우고 컬렉션 열쇠 `130`/`131`/`132`와 `ia[24]`(`_switchColl`, 플래그 단독 포함)는 유지된다. | 7차 분류 당시에는 `"ia"` 계승을 누락 버그로 기재했으나 2026-12-17 재확인 결과 원본·`strict-original`·`patched` 모두 `130`/`131`/`132`와 `_switchColl`을 유지한다. 실제 보호 대상은 읽기·쓰기 거부 또는 첫 자동저장 실패 시 기존 `ia` 열쇠와 `profile`/`sob` 엔딩을 잃고 허위 진행하는 저장 무결성 위험이다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | `patched`에서도 `130`/`131`/`132` 및 `ia[24]`(`_switchColl`) 유지와 일반 아이템 초기화를 그대로 두며 `GameData_LoadGame:newgame-reset-ia`는 이름과 달리 관측 텔레메트리 전용이다. `ROP2-B19`는 첫 자동저장 실패 시 `ia` 열쇠·기존 `profile`/`sob` 엔딩을 보존하고 실패 안내를 띄운다. | `Approved (ROP2-B19)` |
| S15-R7-03 (7차) | GameData_SaveEndSwitch가 "at"+0x1e0 _switchShowHero 저장을 누락해 엔딩/게임오버 저장 시 주인공 해금 초상화 소실 | 엔딩/게임오버 컬렉션 저장 함수 `GameData_SaveEndSwitch @0x414d4`가 다른 컬렉션 스위치는 복사하면서 `"at"+0x1e0` 위치의 `_switchShowHero` 워드를 저장 레코드에 기록하지 않아 엔딩·게임오버 저장 후 주인공 해금 초상화가 소실된다. | 일반 `SaveGame`에는 포함되는 주인공 해금 플래그가 `SaveEndSwitch`에서 누락되어 컬렉션 저장 시 해금 기록이 유실된다. | patched: ROP2-B19 보정 / strict-original: 원본 재현 | `saveEndSwitch`에서 `live.showHero`를 `rec.showHero`에 비트 OR로 병합해 엔딩/게임오버 저장 시에도 주인공 해금 초상화를 보존한다. | `Approved (ROP2-B19)` |
| S16-R7-01 (7차) | 무음 방 수첩 닫기(GameFrame_Process) 및 옵션 CLR 시 requestedBgmIdx < 0/NULL 클립 무음 방에서 이전 BGM 부활 | `requestedBgmIdx < 0`이거나 `NULL` 클립으로 설정된 무음 방에서 수첩을 닫으면 `GameFrame_Process @0x4590c`의 첫 프레임 재생 플래그가 이전 `_iBgIdx`로 `playBgmSound`를 호출하고, 옵션 메뉴에서 `CLR`(`OptMenu_KeyPressed @0x479bc`)을 누르면 오래된 `optionsRealBgIdx`를 재로드해 무음 방에서 이전 BGM이 되살아난다. | 스크립트가 의도적으로 무음을 유지하는 방에서 수첩·옵션 왕복만으로 엉뚱한 이전 배경음이 다시 재생된다. | patched: ROP2-B25 보정 / strict-original: 원본 재현 | 무음 상태에서 진입한 옵션 `CLR` 및 `requestedBgmIdx < 0`/미로드 클립 상태의 `GameFrame_Process` 첫 프레임 BGM 재무장을 건너뛰어 무음을 유지한다. | `Approved (ROP2-B25)` |
| S16-R7-02 (7차) | 옵션 탭에서 '1'/'3' 키 또는 상단 탭 터치 이탈 시 SM_loadBgSoundClip 누락으로 수첩 전체 무음 및 SM_ReleaseMenuSnd 누락 | 옵션 메뉴에서 `'1'`/`'3'` 키(`@0x47964`)나 상단 탭 터치(`@0x47528`)로 다른 수첩 탭으로 이동하면 `OptMenu_OnMsgOpen`이 해제했던 BGM 클립을 `SM_loadBgSoundClip`으로 다시 장전하지 않고 `SM_PlayBg(1)`만 호출해 `NULL` 클립 상태가 유지되므로 수첩 전체가 무음이 되며(`ROP2-B14` 재활성화 우회), 상단 탭 터치 이탈 시 `SM_ReleaseMenuSnd`도 누락된다. | `CLR`로 나갈 때만 BGM을 복원하고 탭 전환으로 나갈 때는 클립을 다시 로드하지 않아 수첩을 닫을 때까지 음악이 끊긴 채 남는다. | patched: ROP2-B25 보정 / strict-original: 원본 재현 | 옵션 탭 이탈(`tab-away`) 시 무음 방이 아니면 `requestedBgmIdx`/보존 트랙을 `reloadBgm` + `playBgmSound`로 복원하고, 상단 탭 터치 이탈 시 `releaseMenuSnd`를 호출한다. | `Approved (ROP2-B25)` |
| S17-R7-01 (7차) | EventMgr_loadSkyImg(op25) u8(370)-u8(400)=-30 엔딩 하늘 1프레임 붕괴 + 게임오버 90% 급암전 + 스태프롤 80% 밴드 캡 | `EventMgr_loadSkyImg @0x3e2f4`(op25)가 8비트 잘림 `(370 & 0xff) - (400 & 0xff) = -30`으로 정지 시간을 계산해 노멀/트루 엔딩 하늘 정지 연출이 1프레임 만에 끝나며, `GameFrame_drawGameOver` state 2 페이드가 90%(`3*30`)에서 멈춘 뒤 state 3에서 100% 검정으로 급암전되고, `EventMgr_drawStaff` 하단 그라데이션 4밴드가 `[70, 80, 90, 100]`이 아닌 `80%` 캡으로 급출현한다. | 엔딩 연출(하늘 스크롤 정지, 게임오버 페이드아웃, 스태프롤 하단 페이드 밴드)의 산술·경계 오차로 3곳 모두 부자연스러운 급격한 전환이 발생한다. | patched: ROP2-B22 보정 / strict-original: 원본 재현 | `op25` 정지 시간을 16비트 높이 차(최소 50프레임 하한)로 계산하고, 게임오버 state 2 페이드를 `0..100%`로 스케일링하며, 스태프롤 하단 밴드 알파를 상단과 대칭인 `[70, 80, 90, 100]`으로 맞춘다. | `Approved (ROP2-B22)` |
| P2-24 | 엔딩16 ‘농락’ 제목이 흰 배경에 가려지는 문제 | 내부 ID 15에서는 흰 페이드 위에 엔딩16이 주황색으로 보이고, `[농락]`은 흰색이라 읽을 수 없다. | 흰 제목이 흰 배경에 묻힌다. | 기본 `patched`에서는 검은색 제목을 그린다. `strict-original` 모드이거나 `ROP2-B26`을 끄면 제목은 흰색 그대로다. | 흰 배경 위의 `[농락]`만 검은색으로 그린다. 엔딩16은 주황색을 유지한다. | `Approved (ROP2-B26)` |

## 항목별 위치

### P2-S06-18 앱 복귀 때마다 프레임 속도가 20fps(50ms)로 강제된다

- 원본 위치: `MainFrame_ShowNotify` @0x5c048, `MyTimer_setTimer` @0x68c04, `MyTimer_setFrameRateMenu` @0x68b4c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25342`에서 이관) (`ORIGINAL-BUG P2-S06-18` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2OnAppShow의 무조건 setRoP2FrameSliceMs(50) / hostCtx.gameTickMs = 50 / canvas.dataset.rop2FrameSliceMs = '50' 블록을 다시 if (rop2Mini) 안으로 옮기고 P2-S06-18 마커를 제거한다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### P2-S08-11 ResReQ 완료 첫 프레임이 이전 선택지의 회색 펜 색을 물려받는다

- 원본 위치: `ResReQ_Render` @0x74cb4, `HF_SetColor` @0x74d2c
- 포트 재현 지점: `src/packs/rop2/render/title.js:1583` (`ORIGINAL-BUG P2-S08-11` 표시)
- 보정 방법: describeRoP2ResReqDraw의 msgColor에서 frame === 0 ? '#4c4c4c' 분기를 제거하고 항상 p.msg.color를 쓴다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S01-01 (4차) 대화 색상 제어 문자가 데이터 관리 메뉴로 상속되는 공유 HF 펜을 갱신하지 않는 현상

- 원본 위치: `EventMgr_drawTextFrame` @0x3c830, `HF_GetColorBy` @0x52a78, `GameFrame_drawUIBack` @0x44424, `OptMenu_KeyPressed` @0x47804, `NetMenu_Render` @0x6b9e0, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27897`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27917`에서 이관) (`ORIGINAL-BUG P2-S01-R4-01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)에서 대화 렌더링 후 rop2HfPen.color를 대화 색상으로 덮어쓰지 않고 항상 '#ffffff'로 초기화하거나, src/packs/rop2/ui/menu.js의 createRoP2NetManage 호출 시 fontColor를 '#ffffff'로 고정합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S01-01 (5차) OS 벽시계 역행(rollback) 시 선택지·챕터·플레이타임 시계의 부호 있는 경과 시간 반영

- 원본 위치: `EventMgr_OnMsgEvent` @0x39b9c, `EventMgr_drawSTimer` @0x3d484, `EventMgr_STimerPause` @0x3a25c, `MIDASKernelManager::currentTime` @0x80a14, `GameFrame_PlaytimePause` @0x42f98, `GameFrame_HideNotify` @0x43158, `GameFrame_TimerPause` @0x430c0
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25684`에서 이관), `src/packs/rop2/core/vm.js:2490`, `src/packs/rop2/core/vm.js:4874`, `src/packs/rop2/render/select.js:219`, `src/packs/rop2/ui/host/select.js:49`, `src/packs/rop2/ui/host/select.js:93` (`ORIGINAL-BUG P2-S01-R5-01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppHide/rop2OnAppShow 시계 샘플링을 performance.now() 단조 시계로 전환하거나 pre-hide/hidden 델타에 Math.max(0, ...) 클램프를 복원하고, src/packs/rop2/core/vm.js의 advanceSelectClock·pauseGameTimer·accruePlayTime·accrueChapterTime에서 음수 deltaMs/elapsedMs를 0 이상으로 클램프하며, src/packs/rop2/render/select.js의 rop2SelectTimerValue(elapsedMs < 0 거부 또는 0 클램프) 및 src/packs/rop2/ui/host/select.js의 Math.max(0, ...) 클램프를 복원한다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S01-03 (2차) 씬 로더가 텍스트 뱅크 크기(Sum(len)+count) 대신 Sum(len)+2*count 바이트를 복사하여 힙 버퍼 끝을 count 바이트 초과 읽기함

- 원본 위치: `Interpreter_initialize` @0x56460, `UM_LoadRes` @0x75f98
- 포트 재현 지점: `src/packs/rop2/core/scenario.js:95` (`ORIGINAL-BUG P2-S01-R2-03` 표시)
- 보정 방법: 포트의 `src/packs/rop2/core/scenario.js` `loadRoP2Scenario`는 이미 `maps.json`에서 파싱된 유효 문자열 엔트리(`scene.strings`)만 인덱싱하며 버퍼 초과 읽기를 하지 않으므로 코드 변경이 필요 없다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S01-V02 (2차) 새 대사창이 이전 대사창의 CP949 바이트 단위 페이지 길이(+0x8c)를 그대로 물려받아 첫 tickTextBox 전 연속 OK 두 번 시 바이트 경계로 페이지를 넘기거나 닫음

- 원본 위치: `EventMgr_initTextBox` @0x3a3b8, `EventMgr_setTextBox` @0x3c5a4, `EventMgr_keyPressedInTextBox` @0x3d1f8
- 포트 재현 지점: `src/packs/rop2/host/boot.js:2480`, `src/packs/rop2/render/textbox.js:327` (`ORIGINAL-BUG P2-S01-R2-V02` 표시)
- 보정 방법: `src/packs/rop2/render/textbox.js`의 `rop2OpenTextBox`에서 `pageLen` 초기값을 `stalePageLen` 대신 `0`(또는 `rop2ByteLenPrintable(cells, 0, width, maxLines).span`)으로 설정하면 교정된 동작으로 전환된다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-01 (5차) 시스템 시각이 뒤로 보정되면 시간제한 선택지의 남은 시간이 원작처럼 늘어남

- 원본 위치: `EventMgr_drawSTimer` @0x3d484, `EventMgr_STimerPause` @0x3a25c, `EventMgr_OnMsgEvent` @0x39b9c, `MC_knlCurrentTime` @0x79b6c, `libmidas_bridge.so:ftime` @0x1bc06c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25156`에서 이관), `src/packs/rop2/core/vm.js:4732`, `src/packs/rop2/core/vm.js:4769`, `src/packs/rop2/core/vm.js:4814`, `src/packs/rop2/core/vm.js:4875`, `src/packs/rop2/core/vm.js:5030` (`ORIGINAL-BUG P2-S02-R5-01` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 _drawRoP2SelectTimer·advanceSelectClock·foldSelectTimerWall 및 `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2FoldSelectTimerWall에서 음수 시간 차이와 음수 timerElapsedMs를 Math.max(0, ...)로 하한 고정하거나 performance.now() 단조 시계 기준으로 전환한다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-02 (5차) 수첩 메뉴를 열 때 시스템 시각 역행분이 챕터 타이머와 플레이타임에 그대로 반영됨

- 원본 위치: `GameFrame_KeyProc` @0x44d3c, `GameFrame_TimerPause` @0x430c0, `GameFrame_PlaytimePause` @0x42f98, `libmidas_bridge.so:ftime` @0x1bc06c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27397`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27418`에서 이관) (`ORIGINAL-BUG P2-S02-R5-02` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 openRoP2NativeMenu에서 chapFracMs와 playFracMs 계산을 Math.max(0, Math.floor(...)) 및 > 0 조건으로 복원하거나 단조 시계 샘플을 사용한다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-03 웹 게임 백그라운드 전환 시 EventMgr 소유의 선택지 제한시간, 챕터 타이머, 플레이타임 시계가 정지되지 않는 원작 버그

- 원본 위치: `EventMgr_HideNotify` @0x39958, `EventMgr_ShowNotify` @0x3995c, `EventMgr_OnMsgEvent` @0x39b9c, `EventMgr_drawSTimer` @0x3d484, `QuikSave_OnMsgOpen` @0x45b48, `QuikSave_Render` @0x4667c, `EventMgr_Render` @0x3fcd0
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25237`에서 이관) (`ORIGINAL-BUG P2-S02-03` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow에서 EventMgr이 활성화되어 있을 때 hiddenGapMs를 advanceSelectClock, accruePlayTime, accrueChapterTime에 전달하지 않도록 해당 블록을 제거하거나 주석 처리합니다.
- 상태: Approved (ROP2-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-08 스프라이트 충돌 박스의 X 오프셋이 -1일 때 유효한 충돌 영역이 비활성화되는 원작 버그

- 원본 위치: `SP_loadSprite` @0x72440, `Objects_getEvtObjCol` @0x6d3f8, `Cursor_checkObject` @0x306fc, `EventMgr_setObjScript` @0x3ae14
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:21806`에서 이관) (`ORIGINAL-BUG P2-S02-08` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2WorldObjects에서 colX === -1 체크를 복원하여 col.colX === -1일 때 빈 사각형 { x: 0, y: 0, w: 0, h: 0 }을 생성하도록 수정합니다.
- **2026-12-17 보정 반영** `colX === -1` 일괄 무효화는 유효한 첫 셀 충돌 박스까지 가릴 수 있으므로, 현재 `ROP2-B17` 구현은 `resolvePlacedSpriteCollision`(`src/packs/rop2/render/sprite.js`, 보정 항목 `Objects_getEvtObjCol:preserve-mixed-first-cell-box`)에서 배치별 혼합 센티넬(첫 셀 유효 박스 + 후속 셀 `colX === -1`) 중 상호작용 가능 배치(`eventId >= 0 && eventId !== 0xfc19`)의 첫 유효 셀 충돌 박스를 복원한다. 씬 69 `event 13`(`sno/SPR_NO_164`)에서 맨손 조사(스위치 `382`) 이후 `action 2`로 전환될 때 첫 유효 셀 박스를 유지해 `item 88`·`actor 5` 상호작용으로 스위치 `303`에 도달할 수 있게 하며, 비상호작용 `-999` 유령 충돌체(`S19-11`)는 계속 제거한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-V01 (2차) 방 제목 배너(op48)가 떠 있는 동안 앱을 백그라운드로 보내면 챕터 제한 시간과 플레이 시간이 계속 흘러간다

- 원본 위치: `EventMgr_OnMsgEvent` @0x39b9c, `MainFrame_GameHideNotifySM` @0x5c01c, `MainFrame_GameShowNotifySM` @0x5bfe8, `EventMgr_onFunctions` @0x3ec18, `GameFrame_getCurRemainTime` @0x43058, `GameFrame_PlaytimePause` @0x42f98
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25239`에서 이관) (`ORIGINAL-BUG P2-S02-R2-V01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2OnAppShow의 숨은 구간 충전 가드에서 `snap.wait !== 'minigame'` 조건에 `snap.wait !== 'title'`을 다시 추가하면 op48 배너 동안의 챕터/플레이 시간 충전이 멈춘다. src/packs/rop2/core/vm.js:1652의 wait='title' 배너 팔과 rop2Pump의 rop2AppHidden 정지(frame freeze)는 그대로 두면 된다.
- 상태: Approved (ROP2-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-V01 (5차) 방 타이머 렌더링 중 두 번째 시계 샘플이 역행하면 타이머 만료가 유예되고 남은 시간이 늘어남

- 원본 위치: `GameFrame_drawTimer` @0x45108, `GameFrame_getCurRemainTime` @0x43058, `EventMgr_setParam1` @0x3b0b0
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:22116`에서 이관), `src/packs/rop2/core/vm.js:2696` (`ORIGINAL-BUG P2-S02-R5-V01` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 pollRoomTimer에서 allowSignedExtra를 false로 두고 sampledExpiryExtra/renderDeltaMs의 음수 증분을 0으로 제한하며, `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2PollRoomTimerAfterInput에서 Math.max(0, ...) 및 Math.max(chapAnchor, wallAt)로 복원한다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-V02 (5차) 챕터 경고 알람 일시정지 시 세 번째 시계 샘플 역행으로 음수 경과 시간이 누적됨

- 원본 위치: `GameFrame_drawTimer` @0x45108, `GameFrame_TimerPause` @0x430c0, `EventMgr_onConditions` @0x3f1c0
- 포트 재현 지점: `src/packs/rop2/core/vm.js:2491`, `src/packs/rop2/core/vm.js:2765` (`ORIGINAL-BUG P2-S02-R5-V02` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 pauseGameTimer에서 t.elapsedMs = Math.max(0, t.elapsedMs + extra)로 0 하한을 두고 pollTimer의 alarmRemainMs 계산을 Math.max(0, t.limitMs - t.elapsedMs)로 복원한다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-01 (2차) Objects_setMotion(kind 3)이 오브젝트 자신의 스프라이트 리소스 슬롯이 아니라 리소스 테이블 슬롯 [오브젝트 인덱스]의 셀 카운터(+0x44)를 0으로 초기화함

- 원본 위치: `Objects_setMotion` @0x6d2b4, `Objects_loadObject` @0x6dbb4, `Objects_drawObject` @0x6d6b4
- 포트 재현 지점: `src/packs/rop2/core/vm.js:2273`, `src/packs/rop2/render/room.js:197` (`ORIGINAL-BUG P2-S03-R2-01` 표시)
- 보정 방법: src/packs/rop2/render/room.js의 planRoomSprites 내 kind-3 objectMotion 전처리 루프(186행 부근)에서 `const resetOrd = i;`를 `const resetOrd = spriteResOrdinal(spriteList[i].resourceId);`로 변경한다(동일 리소스를 공유하는 복수 배치까지 분리하려면 kind-3의 `isKind3` 분기에서 `resState` 대신 배치별 `state`를 사용하도록 함께 전환).
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-09 대화 프레임에서 효과 스프라이트가 두 번 렌더링 및 진행됨

- 원본 위치: `EventMgr_Render` @0x3fb08, `EventMgr_drawEffSprite` @0x3be48
- 포트 재현 지점: `src/packs/rop2/host/boot.js:2061`, `src/packs/rop2/core/vm.js:4244` (`ORIGINAL-BUG P2-S03-09` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 advanceEvtSprFrame에서 if (talk) this.stepEvtSprSlots(1); 호출을 제거하고, src/packs/rop2/host/boot.js에서 if (isTalk && !skyGate) 블록의 두 번째 paintEffectSlots 호출을 제거합니다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-V01 (2차) Map_setMapDelete가 이미 활성화된 상태에서 들어온 반복 'on' 요청을 무시하여 맵 삭제 구간의 색상 변경이 반영되지 않음

- 원본 위치: `Map_setMapDelete` @0x5cc74, `EventMgr_setScreenEffect` @0x3ac78, `Map_drawMap` @0x5f0a8
- 포트 재현 지점: `src/packs/rop2/core/vm.js:3499` (`ORIGINAL-BUG P2-S03-R2-V01` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 setMapDelete(onByte, param)(2954행)에서 `if (this.mapDelete.on === on) return;`을 `if (!on && this.mapDelete.on === 0) return;`으로 바꾸거나 제거하여 `on === 1`일 때 항상 `this.mapDelete.color = param >>> 0;`가 실행되게 한다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S04-04 대화 프레임에서 이펙트 스프라이트가 두 번 합성되는 원작 버그

- 원본 위치: `EventMgr_Render` @0x3fb08
- 포트 재현 지점: `src/packs/rop2/render/effects.js:178` (`ORIGINAL-BUG P2-S04-04` 표시)
- 보정 방법: src/packs/rop2/host/boot.js의 renderRoom에서 isTalk 조건으로 실행되는 passIndex: 1 렌더링 블록을 제거하고, src/packs/rop2/core/vm.js의 advanceEvtSprFrame에서 if (talk) this.stepEvtSprSlots(1) 호출을 제거합니다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S04-06 카메라 톤 블렌드에서 알파가 0일 때도 프레임버퍼가 어두워지는 원작 버그

- 원본 위치: `Map_setToneAlpha` @0x5cd7c, `DM_FillRectBlendingAlphaRGB` @0x34024
- 포트 재현 지점: `src/packs/rop2/render/effects.js:1438` (`ORIGINAL-BUG P2-S04-06` 표시)
- 보정 방법: src/packs/rop2/render/effects.js의 paintCameraFxOverlay에서 op.alpha255 === 0일 때 dmFillRectBlendingAlphaRGB 호출을 건너뛰도록 가드를 추가합니다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S04-09 서클 클로즈가 반지름 100픽셀을 남긴 채 갑자기 검은 화면으로 전환되는 원작 버그

- 원본 위치: `Map_setCircleOnOff` @0x5cb8c, `Map_procCamera` @0x60698, `DM_ProcLcdShape` @0x3785c
- 포트 재현 지점: `src/packs/rop2/core/vm.js:3929`, `src/packs/rop2/render/effects.js:1157` (`ORIGINAL-BUG P2-S04-09` 표시)
- 보정 방법: src/packs/rop2/core/vm.js의 setCircleOnOff에서 count를 10 대신 Math.ceil(200 / step)인 20으로 설정하여 반지름 0까지 닫히도록 변경합니다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S04-V01 (2차) op18 지도 효과 재그리기가 기준 프레임 셀이 아니라 이미 진행된 다음 셀을 그린다

- 원본 위치: `EventMgr_Render` @0x3fb08, `Map_EffdrawMap` @0x5e64c, `Objects_drawObject` @0x6d6b4, `SP_drawSpriteEff` @0x71a20
- 포트 재현 지점: `src/packs/rop2/host/boot.js:1998`, `src/packs/rop2/render/room.js:276` (`ORIGINAL-BUG P2-S04-R2-V01` 표시)
- 보정 방법: src/packs/rop2/render/room.js의 planPlacement에서 effectRedraw 분기를 지우고(또는 state.cell 대신 state.drawnCell을 쓰고 state.cell 되쓰기를 생략), src/packs/rop2/host/boot.js의 op18 planRoomSprites 호출에서 effectRedraw: true를 제거하면 된다. 그러면 op18 패스가 기준 셀을 그려 잔상이 사라진다(원래 APK와는 달라짐). 호스트 재그리기 규칙(src/packs/rop2/host/boot.js advanceRoomTick의 effectOn/래치 시그니처, line 2041 부근)은 그대로 두어도 된다: 네이티브도 op18 래치가 켜져 있는 동안 매 프레임 렌더하므로, 교정 후에는 매 프레임 같은 셀을 다시 그릴 뿐 화면 차이는 없다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-01 (3차) 카메라 중앙 재정렬(Cursor_moveCenter) 후 이전 가장자리 이동 커서가 그대로 남는 현상

- 원본 위치: `Cursor_moveCenter` @0x311d0, `Cursor_checkObject` @0x306fc, `Map_procCamera` @0x60698, `Cursor_doingOkKey` @0x30dd4
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:21659`에서 이관), `src/packs/rop2/core/camera.js:201` (`ORIGINAL-BUG P2-S05-R3-01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2BindNavToVmBlocks 내 nav.cursor getter에서 recenteredObjectOnly 분기를 제거하고 항상 cursorRefreshRoP2({ ...held, x: live.x, y: live.y }, session.getRoomCamera(), nav.view, rop2WorldData())를 호출하도록 변경합니다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-03 (3차) 메뉴 복귀 등 첫 프레임(SetFirstDraw)에서 인덱스 1 이상의 열린 문 확인 입력이 취소되고 OK 래치가 굳는 현상

- 원본 위치: `GameMenu_Close` @0x49940, `GameFrame_Process` @0x458b4, `Cursor_pressOkKey` @0x30c2c, `Cursor_checkObject` @0x306fc
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:24635`에서 이관) (`ORIGINAL-BUG P2-S05-R3-03` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2GameSlice 안에서 if (rop2FirstDrawPending && ...) 블록을 rop2WorldTouchFrameHead() 및 rop2GameFrameKeyProcFrame(animSnap) 호출 앞으로 이동합니다.
- **2026-12-17 보정 반영** `src/packs/rop2/host/boot.js`가 `cursorHandoffRescan`을 노출하지 않아 `src/packs/rop2/host/frame-loop.js`의 기존 호출이 건너뛰어졌다. 이제 `boot.js`에서 연결해 `patched` 모드에서 `ROP2-B05`(`GameFrame_Process:first-draw-before-keyproc`)가 터치와 `KeyProc`보다 먼저 첫 프레임 재검사를 실행한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B05) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-04 (2차) 월드 0/3 키가 모달을 열기 전에 챕터 시계를 멈추고, 퀵메뉴가 거부되어도 되돌리지 않는다

- 원본 위치: `GameFrame_KeyProc` @0x44d3c, `GameFrame_TimerPause` @0x430c0, `QuickMenu_OnMsgOpen` @0x7090c, `GameFrame_Process` @0x458b4, `QuikSave_OnMsgOpen` @0x45b08
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:22238`에서 이관) (`ORIGINAL-BUG P2-S05-R2-04` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2GameFrameKeyArm에서 code === 0x33(그리고 0x30) 분기의 pauseGameTimer(true) 호출을 rop2OpenQuickMenu()/rop2WorldQuikSave()가 성공한 뒤로 옮기거나, 'quickmenu:refused' 반환 직후 rop2VmFn('pauseGameTimer').call(rop2.session, false)로 되돌린다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-04 (3차) 커서 중앙 배치(Cursor_moveCenter) 시 커서가 방 세로 중앙보다 50픽셀 아래에 놓이는 현상

- 원본 위치: `Cursor_initValue` @0x3126c, `Cursor_moveCenter` @0x311d0, `Cursor_drawCursor` @0x30eb8
- 포트 재현 지점: `src/packs/rop2/core/camera.js:199`, `src/packs/rop2/core/cursor.js:148`, `src/packs/rop2/core/cursor.js:763` (`ORIGINAL-BUG P2-S05-R3-04` 표시)
- 보정 방법: src/packs/rop2/core/cursor.js의 cursorStartPointRoP2에서 view.dp.y 가산을 제거해 y: view.camY + (view.showH >> 1)로 바꾸고, src/packs/rop2/core/camera.js의 cursorMoveCenter에서 v.dpY 가산을 제거해 cur.y = s16(cam.camY + (s16(v.showH) >> 1))로 변경합니다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-06 (2차) 아이템을 든 채 1 키로 커서를 바꾸면 취소된 확인 애니메이션의 OK 래치가 남아 이후 OK 키가 먹통이 된다

- 원본 위치: `Cursor_changeCursor` @0x30198, `Cursor_pressOkKey` @0x30c2c, `Cursor_forTouchMoveY` @0x315fc, `Cursor_moveAndCheck` @0x31c94
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:22393`에서 이관) (`ORIGINAL-BUG P2-S05-R2-06` 표시)
- 보정 방법: src/packs/rop2/host/boot.js의 toggleRoomCursorType에서 visual: cursorSetMotRoP2(vis, type, 0, 0)을 visual: { ...cursorSetMotRoP2(vis, type, 0, 0), okLatch: 0 }으로 바꿔 커서 타입 전환이 취소한 애니메이션의 okLatch를 즉시 0으로 되돌린다.
- 상태: Approved (ROP2-B06) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-08 (2차) 새 실행의 첫 입력 슬롯이 빈 값(-9999)이 아니라 0으로 시작해, 첫 월드 입력이 버려진다

- 원본 위치: `GameFrame_extern_init` @0x42938, `GameFrame_KeyPressed` @0x43430, `GameFrame_KeyProc` @0x44d3c
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:34` (`ORIGINAL-BUG P2-S05-R2-08` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 startRoP2에서 createRoP2KeyLatch({ processStart: true }) 대신 createRoP2KeyLatch()를 쓰거나, src/packs/rop2/ui/key-latch.js의 processStart 분기(code: processStart ? 0 : ROP2_NOKEY)를 지워 항상 ROP2_NOKEY로 시작하게 한다. 그러면 첫 프레임의 0 소비도 사라진다.
- 상태: Approved (ROP2-B12) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-V02 MainFrame_setTouchPoint의 대기 터치 좌표 x == 0 덮어쓰기 허용

- 원본 위치: `MainFrame_setTouchPoint` @0x5be18, `MainFrame_isTouchState` @0x5bf60
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:198` (`ORIGINAL-BUG P2-S05-V02` 표시)
- 보정 방법: src/packs/rop2/ui/key-latch.js에서 if (latch.touch && latch.touch.x > 0) return false; 를 if (latch.touch && latch.touch.x >= 0) return false; 로 수정
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-V03 GameFrame_KeyPressed와 KeyReleased에서 _isDoubleClick 플래그 미해제

- 원본 위치: `GameFrame_KeyPressed` @0x43430, `GameFrame_KeyReleased` @0x45068, `Cursor_moveAndCheck` @0x31c94
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:88` (`ORIGINAL-BUG P2-S05-V03` 표시)
- 보정 방법: src/packs/rop2/ui/key-latch.js의 rop2GameFrameKeyReleased에서 latch.doubleClick = false; 처리 추가
- 상태: Approved (ROP2-B12) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-01 (4차) 퀵메뉴 텍스트 색상(0xcea32d)이 전역 HF 펜에 남아 미렌더링 네트웍 관리 화면으로 누출됨

- 원본 위치: `QuickMenu_drawItemName` @0x6f368, `GameMenu_Render` @0x49918, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:23841`에서 이관) (`ORIGINAL-BUG P2-S06-R4-01` 표시)
- 보정 방법: paintRoP2QuickMenuPanel에서 rop2HfPen.color를 퀵메뉴의 audit.penColor로 덮어쓰지 않고 기본 흰색('#ffffff')으로 유지하거나, NetMenu_drawBox 렌더링 시 명시적으로 흰색 펜을 설정합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-04 (2차) 조합 실패 화면이 선택한 명령을 '분해'로 표시한다

- 원본 위치: `QuickMenu_Render` @0x70bfc, `QuickMenu_drawCommandLine` @0x70514
- 포트 재현 지점: `src/packs/rop2/ui/quick-menu.js:593` (`ORIGINAL-BUG P2-S06-R2-04` 표시)
- 보정 방법: src/packs/rop2/ui/quick-menu.js의 case 4/5를 분리해, case 4는 `cmdAt(2, itemAt(st, st.q[1]))`, case 5는 `cmdAt(3, itemAt(st, st.q[1]))`로 바꾸면 된다. 그리기 순서와 아이콘·오류 화면은 그대로 둔다.
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-18 앱 복귀(Resume) 시 사용자가 설정한 게임 속도 대신 20fps로 강제 초기화되는 문제

- 원본 위치: `MainFrame_ShowNotify` @0x5c048, `MyTimer_setTimer` @0x68c04, `MyTimer_setFrameRateMenu` @0x68b4c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25342`에서 이관) (`ORIGINAL-BUG P2-S06-18` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow()에서 setRoP2FrameSliceMs(50) 대신 installRoP2DefaultFrameRate()를 호출하도록 변경합니다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-20 효과음 OFF 설정 시에도 메뉴 및 픽업 효과음이 계속 재생되는 문제

- 원본 위치: `OptMenu_setValue` @0x46788, `SM_SetPlayEff` @0x71164, `PlayLoadedEffect` @0x714f8
- 포트 재현 지점: `src/packs/rop2/core/audio.js:662` (`ORIGINAL-BUG P2-S06-20` 표시)
- 보정 방법: src/packs/rop2/core/audio.js의 cue 핸들러에서 sfxEnabled 플래그를 확인하여 false인 경우 인텐트를 추가하지 않고 반환하도록 변경합니다.
- 상태: Approved (ROP2-B09) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-01 (4차) 타이틀 설정 빠른 진입 시 프로세스 HF 펜 대신 회색 펜이 사용되는 문제

- 원본 위치: `Title_Render` @0x3863c, `OptMenu_OnMsgOpen` @0x46d60, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27106`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27306`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27346`에서 이관) (`ORIGINAL-BUG P2-S07-R4-01` 표시)
- 보정 방법: openRoP2TitleOptions 및 rop2TitleOptionsKey에서 공유 rop2HfPen 대신 고정된 기본 색상을 사용하도록 변경합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-02 (3차) 새 게임이 진엔딩 클리어 플래그를 그대로 이어받는다

- 원본 위치: `GameData_LoadGame` @0x42698, `GameData_SaveGame` @0x41750, `LoadFrame_Process` @0x5b7c0, `GameFrame_newGame` @0x45954
- 포트 재현 지점: `src/packs/rop2/ui/host/saves.js:815` (`ORIGINAL-BUG P2-S07-R3-02` 표시)
- 보정 방법: src/packs/rop2/ui/host/saves.js의 beginNewGame에서 saveRun(LOADER_AUTOSAVE_STAMPS) 뒤 state.isFileExist 조건 없이 game.clearCount = 0을 적용하고, 그 값을 자동 저장 레코드에도 반영한다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-02 (4차) 컬렉션 화면 렌더링 후 빠른 다시하기 저장 완료 안내 진입 시 공유 HF 펜 색상이 갱신되지 않는 문제

- 원본 위치: `Collection_Render` @0x744c0, `ResReQ_Render` @0x74a34
- 포트 재현 지점: `src/packs/rop2/ui/host/collection-hub.js:1139` (`ORIGINAL-BUG P2-S07-R4-02` 표시)
- 보정 방법: Collection_Render 및 ResReQ_Render에서 전역 HF 펜 상속 대신 고정된 기본 색상을 명시적으로 지정하도록 변경합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-03 시작 메뉴에서 보이지 않는 추가 터치 영역 4, 5번이 입력되는 원본 버그

- 원본 위치: `StartMenu_checkTouchPoint` @0x73e54, `StartMenu_Render` @0x73f68
- 포트 재현 지점: `src/packs/rop2/render/title.js:484`, `src/packs/rop2/ui/host/title.js:483` (`ORIGINAL-BUG P2-S07-03` 표시)
- 보정 방법: startMenuRowAt에서 ROP2_START_MENU.touchRows 대신 4를 상한으로 사용하도록 변경합니다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-07 타이틀 대기 상태에서 프롬프트 페이드 알파 계산 결과가 버려져 불투명하게 그려지는 원본 버그

- 원본 위치: `Title_Render` @0x3863c
- 포트 재현 지점: `src/packs/rop2/render/title.js:132` (`ORIGINAL-BUG P2-S07-07` 표시)
- 보정 방법: ROP2_TITLE_OVERLAYS의 prompt color 및 press alpha에 계산된 페이드 알파를 동적으로 반영합니다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-08 세이브 확인창에서 방 이름의 마지막 ASCII 문자가 잘리는 원본 버그

- 원본 위치: `NewGame_Render` @0x75650
- 포트 재현 지점: `src/packs/rop2/render/title.js:429` (`ORIGINAL-BUG P2-S07-08` 표시)
- 보정 방법: rop2ConfirmInfoLines에서 rop2TruncatePreviewLine을 제거하고 원본 전체 문자열을 그대로 반환합니다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-13 (2차) 게임 시작 전 컬렉션 인물정보(CharMenu) 화면 복귀 시 해제된 타이틀 BGM 0이 다시 장전·재생됨

- 원본 위치: `CharMenu_OnMsgOpen` @0x2fabc, `MainFrame_ShowNotifySM` @0x5c014, `MainFrame_GameShowNotifySM` @0x5bfe8, `SM_PlayBg` @0x71618, `CheckAndPlayBGM` @0x7189c
- 포트 재현 지점: `src/packs/rop2/core/audio.js:689`, `src/packs/rop2/ui/host/audio.js:264`, `src/packs/rop2/ui/host/index.js:95` (`ORIGINAL-BUG P2-S07-R2-13` 표시)
- 보정 방법: src/packs/rop2/ui/host/index.js의 resolveRoP2InstalledElementOwner에서 csnap.view === 'char' 분기를 제거해 항상 'Collection'을 반환하도록 바꾸거나, src/packs/rop2/ui/host/audio.js의 ROP2_SHOW_NOTIFY_UNGATED_OWNERS에서 'CharMenu'를 제외해 inGame이 false일 때 showNotify를 전달하지 않도록 변경한다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-30 구매 확인창에서 터치 영역이 그려진 버튼보다 1픽셀 위(Y=311)부터 감지되는 원본 버그

- 원본 위치: `NetMenu_checkTouchPoint` @0x6a368, `NetMenu_drawCash` @0x6b150
- 포트 재현 지점: `src/packs/rop2/render/title.js:1013` (`ORIGINAL-BUG P2-S07-30` 표시)
- 보정 방법: ROP2_CASH_OFFLINE.zones의 y 좌표를 CY + 0x70(312)으로 변경합니다.
- **2026-12-17 보정 반영** `cashOfflineZoneAt`(`src/packs/rop2/render/title.js`)은 `ROP2-B20`(`NetMenu_checkTouchPoint:cash-offline-y312`) 하에서 구매 확인·오프라인 상태 `33`/`34`/`35`의 터치 히트박스를 그려진 버튼 범위 `y = 312..328`(`h - 1` 포함 경계)로 보정하고, `y = 311`부터 그려지는 상세 화면 상태 `31`/`32`는 기존 `y = 311..328` 범위를 유지한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-V01 (3차) 빠른 키보드 재시작이 회색 HF 펜을 '저장했습니다.' 첫 프레임에 물려받는다

- 원본 위치: `ResReQ_OnMsgOpen` @0x73000, `ResReQ_KeyPressed` @0x752d4, `ResReQ_Render` @0x74cf8, `NewGame_Render` @0x759b0
- 포트 재현 지점: `src/packs/rop2/ui/host/title.js:759` (`ORIGINAL-BUG P2-S07-R3-V01` 표시)
- 보정 방법: src/packs/rop2/ui/host/title.js의 resreq 분기에서 state.resreq.penColor를 hfPen.color로 물려받는 대신 '#ffffff'로 고정하고, hfPen.color도 '#ffffff'로 되돌린다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-V01 (4차) 새 게임 시작 시 삭제 알림 중 중단된 세이브의 데이터 관리 진입 판정 문제

- 원본 위치: `NewGame_selectNewGame` @0x753bc, `_midas_funcSdDeleteFile` @0x23114, `GameData_isExistKGData` @0x40cd0, `NetMenu_select` @0x6ca30
- 포트 재현 지점: `src/packs/rop2/ui/host/saves.js:358`, `src/packs/rop2/ui/host/saves.js:914` (`ORIGINAL-BUG P2-S07-R4-V01` 표시)
- 보정 방법: GameData_isExistKGData에서 at 레코드 크기가 RUN_SAVE_BYTES(508바이트)와 일치하는지 확인하도록 조건을 수정합니다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-V02 (4차) 프로필 상세 제목이 프로세스 HF 펜을 상속하지 않고 흰색으로 고정되는 문제

- 원본 위치: `CharDscMenu_Render` @0x2ebd8, `CharDscMenu_drawText` @0x2e90c, `KeywordMenu_drawTitle` @0x2e960
- 포트 재현 지점: `src/packs/rop2/render/collection.js:922`, `src/packs/rop2/ui/host/collection-hub.js:1100` (`ORIGINAL-BUG P2-S07-R4-V02` 표시)
- 보정 방법: CharDscMenu_drawText에서 HF_SetColor(0xffffff)를 KeywordMenu_drawTitle 호출 전으로 이동시킵니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-01 (5차) 세이브 없는 상태에서 게임데이터관리 안내창(NetMenu 상태 6)을 CLR로 빠져나올 때 변경한 환경설정 옵션이 sob에 저장되지 않음

- 원본 위치: `OptMenu_KeyPressed` @0x47804, `NetMenu_select` @0x6ca30, `NetMenu_clearKey` @0x6c858, `NetMenu_KeyPressed` @0x6cc3c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:26844`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27261`에서 이관) (`ORIGINAL-BUG P2-S08-R5-01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 applyRoP2TitleNetManage(26899행 부근) exit-root 분기에서 closeRoP2TitleOptions에 전달하는 saveOptions: saveAck을 saveOptions: true로 바꾸고, executeRoP2MenuIntent의 case 'netmanageHandoff'(26482행 부근)에서 rop2MenuOpt.skipSaveOnExit = true 설정을 제거(또는 rop2MenuOpt.smsAck일 때만 중복 저장 방지용으로 유지)하면 변경된 옵션이 루트 복귀 시에도 저장된다.
- 상태: Approved (ROP2-B11) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-05 (2차) 도움말 본문 터치 영역이 화면에 그려지는 여섯 줄 중 마지막 줄을 포함하지 않는다

- 원본 위치: `HelpMenu_setText` @0x45f28, `MenuFrame_touchPageText` @0x61e60
- 포트 재현 지점: `src/packs/rop2/render/title.js:1121`, `src/packs/rop2/ui/menu.js:1300` (`ORIGINAL-BUG P2-S08-R2-05` 표시)
- 보정 방법: src/packs/rop2/render/title.js의 ROP2_TITLE_HELP_TOUCH.body.h를 62에서 90(212..302 포함)으로 바꾸고, src/packs/rop2/ui/menu.js의 본문 판정 `y >= 212 && y <= 274`도 `y <= 302`로 맞춘다. 두 곳 모두 같은 MenuFrame_initPageText 사각형을 쓴다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-09 (2차) 게임데이타 보호 안내(state 5) 본문 앞 네 줄이 원본의 캡 측정 중심 맞춤 때문에 오른쪽으로 치우친다

- 원본 위치: `NetMenu_drawOkCancel` @0x6ad74, `HF_DrawTextAnchorH2` @0x55188, `HF_GetWidth2` @0x523cc
- 포트 재현 지점: `src/packs/rop2/render/secondary.js:674` (`ORIGINAL-BUG P2-S08-R2-09` 표시)
- 보정 방법: src/packs/rop2/render/secondary.js의 centreWidth 계산과 src/packs/rop2/render/menu.js의 centreWidth 계산에서 rop2HfGetWidthCapped(line, 200) 대신 rop2HfGetWidth(line)을 쓰면 원래의 전체 폭 중심으로 돌아간다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-11 리소스 재요청 완료 안내 첫 프레임 회색 텍스트 버그

- 원본 위치: `ResReQ_Render` @0x74a34
- 포트 재현 지점: `src/packs/rop2/render/title.js:1583` (`ORIGINAL-BUG P2-S08-11` 표시)
- 보정 방법: describeRoP2ResReqDraw에서 frame === 0 조건 검사를 제거하고 항상 p.msg.color(#ffffff)를 사용하도록 변경합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-21 데이터 관리 안내 화면 취소 터치가 확인으로 동작하는 버그

- 원본 위치: `NetMenu_checkTouchPoint` @0x6a368
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27277`에서 이관), `src/packs/rop2/ui/menu.js:1427` (`ORIGINAL-BUG P2-S08-21` 표시)
- 보정 방법: NetMenu 터치 처리 시 secondaryCancelZoneAt 검사를 먼저 수행하여 취소 영역인 경우 CLR 키를 처리하도록 수정합니다.
- 상태: Approved (ROP2-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-28 환경설정에서 빠른 키 입력으로 데이터 관리 진입 시 안내 문구 회색 텍스트 버그

- 원본 위치: `OptMenu_Render` @0x49110, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27344`에서 이관), `src/packs/rop2/render/menu.js:1082`, `src/packs/rop2/render/secondary.js:662`, `src/packs/rop2/ui/menu.js:1148` (`ORIGINAL-BUG P2-S08-28` 표시)
- 보정 방법: describeRoP2NetManageDraw 및 netManageDraws에서 fontColor 상속을 제거하고 항상 #ffffff를 사용하도록 변경합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-06 저장 미리보기 첫 줄이 방 제목의 마지막 ASCII 글자를 빠뜨린다

- 원본 위치: `NewGame_Render` @0x75650, `HF_DrawTextAnchorH2` @0x55188
- 포트 재현 지점: `src/packs/rop2/render/title.js:430` (`ORIGINAL-BUG P2-S09-06` 표시)
- 보정 방법: src/packs/rop2/render/title.js의 rop2ConfirmInfoLines에서 rop2TruncatePreviewLine(rawLine0) 호출을 없애고 rawLine0를 그대로 첫 줄로 사용한다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-13 Restart 완료 첫 프레임이 직전 회색 펜을 이어받는다

- 원본 위치: `ResReQ_Render` @0x74a34, `ResReQ_KeyPressed` @0x752d4
- 포트 재현 지점: `src/packs/rop2/render/title.js:1584` (`ORIGINAL-BUG P2-S09-13` 표시)
- 보정 방법: src/packs/rop2/render/title.js의 describeRoP2ResReqDraw에서 state1 frame===0에 '#4c4c4c'를 고르는 분기를 없애고 항상 '#ffffff'를 사용한다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-31 데이터 관리 안내의 보이는 Cancel 영역을 터치해도 OK로 처리된다

- 원본 위치: `NetMenu_checkTouchPoint` @0x6a368, `NetMenu_Render` @0x6b9e0
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27278`에서 이관) (`ORIGINAL-BUG P2-S09-31` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2TitleOptionsTap에서 netmanage 분기 앞에 secondaryCancelZoneAt(lx, ly) 검사를 두고, 걸리면 netManageKey(state, 'CLR')을 적용한다. 인게임 메뉴의 같은 경로(src/packs/rop2/ui/menu.js)도 동일하게 바꾼다.
- 상태: Approved (ROP2-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-37 SMS 실패 안내 첫 프레임이 직전 회색 펜을 이어받는다

- 원본 위치: `NetMenu_drawOk` @0x6ac60, `NetMenu_drawOkCancel` @0x6ad74, `NetMenu_Render` @0x6b9e0
- 포트 재현 지점: `src/packs/rop2/render/secondary.js:663`, `src/packs/rop2/ui/net-manage.js:303` (`ORIGINAL-BUG P2-S09-37` 표시)
- 보정 방법: src/packs/rop2/ui/net-manage.js의 netManageBodyPen이 상속 펜을 반환하지 않고 항상 '#ffffff'를 반환하게 하고, describeRoP2NetManageDraw의 state23 bodyPen 분기를 제거한다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-01 (2차) 선택지 위에서 연 수첩을 닫아도 ShowNotify 이후의 50ms(20fps) 프레임 속도가 그대로 유지됨 (저장된 게임 속도가 복구되지 않음)

- 원본 위치: `GameMenu_Close` @0x49940, `EventMgr_isSelectPopup` @0x397d8, `GameFrame_SetElementFunc` @0x432f4, `MyTimer_setFrameRateDefault` @0x68b2c, `MyTimer_setTimer` @0x68c04
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:26408`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27696`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:28195`에서 이관) (`ORIGINAL-BUG P2-S10-R2-01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 세 닫기 지점(키보드 23111, 터치 23484, endRender 22361의 ORIGINAL-BUG P2-S10-R2-01 마커 다음 줄)에서 조건식의 `&& !overSelect`를 제거하면 선택지 위에서도 installRoP2DefaultFrameRate()와 audio 'gameFrameSetElement'가 실행된다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-02 (3차) 타이머 없는 선택지에서 앱을 숨겨도 플레이타임이 계속 흐른다

- 원본 위치: `EventMgr_setSelect` @0x3c6c4, `EventMgr_OnMsgEvent` @0x39bb8, `MainFrame_GameHideNotifySM` @0x5c01c, `MainFrame_GameShowNotifySM` @0x5bfe8, `GameFrame_PlaytimePause` @0x42f98
- 포트 재현 지점: `src/packs/rop2/core/vm.js:4898` (`ORIGINAL-BUG P2-S10-R3-02` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2OnAppHide의 hideSnap.wait==='select' 분기에서 timerTotalSec<=0이면 rop2.playtimePaused=true와 rop2VmFn('pausePlayTime').call(rop2.session, true)를 호출하고, rop2OnAppShow의 같은 조건에서 pausePlayTime(false)와 lastClockSampleAt=showAt 재앵커를 수행한다. 선택지 시계 자체는 untimed라 0으로 유지된다.
- 상태: Approved (ROP2-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-04 15초 제한시간 선택지가 내림 표시 초가 0에 도달하자마자 확정됨

- 원본 위치: `EventMgr_drawSTimer` @0x3d7f4
- 포트 재현 지점: `src/packs/rop2/render/select.js:223` (`ORIGINAL-BUG P2-S10-04` 표시)
- 보정 방법: src/packs/rop2/render/select.js rop2SelectTimerValue에서 expired 판정을 displaySeconds <= 0 대신 remaining <= 0으로 변경합니다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S10-04 (3차) 터치로 연 선택지 노트북에서 선택지 타이머가 계속 흘러 자동 확정된다

- 원본 위치: `EventMgr_Render` @0x3fcb8, `EventMgr_drawSelect` @0x3da94, `EventMgr_STimerPause` @0x3a25c, `EventMgr_drawSTimer` @0x3d728, `MenuFrame_selectClear` @0x61c28
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:24096`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:26073`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:27590`에서 이관) (`ORIGINAL-BUG P2-S10-R3-04` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) openRoP2SelectMenuOverSelect의 touchOrigin 경로에서 rop2.enteredEventRenderBeforeMenu=true를 세우지 않고, rop2GameSlice의 enteredEventRenderBeforeMenu 분기(선택지 렌더 재진입과 paintingEnteredEventBeforeMenu 페인트)를 제거하면 키보드 CLR과 같은 정지 동작이 된다. 더 작게 고치려면 진입 렌더의 drawSelect 재개 직후 rop2VmFn('setSelectTimerPaused').call(rop2.session, true)로 다시 멈춘다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-04 (4차) 인물 프로필 상세 화면 고속 진입 시 제목 색상이 이전 HFont 펜 색상을 상속하는 문제

- 원본 위치: `CharMenu_drawBg` @0x2f874, `CharDscMenu_drawText` @0x2e90c, `CharDscMenu_Render` @0x2ebd8
- 포트 재현 지점: `src/packs/rop2/render/menu.js:793` (`ORIGINAL-BUG P2-S10-R4-04` 표시)
- 보정 방법: src/packs/rop2/render/menu.js의 charDscLeafDraws에서 num-title의 color를 menu.pen 대신 고정값 '#ffffff'로 전달합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-05 (4차) 빈 키워드 상세 화면에서 커서 255일 때 제목 번호가 00 대신 256으로 표시되는 문제

- 원본 위치: `KeywordMenu_KeyPressed` @0x5ac30, `KeywordMenu_drawTitle` @0x594e8
- 포트 재현 지점: `src/packs/rop2/render/menu.js:2037` (`ORIGINAL-BUG P2-S10-R4-05` 표시)
- 보정 방법: src/packs/rop2/render/menu.js의 num-title 서식화에서 & 0xff 마스크 대신 커서 범위를 검사하거나 원래 번호를 유지합니다.
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-06 (4차) 빈 키워드 상세 화면에서 좌우 방향키 탐색이 작동하지 않던 문제

- 원본 위치: `KeywordDscMenu_KeyPressed` @0x5af10, `KeywordDscMenu_DscLeftRight` @0x58fc4
- 포트 재현 지점: `src/packs/rop2/ui/menu.js:897` (`ORIGINAL-BUG P2-S10-R4-06` 표시)
- 보정 방법: src/packs/rop2/ui/menu.js의 keyword-dsc 좌우 키 처리에서 total > 0 검사를 유지하고 else 블록의 비보호 연산을 제거합니다.
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-11 키워드 메뉴 첫 줄에서 위 방향키 입력 시 프레임 렌더링 간격 동안만 카테고리 포커스가 유지됨

- 원본 위치: `KeywordMenu_KeyPressed` @0x5ae18, `KeywordMenu_KeyPressedInTab` @0x5a9ac, `KeywordMenu_Render` @0x5a84c
- 포트 재현 지점: `src/packs/rop2/ui/menu.js:950`, `src/packs/rop2/ui/menu.js:1871` (`ORIGINAL-BUG P2-S10-11` 표시)
- 보정 방법: src/packs/rop2/ui/menu.js beginRender에서 state.kwTab = 0으로 초기화하는 코드를 제거하고, 사용자의 명시적 포커스 이동 시에만 kwTab을 변경하도록 합니다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-V01 빈 키워드 카테고리에서 비정상 커서 이동 및 세부 내용 진입이 허용됨

- 원본 위치: `GameData_initSwitch` @0x407bc, `KeywordMenu_KeyPressed` @0x5ac30, `KeywordDscMenu_selectKeyword` @0x58ebc, `KeywordDscMenu_drawText` @0x59618, `MenuFrame_ReleaseRes` @0x63a94
- 포트 재현 지점: `src/packs/rop2/render/menu.js:731`, `src/packs/rop2/ui/menu.js:957`, `src/packs/rop2/ui/menu.js:1121` (`ORIGINAL-BUG P2-S10-V01` 표시)
- 보정 방법: src/packs/rop2/ui/menu.js의 move 및 confirm에서 total <= 0일 때 입력을 거부하도록 가드를 유지합니다.
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-V01 (4차) 선택지 닫힘 페이드 중 닫힌 텍스트 상자를 틱하여 pageLen을 0으로 초기화하고 다음 대사의 첫 OK 동작을 변경하는 문제

- 원본 위치: `EventMgr_tickMovie` @0x3dfb8, `EventMgr_tickTextBox` @0x3dc94, `EventMgr_keyPressedInTextBox` @0x3d1f8
- 포트 재현 지점: `src/packs/rop2/render/menu.js:731`, `src/packs/rop2/ui/menu.js:957`, `src/packs/rop2/ui/menu.js:1121` (`ORIGINAL-BUG P2-S10-V01` 표시)
- 보정 방법: src/packs/rop2/host/boot.js 및 src/packs/rop2/render/textbox.js에서 tb.closed 시 tb.pageLen = 0 초기화를 제거하고, 새 대사 진입 시 첫 페이지 길이를 즉시 계측합니다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-04 2개 결과 아이템 조합 후 선택 커서가 생성된 아이템 범위를 초과하는 현상

- 원본 위치: `ItemPop_processItemMerge` @0x57f4c, `ItemMenu_checkGetItemList` @0x581f4, `ItemMenu_KeyPressed` @0x58a4c
- 포트 재현 지점: `src/packs/rop2/ui/item-menu.js:240` (`ORIGINAL-BUG P2-S11-04` 표시)
- 보정 방법: src/packs/rop2/ui/item-menu.js의 processItemMerge에서 r1 !== -1인 경우 st.sel을 countAll(bag) - 2로 설정합니다.
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-19 퀵 인벤토리 좌측 미리보기 인덱스가 음수 랩 어라운드 시 11을 더해 11번 슬롯이 누락되는 현상

- 원본 위치: `QuickMenu_getItemIdx` @0x6e3f4, `QuickMenu_drawInven` @0x6f40c
- 포트 재현 지점: `src/packs/rop2/ui/quick-menu.js:649` (`ORIGINAL-BUG P2-S11-19` 표시)
- 보정 방법: src/packs/rop2/ui/quick-menu.js의 quickItemIdx에서 s8(r) < 0 분기 시 (r + 0xb) 대신 (r + 0xc)를 더합니다.
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-V01 퀵 전달 캐릭터 선택 창에서 방향키 좌측이 아이템을 뒤가 아닌 앞으로 순환시키는 현상

- 원본 위치: `QuickMenu_PassKey` @0x6f750, `MenuFrame_shiftCurSel3` @0x6126c
- 포트 재현 지점: `src/packs/rop2/ui/quick-menu.js:422` (`ORIGINAL-BUG P2-S11-V01` 표시)
- 보정 방법: src/packs/rop2/ui/quick-menu.js의 passKey에서 `code === 0x34 \|\| code === -3`일 때 -3을 반환하도록 수정합니다.
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-01 키워드 메뉴 렌더링 시 카테고리 탭 포커스가 그리드 포커스로 강제 리셋됨

- 원본 위치: `KeywordMenu_Render` @0x5a830
- 포트 재현 지점: `src/packs/rop2/ui/host/collection-hub.js:1048` (`ORIGINAL-BUG P2-S12-01` 표시)
- 보정 방법: paint()의 keyword 뷰 렌더링 시 state.gridFocus = true 강제 설정을 제거하고 사용자의 gridFocus 상태를 유지함.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-02 (2차) 키워드 첫 줄에서 UP 입력 시 렌더링 프롤로그가 _keyWordTab을 즉시 초기화하여 카테고리 포커스 화면이 표시되지 않음

- 원본 위치: `KeywordMenu_Render` @0x5a830, `MainFrame_KeyPressed` @0x5b834
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27707`에서 이관), `src/packs/rop2/ui/menu.js:1872` (`ORIGINAL-BUG P2-S12-R2-02` 표시)
- 보정 방법: src/packs/rop2/ui/menu.js의 beginRender()에서 `if (state.open && !state.overview && state.installed === 2 && !state.sub && state.kwTab) state.kwTab = 0;` 초기화를 제거하면 다음 정규 메뉴 프레임에서도 kwTab = 1과 카테고리 포커스 UI가 유지된다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-02 (4차) 컬렉션 및 공책 자식 렌더러가 설정한 전역 HF 펜 색상이 다른 화면으로 유출되는 현상

- 원본 위치: `Collection_Render` @0x744c0, `CharMenu_drawBg` @0x2f874, `KeywordMenu_Render` @0x5a830, `EndMenu_drawBg` @0x73624, `CharInfoMenu_drawBg` @0x2ee84, `CharDscMenu_drawText` @0x2e90c
- 포트 재현 지점: `src/packs/rop2/render/collection.js:923`, `src/packs/rop2/ui/host/collection-hub.js:1140` (`ORIGINAL-BUG P2-S12-R4-02` 표시)
- 보정 방법: src/packs/rop2/ui/host/collection-hub.js의 paint 완료 시점 및 src/packs/rop2/render/collection.js의 detail 렌더링 시 titleColor를 항상 '#ffffff'로 고정하고 hfPen.color를 덮어쓰지 않도록 수정.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-01 타이밍 미니게임에서 타이머가 최대 999ms 남았음에도 조기 실패 처리됨

- 원본 위치: `MiniGame_Timing_drawTimer` @0x65d2c
- 포트 재현 지점: `src/packs/rop2/core/minigames/timing.js:225` (`ORIGINAL-BUG P2-S13-01` 표시)
- 보정 방법: src/packs/rop2/core/minigames/timing.js의 `if (secs === 0) setPopup(s, 'failure');`를 남은 밀리초 기반 검사(예: timer.remaining(s.nowMs) <= 0)로 변경합니다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S13-02 타이밍 미니게임에서 커맨드 완료 애니메이션 중 추가 키 입력 시 표시되지 않은 커맨드에 대해 HP 차감

- 원본 위치: `MiniGame_Timing_pressKey` @0x6430c
- 포트 재현 지점: `src/packs/rop2/core/minigames/timing.js:128` (`ORIGINAL-BUG P2-S13-02` 표시)
- 보정 방법: src/packs/rop2/core/minigames/timing.js의 `pressKey` 함수 시작 부분에 `if (s8(s, O.pos) >= s8(s, O.seqLen) \|\| u8(s, O.roundDone)) return;` 가드를 추가합니다.
- **2026-12-17 추가 관찰** 미니게임 8번에서 다섯 키를 모두 입력한 직후 키를 한 번 더 누르면 원본은 `pos=5`에서 경계를 넘는다. `flag[5]`가 체력 바이트 `+0x56`을 덮고 `frame[5]`가 첫 판정 바이트 `+0x51`을 0으로 만든다. 기존 `ROP2-B13`(`MiniGame_Timing_pressKey:post-round-guard`)이 이 입력을 차단한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-06 미니게임 팝업 상태에서 앱 복귀 시 챕터 타이머가 일시정지 해제되어 시간이 흐르는 버그

- 원본 위치: `MiniGame_SetElementFunc` @0x67d40, `GameFrame_ShowNotify` @0x43138
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:24264`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:24270`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:25351`에서 이관) (`ORIGINAL-BUG P2-S13-06` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow에서 미니게임 팝업이 열려 있는 경우 pauseGameTimer(false) 호출을 생략하고 정지 상태를 유지합니다.
- 상태: Approved (ROP2-B08) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-07 아날로그 자물쇠 회전 애니메이션의 마지막 셀 누락 및 1프레임 동안 숫자 공백 발생 버그

- 원본 위치: `MiniGame_Ana_Render` @0x67784, `SP_getMaxFrame` @0x719b4
- 포트 재현 지점: `src/packs/rop2/core/minigames/ana.js:112` (`ORIGINAL-BUG P2-S13-07` 표시)
- 보정 방법: src/packs/rop2/core/minigames/ana.js의 if (s8(s.frame) < ANA_SPIN_MAX_FRAME)을 <= ANA_SPIN_MAX_FRAME으로 수정합니다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-08 아날로그 자물쇠 행 경계 터치 시 현재 선택된 행 건너뜀으로 인해 행 선택이 번갈아 전환되는 버그

- 원본 위치: `MiniGame_checkTouchPoint` @0x643e8
- 포트 재현 지점: `src/packs/rop2/core/minigames/touch.js:36` (`ORIGINAL-BUG P2-S13-08` 표시)
- 보정 방법: src/packs/rop2/core/minigames/touch.js의 anaWalk에서 row.h = 0x14로 하거나 if (s.cursor === i) return { s, key: null };로 변경합니다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-V01 미니게임 진행 중 앱 복귀 시 설정된 게임 속도 대신 강제로 20 fps(50ms)로 고정되는 현상

- 원본 위치: `MainFrame_ShowNotify` @0x5c048, `MyTimer_setTimer` @0x68c04, `MyTimer_setFrameRateMenu` @0x68b4c, `MiniGame_SetElementFunc` @0x67d40
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25345`에서 이관) (`ORIGINAL-BUG P2-S13-V01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow에서 if (rop2Mini) 블록 내의 setRoP2FrameSliceMs(50) 호출을 제거합니다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-V01 (2차) 미니게임 로더(op20) 도중 백그라운드로 가면 숨겨진 시간이 플레이타임에 그대로 합산된다 (포트 마커: P2-S13-R2-V01)

- 원본 위치: `LoadFrame_SetElementFunc` @0x5b53c, `MiniGame_LoadMiniGame` @0x67ce0, `GameFrame_PlaytimePause` @0x42f98, `GameFrame_HideNotify` @0x43158, `MiniGame_SetElementFunc` @0x67d40
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25345`에서 이관) (`ORIGINAL-BUG P2-S13-V01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2OnAppShow 안의 'ORIGINAL-BUG P2-S13-R2-V01' 마커 바로 아래 if 블록(wait === 'minigame' && (!rop2Mini \|\| rop2Mini.slices === 0) 일 때 loaderGapMs를 accruePlayTime으로 더하는 블록) 전체를 삭제하면 로더 구간의 숨김 시간이 플레이타임에서 제외된다.
- 상태: Approved (ROP2-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-01 밸런스 미니게임에서 오른쪽 벽 반동 직후 3프레임 동안 커서가 오른쪽으로 이동

- 원본 위치: `MiniGame_Balance_drawTimer` @0x66944, `MINI_BALANCE_DEFAULT_VALUE` @0x86444
- 포트 재현 지점: `src/packs/rop2/core/minigames/balance.js:125` (`ORIGINAL-BUG P2-S14-01` 표시)
- 보정 방법: src/packs/rop2/core/minigames/balance.js의 line 126에서 `s.pos += BALANCE_P[0];`을 `s.pos -= BALANCE_P[0];`으로 변경.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-01 (2차) 퍼즐: 교환 직후 프레임에서 새로 선택한 타일 선택이 버려짐

- 원본 위치: `MiniGame_Puzzle_Render` @0x666e8, `MiniGame_KeyProc` @0x67f98
- 포트 재현 지점: `src/packs/rop2/core/minigames/balance.js:125` (`ORIGINAL-BUG P2-S14-01` 표시)
- 보정 방법: src/packs/rop2/core/minigames/puzzle.js 의 frame()에서 `s.held = -1;` (line 116) 을 cmd === 2 일 때만 실행하도록 `if (cmd === 2) s.held = -1;` 로 바꾸면 명령 1 프레임에서 새 선택이 유지된다 (s.swapCmd = cmd - 1 은 그대로 둔다).
- 상태: Approved (ROP2-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-02 퍼즐 미니게임 내부 격자 경계 터치 시 이전 타일이 선택됨

- 원본 위치: `MiniGame_checkTouchPoint` @0x643e8, `MainFrame_isPointInZone` @0x5ba4c, `MiniGame_Puzzle_Render` @0x666e8
- 포트 재현 지점: `src/packs/rop2/core/minigames/contract.js:474`, `src/packs/rop2/core/minigames/touch.js:109` (`ORIGINAL-BUG P2-S14-02` 표시)
- 보정 방법: src/packs/rop2/core/minigames/touch.js의 puzzleWalk에서 폭/높이를 33으로 전달하거나 pointInZone 판정을 조정.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-03 (3차) 밸런스 미니게임 성공 판정이 오른쪽 빨간 트랙의 첫 좌표를 성공으로 받는다

- 원본 위치: `MiniGame_CheckSucFail` @0x641a8, `MiniGame_CheckSucFail` @0x641b8
- 포트 재현 지점: `src/packs/rop2/core/minigames/balance.js:180` (`ORIGINAL-BUG P2-S14-R3-03` 표시)
- 보정 방법: src/packs/rop2/core/minigames/balance.js의 inZone 계산에서 s.pos <= left + zw를 s.pos < left + zw로 바꾼다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S14-05 제한시간 1초 미만 남았을 때 타이머 미니게임이 조기 종료됨

- 원본 위치: `MiniGame_Balance_drawTimer` @0x66944, `MiniGame_Timing_drawTimer` @0x65d2c
- 포트 재현 지점: `src/packs/rop2/core/minigames/balance.js:174`, `src/packs/rop2/core/minigames/contract.js:228` (`ORIGINAL-BUG P2-S14-05` 표시)
- 보정 방법: balance.js와 timing.js에서 `secs === 0` 대신 `timer.durationMs <= elapsed`를 검사하도록 변경.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S15-05 새 게임 시작 시 이전 런의 컬렉션 캐릭터 목록이 유지되는 현상

- 원본 위치: `GameData_initSwitch` @0x407bc, `GameData_getCountEnableChar` @0x40a20
- 포트 재현 지점: `src/packs/rop2/core/saves.js:646`, `src/packs/rop2/ui/host/saves.js:811` (`ORIGINAL-BUG P2-S15-05` 표시)
- 보정 방법: initSwitch 함수에서 state.listUpCharBytes도 빈 배열로 초기화합니다.
- 상태: Approved (ROP2-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-13 다시 시작 확인 후 저장 완료 안내의 첫 번째 프레임 폰트 색상이 회색으로 표시되는 현상

- 원본 위치: `ResReQ_Render` @0x74a34
- 포트 재현 지점: `src/packs/rop2/render/title.js:1582` (`ORIGINAL-BUG P2-S15-13` 표시)
- 보정 방법: describeRoP2ResReqDraw에서 (resState === 1 && frame === 0) 검사를 제거하고 항상 p.msg.color(#ffffff)를 사용하도록 변경합니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-01 (2차) 빠른 사운드 옵션 토글 시 이전 중첩 효과음 스트림의 볼륨이 갱신되지 않고 유지됨

- 원본 위치: `OptMenu_keyLR` @0x46970, `SetEffectVolume` @0x71338, `AudioBridge.applySoundVolume` @0x3c1d4, `AudioBridge.playSound` @0x3c480
- 포트 재현 지점: `src/packs/rop2/ui/host/audio.js:229`, `src/packs/rop2/ui/host/audio.js:265` (`ORIGINAL-BUG P2-S16-01` 표시)
- 보정 방법: src/packs/rop2/ui/host/audio.js의 handle() 내 볼륨 갱신 루프에서 `live.latestSfxById.values()` 대신 `live.sfx` 전체를 순회하여 `applyVolume(sfxEl)`을 호출하도록 변경한다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-01 (3차) 새 BGM 핸들 로드 시 이전 재생 핸들이 덮어써져 백그라운드 전환 및 정지·해제에서도 이전 곡이 계속 재생됨

- 원본 위치: `LoadBGMSound` @0x717fc, `MainFrame_HideNotify` @0x5c0f4, `StopBgmSound` @0x71498, `FreeBGMSound` @0x7141c, `ResumeSound` @0x7127c, `AudioBridge.stopMusic(J)` @DEX 0x3bf34, `AudioBridge.freeMusic(J)` @DEX 0x3baa0, `AudioBridge.resumeMusic(J)` @DEX 0x3beb4
- 포트 재현 지점: `src/packs/rop2/core/audio.js:296`, `src/packs/rop2/core/audio.js:328`, `src/packs/rop2/ui/host/audio.js:229`, `src/packs/rop2/ui/host/audio.js:265` (`ORIGINAL-BUG P2-S16-01` 표시)
- 보정 방법: src/packs/rop2/ui/host/audio.js의 suspend()에서 `live.loadedClipHandle !== null && live.playingClipHandle === live.loadedClipHandle` 조건을 제거해 `if (live.bgmEl)`일 때 항상 활성 플레이어를 정지·해제하고, src/packs/rop2/core/audio.js의 releaseBgm() 및 reloadBgm()에서 `stopsAudible`을 `s.bgmClipLoaded \|\| s.playingMusicHandle !== null`로 두어 분리된 이전 재생 핸들도 함께 정리하도록 변경한다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-02 (2차) 게임 중 BGM을 끄고 메인메뉴로 나온 뒤 타이틀 설정에서 BGM을 켜고 CLR로 닫으면 이전 방 BGM이 메인메뉴에서 재생됨

- 원본 위치: `OptMenu_OnMsgOpen` @0x46d60, `OptMenu_KeyPressed` @0x47804, `NetMenu_clearKey` @0x6c910
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:27165`에서 이관), `src/packs/rop2/core/audio.js:599` (`ORIGINAL-BUG P2-S16-R2-02` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 closeRoP2TitleOptions() 기본값을 `restoreSavedBgm = false`로 바꾸거나 `restoreSavedBgm` 분기를 제거하여 모든 타이틀 설정 종료가 `options/close` 후 `rop2Host.title.mount({ resetCursor })`의 메인메뉴 트랙 0 재생 경로를 타게 한다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-02 (4차) 사운드 OFF 설정 시 살아남은 고아 BGM의 볼륨이 함께 변경되는 현상

- 원본 위치: `OptMenu_setValue / SetEffectVolume` @0x467cc, `AudioBridge.call / applySoundVolume` @0x3b6a0
- 포트 재현 지점: `src/packs/rop2/ui/host/audio.js:308` (`ORIGINAL-BUG P2-S16-R4-02` 표시)
- 보정 방법: src/packs/rop2/ui/host/audio.js의 volumeLevel 변경 블록에서 if (live.bgmEl) applyVolume(live.bgmEl);을 다시 추가하여 BGM 엘리먼트도 함께 음소거하도록 처리합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-07 스크립트 대화 중 정지된 BGM과 동일한 트랙 재요청 시 재생되지 않는 원작 버그

- 원본 위치: `SM_CheckReloadBg` @0x71184, `StopBgmSound` @0x71484, `FreeBGMSound` @0x71408, `EventMgr_setPlayBg` @0x3aa50
- 포트 재현 지점: `src/packs/rop2/core/audio.js:431` (`ORIGINAL-BUG P2-S16-07` 표시)
- 보정 방법: src/packs/rop2/core/audio.js의 releaseBgm에서 s.loadedBgmIdx = -1로 설정하거나, setPlayBg의 if (s.loadedBgmIdx === idx) 조건을 if (s.loadedBgmIdx === idx && s.bgmClipLoaded) return;으로 변경합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-08 50번 방 미니게임 복귀 시 방 무음 헤더를 건너뛰지 않고 적용하여 BGM이 무음으로 남는 원작 버그

- 원본 위치: `MiniGame_ExitMiniGame` @0x67ee8, `Map_loadMap` @0x60fb0, `Map_eventSceneInfo` @0x5de70
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:22754`에서 이관) (`ORIGINAL-BUG P2-S16-08` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 drainRoP2Audio에서 미니게임 복귀에 의한 동일 맵 재진입 시 selectMapMusic 호출을 생략하거나, BGM 해제 시 캐시를 무효화하여 F1의 BGM 2 재생 요청이 정상 실행되도록 합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-09 BGM 비활성화 상태로 진행 후 BGM 활성화 시 이전의 오래된 트랙이 복원되는 원작 버그

- 원본 위치: `LoadBGMSound` @0x717a0, `OptMenu_OnMsgOpen` @0x46d60, `OptMenu_KeyPressed` @0x479bc, `EventMgr_setPlayBg` @0x3aa70
- 포트 재현 지점: `src/packs/rop2/core/audio.js:433` (`ORIGINAL-BUG P2-S16-09` 표시)
- 보정 방법: src/packs/rop2/core/audio.js의 옵션 clear/close 처리 시 s.optionsRealBgIdx 대신 s.requestedBgmIdx(또는 s.sceneBgmIdx)를 reloadBgm하도록 변경합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-10 타이밍 미니게임에서 마지막 순간 성공 시 동일 프레임에 결과 효과음이 두 번 재생되는 원작 버그

- 원본 위치: `MiniGame_Timing_Render` @0x66118, `MiniGame_SetPop` @0x65bbc
- 포트 재현 지점: `src/packs/rop2/core/minigames/timing.js:224` (`ORIGINAL-BUG P2-S16-10` 표시)
- 보정 방법: src/packs/rop2/core/minigames/timing.js에서 if (secs === 0 && s.popup !== 'success') setPopup(s, 'failure');와 같이 검사 조건을 추가합니다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-11 동일 효과음 중복 재생 시 원작이 이전 스트림의 볼륨 제어권을 잃어 음소거 후에도 재생되는 원작 버그

- 원본 위치: `AudioBridge.playSound` @classes.dex:0x3c480, `AudioBridge.applySoundVolume` @classes.dex:0x3c1d4
- 포트 재현 지점: `src/packs/rop2/ui/host/audio.js:193` (`ORIGINAL-BUG P2-S16-11` 표시)
- 보정 방법: SoundClip에 단일 streamId 대신 활성 스트림 ID 집합을 유지하고, 볼륨 적용 시 해당 집합의 모든 스트림에 대해 setVolume을 호출하도록 수정합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-12 무음 경로 선택지나 인게임 메뉴에서 앱 복귀 시 캐시된 타이틀 BGM이 재시작되는 원작 버그

- 원본 위치: `MainFrame_GameShowNotifySM` @0x5bfe8, `GameFrame_ShowNotify` @0x43138, `PlayBgmSound` @0x71570, `CheckAndPlayBGM` @0x7189c, `OptMenu_OnMsgOpen` @0x46dc4, `MainFrame_Null` @0x5b884
- 포트 재현 지점: `src/packs/rop2/core/audio.js:687`, `src/packs/rop2/ui/host/audio.js:284` (`ORIGINAL-BUG P2-S16-12` 표시)
- 보정 방법: src/packs/rop2/ui/host/audio.js의 resume에서 live.bgmId === null일 때 inGame showNotify 디스패치를 생략하거나, src/packs/rop2/core/audio.js의 showNotify 처리에서 s.bgmClipLoaded가 거짓이면 playBgmSound를 호출하지 않도록 변경합니다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-V01 (2차) 비게임 컬렉션의 캐릭터 파일(CharMenu) 화면에서 백그라운드 전환 후 복귀하면 무음이어야 할 컬렉션에서 메인메뉴 BGM이 재생됨

- 원본 위치: `CharMenu_OnMsgOpen` @0x2fabc, `MainFrame_ShowNotifySM` @0x5c014, `MainFrame_GameShowNotifySM` @0x5bfe8, `MenuFrame_selectMainMenu` @0x6389c
- 포트 재현 지점: `src/packs/rop2/core/audio.js:688`, `src/packs/rop2/ui/host/audio.js:263`, `src/packs/rop2/ui/host/index.js:94` (`ORIGINAL-BUG P2-S16-R2-V01` 표시)
- 보정 방법: src/packs/rop2/ui/host/index.js에서 `csnap.view === 'char'` 분기 없이 항상 `'Collection'`을 반환하고, src/packs/rop2/ui/host/audio.js의 `ROP2_SHOW_NOTIFY_UNGATED_OWNERS` 및 src/packs/rop2/core/audio.js의 `ungated` 조건에서 `'CharMenu'`를 제거한다.
- 상태: Approved (ROP2-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-02 (2차) 게임오버 저장중(saveStep 2) 프레임에 입력된 터치가 완료(saveStep 1) 전환 직후 같은 렌더 말미에서 확인 입력으로 소비됨

- 원본 위치: `QuikSave_OnMsgOpen` @0x45b08, `MainFrame_setTouchPoint` @0x5be18, `QuikSave_Render` @0x465e4, `SysMenu_ProcessSave` @0x465f0, `QuikSave_checkTouchPoint` @0x45a78, `QuikSave_KeyPressed` @0x45a8c
- 포트 재현 지점: `src/packs/rop2/ui/host/gameover.js:146` (`ORIGINAL-BUG P2-S17-R2-02` 표시)
- 보정 방법: src/packs/rop2/ui/host/gameover.js의 stepFrame/tick에서 modalStep === 1 전환 직후(prev.saveStep !== 1 && state.run.saveStep === 1) rop2InitTouchPoint(touchLatch)로 저장중 래치된 터치를 비우거나, consumeModalTouch에 prev.saveStep === 1 조건을 추가한다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-04 (3차) 콜렉션 저장 완료 팝업을 닫은 프레임이 유효하지 않은 텍스트 뱅크를 그린다

- 원본 위치: `MenuFrame_closePopupList` @0x6148c, `Text_getText` @0x75c48, `MenuFrame_drawPopupOnlyMsg` @0x62f58, `HF_DrawTextAnchorH2` @0x5584c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:29367`에서 이관) (`ORIGINAL-BUG P2-S17-R3-04` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2WorldSaveModalInput justSaved 브랜치에서 nativeBlank 대신 text: t/T_SYS 19(또는 마지막 유효 문구)를 publish하고, paintRoP2WorldSavePopupHud의 blankText 전달을 제거하면 작은 지역 변경으로 정상 완료 문구가 다시 그려진다. 닫힌 뒤 메시지를 숨기려면 같은 브랜치에 closePopup을 publish하되 배너 프레임은 유지하는 별도 플래그를 쓴다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-05 (2차) 엔딩 스크립트 op70 콜렉션 저장 팝업이 키 확인을 기다리지 않고 op24 메인 메뉴 복귀로 1프레임 만에 자동 종료됨

- 원본 위치: `EventMgr_setSwitch` @0x3a964, `QuikSave_OnMsgOpen` @0x45b08, `QuikSave_KeyPressed` @0x45a8c, `EventMgr_tickEvent` @0x3fa04, `LoadFrame_setLoadWhat` @0x5b598
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:29532`에서 이관) (`ORIGINAL-BUG P2-S17-R2-05` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2ConsumeMenuHandoff 내 loadWhat === 5 분기에서 rop2CollSaveStep === 1일 때 자동으로 rop2CollSaveStep = 0으로 해제하는 대신 return false로 대기하고, 기존 완료 팝업 키/터치 확인 핸들러가 rop2CollSaveStep을 0으로 내린 뒤 다음 슬라이스에서 복귀하도록 변경한다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-01 (4차) Continue와 방 이동이 부호 있는 플레이타임·랭크 워드를 하한 없이 그대로 유지해, 벽시계 롤백으로 생긴 음수 누적값이 저장 후에도 살아남는다

- 원본 위치: `GameData_LoadGame` @0x42834, `UM_ByteToInt64` @0x75dc4, `GameFrame_PlaytimeStart` @0x43008
- 포트 재현 지점: `src/packs/rop2/core/state.js:73` (`ORIGINAL-BUG P2-S18-R4-01` 표시)
- 보정 방법: src/packs/rop2/core/state.js extendRoP2State(P2-S18-R4-01 마커)의 두 초기화 조건에 `\|\| state.playTimeMs < 0` / `\|\| state.rankTimeMs < 0`를 복원한다. 저장 레인(프로젝션·코덱·foldLiveClock)과 KeyProc 0/tick()의 부호 유지는 그대로 둔다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-03 (4차) 오버듀 타이머 HUD 그리기 시 음수 스프라이트 열이 이전 행 끝의 콜론 픽셀로 래핑됨

- 원본 위치: `GameFrame_drawTimer` @0x45108, `GM_CalcClipLCD` @0x4a958, `GM_DrawImageMirrorClip565` @0x51a9c
- 포트 재현 지점: `src/packs/rop2/render/room.js:714` (`ORIGINAL-BUG P2-S18-R4-03` 표시)
- 보정 방법: roP2TimerReadout 또는 paintRoP2TimerHud에서 remainMs < 0인 경우 0으로 클램핑하거나 음수 열을 그리지 않고 00:00:00으로 표시하도록 변경합니다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-04 EventMgr와 사운드 전용 메뉴 소유자는 앱 숨김 동안 물려받은 실행 중 시계를 멈추지 않는다

- 원본 위치: `EventMgr_OnMsgEvent` @0x39b9c, `MainFrame_GameHideNotifySM` @0x5c01c, `MainFrame_GameShowNotifySM` @0x5bfe8, `QuickMenu_OnMsgOpen` @0x7090c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25238`에서 이관) (`ORIGINAL-BUG P2-S18-04` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow에서 rop2EventHiddenAt 갭을 현재 요소 종류와 무관하게 모든 활성 시계에 적용하고(선택이면 advanceSelectClock, 아니면 accrueChapterTime, 항상 accruePlayTime), rop2OnAppHide에서도 같은 시계를 명시적으로 멈추는 플래그를 세운다. GameFrame 기원 메뉴의 PlaytimePause(1)는 그대로 유지한다.
- 상태: Approved (ROP2-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-04 (4차) 앱 숨김 상태에서 시스템 시계가 뒤로 롤백될 경우 경과 시간이 감소함

- 원본 위치: `currentTime` @0x79b6c, `GameFrame_getCurRemainTime` @0x43058, `GameFrame_PlaytimePause` @0x43068, `drawSTimer` @0x3d780
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:21286`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:22250`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:25242`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:29238`에서 이관), `src/packs/rop2/core/vm.js:2431`, `src/packs/rop2/core/vm.js:2464` (`ORIGINAL-BUG P2-S18-R4-04` 표시)
- 보정 방법: rop2OnAppShow, vm-rop2.js의 advanceSelectClock, accrueChapterTime, accruePlayTime에서 deltaMs < 0인 경우 Math.max(0, deltaMs)로 처리하거나 0을 더하도록 변경합니다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-07 (3차) 프레임 도중 시스템 시계가 뒤로 가면 프레임 타이머가 늦게 풀린다

- 원본 위치: `MyTimer_setTimerAfterPaint` @0x68b64, `MyTimer_setTimerAfterPaint` @0x68b84, `MyTimer_setTimerAfterPaint` @0x68b94
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25443`에서 이관) (`ORIGINAL-BUG P2-S18-R3-07` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2FrameOwnerOnce에서 const delayMs = Math.max(10, period - (after - frameStart));를 const delayMs = Math.max(10, period - Math.max(0, after - frameStart));로 바꾼다.
- **2026-12-17 보정 반영** `src/packs/rop2/host/frame-loop.js`의 `ROP2-B24` 구현은 프레임 도중 시계 역행 시 `MyTimer_setTimerAfterPaint:clamp-negative-wall-delta` 클램프와 함께 `MC_knlSetTimer:align-rollback-sample`로 `lastSample`을 재샘플 시각 `armAt`에 맞춰 재기준화하여 이후 프레임 경과 계산이 왜곡되지 않도록 보정한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-09 시간제한 미니게임의 카운트다운이 앱이 백그라운드로 간 동안에도 계속 흘러 복귀 즉시 실패한다

- 원본 위치: `MiniGame_SetElementFunc` @0x67d40, `GameFrame_HideNotify` @0x43158, `MiniGame_Timing_drawTimer` @0x65d2c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25226`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:25701`에서 이관) (`ORIGINAL-BUG P2-S18-09` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2OnAppShow에서 rop2MiniHiddenAt를 이용해 rop2Mini.clockMs에 hiddenGapMs를 더하는 블록을 삭제하고, rop2OnAppHide/Show에서 미니게임 타이머를 pause/resume하는 호출(예: rop2Mini.state.timer.pause(clockMs) / resume(clockMs))을 추가한다. 인트로/결과 팝업의 기존 일시정지 규칙은 그대로 둔다.
- 상태: Approved (ROP2-B08) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-13 방향키를 누른 채 이동할 때 두 번의 시계 읽기가 500ms 경계를 사이에 두면 그 프레임의 이동이 사라진다

- 원본 위치: `Cursor_moveAndCheck` @0x31c94
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:161` (`ORIGINAL-BUG P2-S18-13` 표시)
- 보정 방법: src/packs/rop2/ui/key-latch.js의 rop2CursorMoveStep에서 두 번째 샘플(secondNowMs) 비교 분기(if (secondNowMs - latch.ctime > 0x1f4) { ... return { delta: 0 ... } })를 삭제하고 첫 샘플의 held 값만으로 6px을 반환한다. `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 secondNowMs 전달도 함께 제거한다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-17 라디오가 없는 기기에서도 네트워크 시도가 즉시 실패하지 않고 5FPS 연결 화면으로 60초를 기다린 뒤에야 재시도 화면이 뜬다

- 원본 위치: `Network_Connect` @0x69fcc, `_midas_funcLibConnectTimerCB` @0x2cf60, `Network_CheckConnTime` @0x6978c, `NetMenu_Render` @0x6b9e0, `NetMenu_HideNotify` @0x6aae8, `Network_SMS_Con_Agree` @0x6a18c, `NetMenu_KeyPressed` @0x6cc3c
- 포트 재현 지점: `src/packs/rop2/ui/host/title.js:1912`, `src/packs/rop2/ui/menu.js:1356` (`ORIGINAL-BUG P2-S18-17` 표시)
- 보정 방법: src/packs/rop2/ui/host/title.js의 state2 분기에서 60초 대기 대신 즉시 netState=1로 전환하고 networkCadence(false)를 호출한다. src/packs/rop2/ui/net-manage.js의 netManageConnectingTick/netManageConnectingTimeout과 state24 분기를 제거하고 state20 OK(tap 포함)에서 바로 23으로 보낸다. 인게임 경로는 src/packs/rop2/ui/menu.js의 advanceNetManage/consumeNetManagePaint/networkHide와 src/packs/rop2/render/menu.js의 state24 draw 분기를 제거한다. `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 state24 tick/표시 분기(20252, 20491, 20828)와 cadence override도 함께 제거한다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S18-18 시스템 시계가 뒤로 보정되면 원본 프레임 타이머가 그만큼 멈춘다

- 원본 위치: `_ZN18MIDASKernelManager11currentTimeEv` @0x80a14, `MC_knlSetTimer` @0x79b7c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25499`에서 이관) (`ORIGINAL-BUG P2-S18-18` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2Pump/rop2FrameOwnerOnce에서 deadline 계산에 쓰는 Date.now()를 performance.now() 기반의 단조 시계로 바꾸고, elapsed 샘플도 같은 단조 시계로 계산한다. 그러면 시스템 시계가 뒤로 가도 프레임이 멈추지 않는다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-V02 카운트다운이 만료된 뒤 첫 렌더에서 초의 일의 자리가 음수 스프라이트 열(-9)을 골라 마지막 프레임이 깨진다

- 원본 위치: `GameFrame_drawTimer` @0x45108, `GM_CalcClipLCD` @0x4a958
- 포트 재현 지점: `src/packs/rop2/render/room.js:631` (`ORIGINAL-BUG P2-S18-V02` 표시)
- 보정 방법: src/packs/rop2/render/room.js의 roP2TimerReadout에서 signed 분해를 제거하고 remain <= 0이면 모든 필드를 0으로 반환하는 이전 분기(if (remain <= 0) return Object.freeze({...0}))를 복원한다. 그러면 planTimerHud의 초 일의 자리 srcX가 -9 대신 0이 되고, paintRoP2TimerHud의 음수 source 클립 분기도 필요 없어진다.
- 상태: Approved (ROP2-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S19-03 (3차) 옵션 메뉴 재진입 시 미그려진 상태에서 직전 전역 HF 펜 색상이 유지된다

- 원본 위치: `MiniMap_Render` @0x49784, `OptMenu_Render` @0x49110, `GameMenu_LeftRight` @0x47784, `OptMenu_OnMsgOpen` @0x46d60, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/ui/menu.js:1149`, `src/packs/rop2/ui/menu.js:1612` (`ORIGINAL-BUG P2-S19-R3-03` 표시)
- 보정 방법: src/packs/rop2/ui/menu.js의 netmanage 생성 시 fontColor를 항상 '#ffffff'로 고정한다.
- **2026-12-17 보정 반영** `src/packs/rop2/ui/menu.js`(`resolveNetManageOpenPen`, `state.livePen`)는 `strict-original` 모드에서 직전 렌더(예를 들어 상태 5 `아니오` 뒤 `CLR` 및 즉시 `OK` 재진입)가 남긴 흰색(`#ffffff`) 전역 HF 펜도 미렌더 재진입 시 그대로 유지해 원본 색상을 재현하고, `patched` 모드(`ROP2-B21`)에서는 진입·복귀 경계마다 `#ffffff`로 초기화한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S19-11 가스실 NPC의 colX=-1 충돌체가 남아 뒤쪽 환풍구를 막는 원본 버그

- 원본 위치: `Objects_getEvtObjCol` @0x6d518, `SP_getColX` @0x719e0, `Cursor_checkObject` @0x309d0, `GameData_setNpcObjectIdx` @0x41d30
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:21810`에서 이관) (`ORIGINAL-BUG P2-S19-11` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2WorldObjects에서 rect 계산을 `col ? {...col} : {0,0,0,0}`에서 `col && col.colX !== -1 ? {...col} : {0,0,0,0}`로 되돌리면 된다. 함께 있는 ORIGINAL-BUG P2-S19-11 주석도 제거한다.
- **2026-12-17 보정 반영** `resolvePlacedSpriteCollision`(`src/packs/rop2/render/sprite.js`)과 `src/packs/rop2/host/world-input.js`는 `ROP2-B17`(`Objects_getEvtObjCol:preserve-mixed-first-cell-box`)으로 배치별 혼합 센티넬을 구분하여 씬 9 `NPC4`(`eventId = -999`) 같은 비상호작용 유령 충돌체는 무효화하고, 씬 69 `event 13`(맨손 조사 스위치 `382` 이후 `action 2`, `item 88`·`actor 5`로 스위치 `303`) 같은 상호작용 배치의 첫 유효 셀 박스는 복원한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-06 (4차) 월드 퀵세이브 팝업이 전역 HFont 펜을 흰색으로 남김

- 원본 위치: `QuikSave_Render` @0x465e4, `MenuFrame_drawPopupOnlyMsg` @0x62f58, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25121`에서 이관) (`ORIGINAL-BUG P2-S21-R4-06` 표시)
- 보정 방법: paintRoP2WorldSavePopupHud에서 팝업을 그린 후 전역 rop2HfPen.color를 변경하지 않도록 하면 포트 전역 펜 오염을 방지할 수 있습니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-08 (4차) 입수 팝업이 공유 HFont 펜을 흰색으로 남김

- 원본 위치: `EventMgr_drawEvtPopup` @0x39f58, `NetMenu_drawBox` @0x6abb8
- 포트 재현 지점: `src/packs/rop2/ui/host/acquisition.js:108` (`ORIGINAL-BUG P2-S21-R4-08` 표시)
- 보정 방법: src/packs/rop2/ui/host/acquisition.js의 paint()에서 paintRoP2Acquisition 후 ctx.hfPen.color를 갱신하지 않도록 하면 공유 펜 오염을 방지할 수 있습니다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-09 (4차) 숨김 이전 프레임이 복귀 후 생성된 빈 텍스처를 덮어씀

- 원본 위치: `Java_co_kr_eamobile_CletEntry_nativeLoop` @0x7cdec, `Java_co_kr_eamobile_CletEntry_nativePauseApp` @0x7cf58, `Java_co_kr_eamobile_CletEntry_nativeResumeApp` @0x7cfbc
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25421`에서 이관) (`ORIGINAL-BUG P2-S21-R4-09` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2FrameOwnerOnce에서 이전 표시 세대(frameVisGen !== currentVisGen) 검사를 제거하고 무조건 renderer.present()를 호출하면 복귀 후에도 이전 프레임을 즉시 덮어씌워 유지할 수 있습니다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-10 왼쪽 끝(x=0)에 대기 중인 터치가 다음 터치로 덮어써진다

- 원본 위치: `MainFrame_setTouchPoint` @0x5be18, `MainFrame_setTouchPointTime` @0x5be54, `MainFrame_isTouchState` @0x5bf60
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:199` (`ORIGINAL-BUG P2-S21-10` 표시)
- 보정 방법: src/packs/rop2/ui/key-latch.js의 rop2SetTouchPoint에서 `if (latch.touch && latch.touch.x > 0)`를 `if (latch.touch && latch.touch.x >= 0)`로 바꾼다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-19 엔딩의 컬렉션 저장 완료 팝업이 원작에는 없는 확인 입력을 기다린다

- 원본 위치: `EventMgr_setSwitch (opcode 70 arm)` @0x3a964, `QuikSave_Render` @0x465e4, `SysMenu_ProcessSave` @0x46514, `EventMgr_tickEvent` @0x3fa04
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:29509`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:29531`에서 이관) (`ORIGINAL-BUG P2-S21-19` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2ConsumeMenuHandoff에서 rop2CollSaveStep === 1일 때 완료 팝업을 자동으로 닫고 진행하는 분기를 제거하고, 기존처럼 rop2WorldSaveModalInput의 확인(rop2CollSaveStep = 0)을 기다린 뒤 mapLoad5를 소비하게 되돌린다.
- **2026-12-17 보정 반영** `src/packs/rop2/host/input-router.js`의 `rop2WorldTouchFrameHead`가 `collSaveStep !== 0`일 때 대기 터치를 가로채지 않고 `rop2SaveTouchFrameHead`(`src/packs/rop2/host/frame-loop.js`)로 넘기도록 연결되어, `patched` 모드(`ROP2-B19`)에서 콜렉션 저장 완료 확인 터치가 하부 방으로 새지 않고 먼저 소비된다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-V01 백그라운드로 간 사이에 뗀 방향키가 복귀 후에도 눌린 채로 남는다

- 원본 위치: `MainActivity$GameSurface.lambda$queueKey$2 (classes.dex, method code_off 0x3cea8)` @0x3ceb8, `GameFrame_HideNotify` @0x43158, `GameFrame_ShowNotify` @0x43138, `GameFrame_KeyProc` @0x44d3c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25587`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:29111`에서 이관) (`ORIGINAL-BUG P2-S21-V01` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2OnAppHide에서 rop2AppHidden을 세우기 전에 rop2KeyReleaseRoute()를 호출하거나 rop2KeyLatch.code = ROP2_NOKEY, press 시각 0으로 초기화한다(다른 팩과 공유되는 동작이므로 pack 2 게이트 안에서).
- 상태: Approved (ROP2-B12) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-V03 (3차) 렌더 꼬리에서 월드 OK가 이벤트를 시작하면 그 프레임에 걸친 챕터 타이머 경고가 영구히 사라진다

- 원본 위치: `GameFrame_Render` @0x45850, `GameFrame_drawTimer` @0x45108, `EventMgr_checkEvent` @0x3f7a8, `EventMgr_checkAndDoEvent` @0x3f938
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:22087`에서 이관) (`ORIGINAL-BUG P2-S21-R3-V03` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관) rop2PollRoomTimerAfterInput에서 renderTailDispatch일 때 pollRoomTimer를 호출하는 대신, 새 스냅샷이 busy이면 알람을 보류하는 분기를 추가하고 src/packs/rop2/core/vm.js pollTimer의 알람 처리에서 dispatchEvent 반환값이 false일 때 t.tickAlarmMinutes/tickAlarmEventId를 복원한다. 마커 // ORIGINAL-BUG P2-S21-R3-V03 주석도 함께 제거한다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S22-01 왼쪽 가장자리(x=0) 대기 터치가 다음 접촉에 덮어써짐

- 원본 위치: `MainFrame_setTouchPoint` @0x5be18, `MainFrame_isTouchState` @0x5bf60
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:200` (`ORIGINAL-BUG P2-S22-01` 표시)
- 보정 방법: src/packs/rop2/ui/key-latch.js의 rop2SetTouchPoint에서 `if (latch.touch && latch.touch.x > 0) return false;`를 `>= 0`으로 바꾸면 된다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S22-02 팩2 터치 투영이 DEX float32 반올림을 그대로 재현함(원본 경계 오프바이원)

- 원본 위치: `DEX FixedRenderGeometry.<init>` @classes.dex:0x3c62c, `DEX FixedRenderGeometry.touchX/touchY` @classes.dex:0x3c4f8/0x3c548, `MainFrame_checkPointSoftKey2` @0x5baa0
- 포트 재현 지점: `src/render/rop1-display.js:158` (`ORIGINAL-BUG P2-S22-02` 표시)
- 보정 방법: src/render/rop1-display.js의 rop1DisplayPoint/rop2DisplayPoint float32 연산을 정수 반올림 규칙으로 바꾸고, `src/packs/rop2/host/` (구 `src/app.js에서 이관) eventLogicalPoint와 handleRoP2SoftkeyTap이 함께 바뀐 별칭을 쓰게 하면 된다. 현재는 원본 float32 규칙을 그대로 재현한다.
- **2026-12-17 보정 반영** `src/packs/rop2/host/session.js`(`attachRop2Display`)와 런타임 입력 포트의 `projectClientPoint` 경로에 팩 2 전용 DEX float32 입력 변환(`rop2DisplayPoint`)이 실제 호스트에 연결되었으며 `keep-native` 판정은 그대로 유지한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S22-03 원본은 그리기 오프셋을 정수로 절단하지만 터치 여백은 float로 유지함

- 원본 위치: `NativeBridge surface display configuration` @arm64:0x1a9dc0, `Texture2D::Texture2D` @0x811e4, `DEX FixedRenderGeometry.<init>` @classes.dex:0x3c62c
- 포트 재현 지점: `src/render/rop1-display.js:138` (`ORIGINAL-BUG P2-S22-03` 표시)
- 보정 방법: src/render/rop1-display.js의 rop1DisplayGeometry에서 drawX/drawY 절단을 없애고 marginX/marginY를 그리기 원점으로 함께 쓰면 된다. 현재 attachRop2Display가 정수 draw 오프셋을 사용한다.
- **2026-12-17 보정 반영** `src/packs/rop2/host/session.js`(`attachRop2Display`)와 `src/render/rop1-display.js`(`rop2DisplayGeometry`, `rop2DisplayPoint`)가 팩 2 전용 정수 그리기 오프셋과 DEX float32 터치 여백 변환을 호스트 런타임에 연결했으며 기존 `keep-native` 판정을 유지한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S22-05 (3차) 일시정지 후 복귀할 때 원본은 새로 만든 빈 LCD 텍스처를 그대로 보여준다

- 원본 위치: `Java_co_kr_eamobile_CletEntry_nativePauseApp` @0x7cf58, `Java_co_kr_eamobile_CletEntry_nativeResumeApp` @0x7cfa4, `_ZN9Texture2D13createTextureEv` @0x819c8, `MainFrame_ShowNotify` @0x5c048, `MyTimer_setTimer` @0x68c04
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:25653`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:25847`에서 이관), `src/packs/rop2/host/` (구 `src/app.js:25855`에서 이관), `src/render/rop1-nearest.js:126` (`ORIGINAL-BUG P2-S22-R3-05` 표시)
- 보정 방법: src/render/rop1-nearest.js 의 pack-2 invalidate() 에서 마지막 프레임을 보관했다가 재할당 직후 gl.texSubImage2D 로 업로드하고, `src/packs/rop2/host/` (구 `src/app.js에서 이관) 의 rop2OnAppShow 에서 invalidate() 대신 그 복원 경로를 호출하면 된다. WebGL 은 NULL 할당을 0으로 채우므로 현재 구현은 원본의 미정의 내용을 검정으로 근사한다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S22-11 저장 중 마지막 프레임의 터치가 완료 팝업을 즉시 확인함

- 원본 위치: `QuikSave_OnMsgOpen` @0x45b08, `QuikSave_Render` @0x465e4, `SysMenu_ProcessSave` @0x46514, `QuikSave_checkTouchPoint / QuikSave_KeyPressed` @0x45a78 / 0x45a8c
- 포트 재현 지점: `src/packs/rop2/host/` (구 `src/app.js:28323`에서 이관) (`ORIGINAL-BUG P2-S22-11` 표시)
- 보정 방법: `src/packs/rop2/host/` (구 `src/app.js에서 이관)의 rop2SaveTouchFrameHead에서 rop2WorldSaveModalInput() 호출을 제거하고, step 1이 된 다음 프레임 이후의 터치만 ack하도록 별도 래치를 두면 된다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S23-02 데이타 관리의 DSP 업로드 8 상태가 영구 정지한다

- 원본 위치: `NetMenu_select` @0x6ca30, `DSP_Connect` @0x32664, `NetMenu_Render` @0x6b9e0, `NetMenu_KeyPressed` @0x6cc3c, `NetMenu_checkTouchPoint` @0x6a368, `NetMenu_HideNotify` @0x6aae8
- 포트 재현 지점: `src/packs/rop2/ui/net-manage.js:153` (`ORIGINAL-BUG P2-S23-02` 표시)
- 보정 방법: netmanage.js의 state 8 분기에 Network_CheckConnTime과 같은 >60000ms 타이머 및 실패 상태 전이를 추가하고, HideNotify에서도 _bNetConnecting 대신 이 요청 플래그를 보고 Network_Error로 보내면 된다.
- 상태: Approved (ROP2-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S23-02 (3차) NetMenu 본문이 직전에 렌더된 화면이 남긴 전역 HFont 펜을 그대로 이어받는다

- 원본 위치: `HF_SetColor` @0x52c50, `NetMenu_drawBox` @0x6abb8, `NetMenu_drawOk` @0x6ac60, `NetMenu_drawOkCancel` @0x6ad74, `NetMenu_Render` @0x6bcc0, `NetMenu_clearKey` @0x6c8dc, `OptMenu_Render` @0x49110
- 포트 재현 지점: `src/packs/rop2/ui/net-manage.js:153` (`ORIGINAL-BUG P2-S23-02` 표시)
- 보정 방법: netManageBodyPen()에서 상태 4/6/8/23의 반환값을 항상 '#ffffff'로 바꾸고(상속 펜을 쓰지 않음), secondary.js/menu.js의 drawBox/drawOk 본문 색도 그 값으로 고정하면 된다. 렌더 중 펜 추적(state.pen 갱신)은 그대로 두어도 되지만 본문에는 쓰지 않는다.
- 상태: Approved (ROP2-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S23-07 데이타 관리 안내 화면이 취소 코너를 포함한 아무 터치나 OK로 처리한다

- 원본 위치: `NetMenu_checkTouchPoint` @0x6a368
- 포트 재현 지점: `src/packs/rop2/ui/net-manage.js:262` (`ORIGINAL-BUG P2-S23-07` 표시)
- 보정 방법: netmanage.js의 netManageTap 4/6/23 분기 앞에 secondaryCancelZoneAt 같은 취소 코너 검사를 넣고, 코너일 때 effect 'options'(또는 'exit-root')를 반환하도록 바꾸면 된다.
- 상태: Approved (ROP2-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S23-13 구매 확인 버튼 히트박스가 실제로 그려진 버튼보다 1픽셀 위까지 잡힌다

- 원본 위치: `NetMenu_checkTouchPoint` @0x6a368, `NetMenu_drawCash` @0x6b150, `MenuFrame_drawSelRectColor` @0x62d48
- 포트 재현 지점: `src/packs/rop2/render/title.js:1014` (`ORIGINAL-BUG P2-S23-13` 표시)
- 보정 방법: title.js ROP2_CASH_OFFLINE.zones.yes/no의 y를 CY+0x6f(311)에서 CY+0x70(312)으로 바꾸면 그려진 사각형과 같아진다. cashOfflineZoneAt의 포함 경계 계산은 그대로 둔다.
- **2026-12-17 보정 반영** `cashOfflineZoneAt`(`src/packs/rop2/render/title.js`)은 `ROP2-B20`(`NetMenu_checkTouchPoint:cash-offline-y312`)에서 확인·오프라인 상태 `33`/`34`/`35`에만 `y = 312..328`(`h - 1` 포함 경계)을 적용하며, `y = 311`에 그려지는 상세 화면 상태 `31`/`32`는 `y = 311..328` 범위를 유지한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S24-01 (4차) 월드 틱 사이에 눌렀다 뗀 키가 버려진다

- 원본 위치: `GameFrame_KeyPressed` @0x43430, `GameFrame_KeyReleased` @0x45068, `GameFrame_KeyProc` @0x44d3c
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js:87` (`ORIGINAL-BUG P2-S24-R4-01` 표시)
- 보정 방법: rop2GameFrameKeyReleased에서 latch.code를 즉시 ROP2_NOKEY로 지우지 말고 'released but pending' 표시를 남긴다. 그 다음 rop2GameFrameKeyProcTail(또는 게이트를 통과한 KeyProc 소비 지점)이 다음 틱에 한 번 소비하고 지우도록 바꾸면 국소 수정이 된다. 이동 키의 held 상태(_lMouseCTime)는 지금처럼 릴리스 시 0으로 두면 된다.
- 상태: Approved (ROP2-B12) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-R6-02 (6차) 대사 줄바꿈 측정(HF_GetByteLenPrintable)과 실제 그리기(HF_DrawTextAnchorH2 Loop 2)의 색상 이스케이프 판정 순서 불일치

- 원본 위치: `HF_GetByteLenPrintable` @0x526f0 (`HF_IsEscape` @0x527b8, `pen+5>width` @0x5281c), `HF_GetLineCount` @0x5284c, `EventMgr_setCurLineLength` @0x3d178, `HF_DrawTextAnchorH2` Loop 2 @0x55188 (`0x5559c..0x555e8`)
- 포트 재현 지점: `src/packs/rop2/render/textbox.js:104-112` (`rop2ByteLenPrintable`), `src/packs/rop2/render/textbox.js:281-289` (`rop2DrawWalk`)
- 보정 방법: `rop2ByteLenPrintable`과 `rop2DrawWalk`의 CTT 색상 이스케이프 검사 순서와 폭 초과 검사 순서를 한쪽으로 통일할 수 있으나, 코퍼스 6,425개 대사 전수 검사상 4줄 넘침(`over3ByW`)이 0건인 비파괴 1줄 경계 quirk이므로 두 구현을 원본과 동일하게 분리 유지한다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S10-R6-01 (6차) 선택지 닫힘 단계 7->8 전환 시 분기 명령(bls)으로 인해 EventMgr_STimerOff가 도달 불가 되어 i/IMG_STIMER 이미지가 누수됨

- 원본 위치: `EventMgr_drawSelect` @0x3d8fc (`0x3dc10..0x3dc2c`, `0x3dc24 bls #0x3dc30`), `EventMgr_STimerOff` @0x3a378, `EventMgr_STimerInit` @0x396dc, `EventMgr_closeEvtPopup` @0x39780
- 포트 재현 지점: `src/packs/rop2/render/select.js:315-316` (`describeRoP2SelectClrMenu`, JS 포트는 phase 8 종료 시 `session.select`를 C 힙 누수 없이 안전하게 정리)
- 보정 방법: 네이티브 ARM32 분기의 `bls #0x3dc30` 앞에서 `r3 == 8`일 때 `EventMgr_STimerOff`를 호출하거나 `EventMgr_closeEvtPopup`에서 `GM_DestroyImage(&_em+0x3b8)`를 실행하도록 고칠 수 있으나, JS 포트에서는 이미지 메모리 누수가 발생하지 않는 비파괴 C 리소스 누수이므로 별도 보정 없이 유지한다.
- 상태: keep-native (2026-11-27 7차 기준 원본 유지)

### S12-R6-01 (6차) 인물 프로필 격자(CharInfoMenu)에서 UP/DOWN 입력 시 KeywordMenu_init이 호출되어 키워드 목록 상태가 손상됨

- 원본 위치: `CharInfoMenu_KeyPressed` @0x2fb48 (`0x2fb90 MenuFrame_keyUpDownRow @0x61690`, `0x2fb98 -> 0x2fbdc b #0x5a4d8 KeywordMenu_init`)
- 포트 재현 지점: `src/packs/rop2/ui/menu.js` (인물 프로필 격자 키 핸들러), `src/packs/rop2/ui/host/collection-hub.js` (`profile` 뷰 키 핸들러)
- 보정 방법: `patched` 모드에서는 `ROP2-B16` (`CharInfoMenu_KeyPressed:skip-keyword-init`)으로 `KeywordMenu_init` 호출을 건너뛰어 `_iKeyOpenCnt`와 `_keyWordMenu` 목록 상태를 보존하고, `strict-original` 모드에서는 네이티브 `KeywordMenu_init` 상태 손상을 재현한다.
- 상태: Approved (ROP2-B16) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-R6-01 (6차) 퍼즐 미니게임 커서 그리기(MiniGame_Puzzle_drawCursor)에서 상단 내부 하이라이트가 외곽 상단 테두리를 덮어씀

- 원본 위치: `MiniGame_Puzzle_drawCursor` @0x65598 (`0x656ac..0x656c4` call 5: `(53, 117, 32, 1, 4, 0x3d3d3d)` over call 1 `(52, 117, 34, 1, 4, 0x848484)`)
- 포트 재현 지점: `src/packs/rop2/core/minigames/puzzle.js:71-72` (`cursorOps`: `r(1, 0, 0x20, 1, b)`)
- 보정 방법: `puzzle.js` `cursorOps`의 다섯 번째 `r(1, 0, 0x20, 1, b)`를 `r(1, 1, 0x20, 1, b)`로 바꾸면 외곽 테두리 아래쪽에 내부 하이라이트가 그려지지만, 비파괴 1px 시각 quirk이므로 원본 좌표를 유지한다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현


### S03-R7-01 (7차) EventMgr_loadEvtSpr 2슬롯 상한(sid 141 op13 3/4번 누락) 및 EventMgr_initValue 조기 카운트 초기화

- 원본 위치: `EventMgr_loadEvtSpr` @0x3e7b4 (`0x3e7e8 cmp #1 / ble`), `EventMgr_initValue` @0x3e710
- 포트 재현 지점: `src/packs/rop2/core/vm.js` (`_resetEvtSprOnMapLoad`, `_findReusableEvtSprSlot`, `loadEvtSpr`)
- 보정 방법: `patched` 모드(`ROP2-B22`)에서는 `EventMgr_initValue:free-evtspr-before-zero`로 `evtSprCount=0` 전에 `freeAllEvtSpr()`를 호출하고, `EventMgr_loadEvtSpr:reuse-slot-when-full`로 동일 `id` 또는 가장 오래된 완료(`mode === 2`) 슬롯을 재사용해 `sid 141 cid 0` `op13` 3/4번(`act2`/`act3`)을 누락 없이 로드한다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S04-R7-01 (7차) Map_procCamera state 18(op62) 종료 프레임 step 이중 가산 및 스킵 중 color/target 미저장 흑화(26곳)

- 원본 위치: `Map_procCamera` @0x60830..0x60894, `EventMgr_setPTone` @0x39234, `Map_setToneAlpha` @0x5cd7c
- 포트 재현 지점: `src/packs/rop2/core/vm.js` (`_stepToneAlpha`, `setPTone`, `setToneAlpha`)
- 보정 방법: `patched` 모드(`ROP2-B22`)에서는 `Map_procCamera:tone-terminal-early-return`으로 `count === 0` 종료 스냅 직후 즉시 반환해 `step` 이중 가산(`alpha=200 -> alpha255=114`)을 막고, `EventMgr_setPTone:skip-store-color-target`·`Map_setToneAlpha:skip-store-color-target`으로 `#` 스킵 `on != 0` 시에도 `color`와 `target`을 저장한다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R7-01 (7차) Cursor_moveAndCheck lastDir 뒤늦은 기록(반대 돌진) 및 EventMgr_checkTouchSelect 선택지 막대 포함/4px 여백 초과

- 원본 위치: `Cursor_moveAndCheck` @0x31c94, `Cursor_setBeforeCursor` @0x308a8, `EventMgr_checkTouchSelect` @0x3999c
- 포트 재현 지점: `src/packs/rop2/core/cursor.js` (`stampStepDirBeforeRestore`, `cursorVisualAfterRefreshRoP2`), `src/packs/rop2/core/boot.js` (`applyRefreshCursorVisual`), `src/packs/rop2/render/select.js` (`selectRowAt`), `src/packs/rop2/ui/host/select.js` (`handlePointer`)
- 보정 방법: `patched` 모드(`ROP2-B17`)에서는 `Cursor_moveAndCheck:record-lastDir-before-restore`로 `cursorSetBefore` 전 이동 방향을 `lastDir`에 먼저 기록하고, `EventMgr_checkTouchPoint:select-drawn-bounds`로 선택지 막대 배타적 경계(`[row.x+inset, row.x+row.w-inset) x [row.y, row.y+row.h)`, 비선택 `inset=4`)를 적용한다.
- 상태: Approved (ROP2-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-R7-01 (7차) NewGame "at" 삭제, ResReQ 자동저장, OptMenu sob 저장이 저장소 실패 반환값을 무시하고 허위 성공 안내 또는 무음 유실

- 원본 위치: `NewGame_selectNewGame` @0x753bc, `ResReQ_KeyPressed` @0x752d4, `OptMenu_ifChangeThenSave` @0x46724, `OptMenu_saveFile` @0x46690
- 포트 재현 지점: `src/packs/rop2/ui/host/title.js` (`runNamedTitleSeam`, `runTitleDeleteSeam`, `runResReqAutoSaveSeam`, `seamConfirm`), `src/packs/rop2/ui/host/saves.js`, `src/packs/rop2/host/state.js` (`activateRop2TitleConfirm`), `src/packs/rop2/host/options.js`, `src/packs/rop2/host/save-flows.js`, `src/packs/rop2/host/menus.js`, `src/packs/rop2/index.js`
- 보정 방법: `patched` 모드(`ROP2-B19`)에서는 `NewGame_selectNewGame:delete-save-failure`, `NewGame:seam-write-failure`, `ResReQ_KeyPressed:restart-save-failure`, `OptMenu_saveFile:option-save-failure` 등을 통해 저장소 삭제·쓰기 실패 반환값과 예외를 확인해 실패 알림을 띄우고 허위 성공 진행을 차단한다.
- **2026-12-17 보정 반영** 다시하기(`Restart`) `ResReQ` 경로(`activateRop2TitleConfirm`의 `deferLoaderAutosave` 이후 단일 스탬프 `saveRun`)에서 성공한 자동저장 뒤 `'저장했습니다.'` 안내가 떠 있는 동안 이전 맵으로 다시 덮어쓰던 웹 전용 2차 쓰기를 제거했고, 안내 화면 도중 종료해도 레코드 오프셋 `7..9`가 `0, 0, 0`으로 유지됨을 확인했다. 또한 옵션 저장 거부(`OptMenu_saveFile:option-save-failure`) 시 화면에 실패 알림(`저장 실패`)을 표시하고 재시도(`pendingProfileSave`)를 제공하며 건드리지 않은 엔딩·SMS 바이트와 변경한 토글 상태를 보존한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

> **2026-12-17 추가 원본 오류 관찰 (`P2-10` 별칭)** 소스 주석과 테스트에서 `P2-10`으로 부르는 계통은 거부된 저장소 읽기를 빈 기록으로 취급해 이후 덮어쓰는 원본 오류이며, 기존 `ROP2-B19`와 호스트 보정 후속으로 추적한다. 모의 파일 결함을 주입한 에뮬레이터 환경에서 원본 ARM32 바이너리를 실행해 아래를 확인했다(실기기 디스크·결제 검증은 아님).
>
> - **25바이트 `ia` 읽기 결함** `MX_sdLoadData`가 헤더 오류 `-1102` 또는 열기 오류 `-1106`을 반환하면 `GameData_LoadItemData`(@0x40d8c)가 이를 빈 상태로 처리해 가방과 `_switchColl`을 비운다 -> 이후 `NetMenu_buySuc`(@0x6ab28)가 `GameData_SaveItemData`(@0x40cfc)로 `ia`만 기록해 기존 `[4, 130]` 보유 상태가 `[130]`만으로 덮어써지며 `131` 구매에서도 같은 덮어쓰기가 발생한다 -> 기대 동작으로는 읽기 거부를 미존재와 구분해 기존 기록을 보호하고 실패를 보고해야 한다.
> - **508바이트 `at` 및 `sob` 결함** `GameData_SaveEndSwitch`(@0x414d4)는 `at` 읽기 실패 시 `0x41558 -> 0x41694 -> 0x4164c` 경로로 0으로 채운 508바이트 `at`를 재기록해 직전 진행 위치 `31`이나 `49`가 `0`으로 소실될 수 있으며, `sob` 옵션만 읽을 수 없을 때는 기본 옵션 값이 기존 옵션을 대체할 수 있다.
> - **네이티브·웹 저장 방식 차이 및 웹 보정** 네이티브 APK는 `at`·`ia`·`sob` 파일이 분리되어 있지만 웹 포트는 `at`와 `ia`(및 웹 전용 지연 픽업 대기열)를 한 JSON 저장값에 함께 보관하므로 읽기 거부 뒤 덮어쓰기가 일어나면 부가 데이터까지 함께 소실될 수 있다. `patched` 모드 웹 구현은 `readEnvelopeResult`(`{ throwOnError: true }`)로 예외 발생 읽기를 미존재(`absent`)와 구분해 즉시 거부하고 잘못된 덮어쓰기를 차단하며 실패를 알린다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고). 복원 쓰기까지 연속 실패하면 여러 키를 함께 되돌리지 못할 수 있다.

### S09-R7-01 (7차) EventMgr_drawText mode 2 226px 폭 오계산(8px 하향 치우침) 및 HF_GetLineWidth start 무시 오측정

- 원본 위치: `EventMgr_drawText` @0x3c9c0 (mode 2), `HF_GetLineWidth` @0x528d0
- 포트 재현 지점: `src/packs/rop2/render/textbox.js` (`resolveMode2LineCountWidth`, `computeTextBoxLayout`, `rop2GetLineWidth`)
- 보정 방법: `patched` 모드(`ROP2-B20`)에서는 `EventMgr_drawText:mode2-wrap-width`로 mode 2(`op37`/`op41`) 줄 수 계산 폭을 `tb.width`(`lcdW - 40`)로 통일하고, `HF_GetLineWidth:start-offset-bounds`로 `rop2GetWidth2(cells, start + b, start + a, width)`를 측정한다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R7-01 (7차) 12칸 만석 시 op31/op32 및 ItemPop_processItemDisAsm 아이템 영구 소실·가짜 팝업·QuickMenu _quick[1]=-1 팬텀 장착

- 원본 위치: `EventMgr_increaseItem` (`op31`) @0x3afec, `op32` @0x3f040, `ItemPop_processItemDisAsm` @0x57e4c
- 포트 재현 지점: `src/packs/rop2/core/vm.js` (`_execOp31Acquire`, `_execOp32Acquire`, `deliverPendingPickup`), `src/packs/rop2/ui/item-menu.js` (`processItemDisAsm`), `src/packs/rop2/ui/quick-menu.js` (`processItemDisAsm`), `src/packs/rop2/index.js`
- 보정 방법: `patched` 모드(`ROP2-B18`)에서는 만석 시 `EventMgr_increaseItem:queue-full-bag`·`EventMgr_op32:queue-full-bag`으로 획득을 `pendingBagPickups`에 적재하고 빈 슬롯이 생길 때 `deliverPendingPickup()`으로 지연 지급하며, `ItemPop_processItemDisAsm:bag-space-guard`·`quick-bag-space-guard`로 `freeSlots < n - 1` 분해를 차단한다.
- **2026-12-17 보정 반영** 합성 만석 테스트 기준으로 웹 전용 지연 픽업 대기열(`pendingBagPickups`)은 활성 런 기록(`at`와 함께 저장)을 통해 `Continue` 이후에도 유지되며, 씬 재진입 시 중복 적재를 막고(`EventMgr_op32:skip-duplicate-pending-16`), `Restart`·`처음부터`·시간제한 게임오버 초기화(`GameFrame_freeGameOver:filter-pending-ch2-items`) 시 정리된다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R7-02 (7차) QuickMenu 단독방 비활성 전달 2연탭 진입, 3번째 조합 미리보기 누락 및 _bag 바이트 인덱싱(bagByte)

- 원본 위치: `QuickMenu_checkTouchPoint` @0x6ecc8 / @0x6ed68, `QuickMenu_drawMergeItem` @0x700fc, `QuickMenu_Render` @0x71080
- 포트 재현 지점: `src/packs/rop2/ui/quick-menu.js` (`touchInvenOrMerge`, `touchMainCmd`, `renderQuickState0`, `drawMergeItem`)
- 보정 방법: `patched` 모드(`ROP2-B18`)에서는 `QuickMenu_checkTouchPoint:cmd-total-bound`와 `QuickMenu_Render:guard-pass-empty-roster`로 단독방 비활성 전달 진입을 차단하고, `QuickMenu_drawMergeItem:fixed-3-slots`로 3개 조합 슬롯을 항상 그리며, `QuickMenu_checkTouchPoint:halfword-item-check`로 16비트 `itemAt`을 검사한다.
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R7-03 (7차) QuickMenu 장착 슬롯/useData/스크롤 비방향키 및 ItemMenu 팝업 상단 6탭/transferFlag==-2/거절 시 조기 해제

- 원본 위치: `QuickMenu_OnMsgOpen` @0x7090c, `QuickMenu_getItemIdx` @0x6e3f4(`0x6e428` 포함), `Cursor_changeItem` @0x31198 -> `GameData_changeUseItem` @0x4202c, `QuickMenu_KeyPressed` @0x70a84, `ItemMenu_checkTouchPoint` @0x57a64, `ItemPop_keyPressed` @0x589a8, `ItemPop_select` @0x588d0
- 포트 재현 지점: `src/packs/rop2/ui/quick-menu.js` (`rop2QuickMenuOpen`, `changeItem`, `keyPressed`), `src/packs/rop2/ui/item-menu.js` (`itemLeafTouch`, `itemPopKey`, `itemPopSelect`), `src/packs/rop2/host/input-router.js` (`routeRop2SavedInputTap`), `src/packs/rop2/host/quick-menu.js`
- 보정 방법: `patched` 모드(`ROP2-B18`)에서는 `QuickMenu_OnMsgOpen:sync-equipped-slot`, `QuickMenu_changeItem:sync-usedata-slot`, `QuickMenu_KeyPressed:scroll-ignore-non-lr`, `ItemMenu_checkTouchPoint:gate-pills-to-state0`, `ItemPop_keyPressed:transfer-disabled-ignore-non-lr`, `ItemPop_select:skip-init-usedata-on-refusal` 여섯 경로로 상태와 입력을 유지한다.
- **2026-12-17 정정·보완** 기존 `원본 위치`에 적었던 `0x6e428`은 `QuickMenu_getItemIdx`(@0x6e3f4) 내부 주소이며 실제 아이템 장착 변경 경로는 `Cursor_changeItem`(@0x31198) -> `GameData_changeUseItem`(@0x4202c)이다(기존 정책 항목 이름 `QuickMenu_changeItem:sync-usedata-slot`은 그대로 유지한다). `P2-11`은 웹 퀵메뉴가 활성 객체 `state.qm.active` 대신 래퍼 `state.qm`을 넘기던 문제였다. 수정 후 실제 터치 장착·조합이 복원됐으며 레거시 `ItemMenu` QA 순서(`selectUseSlot`·`combineSlots`)와는 따로 동작한다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R7-04 (7차) 출하 데이터 Recipe 27 (118:검은색 칩 + 114:칩 리더기 -> 133:블랙 리더기) Item 114 포화·Item 118.mix 누락으로 조합 불가

- 원본 위치: 출하 `data.vfs.mp3` 아이템 테이블 (`Item 114` 3슬롯 포화 / `Item 118.mix` 누락), `ItemPop_setMergedItem` @0x57300, `ItemPop_processItemMerge` @0x57f4c
- 포트 재현 지점: `src/packs/rop2/ui/item-menu.js` (`setMergedItem`, `processItemMerge`), `src/packs/rop2/ui/quick-menu.js` (`setMergedItem`, `processItemMerge`)
- 보정 방법: `patched` 모드(`ROP2-B18`)에서는 `ItemPop_setMergedItem:symmetric-recipe-fallback` 및 `ItemPop_processItemMerge:symmetric-recipe-fallback`으로 `content.recipes`를 양방향 대칭 스캔해 `Recipe 27` 조합을 복구한다.
- 상태: Approved (ROP2-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-R7-01 (7차) KeywordMenu_drawBg _isGameMode==0 가드 누락으로 무"at" 컬렉션 허브 키워드 스토리 분류 0/1/2 하단 푸터 공백

- 원본 위치: `KeywordMenu_drawBg` @0x59d58 (`@0x5a118..0x5a14c`)
- 포트 재현 지점: `src/packs/rop2/render/collection.js` (`collectionKeywordFooterDraws`)
- 보정 방법: `patched` 모드(`ROP2-B20`)에서는 `Collection_KeywordMenu_drawBg:bypass-zero-access-byte`로 비게임 컬렉션 허브 키워드 스토리 분류 `0/1/2`의 `accessByte === 0` 조기 반환을 우회해 하단 푸터를 정상 렌더링한다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-R7-02 (7차) '9' 키워드 단축메뉴 '9' 닫기 누락, '1'/'3' 탭 누수 및 취소 코너 (190..240, 370..390) 무반응

- 원본 위치: `KeywordMenu_KeyPressed` @0x5ac30, `KeywordMenu_checkTouchPoint` @0x5a580
- 포트 재현 지점: `src/packs/rop2/ui/menu.js` (`allowKeywordShortClose`, `resolveLeafTabKeyLive`, `shouldCancelMenuTouch`), `src/packs/rop2/ui/host/collection-hub.js` (`isHubKeywordCancelTap`)
- 보정 방법: `patched` 모드(`ROP2-B20`)에서는 `KeywordMenu_KeyPressed:short-menu-9-grid-close`, `GameMenu:quick-block-tab-keys`, `KeywordMenu_checkTouchPoint:cancel-corner-zone`, `KeywordMenu_checkTouchPoint:cancel-corner`로 단축메뉴 닫기/격리 및 취소 코너 터치를 보정한다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-R7-03 (7차) 출하 씬 헤더 header.b7(_iMiniMapIdx) 오기재로 갑판 씬(36->40), sid 63(27->26), sid 150(31->28) 미니맵 오표시

- 원본 위치: `data.vfs.mp3` 씬 헤더 `header.b7`, `Map_eventSceneInfo` @0x5def0, `MiniMap_Render` @0x495a8
- 포트 재현 지점: `src/packs/rop2/render/menu.js` (`S12_R7_DECK_SCENES`, `resolvePatchedMiniMapIdx`, `resolveMiniMapState`), `src/packs/rop2/index.js`
- 보정 방법: `patched` 모드(`ROP2-B20`)에서는 `MiniMap:remap-mistagged-b7`로 갑판 씬(`[95, 116, 122, 123, 124, 125, 145, 155]` / `roomId >= 40` -> `40`), `sid 63 -> 26`, `sid 150 -> 28`로 재매핑한다.
- 상태: Approved (ROP2-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R7-01 (7차) MiniGame_KeyReleased가 프레임 사이 짧은 키 입력을 NOKEY로 즉시 지워 전 10종 미니게임 빠른 입력 유실

- 원본 위치: `MiniGame_KeyReleased` @0x64104
- 포트 재현 지점: `src/packs/rop2/ui/key-latch.js` (`rop2MiniGameKeyReleased`)
- 보정 방법: `patched` 모드(`ROP2-B23`)에서는 `MiniGame_KeyReleased:retain-unconsumed-tap`으로 아직 소비되지 않은 짧은 탭을 `rop2MiniGameProcessFrame` 실행 시까지 유지한다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R7-02 (7차) MiniGame_KeyProc 인트로 팝업에서 비게이트 키 입력 시 _iKeyCode 미초기화로 OK/CLR/터치 차단

- 원본 위치: `MiniGame_KeyProc` @0x67f98 (`@0x68118 cmn r0,#0x10; bne #0x68094`)
- 포트 재현 지점: `src/packs/rop2/core/minigames/index.js` (`miniKeyProcClearsLatch`)
- 보정 방법: `patched` 모드(`ROP2-B23`)에서는 `MiniGame_KeyProc:clear-intro-non-gate-latch`로 인트로 팝업의 비게이트 키 처리 후 `_iKeyCode` 래치를 즉시 비워 후속 OK/CLR/터치를 정상 수신한다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R7-03 (7차) 타이밍(slots 4/8) MiniGame_KeyProc -> Timing_pressKey가 OK/방향키를 오답 100으로 처리해 HP 차감 및 글리프 실패 유발

- 원본 위치: `MiniGame_KeyProc` @0x682c8, `MiniGame_Timing_pressKey` @0x6430c
- 포트 재현 지점: `src/packs/rop2/core/minigames/timing.js` (`pressKey`)
- 보정 방법: `patched` 모드(`ROP2-B23`)에서는 `MiniGame_Timing_pressKey:ignore-unmapped-key`로 `v === 100`인 미매핑 키 입력을 즉시 반환 처리해 HP 차감 및 글리프 실패를 방지한다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R7-04 (7차) 아날로그 자물쇠(slots 0/1) 회전 중 행 전환 시 회전 미정산으로 새 행 숫자 공백 및 회전 전이

- 원본 위치: `MiniGame_KeyProc` @0x6813c, `MiniGame_checkTouchPoint` @0x64864, `MiniGame_Ana_Render` @0x67784
- 포트 재현 지점: `src/packs/rop2/core/minigames/ana.js` (`settleSpinOnCursorChange`), `src/packs/rop2/core/minigames/touch.js` (`switchAnaRow`)
- 보정 방법: `patched` 모드(`ROP2-B23`)에서는 `MiniGame_KeyProc:ana-row-switch-settles-spin` 및 `MiniGame_checkTouchPoint:ana-row-switch-settles-spin`으로 행 전환 시 회전 `mode <= 1`을 `-1`로 즉시 정산한다.
- 상태: Approved (ROP2-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R7-01 (7차) Collection_Proc 및 NetMenu_buySuc 12칸 만석 시 열쇠 아이템(130/131/132) 영구 소실·_switchColl 선점·무"at" 신규 "at" 생성

- 원본 위치: `Collection_Proc` @0x7491c / @0x74998, `NetMenu_buySuc` @0x6ab28, `MTX_Result_CB` @0x696f8
- 포트 재현 지점: `src/packs/rop2/core/collection.js` (`tryGrantCollectionReward`, `applyCollectionRewards`, `grantNextCollectionReward`), `src/packs/rop2/ui/host/collection-hub.js` (`deferBagFullHubReward`, `persistRewardSave`), `src/packs/rop2/ui/host/title.js` (`applyCashPurchaseRefusal`), `src/packs/rop2/host/state.js` (`purchaseRop2TitleItem`), `src/packs/rop2/index.js`
- 보정 방법: `patched` 모드(`ROP2-B19`)에서는 `Collection_Proc:defer-full-bag-reward`·`defer-bag-full-reward`·`save-ia-only-no-run` 및 `NetMenu_buySuc:bag-full-refusal`로 가방이 가득해 아직 지급하지 못한 허브 보상을 보류하고 `_switchColl` 비트를 세우지 않으며, 실행 중인 게임이 없으면 `"ia"`만 저장하고 캐시샵 만석 구매를 거절한다. 공간이 생겨 지급한 허브 보상은 이후 저장이 실패해도 세션에 남으며, 실패 표시와 재저장 요청이 남은 뒤 다음 저장에 포함될 수 있다.
- **2026-12-17 추가 관찰** 오프라인 모의 타이틀 상점은 일괄 구매 거절 경로가 아니다. 제공된 APK에서는 ARM64 브리지가 두 번째 인자로 `0`을 전달하고 `MTX_Result_CB`(@0x696f8)가 `0` 또는 `-9`를 수락해 `NetMenu_buySuc`(@0x6ab28)이 열쇠 `130`/`131`을 지급한 뒤 상태 `37`/`38`로 전환한다(외부 실제 결제 없음). 만석(`bag-full`)과 저장 쓰기 거부(`save-failed`), 읽기 거부(`storage-read-failed`)는 네트워크 오류 안내(`T_CASH[11]`)와 구분된다. `patched` 모드(`ROP2-B19`)에서는 저장이 거절된 상점 구매만 임시로 넣은 열쇠와 `_switchColl` 비트를 되돌리고 실패 안내를 표시하며, 허브 보상은 이 경로와 분리된다([승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R7-02 (7차) NewGame_selectNewGame / GameData_LoadGame '처음부터'의 "ia" 열쇠와 수집 비트 유지(2026-12-17 정정) 및 첫 자동저장 실패 보호

- 원본 위치: `NewGame_selectNewGame` @0x75400, `GameData_LoadGame` @0x42330..0x4236c, `Item_removeAllExceptCollItem` @0x57074
- 포트 재현 지점: `src/packs/rop2/ui/host/saves.js` (`applyNewGameItemReset`, `beginNewGame`), `src/packs/rop2/host/state.js` (`activateRop2TitleConfirm`)
- 보정 방법: 원본·`strict-original`·`patched` 모두 `'처음부터'` 성공 시작 시 일반 아이템만 비우고 컬렉션 열쇠(`130`/`131`/`132`)와 `ia[24]`(`_switchColl`, 플래그 단독 상태 포함)는 유지된다. 원작자의 의도는 확인되지 않았다. `src/packs/rop2/core/saves.js`의 `resetItemState`는 `beginNewGame`에서 호출되지 않으며 `src/packs/rop2/ui/host/saves.js`의 `applyNewGameItemReset`이 `ROP2-B19`의 `GameData_LoadGame:newgame-reset-ia` 항목의 실제 함수이고 이름과 달리 가방을 초기화하지 않으며 관측 기록만 남긴다. `'처음부터'` 삭제(`confirm:newGame:delete`)는 첫 자동저장 전 직전 `"at"`만 지우며, `patched` 모드에서는 첫 자동저장 실패 시 `ia` 열쇠와 기존 `profile`/`sob` 엔딩을 보존한 채 실패 안내를 띄우고 허위 시작을 막는다(관련 `Restart` `ResReQ` 단일 스탬프 저장 및 옵션 저장 실패 복구는 `S08-R7-01 (7차)` 및 [승인된 원본 동작 개선](rop2-original-bug-fixes.md) 참고).
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R7-03 (7차) GameData_SaveEndSwitch가 "at"+0x1e0 _switchShowHero 저장을 누락해 엔딩/게임오버 저장 시 주인공 해금 초상화 소실

- 원본 위치: `GameData_SaveEndSwitch` @0x414d4
- 포트 재현 지점: `src/packs/rop2/ui/host/saves.js` (`saveEndSwitch`)
- 보정 방법: `patched` 모드(`ROP2-B19`)에서는 `GameData_SaveEndSwitch:persist-showHero`로 `rec.showHero`에 `live.showHero`를 비트 OR로 병합해 엔딩/게임오버 저장 시에도 해금 초상화를 영속화한다.
- 상태: Approved (ROP2-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-R7-01 (7차) 무음 방 수첩 닫기(GameFrame_Process) 및 옵션 CLR 시 requestedBgmIdx < 0/NULL 클립 무음 방에서 이전 BGM 부활

- 원본 위치: `GameFrame_Process` @0x4590c, `OptMenu_KeyPressed` @0x479bc
- 포트 재현 지점: `src/packs/rop2/core/audio.js` (`dispatchOptionsMenu`, `dispatchGameFrameProcess`)
- 보정 방법: `patched` 모드(`ROP2-B25`)에서는 `GameFrame_Process:skip-first-draw-silent-bgm`과 `OptMenu_KeyPressed:keep-silent-room-on-clear`로 무음 방 진입·복귀 시 유령 BGM 재개/재로드를 차단한다.
- 상태: Approved (ROP2-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-R7-02 (7차) 옵션 탭에서 '1'/'3' 키 또는 상단 탭 터치 이탈 시 SM_loadBgSoundClip 누락으로 수첩 전체 무음 및 SM_ReleaseMenuSnd 누락

- 원본 위치: `OptMenu_KeyPressed` @0x47964, `OptMenu_checkTouchPoint` @0x47528, `SM_loadBgSoundClip` @0x717fc, `SM_ReleaseMenuSnd`
- 포트 재현 지점: `src/packs/rop2/core/audio.js` (`dispatchOptionsTabAway`), `src/packs/rop2/ui/menu.js` (`handleTopTabTouch`), `src/packs/rop2/index.js`
- 보정 방법: `patched` 모드(`ROP2-B25`)에서는 `OptMenu_tabAway:restore-or-silence-bgm`으로 유음 방의 옵션 탭 이탈 시 `reloadBgm` + `playBgmSound`를 호출해 BGM을 복원하고, `OptMenu_checkTouchPoint:release-menu-snd`로 메뉴 효과음을 정리한다.
- 상태: Approved (ROP2-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-R7-01 (7차) EventMgr_loadSkyImg(op25) u8(370)-u8(400)=-30 엔딩 하늘 1프레임 붕괴 + 게임오버 90% 급암전 + 스태프롤 80% 밴드 캡

- 원본 위치: `EventMgr_loadSkyImg` @0x3e2f4 (`op25`), `GameFrame_drawGameOver` @0x43b38, `EventMgr_drawStaff` @0x3b9d8
- 포트 재현 지점: `src/packs/rop2/core/sky.js` (`rop2SkyHoldByte`, `loadRoP2Sky`, `stepRoP2Sky`), `src/packs/rop2/render/gameover.js` (`computeGameOverFadeAlpha`), `src/packs/rop2/render/credits.js` (`creditsBottomAlphas`)
- 보정 방법: `patched` 모드(`ROP2-B22`)에서는 `EventMgr_loadSkyImg:hold-duration`으로 16비트 높이 차(50프레임 하한)를 적용하고, `GameFrame_drawGameOver:full-fade-alpha`로 state 2 페이드를 `0..100%`로 보정하며, `EventMgr_drawStaff:mirror-bottom-band-alphas`로 하단 밴드 알파를 `[70, 80, 90, 100]` 대칭으로 맞춘다.
- 상태: Approved (ROP2-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

<a id="p2-24"></a>

## P2-24 엔딩16 ‘농락’ 제목이 흰 배경에 가려지는 문제 (2026년 12월 18일)

- **상태** 2026년 12월 18일에 승인된 `ROP2-B26`으로, 기본 모드에서는 흰 배경 위의 `[농락]`만 검은색으로 그린다. 제목을 가리려는 의도였는지는 알 수 없다.
- **보이는 현상** 수정 전에는 흰색 페이드 뒤에 주황색 엔딩16이 보이고 그 오른쪽의 흰색 `[농락]`은 읽을 수 없다.
- **원본 스크립트** `ms/SCR_M_92` 씬 92 방 37 함수 28에서 함수 시작 기준 `OP54 [1, 1, 5] @76`이 흰색 페이드를 설정하고 `OP42 [3, 78, 50] @90`이 문자열 78을 모드 8로 그리며 `OP15 [15] @96`이 게임 오버 ID 15로 이어진다. 문자열 78은 `{엔딩16& [농락]`이다.
- **엔진 동작** `Map_drawMap`은 페이드 뒤에 배경을 흰색으로 채운다. `EventMgr_drawText` 모드 8에는 대사창과 외곽선이 없고 `&`가 글자색을 흰색으로 바꾼다.
- **수정 전 확인** 웹 플레이 프레임 38장에서 흰 제목이 가려졌고 `patched`, `strict-original` 모두 흰 제목이었다. 실기기에서는 확인하지 않았다.
- **수정 뒤 확인** 기본 모드로 처음부터 플레이해 검은색 제목을 읽었고 내부 ID 15로 끝났다. 프로필, SOB 바이트는 `[0, 128, 0, 0]`이었다.