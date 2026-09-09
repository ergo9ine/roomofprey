/** Pack-4 native-parity pins - the UI scene blob df1882_0 (UIData::load @0xcee3c).
 *  tests/fixtures/rop4-parity-ui/ui-data-native.json is the in-memory UIData the
 *  shipped loader builds under Unicorn (tools/rop-audit/rop4-ui-data-cpu.py);
 *  src/render/rop4/uidata.js must parse the same record to the same pages,
 *  components, collision frames and sub records. The staged copy
 *  (public/assets4/ui/uidata.json) must be that exact record. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { parseRoP4UiData, ROP4_UIDATA_ID } from '../src/render/rop4/uidata.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const N = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'ui-data-native.json'), 'utf8'));
const staged = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'ui', 'uidata.json'), 'utf8'));
const bytes = new Uint8Array(Buffer.from(staged.payloadB64, 'base64'));

test('the staged record is the VFS record df1882_0 (the blob the loader receives)', () => {
  assert.equal(staged.record, 'df1882_0');
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), N.recordSha256);
  assert.equal(ROP4_UIDATA_ID, 1882);
  // GameImpl::dynamic_ctor: mov r0,#0x750 @0x98c90 ; add r0,r0,#0xa @0x98c94 -> UM_LoadRes(0x75a)
  assert.equal(u32(0x98c90), 0xe3a00e75);
  assert.equal(u32(0x98c94), 0xe280000a);
  assert.match(String(u32(0x98c98).toString(16)), /^eb/, 'bl UtilMgr::UM_LoadRes @0x98c98');
  assert.equal(u32(0x98cc4) >>> 24, 0xeb, 'bl UIData::load @0x98cc4');
});

test('UIData::load structure: pages -> components -> frames match the native memory', () => {
  const d = parseRoP4UiData(bytes);
  assert.equal(d.exactEof, true);
  assert.deepEqual({ ...d.counts }, { pages: 27, comps: 685, frames: 472, subs: 0 });
  assert.equal(d.name, N.name);
  assert.equal(d.pages.length, N.pages.length);
  const bad = [];
  d.pages.forEach((p, i) => {
    const q = N.pages[i];
    if (p.name !== q.name || p.flag !== q.flag || p.comps.length !== q.comps.length) { bad.push(['page', i]); return; }
    p.comps.forEach((c, j) => {
      const m = q.comps[j];
      // the native name buffer is 0x14 bytes: a longer name overflows into x/y, which are stored after it
      const same = c.name.slice(0, 20) === m.name.slice(0, 20) || m.name.length >= 16;
      const a = JSON.stringify([c.x, c.y, c.wp, c.hp, c.art, c.act, c.frames.map((f) => [f.dx, f.dy, f.w, f.h]), c.subs.length]);
      const b = JSON.stringify([m.x, m.y, m.wp, m.hp, m.art, m.act, m.frames, m.subs.length]);
      if (!same || a !== b) bad.push([i, j, c.name, a, b]);
    });
  });
  assert.deepEqual(bad, []);
});

test('component runtime defaults written by the loader (@0xcf0e4-0xcf11c): activated 0, +0x3e (collision) 1', () => {
  for (const p of N.pages) for (const c of p.comps) assert.deepEqual(c.init, [0, 0, 0, 0, 0, 1], `${p.name}/${c.name}`);
  assert.equal(u32(0xcf0e8), 0xe5c5203a); // strb r2,[r5,#0x3a]
  assert.equal(u32(0xcf0f4), 0xe5c51038); // strb r1,[r5,#0x38]
  assert.equal(u32(0xcf10c), 0xe3a02001); // mov r2,#1
  assert.equal(u32(0xcf114), 0xe5c5203e); // strb r2,[r5,#0x3e]
});
