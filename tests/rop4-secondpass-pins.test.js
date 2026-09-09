// Pack-4 second-pass pins (2026-10-22): battle teardown frame attribution,
// MXFont face bake identity, cursor sprite bindings + pixels.
// Every expectation is derived from the shipped ELF words or from re-running
// the guest code (tools/rop-audit/rop4-font-cpu.py), never from port output.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { makeBattle } from './helpers/rop4-battle-env.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { spDrawEff, spriteResource } from '../src/render/rop4/uisprite.js';
import { Fb565 } from '../src/render/rop4/ui565.js';
import { makeObjectEnv4 } from '../src/render/rop4/objectrt.js';
import { ROP4_CURSOR_SLOTS } from '../src/render/rop4/cursordraw.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const w32 = (a) => ELF.readUInt32LE(a); // .text file offset == vaddr
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const A4 = path.join(ROOT, 'public', 'assets4');

/* ---- (c) battle per-state teardown frames: state 4 = 5, state 5 = 10 ---- */

test('battle frames: ELF words arm state4 with timer 5 and state5 with timer 10', () => {
  // BattleEnd @0x898ac (skip byte [0x7c5] == 0 arm): mov r2,#5 -> [0x31b]; strb 4 -> [0x320]
  assert.equal(w32(0x898f0), 0xe3a02005, 'BattleEnd: mov r2,#5');
  assert.equal(w32(0x898f8), 0xe5c0231b, 'BattleEnd: strb r2,[r0,#0x31b] (timer = 5)');
  assert.equal(w32(0x898fc), 0xe5c03320, 'BattleEnd: strb r3,[r0,#0x320] (state = 4)');
  // DrawBattle @0x89604: decrement body @0x89648, state jump table @0x8967c;
  // state-4 entry @0x89694 -> @0x89788: mov r3,#0xa -> [0x31b]; mov r3,#5 -> [0x320].
  // (The "5" at @0x897a8 is the NEXT STATE, not a frame count — the old H4 cite
  // "@0x89788 -> 5" read it backwards, and @0x89738 is the state-5 release tail.)
  assert.equal(w32(0x8967c), 0x908ff103, 'DrawBattle: addls pc,pc,r3,lsl #2');
  assert.equal(w32(0x89694), 0xea00003b, 'DrawBattle: jt[4] -> @0x89788');
  assert.equal(w32(0x89698), 0xea000026, 'DrawBattle: jt[5] -> @0x89738 (release tail)');
  assert.equal(w32(0x897a0), 0xe3a0300a, 'DrawBattle @0x89788: mov r3,#0xa');
  assert.equal(w32(0x897a4), 0xe5c4331b, 'DrawBattle @0x89788: strb r3,[r4,#0x31b] (timer = 10)');
  assert.equal(w32(0x897a8), 0xe3a03005, 'DrawBattle @0x89788: mov r3,#5 (next state)');
  assert.equal(w32(0x897ac), 0xe5c43320, 'DrawBattle @0x89788: strb r3,[r4,#0x320] (state = 5)');
  // The intro arm @0x8969c likewise arms state 1 with 10 (not a teardown state).
  assert.equal(w32(0x8969c), 0xe3a0300a, 'DrawBattle state0 expiry: mov r3,#0xa');
  assert.equal(w32(0x896a0), 0xe5c4331b, 'DrawBattle state0 expiry: timer = 10');
});

test('battle frames: port walks state4 in 5 draws then state5 in 10 draws to release', () => {
  const log = [];
  const t = makeBattle(log);
  t.view.w16(6, 400); t.view.w16(8, 240);
  const m = t.b.m;
  m.w16(0x32a, 0xffff); // not talk state: DrawBattleFace returns before its own timer cell
  m.w8(0x320, 4); // busy = teardown slide
  m.w8(0x31b, 5); // timer as armed by BattleEnd
  m.w8(0x321, 7); // result
  for (let i = 0; i < 4; i += 1) t.b.drawBattle();
  assert.equal(m.u8(0x320), 4, 'still state 4 after 4 draws');
  assert.equal(m.u8(0x31b), 1);
  t.b.drawBattle();
  assert.equal(m.u8(0x320), 5, 'state 5 on the 5th draw');
  assert.equal(m.u8(0x31b), 10, 'state 5 armed with 10');
  for (let i = 0; i < 9; i += 1) t.b.drawBattle();
  assert.equal(m.u8(0x320), 5, 'still state 5 after 9 more draws');
  assert.equal(m.u8(0x31b), 1);
  t.b.drawBattle();
  assert.equal(m.s8(0x320), -1, 'released on the 10th state-5 draw');
  assert.ok(log.some((e) => e[0] === 'Mdel'), 'SetMapDelete ran');
  assert.ok(log.some((e) => e[0] === 'E' && e[1] === 'cde' && e[3] === 7), 'CheckAndDoEvent(-1, result)');
});

test('battle frames: BattleEnd arms timer 5 only when the skip byte is 0', () => {
  const t1 = makeBattle([]);
  t1.b.m.w8(0x31b, 9);
  t1.b.battleEnd(3); // [0x7c5] == 0
  assert.equal(t1.b.m.u8(0x31b), 5, 'timer cell holds the armed 5 (ReleaseBattle does not clear it)');
  assert.equal(t1.b.m.s8(0x320), -1, 'native BattleEnd releases immediately after arming');
  const t2 = makeBattle([]);
  t2.b.m.w8(0x7c5, 1); // skip
  t2.b.m.w8(0x31b, 9);
  t2.b.battleEnd(3);
  assert.equal(t2.b.m.u8(0x31b), 9, 'skip arm (@0x898c8 bne) never writes the timer');
});

/* ---- (b) MXFont face: guest-baked atlas identity ---- */

test('mxfont face: font-mx.json is the guest MX_fntDrawString bake of this ELF', () => {
  // Reproduced independently on 2026-10-22: running
  // `tools/rop-audit/rop4-font-cpu.py <tmp>` (guest MX_fntOpen @0x428ec /
  // MX_fntDrawString @0x449dc under Unicorn over df1683/df1684/df1685) yields
  // a parsed-identical document; this pin keeps the shipped atlas honest.
  const raw = fs.readFileSync(path.join(A4, 'font-mx.json'));
  assert.equal(sha256(raw), 'bac48091971487974f9fb62655f9b110d0b6cb539081cc482f6e0ff28c075613');
  const j = JSON.parse(raw.toString('utf8'));
  assert.equal(j.source.binSha256, sha256(ELF), 'bake source is the shipped guest ELF');
  assert.deepEqual(j.source.records, ['df1683_0', 'df1684_0', 'df1685_0']);
  assert.deepEqual(Object.fromEntries(Object.entries(j.modes).map(([k, v]) => [k, Object.keys(v).length])),
    { 0: 3567, 1: 1313, 3: 1313 });
  assert.deepEqual(j.modes['0']['41'], [0, 0, 7, 9, '1020a1444f914182', '0000000000000000'], "glyph 'A' bitmap");
  assert.equal(j.advance['41'], 7, "advance of 'A' from MX_fntDrawString return");
  assert.equal(j.height, 11);
});

/* ---- (b) cursor art: LoadRes bindings + decoded pixels ---- */

test('cursor art: Cursor::LoadRes @0x60508 binds def 1879-1881 over img 1876-1878', () => {
  assert.equal(w32(0x6051c), 0xe3a04e75, 'mov r4,#0x750 (1872 base)');
  assert.equal(w32(0x60528), 0xe2842007, 'slot0 def = 1872+7 = 1879');
  assert.equal(w32(0x60530), 0xe2843004, 'slot0 img = 1872+4 = 1876');
  assert.equal(w32(0x60534), 0xeb01aad6, 'bl SP_LoadSpriteRes @0xcb094');
  assert.equal(w32(0x60540), 0xe2842008, 'slot1 def = 1880');
  assert.equal(w32(0x60544), 0xe2843005, 'slot1 img = 1877');
  assert.equal(w32(0x60558), 0xe2842009, 'slot2 def = 1881');
  assert.equal(w32(0x6054c), 0xe2843006, 'slot2 img = 1878');
  assert.deepEqual(ROP4_CURSOR_SLOTS.map((s) => [s.def, s.img]), [[1879, 1876], [1880, 1877], [1881, 1878]]);
});

test('cursor art: the three staged defs decode and paint real pixels', () => {
  const wantPx = [127, 133, 573]; // action 0 frame 0 at (200,120) on a zero surface
  for (const [i, s] of ROP4_CURSOR_SLOTS.entries()) {
    const raw = new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(path.join(A4, 'defs', `df${s.def}_0.json`), 'utf8')).payloadB64, 'base64'));
    const def = parseRoP4SpriteDef(raw);
    const spr = spriteResource(def, s.img);
    const px = new Uint16Array(400 * 240);
    const fb = new Fb565(400, 240, px);
    const oenv = makeObjectEnv4({
      fb, defOf: () => null, imageCache: new Map(),
      docOf: (n) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${n}.json`), 'utf8')),
    });
    const fr = { value: 0 };
    spDrawEff(oenv.gfx, def, (child, sub) => oenv.images.handle(spr.containers[child], sub), 0, 0, fr, 200, 120, -1, -1, false);
    const n = px.reduce((a, v) => a + (v !== 0 ? 1 : 0), 0);
    assert.equal(n, wantPx[i], `slot ${i} def${s.def}/img${s.img} action0 pixels`);
  }
});
