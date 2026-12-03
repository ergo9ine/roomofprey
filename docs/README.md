# 현재 문서 안내

이 폴더는 현재 코드와 전 6개 팩(`검은방 1~4`, `회색도시 1~2`) 작업·검증 기준만 설명한다. 변경 연혁·과거 감사 보고서는 두지 않으며, 내용이 바뀌면 해당 문서를 갱신한다.

| 문서 | 내용 |
|---|---|
| [개발·검사 안내](DEVELOPMENT.md) | 실행·빌드·QA 명령, 코드 위치, 호스트 입력 정책, 오프라인 로컬 응답, 검증 기준과 한계 |
| [추출 자산 및 6-APK KB](EXTRACTED_ASSETS.md) | 6팩 추출 자산 계약 표, `reference/kb/` 6-APK 역공학 KB, `pack-manifest.v2.json` 및 `< 1 GiB` 프로파일 |
| [ROP1 계정 세이브 안내](ROP1_CLOUD_SAVES.md) | 독립 저장·계정 모듈, 로컬 SQLite API, 검증 방법 및 의도적 런타임 배선 유예 상태 |
| [전 팩 포팅 완료 통합 플랜](PORT_COMPLETION_PLAN.md) | 팩 1~6 포팅 완료, 6대 플랫폼 서브시스템 현대화, Phase 0–5 실행 완료 현황 |
| [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md) | 팩 1~6 미사용·잘린 인게임 컨텐츠 43건(삭제 금지, 영구 보존 목록) |
| [ROP1 클린룸 감사 현황](rop1-cleanroom-audit.md) · [원본 버그 후보](rop1-original-bug-candidates.md) · [승인된 원본 동작 개선](rop1-original-bug-fixes.md) | 팩 1 원본 APK 대조 감사 결과와 승인된 원본 동작 개선 목록 |
| [ROP2 클린룸 감사 현황](rop2-cleanroom-audit.md) · [원본 버그 후보](rop2-original-bug-candidates.md) · [승인된 원본 동작 개선](rop2-original-bug-fixes.md) | 팩 2 원본 APK 대조 감사 결과, 126건 후보 판정 및 선언적 정책 |
| [ROP3 클린룸 감사 현황](rop3-cleanroom-audit.md) · [원본 버그 후보](rop3-original-bug-candidates.md) · [승인된 원본 동작 개선](rop3-original-bug-fixes.md) | 팩 3 원본 APK 대조 감사 결과, 76건 후보 판정(`ROP3-B01..B22`) 및 `D1` 정책 |
| [ROP4 클린룸 감사 현황](rop4-cleanroom-audit.md) · [승인된 원본 동작 개선](rop4-original-bug-fixes.md) | 팩 4 원본 ARM32 대조 감사 결과 및 승인 정책(`ROP4-B01`/`D01`/`D02`) |
| [ROP5 클린룸 감사 현황](rop5-cleanroom-audit.md) | 팩 5(회색도시) IndexedDB 저장, 4종 스텁 마감, Thumb-2 서브오라클 및 16/16 경로 검증 |
| [ROP6 클린룸 감사 현황](rop6-cleanroom-audit.md) | 팩 6(회색도시 2) `known-red=0`, 라이브 리플레이 11/11, 엔딩 클라임, Thumb-2 서브오라클 및 `< 1 GiB` 배포 프로파일 |

전 6개 팩은 `Phase 0–5` 현대화·포팅 마감·무손실 테스트 통합 및 `esbuild@0.28.2` 단일 번들 전환을 완료했다. 팩 1의 2026-11-25 기준에 따라 원작 대사·문구의 띄어쓰기·맞춤법 교정은 동작·UX 결함 감사에서 분리하며(기존 승인 반영분 유지), 팩 1~4의 원본 동작 개선은 `patched` / `strict-original` 선언적 정책으로 관리한다.

클린룸 감사 문서는 원본 APK 바이너리·차등 검증 결과와 사용자 결정만으로 작성하며, 자동 검증(`Domain A/B/C`) 통과만으로 실물 Android/iOS 단말의 1px 일치를 선언하지 않는다. 클라우드 세이브의 제품 엔트리·UI 배선은 사용자 결정에 따라 의도적으로 유예되어 있다.
