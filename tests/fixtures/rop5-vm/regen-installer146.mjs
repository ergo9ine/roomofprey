// Regen tests/fixtures/rop5-vm/installer146.json — the [p5-AA] op146
// double-arm arbitration (Z-surfaces2 §3/§7 handed it unresolved).
//
// `cGameScript::SetThreadFunc` CODE @0x1108c8 dispatches through an
// adr-relative JUMP table, NOT the RunOneTickImpl tbh:
//   @0x1108fe  ldrh r6, [r0]            ; op
//   @0x110904  sub.w r2, r6, #0x3d      ; idx = op - 61
//   @0x110908  cmp r2, #0xc6; bhi out
//   @0x11090e  adr r1, #8               ; base = 0x110918
//   @0x110910  ldr.w ip, [r1, r2, lsl #2]
//   @0x110916  add r1, ip; bx r1
// So case = 0x110918 + u32[0x110918 + (op-61)*4] (odd word = thumb bit).
// op146's slot (idx 85) holds 0x1773 -> 0x11208b; 0x11381d is the op237
// slot (idx 176, word 0x2f05) — NOT a second op146 arm.
// Usage: node tests/fixtures/rop5-vm/regen-installer146.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const guest = fs.readFileSync(path.join(
  root, '.analysis/rop5/native/assets/guest/libmyst.original.arm32',
));
const phoff = guest.readUInt32LE(0x1c);
const phentsize = guest.readUInt16LE(0x2a);
const phnum = guest.readUInt16LE(0x2c);
const segs = [];
for (let i = 0; i < phnum; i++) {
  const o = phoff + i * phentsize;
  if (guest.readUInt32LE(o) !== 1) continue;
  segs.push([guest.readUInt32LE(o + 8), guest.readUInt32LE(o + 4), guest.readUInt32LE(o + 16)]);
}
const off = (va) => {
  for (const [v, fo, sz] of segs) if (va >= v && va < v + sz) return fo + (va - v);
  throw new Error(`no segment for ${va.toString(16)}`);
};
const u32 = (va) => guest.readUInt32LE(off(va));
const u16 = (va) => guest.readUInt16LE(off(va));

const BASE = 0x110918;
const caseOf = (op) => BASE + u32(BASE + (op - 61) * 4);
const slice = (va, n) => Buffer.from(guest.buffer, off(va), n).toString('hex');

const doc = {
  meta: {
    func: 'cGameScript::SetThreadFunc CODE 0x1108c8',
    table: '0x110918 (adr r1,#8 @0x11090e; idx = op-61; word u32)',
    op146: { word: `0x${u32(BASE + (146 - 61) * 4).toString(16)}`, case: `0x${(caseOf(146) - 1).toString(16)}` },
    op237: { word: `0x${u32(BASE + (237 - 61) * 4).toString(16)}`, case: `0x${(caseOf(237) - 1).toString(16)}` },
    // Case-body heads (thumb, code = sym-1): op146 = StopSkip tail + 6-arg
    // RunQTE_Tab @0x14955c; op237 = tail b.w ShowAllLastSmallGoal @0x11a4d8.
    op146Body: slice(caseOf(146) - 1, 12),
    op237Body: slice(caseOf(237) - 1, 12),
    // The RunOneTickImpl POLL tbh (a DIFFERENT table; base 0x11013e,
    // halfwords, idx = op-65): op146 idx 81 -> hw 0x110 -> @0x11035e.
    poll146Hw: `0x${u16(0x11013e + (146 - 65) * 2).toString(16)}`,
    poll146Target: `0x${(0x11013e + 2 * u16(0x11013e + (146 - 65) * 2)).toString(16)}`,
  },
};
fs.writeFileSync(path.join(here, 'installer146.json'), `${JSON.stringify(doc, null, 1)}\n`);
console.log('wrote installer146.json', JSON.stringify(doc.meta));
