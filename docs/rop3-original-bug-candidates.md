# 원본 버그 후보 (팩3 클린룸 감사)
> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **Wave 4 모듈 전환 반영 (`d47a9d04c`)**: 팩 1–3 호스트는 각각 [`src/packs/rop1/index.js`](../src/packs/rop1/index.js) (`src/packs/rop1/host/` `19`모듈), [`src/packs/rop2/index.js`](../src/packs/rop2/index.js) (`src/packs/rop2/host/` `15`모듈), [`src/packs/rop3/index.js`](../src/packs/rop3/index.js) (`src/packs/rop3/host/` `16`모듈)로 모듈화되어 있으며, 구 단일 파일(`src/app.js` 등)은 `Wave 4`에서 폐지·이관되었다. 모든 `cleanroom` 후보 판정 및 `PatchPolicy` (`patched` / `strict-original`) 계약은 동일하게 유지된다.
>
> ※ 후보 목록 아래 '항목별 위치'의 파일 경로는 Wave 4 모듈 경로(`src/packs/rop1|2|3/...`)로 표기했으며, 행 번호는 이관 전 구 파일 기준 기록이다.

팩 3의 원본 APK에서 재현한 문제와 처리 결과를 기록한다. 2026-12-18에 실플레이와 원본 대조로 3건을 추가해 **108건 중 103건을 보정하고 5건을 원본대로 유지**한다. `patched`에서 적용하는 35개 규칙과 각 후보의 대응은 [승인된 원본 동작 개선](rop3-original-bug-fixes.md)에 있다. `strict-original`에서는 108건 모두 원래 동작을 따른다.

- 보정하기로 하면 해당 항목을 [승인된 원본 동작 개선](rop3-original-bug-fixes.md) 표에 ROP3-Bxx로 올리고, 코드의 `ORIGINAL-BUG <ID>` 표시 지점을 보정안대로 고친다.
- 이미 승인되어 포트가 원본과 다르게 동작하는 항목(사용자 결정 D1: 서버 화면의 로컬 오프라인 응답)은 이 문서에 넣지 않는다. 승인된 보정은 [승인된 원본 동작 개선](rop3-original-bug-fixes.md)에 감사 항목 ID와 함께 기록한다.
- 원본 코드에는 있지만 출하된 게임 데이터로는 일어나지 않는 동작(도달 불가)은 이 문서에 넣지 않는다. 그 판정과 근거는 감사 기록에만 남긴다.
- 감사 라운드마다 ID가 새로 매겨진다. 2차 이후 항목은 ID 뒤에 `(2차)`처럼 라운드를 붙인다. 코드의 `ORIGINAL-BUG` 표시는 라운드 없이 원래 ID를 쓰므로, 같은 ID의 표시가 두 곳이면 항목별 위치의 파일 경로로 구분한다.
- 이 문서는 클린룸 감사 기록에서 생성된다. 이전 감사 문서를 근거로 쓰지 않는다.

> **2026-11-28 4차 행동-전용 분류 완료 (105/105)**: 승인(Approved, `ROP3-B01`..`ROP3-B32`) **100건** + 원본 유지(`keep-native`) **5건** = **105건** 전체 판정 완료 (2026-11-25 76건 + 2026-11-26 3차 2건 `S12-K01 (3차)`·`S13-K01 (3차)` + 2026-11-28 4차 신규 27건, 44건 `keep-native`->`Approved` 승격(`ROP3-B23`..`ROP3-B32`), 플랫폼/오프라인 결정 D1 별도). 상세 보정 위치·정책은 [승인된 원본 동작 개선](rop3-original-bug-fixes.md) 및 `src/packs/rop3/core/patches/policy.js` 참고.

| ID | 항목 | 원본 동작 | 버그로 보는 이유 | 현재 포트 | 보정안 | 판정 |
|---|---|---|---|---|---|---|
| P3L3-01 | 인게임 진입 전 콜드 상태에서 TimeLine_OnMsgOpen 진입 시 _bInGame 검사 없이 GameFrame_PlaytimePause(1)이 호출되어 플레이타임이 99:59:59로 고정되고 미션 9·랭킹 기록·컬렉션 달성률이 오염됨 | 한 번도 본편 로더(LoadFrame_Process+0x9c @0x6d968 -> GameFrame_PlaytimeStart @0x4fd30)를 거치지 않은 콜드 프로세스에서는 _gameFrame+0x68(일시정지 플래그)이 0이고 _gameFrame+0x60(시작 시각 스탬프)도 0이다. 타이틀 환경설정(OptMainMenu_OnMsgOpen(1))에서 키 '3'으로 시스템 메뉴(탭 4)까지 이동하는 모든 도달 가능한 콜드 경로는 탭 2(GameMenu_select @0x55cd0-@0x55cdc -> TimeLine_OnMsgOpen(0, 1) @0x54ef4)를 반드시 거치는데, TimeLine_OnMsgOpen은 _bInGame 검사 없이 GameData_incTimeLCnt @0x54f08와 GameFrame_PlaytimePause(1) @0x54fb4-@0x54fb8을 무조건 호출한다. 그 결과 GameFrame_PlaytimePause @0x4fc94가 _gameFrame+0x68을 0에서 1로 바꾸면서 MC_knlCurrentTime()(현재 Unix epoch 밀리초) - 0을 _lPlayTime에 더하고, 합산값이 8시간 임계값(0x1b77400)을 넘으므로 GameData_setMissionSwitch(9, 1) @0x4fcf4-@0x4fd00을 호출해 미션 9를 달성 처리한다. 뒤이어 시스템 메뉴 저장하기(GameData_saveType(0) -> GameData_saveKGameData @0x4e714)가 실행되면 GameFrame_PlaytimeForRank @0x4f7c4가 _lPlayTime을 0x15752618(359,999,000 ms = 99:59:59)로 클램프하여 저장하고, clearCnt == 1일 때는 _lRankTime까지 0x15752618로 덮어쓰며(@0x4e8cc), CollMain_checkCompPercent(0) @0x4e774가 추가된 미션 9 비트를 포함해 달성률(compPercent)을 재계산한다. | 컬렉션 메뉴에서도 열리는 MissionMenu_OnMsgOpen @0x87998은 0x87a40-0x87ad0에서 _bInGame != 0일 때만 GameFrame_PlaytimePause(1)을 호출하도록 가드되어 있는 반면, 본래 인게임 전용으로 설계된 TimeLine_OnMsgOpen에는 _bInGame 가드가 누락되어 있다. 이로 인해 타이틀 환경설정 단축키 우회 경로로 타임라인 탭을 스쳐 지나가기만 해도 시작된 적 없는 타이머 스탬프(0) 기준의 epoch 시각이 누적 플레이타임에 더해져 플레이타임이 최대치(99:59:59)로 고정되고 8시간 플레이 미션(미션 9)과 1회차 클리어 랭킹 시간 기록까지 비정상적으로 변조된다. | patched: ROP3-B01 보정 / strict-original: 원본 재현 | MissionMenu_OnMsgOpen @0x87a40과 동일하게 인게임 진입 전(!rop3GameStarted, _bInGame == 0)에는 TimeLine_OnMsgOpen이 콜드 상태의 플레이타임 시계에 현재 시각(Date.now())을 합산하거나 미션 9를 해금하지 않도록 차단한다. | `Approved (ROP3-B01)` |
| S01-13 | 대사 속도 테이블이 3바이트뿐인데 범위 검사 없이 인덱싱해 속도 254에서 인접 데이터를 읽음 | setCurLineLength @0x48290이 TALK_SPEED 3바이트 테이블(@0xa805c)을 속도 제어 바이트로 인덱싱합니다. 배포 대사에 있는 아포스트로피-점("'")은 254로, 테이블을 벗어나 인접 .data를 나눗수로 읽습니다. | 해당 문자가 들어간 대사에서 글자 공개 속도가 비정상적으로 빨라지거나 느려집니다. | 원본 그대로 재현 (keep-native) | 속도 값을 테이블 범위로 제한해야 합니다. | `keep-native` |
| S01-V02 (2차) | 콜드 컨티뉴 시 첫 화자 0의 이름표가 반대쪽에 표시됨 | 앱 재시작 후 세이브를 로드(Continue)하면 EventMgr_initGlobal이 이벤트 매니저 메모리를 0으로 초기화하여 직전 화자 번호(+0xd1)와 방향(+0xd2)이 0으로 유지됩니다. 이후 첫 번째 대사의 화자가 0번인 경우, EventMgr_setPrintPDir에서 직전 화자 0과 일치하여 방향이 바뀌지 않고 0(우측)으로 유지됩니다. | 초기 상태에서 직전 화자가 실제로 화자 0이 아니었음에도 직전 화자 번호가 0으로 초기화되어 있어, 첫 화자 0의 이름표가 정상적인 첫 화자 방향인 좌측(1)이 아닌 우측(0)에 표시되는 초기화 버그입니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 콜드 초기화 시 dialogueBox.pdir의 last를 -1로 설정하여 첫 화자 0 대사 시 좌측(1)으로 전환되도록 수정합니다. | `Approved (ROP3-B31)` |
| S02-01 (2차) | 미니게임 로더 동작 중 앱 숨김 시 재개할 때 경과 플레이타임이 누락됨 | LoadFrame 6이 라이프사이클 콜백을 소유하는 동안 앱 숨김/표시가 발생해도 플레이타임이 계속 누적됩니다. 2,000ms 경과 상태에서 60,000ms 동안 숨겼다가 로더가 활성 상태이거나 비동기 로딩이 숨김 중에 완료된 경우에도 복귀 후 다음 플레이타임 일시정지 시 62,000ms가 산출됩니다. | 설치된 미니게임 프레임은 이후 GameFrame_HideNotify를 사용하여 플레이타임을 일시정지하므로, 로더 중에만 숨겨진 시간까지 플레이타임으로 누적되는 것은 의도되지 않은 것으로 보입니다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | APK 자체를 수정한다면, 설치된 미니게임 프레임과 일관되게 로더 숨김 시 플레이타임을 일시정지하고 표시 시 기준점을 재설정해야 합니다. | `Approved (ROP3-B23)` |
| S02-02 (2차) | 도달 가능한 손상된 속도 제어 문자가 원래 CP949 바이트 대신 유니코드 코드 포인트를 읽음 | ms/SCR_M_131 F1 byte 5의 32번 문자열은 속도 제어 뒤의 CP949 첫 바이트(0xB3)를 읽어 속도 131(나누는 수 5)을 설정하고 44회 호출 후 전체 라인이 표시됩니다. | 손상된 원본 텍스트로 인해 한글 글자의 첫 바이트가 속도 제어 피연산자로 오인되어 TALK_SPEED 범위를 벗어난 인접 데이터를 읽는 원본 버그입니다. | 원본 그대로 재현 (keep-native) | 손상된 텍스트를 수정하고 유효한 ASCII 속도 피연산자만 허용하도록 변경합니다. | `keep-native` |
| S02-05 | 이벤트가 화면을 소유한 동안 앱을 백그라운드로 보내도 선택 타이머와 플레이타임이 계속 흐른다 | EventMgr_OnMsgEvent @0x41f54는 GOT 슬롯 0xa6d3c/0xa7004에 있는 MainFrame_GameHideNotifySM @0x6e568 / MainFrame_GameShowNotifySM @0x6e534를 MainFrame_ElementAt @0x6dcb8(호출 @0x41fb4)로 등록한다. 두 함수는 _bInGame일 때 SM_StopSound @0x8a438 / SM_PlayBg @0x8a564만 호출하고 PlaytimePause·RTimerPause·TimerPause·STimerPause는 하지 않는다. 프레임워크의 MainFrame_HideNotify @0x6e5f4는 MyTimer 전달만 멈추고(0x6e624) 시계 앵커를 다시 찍지 않으며, MainFrame_ShowNotify @0x6e5c8도 스케줄만 재개한다. 그래서 숨겨진 구간이 지난 뒤 복귀 첫 drawSelect의 drawSTimer @0x48d64가 그 구간을 포함해 남은 초가 0이 되면 @0x48e88-@0x48ea4에서 커서 행을 확정한다. 플레이타임도 같은 벽시계라 숨겨진 구간을 포함한다. | 이벤트 소유자를 위해 일시정지 trio와 STimerPause를 수행하는 EventMgr_HideNotify @0x42958 / EventMgr_ShowNotify @0x42924가 이미 존재하는데도 OnMsgEvent는 그것을 등록하지 않고 소리만 다루는 콜백을 등록한다. 그래서 알림/홈으로 나갔다 돌아오면 플레이어가 보지 못한 사이 제한 시간이 만료되어 확인하지 않은 커서 행이 선택되고, 플레이타임 통계에도 백그라운드 시간이 더해진다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | 이벤트 소유자도 EventMgr_HideNotify @0x42958 / EventMgr_ShowNotify @0x42924를 등록해 숨김 시 PlaytimePause/RTimerPause/TimerPause/STimerPause(1), 복귀 시 같은 함수들의 (0)으로 재앵커하여 숨겨진 구간을 모든 시계에서 제외해야 한다. | `Approved (ROP3-B23)` |
| S02-V02 (2차) | scene23 8번 핫스팟을 20회 조사하면 원래 카운트다운 타이머가 영구 정지됨 | scene23의 120초 챕터 타이머에서 6초 페널티를 20회 연속으로 받아 저장된 제한 시간이 정확히 0이 되면 음수 판정을 받지 않고 종료되며, 이후 drawTimer에서 limit=0을 타이머 비활성화로 간주하여 알람 및 게임오버 검사를 건너뜁니다. | GameFrame_TimerTimePlus @0x51d60은 상위 워드만 검사하여 음수일 때만 만료 처리를 수행하므로, 페널티로 정확히 0초가 되었을 때 만료되지 않고 비활성화 센티널로 전환되어 타이머 제약 없이 영구 탐색이 가능해지는 원본 버그입니다. | patched: ROP3-B14 보정 / strict-original: 원본 재현 | 감소된 남은 시간이 0 이하가 되었을 때(정확히 0 포함) 만료/알람 경로를 실행하도록 변경합니다. | `Approved (ROP3-B14)` |
| S03-01 | 오브젝트 모션 리셋이 배치 순번 슬롯을 지워 그 배치가 그리는 리소스 슬롯과 어긋남 | Objects_setMotion @0x83694 kind 3은 0x836f8-0x83764에서 스프라이트 풀 슬롯을 '배치 순번'으로 계산해 [r0+0x44]=0으로 지웁니다. 그런데 그리기 경로 Objects_drawObject @0x83ce8-@0x83d34는 슬롯을 '리소스 ID'로 해석합니다. 두 인덱스가 다르면 리셋이 선택된 리소스를 놓치고 무관한 리소스를 지웁니다. | 모션 리셋 후 다른 오브젝트의 스프라이트가 사라지거나, 리셋된 오브젝트가 이전 셀을 그대로 그립니다. | patched: ROP3-B30 보정 / strict-original: 원본 재현 | 리셋도 그리기와 같은 리소스 ID 기준으로 슬롯을 찾아야 합니다. | `Approved (ROP3-B30)` |
| S03-04 | sTone 양수 클램프가 pTone의 스텝 바이트를 검사해 종료 프레임이 목표를 넘어감 | sTone의 양수 방향 클램프 분기 @0x41270-@0x41290이 sTone 자신의 스텝이 아니라 pTone의 스텝 바이트(+0x5bb)를 검사합니다. 그래서 sTone 스텝이 0이어도 종료 프레임에서 값이 목표를 한 번 더 넘어갈 수 있습니다. | 페이드/톤 연출의 마지막 프레임이 목표값을 넘어 밝기·색이 순간적으로 튑니다. | patched: ROP3-B30 보정 / strict-original: 원본 재현 | sTone 자신의 스텝 바이트로 클램프 여부를 판단해야 합니다. | `Approved (ROP3-B30)` |
| S05-01 (2차) | HUD 탭 시 공유 터치/stu act 슬롯 대신 키보드 래치로 직접 진입하여 좌표-동작 불일치 발생 | 대기 상태의 방에서 다음 게임 프레임 이전에 두 번의 HUD 터치가 발생하면 첫 번째 좌표는 유지되지만 stu act 코드는 두 번째 터치의 값으로 덮어써집니다. 인벤토리(90,380) 터치 후 미니맵(170,380)을 터치하면 미니맵(0x39)이 열립니다. 또한 월드 터치 후 HUD 터치가 이어지면 해당 Process 패스에서 월드 커서가 이동하지 않습니다. | 좌표는 첫 번째 터치(X > 0)를 보존하면서 stu 동작 코드는 매 터치마다 덮어써서 좌표와 동작 간의 불일치가 발생합니다. | patched: ROP3-B26 보정 / strict-original: 원본 재현 | stu 동작 코드와 좌표 래치를 동기화하여 첫 번째 터치의 동작과 좌표를 일관되게 처리하거나, 매 터치 시 두 래치를 함께 갱신하도록 수정합니다. | `Approved (ROP3-B26)` |
| S05-04 (2차) | 카메라 재배치 시 내부 커서 위치에 이전 방 가장자리(edge) 동작이 잔류 | 커서가 방 가장자리에 있을 때 스크립트 카메라 이동으로 커서가 중앙으로 이동하더라도 checkMapEdge가 호출되지 않아 edge 값(예: 1)과 발 커서 형태가 유지됩니다. 이후 방향키 없이 확인(OK)을 누르면 내부 위치에서 이전 가장자리 이동 동작이 실행됩니다. | Cursor_moveCenter에서 X/Y 좌표를 재설정한 후 checkObject만 호출하고 checkMapEdge를 호출하지 않아 가장자리 상태가 갱신되지 않는 원작 버그입니다. | patched: ROP3-B21 보정 / strict-original: 원본 재현 | Cursor_moveCenter에서 X/Y 좌표를 재설정한 직후 checkMapEdge를 호출하여 새 위치가 유효한 가장자리가 아니면 가장자리 상태와 커서 형태를 초기화합니다. | `Approved (ROP3-B21)` |
| S05-07 (2차) | 메뉴 종료 후 첫 방 프레임에서 열린 문 확인 동작이 취소되고 OK가 무장 상태로 남음 | 메뉴 종료와 방 재진입 사이의 첫 프레임에서 열린 문 위에 커서가 있을 때 OK를 누르면, KeyProc에서 확인 모션과 ARMED가 설정된 직후 first-draw checkObject가 재실행되어 모션이 0으로 리셋됩니다. 그 결과 이벤트가 발생하지 않고 ARMED 플래그(0x23)가 1로 남아 추가 OK 입력을 무시합니다. | GameFrame_Process에서 KeyProc 실행 후 first-draw checkObject가 다시 실행되어 활성화된 확인 모션을 덮어쓰고 ARMED 상태를 해제하지 못하는 원작 버그입니다. | patched: ROP3-B13 보정 / strict-original: 원본 재현 | first-draw checkObject를 KeyProc 이전에 실행하거나, 커서가 이미 ARMED 및 확인 모션 중일 때는 충돌 재검사로 모션을 취소하지 않도록 보호합니다. | `Approved (ROP3-B13)` |
| S05-10 | 포인트 프레스가 매번 stu act 코드를 덮어쓰지만 좌표 설정은 X>0만 거부해 act와 좌표가 어긋남 | MainFrame_PointPress @0x6e464는 stuOnEvent(0x13,x,y) @0x6e498로 [stu+0x10] act 코드를 매 프레스마다 덮어씁니다(HUD act, 미스면 -1 @0x8fda4/@0x8fd74; HUD 뱅크가 없으면 @0x8fca4-@0x8fcac에서 유지). 반면 setTouchPoint는 X>0만 거부하므로, 거부된 프레스에서도 act 코드만 먼저 바뀌어 act와 좌표가 서로 다른 프레스를 가리킵니다. | 화면 밖 클릭 등으로 act 코드만 갱신되면 다음 프레임의 KeyProc이 엉뚱한 HUD 동작을 실행할 수 있습니다. | patched: ROP3-B26 보정 / strict-original: 원본 재현 | 좌표가 거부될 때는 act 코드도 갱신하지 않아야 합니다. | `Approved (ROP3-B26)` |
| S05-18 | 새 텍스트박스가 첫 측정 전까지 이전 페이지 길이를 그대로 사용한다 | EventMgr_initTextBox(0x48bb8-0x48bd0)는 measured/page/cursor/total만 지우고 페이지 길이(+0x9c)는 남긴다. 새 텍스트박스의 첫 Render 뒤, 첫 tickMovie 측정 전에 OK를 누르면 keyPressedInTextBox(0x48c44)가 이전 문자열의 +0x9c를 읽어 그 바이트 수만큼만 커서를 진행시킨다. 더 긴 새 문자열은 measured=0이라 두 번째 OK도 무시된다(0x48c94-0x48c9c). | 새 문자열의 페이지 길이를 초기화하거나 즉시 측정하지 않고 이전 문자열의 값을 상속한다. 짧은 문자열 다음에 긴 문자열이 오면 첫 OK가 엉뚱한 길이만큼만 진행되고, 측정 전 두 번째 OK가 먹히지 않아 입력이 한 프레임 지연되는 초기화 누락으로 보인다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 새 텍스트박스를 열 때 페이지 길이를 0으로 초기화하고, 첫 tickMovie에서 측정한 뒤에만 OK를 처리한다. | `Approved (ROP3-B31)` |
| S05-V02 (2차) | 방 가장자리에서 거부된 인벤토리 키가 타이머를 1 게스트 인터벌 동안 일시정지 | 커서가 방 가장자리(발 모양)에 있어 인벤토리 열기가 거부되는 상황에서도, GameFrame_KeyProc의 키 3 분기에서 QuickMenu_OnMsgOpen 호출 전에 TimerPause(1) 및 RTimerPause(1)를 먼저 호출합니다. 메뉴가 열리지 않았음에도 타이머가 정지되고, 다음 GameFrame_Process 패스에서야 재개되므로 1 프레임(50ms) 동안 카운트다운이 소모되지 않습니다. | QuickMenu_OnMsgOpen의 진입 거부 검사보다 앞서 타이머 정지 함수가 먼저 호출되고, 거부 시 타이머를 즉시 재개하지 않는 원작 버그입니다. | patched: ROP3-B26 보정 / strict-original: 원본 재현 | QuickMenu_OnMsgOpen이 성공적으로 열렸을 때만 타이머를 정지하거나, 열기가 거부되었을 때 즉시 TimerPause(0)/RTimerPause(0)를 호출하여 타이머를 원복합니다. | `Approved (ROP3-B26)` |
| S06-06 | 상위 ID 분해 경로가 bag[-1]을 읽고 마지막 안내 꼬리가 무조건 bag[count-1]을 다시 무장함 | QuickMenu_KeyPressed @0x89b18-@0x89b54의 분해(disasm) 경로는 ItemData_getItemIdxDisAsm의 signed 결과를 통해 bag[-1]을 읽습니다. 이어서 마지막 안내 꼬리는 무조건 bag[count-1]을 다시 커서 아이템으로 무장합니다. | 분해 결과가 음수이면 존재하지 않는 슬롯을 읽어 엉뚱한 아이템 이름/설명이 표시되거나 커서가 잘못된 항목에 놓입니다. | patched: ROP3-B15 보정 / strict-original: 원본 재현 | 분해 인덱스가 0..count-1 범위일 때만 슬롯을 읽고, 꼬리의 재무장도 유효한 커서에 대해서만 해야 합니다. | `Approved (ROP3-B15)` |
| S06-10 (2차) | 타임라인에서 Process 래치 실행 전 짧은 키 입력이 해제되면 동작이 취소되는 원작 버그 | 안정화된 타임라인 화면에서 상/하 방향키는 KeyPressed에서 즉시 이동하지만, 좌/우 방향키(-3, -4, 0x34, 0x36), 탭 전환(1, 3), 닫기(CLR, -16)는 _iKeyCode에 래치만 되고 다음 프레임의 KeyProc에서 처리된다. 프레임의 KeyProc이 실행되기 전에 물리 키가 떼어지면 KeyReleased가 _iKeyCode를 -9999로 초기화하여 짧은 키 입력이 완전히 무시된다. | 상/하 방향키와 달리 좌/우, 탭, CLR 키는 키 눌림 시점에 바로 실행되지 않고 프레임 Process 주기에 의존하며, Process 전에 키가 떼어지면 래치가 지워져 플레이어의 정상적인 짧은 키 입력이 누락되는 버그이다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | KeyPressed 시점에서 좌/우, 탭, CLR 입력을 즉시 실행하거나, KeyReleased 시점에서 이미 래치된 단발성 키 입력을 바로 버리지 않고 KeyProc으로 전달하여 처리하도록 한다. | `Approved (ROP3-B28)` |
| S06-14 | 퍼즐 타이머가 0을 지나면 분/초가 음수로 남아 음수 크롭으로 그려짐 | GameFrame_drawTimer의 __aeabi_ldivmod 체인은 남은 시간이 0 미만이어도 분/초를 signed로 유지하고, 잔여 centisecond만 0으로 클램프합니다(@0x5165c movlt). 음수 셀 값이 GM_CalcClipLCD에 음수 소스 크롭으로 전달됩니다. | 제한시간이 지난 뒤 타이머 HUD에 음수/깨진 숫자나 잘못된 픽셀이 나타납니다. | patched: ROP3-B24 보정 / strict-original: 원본 재현 | 분/초도 0에서 클램프해야 합니다. | `Approved (ROP3-B24)` |
| S06-19 | 수동 저장 안내창이 CLR에 모달이 아니어서 닫으면 저장이 조용히 취소됨 | SysMenu_KeyPressed @0x59760-64의 CLR 꼬리 분기가 _iSaveStep을 읽지 않고 DetailMenu_Close를 호출합니다. 안내창은 화면 밖에 남고, 다음 SysMenu_OnMsgOpen @0x555e8-@0x555f4가 _iQuickSaveState/_iSaveStep을 0으로 지우므로 대기 중이던 쓰기는 실행되지 않습니다. | 저장 중 안내창이 떠 있는데 CLR로 닫을 수 있고, 닫은 뒤 메뉴를 다시 열면 저장이 아무 안내 없이 사라져 플레이어가 저장됐다고 오해합니다. | patched: ROP3-B04 보정 / strict-original: 원본 재현 | 저장 안내창을 CLR에 모달로 만들어 닫히지 않게 하거나, 닫을 때 저장을 계속 진행해야 합니다. | `Approved (ROP3-B04)` |
| S06-21 | 타임라인 페이지 시작 계산이 시간 인덱스 대신 캐릭터 인덱스를 비교해 30/31번 항목에서 28/29가 시작됨 | TimeLine_timeSetCurPage @0x53f74는 시간 인덱스를 읽어 놓고 0x1b와 비교할 때 캐릭터 현재 바이트(charCurIdx)를 사용합니다. 그래서 시간 30/31에서도 viewport 시작이 28/29로 계산됩니다. | 타임라인의 마지막 항목들이 한 화면씩 밀려 보이거나 스크롤 범위가 어긋납니다. | patched: ROP3-B10 보정 / strict-original: 원본 재현 | 시간 인덱스(timeCurIdx)를 0x1b와 비교해야 합니다. | `Approved (ROP3-B10)` |
| S06-22 | 미션 팝업 베이스 알파가 두 번 변환되어 선 밝기가 잘못 나옴 | MissionData_drawBase는 퍼센트를 DM_change255Alpha @0x346ac로 0..255 바이트로 바꾼 뒤, 퍼센트를 기대하는 DM_FillRectAlphaRGB에 그대로 넘깁니다. 함수 안에서 다시 퍼센트→바이트 변환이 일어나 선 알파가 이중으로 낮아집니다. | 미션 팝업의 구분선이 의도한 밝기보다 훨씬 흐리게, 또는 거의 보이지 않게 그려집니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 변환은 한 번만 해야 합니다. | `Approved (ROP3-B31)` |
| S06-26 | 가방/미니맵을 연 채 앱을 백그라운드로 보내도 플레이타임이 멈추지 않는다 | QuickMenu_OnMsgOpen(@0x89e50-@0x89e88)과 MiniMap_OnMsgOpen(@0x86e24-@0x86e5c)은 MainFrame_GameHideNotifySM/GameShowNotifySM을 등록한다. 이 콜백들은 사운드만 멈추고/재생하고(@0x6e568-@0x6e584, @0x6e534-@0x6e554) 플레이타임을 건드리지 않는다. 두 화면을 열 때도 챕터/R 시계만 멈춘다. 따라서 가방/미니맵이 열린 채 백그라운드로 갔다 오면 플레이타임은 벽시계 그대로 계속 흐른다. | 같은 앱 숨김 이벤트에서 방(room)은 GameFrame_HideNotify로 플레이타임을 멈추지만 가방/미니맵은 멈추지 않는다. 화면 소유자에 따라 플레이타임이 달라지는 것은 의도된 규칙으로 보기 어렵고, 8시간 미션9 임계값에도 영향을 준다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | 백그라운드로 갈 때 모든 소유자에 대해 플레이타임을 멈추고, 복귀 시 재개한다. | `Approved (ROP3-B23)` |
| S07-16 | 선택된 예/아니오 텍스트 외곽선 색상으로 문자열 바이트 길이를 사용하는 문제 | 선택된 예/아니오 텍스트의 외곽선 색상 인자로 CP949 바이트 길이(예=2, 아니오=6)가 전달되어 검은색으로 표시됩니다. | HF_DrawTextOutline의 외곽선 색상 인자로 명시적인 RGB 색상이 아닌 Text_getTextSize의 반환값(바이트 수)을 잘못 전달한 버그입니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 외곽선 색상으로 고정된 검정색 또는 지정된 RGB 색상 값을 전달하도록 수정합니다. | `Approved (ROP3-B31)` |
| S07-19 | 타이틀 환경설정 단축키(OptMainMenu '1'/'3')로 진입한 인게임 전 시스템 메뉴의 저장하기(행 1)가 기존 세이브 데이터를 덮어씀 | 타이틀의 환경설정(OptMainMenu_OnMsgOpen(1))에서 키 '1'/'3'을 누르면 OptMainMenu_KeyPressed @0x59da0가 _bInGame 검사 없이 GameMenu_LeftRight @0x56318를 호출해 인게임 전 상태(_bInGame == 0)에서도 탭 1(키워드) -> 탭 2(TimeLine_OnMsgOpen(0,1) @0x54ef4) -> 탭 3(환경설정) -> 탭 4(시스템 메뉴, SysMenu)로 이동할 수 있다. 탭 2 통과 시 TimeLine_OnMsgOpen이 GameData_incTimeLCnt @0x54f08와 GameFrame_PlaytimePause(1) @0x54fb4-@0x54fb8을 호출해 콜드 프로세스의 _lPlayTime에 epoch 밀리초를 더하고 미션 9를 세팅한다(P3L3-01). 이어서 SysMenu 행 1(저장하기)을 선택하면 SysMenu_select @0x56774가 _isNoSave만 확인하고 _bInGame을 확인하지 않은 채 SysMenu_ProcessSave @0x531e8 -> GameData_saveType(0) @0x4f144를 실행해 현재 RAM 전역변수를 kg_h/dg_u/it_e에 그대로 저장한다. 시작하기 화면(StartMenu_initVal @0x8eed8)을 한 번도 열지 않은 경로(Route A)에서는 콜드부트 초기값에 saveCnt=1, timeLCnt=1, playTimeMs=0x15752618(99:59:59), 미션 9 비트, rankTimeMs=0x15752618, 빈 가방이 기록되어 기존 진행도와 컬렉션을 덮어쓰며, 시작하기 화면을 먼저 열었던 경로(Route B)에서는 loadDGameData(0) @0x8ef58 + loadKGameData @0x8ef5c가 복원한 스위치와 프로필 위에 saveCnt+1, timeLCnt+1, playTimeMs=0x15752618, 미션 9 비트(및 clearCnt==1일 때 rankTimeMs=0x15752618, compPercent 재계산)가 반영되고 _curMapNum이 0으로 남아 dg_u 오프셋 24(mapId)가 0으로 덮어써지며, 컬렉션(CollMain_OnMsgOpen(1) @0x8e084)이나 아이템 구매(CashMain_OnMsgOpen @0x6fbf4)를 열지 않았다면 가방(it_e)도 비워진다. | 월드가 로드되지 않은 타이틀(인게임 진입 전) 상태에서 환경설정 탭 이동 누락으로 시스템 메뉴가 노출되고, SysMenu_select 행 1에도 _bInGame 가드가 없어 플레이어의 기존 세이브 파일(맵 번호, 플레이타임·미션 9·랭킹 시간, 컬렉션/상점 미경유 시 소지 아이템, 그리고 시작 메뉴 미진입 시에는 컬렉션·엔딩·키워드 전체 기록)이 손상되거나 영구 손실된다. | patched: ROP3-B02 보정 / strict-original: 원본 재현 | 인게임 진입 전(!rop3GameStarted, _bInGame == 0)에는 타이틀 환경설정에서 '1'/'3' 탭 전환을 막거나, 최소한 시스템 메뉴 행 1(저장하기) 실행 시 저장을 거부하여 기존 roomofprey3.save.run(kg_h/dg_u/it_e)을 덮어쓰지 않도록 보호한다. | `Approved (ROP3-B02)` |
| S07-22 | 컬렉션 캐릭터 4번 프로필에서 영구 수집 스위치가 아닌 현재 회차 스위치를 참조하는 문제 | 이전 플레이에서 대체 캐릭터를 발견하여 영구 수집 스위치(listUpChar 10)가 활성화되어 있어도, 앱 재시작 후 타이틀 컬렉션에서 캐릭터 4를 볼 때 현재 회차 스위치(switchChar 10)가 0이면 원래 스프라이트(SPR_CH_04)로 표시됩니다. | 컬렉션 모드에서도 영구 수집 스위치가 아닌 현재 회차 스위치(GameData_getSwitchChar(10))를 참조하여, 앱 재시작 후 세션 진행 중이 아닐 때 영구 해금된 대체 캐릭터 스프라이트(SPR_CH_10) 대신 기본 스프라이트가 로드되는 버그입니다. | patched: ROP3-B20 보정 / strict-original: 원본 재현 | CharMenu_loadSprite에서 컬렉션 화면일 때는 영구 수집 스위치(listUpChar 10)를 확인하도록 수정합니다. | `Approved (ROP3-B20)` |
| S07-24 | 게임데이터 관리 메뉴에서 복귀 시 메인 메뉴 BGM이 재생되지 않는 문제 | 옵션 -> 게임데이터 관리 화면 진입 시 BGM이 해제되고, 데이터 없음 알림 확인 후 메인 메뉴로 복귀할 때 MainMenu_OnMsgOpen(1)에서 BGM 0을 로드는 하지만 SM_PlayBg를 호출하지 않아 BGM이 무음 상태로 유지됩니다. | LoadFrame_Finalize와 달리 NetMenu_goMainMenu 경로에서는 MainMenu_OnMsgOpen(1) 호출 후 SM_PlayBg(1)를 명시적으로 실행하지 않아 발생하는 오리지널 버그입니다. | patched: ROP3-B22 보정 / strict-original: 원본 재현 | NetMenu_goMainMenu에서 메인 메뉴 복귀 후 SM_PlayBg(1)를 호출하여 BGM이 다시 재생되도록 수정합니다. | `Approved (ROP3-B22)` |
| S07-R2-09 | 콜드 부팅 옵션 탭 바로가기 시 로드되지 않은 키워드 데이터 접근 오류 | 콜드 부팅 후 타이틀 옵션에서 숫자 키 3을 누르면 persistent _gameMenu 커서가 1(키워드)로 이동하고 KeywordMenu_OnMsgOpen(1)을 호출하지만, CollMain_loadRes가 호출되지 않아 _pItemData[6](DI_06)이 널 포인터(0)인 상태에서 CSV_getByte(@0x6a6b8)가 호출되어 메모리 폴트(null dereference)로 비정상 종료됨. | 타이틀 옵션 메뉴에서 게임 외부 탭 전환 단축키(1/3)를 허용하면서 컬렉션 리소스(DI_06) 로더(CollMain_loadRes)를 거치지 않아 키워드 데이터가 로드되지 않은 채 접근하기 때문임. | patched: ROP3-B03 보정 / strict-original: 원본 재현 | 게임 외부에서는 탭 전환 바로가기를 차단하거나, 화면 전환 전에 필요한 카탈로그/리소스(DI_06)를 미리 로드하도록 수정. | `Approved (ROP3-B03)` |
| S07-R2-12 | 타이틀 메뉴의 시스템 수동 저장 알림이 비모달 키 라우팅 및 렌더 후 터치 해제를 따르지 않음 | 게임 외부(타이틀 사이드) 시스템 메뉴에서도 수동 저장 진행 중 취소(CLR) 키는 메뉴를 닫고 저장을 보류하며, 1/3 키는 탭을 전환하고, 상하 키는 메뉴 행을 이동합니다. 다시 시스템 메뉴에 진입하면 보류된 저장이 취소됩니다. 터치는 포인터다운 즉시가 아닌 렌더 후미에서 검사되어, 저장 완료(step 1) 알림을 닫습니다. | 수동 저장 진행 중에 취소나 탭 이동 키 입력 시 저장을 명시적으로 취소하거나 모달로 차단하지 않고 저장을 보류(park)해 두었다가 재진입 시 초기화하는 등 비모달 제어 누락으로 보입니다. | patched: ROP3-B04 보정 / strict-original: 원본 재현 | 수동 저장 알림 중에는 입력을 완전히 모달로 차단하거나, 취소 시 명시적 취소 처리를 수행하도록 수정합니다. | `Approved (ROP3-B04)` |
| S07-R2-13 | 타이틀 사이드 타임라인, 시스템, 종료 메뉴가 메인 메뉴의 잔류 터치 뱅크(td/T_D_MM)를 그대로 사용함 | 메인 메뉴 진입 시 MainMenu_loadRes(@0x711dc)가 td/T_D_MM을 stu 뱅크에 바인딩한 후, 게임 외부에서 탭 전환(타임라인, 시스템, 종료) 시 stu 뱅크를 td/T_D_GM으로 다시 초기화하지 않고 그대로 유지합니다. 이로 인해 타임라인(페이지 12/13), 시스템(페이지 20/21), 종료(페이지 24) 터치 검사가 모두 td/T_D_MM을 기준으로 실행되어 잘못된 액트 코드가 반환되거나 종료 메뉴의 '예/아니오' 버튼 터치가 무반응이 됩니다. | 게임 외부 메뉴에서 탭 이동 시 게임 내 전용 터치 뱅크인 td/T_D_GM 리소스를 새로 바인딩하지 않고 메인 메뉴 뱅크(td/T_D_MM)를 남겨두어 터치 히트맵 좌표와 액트 코드가 불일치하기 때문입니다. | patched: ROP3-B08 보정 / strict-original: 원본 재현 | 게임 외부에서 타임라인, 시스템, 종료 메뉴 열기 시 td/T_D_GM을 바인딩하거나, 올바른 터치 리소스를 사용하도록 초기화합니다. | `Approved (ROP3-B08)` |
| S08-09 | 효과음 OFF를 저장해도 스크립트 효과음이 계속 재생된다 | 사운드 설정에서 효과음 토글을 OFF로 두면 옵션 셀 2에 0이 저장되고 체크 표시도 바뀌지만, 이후 스크립트의 효과음(오퍼코드 92)은 계속 마스터 볼륨으로 재생된다. SM_PlayEff는 id<=32 범위 검사만 하고 PlayLoadedEffect는 볼륨만 읽는다. | 설정 화면의 설명문(T_SYS30)은 이 항목이 효과음 켜기/끄기라고 안내하는데, 게스트 코드 어디에도 저장된 효과음 게이트를 읽는 곳이 없어 토글이 실제로 아무 효과도 내지 않는다. | patched: ROP3-B05 보정 / strict-original: 원본 재현 | 효과음을 재생하기 전에 저장된 효과음 게이트(옵션 셀 2)를 검사해 0이면 재생을 생략해야 한다. | `Approved (ROP3-B05)` |
| S08-10 | 기타효과 OFF가 커서 클릭 파티클에는 적용되지 않는다 | 그래픽 설정에서 기타효과를 OFF로 두면 배경 파티클 오브젝트는 사라지지만, 평범한 커서 확인 클릭의 파티클은 계속 생성되고 그려진다. Cursor_pressOkKey는 옵션 5를 읽지 않고 ParticleGenerate를 호출하며, Map_drawMap의 커서 파티클 경로도 파티클 세트 포인터만 검사한다. | 설정 설명문(T_SYS33)은 이 항목이 커서와 배경 파티클을 모두 제어한다고 안내하지만, 커서 파티클 경로에는 게이트가 없어 설명과 동작이 어긋난다. | patched: ROP3-B30 보정 / strict-original: 원본 재현 | 커서 파티클 생성과 그리기에도 옵션 5(기타효과) 게이트를 적용해 OFF일 때 커서 파티클이 나오지 않게 해야 한다. | `Approved (ROP3-B30)` |
| S08-15 | 메인메뉴 Help/Options에서 앱을 숨겼다 돌아오면 배경음이 다시 시작되지 않는다 | 배경음이 켜진 상태에서 메인메뉴의 Help나 Options를 연 뒤 앱을 백그라운드로 보냈다 돌아오면 음악이 무음이다. HideNotify는 StopBgmSound(0x8a3c8)로 Android MediaPlayer를 stop+release 하고, _bInGame=0인 ShowNotify는 SM_PlayBg를 호출하지 않으므로 resumeMusic(0x3be9c)이 null 플레이어를 만나 -1을 돌려준다. | 단순히 앱을 숨겼다 돌아온 것뿐인데 메인메뉴 배경음이 영구히 사라진다. 원래 HideNotify가 플레이어를 파괴하지 않고 일시정지했다면 복귀 시 이어서 재생될 수 있었고, ShowNotify가 _bInGame과 무관하게 현재 트랙을 다시 재생했다면 무음이 되지 않았을 것이다. | patched: ROP3-B22 보정 / strict-original: 원본 재현 | 원본을 고친다면 outgame ShowNotify에서도 현재 트랙을 처음부터 재생하거나, HideNotify에서 플레이어를 release 대신 pause 해 복귀 시 이어지게 해야 한다. | `Approved (ROP3-B22)` |
| S08-V02 (2차) | 환경설정 게임 데이터 관리 소개 화면(NetMenu 상태 30)에서 숫자 5 입력이 무시되는 원작 버그 | 옵션 4번 항목(게임 데이터 관리)의 진입 화면인 NetMenu 상태 30에서 OK(-5)와 숫자 1(0x31)만 확인으로 처리되고, 일반적인 숫자 5(0x35) 확인 키는 아무런 동작도 하지 않고 무시됩니다. | 원작의 다른 확인 팝업 및 메뉴에서는 확인 키로 숫자 5(0x35) 또는 OK(-5)를 일관되게 허용하지만, NetMenu_KeyPressed의 상태 30 처리부(0x83234-0x8323c)에서는 0x31과 -5만 비교하고 0x35를 누락하여 불일치가 발생합니다. | patched: ROP3-B18 보정 / strict-original: 원본 재현 | NetMenu 상태 30에서도 다른 확인 화면과 동일하게 숫자 5(0x35)를 유효한 확인 키로 허용하여 다음 상태(31 또는 32)로 진행하도록 수정합니다. | `Approved (ROP3-B18)` |
| S09-05 (2차) | 특수 엔딩 문자열에서 제어 바이트 대신 유니코드 문자를 소비하여 발생하는 텍스트 속도 오염 | SCR_M_131의 32번 대사('깜빡 잠이 들었\'S\'하\'보넨fddg\'네\'seld요') 출력 시, HF_DrawTextAnchorH2ForPanicR(@0x6631c)의 속도 제어 루틴(@0x669a4)이 다음 1바이트를 부호 없는 원시 바이트로 읽어 0x30을 뺀 후 EventMgr_setTextSpeed(@0x41818)를 호출합니다. '하'와 '네'의 CP949 상위 바이트(0xc7, 0xb3)가 각각 속도 제어 피연산자로 소비되어 순서대로 속도 [35, 151, 131]이 기록되며, 남겨진 하위 바이트는 다음 루틴에서 완성형 한글의 선행 바이트로 잘못 재해석되어 후속 문자를 삼킵니다. 기록된 최종 속도 131은 TALK_SPEED[131]=5를 선택하여 6틱마다 1글자씩 출력됩니다. | 원작 스크립트 작성 시 속도 제어 문자인 작은따옴표(') 뒤에 한글 문자가 바로 배치되면서, 2바이트 한글(CP949)의 첫 번째 바이트가 제어 코드의 매개변수로 삼켜지고 남은 하위 바이트가 깨진 글자로 출력되는 데이터 결함입니다. | 원본 그대로 재현 (keep-native) | 속도 제어 문자가 한글 문자의 선행 바이트를 삼키지 않도록 제어 문자의 매개변수 범위를 유효한 ASCII 숫자로 제한하거나, 완성형 문자 경계를 유지하도록 처리합니다. | `keep-native` |
| S09-07 | HF_SetAlpha가 퍼센트가 아닌 원시 바이트를 저장해 HUD/미션 텍스트 페이드가 훨씬 어둡게 나옴 | HF_SetAlpha @0x63f3c는 값을 @0x63f60에서 strb로 그대로 저장하고, HF_DrawPixel @0x63f78이 255-a 정수 RGB565 혼합에 사용합니다. HUD 이름/미션 텍스트 경로는 30/80/50을 퍼센트가 아닌 바이트로 넘깁니다(@0x4fb44 moveq r0,#0x1e, @0x4fb50 moveq r0,#0x50, @0x4fb88 mov r0,#0x32). 즉 의도한 30%/80%/50%보다 훨씬 어두운 30/255, 80/255, 50/255가 됩니다. | 페이드 아웃이 의도한 밝기 단계보다 훨씬 이르게 어두워져 텍스트가 거의 보이지 않습니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 퍼센트를 바이트로 변환해(a*255/100) 넘겨야 합니다. | `Approved (ROP3-B31)` |
| S09-08 | CP949 범위 밖 글자(a6 69)가 범위 밖 글리프를 읽어 깨진 글자로 그려짐 | HF_DrawTextAnchorH2ForPanicR @0x669d4-@0x66a0c는 idx=(lead-0xb0)*94+trail-0xa1을 범위 검사 없이 계산합니다. 배포 텍스트의 a6 69는 idx=-996이 되어 _aabHanInfo(0xbcf44)-1992=0xbc77c 워드를 읽습니다. 그 자리는 SPR_CH_10이 로드되기 전에는 0x0000, SP_loadSprite @0x8b470이 액션 카운트 0x16을 쓴 뒤에는 0x1600이며 SP_freeSprite @0x8b340은 이 바이트를 지우지 않습니다. | 정상적인 한글 글자가 아니라 메모리 옆 단어를 글리프로 읽어, 깨진 글자(또는 빈 글자)가 출력되고 로드 상태에 따라 모양이 바뀝니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 범위를 검사해 대체 글리프(또는 미지원 표시)를 그려야 합니다. | `Approved (ROP3-B31)` |
| S09-11 | 예/아니오 선택 버튼의 외곽선 색이 라벨 바이트 길이로 넘어가 검게 그려짐 | MainMenu_drawYesNo @0x6e82c는 Text_getTextSize @0x8f448의 반환값(라벨의 바이트 길이)을 HF_DrawTextOutline @0x662dc의 RGB 워드 인자로 넘깁니다. 그 결과 선택된 예/아니오의 외곽선 색은 0x000002/0x000006이 되어 사실상 검정으로 양자화됩니다. | 선택 상태를 강조해야 할 외곽선이 검게 나와 선택 표시가 어두운 배경에서 잘 보이지 않습니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 외곽선 색으로 실제 RGB 워드를 넘겨야 합니다. | `Approved (ROP3-B31)` |
| S09-15 | 미니게임 팝업의 오른쪽 화살표가 화면 밖(x=328)에 그려짐 | MiniGame_DrawPopUp @0x7b148이 LCD 폭(240)을 읽고 @0x7b150에서 +0x58을 더해 화살표를 x=328에 놓습니다. 240픽셀 프레임버퍼 밖이므로 화살표는 전혀 보이지 않습니다. | 팝업에 다음 페이지가 있음을 알리는 화살표가 화면 밖으로 나가 표시되지 않습니다. | patched: ROP3-B16 보정 / strict-original: 원본 재현 | 화살표를 CX+0x58=208 위치에 그려 화면 안에 보이게 해야 합니다. | `Approved (ROP3-B16)` |
| S10-05 | 선택지 프롬프트 첫 틱 이전 확인 시 이전 대화의 +0x9c 캐시 길이 복사 버그 | 새 텍스트 상자 초기화 시 initTextBox @0x48b8c 및 setTextBox @0x41c70는 +0x9c(현재 행 글자 수)를 초기화하지 않고 이전 대화 상자의 값을 그대로 보존하며, 첫 렌더/틱(tickTextBox @0x48384) 이전에는 setCurLineLength @0x4823c가 호출되지 않아 +0x8c(측정 여부)는 0으로 유지됩니다. 프롬프트가 첫 틱을 맞이하기 전에 setSelectOkKey @0x48cdc가 호출되면 keyPressedInTextBox @0x48c0c는 새 프롬프트 길이를 측정하지 않고 이전 대화에서 남은 +0x9c 값을 커서(+0x98)에 그대로 복사하며, 미측정 가드(+0x8c == 0)로 인해 추가 입력 시 페이지 넘김이 차단됩니다 (오프닝 씬0 F1@585에서 13바이트 text100에 이어 40바이트 prompt101이 나올 때 40이 아닌 13이 커서에 들어감). | 선택지의 질문 프롬프트 문자열이 완전히 새로 설정되었음에도 불구하고 첫 틱 전에는 행 길이 측정이 이루어지지 않아 이전 대화의 잔여 길이(+0x9c)가 프롬프트 커서에 대입되는 불일치 버그입니다. | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 선택지 질문 프롬프트 상자가 열릴 때 또는 첫 틱 이전 확인 시 새 프롬프트의 실제 첫 행 길이를 측정하여 +0x9c에 반영하도록 합니다. | `Approved (ROP3-B31)` |
| S10-13 (2차) | 참조 메뉴 페이지 줄 수 계산 시 파스칼 문자열 범위를 1바이트 초과하여 읽음 | MenuFrame_initPageText(0x781ac)의 0x7820c-0x78220에서 파스칼 길이 바이트를 건너뛴 후 HF_GetLineCount에 length+1을 전달하여 문자열 끝 너머의 1바이트(다음 VFS 행 크기 바이트 등)까지 줄 수 계산에 포함합니다. | 파스칼 문자열 길이를 이미 접두사 이후로 건너뛰었음에도 length+1 바이트를 읽어 일부 설명(프로필 51 등)의 줄 수가 본래 2줄이 아닌 3줄로 잘못 계산됩니다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | MenuFrame_initPageText에서 HF_GetLineCount 호출 시 length+1 대신 본래의 파스칼 페이로드 길이(length)를 전달하도록 수정합니다. | `Approved (ROP3-B28)` |
| S12-02 (2차) | 타임라인 오버스크롤 셀 선택 시 경계 밖의 메뉴 용지 모션 바이트를 읽어 설명 13을 표시하는 문제 | 타임라인 31번 슬롯 업데이트 후 세 번째 열 맨 아래 셀(act 15026)을 터치하면 [3, 34]가 선택되고, _iTimeLData 크기(132바이트)를 초과한 오프셋 133을 읽어 인접 메모리의 _iGmPaperSprMot(13)에 해당하는 타임라인 설명 13이 표시됨. | TimeLine_drawTimeLine 0x54cbc-0x54cc4에서 _iTimeLData[char*33+time]을 읽을 때 0x83 상한 검사가 없어 BSS에서 바로 뒤에 배치된 _iGmPaperSprMot 메모리가 노출되는 버그임. | patched: ROP3-B10 보정 / strict-original: 원본 재현 | 뷰포트 상한을 27로 제한하고 타임라인 32번 슬롯을 초과하는 셀 선택을 무시하여 유효 범위 내의 데이터만 읽도록 수정. | `Approved (ROP3-B10)` |
| S12-06 | 키보드로 페이지를 넘겨도 캐릭터 터치 페이지가 그대로 남음 | CharMenu_OnMsgOpen @0x34110-@0x34144가 stuSetPage(3) 후 커서 위치에 따라 4/5(콜렉션은 0x10/0x11) 터치 페이지를 붙입니다. 이후 키보드로 커서를 움직여도 이 부착 루틴을 다시 실행하지 않아, 터치 판정은 열었을 때의 낡은 페이지를 계속 사용합니다. | 화면에는 다른 캐릭터 페이지가 보이는데 터치 존은 이전 페이지 기준으로 남아, 보이는 캐릭터와 터치로 선택되는 캐릭터가 어긋납니다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 키보드 페이지 이동 시에도 stuSetPage와 동일한 규칙으로 4/5(0x10/0x11) 터치 페이지를 다시 붙여야 합니다. | `Approved (ROP3-B28)` |
| S12-06 (2차) | 키보드로 인물/키워드 목록 페이지를 넘겨도 터치 페이지가 그대로 남아 다음 탭의 터치 영역이 어긋나는 문제 | 인물 목록(CharMenu)에서 키보드 방향키로 커서를 다음 페이지로 넘겨도 stuSetPage가 호출되지 않아, 화면에 보이는 이전/다음 화살표와 실제 터치 페이지(0x10/0x11)가 어긋남. 인게임 키워드 상세(KeywordDscMenu)도 키보드 CLR/'0'으로 일러스트를 닫을 때 터치 페이지(0xa/0xb)를 되돌리지 않음. | 페이지를 바꾸는 것은 OnMsgOpen과 터치 페이징 arm뿐이고 키보드 KeyPressed 경로에는 stuSetPage가 없어, 같은 화면에서도 입력 수단에 따라 서로 다른 터치 표가 활성화되는 버그임. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 키보드로 페이지가 바뀔 때마다 stuSetPage로 표시 중인 페이지와 터치 페이지를 일치시키고, 상세 화면의 일러스트 표시/숨김 시에도 해당 페이지를 다시 설정하도록 수정. | `Approved (ROP3-B28)` |
| S12-07 (2차) | 컬렉션 인물 목록 화면에서 앱 복귀 시 무조건 타이틀 BGM을 재시작하는 문제 | 타이틀 메뉴에서 시작 -> 컬렉션 -> 인물 목록으로 진입한 뒤 앱을 백그라운드로 전환했다가 복귀하면, CharMenu가 _bInGame 조건을 확인하지 않고 무조건 MainFrame_ShowNotifySM(SM_PlayBg(1))을 호출하여 타이틀 BGM(S_BG_00)을 다시 재생함. | 인물 정보/설명 하위 페이지나 다른 컬렉션 화면들은 _bInGame을 검사하는 MainFrame_GameShowNotifySM을 사용하여 정숙을 유지하지만, CharMenu 최상위 화면만 무조건적인 MainFrame_ShowNotifySM을 등록하여 의도치 않게 타이틀 BGM이 부활함. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | CharMenu_OnMsgOpen에서도 하위 페이지들과 마찬가지로 MainFrame_GameShowNotifySM을 등록하여 게임 외부에서는 BGM을 재생하지 않고 침묵을 유지하도록 수정. | `Approved (ROP3-B25)` |
| S12-09 (2차) | 노트북 탭 전환 시 입력 소유자 간에 공유되는 키 래치가 남아 새 소유자의 처리 규칙과 어긋나는 문제 | 키워드 목록에서 오른쪽 방향키를 누른 상태에서 타임라인 탭을 터치하면 _iKeyCode=-4가 그대로 유지되고, 다음 프레임의 TimeLine_KeyProc이 그 공유 키를 읽어 커서를 [0,3]에서 [1,3]으로 한 칸 이동시킨 뒤 -9999로 지움. 인물 탭으로 이동한 경우에는 CharMenu가 MainFrame_NullKey를 등록하므로 래치가 남아 복귀 후 키 입력을 계속 차단함. | KeywordMenu_freeRes(0x6aacc)는 _isInKeyReleasedMenu만 0으로 초기화하고 _iKeyCode를 지우지 않으며, CharMenu_OnMsgOpen(0x34064)은 아무 동작도 하지 않는 MainFrame_NullKey(0x6dadc)를 키 릴리스 콜백으로 등록함. 그 결과 입력 소유자가 바뀌어도 이전 화면이 받아둔 키가 새 화면의 KeyProc에 의해 처리되거나 계속 남아 입력을 막는 상태 누수가 발생함. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 탭 전환이나 요소 교체 시 전역 키 래치(_iKeyCode)와 타임스탬프를 함께 초기화하여 이전 소유자의 키가 새 화면에 영향을 주지 않도록 수정. | `Approved (ROP3-B28)` |
| S12-15 | 키보드 CLR/0으로 확대 그림을 닫아도 키워드 터치 페이지가 초기화되지 않음 | KeywordDscMenu_KeyPressed는 키보드 CLR 또는 '0'으로 확대 그림을 숨길 때 터치 페이지를 원래 페이지로 되돌리지 않습니다. OnMsgOpen과 터치 페이징 분기만 페이지를 이동시킵니다. | 그림이 사라진 뒤에도 터치 존은 확대 그림 페이지에 남아, 보이지 않는 영역을 터치해야 반응하거나 엉뚱한 항목이 선택됩니다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 키보드로 확대 그림을 닫을 때도 터치 페이지를 목록 페이지로 되돌려야 합니다. | `Approved (ROP3-B28)` |
| S12-15 (2차) | 키보드로 키워드 상세의 일러스트를 닫아도 터치 페이지가 남아 다음 탭이 엉뚱한 동작을 하는 문제 | 키워드 상세 화면에서 키보드 CLR 또는 '0'으로 일러스트를 숨기면 화면은 목록/상세로 돌아가지만 stuSetPage는 호출되지 않아, 일러스트용 터치 페이지(인게임 0xb, 게임 외부 0xc)가 그대로 활성 상태로 남음. 이후 같은 좌표를 터치하면 원래 화면에 없는 act가 실행됨. | 터치로 일러스트를 열고 닫을 때만 checkTouchPoint 쪽에서 stuSetPage(0xb/0xa, 0xc/0xb)를 호출하고, 키보드 KeyPressed 경로는 그림만 토글하여 표시 상태와 터치 표가 서로 어긋나는 버그임. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 키보드로 일러스트를 열거나 닫을 때도 표시 상태에 맞는 터치 페이지를 stuSetPage로 재설정하도록 수정. | `Approved (ROP3-B28)` |
| S12-V01 (2차) | 게임 외부 타임라인 화면이 메인 메뉴 터치 뱅크(T_D_MM)를 참조하여 탭 시 인물 목록으로 이동하는 문제 | 옵션 화면에서 숫자 3 키를 눌러 진입한 게임 외부 타임라인에서 GameMenu_loadRes를 거치지 않아 기존의 td/T_D_MM 터치 뱅크가 그대로 유지됨. TimeLine_OnMsgOpen이 td/T_D_MM의 12, 13번 페이지를 연결하여 타임라인 터치를 처리하므로, (35,20), (10,65), (200,316), (221,389) 터치 시 12번 페이지 act 15000(0번 탭)이 반환되어 인물 목록이 열리고, (120,200) 터치 시 [0,0], (120,230) 터치 시 [0,4]가 선택됨. | 게임 메뉴 진입 시 필요한 전용 터치 뱅크(td/T_D_GM)를 로드하지 않은 상태에서 타임라인의 페이지 12/13을 연결하여 메인 메뉴의 터치 영역 정의가 타임라인 터치 핸들러에 의해 잘못 해석되는 버그임. | patched: ROP3-B08 보정 / strict-original: 원본 재현 | 게임 외부에서 타임라인이나 게임 메뉴를 열 때 전용 터치 뱅크(td/T_D_GM)를 올바르게 로드하거나, 게임 외부 탭 전환을 차단하도록 수정. | `Approved (ROP3-B08)` |
| S13-01 | 미니게임 게이지가 정확히 100에 도달해도 판정 없이 반환되어 한 번 더 눌러야 함 | MiniGame_Press_gagePlus @0x7b684는 게이지가 정확히 100이 되는 입력에서 성공/실패 판정을 세우지 않고 그대로 반환합니다. 성공은 다음 입력이나 제한시간 종료로만 확정됩니다. | 게이지를 100에 정확히 맞춘 플레이어가 즉시 성공하지 못하고, 한 번 더 눌러 100을 넘겨야 하거나 시간 초과로 실패할 수 있습니다. | patched: ROP3-B11 보정 / strict-original: 원본 재현 | 게이지가 100에 도달한 입력에서 즉시 성공 판정을 내려야 합니다. | `Approved (ROP3-B11)` |
| S13-07 | 미니게임 팝업이 떠 있는 동안 앱을 숨겼다 돌아오면 챕터/R 타이머가 팝업 뒤에서 다시 흐른다 | 미니게임 인트로/결과 팝업은 MiniGame_SetPop(@0x7b268)에서 RTimerPause(1)@0x7b2a4, TimerPause(1)@0x7b2ac, MiniGame_TimerPause(1)@0x7b2b4로 세 타이머를 멈춘다. 그 상태에서 앱을 백그라운드로 보냈다가 돌아오면 GameFrame_ShowNotify(@0x50154)가 팝업 여부와 무관하게 PlaytimePause(0)@0x50164, TimerPause(0)@0x50168/0x5016c, RTimerPause(0)@0x50170/0x50174를 호출해 챕터/R 타이머를 재개한다. TimerPause(0)는 start=now로 재설정만 하므로(@0x50110-0x50114, R은 @0x4fe18-@0x4fe1c) 숨기기 전에 멈춰 있던 팝업의 대기 시간은 청구되지 않고, ShowNotify 이후 첫 프레임까지의 보이는 시간부터 다시 흐른다. MiniGame_Render(@0x7dd98)는 팝업이 있으면 @0x7dfc8-@0x7dff8로 DrawPopUp에 분기해 drawTimer(1)@0x7dfe8을 호출하지 않으므로 알람/만료는 폴링되지 않지만, 팝업 뒤에서 챕터/R의 남은 시간은 계속 줄어든다. 결과 카드에서 OK/CLR를 누르면 MiniGame_ExitMiniGame(@0x7d538)이 RTimerPause(1)@0x7d578과 TimerPause(1)@0x7d580으로 그때까지 흐른 구간을 한 번 청구하고 두 타이머를 멈춘 뒤 LoadFrame_setLoadWhat(4)@0x7d5a0으로 넘어간다. 예를 들어 300초 챕터 타이머에서 팝업을 1초 보다가 결과를 확인하면 남은 시간은 299000ms가 된다. | 같은 팝업이 숨기기 전에는 타이머를 멈추는데, 숨겼다 돌아오면 팝업이 그대로인데도 타이머가 다시 흐른다. 팝업이 떠 있는 동안 시간이 소모되는 것은 의도된 동작으로 보기 어렵고, 결과를 확인하는 순간 그 시간이 한꺼번에 청구된다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | GameFrame_ShowNotify가 팝업 상태를 확인해 팝업이 떠 있으면 챕터/R 타이머를 재개하지 않고, 팝업이 닫힌 뒤(PLAY 복귀)에만 재개한다. | `Approved (ROP3-B23)` |
| S14-01 (2차) | 유휴 프레임이 Release 터치 업 래치를 유지한다 | DOWN, 처리 프레임, UP 다음에 터치가 없는 프레임이 와도 _tReleaseX가 양수로 남는다. MiniGame_Process(0x7dd74)는 stuExistActCode이거나 MainFrame_isTouchState(0x6e1bc, 부호 있는 _tPointX >= 0)일 때만 checkTouchPoint를 부르고, 그 함수만 0x7d1d4에서 initTouchPoint로 꼬리를 물며 래치를 -1로 지운다. 그래서 다음 프레임 사이의 짧은 DOWN+UP은 setTouchReleaseTime(0x6e350)이 양수 래치를 보고 UP를 버리고, 이어지는 프레임이 남은 OK를 처리해 손가락을 뗀 뒤에도 홀드가 다시 시작된다. | 새 DOWN에서 릴리스 래치를 지우거나 짝이 맞는 UP를 모두 받아들이는 편이 자연스럽다. 유휴 프레임이 래치를 유지하면 이미 뗀 탭의 UP가 버려져 게이지 홀드가 붙는다. | patched: ROP3-B12 보정 / strict-original: 원본 재현 | 유휴 프레임에서도 릴리스 래치를 지우거나, 새 DOWN이 들어올 때 _tReleaseX를 리셋해 짝이 맞는 UP를 항상 받아들인다. | `Approved (ROP3-B12)` |
| S15-01 (2차) | 수동 저장 안내가 떠 있어도 현재 메뉴의 키 입력이 그대로 동작한다 | 수동 저장 팝업이 떠 있어도 SysMenu_KeyPressed의 키 테이블에는 _iSaveStep 검사가 없다. DOWN/UP은 숨은 시스템 커서를 옮기고, OK는 현재 행의 SysMenu_select를 실행한다. 숫자 1/3은 GameMenu_LeftRight로 전달된다. 캐릭터 탭으로 넘어간 뒤의 다음 숫자 3은 CharMenu_KeyPressed 0x33ed0-0x33ef0이 _bInGame(GOT 0x1dc -> 0xbe36c)만 확인하고 GameMenu_LeftRight 0x56318로 넘겨 키워드 탭을 고르며, _iSaveStep은 1로 남는다. 스크립트 퀵세이브(QuickSave_KeyPressed 0x53020)만 모든 키를 가져간다. | 저장 완료 안내가 모달처럼 보이지만 실제로는 그 프레임을 소유한 메뉴의 키를 막지 않는다. 시스템에서 캐릭터로 옮긴 다음 숫자 3을 누르면 안내가 그대로인 채 키워드로 또 넘어가서, 보이는 안내와 입력 결과가 어긋난다. | patched: ROP3-B04 보정 / strict-original: 원본 재현 | 저장 완료 안내를 모달로 만들어, 안내가 떠 있는 동안에는 시스템 커서 이동·행 선택·탭 전환을 모두 막고 OK/CLR로 안내만 닫는다. | `Approved (ROP3-B04)` |
| S15-02 (2차) | 엔딩 저장 안내와 타이틀 구간의 시간이 이후 저장의 플레이 시간에 섞인다 | QuickSave_OnMsgOpen(1)이 PlaytimePause(1)로 시계를 멈추지만, QuickSave_Render는 ProcessSave(0x5337c) 다음에 _iSaveStep이 아니라 _iQuickSaveState(GOT 0xa6c -> 0xbcdb2)를 본다. state가 1이면 첫 3→2 렌더를 포함해 그 프레임에 EventMgr_Render(0x53398)를 호출한다. EventMgr_Render는 GameFrame+0x68이 1이면 PlaytimePause(0)(0x4c258)을 호출해 시계를 다시 시작하므로, 저장이 진행되는 첫 프레임부터 완료 안내, 엔딩 꼬리, 로더5로 넘어간 타이틀 체류 시간이 모두 플레이 시간에 누적된다. 타이틀에서 Options→Timeline을 열면 TimeLine_OnMsgOpen이 _bInGame 검사 없이 PlaytimePause(1)을 호출해 그 시간을 저장하고, 이후 수동 저장이 그 값을 기록한다. state 0은 0x533ac로 가서 시계를 재개하지 않는다. | 저장 안내가 뜨자마자 시계가 다시 흐르고, 엔딩 뒤 타이틀 화면에서도 플레이 시간이 계속 늘어난다. 원래는 게임을 플레이한 시간만 저장되어야 하는데, 안내 대기·엔딩 연출·타이틀 체류가 이후 저장의 플레이 시간과 랭크 시간에 섞인다. | patched: ROP3-B17 보정 / strict-original: 원본 재현 | 스크립트 저장의 state 1에서도 시계를 다시 시작하지 않고, 타이틀로 돌아갈 때 이미 흐르고 있는 플레이 시계를 멈추며, 타이틀에서 Timeline을 여는 경로가 그 시간을 저장하지 않게 한다. | `Approved (ROP3-B17)` |
| S15-05 (2차) | 타이틀에서 연 시스템 화면이 타이틀 터치 뱅크를 그대로 사용한다 | MainMenu_loadRes가 td/T_D_MM을 적재한 뒤, 타이틀 Options에서 GameMenu_LeftRight→GameMenu_select로 시스템 화면을 열어도 터치 뱅크를 다시 적재하지 않는다. SysMenu_OnMsgOpen은 현재 적재된 뱅크에 페이지 0x14/0x15를 설정·부착하므로, 타이틀에서 연 시스템 화면은 T_D_MM 페이지 0x14 rect를 사용한다. 저장 행으로 보이는 (120,223)을 누르면 act 15001이 나와 GameMenu_select(1)이 실행되고 저장 대신 키워드 화면으로 바뀐다. | 화면에는 시스템 메뉴가 그려지지만 터치 판정은 타이틀 메뉴의 T_D_MM 좌표를 그대로 쓴다. 그래서 보이는 저장 행을 누르면 다른 탭으로 이동하고, 두 번째 탭에서야 저장이 실행되어 사용자가 의도하지 않은 저장/화면 전환이 일어난다. | patched: ROP3-B08 보정 / strict-original: 원본 재현 | 타이틀에서 시스템 화면을 열 때도 게임 내 System과 같은 터치 뱅크(td/T_D_GM)를 적재하거나, 시스템 화면 진입 시 T_D_GM 페이지 0x14/0x15를 다시 설정한다. | `Approved (ROP3-B08)` |
| S15-08 | 옵션 상단 탭 터치로 탭을 바꾸면 변경한 설정이 저장되지 않음 | 옵션 화면의 상단 탭을 터치하면 OptMainMenu_checkTouchPoint @0x55f04/@0x55f90가 OptMainMenu_outMenu를 거치지 않고 곧바로 GameMenu_select로 분기해 탭을 전환합니다. OptMainMenu_outMenu/ifChangeThenSave가 실행되지 않으므로 그때까지 바꾼 옵션 값이 디스크에 기록되지 않습니다. | 같은 값을 방향키/확인으로 확정하고 정상적으로 메뉴를 닫으면 저장되지만, 상단 탭을 터치해 빠져나가면 저장이 누락되어 플레이어가 바꾼 설정이 유실됩니다. | patched: ROP3-B07 보정 / strict-original: 원본 재현 | 탭 터치로 옵션 화면을 벗어날 때도 OptMainMenu_outMenu(ifChangeThenSave)를 먼저 실행해 변경분을 저장해야 합니다. | `Approved (ROP3-B07)` |
| S15-V02 | 저장 실패(-1101)에도 저장완료 안내가 뜨고 상태가 완료로 넘어감 | SysMenu_ProcessSave @0x531e8는 GameData_saveType의 반환값을 검사하지 않습니다. MX_sdSaveData가 -1101(@0x2f470-@0x2f47c)로 실패해도 저장완료 안내(0x13/0x11)를 띄우고 step을 1로 넘깁니다. | 저장이 실패했는데 플레이어는 저장완료 메시지를 보고 게임을 종료해 진행이 유실됩니다. | patched: ROP3-B06 보정 / strict-original: 원본 재현 | 쓰기 실패를 감지해 실패 안내를 띄우고 step을 완료로 넘기지 않아야 합니다. | `Approved (ROP3-B06)` |
| S16-05 | 사운드 옵션을 닫으면 해제했던 BGM이 되살아남 | 사운드 옵션을 닫을 때의 복원 경로가 SM_ReleaseBgSnd가 지우지 않는 로드 래치(_iBgIdx)를 읽어 SM_PlayBg(1) @0x8a564로 다시 재생합니다. 요청 래치(_iBgmIdx)는 이 경로에서 기록되지 않습니다. | 스크립트가 무음을 위해 해제한 트랙이 옵션 화면을 여닫기만 해도 다시 흘러나옵니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | 복원 시 요청 래치를 우선하고, 해제된 트랙은 복원하지 않아야 합니다. | `Approved (ROP3-B25)` |
| S16-10 | 인게임 무음 구간에서 앱을 다시 열면 낡은 로드 래치가 BGM을 재생함 | MainFrame_GameShowNotifySM @0x6e534이 인게임 복귀 시 로드 래치로 SM_PlayBg(1)을 호출합니다. 폴 한 번이 클립을 다시 로드하고 다음 폴이 재생하며, 요청 셀은 -1로 남습니다. | 스크립트가 op91(-1)로 만든 무음이 앱 전환만으로 깨져 음악이 재생됩니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | 복귀 시 요청 래치가 -1이면 재생하지 않아야 합니다. | `Approved (ROP3-B25)` |
| S16-13 | 이벤트의 op91(-1) 무음 이후 첫 드로우 PlayBg가 로드 래치를 되살려 소리가 다시 남 | GameFrame_Process @0x51ef8의 첫 드로우 경로가 SetFirstDraw @0x50338/@0x50344로 무장한 로드 래치에 대해 SM_PlayBg(1)을 호출합니다. 스크립트가 op91(-1)로 BGM을 해제해도 로드 래치는 남아 있어, 방으로 복귀하는 첫 프레임이 그 트랙을 다시 재생합니다. | 스크립트가 명시적으로 요청한 무음이 첫 프레임에서 깨져, 연출 의도와 다른 BGM이 흘러나옵니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | op91(-1) 해제 시 로드 래치도 함께 지워 첫 드로우가 무음을 깨지 않게 해야 합니다. | `Approved (ROP3-B25)` |
| S16-16 | 같은 ID BGM 요청이 로드 래치만 비교해 해제된 클립을 다시 무장하고 다음 폴에서 재생함 | SM_CheckReloadBg @0x8a068은 클립 존재가 아니라 로드 래치만 비교합니다. 이미 해제된 같은 ID 요청은 낡은 ID만 무장하고, post-flush 폴이 클립을 다시 로드한 뒤 다음 프레임 폴이 재생합니다. | 스크립트가 해제한 BGM이 같은 ID 요청 한 번으로 되살아나 의도한 무음 구간에 음악이 흐릅니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | 로드 래치와 함께 클립 존재 여부도 확인해 해제된 클립은 즉시 다시 로드해야 합니다. | `Approved (ROP3-B25)` |
| S16-18 | 호스트 브리지가 샘플당 streamId를 하나만 유지해 겹친 효과음의 볼륨 변경이 최신 인스턴스에만 적용됨 | Android 호스트 브리지의 playSound가 샘플당 streamId 하나를 덮어씁니다(pc24). 같은 효과음이 겹쳐 재생되면 볼륨 변경은 마지막 인스턴스에만 적용되고 이전 꼬리는 이전 게인으로 남습니다. | 볼륨을 바꿔도 겹쳐 울리는 효과음 일부가 이전 크기로 남아 설정이 일관되게 적용되지 않습니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | 샘플별로 모든 라이브 인스턴스의 게인을 갱신해야 합니다. | `Approved (ROP3-B25)` |
| S16-R2-02 | 사운드 옵션에서 음량을 0으로 변경해도 이미 재생 중인 BGM은 음소거되지 않음 | 게임 진행 중 사운드 옵션에서 음량을 OFF(0)로 변경해도, SetEffectVolume(@0x8a27c)은 _pEffectClip[0]의 볼륨과 _iVolumeLevel만 갱신하고 _pBgmClip은 전혀 조작하지 않아, 이미 재생 중이던 BGM은 이전 볼륨을 유지한 채 계속 들립니다. | 사운드 볼륨 마스터 스위치를 0(OFF)으로 설정했음에도 현재 재생 중인 배경음악은 즉시 무음 처리되지 않고 후속 BGM 재생/정지 호출이 발생할 때까지 계속 들리므로 의도치 않은 누락 버그입니다. | patched: ROP3-B09 보정 / strict-original: 원본 재현 | 볼륨 레벨 변경 시 이펙트 사운드뿐만 아니라 현재 재생 중인 BGM 요소(live.bgmEl)에도 applyVolume을 즉시 호출하여 마스터 볼륨 변경이 BGM에도 반영되도록 합니다. | `Approved (ROP3-B09)` |
| S16-R2-04 | 사운드 메뉴 닫기 시 인게임 BGM 재시작이 2회 중복 호출됨 | 게임 진행 중 사운드 설정 메뉴에서 Back(-16)을 누르면, 0x59d70에서 SM_PlayBg를 호출한 직후 0x59c00으로 분기하여 공통 SM_PlayBg를 다시 호출합니다. LoadBGMSound는 호출마다 새로운 클립 핸들을 할당하므로, classes.dex의 playMusic은 두 번째 호출 시 서로 다른 핸들을 인식하여 첫 번째 재생을 해제하고 새 플레이어로 처음부터 다시 재생합니다. | 인게임 사운드 메뉴를 닫을 때 단일 BGM 복원 대신 불필요한 첫 번째 복원 후 곧바로 두 번째 복원이 연이어 실행되어 BGM 시작점이 두 번 리셋되는 원본의 중복 로직 버그입니다. | patched: ROP3-B25 보정 / strict-original: 원본 재현 | 인게임 전용 복원 분기(@0x59d70)를 건너뛰고 공통 복원(@0x59c00)만 1회 실행하도록 단일화합니다. | `Approved (ROP3-B25)` |
| S17-03 (2차) | 비사망 스크립트 퀵세이브 팝업 종료 시 불필요한 게임오버 정리(검은 화면 1프레임) 렌더링 | 스크립트 퀵세이브(op95 등 엔딩 컬렉션 저장) 완료 팝업(step 1)을 닫을 때, QuickSave_KeyPressed @0x530a8에서 현재 세이브 모드(사망 여부)를 구분하지 않고 무조건 _eventManager+0x503에 4를 기록하고 EventMgr_OnMsgEvent(4)를 호출합니다. 이로 인해 다음 렌더 시 EventMgr_Render @0x4c040에서 em+0x503 != 0xFF 조건이 참이 되어 EventMgr_drawGameOver @0x442a8가 호출되며, 화면 전체를 검은색(0, 0, 240, 400)으로 채운 뒤 freeGameOver @0x43548를 통해 em+0x503을 0xFF로 복구합니다. 즉, 사망 게임오버가 아님에도 1프레임 동안 검은 게임오버 정리 화면이 노출됩니다. | 게임오버 사망 씬이 아닌 일반 엔딩 완료나 인게임 스크립트 저장 후 팝업을 닫는 과정인데도, QuickSave_KeyPressed가 사망 시의 게임오버 해제 루틴(state 4)을 무조건 트리거하여 1프레임의 검은 화면 깜빡임이 발생합니다. 이는 사망 전용 정리 로직이 일반 세이브 해제 시에도 잘못 실행되는 원작의 버그입니다. | patched: ROP3-B29 보정 / strict-original: 원본 재현 | 비사망 스크립트 퀵세이브의 팝업 해제 시에는 em+0x503에 4를 쓰거나 onMsgEvent(4)를 호출하지 않고 팝업만 닫도록 수정합니다. | `Approved (ROP3-B29)` |
| S17-V02 | 스크립트 게임오버 효과음이 효과음 끄기 설정을 무시함 | SM_PlayEff @0x8a4b8은 PlayEffSound @0x8a4a0(범위 검사만)을 거쳐 PlayLoadedEffect @0x8a43c로 가며 _isOnOffEff(0xbf2e8)를 읽지 않습니다. 그래서 옵션에서 효과음을 꺼도 게임오버 연출음은 그대로 재생됩니다. | 효과음을 끈 플레이어에게도 게임오버 효과음이 들려 설정이 지켜지지 않습니다. | patched: ROP3-B05 보정 / strict-original: 원본 재현 | SM_PlayEff 경로에서도 _isOnOffEff를 확인해야 합니다. | `Approved (ROP3-B05)` |
| S18-01 | 숨은 동안 방 타이머는 멈추지만 미니게임 제한시간은 계속 흐름 | MiniGame_SetElementFunc @0x7d3a8이 GameFrame_HideNotify/ShowNotify를 설치하고 MiniGame_TimerPause는 호출하지 않습니다. 그래서 숨는 순간 방의 챕터/R 타이머는 멈추지만 미니게임의 ctx 제한시간은 벽시계를 따라 숨은 시간을 모두 소비합니다. | 백그라운드에 다녀오면 플레이하지 않았는데도 미니게임 제한시간이 줄어 실패로 이어질 수 있습니다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | 숨는 동안 미니게임 제한시간도 멈추고 복귀 시 재개해야 합니다. | `Approved (ROP3-B23)` |
| S18-02 | 이벤트/메뉴 소유 상태로 백그라운드에 다녀오면 플레이타임과 STimer가 계속 흐름 | EventMgr_OnMsgEvent @0x41f54가 설치하는 사운드 전용 Show/Hide 통지 @0x6e534/@0x6e568은 SM_PlayBg/StopSound만 하고 PlaytimePause/RTimerPause/TimerPause를 호출하지 않습니다. 따라서 이벤트나 메뉴가 소유한 동안 앱을 숨겨도 플레이타임과 STimer가 숨은 시간을 그대로 세어 저장됩니다. | 백그라운드에 있는 시간이 플레이타임과 제한시간에 가산되어, 저장된 플레이 시간과 남은 제한시간이 실제 플레이와 달라집니다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | 이벤트/메뉴 소유에서도 숨는 순간 플레이타임과 STimer를 멈추고, 복귀 시 재개해야 합니다. | `Approved (ROP3-B23)` |
| S18-02 (2차) | 메인 타이머 마감 시각이 단조 시계가 아니라 시스템 벽시계를 따름 | MIDASKernelManager::currentTime @0x9a78c은 ftime(CLOCK_REALTIME)의 초*1000+밀리초를 돌려주고, timerLoop @0x9a7c0은 같은 값으로 now+10 > due를 비교한다. 따라서 OS 시계가 뒤로 조정되면 예약된 마감 시각이 미래에 남아 now+10이 마감을 넘을 때까지 프레임 전달이 멈춘다. 앞으로 조정되면 다음 폴에서 즉시 프레임이 전달된다. | 단조 증가하지 않는 벽시계를 프레임 스케줄러에 사용했기 때문에 사용자가 OS 시간을 되돌리거나 NTP 보정이 들어가면 게임이 일시적으로 멈출 수 있다. 스케줄링에는 경과 시간(단조) 시계가 적합하다. | patched: ROP3-B24 보정 / strict-original: 원본 재현 | 스케줄링과 경과 시간 모두 단조 시계를 쓰도록 고치는 것이 바른 동작이다. | `Approved (ROP3-B24)` |
| S18-05 | 선택지 제한시간이 화면에 표시된 내림 초 기준으로 만료되어 최대 999ms를 남기고 확정됨 | drawSTimer @0x48db8-@0x48e84는 남은 ms를 1000으로 나눈 내림 초를 표시하고, 만료 판정도 그 표시 초(s16 <= 0)로 합니다. 그래서 실제로는 최대 999ms가 남아 있어도 제한시간이 끝난 것으로 처리되어 커서 행으로 확정됩니다. | 1초 가까이 남았는데도 자동 확정이 일어나, 플레이어가 마지막 순간에 다른 항목을 고를 수 없습니다. | 원본 그대로 재현 (keep-native) | 실제 남은 ms가 0 이하일 때만 만료로 처리해야 합니다. | `keep-native` |
| S18-07 | 경과 시간 계산이 단조롭지 않은 벽시계(MC_knlCurrentTime)를 따라가 시스템 시각 보정에 카운트다운이 튐 | MC_knlCurrentTime @0x9a78c은 ftime의 signed 초*1000 + 정수 밀리초(배포 브리지에서는 CLOCK_REALTIME)를 반환합니다. 네이티브는 이 값을 그대로 경과 시간에 사용하므로 사용자가 기기 시각을 뒤로/앞으로 바꾸면 진행 중인 카운트다운과 플레이타임이 그만큼 점프합니다. | 경과 시간은 단조 시계여야 하는데 원본은 벽시계를 사용해, 시각 보정 한 번으로 타이머가 음수가 되거나 크게 늘어납니다. | patched: ROP3-B24 보정 / strict-original: 원본 재현 | 경과 시간은 performance.now 같은 단조 시계로 계산해야 합니다. | `Approved (ROP3-B24)` |
| S18-07 (2차) | 파티클 경과 시간이 단조 performance.now를 쓰고 음수 보정을 0으로 자름 | ParticleOnIdle @0x85f40은 MC_knlCurrentTime(ftime CLOCK_REALTIME)을 표본으로 저장 스탬프(@0x85f50-@0x85f5c)를 빼서 부호 있는 64비트 델타를 만든다. @0x85ab8에서 다시 표본을 떠 다음 스탬프로 저장한다. 앞으로 시계가 조정되면 파티클 나이/방출이 그만큼 진행하고, 뒤로 조정되면 나이는 진행하지 않지만 이미터 누적값은 음수 델타만큼 줄어든다. 두 표본 모두 정수 밀리초라 소수부는 다음 표본으로 넘어가지 않는다. | 단조 증가하지 않는 벽시계를 파티클 경과 시간에 사용해 OS 시간 보정만으로 파티클이 튀거나 거꾸로 흐를 수 있다. 시각 효과에는 단조 경과 시간이 적합하다. | patched: ROP3-B24 보정 / strict-original: 원본 재현 | 파티클 경과 시간을 단조 시계(performance.now 등)로 계산하고 음수 델타를 0으로 제한하는 것이 바른 동작이다. | `Approved (ROP3-B24)` |
| S18-09 (2차) | 미니게임 로더가 화면을 소유한 동안 숨기면 플레이타임이 계속 흘러간다 | MiniGame_LoadMiniGame @0x7d068은 챕터/R 시계만 일시정지하고(ids 1/12 제외) 플레이타임은 건드리지 않는다. LoadFrame_SetElementFunc @0x6d6f4는 Show/Hide 콜백 모두 MainFrame_Null @0x6dad8을 설치하므로 로더가 화면을 소유한 동안 숨겨도 아무 시계도 멈추거나 재기준하지 않는다. 다음 PlaytimePause(1) @0x4fc94는 숨겨진 구간을 포함한 now-start 전체를 누적한다. | 미니게임 리소스를 불러오는 짧은 순간에 앱을 전환하면 보지 않은 시간이 플레이타임(랭크/미션 9)에 더해진다. 로더 화면은 플레이어가 조작할 수 없는 대기 상태라 시간이 흐르면 안 되는 것이 자연스럽다. | patched: ROP3-B23 보정 / strict-original: 원본 재현 | 숨김 동안 로더가 소유한 프레임에서는 플레이타임을 일시정지하고, 복귀 시 재기준하여 숨겨진 구간을 버리는 것이 바른 동작이다. | `Approved (ROP3-B23)` |
| S21-11 | 앱 재개 시 플레이어 설정 게임 속도가 20 fps로 덮어쓰여지는 문제 | MainFrame_ShowNotify @0x6e594 실행 시 엘리먼트 show 콜백 후 @0x6e5c4에서 MyTimer_setTimer @0x7e9ec를 호출하며, 이 함수의 무조건적인 테일 분기 @0x7ea38가 MyTimer_setFrameRateMenu @0x7e934 (20 fps, 50ms)로 분기합니다. _mTimer+0x10에 저장된 기본 속도가 아니라 하드코딩된 20fps로 다시 무장되므로, 이후 GameFrame_SetElementFunc가 호출되기 전까지 활성 타이머 주기가 50ms로 고정됩니다. | 플레이어가 옵션 메뉴에서 게임 속도를 느리게/빠르게 바꿔도 앱을 백그라운드로 보냈다가 돌아오면 속도가 20fps로 재설정되어 의도하지 않은 속도 저하가 발생합니다. | patched: ROP3-B19 보정 / strict-original: 원본 재현 | 앱 재개(rop3OnAppShow) 시 50ms로 덮어쓰지 말고 플레이어가 설정한 게임 속도(GameFrame_SetElementFunc의 기본 속도)를 유지해야 합니다. | `Approved (ROP3-B19)` |
| S22-01 (2차) | 팩 3 화면 원점이 반 여백을 FCVTZU로 잘라 1픽셀 한쪽으로 붙는다 | libmidas_bridge.so 0x1a9e64/0x1a9e74에서 float32 min(W/240, H/400)을 구하고, 0x1a9e88/0x1a9e98 FMADD로 남는 너비·높이를 한 번 반올림한 뒤 0x1a9ea0에서 절반으로 나눈다. 0x1a9eb8/0x1a9ec0 FCVTZU가 그 여백을 부호 없는 정수로 잘라 쿼드 원점으로 쓴다. 320x480의 X 여백 15.999994는 원점 15가 되고, 393x851은 위쪽 97(GL Y 99/754), 1001x800은 왼쪽 260이다. 481x801의 스케일된 크기는 480.6000061035156x801이다. | 거의 정수인 절반 여백을 버림해 프레임이 중앙에서 한 픽셀 벗어나고 남는 여백이 비대칭이 된다. 의도한 가운데 정렬로 보이지 않는다. | 원본 그대로 재현 (keep-native) | 그리기와 터치가 같은 분수 원점을 쓰도록, 잘린 정수 대신 float32 절반 여백을 그대로 원점으로 둔다. | `keep-native` |
| S22-05 (2차) | HUD 두 번째 누름이 좌표는 두고 액트만 덮어 마지막 버튼이 열린다 | 대기 방에서 (140,380) 미션을 누른 뒤 다음 Process 전에 (175,380) 지도를 누르면 stuOnEvent(0x6e498)가 액트를 15003으로 덮고 MainFrame_setTouchPoint 0x6e120은 첫 좌표 (140,380)을 유지한다. GameFrame_checkTouchPoint 0x4f8a4가 키 57(0x39)을 넣어 지도가 열린다. | 한 누름의 좌표와 다른 누름의 액트가 같이 소비된다. 먼저 누른 미션이 아니라 나중에 누른 지도가 열린다. | patched: ROP3-B26 보정 / strict-original: 원본 재현 | 좌표를 받아들일 때만 그 누름의 액트를 저장한다. (140,380) 다음 (175,380)은 액트 15002와 키 55로 미션이 열린다. | `Approved (ROP3-B26)` |
| S22-10 (2차) | 타임라인·키워드 릴리스가 다른 접점의 대기 액트를 함께 지운다 | MainFrame_PointRelease 0x6db20..0x6db70은 _isInKeyReleasedMenu가 켜져 있고 현재 키가 세로 방향(-1/-2/0x32/0x38)이면 KeyReleased(50)을 보낸다. TimeLine_KeyReleased 0x53f58은 _lMouseCTime을 0으로, 0x53f5c는 _iKeyCode를 -9999로 바꾸고 0x53f64에서 stuInitActCode 0x8fe18로 분기해 stu의 액트 슬롯을 -1로 지운다. KeywordMenu_KeyReleased 0x6b818/0x6b81c도 같은 두 값을 지우고 0x6b824에서 stuInitActCode로 분기한다. 이 슬롯은 접점별이 아니라 하나뿐이라, 첫 접점을 (223,277)에서 누른 채 Render를 지나 행1을 선택한 뒤 다음 Render 전에 둘째 접점 (17,282)(액트 15035)을 누르고 첫 접점을 떼면, 릴리스가 둘째 접점의 액트까지 지워 다음 Render는 행1을 그대로 둔다. | 한 접점을 떼는 동작이 아직 소비되지 않은 다른 접점의 누름을 조용히 취소한다. 플레이어가 두 손가락으로 이어서 조작하면 두 번째 입력이 사라지므로 의도한 접점별 입력 처리로 보이지 않는다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | 접점별 대기 액션을 유지해, 한 접점의 릴리스가 다른 접점의 DOWN을 지우지 않게 한다. 첫 접점을 떼도 둘째 접점의 액트 15035가 다음 Render에서 행5를 선택해야 한다. | `Approved (ROP3-B28)` |
| S12-K01 (3차) | 키워드 목록 하단 출처 문자열 색상이 즉시 덮어써지고 마지막 1바이트가 잘려 그려짐 | KeywordMenu_drawBg(@0x6be3c, @0x6c3c8..@0x6c4c0)는 선택된 키워드의 방과 현재 미니맵 방이 일치하는지 검사해 HF_SetColor(0xcea35d 또는 0x959595)를 호출한 직후, @0x6c474에서 곧바로 HF_SetColor(0x353535)로 색상을 덮어쓰고 @0x6c48c(sub ip, r0, #1)에서 바이트 길이를 len - 1로 줄여 HF_DrawItemTextAnchorH2에 전달합니다. | 방 일치 여부에 따라 계산한 강조 색상이 그리기 직전에 고정 회색(0x353535)으로 덮어써져 무효화되고, 문자열 길이에서 1바이트를 빼 전달하여 출처 문자열의 끝 문자가 1바이트 절단됩니다. | patched: ROP3-B28 보정 / strict-original: 원본 재현 | @0x6c474의 중복 HF_SetColor(0x353535) 덮어쓰기를 제거하고 @0x6c48c에서 len - 1 대신 전체 바이트 길이 len을 전달한다. | `Approved (ROP3-B28)` |
| S13-K01 (3차) | Press·Release 미니게임에서 일시정지 중에도 스프라이트 프레임이 진행되고 게이지 배경을 != 100으로 비교함 | MiniGame_Press_Release_draw(@0x7b6d8, @0x7b960..@0x7ba54)는 팝업이나 감쇠 상태와 무관하게 그리기마다 s.spriteFrame = drawn + 1을 무조건 증가시키며(@0x7b9b4..@0x7b9bc), 게이지 배경 채우기 분기(@0x7ba1c)에서 s8(gauge) < 100이 아니라 s8(gauge) !== 100(cmp r3, #0x64)으로 비교합니다(슬롯 6..9 도달 가능). | 팝업 등으로 정지된 동안에도 매 프레임 캐릭터 애니메이션 프레임이 진행되고, 게이지가 100을 초과했을 때도 미만 판정과 달리 != 100 분기를 타 배경 채우기 폭 계산과 어긋납니다. | patched: ROP3-B32 보정 / strict-original: 원본 재현 | 팝업이 닫힌 활성 플레이 상태에서만 spriteFrame을 증가시키고, 배경 채우기 조건을 s8(gauge) < 100으로 제한한다. | `Approved (ROP3-B32)` |
| S16-R4-01 (4차) | OptMainMenu -> NetMenu 게임 데이터 관리 NetMenu_dspClear @0x82468 복귀 시 타이틀/옵션 BGM 영구 무음 | 옵션에서 게임 데이터 관리 화면으로 진입했다가 NetMenu_dspClear로 복귀하면 타이틀/옵션 메뉴 BGM 트랙이 다시 시작되지 않고 무음 상태로 남음 | 복귀 경로에서 현재 타이틀 BGM 재생 재개 호출이 누락되어 메뉴 BGM이 영구히 무음이 됨 | patched: ROP3-B25 보정 / strict-original: 원본 재현 | NetMenu_dspClear 복귀 시 타이틀/옵션 BGM을 다시 재생해야 함 | `Approved (ROP3-B25)` |
| S05-R4-01 (4차) | GameFrame_KeyReleased에서 _isDoubleClick 미초기화로 이후 단발 방향키에 40px 대시 잔류 | 물리 키를 떼면 GameFrame_KeyReleased가 _isDoubleClick을 지우지 않아 다음 단발 방향키 입력이 40px 대시로 이동함 | 키 릴리스 시 더블클릭 래치가 해제되지 않아 단일 방향키가 대시로 해석됨 | patched: ROP3-B26 보정 / strict-original: 원본 재현 | GameFrame_KeyReleased에서 _isDoubleClick을 초기화해야 함 | `Approved (ROP3-B26)` |
| S05-R4-02 (4차) | Cursor_moveAndCheck가 CUR.LAST_DIR을 이동 호출 뒤에 기록해 옛 방향 복원 | Cursor_moveAndCheck가 커서 이동 후 LAST_DIR을 저장해 다음 이동이 이전 방향으로 복원됨 | 방향 기록 순서가 이동 호출 뒤에 있어 옛 방향이 유지됨 | patched: ROP3-B26 보정 / strict-original: 원본 재현 | 이동 호출 전에 LAST_DIR을 기록해야 함 | `Approved (ROP3-B26)` |
| S05-R4-03 (4차) | Cursor_moveCenter가 월드 Y에 Map_getDPY()(+45px)를 중복 가산 | Cursor_moveCenter가 월드 Y 좌표에 뷰포트 오프셋 Map_getDPY() 45px를 다시 더해 커서 중심이 어긋남 | 뷰포트 오프셋이 이미 적용된 좌표에 다시 가산되어 45px 아래로 어긋남 | patched: ROP3-B26 보정 / strict-original: 원본 재현 | Cursor_moveCenter에서 Map_getDPY 오프셋을 생략해야 함 | `Approved (ROP3-B26)` |
| S11-R4-01 (4차) | QuickMenu_PassKey가 수갑/권총 전달 금지 목록 검사 누락으로 미션 2 조기 해금 | QuickMenu_PassKey 전달 모드에서 수갑/권총 특별 아이템 금지 목록 검사가 없어 전달로 미션 2가 조기 해금됨 | Pass 모드에서 특별 아이템 전달 차단 목록을 검사하지 않음 | patched: ROP3-B27 보정 / strict-original: 원본 재현 | Pass 모드에서 특별 아이템 전달 금지 목록을 강제해야 함 | `Approved (ROP3-B27)` |
| S11-R4-02 (4차) | QuickMenu 전달 모드 상단 캐러셀 터치 td/T_D_IG page 9 act 15009..15015 무반응 | QuickMenu 전달 모드 상단 캐러셀 영역의 td/T_D_IG page 9 터치 act 15009부터 15015까지가 반응하지 않음 | 캐러셀 터치 존이 연결되지 않아 전달 모드 상단 터치가 무반응임 | patched: ROP3-B27 보정 / strict-original: 원본 재현 | td/T_D_IG page 9 캐러셀 터치 존을 QuickMenu 전달 모드에 배선해야 함 | `Approved (ROP3-B27)` |
| S11-R4-03 (4차) | QuickMenu 조합 모드 슬롯 카운터 고정 및 빈 가방 "00/16" 표시 | QuickMenu 조합 모드에서 슬롯 카운터가 고정되고 빈 가방이 00/16으로 표시됨 | 합성/빈 가방 카운터가 실제 가방 인덱스를 표시하지 않아 고정 표시됨 | patched: ROP3-B27 보정 / strict-original: 원본 재현 | 조합/빈 가방에서 실시간 가방 인덱스를 표시해야 함 | `Approved (ROP3-B27)` |
| S11-R4-04 (4차) | 16/16 가득 찬 가방 2출력 분해 시 2번째 출력 아이템 영구 소실·-1 커서 오염 | 16/16 가득 찬 가방에서 두 개 결과가 나오는 분해를 하면 두 번째 출력 아이템이 영구히 사라지고 커서가 -1로 오염됨 | 가득 찬 가방의 두 번째 출력 슬롯이 검사 없이 덮여 아이템이 소실되고 커서가 음수가 됨 | patched: ROP3-B27 보정 / strict-original: 원본 재현 | 가득 찬 가방의 두 번째 출력을 가드하고 커서 오염을 막아야 함 | `Approved (ROP3-B27)` |
| S12-R4-01 (4차) | 인게임 KeywordDscMenu_checkTouchPoint act 15000에서 stuGetPage() 가드 누락으로 부모 KeywordMenu 터치 페이지 (8,9) 덮어쓰기 | 인게임 KeywordDscMenu_checkTouchPoint act 15000에서 stuGetPage() 검사가 없어 부모 KeywordMenu 터치 페이지 (8,9)를 덮어씀 | act 15000 페이지 복원 시 현재 페이지 확인이 없어 부모 페이지가 잘못 덮어써짐 | patched: ROP3-B28 보정 / strict-original: 원본 재현 | KeywordDscMenu act 15000에서 stuGetPage() 가드를 적용해야 함 | `Approved (ROP3-B28)` |
| S07-R4-01 (4차) | SurveyQ_Render 질문 인덱스 stride-1 (curSel + qNum) * 4 오계산으로 40% 설문 문항 도달 불가 | SurveyQ_Render 질문 인덱스가 stride-1 (curSel + qNum) * 4로 계산되어 40% 문항에 도달할 수 없음 | 질문 인덱스 산식이 stride-2여야 하나 stride-1로 잘못 계산됨 | patched: ROP3-B29 보정 / strict-original: 원본 재현 | SurveyQ 질문 인덱스를 stride-2로 계산해야 함 | `Approved (ROP3-B29)` |
| S07-R4-02 (4차) | SurveyQ_getSurveyQIdx curSel * 3 오계산으로 답변 슬롯 [2,5,8] 누락 및 4/5기 답변 손실 | SurveyQ_getSurveyQIdx 답변 인덱스가 curSel * 3으로 계산되어 답변 슬롯 [2,5,8]이 누락되고 4/5기 답변이 손실됨 | 답변 인덱스 산식이 stride-2여야 하나 curSel * 3으로 잘못 계산됨 | patched: ROP3-B29 보정 / strict-original: 원본 재현 | SurveyQ 답변 인덱스를 stride-2로 계산해야 함 | `Approved (ROP3-B29)` |
| S15-R4-01 (4차) | 가득 찬 16/16 가방에서 CollMain_Proc/GameData_setCashSwitch 영구 열쇠(166..169) 소실 및 재획득 영구 차단 | 16/16 가득 찬 가방에서 CollMain_Proc/GameData_setCashSwitch 영구 열쇠 166부터 169까지가 사라지고 재획득이 영구 차단됨 | 가득 찬 가방에서 열쇠 보상이 가드 없이 덮여 소실되고 다시 얻을 수 없음 | patched: ROP3-B29 보정 / strict-original: 원본 재현 | 가득 찬 가방에서 컬렉션/캐시샵 열쇠 지급을 가드해야 함 | `Approved (ROP3-B29)` |
| S15-R4-02 (4차) | SysMenu_checkTouchPoint가 _iSaveStep == 4 저장 불가 안내에서 모든 캔버스 터치를 무시해 터치 소프트락 | SysMenu_checkTouchPoint가 _iSaveStep 4 저장 불가 안내에서 모든 캔버스 터치를 무시해 터치 소프트락이 됨 | 저장 불가 안내에서 터치를 모두 흡수해 안내를 닫을 수 없음 | patched: ROP3-B29 보정 / strict-original: 원본 재현 | 저장 불가 안내에서는 터치로 안내를 닫을 수 있게 해야 함 | `Approved (ROP3-B29)` |
| S15-R4-03 (4차) | OptMainMenu_select(4)가 OptMainMenu_outMenu 미호출로 변경 옵션 o_g 저장 유실 | OptMainMenu_select(4)가 OptMainMenu_outMenu를 호출하지 않아 변경한 옵션이 o_g에 저장되지 않고 유실됨 | 네트 메뉴 진입 전에 옵션 저장 호출이 없어 변경 옵션이 저장되지 않음 | patched: ROP3-B29 보정 / strict-original: 원본 재현 | OptMainMenu_select(4)에서 먼저 옵션을 저장해야 함 | `Approved (ROP3-B29)` |
| S03-R4-01 (4차) | Map_procCamera state 18(op86)/19 종료 프레임 이중 스텝 오버플로로 100% 톤이 44.7%로 붕괴 | Map_procCamera state 18(op86)과 state 19 종료 프레임에서 이중 스텝 오버플로가 일어나 100% 톤이 44.7%로 무너짐 | 종료 프레임이 한 번 더 진행되어 톤 값이 44.7%까지 떨어짐 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | Map_procCamera state 18/19 종료 프레임의 이중 스텝을 막아야 함 | `Approved (ROP3-B30)` |
| S03-R4-02 (4차) | # 스킵 모드에서 op80/op83/op86이 COLOR·TARGET 기록을 누락 | # 스킵 모드에서 op80, op83, op86이 COLOR와 TARGET 기록을 누락함 | 스킵 모드에서 색상과 목표 기록이 생략되어 카메라/톤 상태가 어긋남 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | 스킵 모드에서도 op80/83/86의 COLOR/TARGET 기록을 유지해야 함 | `Approved (ROP3-B30)` |
| S03-R4-03 (4차) | Map_setEffScroll(op82)가 CAM.SCROLL_FRAME을 0으로 초기화하지 않아 2번째 이후 스크롤 wipe-in 생략 | Map_setEffScroll(op82)이 CAM.SCROLL_FRAME을 0으로 초기화하지 않아 두 번째 이후 스크롤 wipe-in이 생략됨 | 스크롤 프레임이 매 호출마다 초기화되지 않아 후속 스크롤 연출이 건너뛰어짐 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | Map_setEffScroll(op82)에서 SCROLL_FRAME을 0으로 초기화해야 함 | `Approved (ROP3-B30)` |
| S03-R4-04 (4차) | Objects_drawObject kind-1(sao) hold=0 1회 재생 완료 후 정지/클램프 누락으로 무한 루프 | Objects_drawObject kind-1(sao) hold 0에서 1회 재생 완료 후 정지/클램프가 없어 무한 루프가 됨 | hold 0 오버레이가 한 번 재생 후 멈추지 않아 반복됨 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | kind-1 hold 0는 1회 재생 후 정지/클램프해야 함 | `Approved (ROP3-B30)` |
| S03-R4-05 (4차) | Map_EffdrawMap(op20) 중 kind=5 파티클 hold=1 무시로 프레임당 2배속 진행 | Map_EffdrawMap(op20) 중 kind 5 파티클이 hold 1을 무시해 프레임당 두 배속으로 진행됨 | 파티클 hold 1이 무시되어 매 프레임 두 번 진행됨 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | op20에서 kind 5 파티클의 hold 1을 준수해야 함 | `Approved (ROP3-B30)` |
| S17-R4-01 (4차) | 크레딧 하단 그라데이션 80% 상한 및 게임오버 state-0 페이드 60%->0% 급단절 | 크레딧 하단 그라데이션이 80%에서 멈추고 게임오버 state-0 페이드가 60%에서 0%로 급단절됨 | 크레딧 그라데이션이 70부터 100까지 전 구간을 쓰지 않고 게임오버 페이드가 중간 값에서 끊김 | patched: ROP3-B30 보정 / strict-original: 원본 재현 | 크레딧 70부터 100 그라데이션과 게임오버 state-0 페이드를 연속으로 그려야 함 | `Approved (ROP3-B30)` |
| S07-R4-03 (4차) | MainMenu_drawSKTYesNo 선택 외곽선 색상 인자에 문자열 바이트 길이 전달 | MainMenu_drawSKTYesNo 선택 외곽선 색상 인자에 문자열 바이트 길이가 전달되어 검정으로 그려짐 | 외곽선 색상에 RGB 워드 대신 문자열 길이가 전달되어 선택 표시가 어두움 | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 선택 외곽선에 RGB 색상을 전달해야 함 | `Approved (ROP3-B31)` |
| S09-R4-01 (4차) | HF_DrawTextAnchorH2ForPanicR가 CTT/제어 코드 건너뛰기 전에 pen + w > width 줄바꿈 검사 수행 | HF_DrawTextAnchorH2ForPanicR가 CTT/제어 코드 건너뛰기 전에 pen + w > width 줄바꿈 검사를 수행해 줄바꿈이 어긋남 | 제어 코드가 먼저 제거되지 않아 폭 계산이 제어 코드를 포함해 줄바꿈이 잘못됨 | patched: ROP3-B31 보정 / strict-original: 원본 재현 | CTT/제어 코드를 먼저 건너뛰고 줄바꿈 검사를 해야 함 | `Approved (ROP3-B31)` |
| S09-R4-02 (4차) | HF_GetLineWidth/HF_GetWidth2가 제어 문자를 폭으로 합산하고 start 오프셋 누락 | HF_GetLineWidth/HF_GetWidth2가 제어 문자를 폭으로 합산하고 start 오프셋이 누락되어 폭이 어긋남 | 제어 문자가 폭에 포함되고 시작 오프셋이 빠져 텍스트 폭/중앙 정렬이 어긋남 | patched: ROP3-B31 보정 / strict-original: 원본 재현 | 제어 문자를 폭에서 빼고 start 오프셋을 적용해야 함 | `Approved (ROP3-B31)` |
| S09-R4-03 (4차) | mode-2 중앙 정렬 텍스트박스 세로 줄수 계산이 PanicR 200px 대신 일반 211px 사용 | mode-2 중앙 정렬 텍스트박스 세로 줄수 계산이 PanicR 200px 대신 일반 211px을 사용해 줄수가 어긋남 | 중앙 정렬 줄수 계산에 PanicR 기준 높이가 적용되지 않아 줄수가 잘못 계산됨 | patched: ROP3-B31 보정 / strict-original: 원본 재현 | mode-2 중앙 정렬에서 PanicR 200px 기준을 사용해야 함 | `Approved (ROP3-B31)` |
| S10-R4-01 (4차) | EventMgr_setSelect가 폭 0x1d를 이중 차감(135px)해 선택창 세로 중앙 어긋남 | EventMgr_setSelect가 폭 0x1d를 이중으로 차감해 135px가 되어 선택창 세로 중앙이 어긋남 | 선택창 폭 계산에서 동일한 값을 두 번 빼 선택창 높이가 잘못됨 | patched: ROP3-B31 보정 / strict-original: 원본 재현 | EventMgr_setSelect의 이중 0x1d 차감을 제거해야 함 | `Approved (ROP3-B31)` |
| S13-R4-01 (4차) | Analog Lock count==4 비선택 셀 탭 및 Digi/인트로 조기 반환 시 _iKeyCode 래치 고착 | Analog Lock count 4 비선택 셀 탭과 Digi/인트로 조기 반환 시 _iKeyCode 래치가 고착됨 | 조기 반환 경로에서 키 래치가 해제되지 않아 이후 키 입력이 막힘 | patched: ROP3-B32 보정 / strict-original: 원본 재현 | Analog/Digi/인트로 조기 반환 시 _iKeyCode 래치를 해제해야 함 | `Approved (ROP3-B32)` |
| S13-R4-02 (4차) | Grasp 미니게임 swapStage === 1 프레임에 고른 타일이 s.held = -1로 지워짐 | Grasp 미니게임 swapStage 1 프레임에 고른 타일이 s.held -1로 지워짐 | swapStage 1 프레임에서 held가 비워져 고른 타일이 사라짐 | patched: ROP3-B32 보정 / strict-original: 원본 재현 | Grasp held는 swapStage 2에서만 비워야 함 | `Approved (ROP3-B32)` |
| P3-01 | 4층 제어실의 스프린터 보너스 | 10분 중 44초 이상 남으면 보너스를 준다 | 미션 설명과 노멀 엔딩 힌트는 5분 이내를 요구한다 | 두 정답 경로 모두 같은 조건을 쓴다 | 남은 시간 300초 이상일 때만 지급한다 | `Approved (ROP3-B33)` |
| P3-02 | 친화력 미션의 대상 | 0번 인물의 관계도만 확인한다 | 설명에는 아무 인물이나 관계도 5를 달성하면 된다고 적혀 있다 | 4번이 4에서 6으로 올라도 해금되지 않았다 | 다섯 명 중 한 명이라도 5 이상이면 미션 11을 해금한다 | `Approved (ROP3-B34)` |
| P3-03 | 철의 세례 제목 | 이 장면에만 ‘배드엔딩5’라고 표시한다 | 수집 ID는 7이고 컬렉션의 여덟 번째 엔딩이다 | 장면 21의 원문을 그대로 출력했다 | 제목에 붙은 5만 지운다 | `Approved (ROP3-B35)` |

## 항목별 위치

### P3L3-01 인게임 진입 전 콜드 상태에서 TimeLine_OnMsgOpen 진입 시 _bInGame 검사 없이 GameFrame_PlaytimePause(1)이 호출되어 플레이타임이 99:59:59로 고정되고 미션 9·랭킹 기록·컬렉션 달성률이 오염됨

- 원본 위치: `TimeLine_OnMsgOpen` @0x54ef4, `GameFrame_PlaytimePause` @0x4fc94, `GameFrame_PlaytimeStart` @0x4fd30, `GameFrame_PlaytimeForRank` @0x4f7c4, `GameData_saveKGameData` @0x4e714, `MissionMenu_OnMsgOpen` @0x87998
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:36355`에서 이관) (`ORIGINAL-BUG P3-P3L3-01` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OpenLeaf 내 `else if (kind === 'timeline')` 분기(25445-25449행)에서 `!rop3GameStarted`일 때 `rop3PlayClock.runMs`에 현재 시각을 넣어 `playtimePauseRoP3(rop3PlayClock, g, 1)`을 호출하는 ORIGINAL-BUG P3-P3L3-01 블록을 제거한다.
- 상태: Approved (ROP3-B01) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S01-13 대사 속도 테이블이 3바이트뿐인데 범위 검사 없이 인덱싱해 속도 254에서 인접 데이터를 읽음

- 원본 위치: `EventMgr_setCurLineLength` @0x48290, `TALK_SPEED` @0xa805c
- 포트 재현 지점: `src/packs/rop3/render/textbox.js:409` (`ORIGINAL-BUG P3-S01-13` 표시)
- 보정 방법: src/packs/rop3/render/textbox.js setCurLineLength에서 ROP3_TALK_SPEED[tb.speed] ?? 0 대신 tb.speed를 0..2로 클램프합니다.
- 상태: keep-native (2026-11-25 행동-전용 기준 원본 유지)

### S01-V02 (2차) 콜드 컨티뉴 시 첫 화자 0의 이름표가 반대쪽에 표시됨

- 원본 위치: `EventMgr_initGlobal` @0x4c4d8, `EventMgr_setPrintPDir` @0x416fc, `EventMgr_drawTextFrame` @0x47444
- 포트 재현 지점: `src/packs/rop3/host/boot.js:2305` (`ORIGINAL-BUG P3-S01-R2-V02` 표시)
- 보정 방법: src/packs/rop3/host/boot.js에서 dialogueBox.pdir의 초기값을 { last: -1, side: 0 }으로 변경합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-01 (2차) 미니게임 로더 동작 중 앱 숨김 시 재개할 때 경과 플레이타임이 누락됨

- 원본 위치: `MiniGame_LoadMiniGame` @0x7d068, `MainFrame_HideNotify` @0x6e5f4, `GameFrame_PlaytimePause` @0x4fc94
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39245`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:39352`에서 이관) (`ORIGINAL-BUG P3-S02-R2-01` 표시)
- 보정 방법: rop3OnAppHide 및 rop3OnAppShow의 rop3Mini.loading 분기에서 hideTail과 hiddenGap을 rop3PlayClock에 누적하지 않고 무시하도록 수정합니다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-02 (2차) 도달 가능한 손상된 속도 제어 문자가 원래 CP949 바이트 대신 유니코드 코드 포인트를 읽음

- 원본 위치: `HF_DrawTextOutlineH2ForPanicR` @0x64850, `HF_DrawTextAnchorH2ForPanicR` @0x6631c
- 포트 재현 지점: `src/packs/rop3/render/textbox.js:314` (`ORIGINAL-BUG P3-S02-R2-02` 표시)
- 보정 방법: textbox.js의 rop3DrawWalk에서 비ASCII 문자의 경우 CP949 리드 바이트 대신 유효 범위를 검사하도록 수정합니다.
- 상태: keep-native (2026-11-25 행동-전용 기준 원본 유지)

### S02-05 이벤트가 화면을 소유한 동안 앱을 백그라운드로 보내도 선택 타이머와 플레이타임이 계속 흐른다

- 원본 위치: `EventMgr_OnMsgEvent` @0x41f54, `MainFrame_GameHideNotifySM` @0x6e568, `MainFrame_GameShowNotifySM` @0x6e534, `MainFrame_HideNotify` @0x6e5f4, `EventMgr_HideNotify` @0x42958, `EventMgr_drawSTimer` @0x48d64
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39282`에서 이관) (`ORIGINAL-BUG P3-S02-05` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OnAppHide에서 eventOwner 분기와 ORIGINAL-BUG 주석을 지우고 항상 playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1)을 호출하며, rop3OnAppShow에서는 eventOwner 분기를 지우고 항상 rop3PumpLastTs = 0 과 playtimePauseRoP3(rop3PlayClock, rop3.session.game, 0)을 실행하면 된다. 그러면 선택 STimer와 플레이타임 모두 숨겨진 구간을 세지 않는다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S02-V02 (2차) scene23 8번 핫스팟을 20회 조사하면 원래 카운트다운 타이머가 영구 정지됨

- 원본 위치: `GameFrame_TimerTimePlus` @0x51d2c, `GameFrame_drawTimer` @0x5129c
- 포트 재현 지점: `src/packs/rop3/core/vm.js:2423` (`ORIGINAL-BUG P3-S02-R2-V02` 표시)
- 보정 방법: vm-rop3.js case 32에서 c.limitMs <= 0일 때 만료 처리를 실행하도록 수정합니다.
- 상태: Approved (ROP3-B14) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-01 오브젝트 모션 리셋이 배치 순번 슬롯을 지워 그 배치가 그리는 리소스 슬롯과 어긋남

- 원본 위치: `Objects_setMotion` @0x83694, `Objects_setMotion` @0x83764, `Objects_drawObject` @0x83ce8
- 포트 재현 지점: `src/packs/rop3/core/vm.js:1512`, `src/packs/rop3/core/vm.js:1524`, `src/packs/rop3/render/room.js:216` (`ORIGINAL-BUG P3-S03-01` 표시)
- 보정 방법: src/packs/rop3/core/vm.js _objSetMotion3에서 pool.cells[index] 대신 리소스 ID로 해석한 슬롯을 지웁니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-04 sTone 양수 클램프가 pTone의 스텝 바이트를 검사해 종료 프레임이 목표를 넘어감

- 원본 위치: `EventMgr_procEvt` @0x41270, `EventMgr_procEvt` @0x41290
- 포트 재현 지점: `src/packs/rop3/core/event-effects.js:203` (`ORIGINAL-BUG P3-S03-04` 표시)
- 보정 방법: src/packs/rop3/core/event-effects.js의 s8(fx.r8(EVTFX.P_STEP))를 sTone 스텝 접근자로 바꿉니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-01 (2차) HUD 탭 시 공유 터치/stu act 슬롯 대신 키보드 래치로 직접 진입하여 좌표-동작 불일치 발생

- 원본 위치: `MainFrame_PointPress` @0x6e464, `MainFrame_setTouchPoint` @0x6e0f4, `GameFrame_checkTouchPoint` @0x4f808, `stuOnEvent` @0x8fc5c
- 포트 재현 지점: `src/packs/rop3/index.js:1471` (`ORIGINAL-BUG P3-S05-R2-01` 표시)
- 보정 방법: createRoP3HudAdapter.tap에서 hudKey 호출 시 좌표 동기화 정책을 정비합니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-04 (2차) 카메라 재배치 시 내부 커서 위치에 이전 방 가장자리(edge) 동작이 잔류

- 원본 위치: `Cursor_moveCenter` @0x361ec, `Cursor_checkObject` @0x354c8, `Map_procCamera` @0x766f0, `Cursor_doingOkKey` @0x35d5c
- 포트 재현 지점: `src/packs/rop3/core/world.js:1362` (`ORIGINAL-BUG P3-S05-R2-04` 표시)
- 보정 방법: src/packs/rop3/core/world.js의 cursorMoveCenter에서 cursorCheckObject 호출 전 cursorCheckMapEdge(w)를 추가합니다.
- 상태: Approved (ROP3-B21) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-07 (2차) 메뉴 종료 후 첫 방 프레임에서 열린 문 확인 동작이 취소되고 OK가 무장 상태로 남음

- 원본 위치: `GameMenu_Close` @0x5671c, `GameFrame_SetElementFunc` @0x503a8, `GameFrame_Process` @0x51e64, `Cursor_checkObject` @0x354c8, `Cursor_pressOkKey` @0x35afc
- 포트 재현 지점: `src/packs/rop3/core/vm.js:4457` (`ORIGINAL-BUG P3-S05-R2-07` 표시)
- 보정 방법: src/packs/rop3/core/vm.js의 _parFirstDrawReset 호출 시점을 _world3KeyProc 이전으로 옮기거나 cursorCheckObject에서 armed 모션을 보존합니다.
- 상태: Approved (ROP3-B13) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-10 포인트 프레스가 매번 stu act 코드를 덮어쓰지만 좌표 설정은 X>0만 거부해 act와 좌표가 어긋남

- 원본 위치: `MainFrame_PointPress` @0x6e464, `stuOnEvent` @0x6e498, `stuOnEvent` @0x8fda4
- 포트 재현 지점: `src/packs/rop3/core/vm.js:1054` (`ORIGINAL-BUG P3-S05-10` 표시)
- 보정 방법: src/packs/rop3/core/vm.js world3Touch에서 setTouchPoint 거부 시 stuOnEvent act 기록을 되돌립니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-18 새 텍스트박스가 첫 측정 전까지 이전 페이지 길이를 그대로 사용한다

- 원본 위치: `EventMgr_initTextBox` @0x48b8c, `EventMgr_setTextBox` @0x41c70, `EventMgr_keyPressedInTextBox` @0x48c0c
- 포트 재현 지점: `src/packs/rop3/host/boot.js:2464` (`ORIGINAL-BUG P3-S05-18` 표시)
- 보정 방법: boot.js에서 `if (dialogueBox.tb) dialogueBox.tb.pageLen = evtClock.stalePageLen \| 0;` 줄을 지우고 completeDialogueReveal()에 `if (tb.pageLen === 0) rop3TextBoxTick(tb);`를 되살리면 새 페이지를 즉시 측정하는 교정 동작이 된다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-V02 (2차) 방 가장자리에서 거부된 인벤토리 키가 타이머를 1 게스트 인터벌 동안 일시정지

- 원본 위치: `GameFrame_KeyProc` @0x51104, `QuickMenu_OnMsgOpen` @0x89dbc, `GameFrame_Process` @0x51e64, `EventMgr_setParam1` @0x45b7c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:33879`에서 이관), `src/packs/rop3/core/vm.js:1198` (`ORIGINAL-BUG P3-S05-R2-V02` 표시)
- 보정 방법: src/packs/rop3/core/vm.js의 _world3KeyProc에서 key === 0x33일 때의 pauseRoP3Timers 호출을 QuickMenu가 실제로 열렸을 때로 한정합니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-06 상위 ID 분해 경로가 bag[-1]을 읽고 마지막 안내 꼬리가 무조건 bag[count-1]을 다시 무장함

- 원본 위치: `QuickMenu_KeyPressed` @0x89b18, `QuickMenu_KeyPressed` @0x89b54
- 포트 재현 지점: `src/packs/rop3/render/quickmenu.js:141` (`ORIGINAL-BUG P3-S06-06` 표시)
- 보정 방법: src/packs/rop3/render/quickmenu.js의 고-ID 분해 분기에서 bag[count-1] 재무장을 인덱스 검사 뒤로 옮깁니다.
- 상태: Approved (ROP3-B15) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-10 (2차) 타임라인에서 Process 래치 실행 전 짧은 키 입력이 해제되면 동작이 취소되는 원작 버그

- 원본 위치: `TimeLine_KeyPressed` @0x54180, `TimeLine_KeyReleased` @0x53f2c, `TimeLine_KeyProc` @0x59f6c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31838`에서 이관), `src/packs/rop3/render/notebook.js:1163`, `src/packs/rop3/render/notebook.js:1267` (`ORIGINAL-BUG P3-S06-R2-10` 표시)
- 보정 방법: nbTimeLineKey 호출 시 defer: false로 실행하여 KeyPressed 단계에서 좌/우 이동, 탭 전환, 닫기를 즉시 처리하도록 되돌린다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-14 퍼즐 타이머가 0을 지나면 분/초가 음수로 남아 음수 크롭으로 그려짐

- 원본 위치: `GameFrame_drawTimer` @0x5159c, `GameFrame_drawTimer` @0x5165c, `__aeabi_ldivmod` @0x9ccc8
- 포트 재현 지점: `src/packs/rop3/render/timerhud.js:94` (`ORIGINAL-BUG P3-S06-14` 표시)
- 보정 방법: src/packs/rop3/render/timerhud.js rop3ClockDigits에서 음수 분/초를 0으로 클램프합니다.
- 상태: Approved (ROP3-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-19 수동 저장 안내창이 CLR에 모달이 아니어서 닫으면 저장이 조용히 취소됨

- 원본 위치: `SysMenu_KeyPressed` @0x59760, `SysMenu_OnMsgOpen` @0x555e8
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39065`에서 이관), `src/packs/rop3/ui/quicksave.js:117` (`ORIGINAL-BUG P3-S06-19` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 manualSys && CLR 분기에서 savePopup.deferred = true와 rop3CloseLeaf를 제거하고 CLR을 소비하며, sysMenuOpen의 상태 초기화도 유지합니다.
- 상태: Approved (ROP3-B04) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-21 타임라인 페이지 시작 계산이 시간 인덱스 대신 캐릭터 인덱스를 비교해 30/31번 항목에서 28/29가 시작됨

- 원본 위치: `TimeLine_timeSetCurPage` @0x53f74
- 포트 재현 지점: `src/packs/rop3/render/notebook.js:1112` (`ORIGINAL-BUG P3-S06-21` 표시)
- 보정 방법: src/packs/rop3/render/notebook.js nbTimeTimeSetCurPage에서 st.charCurIdx <= 0x1b를 st.timeCurIdx <= 0x1b로 바꿉니다.
- 상태: Approved (ROP3-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-22 미션 팝업 베이스 알파가 두 번 변환되어 선 밝기가 잘못 나옴

- 원본 위치: `MissionData_drawBase` @0x346ac, `DM_FillRectAlphaRGB` @0x39260
- 포트 재현 지점: `src/packs/rop3/render/missionpop.js:49` (`ORIGINAL-BUG P3-S06-22` 표시)
- 보정 방법: src/packs/rop3/render/missionpop.js에서 rop3Change255Alpha 결과를 다시 퍼센트로 취급하지 않고 그대로 채널 값으로 사용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S06-26 가방/미니맵을 연 채 앱을 백그라운드로 보내도 플레이타임이 멈추지 않는다

- 원본 위치: `QuickMenu_OnMsgOpen` @0x89dbc, `MiniMap_OnMsgOpen` @0x86e04, `MainFrame_GameHideNotifySM` @0x6e568, `GameFrame_PlaytimePause` @0x4fc94
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39283`에서 이관) (`ORIGINAL-BUG P3-S06-26` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3OnAppHide에서 가방/미니맵을 제외하는 hideOwner 조건과 rop3OnAppShow의 숨김 구간 가산을 제거하고 항상 playtimePauseRoP3(...,1)을 호출하면 된다. 현재는 원본의 오디오 전용 콜백을 재현한다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-16 선택된 예/아니오 텍스트 외곽선 색상으로 문자열 바이트 길이를 사용하는 문제

- 원본 위치: `MainMenu_drawYesNo` @0x6e79c
- 포트 재현 지점: `src/packs/rop3/render/frontmenu.js:606` (`ORIGINAL-BUG P3-S07-16` 표시)
- 보정 방법: frontmenu.js의 rop3EucKrLength 호출을 명시적 외곽선 색상 값으로 변경합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-19 타이틀 환경설정 단축키(OptMainMenu '1'/'3')로 진입한 인게임 전 시스템 메뉴의 저장하기(행 1)가 기존 세이브 데이터를 덮어씀

- 원본 위치: `OptMainMenu_KeyPressed` @0x59da0, `GameMenu_LeftRight` @0x56318, `TimeLine_OnMsgOpen` @0x54ef4, `GameFrame_PlaytimePause` @0x4fc94, `SysMenu_select` @0x56774, `SysMenu_ProcessSave` @0x531e8, `GameData_saveType` @0x4f144, `StartMenu_initVal` @0x8eed8, `CashMain_OnMsgOpen` @0x6fbe4
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:30741`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:30781`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:30794`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:30802`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:30875`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32409`에서 이관) (`ORIGINAL-BUG P3-S07-19` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3SysActivate 내 `if (row?.action === 'save')` 분기(25647행 부근)에서 `requestRoP3QuickSave({ mode: 0 })` 호출 전에 `if (!rop3GameStarted) return 'sys:save';` 가드를 추가하거나(또는 requestRoP3QuickSave 내부 isNoSave 조건을 `() => !rop3GameStarted \|\| Boolean(rop3.session?.game?.isNoSave)`로 변경해 0x14 저장 불가 팝업을 띄움), 근본 원인을 함께 막으려면 타이틀 옵션의 OptMainMenu '1'/'3' 처리에서도 `!rop3GameStarted`일 때 GameMenu_LeftRight 진입을 차단한다.
- 상태: Approved (ROP3-B02) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-22 컬렉션 캐릭터 4번 프로필에서 영구 수집 스위치가 아닌 현재 회차 스위치를 참조하는 문제

- 원본 위치: `CharMenu_loadSprite` @0x33350
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:32286`에서 이관) (`ORIGINAL-BUG P3-S07-22` 표시)
- 보정 방법: app.js의 rop3CollCharSprite에서 getSwitchCharRop3 대신 rop3CollListUp(10)을 사용하도록 변경합니다.
- 상태: Approved (ROP3-B20) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-24 게임데이터 관리 메뉴에서 복귀 시 메인 메뉴 BGM이 재생되지 않는 문제

- 원본 위치: `NetMenu_SetElementFunc` @0x80d10, `MainMenu_OnMsgOpen` @0x712e0
- 포트 재현 지점: `src/packs/rop3/index.js:1023` (`ORIGINAL-BUG P3-S07-24` 표시)
- 보정 방법: ui/rop3/index.js returnToMainMenu의 silent:true 옵션을 제거하거나 BGM 재생을 트리거합니다.
- 상태: Approved (ROP3-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R2-09 콜드 부팅 옵션 탭 바로가기 시 로드되지 않은 키워드 데이터 접근 오류

- 원본 위치: `GameMenu_LeftRight` @0x56318, `KeywordMenu_OnMsgOpen` @0x6c94c, `CSV_getByte` @0x6a6b8
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:30641`에서 이관) (`ORIGINAL-BUG P3-S07-R2-09` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3PreGameSelectTab에서 tab === 1일 때 예외를 발생시키지 않고 CollMain_loadRes / rop3OpenCollection을 통해 리소스를 정상 로드하도록 변경.
- 상태: Approved (ROP3-B03) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R2-12 타이틀 메뉴의 시스템 수동 저장 알림이 비모달 키 라우팅 및 렌더 후 터치 해제를 따르지 않음

- 원본 위치: `SysMenu_KeyPressed` @0x59600, `SysMenu_Render` @0x5700c, `SysMenu_OnMsgOpen` @0x555cc, `SysMenu_checkTouchPoint` @0x55cf8
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:32773`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32784`에서 이관) (`ORIGINAL-BUG P3-S07-R2-12` 표시)
- 보정 방법: 타이틀 사이드 시스템 메뉴 키 및 터치 처리 시 원본의 SysMenu_KeyPressed 및 checkTouchPoint 순서를 따르도록 유지합니다.
- 상태: Approved (ROP3-B04) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R2-13 타이틀 사이드 타임라인, 시스템, 종료 메뉴가 메인 메뉴의 잔류 터치 뱅크(td/T_D_MM)를 그대로 사용함

- 원본 위치: `MainMenu_loadRes` @0x711dc, `TimeLine_OnMsgOpen` @0x54ef4, `SysMenu_OnMsgOpen` @0x555cc, `QuitGame_OnMsgOpen` @0x526e8
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:30180`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:31886`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32001`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:36131`에서 이관) (`ORIGINAL-BUG P3-S07-R2-13` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3LeafBankAct, rop3NbTap, rop3SysSubLeafTap에서 !rop3GameStarted일 때 td/T_D_MM 대신 td/T_D_GM을 읽도록 변경합니다.
- 상태: Approved (ROP3-B08) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-09 효과음 OFF를 저장해도 스크립트 효과음이 계속 재생된다

- 원본 위치: `SM_SetPlayEff` @0x8a0bc, `SM_PlayEff` @0x8a4b8, `PlayLoadedEffect` @0x8a43c
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:533` (`ORIGINAL-BUG P3-S08-09` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js의 opcode 92 분기에서 sfxEnabled가 false일 때 intents.push를 건너뛰면 된다.
- 상태: Approved (ROP3-B05) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-10 기타효과 OFF가 커서 클릭 파티클에는 적용되지 않는다

- 원본 위치: `Cursor_pressOkKey` @0x35afc, `Map_drawMap` @0x751f4
- 포트 재현 지점: `src/packs/rop3/core/vm.js:4030`, `src/packs/rop3/core/world.js:1192` (`ORIGINAL-BUG P3-S08-10` 표시)
- 보정 방법: src/packs/rop3/core/world.js의 cursorPressOkKey에서 w.env.particle 호출을 옵션 5 검사 뒤로 옮기고, src/packs/rop3/core/vm.js의 _world3DrawMapInner에서 particles 값에도 같은 게이트를 적용하면 된다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-15 메인메뉴 Help/Options에서 앱을 숨겼다 돌아오면 배경음이 다시 시작되지 않는다

- 원본 위치: `MainFrame_HideNotify` @0x6e5f4, `MainFrame_GameShowNotifySM` @0x6e534, `AudioBridge.stopMusic / resumeMusic (classes.dex)` @0x3bf1c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39404`에서 이관), `src/packs/rop3/core/audio-policy.js:865` (`ORIGINAL-BUG P3-S08-15` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OnAppShow에서 resume({ replayBgm: rop3GameStarted }) 대신 resume({ replayBgm: true })로 항상 재생하게 바꾸면 된다.
- 상태: Approved (ROP3-B22) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S08-V02 (2차) 환경설정 게임 데이터 관리 소개 화면(NetMenu 상태 30)에서 숫자 5 입력이 무시되는 원작 버그

- 원본 위치: `OptMainMenu_select` @0x556d0, `NetMenu_KeyPressed` @0x82e1c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39016`에서 이관) (`ORIGINAL-BUG P3-S08-R2-V02` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3Shell.front 키 처리에서 key === '5'를 0x35로 특수 매핑하지 않고 generic OK(-5)로 처리하거나, src/packs/rop3/render/netmenu.js의 case 30에서 key === 0x35 조건을 허용하도록 변경합니다.
- 상태: Approved (ROP3-B18) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-05 (2차) 특수 엔딩 문자열에서 제어 바이트 대신 유니코드 문자를 소비하여 발생하는 텍스트 속도 오염

- 원본 위치: `HF_DrawTextAnchorH2ForPanicR` @0x6631c, `EventMgr_setTextSpeed` @0x41818, `EventMgr_setCurLineLength` @0x48288
- 포트 재현 지점: `src/packs/rop3/render/textbox.js:313` (`ORIGINAL-BUG P3-S09-R2-05` 표시)
- 보정 방법: src/packs/rop3/render/textbox.js의 rop3DrawWalk에서 c === SPEED 조건 시 후속 문자가 유효한 제어 피연산자일 때만 소비하도록 수정합니다.
- 상태: keep-native (2026-11-25 행동-전용 기준 원본 유지)

### S09-07 HF_SetAlpha가 퍼센트가 아닌 원시 바이트를 저장해 HUD/미션 텍스트 페이드가 훨씬 어둡게 나옴

- 원본 위치: `HF_SetAlpha` @0x63f3c, `HF_SetAlpha` @0x63f60, `HF_DrawPixel` @0x63f78, `GameFrame_drawTitle` @0x4fb44
- 포트 재현 지점: `src/packs/rop3/render/hud.js:243`, `src/packs/rop3/render/hud.js:709`, `src/packs/rop3/render/missionpop.js:59`, `src/packs/rop3/render/missionpop.js:100` (`ORIGINAL-BUG P3-S09-07` 표시)
- 보정 방법: src/packs/rop3/render/hud.js와 missionpop.js의 alpha255 계산에서 원시 바이트 대신 Math.round(pct*255/100)를 사용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-08 CP949 범위 밖 글자(a6 69)가 범위 밖 글리프를 읽어 깨진 글자로 그려짐

- 원본 위치: `HF_DrawTextAnchorH2ForPanicR` @0x669d4, `HF_DrawTextAnchorH2ForPanicR` @0x66a0c, `SP_loadSprite` @0x8b470, `SP_freeSprite` @0x8b340
- 포트 재현 지점: `src/packs/rop3/host/boot.js:3135`, `src/packs/rop3/render/faces.js:69`, `src/packs/rop3/render/faces.js:85`, `src/packs/rop3/render/textbox.js:581`, `src/packs/rop3/render/textbox.js:606` (`ORIGINAL-BUG P3-S09-08` 표시)
- 보정 방법: src/packs/rop3/render/textbox.js의 ROP3_OOB_GLYPH 분기를 제거하고 rop3FaceOobWord 대신 공용 폰트의 미지원 글리프 경로를 사용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-11 예/아니오 선택 버튼의 외곽선 색이 라벨 바이트 길이로 넘어가 검게 그려짐

- 원본 위치: `MainMenu_drawYesNo` @0x6e82c, `Text_getTextSize` @0x8f448, `HF_DrawTextOutline` @0x662dc
- 포트 재현 지점: `src/packs/rop3/render/startconfirm.js:86`, `src/packs/rop3/index.js:188` (`ORIGINAL-BUG P3-S09-11` 표시)
- 보정 방법: src/packs/rop3/render/startconfirm.js의 outline 계산에서 라벨 길이 대신 의도된 색 상수를 사용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-15 미니게임 팝업의 오른쪽 화살표가 화면 밖(x=328)에 그려짐

- 원본 위치: `MiniGame_DrawPopUp` @0x7b148, `MiniGame_DrawPopUp` @0x7b150
- 포트 재현 지점: `src/packs/rop3/core/minigames/native.js:930` (`ORIGINAL-BUG P3-S09-15` 표시)
- 보정 방법: src/packs/rop3/core/minigames/native.js의 팝업 화살표 x 계산을 LCD 폭 대신 CX+0x58로 바꿉니다.
- 상태: Approved (ROP3-B16) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-05 선택지 프롬프트 첫 틱 이전 확인 시 이전 대화의 +0x9c 캐시 길이 복사 버그

- 원본 위치: `EventMgr_initTextBox` @0x48b8c, `EventMgr_setTextBox` @0x41c70, `EventMgr_setCurLineLength` @0x4823c, `EventMgr_keyPressedInTextBox` @0x48c0c, `EventMgr_setSelectOkKey` @0x48cdc
- 포트 재현 지점: `src/packs/rop3/host/boot.js:2462`, `src/packs/rop3/render/textbox.js:386` (`ORIGINAL-BUG S10-05` 표시)
- 보정 방법: rop3OpenTextBox에서 stalePageLen 대신 새 문자열의 첫 행 길이를 즉시 측정하여 pageLen에 대입하거나, completeDialogueReveal에서 미측정 상자에 대해 setCurLineLength를 호출하도록 수정합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-13 (2차) 참조 메뉴 페이지 줄 수 계산 시 파스칼 문자열 범위를 1바이트 초과하여 읽음

- 원본 위치: `MenuFrame_initPageText` @0x781ac, `HF_GetLineCount` @0x63250
- 포트 재현 지점: `src/packs/rop3/render/notebook.js:1896` (`ORIGINAL-BUG P3-S10-R2-13` 표시)
- 보정 방법: src/packs/rop3/render/notebook.js의 rop3NativeWrap에서 rop3HfLineCountBytes(buf, len + 1, width) 대신 rop3HfLineCountBytes(buf, len, width)를 전달하고 rop3CatalogTextBytes의 next 캡처를 제거합니다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-02 (2차) 타임라인 오버스크롤 셀 선택 시 경계 밖의 메뉴 용지 모션 바이트를 읽어 설명 13을 표시하는 문제

- 원본 위치: `TimeLine_timeSetCurPage` @0x53f74, `TimeLine_checkTouchPoint` @0x55fa4, `TimeLine_drawTimeLine` @0x54214
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31586`에서 이관), `src/packs/rop3/render/notebook.js:1409` (`ORIGINAL-BUG P3-S12-R2-02` 표시)
- 보정 방법: st.charMenu.cur * 33 + st.timeMenu.cur가 132 이상일 경우 설명을 표시하지 않도록 가드 추가.
- 상태: Approved (ROP3-B10) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-06 키보드로 페이지를 넘겨도 캐릭터 터치 페이지가 그대로 남음

- 원본 위치: `CharMenu_OnMsgOpen` @0x34064, `CharMenu_OnMsgOpen` @0x34110
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31623`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32976`에서 이관) (`ORIGINAL-BUG P3-S12-06` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 nb.charTouchPage/cs.charTouchPage를 키보드 페이지 이동 분기에서도 갱신합니다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-06 (2차) 키보드로 인물/키워드 목록 페이지를 넘겨도 터치 페이지가 그대로 남아 다음 탭의 터치 영역이 어긋나는 문제

- 원본 위치: `CharMenu_KeyPressed` @0x33e38, `CharMenu_OnMsgOpen` @0x34064, `KeywordDscMenu_checkTouchPoint` @0x6ab08
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31623`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32976`에서 이관) (`ORIGINAL-BUG P3-S12-06` 표시)
- 보정 방법: CharMenu_KeyPressed의 커서 이동 후와 KeywordDscMenu_KeyPressed의 img/imgclose 분기에서 키보드용 페이지 전환을 추가.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-07 (2차) 컬렉션 인물 목록 화면에서 앱 복귀 시 무조건 타이틀 BGM을 재시작하는 문제

- 원본 위치: `CharMenu_OnMsgOpen` @0x34064, `MainFrame_ShowNotifySM` @0x6e560
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39405`에서 이관), `src/packs/rop3/core/audio-policy.js:500` (`ORIGINAL-BUG P3-S12-R2-07` 표시)
- 보정 방법: CharMenu_OnMsgOpen 등록 시 ShowNotify 콜백을 MainFrame_GameShowNotifySM으로 교체하거나, app.js의 resume 호출 시 CharMenu 예외 처리를 제거하여 inGame 플래그만 따르도록 함.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-09 (2차) 노트북 탭 전환 시 입력 소유자 간에 공유되는 키 래치가 남아 새 소유자의 처리 규칙과 어긋나는 문제

- 원본 위치: `KeywordMenu_checkTouchPoint` @0x6c60c, `KeywordMenu_freeRes` @0x6aacc, `CharMenu_OnMsgOpen` @0x34064, `TimeLine_KeyProc` @0x59f6c, `KeywordMenu_KeyPressed` @0x6b958
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31713`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:39168`에서 이관) (`ORIGINAL-BUG P3-S12-R2-09` 표시)
- 보정 방법: GameMenu_select 또는 각 메뉴의 OnMsgOpen/freeRes 시점에 _iKeyCode를 NOKEY로 리셋하고, 포트의 rop3NbHold도 소유자 전환 시 null로 초기화.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-15 키보드 CLR/0으로 확대 그림을 닫아도 키워드 터치 페이지가 초기화되지 않음

- 원본 위치: `KeywordDscMenu_KeyPressed` @0x6ca9c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31832`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:33131`에서 이관) (`ORIGINAL-BUG P3-S12-15` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 nbKeywordDscKey 'imgclose' 분기에서 nb.kdsc/cs.kdsc의 터치 페이지를 함께 재설정합니다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-15 (2차) 키보드로 키워드 상세의 일러스트를 닫아도 터치 페이지가 남아 다음 탭이 엉뚱한 동작을 하는 문제

- 원본 위치: `KeywordDscMenu_KeyPressed` @0x6ca9c, `KeywordDscMenu_checkTouchPoint` @0x6ab08
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31832`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:33131`에서 이관) (`ORIGINAL-BUG P3-S12-15` 표시)
- 보정 방법: KeywordDscMenu_KeyPressed의 img/imgclose 결과에서 kdscTouchPage를 0xa/0xb(인게임), 0xb/0xc(게임 외부)로 갱신.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-V01 (2차) 게임 외부 타임라인 화면이 메인 메뉴 터치 뱅크(T_D_MM)를 참조하여 탭 시 인물 목록으로 이동하는 문제

- 원본 위치: `MainMenu_loadRes` @0x711dc, `GameMenu_select` @0x55c68, `TimeLine_OnMsgOpen` @0x54ef4, `TimeLine_checkTouchPoint` @0x55fa4
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31887`에서 이관) (`ORIGINAL-BUG P3-S12-R2-V01` 표시)
- 보정 방법: rop3NbTap에서 rop3Shell.menu 유무와 관계없이 td/T_D_GM을 일관되게 사용하거나, 게임 외부 진입 시 menu 객체를 정상 초기화.
- 상태: Approved (ROP3-B08) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-01 미니게임 게이지가 정확히 100에 도달해도 판정 없이 반환되어 한 번 더 눌러야 함

- 원본 위치: `MiniGame_Press_gagePlus` @0x7b684
- 포트 재현 지점: `src/packs/rop3/core/minigames/native.js:387` (`ORIGINAL-BUG P3-S13-01` 표시)
- 보정 방법: src/packs/rop3/core/minigames/native.js gagePlus의 v===100 분기에서 성공 플래그를 세웁니다.
- 상태: Approved (ROP3-B11) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-07 미니게임 팝업이 떠 있는 동안 앱을 숨겼다 돌아오면 챕터/R 타이머가 팝업 뒤에서 다시 흐른다

- 원본 위치: `GameFrame_ShowNotify` @0x50154, `GameFrame_TimerPause` @0x500dc, `GameFrame_RTimerPause` @0x4fde4, `MiniGame_SetPop` @0x7b268, `MiniGame_Render` @0x7dd98, `MiniGame_ExitMiniGame` @0x7d538
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:37202`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:39393`에서 이관) (`ORIGINAL-BUG P3-S13-07` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OnAppShow에서 `if (rop3GameStarted && rop3Mini && rop3Mini.loading !== true && rop3Mini.state?.done !== true) { rop3.session.pauseRoP3Timers(false); }` 블록(29283)을 지우고, 팝업이 PLAY로 돌아가는 시점(rop3MiniStep의 intro→play 전이)에만 pauseRoP3Timers(false)를 호출한다. rop3GameSlice의 팝업 은행 `try { rop3.session.bankRoP3Timers(sliceWallMs); }`(28090)도 지우면 팝업 동안 타이머가 다시 멈춘 상태로 남는다. ShowNotify의 start 재설정과 ExitMiniGame의 청구/정지(27333)는 그대로 두어야 팝업을 닫은 뒤의 구간이 원본과 같다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S14-01 (2차) 유휴 프레임이 Release 터치 업 래치를 유지한다

- 원본 위치: `MiniGame_Process` @0x7dd70, `MiniGame_checkTouchPoint` @0x7d0f0, `MainFrame_isTouchState` @0x6e198, `MainFrame_setTouchReleaseTime` @0x6e32c, `MainFrame_initTouchPoint` @0x6e1d8
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:35138`에서 이관) (`ORIGINAL-BUG P3-S14-R2-01` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3MiniStep의 tick 분기에서 consumeTouch 조건 없이 touchPointX와 touchReleaseX를 매 프레임 -1로 되돌린다.
- 상태: Approved (ROP3-B12) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-01 (2차) 수동 저장 안내가 떠 있어도 현재 메뉴의 키 입력이 그대로 동작한다

- 원본 위치: `SysMenu_KeyPressed` @0x59600, `SysMenu_select` @0x5674c, `GameMenu_LeftRight` @0x56318, `CharMenu_KeyPressed` @0x33e38, `HelpMenu_OnMsgOpen` @0x52cdc
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:32774`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32791`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:38832`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:39006`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:39072`에서 이관) (`ORIGINAL-BUG P3-S15-R2-01` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) 키다운의 manualOwner 분기(saveState === 0 && menu)를 없애고 팝업이 있으면 rop3Host.saves.handleKey만 호출한다. rop3PreGameSysKey의 1/3·OK 분기와 rop3PreGameSysTap의 완료 탭(rop3SysActivate)도 handleKey('OK')만 타게 바꾸면 국소 수정으로 끝난다.
- 상태: Approved (ROP3-B04) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-02 (2차) 엔딩 저장 안내와 타이틀 구간의 시간이 이후 저장의 플레이 시간에 섞인다

- 원본 위치: `QuickSave_OnMsgOpen` @0x530cc, `QuickSave_Render` @0x532c8, `EventMgr_Render` @0x4bfe4, `GameFrame_PlaytimePause` @0x4fc94, `LoadFrame_Process` @0x6d8cc, `TimeLine_OnMsgOpen` @0x54ef4
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:35646`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:36378`에서 이관) (`ORIGINAL-BUG P3-S15-R2-02` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3PlaytimeSlice의 scriptedRunning 예외를 없애 팝업이 떠 있으면 시계를 멈춘다. 아웃게임 early-return에서 paused===0인 시계의 playtimeAdvanceRoP3 누적을 빼고, rop3ReturnToMainMenu에서 playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1)를 호출하면 타이틀 구간이 저장 시간에 들어가지 않는다.
- 상태: Approved (ROP3-B17) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-05 (2차) 타이틀에서 연 시스템 화면이 타이틀 터치 뱅크를 그대로 사용한다

- 원본 위치: `MainMenu_loadRes` @0x711dc, `SysMenu_OnMsgOpen` @0x555cc, `SysMenu_checkTouchPoint` @0x55cf8, `GameMenu_LeftRight` @0x56318
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:32824`에서 이관) (`ORIGINAL-BUG P3-S15-R2-05` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3PreGameSysTap에서 rop3LeafBankAct('sys', lx, ly, 'td/T_D_MM')를 rop3LeafBankAct('sys', lx, ly)로 되돌리거나, rop3OpenLeaf('sys')의 아웃게임 분기에서 td/T_D_GM을 적재하도록 바꾸면 된다. 현재의 T_D_MM 선택 한 줄만 바꾸면 국소 수정이다.
- 상태: Approved (ROP3-B08) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-08 옵션 상단 탭 터치로 탭을 바꾸면 변경한 설정이 저장되지 않음

- 원본 위치: `OptMainMenu_checkTouchPoint` @0x55f04, `OptMainMenu_checkTouchPoint` @0x55f90, `GameMenu_select` @0x55c68
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:30986`에서 이관), `src/packs/rop3/render/optmenu.js:281` (`ORIGINAL-BUG P3-S15-08` 표시)
- 보정 방법: src/packs/rop3/render/optmenu.js의 top-tab 터치 분기와 `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3LeafSelectTab(GameMenu_select) 진입부에서 outMenu 저장 경로를 호출한 뒤 탭을 바꾸도록 합니다.
- 상태: Approved (ROP3-B07) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-V02 저장 실패(-1101)에도 저장완료 안내가 뜨고 상태가 완료로 넘어감

- 원본 위치: `SysMenu_ProcessSave` @0x531e8, `MX_sdSaveData` @0x2f470, `MX_sdSaveData` @0x2f47c
- 포트 재현 지점: `src/packs/rop3/ui/quicksave.js:271`, `src/packs/rop3/ui/saves.js:283` (`ORIGINAL-BUG P3-S15-V02` 표시)
- 보정 방법: src/packs/rop3/ui/quicksave.js processSave에서 this.saves.saveRun()의 false를 저장완료 분기 대신 실패 안내로 라우팅합니다.
- 상태: Approved (ROP3-B06) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-05 사운드 옵션을 닫으면 해제했던 BGM이 되살아남

- 원본 위치: `SM_PlayBg` @0x8a564
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:408` (`ORIGINAL-BUG P3-S16-05` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js restoreLoadedBgm에서 requestedBgmIdx < 0이면 복원을 건너뜁니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-10 인게임 무음 구간에서 앱을 다시 열면 낡은 로드 래치가 BGM을 재생함

- 원본 위치: `MainFrame_GameShowNotifySM` @0x6e534, `SM_PlayBg` @0x8a564
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:499` (`ORIGINAL-BUG P3-S16-10` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js show 분기에서 requestedBgmIdx < 0이면 startClip을 호출하지 않습니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-13 이벤트의 op91(-1) 무음 이후 첫 드로우 PlayBg가 로드 래치를 되살려 소리가 다시 남

- 원본 위치: `GameFrame_Process` @0x51ef8, `SetFirstDraw` @0x50338
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:37247`에서 이관), `src/packs/rop3/core/audio-policy.js:487` (`ORIGINAL-BUG P3-S16-13` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js의 releaseBgm과 `src/packs/rop3/host/` (구 `src/app.js에서 이관) firstDraw 처리에서 loadedBgmIdx를 -1로 무효화합니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-16 같은 ID BGM 요청이 로드 래치만 비교해 해제된 클립을 다시 무장하고 다음 폴에서 재생함

- 원본 위치: `SM_CheckReloadBg` @0x8a068, `EventMgr_setPlayBg` @0x45188
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:387` (`ORIGINAL-BUG P3-S16-16` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js의 loadedBgmIdx === idx 분기에서 clipLoaded도 함께 검사합니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-18 호스트 브리지가 샘플당 streamId를 하나만 유지해 겹친 효과음의 볼륨 변경이 최신 인스턴스에만 적용됨

- 원본 위치: `midas_bridge playSound` @n/a
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:764` (`ORIGINAL-BUG P3-S16-18` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js sfxLatest 맵을 인스턴스 집합으로 바꿔 applyVolume이 전부 순회하게 합니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-R2-02 사운드 옵션에서 음량을 0으로 변경해도 이미 재생 중인 BGM은 음소거되지 않음

- 원본 위치: `SetEffectVolume / SM_SetVolume` @0x8a27c, `MC_mdaClipSetVolume` @0x94158, `AudioBridge.call (classes.dex)` @0x3b6a0
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:801`, `src/packs/rop3/core/audio-policy.js:831` (`ORIGINAL-BUG P3-S16-R2-02` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js의 handle() 및 adoptCells() 내 volumeLevel 변경 감지 블록에 'if (live.bgmEl) applyVolume(live.bgmEl);'을 추가합니다.
- 상태: Approved (ROP3-B09) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-R2-04 사운드 메뉴 닫기 시 인게임 BGM 재시작이 2회 중복 호출됨

- 원본 위치: `OptSndMenu_KeyPressed` @0x59a9c, `LoadBGMSound / MC_mdaClipCreate` @0x8a6ec, `AudioBridge.playMusic (classes.dex)` @0x3bbd4
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:30965`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:32432`에서 이관) (`ORIGINAL-BUG P3-S16-R2-04` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OptExec에서 bgmRestored 플래그를 사용하여 동일 디스패치 내 SM_PlayBg 중복 실행을 1회로 병합(coalesce)합니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-03 (2차) 비사망 스크립트 퀵세이브 팝업 종료 시 불필요한 게임오버 정리(검은 화면 1프레임) 렌더링

- 원본 위치: `QuickSave_KeyPressed` @0x53020, `EventMgr_drawGameOver` @0x442a8, `EventMgr_freeGameOver` @0x43548
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:33501`에서 이관), `src/packs/rop3/index.js:1207`, `src/packs/rop3/ui/quicksave.js:441` (`ORIGINAL-BUG P3-S17-R2-03` 표시)
- 보정 방법: src/packs/rop3/ui/quicksave.js의 handleKey()에서 사망 게임오버 상태가 아닌 경우 callSeam(this.session, 'onMsgEvent', 4) 호출을 건너뛰도록 처리합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-V02 스크립트 게임오버 효과음이 효과음 끄기 설정을 무시함

- 원본 위치: `SM_PlayEff` @0x8a4b8, `PlayLoadedEffect` @0x8a43c, `_isOnOffEff` @0xbf2e8
- 포트 재현 지점: `src/packs/rop3/core/audio-policy.js:526` (`ORIGINAL-BUG P3-S17-V02` 표시)
- 보정 방법: src/packs/rop3/core/audio-policy.js op92 처리에서 sfxEnabled를 검사해 무시합니다.
- 상태: Approved (ROP3-B05) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-01 숨은 동안 방 타이머는 멈추지만 미니게임 제한시간은 계속 흐름

- 원본 위치: `MiniGame_SetElementFunc` @0x7d3a8, `GameFrame_HideNotify` @0x50180, `GameFrame_ShowNotify` @0x50154
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39389`에서 이관) (`ORIGINAL-BUG P3-S18-01` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3OnAppHide에서 rop3Mini.wallPendingMs 증가를 멈추고, rop3OnAppShow의 hiddenGap 가산도 제거합니다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-02 이벤트/메뉴 소유 상태로 백그라운드에 다녀오면 플레이타임과 STimer가 계속 흐름

- 원본 위치: `MainFrame_GameShowNotifySM` @0x6e534, `MainFrame_GameHideNotifySM` @0x6e568, `EventMgr_OnMsgEvent` @0x41f54
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39373`에서 이관) (`ORIGINAL-BUG P3-S18-02` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3OnAppHide/rop3OnAppShow의 isSoundOnlyOwner 분기에서 playtimePauseRoP3(…,1)/advanceSelectTimer 대신 멈춤·재개 경로를 사용합니다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-02 (2차) 메인 타이머 마감 시각이 단조 시계가 아니라 시스템 벽시계를 따름

- 원본 위치: `MIDASKernelManager::currentTime` @0x9a78c, `MIDASKernelManager::timerLoop` @0x9a7c0, `timerCB` @0x7ea48, `MyTimer_setTimerAfterPaint` @0x7e94c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39373`에서 이관) (`ORIGINAL-BUG P3-S18-02` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3Pump에서 _hostPumpDeadline, frameStart, finishNow를 Date.now()/rop3WallNow() 대신 performance.now() 기반 rop3MonotonicNow()로 바꾸고 rop3OnAppShow/부팅 초기 arm도 같은 단조 시계로 맞춘다.
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-05 선택지 제한시간이 화면에 표시된 내림 초 기준으로 만료되어 최대 999ms를 남기고 확정됨

- 원본 위치: `EventMgr_drawSTimer` @0x48db8, `EventMgr_drawSTimer` @0x48e84
- 포트 재현 지점: `src/packs/rop3/core/vm.js:4949`, `src/packs/rop3/render/selectbar.js:174` (`ORIGINAL-BUG P3-S18-05` 표시)
- 보정 방법: src/packs/rop3/core/vm.js의 displaySeconds <= 0 판정을 (timerLimitMs - timerElapsedMs) <= 0으로 바꿉니다.
- 상태: keep-native (2026-11-25 행동-전용 기준 원본 유지)

### S18-07 경과 시간 계산이 단조롭지 않은 벽시계(MC_knlCurrentTime)를 따라가 시스템 시각 보정에 카운트다운이 튐

- 원본 위치: `MC_knlCurrentTime` @0x938e4
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:35857`에서 이관), `src/packs/rop3/core/saves.js:1036` (`ORIGINAL-BUG P3-S18-07` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3WallNow()를 Math.trunc(Date.now()) 대신 단조 시계로 바꾸고, playtimeAdvanceRoP3의 음수 델타 접기를 제거합니다.
- 상태: Approved (ROP3-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-07 (2차) 파티클 경과 시간이 단조 performance.now를 쓰고 음수 보정을 0으로 자름

- 원본 위치: `ParticleOnIdle` @0x85a78, `MIDASKernelManager::currentTime` @0x9a78c
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:35857`에서 이관) (`ORIGINAL-BUG P3-S18-07` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 setParticleWallClock을 performance.now 기반으로 되돌리고, vm-rop3.js의 _particleAdvanceMs에서 음수 델타를 0으로 클램프하며 소수부를 이월하도록 바꾼다.
- 상태: Approved (ROP3-B24) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S18-09 (2차) 미니게임 로더가 화면을 소유한 동안 숨기면 플레이타임이 계속 흘러간다

- 원본 위치: `MiniGame_LoadMiniGame` @0x7d068, `LoadFrame_SetElementFunc` @0x6d6f4, `GameFrame_PlaytimePause` @0x4fc94
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39353`에서 이관) (`ORIGINAL-BUG P3-S18-R2-09` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관) rop3OnAppHide의 로더 분기에서 playtimePauseRoP3(rop3PlayClock, game, 1)을 호출하고 rop3OnAppShow의 로더 분기에서 playtimePauseRoP3(..., 0)으로 재기준한다(추가한 hide/show pending credit 제거).
- 상태: Approved (ROP3-B23) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S21-11 앱 재개 시 플레이어 설정 게임 속도가 20 fps로 덮어쓰여지는 문제

- 원본 위치: `MainFrame_ShowNotify` @0x6e5c4, `MyTimer_setTimer` @0x7e9ec, `MyTimer_setFrameRateMenu` @0x7e934
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:39337`에서 이관) (`ORIGINAL-BUG P3-S21-11` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3OnAppShow에서 rop3FramePeriodMs = 50; 대신 저장된 기본 속도 주기를 복원하거나 rop3SyncElementFrameRate()를 호출합니다.
- 상태: Approved (ROP3-B19) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S22-01 (2차) 팩 3 화면 원점이 반 여백을 FCVTZU로 잘라 1픽셀 한쪽으로 붙는다

- 원본 위치: `NativeBridge display initialization` @0x1a9e34, `_ZN9Texture2DC1Eiifiiiiif` @0x9af5c
- 포트 재현 지점: `src/render/rop1-display.js:186` (`ORIGINAL-BUG P3-S22-R2-01` 표시)
- 보정 방법: src/render/rop1-display.js rop3DisplayGeometry에서 drawX/drawY의 Math.trunc(marginX)/Math.trunc(marginY)를 touchMarginX/touchMarginY(또는 float32 절반 여백 marginX/marginY 자체)로 바꾼다. 그러면 프리젠터 정점(geometry.vertices)과 attachRop3Display의 left/top 모두 그 분수 원점을 따른다.
- 상태: keep-native (2026-11-25 행동-전용 기준 원본 유지)

### S22-05 (2차) HUD 두 번째 누름이 좌표는 두고 액트만 덮어 마지막 버튼이 열린다

- 원본 위치: `MainFrame_PointPress` @0x6e464, `MainFrame_setTouchPoint` @0x6e0f4, `GameFrame_checkTouchPoint` @0x4f808
- 포트 재현 지점: `src/packs/rop3/core/vm.js:1061`, `src/packs/rop3/index.js:1472` (`ORIGINAL-BUG P3-S22-R2-05` 표시)
- 보정 방법: src/packs/rop3/core/vm.js world3Touch에서 this._world3PendingAct = r.act 를 X>0 거절 뒤로 옮기고, 좌표를 새로 저장할 때만 대입한다. 두 번째 누름은 액트 15002를 유지한다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S22-10 (2차) 타임라인·키워드 릴리스가 다른 접점의 대기 액트를 함께 지운다

- 원본 위치: `MainFrame_PointRelease` @0x6dae4, `TimeLine_KeyReleased` @0x53f2c, `KeywordMenu_KeyReleased` @0x6b7ec, `stuInitActCode` @0x8fe18
- 포트 재현 지점: `src/packs/rop3/host/` (구 `src/app.js:31772`에서 이관), `src/packs/rop3/host/` (구 `src/app.js:33062`에서 이관) (`ORIGINAL-BUG P3-S22-R2-10` 표시)
- 보정 방법: `src/packs/rop3/host/` (구 `src/app.js에서 이관)의 rop3NbKeyRelease에서 rop3ShellPendingTap = null 대입 블록을, rop3CollKeyRelease에서 rop3CollTapPending = null 대입 블록을 지운다. 그러면 로우키/_iKeyCode 래치만 해제되고 대기 액트는 남아 다음 Render 꼬리에서 소비된다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-K01 (3차) 키워드 목록 하단 출처 문자열 색상이 즉시 덮어써지고 마지막 1바이트가 잘려 그려짐

- 원본 위치: `KeywordMenu_drawBg` @0x6be3c (`@0x6c3c8..@0x6c4c0`, `@0x6c474 HF_SetColor(0x353535)`, `@0x6c48c sub ip, r0, #1`)
- 포트 재현 지점: `src/packs/rop3/render/notebook.js:976-979` (`nbKeywordDrawBg`)
- `ROP3-B28`은 `render/notebook.js`에서 방 일치 여부에 따른 색상을 유지하고 출처 문자열의 전체 바이트 길이를 전달한다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-K01 (3차) Press·Release 미니게임에서 일시정지 중에도 스프라이트 프레임이 진행되고 게이지 배경을 != 100으로 비교함

- 원본 위치: `MiniGame_Press_Release_draw` @0x7b6d8 (`@0x7b960..@0x7ba54`, `@0x7b9b4..@0x7b9bc` `spriteFrame` 진행, `@0x7ba1c cmp r3, #0x64` `!= 100`)
- 포트 재현 지점: `src/packs/rop3/core/minigames/native.js:770`, `src/packs/rop3/core/minigames/native.js:774` (`pressReleaseDraw`)
- `ROP3-B32`는 `core/minigames/native.js`에서 플레이 중에만 스프라이트 프레임을 넘기고 게이지가 100보다 작을 때 배경을 채운다.
- 상태: Approved (ROP3-B32) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S16-R4-01 (4차) OptMainMenu -> NetMenu 게임 데이터 관리 NetMenu_dspClear @0x82468 복귀 시 타이틀/옵션 BGM 영구 무음

- 원본 위치: `OptMainMenu -> NetMenu`, `NetMenu_dspClear @0x82468`
- 포트 재현 지점: `src/packs/rop3/index.js` (`ORIGINAL-BUG P3-S16-R4-01` 표시)
- 보정 방법: NetMenu_dspClear 복귀 시 타이틀/옵션 BGM을 다시 재생합니다.
- 상태: Approved (ROP3-B25) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R4-01 (4차) GameFrame_KeyReleased에서 _isDoubleClick 미초기화로 이후 단발 방향키에 40px 대시 잔류

- 원본 위치: `GameFrame_KeyReleased`
- 포트 재현 지점: `src/packs/rop3/core/vm.js` (`ORIGINAL-BUG P3-S05-R4-01` 표시)
- 보정 방법: GameFrame_KeyReleased에서 _isDoubleClick을 초기화합니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R4-02 (4차) Cursor_moveAndCheck가 CUR.LAST_DIR을 이동 호출 뒤에 기록해 옛 방향 복원

- 원본 위치: `Cursor_moveAndCheck`
- 포트 재현 지점: `src/packs/rop3/core/world.js` (`ORIGINAL-BUG P3-S05-R4-02` 표시)
- 보정 방법: 이동 호출 전에 LAST_DIR을 기록합니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S05-R4-03 (4차) Cursor_moveCenter가 월드 Y에 Map_getDPY()(+45px)를 중복 가산

- 원본 위치: `Cursor_moveCenter`, `Map_getDPY()`
- 포트 재현 지점: `src/packs/rop3/core/world.js` (`ORIGINAL-BUG P3-S05-R4-03` 표시)
- 보정 방법: Cursor_moveCenter에서 Map_getDPY 오프셋을 생략합니다.
- 상태: Approved (ROP3-B26) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R4-01 (4차) QuickMenu_PassKey가 수갑/권총 전달 금지 목록 검사 누락으로 미션 2 조기 해금

- 원본 위치: `QuickMenu_PassKey`
- 포트 재현 지점: `src/packs/rop3/render/quickmenu.js` (`ORIGINAL-BUG P3-S11-R4-01` 표시)
- 보정 방법: Pass 모드에서 특별 아이템 전달 금지 목록을 강제합니다.
- 상태: Approved (ROP3-B27) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R4-02 (4차) QuickMenu 전달 모드 상단 캐러셀 터치 td/T_D_IG page 9 act 15009..15015 무반응

- 원본 위치: `QuickMenu`, `td/T_D_IG page 9 act 15009..15015`
- 포트 재현 지점: `src/packs/rop3/render/quickmenu.js` (`ORIGINAL-BUG P3-S11-R4-02` 표시)
- 보정 방법: td/T_D_IG page 9 캐러셀 터치 존을 QuickMenu 전달 모드에 배선합니다.
- 상태: Approved (ROP3-B27) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R4-03 (4차) QuickMenu 조합 모드 슬롯 카운터 고정 및 빈 가방 "00/16" 표시

- 원본 위치: `QuickMenu` 조합 모드
- 포트 재현 지점: `src/packs/rop3/render/quickmenu.js` (`ORIGINAL-BUG P3-S11-R4-03` 표시)
- 보정 방법: 조합/빈 가방에서 실시간 가방 인덱스를 표시합니다.
- 상태: Approved (ROP3-B27) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S11-R4-04 (4차) 16/16 가득 찬 가방 2출력 분해 시 2번째 출력 아이템 영구 소실·-1 커서 오염

- 원본 위치: `QuickMenu`, `Item_processItemMerge`
- 포트 재현 지점: `src/packs/rop3/core/items.js` (`ORIGINAL-BUG P3-S11-R4-04` 표시)
- 보정 방법: 가득 찬 가방의 두 번째 출력을 가드하고 커서 오염을 막습니다.
- 상태: Approved (ROP3-B27) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S12-R4-01 (4차) 인게임 KeywordDscMenu_checkTouchPoint act 15000에서 stuGetPage() 가드 누락으로 부모 KeywordMenu 터치 페이지 (8,9) 덮어쓰기

- 원본 위치: `KeywordDscMenu_checkTouchPoint act 15000`
- 포트 재현 지점: `src/packs/rop3/ui/keyword.js` (`ORIGINAL-BUG P3-S12-R4-01` 표시)
- 보정 방법: KeywordDscMenu act 15000에서 stuGetPage() 가드를 적용합니다.
- 상태: Approved (ROP3-B28) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R4-01 (4차) SurveyQ_Render 질문 인덱스 stride-1 (curSel + qNum) * 4 오계산으로 40% 설문 문항 도달 불가

- 원본 위치: `SurveyQ_Render`, `SurveyQ_getSurveyQIdx`
- 포트 재현 지점: `src/packs/rop3/render/frontmenu.js` (`ORIGINAL-BUG P3-S07-R4-01` 표시)
- 보정 방법: SurveyQ 질문 인덱스를 stride-2로 계산합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R4-02 (4차) SurveyQ_getSurveyQIdx curSel * 3 오계산으로 답변 슬롯 [2,5,8] 누락 및 4/5기 답변 손실

- 원본 위치: `SurveyQ_getSurveyQIdx`, `SurveyQ_Render`
- 포트 재현 지점: `src/packs/rop3/render/frontmenu.js` (`ORIGINAL-BUG P3-S07-R4-02` 표시)
- 보정 방법: SurveyQ 답변 인덱스를 stride-2로 계산합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R4-01 (4차) 가득 찬 16/16 가방에서 CollMain_Proc/GameData_setCashSwitch 영구 열쇠(166..169) 소실 및 재획득 영구 차단

- 원본 위치: `CollMain_Proc`, `GameData_setCashSwitch`
- 포트 재현 지점: `src/packs/rop3/index.js` (`ORIGINAL-BUG P3-S15-R4-01` 표시)
- 보정 방법: 가득 찬 가방에서 컬렉션/캐시샵 열쇠 지급을 가드합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R4-02 (4차) SysMenu_checkTouchPoint가 _iSaveStep == 4 저장 불가 안내에서 모든 캔버스 터치를 무시해 터치 소프트락

- 원본 위치: `SysMenu_checkTouchPoint`, `_iSaveStep == 4`
- 포트 재현 지점: `src/packs/rop3/index.js` (`ORIGINAL-BUG P3-S15-R4-02` 표시)
- 보정 방법: 저장 불가 안내에서는 터치로 안내를 닫을 수 있게 합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S15-R4-03 (4차) OptMainMenu_select(4)가 OptMainMenu_outMenu 미호출로 변경 옵션 o_g 저장 유실

- 원본 위치: `OptMainMenu_select(4)`, `OptMainMenu_outMenu`
- 포트 재현 지점: `src/packs/rop3/index.js` (`ORIGINAL-BUG P3-S15-R4-03` 표시)
- 보정 방법: OptMainMenu_select(4)에서 먼저 옵션을 저장합니다.
- 상태: Approved (ROP3-B29) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-R4-01 (4차) Map_procCamera state 18(op86)/19 종료 프레임 이중 스텝 오버플로로 100% 톤이 44.7%로 붕괴

- 원본 위치: `Map_procCamera state 18(op86)/19`
- 포트 재현 지점: `src/packs/rop3/core/world.js` (`ORIGINAL-BUG P3-S03-R4-01` 표시)
- 보정 방법: Map_procCamera state 18/19 종료 프레임의 이중 스텝을 막습니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-R4-02 (4차) # 스킵 모드에서 op80/op83/op86이 COLOR·TARGET 기록을 누락

- 원본 위치: `op80`, `op83`, `op86`
- 포트 재현 지점: `src/packs/rop3/core/vm.js` (`ORIGINAL-BUG P3-S03-R4-02` 표시)
- 보정 방법: 스킵 모드에서도 op80/83/86의 COLOR/TARGET 기록을 유지합니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-R4-03 (4차) Map_setEffScroll(op82)가 CAM.SCROLL_FRAME을 0으로 초기화하지 않아 2번째 이후 스크롤 wipe-in 생략

- 원본 위치: `Map_setEffScroll(op82)`, `CAM.SCROLL_FRAME`
- 포트 재현 지점: `src/packs/rop3/core/world.js` (`ORIGINAL-BUG P3-S03-R4-03` 표시)
- 보정 방법: Map_setEffScroll(op82)에서 SCROLL_FRAME을 0으로 초기화합니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-R4-04 (4차) Objects_drawObject kind-1(sao) hold=0 1회 재생 완료 후 정지/클램프 누락으로 무한 루프

- 원본 위치: `Objects_drawObject kind-1(sao) hold=0`
- 포트 재현 지점: `src/packs/rop3/core/world.js` (`ORIGINAL-BUG P3-S03-R4-04` 표시)
- 보정 방법: kind-1 hold 0는 1회 재생 후 정지/클램프합니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S03-R4-05 (4차) Map_EffdrawMap(op20) 중 kind=5 파티클 hold=1 무시로 프레임당 2배속 진행

- 원본 위치: `Map_EffdrawMap(op20) kind=5`
- 포트 재현 지점: `src/packs/rop3/core/particles.js` (`ORIGINAL-BUG P3-S03-R4-05` 표시)
- 보정 방법: op20에서 kind 5 파티클의 hold 1을 준수합니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S17-R4-01 (4차) 크레딧 하단 그라데이션 80% 상한 및 게임오버 state-0 페이드 60%->0% 급단절

- 원본 위치: `EventMgr_drawGameOver`, 크레딧 롤
- 포트 재현 지점: `src/packs/rop3/core/vm.js` (`ORIGINAL-BUG P3-S17-R4-01` 표시)
- 보정 방법: 크레딧 70부터 100 그라데이션과 게임오버 state-0 페이드를 연속으로 그립니다.
- 상태: Approved (ROP3-B30) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S07-R4-03 (4차) MainMenu_drawSKTYesNo 선택 외곽선 색상 인자에 문자열 바이트 길이 전달

- 원본 위치: `MainMenu_drawSKTYesNo`
- 포트 재현 지점: `src/packs/rop3/render/frontmenu.js` (`ORIGINAL-BUG P3-S07-R4-03` 표시)
- 보정 방법: 선택 외곽선에 RGB 색상을 전달합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-R4-01 (4차) HF_DrawTextAnchorH2ForPanicR가 CTT/제어 코드 건너뛰기 전에 pen + w > width 줄바꿈 검사 수행

- 원본 위치: `HF_DrawTextAnchorH2ForPanicR`
- 포트 재현 지점: `src/packs/rop3/render/textbox.js` (`ORIGINAL-BUG P3-S09-R4-01` 표시)
- 보정 방법: CTT/제어 코드를 먼저 건너뛰고 줄바꿈 검사를 합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-R4-02 (4차) HF_GetLineWidth/HF_GetWidth2가 제어 문자를 폭으로 합산하고 start 오프셋 누락

- 원본 위치: `HF_GetLineWidth`, `HF_GetWidth2`
- 포트 재현 지점: `src/packs/rop3/render/textbox.js` (`ORIGINAL-BUG P3-S09-R4-02` 표시)
- 보정 방법: 제어 문자를 폭에서 빼고 start 오프셋을 적용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S09-R4-03 (4차) mode-2 중앙 정렬 텍스트박스 세로 줄수 계산이 PanicR 200px 대신 일반 211px 사용

- 원본 위치: `HF_DrawTextAnchorH2ForPanicR mode-2`
- 포트 재현 지점: `src/packs/rop3/render/textbox.js` (`ORIGINAL-BUG P3-S09-R4-03` 표시)
- 보정 방법: mode-2 중앙 정렬에서 PanicR 200px 기준을 사용합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S10-R4-01 (4차) EventMgr_setSelect가 폭 0x1d를 이중 차감(135px)해 선택창 세로 중앙 어긋남

- 원본 위치: `EventMgr_setSelect`
- 포트 재현 지점: `src/packs/rop3/render/selectbar.js` (`ORIGINAL-BUG P3-S10-R4-01` 표시)
- 보정 방법: EventMgr_setSelect의 이중 0x1d 차감을 제거합니다.
- 상태: Approved (ROP3-B31) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R4-01 (4차) Analog Lock count==4 비선택 셀 탭 및 Digi/인트로 조기 반환 시 _iKeyCode 래치 고착

- 원본 위치: `MiniGame Analog Lock count==4`, `Digi/인트로 조기 반환`
- 포트 재현 지점: `src/packs/rop3/core/minigames/native.js` (`ORIGINAL-BUG P3-S13-R4-01` 표시)
- 보정 방법: Analog/Digi/인트로 조기 반환 시 _iKeyCode 래치를 해제합니다.
- 상태: Approved (ROP3-B32) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### S13-R4-02 (4차) Grasp 미니게임 swapStage === 1 프레임에 고른 타일이 s.held = -1로 지워짐

- 원본 위치: `MiniGame Grasp swapStage === 1`
- 포트 재현 지점: `src/packs/rop3/core/minigames/native.js` (`ORIGINAL-BUG P3-S13-R4-02` 표시)
- 보정 방법: Grasp held는 swapStage 2에서만 비웁니다.
- 상태: Approved (ROP3-B32) — `patched` 모드 보정 / `strict-original` 모드 원본 재현

### P3-01 제어실의 5분 조건 (ROP3-B33)

장면 82의 조건 7에서 정답 경로 두 곳(오프셋 29와 48)이 `f4 2c 01`을 읽는다. 비교값 `0x2c`는 44초다. 원본과 같은 판정에서 44.358초를 남긴 플레이는 보너스를 받았고 43.784초를 남긴 플레이는 받지 못했다. 두 경우 모두 문은 열렸다. `src/packs/rop3/core/vm.js`의 `timerThresholdSeconds`는 이 조건에서만 300초를 사용한다. 남은 시간이 정확히 300초여도 성공이다.

### P3-02 친화력의 인물 범위 (ROP3-B34)

원본 `GameData_setCharHp`(`0x4effc`)는 관계도가 바뀔 때 0번의 값만 5와 비교한다. 장면 91에서 4번의 관계도가 4에서 6으로 올랐는데도 미션 11이 잠겨 있었다. `core/vm.js`의 `reachedAffinityGoal`은 명령 98 처리 후 다섯 값을 검사한다. 미션을 처음 해금할 때만 알림을 등록하고 기존의 전체 달성 판정을 이어 간다.

### P3-03 철의 세례의 제목 (ROP3-B35)

원본 VFS의 CP949 문자열(오프셋 4009085)에서 ‘배드엔딩’ 표기 54곳 중 장면 21의 문자열 10에만 숫자 5가 붙었다. `core/vm.js`의 `_roP3PrepareText`가 이 장면의 해당 원문과 일치할 때 표시 문구만 바꾼다. 엔딩 ID 7, 해금 비트, 추출 자산은 유지한다.
