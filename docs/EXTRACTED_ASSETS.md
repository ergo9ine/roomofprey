> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)

# 추출 자산 및 6-APK 참조 지식 베이스

웹 실행 자산은 `public/assets*`, 원본 레코드 대조 자료는 `reference/assets/rop1..6/`, 상시 역공학 참조 지식 베이스는 `reference/kb/rop1..6/`에 있다. 일반 자산·KB 검증은 APK 없이 실행할 수 있다. 저장소 구조의 큰 그림은 [아키텍처](ARCHITECTURE.md)를, 검증 기준은 [QA·검증](QA_AND_VERIFICATION.md)을 따른다.

## 현황 요약

| 영역 | 경로 | 추적 파일 수 | 비고 |
| --- | --- | ---: | --- |
| 웹 실행 자산 | `public/assets*` | 26,822 | manifest·JSON 포함, `.gitattributes` `-text` 바이트 봉인 |
| 원본 레코드 대조 자료 | `reference/assets/rop1..6/` | 4,948 | `manifest.json`의 경로·크기·SHA-256으로 대조 |
| 역공학 참조 KB | `reference/kb/rop1..6/` | 49 | 약 12.88 MiB / 30 MiB 예산 내 축약 JSON |

```powershell
npm run assets:verify
npm run kb:verify
```

## 검증 기준 (`public/assets*`)

아래 수치는 웹 트리의 manifest·JSON을 포함하는 고정 기준(26,822파일, `.gitattributes` `-text` 바이트 봉인)이다. 이 표는 기존 검증 도구가 그대로 읽으므로 파일명과 표 형식을 유지한다.

| 게임 | 웹 실행 경로 | 파일 수 | 총 바이트 |
| --- | --- | ---: | ---: |
| 1 | `public/assets/` | 719 | 7,910,140 |
| 2 | `public/assets2/` | 1,358 | 11,703,521 |
| 3 | `public/assets3/` | 1,712 | 15,123,785 |
| 4 | `public/assets4/` | 2,056 | 45,690,331 |
| 5 | `public/assets5/` | 6,004 | 419,390,288 |
| 6 | `public/assets6/` | 14,973 | 1,165,367,535 |

자산 완결성 검사기는 [통합 6팩 KB·자산 검증기](../tools/apk-kb/verify.mjs)(`npm run kb:verify`), [팩1~3 자산 도구](../tools/asset-completeness-rop123.mjs), [팩4 자산 도구](../tools/asset-completeness-rop4.mjs) 및 [팩4 KB 완결성 모듈](../tools/apk-kb/pack4-completeness.mjs), [팩5 자산 도구](../tools/asset-completeness-rop5.mjs), [팩6 자산 도구](../tools/asset-completeness-rop6.mjs)다. 자산의 존재는 공개 사이트의 노출·배포 범위를 뜻하지 않는다.

## 영구 6-APK 역공학 참조 KB (`reference/kb/rop1..6/`)

원본 6개 APK를 반복 해체하지 않고 ELF 심볼·DEX 클래스/메서드·JNI/브리지 매핑·DWARF 요약·팩 6 `original`/`theater` 바이너리 인덱스를 즉시 조회할 수 있도록 축약 JSON KB(49개 파일, `~12.88 MiB` / `30 MiB` 예산 내)를 `reference/kb/rop1..6/`에 영구 추적한다. 대용량 추출 ELF/DEX/CFG 캐시는 gitignored `.cache/apk-kb/`에 둔다.

| 명령 | 도구 | 용도 |
|---|---|---|
| `npm run kb:build` | [tools/apk-kb/build.mjs](../tools/apk-kb/build.mjs) | 로컬 APK에서 스트리밍으로 `reference/kb/rop1..6/` 및 `.cache/apk-kb/` 생성 |
| `npm run kb:query` | [tools/apk-kb/query.mjs](../tools/apk-kb/query.mjs) | 팩별 vaddr·심볼·JNI·DEX 고속 조회 |
| `npm run kb:verify` | [tools/apk-kb/verify.mjs](../tools/apk-kb/verify.mjs) | 6팩 KB 스키마·예산·SHA-256 핀 및 전 6팩 자산 완결성 일괄 검증 |

## 통합 빌드 매니페스트 v2 및 `< 1 GiB` 배포 프로파일

- 추적 봉인된 `public/assets*/manifest.json`은 수정하지 않는다.
- `npm run build`([scripts/build.mjs](../scripts/build.mjs), [scripts/lib/pack-manifest-v2.mjs](../scripts/lib/pack-manifest-v2.mjs))는 매 빌드마다 전 6팩의 파일별 SHA-256·부트 프로젝션·배포 메타데이터를 통합한 **`dist/pack-manifest.v2.json`**(`schema: "rop.pack-manifest/2"`)과 팩 6 타이틀용 `dist/assets6/manifest.boot.json`을 생성·검증한다.
- 빌드는 공식 `esbuild`(devDependencies)를 이용한 단일 번들 파이프라인이다: [scripts/build.mjs](../scripts/build.mjs)가 [src/entry.js](../src/entry.js)를 진입점으로 번들해 `dist/b/*.js`와 디버그 워커 번들을 만들고, 로드 실패 시 임의 폴백 없이 빌드를 중단한다(`--no-bundle` 등 비번들 옵션은 폐지됨).
- 전체 6팩(`--audio=all`)은 `1.55 GiB`를 넘지만, **빌드 시점 필터**만으로 단일 사이트 `1 GiB`(`SITE_LIMIT = 1,073,741,824 B`) 한도 내에 결정론적으로 패키징할 수 있다:
  - 전 6팩 단일 사이트 프로파일: `node scripts/build.mjs --packs=1,2,3,4,5,6 --audio=core` → **`1,041.28 MB`** (`SITE_LIMIT`의 `96.98%`, 팩 6 BGM·SFX 552곡 포함, 선택 보이스/미참조 오디오는 빌드 산출물에서만 제외).
  - 지원 플래그: `--packs=1..6`, `--audio=all|reachable|core|none`.

## 잘린 게임 컨텐츠 영구 보존

> **삭제 금지:** 추적 원본(`public/assets*`, `reference/assets/rop1..6/`)은 배포 크기 조절을 이유로 줄이지 않는다. 크기 제어는 오직 빌드 산출물 단계(`scripts/build.mjs`의 `--audio` 프로파일)에서만 수행한다.

전 6개 팩의 미사용·미참조·도달 불가 컨텐츠 **43건**은 [잘린 게임 컨텐츠 복원 카탈로그](CUT_CONTENT_CATALOG.md)에 등재하여 저장소에서 영구 보존한다. 특히 팩 6 `public/assets6/audio/`의 미참조 MP3 **587곡**(전체 `12,982`곡 중 `P6-01`)과 `reference/assets/rop6/files/000001.bin`(`433.png`, `P6-04`)은 추적 원본에서 **절대 삭제하지 않으며**, 웹 배포 크기 제어는 오직 `scripts/build.mjs`의 `--audio` 빌드 프로파일로만 수행한다.

## 원본 자료와 실행 자료

`reference/assets/ropN/manifest.json`의 경로·크기·SHA-256으로 원본 레코드와 웹 자산을 대조한다(`reference/assets/rop1..6/` 총 4,948파일). 같은 바이트는 기존 웹 경로를 참조하고, 별도 원본은 `reference/assets/ropN/files/`에 둔다. `reference/assets`와 `reference/kb`는 웹 빌드에 포함하지 않는다.

APK 해시는 추출 출처를 식별한다. 자산 검증만으로 APK 전체를 재구성하거나 원본 게임 동작을 검증한 것은 아니다. 추출기와 원본 ARM CPU 실행에는 로컬 APK·분석 자료가 별도로 필요하다. `64bit v4 by kimd0` 변환 전 Java 코드는 현재 제공되지 않았다.

자산 바이트 일치(Domain A), ARM/Thumb-2 차등 일치(Domain B), 실제 브라우저 및 물리 기기 화면 일치(Domain C)는 각각 별도의 검증이다. 작품별 상세 현황은 [ROP1](rop1-cleanroom-audit.md)·[ROP2](rop2-cleanroom-audit.md)·[ROP3](rop3-cleanroom-audit.md)·[ROP4](rop4-cleanroom-audit.md)·[ROP5](rop5-cleanroom-audit.md)·[ROP6](rop6-cleanroom-audit.md) 클린룸 감사 문서를 따른다.
