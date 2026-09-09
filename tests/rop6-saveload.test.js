/** Pack-6 in-game Save / Load (gap G2): the form-17 twins, the Show rule, the
 * dead touch band, the task-0x24 legs, the load confirm, state-6 intent.
 *
 * Owns ONLY this file. Drives the real shipped bytes: form 17
 * (`blobs/gameui.png/1_16.bin`), form 3 (popup cells), the xlsx pool
 * (SET_07 rows 184/185/186), sprite sets 80/81 (rest/hide frames). Geometry
 * and strings are blob-exact; taps run the real runtime hit-test; pixels are
 * counted on a software raster (a blank buffer fails). Guest cites live in
 * `.analysis/rop6/audit/CG-saveload.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6AbsoluteRects } from '../src/ui/rop6/screens.js';
import { mountRoP6Popup } from '../src/ui/rop6/popup.js';
import {
  mountRoP6SaveLoad,
  tapRoP6SaveLoad,
  proveRoP6SaveLoadDead,
  pressRoP6Save,
  pressRoP6Load,
  tapRoP6SaveLoadPopup,
  backRoP6SaveLoad,
  stepRoP6SaveLoad,
  noteRoP6SaveLoadCancel,
  roP6SaveLoadCreateArg,
  roP6SaveLoadShown,
  roP6SaveLeg,
  roP6LoadLeg,
  roP6SaveLoadText,
  roP6SaveLoadCornerVisible,
  ROP6_SAVELOAD_FORM_ID,
  ROP6_SAVELOAD_TEXT_ROWS,
  ROP6_SAVELOAD_MEMBERS,
  RoP6SaveLoadError,
} from '../src/ui/rop6/saveload.js';
import {
  planRoP6SaveLoadCorner,
  paintRoP6SaveLoadCorner,
} from '../src/render/rop6/saveload-paint.js';
import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../src/game/rop6/tables.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { rop6SpriteGroupSlots } from '../src/game/rop6/boot.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const A6 = path.join(here, '..', 'public', 'assets6');
const BLOB17 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_16.bin')));
const FORM3 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_2.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const TABLES = parseRoP6Tables(new Uint8Array(
  fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin')),
));

function form17() {
  return parseRoP6Form(BLOB17, { formIndex: ROP6_SAVELOAD_FORM_ID - 1 });
}
function popupMount() {
  return mountRoP6Popup(parseRoP6Form(FORM3, { formIndex: 2 }), FORM3, INFO);
}
function mount(opts = {}) {
  return mountRoP6SaveLoad({
    form: form17(), tables: TABLES, popupMount: popupMount(), ...opts,
  });
}
function centerOf(op) {
  return { x: op.x + (op.w >> 1), y: op.y + (op.h >> 1) };
}
function makeCtx() {
  const calls = [];
  let ink = 0;
  return {
    calls,
    setFill(s) { calls.push({ t: 'fill', s }); },
    fillRect(x, y, w, h) { calls.push({ t: 'rect', x, y, w, h }); ink += Math.max(0, w) * Math.max(0, h); },
    drawImage(a, x, y, w, h) { calls.push({ t: 'img', x, y, w, h }); ink += Math.max(0, w) * Math.max(0, h); },
    text() { calls.push({ t: 'text' }); },
    ink: () => ink,
  };
}

test('rop6 saveload: the corner members pin blob offsets, ids, words, rects', () => {
  const form = form17();
  assert.equal(form.formId, 17);
  const abs = rop6AbsoluteRects(form);
  const byOff = (off) => form.regOrder.find((c) => c.offset === off);
  const rows = [
    ['saveSprite', 1352, 18, 0x400001, 'SpriteGroup'],
    ['loadSprite', 1436, 19, 0x400001, 'SpriteGroup'],
    ['saveTwin', 2708, 35, 0x4001, 'Panel'],
    ['loadTwin', 2740, 36, 0x4001, 'Panel'],
    ['cancelTwin', 2516, 29, 0x4001, 'Panel'],
  ];
  for (const [key, off, id16, idWord, kind] of rows) {
    const m = ROP6_SAVELOAD_MEMBERS.find((r) => r.key === key);
    const c = byOff(off);
    assert.ok(c, `${key} registered`);
    assert.equal(c.id16, id16, `${key} id16`);
    assert.equal(c.idWord >>> 0, idWord, `${key} idWord`);
    assert.equal(c.kindName, kind, `${key} kind`);
    assert.deepEqual(abs.get(off), m.abs, `${key} absolute rect`);
  }
  // Sprites: bit14 clear (never leaf-hittable @0x1b838e); twins: bit14 set.
  for (const key of ['saveSprite', 'loadSprite']) {
    const m = ROP6_SAVELOAD_MEMBERS.find((r) => r.key === key);
    assert.equal(m.idWord & 0x4000, 0, `${key} bit14 clear`);
  }
  for (const key of ['saveTwin', 'loadTwin']) {
    const m = ROP6_SAVELOAD_MEMBERS.find((r) => r.key === key);
    assert.notEqual(m.idWord & 0x4000, 0, `${key} bit14 set`);
  }
});

test('rop6 saveload: sprites reference real sets with rest + hide frames', () => {
  const form = form17();
  const byOff = (off) => form.regOrder.find((c) => c.offset === off);
  const sets = {};
  for (const [off, set] of [[1352, 81], [1436, 80]]) {
    const slots = rop6SpriteGroupSlots(byOff(off));
    assert.deepEqual(slots.map((s) => s.set), [set, set, set, set], `@${off} sets`);
    assert.deepEqual(slots.map((s) => s.data), [1, 0, 2, 3], `@${off} state datas`);
    if (!sets[set]) {
      const raw = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`)));
      sets[set] = parseRoP6SpriteSet(raw, set);
    }
    const ss = sets[set];
    assert.ok(ss.spriteDatas[1] && ss.spriteDatas[1].cuts.length === 9, `set ${set} data 1 = 9 rest cuts`);
    assert.ok(ss.spriteDatas[2] && ss.spriteDatas[2].cuts.length === 10, `set ${set} data 2 = 10 hide cuts`);
  }
});

test('rop6 saveload: the Show rule per entry point ([0x1bc] byte)', () => {
  // choice: EventSelect passes 1 → hidden. scene: [GameUtilSave+0x36].
  // inven: [InvenGame+0x4b8]^1 (type 1 → shown).
  assert.equal(roP6SaveLoadCreateArg({ openedFrom: 'choice' }), 1);
  assert.equal(roP6SaveLoadCreateArg({ openedFrom: 'scene', saveLocked: 0 }), 0);
  assert.equal(roP6SaveLoadCreateArg({ openedFrom: 'scene', saveLocked: 7 }), 1);
  assert.equal(roP6SaveLoadCreateArg({ openedFrom: 'inven', invenType: 1 }), 0);
  assert.equal(roP6SaveLoadCreateArg({ openedFrom: 'inven', invenType: 0 }), 1);
  assert.equal(roP6SaveLoadShown({ openedFrom: 'scene' }), true);
  assert.equal(roP6SaveLoadShown({ openedFrom: 'choice' }), false);
  assert.throws(() => roP6SaveLoadCreateArg({ openedFrom: 'hud' }), RoP6SaveLoadError);
  const s = mount({ openedFrom: 'inven', invenType: 1 });
  assert.equal(s.createArg, 0);
  assert.equal(s.shown, true);
  assert.throws(() => mountRoP6SaveLoad({ form: form17(), openedFrom: 'nope' }), RoP6SaveLoadError);
  assert.throws(() => mountRoP6SaveLoad({ form: { formId: 3 } }), RoP6SaveLoadError);
});

test('rop6 saveload: no design point taps a save/load cell (dead band)', () => {
  const s = mount({ openedFrom: 'scene' });
  const proof = proveRoP6SaveLoadDead(s);
  assert.deepEqual(proof, {
    saveSprite: null, loadSprite: null, saveTwin: null, loadTwin: null,
  });
  // Sweep both sprite rects on a 7px grid through the REAL tap: no tap may
  // resolve a save/load offset, and any twin-band tap names the refusal.
  const dead = new Set([1352, 1436, 2708, 2740]);
  let taps = 0;
  for (let x = -3; x < 219; x += 7) {
    for (let y = 0; y < 120; y += 7) {
      const r = tapRoP6SaveLoad(s, x, y);
      taps += 1;
      assert.ok(!dead.has(r.hit), `tap (${x},${y}) must not resolve save/load, hit ${r.hit}`);
      assert.equal(r.intent, null);
    }
  }
  assert.ok(taps > 500, `swept ${taps} taps`);
  // The live cell under the band still answers (AZ tapClose-exactness kept).
  const c = tapRoP6SaveLoad(s, 60, 2);
  assert.equal(c.hit, 2516);
  assert.equal(c.member, 'cancelTwin');
});

test('rop6 saveload: SET_07 rows 184/185/186 carry the three dialog texts', () => {
  const s7 = TABLES.sheets.SET_07;
  assert.equal(s7.stride, 4);
  const rows = [
    [184, 212712, '게임 저장이 완료되었습니다.'],
    [185, 212752, '게임 저장에 실패했습니다.\n다시 시도해 주십시오.'],
    [186, 212820, '최근 저장된 시점으로 돌아갑니다.\n돌아가시겠습니까?'],
  ];
  for (const [row, pool, want] of rows) {
    assert.equal(getRoP6Cell(TABLES, 7, row, 0), pool, `row ${row} pool offset`);
    const str = getRoP6Text(TABLES, pool);
    assert.equal(str, want, `row ${row} text`);
    assert.ok(!str.includes('�'), `row ${row} UTF-8 clean`);
  }
  assert.deepEqual(
    [ROP6_SAVELOAD_TEXT_ROWS.saveOk, ROP6_SAVELOAD_TEXT_ROWS.saveFail, ROP6_SAVELOAD_TEXT_ROWS.loadConfirm],
    [184, 185, 186],
  );
  const s = mount();
  assert.equal(roP6SaveLoadText(s, 184), '게임 저장이 완료되었습니다.');
});

test('rop6 saveload: Save legs — commit + row 184 on success, row 185 only on net fail', () => {
  assert.deepEqual(
    { ...roP6SaveLeg({ netOk: true }), cite: undefined },
    { commit: true, row: 184, short: 0, cite: undefined },
  );
  assert.deepEqual(
    { ...roP6SaveLeg({ netOk: false }), cite: undefined },
    { commit: false, row: 185, short: 0, cite: undefined },
  );
  assert.throws(() => roP6SaveLeg({}), RoP6SaveLoadError);

  const s = mount();
  const ok = pressRoP6Save(s, { netOk: true });
  assert.equal(ok.leg.commit, true);
  assert.equal(s.popupRole, 'save-ok');
  assert.equal(s.popup.short, 0);
  assert.ok(s.popup.visible.includes('_sgButOk'));
  assert.ok(s.popup.visible.includes('_sgCancel'));
  const hit = s.popup.hits.find((h) => h.button === 'ok');
  const p = centerOf(hit);
  const done = tapRoP6SaveLoadPopup(s, p.x, p.y);
  assert.equal(done.done, true);
  assert.equal(done.intent, 'saveload-notice-closed');
  assert.equal(s.popup, null);

  const f = mount();
  const bad = pressRoP6Save(f, { netOk: false });
  assert.equal(bad.leg.commit, false);
  assert.equal(f.popupRole, 'save-fail');
  for (let i = 0; i < 60 && f.popup.phase !== 'shown'; i += 1) stepRoP6SaveLoad(f);
  assert.equal(f.popup.phase, 'shown');
  const back = backRoP6SaveLoad(f);
  assert.equal(back.done, true);
  assert.equal(back.intent, 'saveload-notice-closed');
});

test('rop6 saveload: Load confirm — yes commits + state 6, no/X/back decline', () => {
  assert.deepEqual(
    { ...roP6LoadLeg({ confirm: true }), cite: undefined },
    { load: true, state: 6, cite: undefined },
  );
  assert.deepEqual(
    { ...roP6LoadLeg({ confirm: false }), cite: undefined },
    { load: false, state: null, cite: undefined },
  );

  const s = mount();
  pressRoP6Load(s);
  assert.equal(s.popupRole, 'load-confirm');
  assert.equal(s.popup.short, 1);
  assert.deepEqual(s.popup.buttons, ['yes', 'no', 'cancel']);
  const yes = centerOf(s.popup.hits.find((h) => h.button === 'yes'));
  const go = tapRoP6SaveLoadPopup(s, yes.x, yes.y);
  assert.equal(go.done, true);
  assert.equal(go.intent, 'saveload-load-commit');
  assert.equal(go.leg.state, 6);

  for (const button of ['no', 'cancel']) {
    const m = mount();
    pressRoP6Load(m);
    const p = centerOf(m.popup.hits.find((h) => h.button === button));
    const r = tapRoP6SaveLoadPopup(m, p.x, p.y);
    assert.equal(r.done, true, button);
    assert.equal(r.intent, null, button);
    assert.equal(r.refusal, 'rop6-saveload-load-declined', button);
  }
  const b = mount();
  pressRoP6Load(b);
  for (let i = 0; i < 60 && b.popup.phase !== 'shown'; i += 1) stepRoP6SaveLoad(b);
  const bb = backRoP6SaveLoad(b);
  assert.equal(bb.done, true);
  assert.equal(bb.intent, null);
  assert.throws(() => tapRoP6SaveLoadPopup(mount(), 0, 0), RoP6SaveLoadError);
  assert.throws(() => backRoP6SaveLoad(mount()), RoP6SaveLoadError);
  const busy = mount();
  pressRoP6Load(busy);
  assert.throws(() => pressRoP6Save(busy, { netOk: true }), RoP6SaveLoadError);
  assert.throws(() => pressRoP6Load(busy), RoP6SaveLoadError);
});

test('rop6 saveload: Cancel hides the corner sprites, fires no intent', () => {
  const s = mount({ openedFrom: 'scene' });
  assert.equal(roP6SaveLoadCornerVisible(s), true);
  const n = noteRoP6SaveLoadCancel(s);
  assert.deepEqual(n.animated, ['saveSprite', 'loadSprite']);
  assert.equal(n.cuts, 10);
  assert.equal(n.intent, null);
  assert.equal(roP6SaveLoadCornerVisible(s), false);
  const again = noteRoP6SaveLoadCancel(s);
  assert.deepEqual(again.animated, []);
  const hidden = mount({ openedFrom: 'choice' });
  assert.equal(roP6SaveLoadCornerVisible(hidden), false);
  assert.deepEqual(noteRoP6SaveLoadCancel(hidden).animated, []);
});

test('rop6 saveload: dialog tick delegates; missing lanes refuse, never crash', () => {
  const s = mount();
  assert.equal(stepRoP6SaveLoad(s), s);
  pressRoP6Load(s);
  assert.equal(stepRoP6SaveLoad(s), s);
  const bare = mountRoP6SaveLoad({ form: form17() });
  assert.throws(() => pressRoP6Save(bare, { netOk: true }), RoP6SaveLoadError);
  assert.throws(() => pressRoP6Load(bare), RoP6SaveLoadError);
  assert.throws(() => tapRoP6SaveLoad(null, 0, 0), RoP6SaveLoadError);
});

test('rop6 saveload: corner paint lands ink when shown, nothing when hidden', () => {
  const s = mount({ openedFrom: 'scene' });
  const plan = planRoP6SaveLoadCorner(s);
  assert.equal(plan.shown, true);
  assert.equal(plan.sprites.length, 2);
  assert.deepEqual(plan.sprites.map((p) => [p.set, p.data, p.state, p.frame]), [[81, 1, 0, 0], [80, 1, 0, 0]]);
  assert.deepEqual(plan.sprites[0].rect, { x: -3, y: 0, w: 120, h: 120 });
  assert.deepEqual(plan.sprites[1].rect, { x: 99, y: 0, w: 120, h: 120 });
  assert.equal(plan.anim, null);

  const ctx = makeCtx();
  const res = paintRoP6SaveLoadCorner(ctx, plan, { get: () => null });
  assert.equal(res.ops, 2);
  assert.equal(res.standIn, 2);
  assert.ok(res.ink > 0 && ctx.ink() > 0, 'shown corner inks the raster');

  const art = { opaque: true };
  const ctx2 = makeCtx();
  const res2 = paintRoP6SaveLoadCorner(ctx2, plan, { get: () => art });
  assert.equal(res2.ops, 2);
  assert.equal(res2.standIn, 0);
  assert.ok(ctx2.calls.some((c) => c.t === 'img'), 'real art draws images');

  noteRoP6SaveLoadCancel(s);
  const hid = planRoP6SaveLoadCorner(s);
  assert.equal(hid.shown, false);
  assert.deepEqual(hid.sprites, []);
  assert.deepEqual(hid.anim, { sprites: ['saveSprite', 'loadSprite'], cuts: 10, endsHidden: true });
  const ctx3 = makeCtx();
  const res3 = paintRoP6SaveLoadCorner(ctx3, hid, { get: () => art });
  assert.deepEqual([res3.ops, res3.ink, ctx3.ink()], [0, 0, 0], 'hidden corner paints nothing (blank fails)');
});

// ---------------------------------------------------------------------------
// [P6-C09] The in-game Save/Load legs name the K-lane episode's D file.
// Native oracle (THEATER, file offset = vaddr): InGameMenu::SaveNetCB @0x1c9ea2 ends in
// Save(0, ldrsb [GS+0xa], -1) (the episode of the LIVE store -> SaveDFile(11, epi), so the
// file written is d_%03d of the live episode); InGameMenu::PopupCB_LoadSelect @0x1c9dfe =
// Load(1, -1, -1): LoadAData(3) restores [GS+0xa] (the K episode) and LoadDFile(11, that
// episode) loads ITS file.
// ---------------------------------------------------------------------------

test('rop6 saveload P6-C09 S1: in-game Save writes the live episode\'s D file; in-game Load loads the K-lane episode\'s file (theater bytes + real loop)', async () => {
  const bin = fs.readFileSync(path.join(here, '..', '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.theater.5579f076.arm32'));
  const phoff = bin.readUInt32LE(0x1c);
  const phentsz = bin.readUInt16LE(0x2a);
  let seg = null;
  for (let i = 0; i < bin.readUInt16LE(0x2c) && !seg; i += 1) {
    const p = phoff + i * phentsz;
    if (bin.readUInt32LE(p) === 1) seg = { off: bin.readUInt32LE(p + 4), va: bin.readUInt32LE(p + 8) };
  }
  const at = (va, n) => bin.subarray(va - seg.va + seg.off, va - seg.va + seg.off + n).toString('hex');
  assert.equal(at(0x1c9ea2, 24), '11460f4a10484ff0ff33a2582058126800689 2f90a2026f0'.replace(/ /g, ''), 'SaveNetCB @0x1c9ea2: ldrsb r2,[r2,#0xa] ([GS+0xa]) then Save');
  assert.equal(at(0x1c9dfe, 20), '08484ff0ff320121134678440068006826f07bff', 'PopupCB_LoadSelect @0x1c9dfe: r2 = -1, r1 = 1, r3 = -1, bl Load');
  const { createRoP6Boot, createRoP6PlayLoop } = await import('../src/game/rop6/boot.js');
  const { readRoP6SaveContinueEpis, readRoP6Save, ROP6_SAVE_NS } = await import('../src/game/rop6/save.js');
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  assert.equal(loop.startEpisode({ epiNum: 0 }).refusal, null);
  loop.gameSwitch().setSwitchEvent(100, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'Save in episode 0');
  assert.equal(loop.startEpisode({ epiNum: 1 }).refusal, null);
  loop.gameSwitch().setSwitchEvent(100, 0);
  loop.gameSwitch().setSwitchEvent(200, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'Save in episode 1');
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [0, 1], 'one D file per episode');
  assert.equal(readRoP6Save(storage, { epi: 0 }).gs.getSwitchEvent(100), 1, 'd_000 kept episode 0\'s state');
  assert.equal(readRoP6Save(storage, { epi: 1 }).gs.getSwitchEvent(200), 1, 'd_001 holds episode 1\'s state');
  // the live store diverges, then the in-game Load = Load(1,-1,-1): the K-lane episode (1)
  loop.gameSwitch().setSwitchEvent(200, 0);
  loop.gameSwitch().setSwitchEvent(100, 1);
  const ld = loop.loadManual({ confirm: true });
  assert.equal(ld.loaded, true, JSON.stringify(ld));
  assert.equal(loop.gameSwitch().getSwitchEvent(200), 1, 'the K episode\'s file is the one loaded');
  assert.equal(loop.gameSwitch().getSwitchEvent(100), 0, 'episode 0\'s flag is not in episode 1\'s file');
  assert.equal(loop.gameSwitch().epiNum, 1);
  assert.equal(loop.continueSave().epi, 1, 'the hub Continue names the K-lane episode');
  void ROP6_SAVE_NS;
});
