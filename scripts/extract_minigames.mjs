/** Extract t/_T_M_TOUCH minigame strings into public/assets/minigames.json. */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkManifestRecords,
  decodeLinkedTextBank,
  loadExactFile,
  parseExtractorArgs,
} from './lib/extract-common.mjs';

const EXPECTED = {
  file: '0473-73187309.bin',
  recordIndex: 473,
  name: 't/_T_M_TOUCH',
  size: 448,
  sha256: 'b147dc1b15da0aa9c85f395d43a0d8f45dfd189f0d8829b4519b24fc75bae736',
  hash: '73187309',
  count: 20,
};

const KNOWN = [
  '약한 벽을 망치로 부수고 탈출하라',
  '화면터치:이동,부수기',
  '문을 발견했다',
  '',
  '뜨거운 김을 쐬어 숨겨진 문자들을 찾아라',
  '화면터치:이동,김쐬기',
  '의문의 문자를 얻었다',
  '',
  '흩어진 블럭을 순서대로 배열하라',
  '화면터치:블럭이동;확인:완료',
  '배경 완성',
  '배열 실패',
  '문장 안에 숨겨진 힌트를 찾아라',
  '네모선택:커서바꿈;화면터치:슬레이트이동',
  '',
  '',
  '세자리 숫자로 된 암호를 입력하라',
  '화살표터치:번호변경;숫자터치:선택;확인:완료',
  '도어락 해제',
  '입력 실패',
];

export function buildMinigames({ recordsDir, manifestPath } = {}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = recordsDir || path.resolve(here, '..', '.analysis', 'records');
  const manifestFile = manifestPath || path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  const raw = loadExactFile(path.join(dir, EXPECTED.file), {
    size: EXPECTED.size,
    sha256: EXPECTED.sha256,
    label: 'minigames',
    name: EXPECTED.name,
  });
  checkManifestRecords(manifestFile, { main: EXPECTED }, ['main'], 'minigames');
  const { entries } = decodeLinkedTextBank(raw, {
    expectedSize: EXPECTED.size,
    expectedCount: EXPECTED.count,
    label: 'minigames',
    bankName: EXPECTED.name,
  });
  for (const entry of entries) {
    if (entry.text !== KNOWN[entry.id]) throw new Error(`minigames: entry ${entry.id} text mismatch`);
  }

  return {
    json: {
      format: 'roomofprey-minigames-v1',
      schemaVersion: 1,
      source: { ...EXPECTED },
      entries,
      families: {
        0: { base: 0, instruction: 0, control: 1, success: 2, failure: 3 },
        1: { base: 4, instruction: 4, control: 5, success: 6, failure: 7 },
        2: { base: 8, instruction: 8, control: 9, success: 10, failure: 11 },
        3: { base: 12, instruction: 12, control: 13, success: 14, failure: 15 },
        4: { base: 16, instruction: 16, control: 17, success: 18, failure: 19 },
        5: { base: 16, instruction: 16, control: 17, success: 18, failure: 19 },
        6: { base: 16, instruction: 16, control: 17, success: 18, failure: 19 },
      },
    },
  };
}

function parseArgs(argv) {
  return parseExtractorArgs(argv, {
    label: 'minigames',
    defaultOutput: 'public/assets/minigames.json',
    usage: 'usage: node scripts/extract_minigames.mjs [--records-dir DIR] [--manifest FILE] [--output FILE]',
  });
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const { json } = buildMinigames({ recordsDir: opts.recordsDir, manifestPath: opts.manifest });
    const output = path.resolve(opts.output);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, `${JSON.stringify(json, null, 2)}\n`, 'utf-8');
    console.log(JSON.stringify({ output, entries: json.entries.length }, null, 2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
