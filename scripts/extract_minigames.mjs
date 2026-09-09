/** Extract t/_T_M_TOUCH minigame strings into public/assets/minigames.json.
 *
 * Native framing (verified): [u16 totalSize][u16 count][u16 offsets[count]]
 * [NUL-terminated CP949 strings], exact EOF. VFS record 473, hash 73187309,
 * 448 bytes, 20 entries. CP949 via TextDecoder('euc-kr', fatal), verbatim.
 * No network, no dependencies beyond node:fs/path/crypto.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  const filePath = path.join(dir, EXPECTED.file);
  let bytes;
  try {
    bytes = readFileSync(filePath);
  } catch (err) {
    throw new Error(`minigames: cannot read ${EXPECTED.name} at ${filePath}: ${err.message}`);
  }
  if (bytes.length !== EXPECTED.size) {
    throw new Error(`minigames: ${EXPECTED.name} length ${bytes.length} != ${EXPECTED.size}`);
  }
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== EXPECTED.sha256) throw new Error(`minigames: ${EXPECTED.name} sha256 mismatch`);
  const raw = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);

  const manifest = JSON.parse(readFileSync(manifestFile, 'utf-8'));
  const rec = (manifest.records || []).find((r) => r.name === EXPECTED.name);
  if (!rec) throw new Error(`minigames: manifest missing ${EXPECTED.name}`);
  if (rec.size !== EXPECTED.size || rec.sha256 !== EXPECTED.sha256 || rec.index !== EXPECTED.recordIndex) {
    throw new Error(`minigames: manifest mismatch for ${EXPECTED.name}`);
  }

  const totalSize = raw[0] | (raw[1] << 8);
  const count = raw[2] | (raw[3] << 8);
  if (totalSize !== EXPECTED.size || count !== EXPECTED.count || raw.length !== EXPECTED.size) {
    throw new Error(`minigames: header ${totalSize}/${count}/${raw.length} mismatch`);
  }
  const offsets = [];
  for (let i = 0; i < count; i += 1) offsets.push(raw[4 + i * 2] | (raw[4 + i * 2 + 1] << 8));
  if (offsets[0] !== 4 + count * 2) throw new Error('minigames: first offset mismatch');

  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const entries = offsets.map((start, id) => {
    const end = id + 1 < count ? offsets[id + 1] : totalSize;
    if (!(start < end && end <= totalSize)) throw new Error(`minigames: entry ${id} bounds`);
    if (raw[end - 1] !== 0) throw new Error(`minigames: entry ${id} missing NUL`);
    let text;
    try {
      text = decoder.decode(raw.slice(start, end - 1));
    } catch (err) {
      throw new Error(`minigames: CP949 decode failed for entry ${id}: ${err.message}`);
    }
    if (text !== KNOWN[id]) throw new Error(`minigames: entry ${id} text mismatch`);
    return { id, byteOffset: start, size: end - start, text };
  });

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
  const opts = { output: 'public/assets/minigames.json' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--records-dir') opts.recordsDir = argv[++i];
    else if (a === '--manifest') opts.manifest = argv[++i];
    else if (a === '--output') opts.output = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('usage: node scripts/extract_minigames.mjs [--records-dir DIR] [--manifest FILE] [--output FILE]');
      process.exit(0);
    } else throw new Error(`minigames: unknown argument ${a}`);
  }
  return opts;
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
