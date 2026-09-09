# 추출 자산

웹 실행 자산은 `public/assets*`, 원본 레코드 대조 자료는 `reference/assets/ropN/`에 있다. 일반 자산 검증은 APK 없이 실행할 수 있다.

```powershell
npm run assets:verify
```

## 검증 기준

아래 수치는 웹 트리의 manifest·JSON을 포함하는 고정 기준이다. 이 문서 개편에서 전체 자산을 다시 실측한 결과는 아니다. 게임 1·2·3·5의 행은 기존 검증 도구가 그대로 읽으므로 파일명과 표 형식을 유지한다.

| 게임 | 웹 실행 경로 | 파일 수 | 총 바이트 |
| --- | --- | ---: | ---: |
| 1 | `public/assets/` | 719 | 7,910,140 |
| 2 | `public/assets2/` | 1,358 | 11,703,521 |
| 3 | `public/assets3/` | 1,712 | 15,123,785 |
| 4 | `public/assets4/` | 2,056 | 45,690,331 |
| 5 | `public/assets5/` | 6,004 | 419,390,288 |
| 6 | `public/assets6/` | 14,973 | 1,165,367,535 |

검사기는 [팩1~3 자산 도구](../tools/asset-completeness-rop123.mjs)와 [팩5 자산 도구](../tools/asset-completeness-rop5.mjs)다. 자산의 존재는 공개 사이트의 노출·배포 범위를 뜻하지 않는다. 현재 ROP1 감사에서 팩2~6의 제품 변경은 제외한다.

## 원본 자료와 실행 자료

`reference/assets/ropN/manifest.json`의 경로·크기·SHA-256으로 원본 레코드와 웹 자산을 대조한다. 같은 바이트는 기존 웹 경로를 참조하고, 별도 원본은 `reference/assets/ropN/files/`에 둔다. `reference/assets`는 웹 빌드에 포함하지 않는다.

APK 해시는 추출 출처를 식별한다. 자산 검증만으로 APK 전체를 재구성하거나 원본 게임 동작을 검증한 것은 아니다. 추출기와 원본 ARM CPU 실행에는 로컬 APK·분석 자료가 별도로 필요하다. `64bit v4 by kimd0` 변환 전 Java 코드는 현재 제공되지 않았다.

자산 바이트 일치, 렌더 버퍼 일치, 실제 게임·화면 일치는 각각 별도의 검증이다. 현재 상태는 [ROP1 클린룸 감사 현황](rop1-cleanroom-audit.md)을 따른다.
