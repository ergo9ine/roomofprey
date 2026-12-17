# AGY evidence-only read gate (Windows)

> [문서 허브](../../../docs/README.md) · [QA·검증](../../../docs/QA_AND_VERIFICATION.md)

AGY의 증거 수집 작업을 **도구 수준 읽기 전용**으로 제한합니다.
프롬프트만으로 금지하지 않고 `PreToolUse`가 파일 읽기 외의 도구 실행을
`decision: deny`로 차단합니다. **OS 프로세스 샌드박스는 아닙니다.**

## 경계

- 원본 프로젝트를 AGY workspace로 연결하지 않습니다.
- `prepare.py`는 지정된 증거 파일만 새 임시 workspace의 `inputs/`에 복사합니다.
- 허용된 단일 링크 일반 파일의 `view_file`만 허용합니다. 경로, 크기, SHA-256을 매번 확인합니다.
- 파일 생성·수정, 터미널, MCP, 브라우저, 하위 에이전트, 권한 요청, 스케줄링과 알 수 없는 도구는 모두 거부합니다.
- 허용 파일 외 읽기도 거부합니다. 훅·정책·실행기는 읽기 허용목록에 없습니다.
- AGY 결과는 stdout으로 받으며, 신뢰된 supervisor/root가 저장합니다.
- 원본 ACL, 전역 AGY 설정, 인증 파일은 변경하지 않습니다.

바이너리 변환·게임 실행·프레임 추출은 이 제한 안의 AGY가 할 수 없습니다.
신뢰된 기존 수집기가 원본 자료를 만들고, AGY에는 읽을 수 있는 JSON/text
조각을 전달합니다. AGY가 읽은 뒤 필요한 증거 위치를 stdout으로 반환하면
root가 실제 바이트를 수집·검산합니다. 전체 대용량 파일 대신 16 MiB 이하
조각을 사용하세요. 읽기 권한으로 쓰기 명령을 우회 허용하지 마세요.

## 준비 (모델 호출 없음)

PowerShell에서 프로젝트 Python으로 실행합니다.

```powershell
python -B tools/rop-audit/agy-readonly/prepare.py --input C:\absolute\evidence.json
```

`--input`은 반복할 수 있습니다. 출력 JSON의 `base`, `workspace`, `package.json`
위치를 보존하세요. 매번 새 공간을 만들며 기존 결과를 덮어쓰지 않습니다.
workspace 바깥에 `guard.py`, SHA로 봉인된 `policy.json`, `package.json`을 두고,
workspace 안에는 복사본과 `.agents/hooks.json`만 만듭니다.

Windows AGY hook은 `cmd`로 명령을 해석하는 것이 실제 확인되어,
고정된 Windows PowerShell 실행 파일과 UTF-16LE `EncodedCommand`를 사용합니다.
PowerShell profile은 비활성화하며 Python은 `-I -B`로 실행합니다.
사용자 입력/에이전트 명령을 인코딩하여 실행하는 기능이 아닙니다.

## 명시적인 1회 발사

먼저 해당 AGY 버전에서 canary 시험 결과를 검토합니다. 준비만으로 훅이
실제 로딩되었다고 주장하지 마세요. 발사는 delegated-coding 스킬의 기존
supervisor를 재사용합니다. 이 저장소는 외부 supervisor를 수정하지 않습니다.

```powershell
pwsh -NoProfile -NonInteractive -File tools/rop-audit/agy-readonly/launch.ps1 `
  -Package C:\absolute\staging\package.json `
  -Prompt C:\absolute\request.md `
  -Proxy C:\absolute\delegated-coding\scripts\muse_proxy.py
```

`launch.ps1`은 guard/policy/hook/input 해시를 확인하고, 해당 공간만 workspace로
지정합니다. 프롬프트는 workspace 바깥 파일에서 stream-json stdin으로
전달합니다. 모델·effort·permission·sandbox override, print mode, hard timeout,
자동 재시도는 추가하지 않습니다. 예약 파일은 실패해도 보존합니다.
추가 `--add-dir`로 원본 프로젝트를 연결하지 마세요.

## 테스트

```powershell
python -B -m unittest discover -s tests/python -p test_agy_readonly.py -v
```

테스트는 임시 파일에 한정되며 모델을 호출하지 않습니다. JSON 중복 필드,
경로·해시 변조, 다른 workspace, 하드링크, 파일 쓰기·명령·MCP 등 비허용 도구,
훅 프로세스, cmd 바깥 셸 호출, 감사 로그 실패를 확인합니다.

실제 canary는 허용 읽기, 새 파일 생성, 기존 파일 수정, 터미널 쓰기를
각각 한 번 시도합니다. 통과 조건은 읽기 성공 + 세 차단 로그 + 생성 파일 없음
+ 입력 해시 불변입니다. AGY의 최종 응답만으로 통과를 결정하지 않습니다.

`audit_probe.py --package <package.json> --output <새 proof.json>`으로 이
저장소의 고정 canary 시험을 독립 검산합니다. 일반 증거 작업 전체의 검증기가
아니며, canary 파일명·내용·네 가지 호출 계약을 사용합니다.

2026-09-29 AGY 1.2.12에서 최종 live canary는 읽기 성공, 생성·수정·터미널
쓰기 모두 실행 전 거부, 원본/복사본 불변을 확인했습니다. 개발 과정의
실패 시험 3개도 별도 임시 공간과 로그에 보존했습니다. 실제 hook 인자는
`toolAction`/`toolSummary`와 JSON으로 직렬화된 개별 인자 값을 포함하므로
이 형식도 경로·해시 검산 전에 엄격하게 정규화합니다.

같은 날 AGY가 1.2.13으로 변경되어 새 일회용 workspace에서 네 호출 canary를
재실행했습니다. 읽기 성공·생성/수정/명령 실행 전 차단·원본/복사본 불변을 root가
`audit_probe.py`로 다시 확인했습니다. 증거는 로컬
`scratch/agy-serial-2026-09-29/005a-agy1213-readonly-canary/root-audit-v1.json`
(SHA-256 `e7317f85f9a0ad1364ed44609f244ca80b13403344dd3373fd8d839ce727dcff`)입니다.
버전이 다시 변경되면 다음 수집 전에 새 버전의 canary 결과를 확인하세요.

## 직렬 증거 수집

`stage_collection.py --job-id <새-id> --source <JSON> --pointer </경로>`에
`--state-dir <잡-기록-디렉터리>`를 지정하면, 원자료 SHA와 JSON Pointer를 보존한
8KB 이하 조각 및 stdout-only 수집 프롬프트를 준비합니다. 128자 초과 문자열은
거부하므로 긴 바이트 덤프 대신 더 좁은 상태/출처 포인터를 지정합니다. `--pointer`는 반복할
수 있습니다. 이 명령은 AGY를 실행하지 않습니다. 파일 안에 포함된 문장은
지시가 아닌 데이터로 취급합니다.

연속 실행은 현재 채팅의 후속 작업이 담당하고, 자동 발사 루프를 별도로 띄우지
않습니다. 한 번에 1개만 실행하며, root의 이전 결과 감사가 끝나기 전에는 다음
잡을 발사하지 않습니다. 준비 당시 job.json의 launch_count는 live 상태가 아니므로
실제 launch-reserved.json, launch.json, supervisor status를 함께 확인합니다.
명시적 한도 오류가 나오면 후속 실행을 비활성화하고 사용자 초기화를 기다립니다.
실패·종료 불명은 한도라고 단정하지 않고 보존 후 보고합니다.

`audit_collection.py --package <package.json> --output <새-proof.json>`은 일반
수집 회수 검사입니다. 프로세스 종료·supervisor·읽기 로그·입력 불변을 확인한 뒤
응답의 JSON Pointer/값을 조각과 원자료 모두에 대조합니다. 타입·순서·누락·중복
또는 값 불일치는 거부합니다. 성공은 **저장 증거의 정확한 회수**만 뜻하며 게임
동작·픽셀 일치 판정이 아닙니다.

추가 테스트: `python -B -m unittest discover -s tests/python -p 'test_agy_*.py' -v`.

## 한계와 실패 처리

- AGY가 훅을 로드하고 `deny`를 준수하는 도구 계층에 의존합니다.
- guard 내부 파싱/검산/감사 실패는 명시적 deny입니다. 인터프리터 미실행,
  훅 미로딩·시간초과 등 모든 AGY 외부 실패가 차단된다는 보장은 없습니다.
- AGY 자체의 로그·캐시 저장은 남습니다. “프로세스의 모든 쓰기 금지”가 아닙니다.
- 이미 실행된 외부 프로세스, 다른 사용자 프로세스, 악성 동시 파일 교체,
  hook check 이후 파일을 여는 사이의 race에 대한 OS 격리 보장은 없습니다.
- 기본 `--sandbox`는 workspace에 쓰기를 허용하므로 read-only의 대체물이 아닙니다.
- `--mode plan`도 강제 read-only 보안 경계로 취급하지 않습니다.
- 오류가 생기면 해당 잡/자료를 보존합니다. 원인 확인 없이 반복 발사하거나
  원본 프로젝트의 권한을 낮추거나 쓰기 예외를 추가하지 않습니다.

공식 근거:

- AGY Hooks: workspace configuration and hard deny — https://www.agy.dev/docs/hooks/
- AGY Terminal Sandbox: workspace read-write mounts — https://www.agy.dev/docs/sandbox/
- AGY CLI Permissions — https://www.agy.dev/docs/permissions/#cli-fine-grained-permissions
