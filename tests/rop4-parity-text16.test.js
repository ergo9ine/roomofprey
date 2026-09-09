/** EFont::DrawSDKString @0x7c6d8, encoding-0 (UTF-16 text-bank SDKString) arm: `rsbs sl,sl,#1` @0x7c7a4 selects it. A wide unit advances
 *  GetRealHanWidth + 1 = 11 (@0x7d150-0x7d194, +11 on r6/r7 @0x7cf04-0x7cf0c, plus the loop-top r7 += 1 = 12 px per Hangul glyph); an ASCII unit
 *  wraps with `width >= engW + r6` (no +1, @0x7ce08). Vectors: Unicorn runs of the shipped routine on the 45 distinct text-bank strings of the
 *  notebook frames x 3 alignment modes x 4 widths (b3 = 0 as in every UI op) -> tests/fixtures/rop4-parity-text/text16-vectors.json. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { drawSDKString } from '../src/render/rop4/efont.js';
import { createMxFont, createCp949Encoder } from '../src/render/rop4/mxtext.js';
import { createOpPainter } from '../src/ui/rop4/oppaint.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop4-parity-text/text16-vectors.json'), 'utf8')).rows;
const font = createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets4/font-mx.json'), 'utf8')));
const enc = createCp949Encoder(font);
const run = (bytes, mode, width, wide16) => drawSDKString(bytes, { x: 200, y: 60, width, start: 0, end: bytes.length, mode, fcolor: 0xffffff, bcolor: 0x222222, sb: 1, fp: 0, b3: 0, wide16, mx: { mode: 0, fore: 0, bold: 0 } });

test('wide16 glyph placement equals the native encoding-0 vectors (45 strings x 3 modes x 4 widths)', () => {
  assert.equal(vec.length, 45);
  let n = 0;
  for (const row of vec) {
    const bytes = enc(row.t);
    for (const mode of [0, 1, 2]) for (const width of [40, 100, 200, 400]) {
      const d = run(bytes, mode, width, true);
      assert.deepEqual(d.ops.flatMap((o) => [o.x, o.y]), row[`m${mode}_w${width}`], `${row.t} m${mode} w${width}`);
      n += 1;
    }
  }
  assert.equal(n, 540);
});

test('the CP949 byte path keeps its own 11 px Hangul advance (wide16 off)', () => {
  const bytes = enc('지금까지 모은 키워드');
  const a = run(bytes, 0, 400, false).ops.map((o) => o.x);
  const b = run(bytes, 0, 400, true).ops.map((o) => o.x);
  assert.deepEqual(a.slice(0, 3), [200, 211, 222]);
  assert.deepEqual(b.slice(0, 3), [200, 212, 224]);
});

test('oppaint draws an enc 0 text op with the wide16 layout', () => {
  const assets = nodeAssets();
  const str = '지금까지 모은 키워드 파일을 봅니다.';
  let hex = '';
  for (const c of str) { const u = c.charCodeAt(0); hex += (u & 0xff).toString(16).padStart(2, '0') + (u >> 8).toString(16).padStart(2, '0'); }
  const mk = (e) => ({ op: 'text', enc: e, hex, x: 114, y: 100, w: 200, args: [0, 0, str.length, 0, 0xffffff, 0x222222, 0, 0, 0] });
  const a = createOpPainter({ assets, font });
  const b = createOpPainter({ assets, font });
  a.paintOps([mk(0)]);
  const bytes = enc(str);
  assert.ok(a.fb.data.some((v) => v !== 0));
  b.paintOps([{ ...mk(1), hex: Buffer.from(bytes).toString('hex'), args: [0, 0, bytes.length, 0, 0xffffff, 0x222222, 0, 0, 0] }]);
  assert.notDeepEqual(Array.from(a.fb.data), Array.from(b.fb.data), 'the 16-bit string is laid out differently from the byte string');
});
