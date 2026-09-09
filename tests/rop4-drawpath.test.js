/** RoP4 live-draw-path proof (node only — no browser, no images).
 *
 *  Reads the GUEST binary itself (`.analysis/rop4/native/libroomofprey4.arm32`;
 *  code vaddr == file offset, data fileoff = vaddr - 0x1000) and re-checks
 *  every load-bearing word behind the verdict in
 *  `src/render/rop4/drawpath.js`: the stub bytes, each BL/B edge of the
 *  chain, both vtable slots, and the exact caller sets (a new caller, or a
 *  missing one, fails here instead of silently changing the verdict).
 *  Owns NOTHING outside `src/render/rop4/drawpath.js` + this file.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_DRAWPATH_VERDICT,
  DRAWPATH_STUB_ADDR,
  DRAWPATH_STUB_WORDS,
  DRAWPATH_LIVE_ADDR,
  DRAWPATH_VT_GRAPHICS,
  DRAWPATH_VT_TEXTRENDERER,
  DRAWPATH_VT_SLOT_DRAWMXFONT,
  DRAWPATH_CHAIN,
  blTarget,
  bTarget,
  drawMXFontSlot,
  backendArm,
} from '../src/render/rop4/drawpath.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
assert.ok(fs.existsSync(BIN), 'RoP4 guest binary is absent although the verdict cites it');
const bytes = new Uint8Array(fs.readFileSync(BIN));
const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Code addresses are file offsets; data (vtable/GOT) is shifted by 0x1000. */
const w32code = (addr) => view.getUint32(addr, true);
const w32data = (vaddr) => view.getUint32(vaddr - 0x1000, true);

/* ------------------------- pure helper checks --------------------------- */

test('rop4 drawpath: BL/B decoders + slot/arm helpers are fail-closed', () => {
  assert.equal(ROP4_DRAWPATH_VERDICT, 'live-path-reaches-GetEIMFEx');
  // BL @0x67f68 must decode to MX::fntDrawString; a non-BL word throws.
  assert.equal(blTarget(w32code(0x67f68), 0x67f68), 0x449dc);
  assert.throws(() => blTarget(0xe12fff1e, 0x62378), /not a BL\/B/);
  // Tail branches must be link-free B; a BL word throws.
  assert.equal(bTarget(w32code(0x44b24), 0x44b24), 0x3f54c);
  assert.throws(() => bTarget(w32code(0x67f68), 0x67f68), /not a link-free B/);
  assert.equal(drawMXFontSlot(DRAWPATH_VT_GRAPHICS), 0xf0fe8);
  assert.equal(drawMXFontSlot(DRAWPATH_VT_TEXTRENDERER), 0xf0fc0);
  assert.equal(backendArm(1), 'rowmodule-geteimfex');
  assert.equal(backendArm(0), 'legacy-fntdrawstring');
  assert.throws(() => backendArm(2), RangeError);
});

/* ------------------- stub bytes + every chain edge ---------------------- */

test('rop4 drawpath: TextRenderer::drawMXFont is the mvn-r0,#0 stub', () => {
  assert.deepEqual([w32code(DRAWPATH_STUB_ADDR), w32code(DRAWPATH_STUB_ADDR + 4)], [...DRAWPATH_STUB_WORDS]);
});

test('rop4 drawpath: DrawSDKString -> drawSubString -> drawMXFont -> fntDrawString edges', () => {
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.drawSubStringBl), DRAWPATH_CHAIN.drawSubStringBl), DRAWPATH_CHAIN.drawSubString);
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.drawMXFontBl), DRAWPATH_CHAIN.drawMXFontBl), DRAWPATH_CHAIN.fntDrawString);
});

test('rop4 drawpath: fntDrawString tail-B arms (RowModule vs legacy)', () => {
  assert.equal(bTarget(w32code(DRAWPATH_CHAIN.rowModuleTailB), DRAWPATH_CHAIN.rowModuleTailB), DRAWPATH_CHAIN.rowModule);
  assert.equal(bTarget(w32code(DRAWPATH_CHAIN.legacyTailB), DRAWPATH_CHAIN.legacyTailB), DRAWPATH_CHAIN.legacyFntDrawString);
});

test('rop4 drawpath: RowModule -> GetEIMF -> GetEIMFEx edges', () => {
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.getEIMFBl), DRAWPATH_CHAIN.getEIMFBl), DRAWPATH_CHAIN.getEIMF);
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.getEIMFExBl), DRAWPATH_CHAIN.getEIMFExBl), DRAWPATH_CHAIN.getEIMFEx);
});

/* ------------------------- vtable slot contents ------------------------- */

test('rop4 drawpath: SDKGraphics slot holds live, SDKTextRenderer slot holds stub', () => {
  assert.equal(w32data(drawMXFontSlot(DRAWPATH_VT_GRAPHICS)), DRAWPATH_LIVE_ADDR);
  assert.equal(w32data(drawMXFontSlot(DRAWPATH_VT_TEXTRENDERER)), DRAWPATH_STUB_ADDR);
  // Full slot rows (header 0,0 then drawRegion/fillRect/getColor/setColor/drawMXFont).
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map((i) => w32data(DRAWPATH_VT_GRAPHICS + 8 + i * 4)),
    [0x682a4, 0x68224, 0x626dc, 0x62a8c, DRAWPATH_LIVE_ADDR, 0x6ec20, 0x6ed08],
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => w32data(DRAWPATH_VT_TEXTRENDERER + 8 + i * 4)),
    [0x62360, 0x62364, 0x62368, 0x62370, DRAWPATH_STUB_ADDR],
  );
  assert.equal(DRAWPATH_VT_SLOT_DRAWMXFONT, 0x10, 'drawMXFont is slot +0x10 (the blx target in drawSubString)');
});

/* -------------------- whole-code caller-set census ---------------------- */

function branchCallers(target) {
  const bl = [];
  const b = [];
  for (let off = 0; off + 4 <= 0xef9a4; off += 4) {
    const w = view.getUint32(off, true);
    const op = (w >>> 24) & 0xf;
    if (op !== 0xa && op !== 0xb) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if ((((off + 8 + imm) >>> 0) === target)) (op === 0xb ? bl : b).push(off);
  }
  return { bl: bl.sort((x, y) => x - y), b: b.sort((x, y) => x - y) };
}

test('rop4 drawpath: exact caller sets — no hidden feeder, no hidden invocaur', () => {
  // fntDrawString: IME pair + the live virtual body. Nothing else BL-calls it.
  assert.deepEqual(branchCallers(0x449dc).bl, [0x44bc0, 0x44d10, 0x67f68]);
  // Legacy renderer: zero BL callers; exactly one link-free B (fntDrawString arm).
  assert.deepEqual(branchCallers(0x3ff18).bl, []);
  assert.deepEqual(branchCallers(0x3ff18).b, [0x44ad8]);
  // RowModule: measurers via BL + the fntDrawString tail-B. Nothing else.
  assert.deepEqual(branchCallers(0x3f54c).bl, [0x3fd44, 0x3fee8]);
  assert.deepEqual(branchCallers(0x3f54c).b, [0x44b24]);
  // GetEIMF(Ex): linear chain, one caller each, no B entry.
  assert.deepEqual(branchCallers(0x379c0).bl, [0x3f7fc]);
  assert.deepEqual(branchCallers(0x379c0).b, []);
  assert.deepEqual(branchCallers(0x375d0).bl, [0x379d8]);
  assert.deepEqual(branchCallers(0x375d0).b, []);
  // Neither drawMXFont body is BL/B-called (both reached virtually).
  assert.deepEqual(branchCallers(0x67ed8).bl, []);
  assert.deepEqual(branchCallers(0x67ed8).b, []);
  assert.deepEqual(branchCallers(0x62374).bl, []);
  assert.deepEqual(branchCallers(0x62374).b, []);
  // Legacy font loader fires only inside fntOpen's gft2 arms — never for MX faces.
  const load = branchCallers(0x42674);
  assert.deepEqual(load.bl, [0x42b34, 0x42b44]);
  assert.deepEqual(load.b, []);
  for (const c of load.bl) {
    assert.ok(c > DRAWPATH_CHAIN.fntOpen && c < DRAWPATH_CHAIN.fntOpen + 620, `FntGroup_Load caller ${c.toString(16)} is inside fntOpen`);
  }
});
