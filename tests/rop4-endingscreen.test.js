/** RoP4 ending screen: what the game DOES when op111 fires (presentation reverse).
 *
 * READ-ONLY vs the port: imports the committed VM/parsers/catalogs only to
 * READ them (routes, widths, layouts, content.json). Writes nothing under
 * src/, tests/headless/ or public/. No browser, no images: every visual
 * claim is decoded to structured data (ids, counts, offsets, sequences).
 *
 * Ground (all `libroomofprey4.arm32`, addresses re-derived by siblings):
 * op111 case @0x8b770 -> SetSwitch @0x87b00 number 0x6f -> tier-1 @0x87d04
 * (1 byte) -> tier-2 slot @0x87c84 -> body @0x87e9c: SetMissionSwitch(5,1),
 * StopSkip @0x7e72c, SetSwitchEndOn(u8 id) @0x93020 -> SetSwitchEnd @0x92f7c
 * (guard @0x92f84, all-40 loop @0x93000 -> mission 22 @0x92a48),
 * ChangeFrame(2,0xd) @0x97bc8; mov r5,#0 yield; TickMovie 111 -> DEFAULT
 * @0x86d30. Predecessor op26 @0x8b1fc -> LoadGameOver @0x80f6c.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { ROP4_ROW_LAYOUTS } from '../src/resources/rop4/catalogs4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-endingscreen');
const SPEC = JSON.parse(fs.readFileSync(path.join(FIX, 'endingscreen-spec.json'), 'utf8'));

function freshSession() {
  return new RoP4GameSession({
    maps: [{
      id: 700,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthSession(funcHex) {
  const session = new RoP4GameSession({
    maps: [{
      id: 701,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  return session;
}

/** Byte-walk the corpus (scenes + system banks) for one op's sites. */
function walkOp(op) {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const banks = [
    ...raw.scenes.map((s) => ({ kind: 'scene', id: s.id, r: s })),
    ...(raw.systemBanks || []).map((s) => ({ kind: 'bank', id: s.assetId, r: s })),
  ];
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < buf.length) {
        const off = i;
        const o = buf[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...buf.subarray(i, i + n)];
        i += n;
        if (o === op) out.push({ key: `${b.kind}:${b.id}:F${c.id}`, off, args });
      }
    }
  }
  return { raw, out };
}

/** Decode one chunk to [op, args] pairs. */
function chunkOps(raw, key) {
  const [kind, sid, fid] = key.split(':');
  const id = Number(sid);
  const list = kind === 'scene'
    ? raw.scenes.find((r) => r.id === id).functions.chunks
    : raw.systemBanks.find((r) => r.assetId === id).functions.chunks;
  const hex = list.find((c) => `F${c.id}` === fid).hex;
  const buf = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < buf.length) {
    const off = i;
    const o = buf[i++];
    const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
    i += FUNCTION_WIDTHS_ROP4[o];
    ops.push({ off, op: o, args });
  }
  return { hex, ops };
}

test('rop4 endingscreen: op111/26/43 native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[111].addr, 0x8b770);
  assert.equal(ROP4_FUNCTION_ROUTES[26].addr, 0x8b1fc);
  assert.equal(ROP4_FUNCTION_ROUTES[43].addr, 0x8b65c);
  assert.equal(ROP4_FUNCTION_ROUTES[42].addr, 0x8b674);
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[43], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[42], 1);
  assert.equal(SPEC.triggerPath.body, '0x87e9c');
  assert.ok(SPEC.predecessor.loadGameOver.startsWith('0x80f6c'), 'spec pins LoadGameOver @0x80f6c');
  assert.equal(SPEC.credits.load, '0x83630');
});

test('rop4 endingscreen: op111 census is 124 sites over ending ids 0..39 (own namespace)', () => {
  const { out } = walkOp(111);
  assert.equal(out.length, 124);
  const ids = [...new Set(out.map((s) => s.args[0]))].sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(40).keys()]);
  for (const s of out) assert.equal(s.args.length, 1, 'op111 carries exactly one operand byte');
});

test('rop4 endingscreen: bank:358:F3 (ending 19) decodes to the spec sequence', () => {
  const { raw, out } = walkOp(111);
  void out;
  const { ops } = chunkOps(raw, 'bank:358:F3');
  assert.deepEqual(ops.map((o) => o.op), SPEC.chunks['bank:358:F3'].ops.map((o) => (Array.isArray(o) ? o[0] : o)));
  assert.deepEqual(ops.map((o) => [o.op, o.args]), SPEC.chunks['bank:358:F3'].ops.map((o) => (Array.isArray(o) ? o : [o, []])));
  const idx26 = ops.findIndex((o) => o.op === 26);
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.equal(idx26, 17);
  assert.equal(idx111, 18, 'op26 immediately precedes op111 in the same chunk (death shape)');
  assert.deepEqual(ops[idx111].args, [19]);
  assert.deepEqual(ops.slice(-3).map((o) => o.op), [72, 72, 42]);
  assert.deepEqual(ops.at(-1).args, [1]);
});

test('rop4 endingscreen: scene:104:F4 (ending 9) decodes to the spec sequence', () => {
  const { raw } = walkOp(111);
  const { ops } = chunkOps(raw, 'scene:104:F4');
  assert.deepEqual(ops.map((o) => [o.op, o.args]), SPEC.chunks['scene:104:F4'].ops.map((o) => (Array.isArray(o) ? o : [o, []])));
  const idx118 = ops.findIndex((o) => o.op === 118);
  assert.deepEqual(ops[idx118].args, [55, 0, 0]);
  assert.equal(ops[idx118].args[1] + (ops[idx118].args[0] << 2), 220, 'select index 220 < 0x190 guard');
  const idx26 = ops.findIndex((o) => o.op === 26);
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.equal(idx111, idx26 + 1, 'op26 immediately precedes op111 (death shape)');
  assert.deepEqual(ops[idx111].args, [9]);
});

test('rop4 endingscreen: drain is honest — every chunk op runs', () => {
  const { raw } = walkOp(111);
  for (const key of ['bank:358:F3', 'scene:104:F4']) {
    const { ops } = chunkOps(raw, key);
    for (const o of ops) {
      assert.equal(ROP4_FUNCTION_ROUTES[o.op].route, 'run',
        `${key} op${o.op} must run post-landing (ending-gates 42/118 landed)`);
    }
  }
  // The ending unlock itself is already live: op26 + op111 + trailing text run today.
  for (const op of [26, 42, 72, 73, 111, 118]) assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} runs`);
});

test('rop4 endingscreen: live op111 unlocks, latches cond-5, prompts quicksave', () => {
  const session = synthSession('6f13');
  const snap = session.loadMap(701);
  assert.equal(snap.wait, 'yield', 'mov r5,#0 yield; TickMovie 111 -> DEFAULT @0x86d30');
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual(ending, { type: 'ending', mapId: 701, endingId: 19, unlocked: true, isNew: true });
  const save = session.effects.find((e) => e.type === 'profileSave');
  // 2-bit MSB-first native bank: ending 19 lives in byte 19>>2 with shift
  // 2*(3-(19&3)) = 0, value 1 — and no other byte is touched.
  assert.ok(save && save.endings[19 >> 2] === (1 << (2 * (3 - (19 & 3)))), 'profileSave tail carries the latched field');
  assert.deepEqual(save.endings, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
  const prompt = session.effects.find((e) => e.type === 'quicksavePrompt');
  assert.deepEqual(prompt, { type: 'quicksavePrompt', mapId: 701, endingId: 19 });
  assert.equal(session.tick().wait, null, 'released next frame');
  const cond = (id) => session.evaluateCondition({ code: 5, operands: Uint8Array.from([id]), offset: 0 }, 0);
  assert.equal(cond(19), true, 'cond 5 endBit @0x8bc88 reads the latch back');
  assert.equal(cond(20), false);
});

test('rop4 endingscreen: live op111 halts past maxId 39 (own namespace, no neighbour write)', () => {
  const session = synthSession('6f28');
  assert.throws(() => session.loadMap(701), /outside 0\.\.39/, 'id 40 halts rather than unlocking a neighbour bit');
  assert.deepEqual(session.profile.endings, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'no field latched by the rejected id');
});

test('rop4 endingscreen: ending copy lives in the df1588 catalog row (title/label/dsc/hint/scene)', () => {
  assert.equal(ROP4_ROW_LAYOUTS[6], 'b b t t t t s', 'csv6 Ending: type, category, title, label, dsc, hint, scene');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(content.endings.length, 40);
  assert.deepEqual(Object.keys(content.endings[0]).sort(), ['category', 'categoryLabel', 'dsc', 'hint', 'id', 'scene', 'title', 'type']);
  assert.ok(!('image' in content.endings[0] || 'sprite' in content.endings[0] || 'bg' in content.endings[0]),
    'no image column: pixels come from the scene bank / DrawGameOver path, not the row');
  assert.deepEqual(content.endings.map((e) => e.scene), SPEC.record.sceneTails);
  assert.equal(SPEC.record.imageField, null);
});

test('rop4 endingscreen: scene tails 203/211/287/288 are fingerprinted, not named', () => {
  const { raw } = walkOp(111);
  const maxScene = Math.max(...raw.scenes.map((s) => s.id));
  assert.equal(maxScene, 171, 'scene banks span 0..171');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const bgs = content.rooms.map((r) => r.bgIdx);
  assert.ok(Math.max(...bgs) < 203, 'room bgIdx never reaches the gallery tails');
  for (const id of [36, 37, 38, 39]) {
    assert.ok(content.endings[id].scene > maxScene, `ending ${id} tail ${content.endings[id].scene} is outside the scene-bank namespace`);
  }
  for (const id of [6, 18, 25]) {
    assert.ok(content.endings[id].scene >= 0 && content.endings[id].scene <= maxScene, `ending ${id} tail reads as a scene idx`);
  }
});

test('rop4 endingscreen: credits contract is measured (op43, NOT RoP2/RoP3 slots)', () => {
  const { out } = walkOp(43);
  assert.equal(out.length, 2, 'exactly 2 corpus op43 sites');
  assert.deepEqual(out.map((s) => `${s.key}@${s.off}`).sort(), [...SPEC.credits.corpusSites].sort());
  for (const s of out) assert.equal(s.args.length, 0, 'op43 is argless (width 0)');
  const { raw, out: sites111 } = walkOp(111);
  void raw;
  const with43 = new Set(out.map((s) => s.key));
  const chunks111 = new Set(sites111.map((s) => s.key));
  const both = [...with43].filter((k) => chunks111.has(k));
  assert.deepEqual(both, ['bank:455:F0'], 'only ending-35 chunk pairs credits with its own unlock (roll BEFORE op111)');
  assert.equal(SPEC.credits.tickmovie, '0x870b0');
  assert.equal(SPEC.credits.busy, '[EventMgr+0x77c] != 0');
});

test('rop4 endingscreen: NATIVE 11-byte 2-bit ending record is the layout', () => {
  // The native bank is 2-bit MSB-first (GetSwitchEnd @0x90458 ->
  // Get2BitSwitch @0x8fe70), so 40 ids need ceil(40*2/8) = 10 bytes
  // minimum, and the save record copies 11 (Common+0x01 len 0xB <- gd+0x100
  // @0x8e2c4; init clears gd+0x100..0x10A @0x938c8-8d8; maxId 39 stands via
  // guard cmp #0x270000 @0x92f84). The layout pins the fixed record shape
  // (the old shared-profile 1-bit 5-byte default is gone).
  assert.equal(Math.ceil(40 * 2 / 8), 10, '2-bit slots need 10 bytes minimum — 5 cannot hold the native bank');
  assert.deepEqual({ ...ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
});

test('rop4 endingscreen: fresh session starts with a clean latch (sanity)', () => {
  const session = freshSession();
  const cond = (id) => session.evaluateCondition({ code: 5, operands: Uint8Array.from([id]), offset: 0 }, 0);
  assert.equal(cond(19), false);
  assert.equal(cond(0), false);
});

/* --- RoP4 ending screen driver (src/render/rop4/endingscreen.js) ---
 * Standalone presentation module: no VM import below this line. Drives
 * endings 19, 9, 35, 36 against content.json + endingscreen-spec.json,
 * asserting the 11-byte 2-bit MSB unlock writes and that only ending 35
 * reaches credits. */

test('rop4 endingscreen driver: 2-bit MSB slots land in the right bytes (19/9/35/36)', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const drives = JSON.parse(fs.readFileSync(path.join(FIX, 'ending-drives.json'), 'utf8')).drives;
  assert.equal(drives.length, 4);
  for (const d of drives) {
    assert.deepEqual(m.endingSlot(d.ending), { ...d.slot, mask: 0x3 << d.slot.shift });
  }
  assert.deepEqual(m.endingSlot(19), { byte: 4, shift: 0, mask: 0x3 });
  assert.deepEqual(m.endingSlot(9), { byte: 2, shift: 4, mask: 0x30 });
  assert.deepEqual(m.endingSlot(35), { byte: 8, shift: 0, mask: 0x3 });
  assert.deepEqual(m.endingSlot(36), { byte: 9, shift: 6, mask: 0xc0 });
  const bank = m.createEndingBank();
  assert.equal(bank.length, 11);
  m.setEndingField(bank, 19, 1);
  assert.equal(bank[4], 0x01);
  assert.equal(m.getEndingField(bank, 19), 1);
  m.setEndingField(bank, 9, 1);
  assert.equal(bank[2], 0x10);
  assert.equal(bank[4], 0x01, 'neighbour slot untouched');
  assert.equal(m.getEndingField(bank, 20), 0);
  assert.equal(Math.ceil(40 * 2 / 8), 10, '5 bytes cannot hold forty 2-bit slots');
  assert.throws(() => m.setEndingField(bank, 40, 1), RangeError);
  assert.throws(() => m.getEndingField(bank, 40), RangeError);
  assert.deepEqual([...bank.slice(0, 2), ...bank.slice(3, 4), ...bank.slice(5)], [0, 0, 0, 0, 0, 0, 0, 0, 0],
    'no neighbour byte written');
});

test('rop4 endingscreen driver: death ending 19 runs gameover-hold -> unlock -> quicksave -> continue', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 19, gameoverInChunk: true, creditsInChunk: false }), 'gameover-hold');
  assert.equal(screen.needsGameoverHold(), true);
  const copy = screen.overlayCopy();
  assert.equal(copy.title, content.endings[19].title);
  assert.equal(copy.categoryLabel, content.endings[19].categoryLabel);
  assert.equal(copy.dsc, content.endings[19].dsc);
  assert.equal(copy.hint, content.endings[19].hint);
  assert.equal(copy.imageColumn, null, 'no image column in the catalog row');
  assert.equal(copy.drawGameOverColumns, 'action(EventMgr+0x143) of df1535_0');
  assert.throws(() => screen.runCredits(), /no op43/, 'death ending never reaches credits');
  assert.equal(screen.releaseGameover(), 'unlock');
  const st = m.createUnlockState();
  const r = screen.unlock(st);
  assert.deepEqual(r, { endingId: 19, isNew: true, mission22: false, flag192E: 0 });
  assert.equal(st.bank[4], 0x01, 'unlock lands in 2-bit slot byte 4');
  assert.equal(st.mission5, true, 'SetMissionSwitch(5,1) body head rides the unlock');
  assert.deepEqual(screen.completeText(), []);
  assert.deepEqual(screen.quicksave(), { type: 'quicksavePrompt', endingId: 19, frame: [2, 0xd] });
  assert.deepEqual(screen.dismissQuicksave(), { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 19 });
  assert.equal(m.countUnlocked(st.bank), 1);
});

test('rop4 endingscreen driver: death ending 9 latches slot byte 2 without neighbours', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  screen.start({ endingId: 9, gameoverInChunk: true, creditsInChunk: false });
  screen.releaseGameover();
  const st = m.createUnlockState();
  assert.equal(screen.unlock(st).isNew, true);
  assert.equal(st.bank[2], 0x10);
  assert.equal(m.getEndingField(st.bank, 8), 0);
  assert.equal(m.getEndingField(st.bank, 10), 0);
  assert.throws(() => screen.runCredits(), /no op43/);
});

test('rop4 endingscreen driver: ending 35 is the only drive that reaches credits', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(m.creditsReachable(35, true), true);
  for (const id of [19, 9, 36]) assert.equal(m.creditsReachable(id, id === 35), false);
  assert.equal(m.creditsReachable(36, false), false, 'ending 36 splits credits across chunks: no op43 in the unlock chunk');
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true }), 'credits');
  assert.equal(screen.needsGameoverHold(), false, 'gallery ending holds no gameover');
  const roll = screen.runCredits();
  assert.deepEqual(roll, { op: 43, load: '0x83630', draw: '0x81e2c', key: '0x7e720', free: '0x7ff90', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0' });
  const st = m.createUnlockState();
  assert.equal(screen.unlock(st).isNew, true);
  assert.equal(st.bank[8], 0x01);
  screen.completeText();
  assert.deepEqual(screen.quicksave().frame, [2, 0xd]);
  assert.equal(screen.dismissQuicksave().route, 'continue');
});

test('rop4 endingscreen driver: ending 36 stamps flag192E and names no pixels', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(content.endings[36].scene, 203, 'gallery tail fingerprinted, outside scene banks 0..171');
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  screen.start({ endingId: 36, gameoverInChunk: false, creditsInChunk: false });
  assert.throws(() => screen.runCredits(), /no op43/);
  const copy = screen.overlayCopy();
  assert.equal(copy.imageColumn, null);
  assert.deepEqual(copy.image, { source: 'sprite', defAsset: 'df1535_0', imgAsset: 'df1499_0', columnRegister: 'EventMgr+0x143', frameRegister: 'EventMgr+0x184', endingId: 36 });
  const st = m.createUnlockState();
  const r = screen.unlock(st);
  assert.equal(r.flag192E, 1, 'id 36 stamps gd+0x192E');
  assert.equal(st.flag192E, 1);
  assert.equal(st.bank[9], 0x40);
  assert.equal(r.mission22, false, 'one unlock is not all-40');
});

test('rop4 endingscreen driver: unlock is idempotent and all-40 raises mission 22', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const st = m.createUnlockState();
  for (let id = 0; id < 40; id++) m.applyUnlock(st, id);
  assert.equal(st.mission22, true, 'all-40 loop @0x93000 -> SetMissionSwitch(22,1)');
  assert.equal(st.flag192E, 1);
  assert.equal(m.countUnlocked(st.bank), 40);
  assert.equal(st.bank.length, 11);
  assert.equal(m.applyUnlock(st, 19).isNew, false, 're-unlock is not new');
});

/* --- RoP4 DrawGameOver column source (src/render/rop4/endingscreen.js) ---
 * The ending image is the evt/gameover sprite pair, not a catalog column
 * and not scene-bank pixels: LoadGameOver @0x80f6c binds def 0x5ff (1535)
 * + image 0x5db (1499); DrawGameOver @0x81864 paints action [+0x143]
 * advancing frame [+0x184] per call, rolling per SP_GetMaxFrame; column > 3
 * runs FreeGameOver @0x809a0 ([+0x141] = 0xFF release). No images are
 * opened: only ids, words, counts and counter arithmetic are asserted. */

test('rop4 endingscreen gameover: binding is byte-pinned in the guest', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  assert.equal(m.ROP4_GAMEOVER_SPR_DEF_ID, 1535);
  assert.equal(m.ROP4_GAMEOVER_IMG_ID, 1499);
  assert.equal(m.ROP4_GAMEOVER_DEF_ASSET, 'df1535_0');
  assert.equal(m.ROP4_GAMEOVER_IMG_ASSET, 'df1499_0');
  assert.equal(m.ROP4_LOAD_GAMEOVER_ADDR, 0x80f6c);
  assert.equal(m.ROP4_DRAW_GAMEOVER_ADDR, 0x81864);
  assert.equal(m.ROP4_FREE_GAMEOVER_ADDR, 0x809a0);
  assert.equal(m.ROP4_GAMEOVER_MAX_COLUMN, 3);
  assert.equal(m.ROP4_GAMEOVER_RELEASED, 0xff);
  const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
  assert.ok(fs.existsSync(BIN), 'guest binary absent although the binding cite needs it');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x80f84), 0xe3a02e5f, 'LoadGameOver @0x80f84: mov r2,#0x5f0 (def 1535)');
  assert.equal(w32(0x80f88), 0xe3a03e5d, 'LoadGameOver @0x80f88: mov r3,#0x5d0 (img base 1499)');
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver @0x809b8: strb release to [+0x141]');
  // Both assets exist in the manifest; the def parses as the evt/gameover
  // sprite (4 actions) in the committed sprite census.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
  const names = new Set(manifest.records.map((r) => r.name));
  assert.ok(names.has('df1535_0'), 'gameover def record exists');
  assert.ok(names.has('df1499_0'), 'gameover image record exists');
  const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  const g = parsed.sprites['1535'];
  assert.equal(g.family, 'evt/gameover');
  assert.equal(g.imgBase, 1499, 'n==1: image id is the base verbatim');
  assert.equal(g.actions.length, 4, 'four columns for +0x143 values 0..3');
  const spec = JSON.parse(fs.readFileSync(path.join(FIX, 'gameover-columns.json'), 'utf8'));
  assert.deepEqual(spec.actions.maxFrames, g.actions.map((a) => a[1][0][1].length - 1));
});

test('rop4 endingscreen gameover: overlay resolves for reachable-and-draining endings 19 and 9', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  // Both are death shape (op26 + op111 in the same draining chunk:
  // bank:358:F3 and scene:104:F4 per the sequence tests above), so both
  // hold the same shared gameover sprite while draining.
  for (const id of [19, 9]) {
    const screen = new m.RoP4EndingScreen({ endings: content.endings });
    screen.start({ endingId: id, gameoverInChunk: true, creditsInChunk: false });
    const copy = screen.overlayCopy();
    assert.equal(copy.imageColumn, null, `ending ${id}: catalog carries no image column`);
    assert.equal(copy.drawGameOverColumns, 'action(EventMgr+0x143) of df1535_0');
    assert.deepEqual(copy.image, {
      source: 'sprite',
      defAsset: 'df1535_0',
      imgAsset: 'df1499_0',
      columnRegister: 'EventMgr+0x143',
      frameRegister: 'EventMgr+0x184',
      endingId: id,
    });
  }
});

test('rop4 endingscreen gameover: counter drain walks 4 columns then releases', async () => {
  const m = await import('../src/render/rop4/endingscreen.js');
  const spec = JSON.parse(fs.readFileSync(path.join(FIX, 'gameover-columns.json'), 'utf8'));
  const maxFrames = spec.actions.maxFrames;
  assert.deepEqual(maxFrames, [6, 15, 39, 4]);
  // LoadGameOver zeroes both counters (@0x80fa8 / @0x809d8): column 0 frame 0.
  let st = { column: 0, frame: 0 };
  let pumps = 0;
  const seen = [];
  while (true) {
    const r = m.advanceGameOver({ column: st.column, frame: st.frame, maxFrame: maxFrames[st.column] });
    pumps++;
    st = r;
    if (r.released) break;
    if (r.frame === 0) seen.push(r.column);
    assert.ok(pumps < 1000, 'drain terminates');
  }
  assert.deepEqual(seen, [1, 2, 3], 'columns roll 0 -> 1 -> 2 -> 3');
  assert.deepEqual(st, { column: 4, frame: 0, released: true }, 'past column 3 the native tail frees');
  assert.equal(pumps, 7 + 16 + 40 + 5, 'every frame of every action is shown once (68 pumps)');
  // Unit pins: increment stores first (@0x818f8-904), roll on overflow (@0x81920-938).
  assert.deepEqual(m.advanceGameOver({ column: 0, frame: 0, maxFrame: 6 }), { column: 0, frame: 1, released: false });
  assert.deepEqual(m.advanceGameOver({ column: 0, frame: 6, maxFrame: 6 }), { column: 1, frame: 0, released: false });
  assert.deepEqual(m.advanceGameOver({ column: 3, frame: 4, maxFrame: 4 }), { column: 4, frame: 0, released: true });
  assert.throws(() => m.advanceGameOver({ column: 0, frame: 256, maxFrame: 6 }), RangeError);
  assert.throws(() => m.advanceGameOver({ column: -1, frame: 0, maxFrame: 6 }), RangeError);
});
