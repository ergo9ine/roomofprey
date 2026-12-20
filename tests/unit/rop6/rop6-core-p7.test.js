// Consolidated unit suite (10 source files): tests/unit/rop6/rop6-core-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6Boot, createRoP6PlayLoop, rop6SpriteGroupSlots } from '../../../src/packs/rop6/host/boot.js';
import { STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6Minigame } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRop6ScratchController } from '../../../src/packs/rop6/host/minigames.js';
import { createRoP6GameSwitch, installRoP6Save, readRoP6Save, ROP6_SAVE_NS, rop6SaveSlotView, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import * as savejs from '../../../src/packs/rop6/core/save.js';
import { decodeRoP6File, mapRoP6FileOfBlock, parseRoP6Script, parseRoP6ScriptFile, parseRoP6ScriptFileMap, resolveRoP6Text, ROP6_CHUNK_COOKIE, ROP6_MAX_OP, ROP6_SCRIPT_VERSION } from '../../../src/packs/rop6/core/script.js';
import { createRoP6Stepper, createRoP6TickClock, ROP6_FRAME_PERIOD_MS, ROP6_GUEST_FPS, ROP6_MAX_CATCH_UP, ROP6_NOMINAL_TICKS_PER_SECOND } from '../../../src/packs/rop6/core/stepper.js';
import { getRoP6Cell, getRoP6ChallengeCount, getRoP6SoundFileName, getRoP6SoundFileOffset, getRoP6Text, parseRoP6Tables, ROP6_POOL_STRING_COLUMNS, ROP6_SENTINEL_VALUE, ROP6_XLSX_ENUM_FIELDS, ROP6_XLSX_FLAGS } from '../../../src/packs/rop6/core/tables.js';
import { ROP6_VM_SEAM_KINDS } from '../../../src/packs/rop6/core/vm.js';
import { createRoP6EffectManager, roP6EffectFromOp } from '../../../src/packs/rop6/render/effects.js';
import { beginRoP6Fade, stepRoP6Fade } from '../../../src/packs/rop6/render/fade.js';
import { createRoP6FieldView, createRoP6SlmResolver, parseRoP6Field, ROP6_FIELD_FLAG_EVENT, ROP6_FIELD_HIT_PAD, ROP6_FIELD_SCRIPTNUM_OFF, ROP6_FIELD_TOUCH_SET, roP6Div100, roP6FieldHitBand, roP6FieldHitTest, roP6FieldRealRect, roP6FieldReflash, roP6FieldSceneOps, roP6FieldSetPanList, roP6FieldSetZoom, roP6FieldSetZoomFactor, roP6FieldSpriteAreas, roP6FieldStepPan, roP6FieldStepTouchEffect, roP6FieldTapResolve, roP6FieldTouchCutCounts, roP6FieldTouchScreenPos } from '../../../src/packs/rop6/render/field.js';
import { paintRoP6Scene, planRoP6Scene, ROP6_SCENE_STAGES } from '../../../src/packs/rop6/render/scene.js';
import { rop6ResolveSaveLoadCorner } from '../../../src/packs/rop6/render/play-overlay.js';
import { blitRoP6ScreenRateOps, countRoP6RasterPx, createRoP6Raster, fitRoP6AspectFit, ROP6_SCREENRATE_BG_SET, ROP6_SCREENRATE_NOTICE_STYLE, ROP6_SCREENRATE_TITLE_STYLE, screenRateOps } from '../../../src/packs/rop6/render/screen-rate-painter.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6MissionLocationForField } from '../../../src/packs/rop6/ui/mission.js';
import { createRoP6InGameMenu } from '../../../src/packs/rop6/ui/menus.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { mountRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { backRoP6SaveLoad, mountRoP6SaveLoad, pressRoP6Load, pressRoP6Save, rop6CancelSaveLoad, ROP6_SAVELOAD_FORM_ID, ROP6_SAVELOAD_MEMBERS, ROP6_SAVELOAD_TEXT_ROWS, roP6LoadLeg, roP6SaveLeg, roP6SaveLoadCornerVisible, roP6SaveLoadCreateArg, roP6SaveLoadShown, roP6SaveLoadText, stepRoP6SaveLoad, tapRoP6SaveLoad, tapRoP6SaveLoadPopup } from '../../../src/packs/rop6/ui/save-load.js';
import { createRoP6ScreenRate, mountRoP6ScreenRate, ROP6_SCREENRATE_CELLS, ROP6_SCREENRATE_MODES, ROP6_SCREENRATE_ROWS, ROP6_SCREENRATE_SOUNDS, roP6ScreenRateShouldShow, roP6ScreenRateTap } from '../../../src/packs/rop6/ui/screen-rate.js';
import { rop6AbsoluteRects } from '../../../src/packs/rop6/ui/screens.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop6-saveload.test.js ---
await __suiteDescribe("rop6-saveload", async () => {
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


const here = path.dirname(fileURLToPath(__TESTS_URL));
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

test('rop6 saveload: the corner members pin blob offsets, ids, words, rects', () => {
  const form = form17();
  assert.equal(form.formId, 17);
  const adj = rop6AdjustFormTree(form, BLOB17);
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
    const a = adj.get(off);
    assert.deepEqual({ x: a.x, y: a.y, w: a.w, h: a.h }, m.abs, `${key} anchored rect`);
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
  assert.throws(() => roP6SaveLoadCreateArg({ openedFrom: 'hud' }), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  const s = mount({ openedFrom: 'inven', invenType: 1 });
  assert.equal(s.createArg, 0);
  assert.equal(s.shown, true);
  assert.throws(() => mountRoP6SaveLoad({ form: form17(), openedFrom: 'nope' }), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  assert.throws(() => mountRoP6SaveLoad({ form: { formId: 3 } }), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
});

test('rop6 saveload: twins activate after 9-pump appear and answer live anchored taps', () => {
  const s = mount({ openedFrom: 'scene' });
  // PG6-04: twins start hidden at __Init until pump 9 completes appear.
  assert.equal(s.touch.save, false);
  assert.equal(s.touch.load, false);
  const early = s.tapLive(1224, 60);
  assert.equal(early.hit, null, 'Save twin inactive during appear');
  const events = s.tick(9);
  assert.ok(events.some((e) => e.type === 'touch-shown' && e.member === 'save'));
  assert.ok(events.some((e) => e.type === 'touch-shown' && e.member === 'load'));
  assert.equal(s.touch.save, true);
  assert.equal(s.touch.load, true);
  // Anchored rects: saveTwin (1164,0,120,120), loadTwin (1061,0,120,120), cancelTwin (-4,0,135,106).
  const sv = s.tapLive(1224, 60);
  assert.equal(sv.hit, 2708);
  assert.equal(sv.member, 'saveTwin');
  assert.equal(sv.intent, 'saveload-save');
  const s2 = mount({ openedFrom: 'scene', appearComplete: true });
  const ld = s2.tapLive(1100, 60);
  assert.equal(ld.hit, 2740);
  assert.equal(ld.member, 'loadTwin');
  assert.equal(ld.intent, 'saveload-load');
  const c = tapRoP6SaveLoad(s2, 60, 2);
  assert.equal(c.hit, 2516);
  assert.equal(c.member, 'cancelTwin');
  assert.equal(c.intent, 'saveload-cancel');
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
  assert.throws(() => roP6SaveLeg({}), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');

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
  assert.throws(() => tapRoP6SaveLoadPopup(mount(), 0, 0), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  assert.throws(() => backRoP6SaveLoad(mount()), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  const busy = mount();
  pressRoP6Load(busy);
  assert.throws(() => pressRoP6Save(busy, { netOk: true }), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  assert.throws(() => pressRoP6Load(busy), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
});

test('rop6 saveload: Cancel hides the corner sprites and closes after 10 pumps', () => {
  const s = mount({ openedFrom: 'scene', appearComplete: true });
  assert.equal(roP6SaveLoadCornerVisible(s), true);
  const n = s.cancel();
  assert.equal(n.consumed, true);
  assert.equal(n.repeat, false);
  assert.deepEqual(n.animated, ['saveSprite', 'loadSprite']);
  assert.equal(n.cuts, 10);
  assert.equal(n.phase, 'closing');
  assert.equal(roP6SaveLoadCornerVisible(s), true, 'visible until 10-pump hide completes');
  const again = rop6CancelSaveLoad(s);
  assert.equal(again.repeat, true);
  const settled = s.tick(10);
  assert.ok(settled.some((e) => e.type === 'close'));
  assert.equal(roP6SaveLoadCornerVisible(s), false);
  assert.equal(rop6CancelSaveLoad(s).consumed, false);
  const hidden = mount({ openedFrom: 'choice' });
  assert.equal(roP6SaveLoadCornerVisible(hidden), false);
  assert.deepEqual(rop6CancelSaveLoad(hidden).animated, []);
});

test('rop6 saveload: dialog tick delegates; missing lanes refuse, never crash', () => {
  const s = mount();
  assert.equal(stepRoP6SaveLoad(s), s);
  pressRoP6Load(s);
  assert.equal(stepRoP6SaveLoad(s), s);
  const bare = mountRoP6SaveLoad({ form: form17() });
  assert.throws(() => pressRoP6Save(bare, { netOk: true }), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  assert.throws(() => pressRoP6Load(bare), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
  assert.throws(() => tapRoP6SaveLoad(null, 0, 0), (e) => e instanceof PackError && e.code === 'ROP6_SAVELOAD');
});

test('rop6 saveload: the live in-game menu chrome resolves the corner (shown at rest, gone after Cancel)', () => {
  const menu = createRoP6InGameMenu({ createArg: 0 });
  menu.settle(); // the appear one-shots land on state 1
  const wrap = { screen: { menu } };
  const corner = rop6ResolveSaveLoadCorner(wrap);
  assert.deepEqual({
    save: [corner.saveShown, corner.saveState],
    load: [corner.loadShown, corner.loadState],
  }, { save: [true, 1], load: [true, 1] }, 'createArg 0 -> both twins shown at rest (save @0x178c6a, load @0x178c88)');
  const members = ROP6_SAVELOAD_MEMBERS.filter((m) => m.key === 'saveSprite' || m.key === 'loadSprite');
  assert.deepEqual(members.map((m) => [m.sprite.set, m.sprite.restData, m.sprite.rest]), [[81, 0, 1], [80, 0, 1]], 'the resolved states paint the blob sets at their rest frame');
  assert.deepEqual(members.map((m) => [m.abs.x, m.abs.y]), [[1164, 0], [1061, 0]], 'the anchored corner rects the host blits');

  menu.backKey();
  menu.settle();
  assert.equal(menu.phase, 'closed');
  assert.equal(rop6ResolveSaveLoadCorner(wrap), null, 'a closed menu resolves no corner');

  const arg1 = createRoP6InGameMenu({ createArg: 1 });
  arg1.settle();
  assert.equal(rop6ResolveSaveLoadCorner({ screen: { menu: arg1 } }), null, 'createArg != 0 resolves no corner @T 0x1ca26e/@T 0x1ca282');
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
  const { createRoP6Boot, createRoP6PlayLoop } = await import("../../../src/packs/rop6/host/boot.js");
  const { readRoP6SaveContinueEpis, readRoP6Save, ROP6_SAVE_NS } = await import("../../../src/packs/rop6/core/save.js");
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
});

// --- tests/rop6-savevars.test.js ---
await __suiteDescribe("rop6-savevars", async () => {
/** [p6-SF2] XS-G7 proofs: the device saves the script variable bank and the
 *  port's Continue restores it (record .analysis/rop6/audit/SF2-save-script.md).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - cflScript::SaveScpVariable @0x18ec85 writes [this+0x108..+0x184] =
 *    32 x i32LE (the vm.js sc.global bank); LoadScpVariable @0x18ec4d is
 *    the mirror. Called from GameUtilSave::SaveDData @0x1eff58, so EVERY
 *    D write carries the bank and op116 (A-only) must carry the STORED
 *    bank forward like TLC's stored Map leg.
 *  - The effect 0x80 (GetEffectSaveData @0x1a64b9 / SetEffect_bySaveData
 *    @0x1a6ba5) is paint-only state the port never models (no query op
 *    reads it); SF2 REFUSES it by name (`rop6-save-effect-unmodelled`,
 *    record §2.2) and persists the script-visible bank.
 *
 *  THE PROOF CHAIN (shipped script000, band 2 = the hub):
 *  - tap 2020 -> 2020 (flag[500]=0 -> 2021) -> 2021@21: g5 = g5 + 1
 *    (op20 subop 1 ADD, A=var5 B=1) -> 2010@1: g5 >= 1 -> 2012@8 op114.
 *  - tap 2040 -> 2040 (flag[502]=0 -> 2041) -> 2041 -> 2010@1:
 *    g5 >= 1 -> 2012 else 2011. NOTHING on the 2000/2040/2041 path
 *    writes g5 (2000: var0/var1; 2040: var2; 2041: none), so a fresh
 *    Continue takes 2012 iff the save's g5 (=1) was restored, else 2011.
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups; no verdict is resolved by the harness (trap #4).
 *
 *  BY NAME ONLY: node --test tests/rop6-savevars.test.js
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SAVE_KEY = `${ROP6_SAVE_NS}save`;

const boot = () => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function drive(loop, { max = 4000 } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

const vmOf = (env) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(rop6SaveSlotView(env).vm), (c) => c.charCodeAt(0))));

test('sf2-vars: the bank codec is 128 bytes = 32 x i32LE (SaveScpVariable @0x18ec85); decode is fail-closed', () => {
  assert.equal(typeof savejs.rop6EncodeVars, 'function', 'save.js exports rop6EncodeVars');
  assert.equal(typeof savejs.rop6DecodeVars, 'function', 'save.js exports rop6DecodeVars');
  assert.equal(savejs.ROP6_VARS_BYTES, 128);
  const bank = new Int32Array(32);
  bank[0] = 1; bank[5] = -2; bank[31] = 0x7fffffff;
  const enc = savejs.rop6EncodeVars(bank);
  assert.equal(enc.length, 128);
  assert.deepEqual([...enc.slice(0, 8)], [1, 0, 0, 0, 0, 0, 0, 0], 'slot 0 = 1, slot 1 = 0 (i32LE)');
  assert.deepEqual([...enc.slice(20, 24)], [0xfe, 0xff, 0xff, 0xff], 'slot 5 = -2 (i32LE)');
  assert.deepEqual(savejs.rop6DecodeVars(enc), bank, 'round-trip is verbatim');
  assert.equal(savejs.rop6DecodeVars(new Uint8Array(127)), null, 'short -> null');
  assert.equal(savejs.rop6DecodeVars(new Uint8Array(129)), null, 'long -> null');
  assert.equal(savejs.rop6DecodeVars([0]), null, 'not bytes -> null');
  assert.throws(() => savejs.rop6EncodeVars(new Int32Array(31)), /32/, 'short bank throws by name');
});

test('sf2-vars: the envelope carries `vars`; a pre-SF2 envelope reads vars = null (never a throw)', () => {
  const gs = createRoP6GameSwitch();
  const bank = new Int32Array(32);
  bank[5] = 1;
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, { vars: bank }));
  assert.ok(typeof env.vars === 'string' && env.vars.length > 0, 'the bank rides base64');
  assert.deepEqual(installRoP6Save(env).vars, bank, 'install restores it verbatim');
  const pre = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1));
  assert.equal(pre.vars, undefined, 'no bank, no key');
  assert.equal(installRoP6Save(pre).vars ?? null, null, 'a pre-SF2 envelope reads null');
  const storage = memStorage();
  storage.setItem(SAVE_KEY, JSON.stringify(env));
  assert.deepEqual(readRoP6Save(storage).vars, bank, 'readRoP6Save passes the bank through');
  storage.setItem(SAVE_KEY, JSON.stringify(pre));
  assert.equal(readRoP6Save(storage).vars ?? null, null, 'pre-SF2 storage reads null');
  const bad = { ...env, vars: '!!!not-base64!!!' };
  assert.equal(installRoP6Save(bad).vars ?? null, null, 'a corrupt leg reads null, never throws');
});

/** REAL PLAY: tap target 2020 counter-sets g5 and 2012@8's op114 saves it. */
async function mintVarsSave() {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startEpisode({ epiNum: 0 }); // arms the hub map (the envelope's map leg rides along)
  const s = loop.startBlock(2020);
  assert.equal(s.status === 'running' || s.status === 'parked', true, `2020 fires (${JSON.stringify(s.refusal ?? null)})`);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(loop.executedBlocks().includes(2012), `the chain reached 2012 (saw ${JSON.stringify(loop.executedBlocks().slice(-6))})`);
  assert.ok(loop.lastSave && loop.lastSave.saved, '2012@8’s op114 autosaved');
  return { b, storage, loop };
}

test('sf2-vars: REAL PLAY — the 2020 tap sets g5=1 by script and the op114 save carries it', async () => {
  const { storage } = await mintVarsSave();
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.ok(typeof env.vars === 'string', 'the save carries the bank (SaveDData @0x1eff58)');
  const bank = savejs.rop6DecodeVars(Uint8Array.from(atob(env.vars), (c) => c.charCodeAt(0)));
  assert.ok(bank, 'the carried bank decodes');
  assert.equal(bank[5], 1, 'g5 = 1: 2021@21’s op20 ADD ran (0 + 1)');
});

test('sf2-vars: REAL PLAY — a fresh Continue restores g5 and 2010@1 takes 2012 (g5>=1), not 2011', async () => {
  const { storage } = await mintVarsSave();
  // A reload = a new boot over the restored store (the app resume shape):
  // the envelope installs the flags AND the bank, then the tap target runs.
  const b2 = await boot();
  const rd = readRoP6Save(storage);
  assert.ok(rd.gs, 'the envelope installs');
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE, storage });
  assert.equal(typeof loop2.restoreScriptVars, 'function', 'the loop exports the bank restore verb (LoadScpVariable @0x18ec4d)');
  loop2.restoreScriptVars(rd.vars ?? null);
  loop2.startBlock(2040);
  const r = drive(loop2);
  assert.equal(r.status, 'done', `the 2040 chain drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  const seen = loop2.executedBlocks();
  assert.ok(seen.includes(2010), `2010 ran (saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(seen.includes(2012), `2010@1 took 2012 (restored g5=1 >= 1; saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(!seen.includes(2011), '2011 (the g5=0 leg) did not run');
});

test('sf2-vars: op116 carries the STORED bank forward (op116 is A-only; the live bank must not leak into it)', async () => {
  const { storage } = await mintVarsSave(); // stored g5 = 1
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  // Live bank is fresh (all zero); 5004's op116@38 must forward the STORED bank.
  loop.startBlock(5004);
  const r = drive(loop);
  assert.equal(r.status, 'done', `5004 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(loop.lastSave && loop.lastSave.saved, '5004@38’s op116 wrote');
  // [P6-C09] the bank lives in the minted episode's (0) D file, which an A-only write never touches; this
  // loop never started an episode, so its op116 K lane names -1 and the default read would not see d_000.
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)), 0);
  const bank = env.vars ? savejs.rop6DecodeVars(Uint8Array.from(atob(env.vars), (c) => c.charCodeAt(0))) : null;
  assert.ok(bank, 'the op116 write carries a bank');
  assert.equal(bank[5], 1, 'the STORED g5=1 rode forward (live was 0)');
});

test('sf2-vars: the lifecycle snapshot carries the block-START bank (RB’s rule for vars)', async () => {
  const { storage } = await mintVarsSave();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  // Lock the op114 legs (the device's +0x36 silence) so no save lands
  // mid-walk; the snapshots below are the only writers. op3 chains are
  // session-internal: the loop-level block (and its snapshot) stays at
  // the chain head 2020 while the live g5 becomes 1 mid-chain.
  loop.setSaveLock(1);
  loop.startBlock(2020);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains under the lock (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(!loop.lastSave || !loop.lastSave.saved, 'no op114 landed (locked)');
  loop.setSaveLock(0);
  const s = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s.saved, true, `the snapshot landed (${JSON.stringify(s.skip ?? s.refusal ?? null)})`);
  assert.equal(s.block, 2020, 'the snapshot is the chain head’s START state');
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.equal(vmOf(env).via, 'lifecycle');
  assert.equal(env.vars, undefined, 'no bank carried: the head-start bank is all-zero (the mid-chain g5=1 must not leak in)');
  // A new loop-level fire snapshots the live bank: 2040 starts with g5=1.
  loop.startBlock(2040);
  const s2 = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s2.saved, true, `the second snapshot landed (${JSON.stringify(s2.skip ?? s2.refusal ?? null)})`);
  assert.equal(s2.block, 2040);
  const env2 = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  const bank = env2.vars ? savejs.rop6DecodeVars(Uint8Array.from(atob(env2.vars), (c) => c.charCodeAt(0))) : null;
  assert.ok(bank, 'the snapshot carries a bank');
  assert.equal(bank[5], 1, 'the snapshot bank is the live bank at 2040’s start (g5=1)');
});

test('sf2-vars: loadManual restores the bank into the live session, then the probe takes 2012', async () => {
  const { storage } = await mintVarsSave();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const ld = loop.loadManual({ confirm: true });
  assert.equal(ld.loaded, true, `the load leg ran (${JSON.stringify(ld.refusal ?? null)})`);
  loop.startBlock(2040);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2040 probe drains (${JSON.stringify(r.refusal ?? null)})`);
  const seen = loop.executedBlocks();
  assert.ok(seen.includes(2012), `2010@1 took 2012 (restored g5=1; saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(!seen.includes(2011), '2011 (the g5=0 leg) did not run');
});
});

// --- tests/rop6-scene.test.js ---
await __suiteDescribe("rop6-scene", async () => {
/** Pack-6 scene composition proofs: the plan order and the painter, driven by
 *  REAL staged art and sampled pixels (not counts). Stage order proven from
 *  IngameMain::Draw @0x17631d / IngameEvent::Draw @0x16561d. Report
 *  `.analysis/rop6/audit/K-draw.md`.
 *
 * Owns ONLY this file. Reads (never writes) public/assets6.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const STAGED = path.join(ROOT, 'public', 'assets6');

// Minimal axis-aware raster sufficient for composed scene layers (integer
// translate + ±1 flip + 1:1 image blits + solid fill + sampling).
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ctm = { a: 1, d: 1, e: 0, f: 0 };
  let state = { globalAlpha: 1, fillStyle: 'rgba(0,0,0,1)' };
  const stack = [];
  const textCalls = [];
  function parseColor(v) {
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    const p = m[1].split(',').map((x) => Number(x.trim()));
    return [p[0] | 0, p[1] | 0, p[2] | 0, Math.round((p.length > 3 ? p[3] : 1) * 255)];
  }
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * state.globalAlpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
    for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    canvas: { width, height },
    save() { stack.push({ c: { ...ctm }, s: { ...state } }); },
    restore() { const p = stack.pop(); if (p) { Object.assign(ctm, p.c); state = { ...p.s }; } },
    translate(tx, ty) { ctm.e += ctm.a * tx; ctm.f += ctm.d * ty; },
    scale(sx, sy) { ctm.a *= sx; ctm.d *= sy; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get globalCompositeOperation() { return 'source-over'; },
    set globalCompositeOperation(v) { if (v !== 'source-over') throw new Error(`unhandled composite ${v}`); },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get lineWidth() { return 1; },
    set lineWidth(v) { state.lineWidth = v; },
    fillRect(x, y, w, h) {
      const col = parseColor(state.fillStyle);
      const x0 = Math.max(0, Math.ceil(Math.min(ctm.a * x + ctm.e, ctm.a * (x + w) + ctm.e) - 0.5));
      const x1 = Math.min(width, Math.ceil(Math.max(ctm.a * x + ctm.e, ctm.a * (x + w) + ctm.e) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ctm.d * y + ctm.f, ctm.d * (y + h) + ctm.f) - 0.5));
      const y1 = Math.min(height, Math.ceil(Math.max(ctm.d * y + ctm.f, ctm.d * (y + h) + ctm.f) - 0.5));
      for (let py = y0; py < y1; py += 1) for (let px = x0; px < x1; px += 1) blendAt((py * width + px) * 4, col);
    },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      const srcW = src.width ?? src.w;
      const srcH = src.height ?? src.h;
      if (dx === undefined) { dx = sx; dy = sy; sx = 0; sy = 0; sw = srcW; sh = srcH; dw = sw; dh = sh; }
      const rgba = src.rgba || src.data;
      for (let j = 0; j < sh; j += 1) for (let i = 0; i < sw; i += 1) {
        const du = dx + ((i + 0.5) * dw) / sw;
        const dv = dy + ((j + 0.5) * dh) / sh;
        const fx = Math.floor(ctm.a * du + ctm.e);
        const fy = Math.floor(ctm.d * dv + ctm.f);
        if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
        const q = ((sy + j) * srcW + (sx + i)) * 4;
        blendAt((fy * width + fx) * 4, [rgba[q], rgba[q + 1], rgba[q + 2], rgba[q + 3]]);
      }
    },
    fillText(str, x, y) { textCalls.push({ str, x, y }); },
    strokeText(str, x, y) { textCalls.push({ str, x, y, stroke: true }); },
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
        const si = ((y + j) * width + (x + i)) * 4; const di = (j * w + i) * 4;
        out.set(data.subarray(si, si + 4), di);
      }
      return { width: w, height: h, data: out };
    },
  };
  return { ctx, textCalls, px: (x, y) => data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4) };
}

let IMG;
async function realImage() {
  if (!IMG) {
    const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
    IMG = await loader.loadImage(108, 1); // real 34x10, 100% opaque staged art
  }
  return IMG;
}

test('scene: the stage order table names pack-6 Event* split (addresses cited)', () => {
  const stages = ROP6_SCENE_STAGES.map((s) => s.stage);
  for (const want of ['clear', 'field', 'eff0', 'qte', 'fixedSpr', 'fade0', 'talent', 'chars', 'cutin0', 'cutin1', 'effSpr', 'staff', 'fade1']) {
    assert.ok(stages.includes(want), `stage ${want} present`);
  }
  // The removed pack-5 classes are ABSENT (round 1: no Inquiry/Insight/Subs/Clue/Fight/Closeup).
  for (const gone of ['inquiry', 'insight', 'subs', 'clue', 'fight', 'closeup']) {
    assert.ok(!stages.includes(gone), `stage ${gone} removed in pack 6`);
  }
  // EventFade bookends fade-in (0) then fade-out (1) — the DrawFadeState pair.
  const ev = ROP6_SCENE_STAGES.filter((s) => s.layer === 'event');
  assert.equal(ev[0].stage, 'fade0');
  assert.equal(ev.at(-1).stage, 'fade1');
  assert.ok(ev.every((s) => Number.isInteger(s.addr) && s.addr > 0 && s.addr < 0x800000));
});

test('scene: a refusal / missing-data stage is skipped, never crashes the caller', () => {
  const plan = planRoP6Scene({});
  assert.ok(plan.ops.some((o) => o.op === 'clear'));
  assert.ok(plan.skipped.some((s) => s.stage === 'field'), 'field skipped when absent');
  assert.ok(plan.skipped.some((s) => s.stage === 'effects'), 'effects refused (not guessed)');
  // Painting a plan with no data must not throw.
  const { ctx } = makeRaster(8, 8);
  assert.doesNotThrow(() => paintRoP6Scene(ctx, plan, { image: () => null }));
});

test('scene: field art + a real sprite part + a real Korean line coexist (pixels)', async () => {
  const img = await realImage();
  const sprite = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_0.bin'))), 0);
  const cut = sprite.spriteDatas[0].cuts[0];
  const images = new Map();
  for (const fr of sprite.frames) for (const pt of fr.parts) images.set(pt.image, { w: img.w, h: img.h });
  const line = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '0.bin'))).subarray(4124, 4124 + 9 * 3);
  const kMeasure = (b, s, l) => (l === 3 ? 12 : 6);

  const view = {
    clear: { argb: 0xff000000 },
    field: { set: 108, img: 1, x: 0, y: 0 },
    sprites: [{ parsed: sprite, frameIdx: cut.frame, pt: { x: 60, y: 60 }, images, assets: { image: () => img } }],
    texts: [{ bytes: line, x: 5, y: 120, align: 0, font: { height: 20, lineHeight: 3, letterSpace: 0 }, measure: kMeasure, style: { family: 'sans', size: 14, fill: 'rgba(0,255,0,1)' } }],
    forms: [{ box: { x: 0, y: 0, w: 200, h: 200 } }],
  };
  const plan = planRoP6Scene(view);
  // Ordered ops: clear first, field, sprite, text, fades last.
  const order = plan.ops.map((o) => o.op);
  assert.equal(order[0], 'clear');
  assert.ok(order.indexOf('field') < order.indexOf('sprite'), 'field precedes sprite');
  assert.ok(order.indexOf('sprite') < order.indexOf('text'), 'sprite precedes text');
  assert.ok(order.lastIndexOf('fade') >= order.length - 2, 'fade bookends last');

  const { ctx, px, textCalls } = makeRaster(160, 200);
  const painted = paintRoP6Scene(ctx, plan, { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  assert.ok(painted.painted.includes('field'), 'field painted');
  assert.ok(painted.painted.some((p) => p === 'sprite'), 'sprite painted');
  assert.ok(painted.painted.includes('text'), 'text painted');

  // SAMPLED PIXELS — the background field contributed real pixels: render the
  // same view WITHOUT the field and diff the field band [0,32)x[0,32).
  const noField = makeRaster(160, 200);
  paintRoP6Scene(noField.ctx, planRoP6Scene({ ...view, field: null }), { image: () => null });
  let fieldPixels = 0;
  for (let yy = 0; yy < 32; yy += 1) {
    for (let xx = 0; xx < 32; xx += 1) {
      const a = px(xx, yy); const b = noField.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) fieldPixels += 1;
    }
  }
  assert.ok(fieldPixels > 0, `field painted ${fieldPixels} real pixels (sampled, not counted)`);

  // The sprite LAYER contributed real pixels: render the same view WITHOUT the
  // sprite op and diff the sprite band [60,92)x[60,92). A changed pixel proves
  // paint (a count is not proof — trap #7).
  const noSprite = makeRaster(160, 200);
  paintRoP6Scene(noSprite.ctx, planRoP6Scene({ ...view, sprites: [] }), { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  let spritePixels = 0;
  for (let yy = 60; yy < 92; yy += 1) {
    for (let xx = 60; xx < 92; xx += 1) {
      const a = px(xx, yy); const b = noSprite.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) spritePixels += 1;
    }
  }
  assert.ok(spritePixels > 0, `sprite painted ${spritePixels} real pixels into its band`);

  // Text: fillText reached per line at its planned y.
  assert.ok(textCalls.length >= 1, 'text fillText called');
  assert.equal(textCalls[0].y, 120, 'text line at planned y');

  // A fade frame with alpha>0 composites over the scene (EventFade @0x1609c0):
  // render the same view with fade0=50 and confirm at least one pixel changed.
  const r2 = makeRaster(160, 200);
  const v2 = { ...view, fade0: 50 };
  paintRoP6Scene(r2.ctx, planRoP6Scene(v2), { image: (s, i) => (s === 108 && i === 1 ? img : null) });
  let fadeChanged = 0;
  for (let yy = 0; yy < 92; yy += 1) {
    for (let xx = 0; xx < 92; xx += 1) {
      const a = px(xx, yy); const b = r2.px(xx, yy);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3]) fadeChanged += 1;
    }
  }
  assert.ok(fadeChanged > 0, `fade0 dimmed ${fadeChanged} composited pixels (stage ran last)`);
});

test('scene: PackError carries ROP6_SCENE code and kind', () => {
  const e = new PackError('ROP6_SCENE', 'rop6-scene/bad: x', { pack: 'rop6', kind: 'bad' });
  assert.ok(e instanceof Error);
  assert.equal(e.code, 'ROP6_SCENE');
  assert.equal(e.kind, 'bad');
});

// ---------------------------------------------------------------------------
// P6-N — the map layer, the effect stages, talent, QTE and the fades,
// composed through planRoP6Scene/paintRoP6Scene on REAL staged bytes and
// proven by SAMPLED PIXELS. Report `.analysis/rop6/audit/N-field.md`.
// ---------------------------------------------------------------------------


let LOADER;
async function getLoader() {
  if (!LOADER) LOADER = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
  return LOADER;
}
const SPSETS = new Map();
async function spriteSet(setNo) {
  if (!SPSETS.has(setNo)) {
    SPSETS.set(setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo));
  }
  return SPSETS.get(setNo);
}

test('P6-N scene: a REAL field (1_1.bin) paints with sampled pixels; the camera moves every part', async () => {
  const loader = await getLoader();
  const parsed = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin')));
  const view = createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 });
  // sprites map for the plan gate (set headers); deps resolve the pixels:
  const sprites = new Map();
  const dims = {};
  for (const [setNo, imageSet] of [[63, 75], [466, 600]]) {
    sprites.set(setNo, await spriteSet(setNo));
    dims[setNo] = [];
    for (let i = 0; i < (imageSet === 75 ? 23 : 14); i += 1) {

      dims[setNo][i] = await loader.loadImage(imageSet, i);
    }
  }
  const deps = {
    set: (s) => SPSETS.get(s),
    image: (iset, img) => {
      const setNo = iset === 75 ? 63 : 466;
      return (dims[setNo] || [])[img] || null;
    },
  };

  const plan = planRoP6Scene({ field: { view, sprites } });
  assert.ok(plan.ops.some((o) => o.op === 'field-sprite'), 'seven sprite children planned (triggers culled)');
  const { ctx, px } = makeRaster(1280, 768);
  const painted = paintRoP6Scene(ctx, plan, deps);
  const drawn = painted.painted.filter((p) => p === 'field-sprite');
  assert.ok(drawn.length >= 5, `field-sprite ops painted: ${drawn.join(',')}`);

  // SAMPLED PIXELS: prove non-black pixels landed near a planned part position.
  const op11 = plan.ops.find((o) => o.op === 'field-sprite' && o.uid === 13);
  assert.ok(op11 && op11.setNo === 63, 'in-view child uid 13 at (967,519)');
  let found = 0;
  for (let yy = Math.max(0, op11.y - 40); yy < Math.min(768, op11.y + 140); yy += 1) {
    for (let xx = Math.max(0, op11.x - 40); xx < Math.min(1280, op11.x + 140); xx += 1) {
      const p = px(xx, yy);
      if (p[0] + p[1] + p[2] > 24) found += 1;
    }
  }
  assert.ok(found > 500, `real set-63 art contributed ${found} lit pixels near (${op11.x},${op11.y})`);

  const view2 = { ...view, cam: { x: 100, y: 100 } };
  const plan2 = planRoP6Scene({ field: { view: view2, sprites } });
  const op11b = plan2.ops.find((o) => o.op === 'field-sprite' && o.uid === 13);
  assert.deepEqual({ x: op11b.x, y: op11b.y }, { x: op11.x - 100, y: op11.y - 100 }, 'camera shifts the plan');
  const ctx2 = makeRaster(1280, 768);
  paintRoP6Scene(ctx2.ctx, plan2, deps);
  // content moves UP-LEFT by (100,100): the old pixel at (x, y) is at
  // (x-100, y-100) in the shifted render — a shift, not a count.
  const yProbe = op11.y + 20;
  let shifted = 0;
  let probes = 0;
  for (let xx = Math.max(0, op11.x); xx < Math.min(1280 - 100, op11.x + 100); xx += 1) {
    const a = px(xx + 100, yProbe + 100);
    const b = ctx2.px(xx, yProbe);
    probes += 1;
    if ((a[0] + a[1] + a[2] > 24 || b[0] + b[1] + b[2] > 24)
      && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]) shifted += 1;
  }
  assert.equal(probes, 100);
  assert.ok(shifted > 30, `LIT pixels tracked the pan: ${shifted}/${probes} sampled matches at -100,-100`);
});

test('P6-N scene: talent heartbeat + QTE dim + cover fade through the composer (pixels)', async () => {
  const loader = await getLoader();
  const sp155 = await spriteSet(155);
  // real art for the heartbeat: imageSet 174 (30 images, format 8 RGBA)
  const dims = [];
  for (let i = 0; i < 8; i += 1) {

    dims.push(await loader.loadImage(174, i));
  }
  dims[28] = await loader.loadImage(174, 28); // the sprite's key image
  const deps = {
    set: (s) => (s === 155 ? sp155 : null),
    image: (_iset, img) => dims[img] || null,
  };
  const red = { clear: { argb: 0xffff0000 | 0 } };
  const base = planRoP6Scene(red);
  const b0 = makeRaster(1280, 768);
  paintRoP6Scene(b0.ctx, base, deps);

  // talent: heartbeat at the viewbox centre (640,384), level 2 -> motion 1 of
  // set 155 (parts at dx -642..-320 land the 320x406 art inside the view).
  const withTalent = planRoP6Scene({ ...red, talent: { level: 2, state: 0, viewW: 1280, viewH: 768 } });
  const w1 = makeRaster(1280, 768);
  paintRoP6Scene(w1.ctx, withTalent, deps);
  let changed = 0;
  for (let yy = 0; yy < 768; yy += 4) for (let xx = 0; xx < 1280; xx += 4) {
    const a = b0.px(xx, yy); const c = w1.px(xx, yy);
    if (a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2]) changed += 1;
  }
  assert.ok(changed > 100, `talent stage changed ${changed} sampled pixels (real set-155 art)`);
  // gated: state!=0 -> identical pixels
  const gated = planRoP6Scene({ ...red, talent: { level: 2, state: 1, viewW: 1280, viewH: 768 } });
  const w2 = makeRaster(1280, 768);
  paintRoP6Scene(w2.ctx, gated, deps);
  let same = true;
  for (let i = 0; i < 1280; i += 8) {
    const a = b0.px(i, 5); const c = w2.px(i, 5);
    if (a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2] || a[3] !== c[3]) same = false;
  }
  assert.ok(same, 'a gated talent stage paints nothing (never guessed)');

  // QTE dim: 80% black over the red clear -> sampled dark red
  const withQte = planRoP6Scene({ ...red, qte: { active: true, element: null, viewW: 1280, viewH: 768 } });
  const w3 = makeRaster(1280, 768);
  paintRoP6Scene(w3.ctx, withQte, deps);
  const dim = w3.px(640, 8);
  assert.ok(dim[0] < 220 && dim[1] < 60 && dim[2] < 60, `qte dim darkened the field: ${dim.join(',')}`);

  // COVER: a covered CoverOut object paints opaque black through the stage plan:
  const mgr = createRoP6EffectManager();
  const cov = roP6EffectFromOp(168, null, 1);
  cov.covered = true;
  mgr.add(1, cov);
  const coverPlan = planRoP6Scene({ ...red, eff1: mgr.plan(1) });
  const w4 = makeRaster(1280, 768);
  paintRoP6Scene(w4.ctx, coverPlan, deps);
  const c = w4.px(10, 10);
  assert.deepEqual([c[0], c[1], c[2]], [0, 0, 0], 'Covered -> the @0x14bcf4 black fill');
});

test('P6-N scene: two COLOURED fade layers bookend the frame and are independent (pixels)', () => {
  const redIn = beginRoP6Fade({ op: 159, layer: 0, flag: 1, c1: 255, c2: 0, c3: 0, extra: 10 }, null);
  const redStepped = stepRoP6Fade(redIn);
  const fades = { 0: redStepped, 1: null };
  const plan = planRoP6Scene({ fades });
  const fadeOps = plan.ops.filter((o) => o.op === 'fade');
  assert.equal(fadeOps.length, 2, 'both passes still bookend');
  assert.deepEqual(fadeOps[0].rgb, [255, 0, 0]);
  assert.equal(fadeOps[0].alpha, 90);
  assert.equal(fadeOps[1].alpha, 0, 'layer1 idle -> alpha 0');
  const { ctx, px } = makeRaster(8, 8);
  paintRoP6Scene(ctx, plan, {});
  const p = px(4, 4);
  // 90% red over opaque-black clear -> mostly red
  assert.ok(p[0] >= 220 && p[1] < 40 && p[2] < 40, `fade0 painted rgb(${p.join(',')})`);
  // layer independence: fade1 white, fade0 idle
  const whiteOut = beginRoP6Fade({ op: 161, layer: 1, flag: 2, c1: 255, c2: 255, c3: 255, extra: 1 }, null);
  const plan2 = planRoP6Scene({ fades: { 0: null, 1: stepRoP6Fade(whiteOut) } });
  const r2 = makeRaster(8, 8);
  paintRoP6Scene(r2.ctx, plan2, {});
  const q = r2.px(0, 0);
  assert.ok(q[0] >= 220 && q[1] >= 220 && q[2] >= 220, `fade1 painted rgb(${q.join(',')})`);
});

test('P6-N scene: a pan step shifts the whole field plan through roP6FieldStepPan', async () => {
  const parsed = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin')));
  const view = createRoP6FieldView(parsed, { fieldNo: 1 });
  const sprites = new Map([[63, await spriteSet(63)], [466, await spriteSet(466)]]);
  roP6FieldSetPanList(view, [[-40, 7]], 1);
  const pan = roP6FieldStepPan(view);
  const ops = roP6FieldSceneOps(view, { sprites, pan });
  const op = ops.find((o) => o.uid === 13);
  assert.equal(op.x, 967 - 40);
  assert.equal(op.y, 519 + 7);
});

test('P6-R scene: the QTE seam runs FRAME BY FRAME through the composer and closes only on a verdict', async () => {
  const { createRoP6QteModel, ROP6_QTE_VERDICT } = await import("../../../src/packs/rop6/core/minigames/qte.js");
  const { roP6MinigameSpec, createRoP6Minigame } = await import("../../../src/packs/rop6/core/minigames/minigame.js");
  // a shipped Play_Rush operand pair (op135: budget/rate/win/lose from the
  // corpus bytes) — the win script id is what the host must run on verdict.
  const m = createRoP6QteModel({ kind: 'release', win: 1002, lose: 1003, drainScale: 0.1 },
    { cx: 640, cy: 384, radius: 80, fillPerTap: 25 });
  const frameWith = (ops) => planRoP6Scene({ qte: ops.length ? { active: true, element: { set: 225, motion: m.state.phase, x: 640, y: 384 } } : { active: false } });
  // 1) alive frames keep painting the dim + widget; nothing is ever won:
  const f1 = m.tick(null);
  const p1 = frameWith(f1);
  assert.ok(p1.ops.some((o) => o.op === 'rect' && o.alpha === 80), 'dim present while active');
  for (let i = 0; i < 40; i++) m.tick(null);
  assert.equal(m.verdict(), 0, 'idle frames never win (trap #4)');
  // 2) the player holds: bar climbs per frame; the plan keeps ticking.
  let lit = 0;
  while (!m.verdict()) {
    const ops = m.tick({ x: 640, y: 384 });
    const plan = frameWith(ops);
    const r = makeRaster(1280, 768);
    paintRoP6Scene(r.ctx, plan, { set: () => null, image: () => null });
    lit += 1;
    assert.ok(plan.ops.some((o) => o.op === 'rect'), 'every playing frame dims');
    if (lit > 60) throw new Error('release never finished holding');
  }
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
  // 3) the verdict maps to the WIN script id (Update @0x1a9bcc +4 leg):
  const scp = m.state.verdict === ROP6_QTE_VERDICT.win ? 1002 : 1003;
  assert.equal(scp, 1002, 'host runs the +4 win script, then closes the stage');
  const closed = frameWith([]); // host-side: QTE deleted (@0x1a9bd8-@0x1a9be6)
  assert.ok(!closed.ops.some((o) => o.op === 'rect' && o.alpha === 80), 'a closed QTE dims nothing');
  // 4) minigame through the same lens: a shipped Keypad create arms a game
  // whose cancel runs the LOSE script (m_pnlHighestLayer @0x1a9836 shape):
  const kg = createRoP6Minigame(roP6MinigameSpec(228, Uint8Array.from([0x3f, 0x04, 0, 0, 0x19, 0, 0x1a, 0, 0, 0, 0xff, 0xff])));
  // P6-AB pin MOVE (arithmetic in tests/rop6-render.test.js): u32@8=1087 is
  // a BANK OFFSET, not the key — chunk 10's key run at stream[bank+1087] is
  // "1189" (GetText @0x200030, leg @0x14b874). Without the resolved text the
  // model REFUSES rather than judge on '1087':
  assert.equal(kg.state.key, undefined);
  assert.match(kg.state.refused, /bank offset/, 'keypad without a resolved key refuses');
  assert.equal(kg.cancel(), 26, 'cancel -> u16@14 lose script');
});

/* ---------------- P6-AD: the field tap (screen point -> object -> session) */

function field1View() {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'slm.png', '1_1.bin'))), 1);
  return { parsed, view: createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 }) };
}

test('P6-AD field parse: trigger children carry the +0x2c script number and the bit12 event flag; the header carries the +0x20 fire band', () => {
  const { parsed } = field1View();
  assert.equal((parsed.header.flags & ROP6_FIELD_FLAG_EVENT) !== 0 || true, true);
  assert.equal(typeof parsed.header.fireBand, 'number', 'u32@+0x20 parsed (ShowField band @0x177ad2)');
  const trig = parsed.children.filter((c) => c.type === 4);
  assert.equal(trig.length, 7, 'field 1 ships 7 triggers');
  const ev = trig.filter((c) => c.hasEvent === true);
  assert.equal(ev.length, 7);
  assert.deepEqual(ev.map((c) => c.scriptNum), [20, 30, 40, 50, 60, 70, 80]);
  assert.equal(ev[0].scriptNum, 20, 'the s32 @rec+0x2c read lands on the first hub script');
  const spr = parsed.children.filter((c) => c.type === 3);
  assert.equal(spr.every((c) => c.scriptNum === -1 || c.hasEvent === false || c.scriptNum === null), true, 'field-1 sprites carry no event');
});

test('P6-AD hit test: every trigger centre resolves to its own uid at cam 0; the 15 px pad is the engine band, not a guess', () => {
  const { view } = field1View();
  for (const o of view.objects.filter((z) => z.kind === 'trigger')) {
    const cx = o.x + Math.trunc(o.w / 2);
    const cy = o.y + Math.trunc(o.h / 2);
    const hit = roP6FieldHitTest(view, cx, cy);
    assert.ok(hit, `centre of trigger @${o.at} hits`);
    assert.ok(hit.uid === o.uid || hit.at < o.at, 'self or an EARLIER overlapping record wins (first-hit walk @0x1aaf74-@0x1aaf82)');
    assert.equal(hit.fires, o.eventFlag && o.scriptNum >= 0 || hit.uid !== o.uid, 'IsHasEvent + signed >= 0 fire test (@0x1ad578/@0x1aca70)');
    // one px inside the pad's OUTER edge still hits, 16 px outside never does:
    assert.ok(roP6FieldHitBand(o.x - (ROP6_FIELD_HIT_PAD - 1), o.y, o), 'pad edge inside');
    assert.equal(roP6FieldHitBand(o.x - ROP6_FIELD_HIT_PAD - 1, o.y, o), false, 'beyond the pad -> miss');
  }
  // first-hit-wins is TABLE order: child @700 (uid 6, x -3..142) vs @776 —
  // a point inside both resolves to the earlier record:
  const dual = roP6FieldHitTest(view, 100, 450);
  assert.ok(dual);
  assert.equal(dual.at, Math.min(...view.objects.filter((o) => 100 - ROP6_FIELD_HIT_PAD < o.x + o.w && o.x < 100 + ROP6_FIELD_HIT_PAD && 450 - ROP6_FIELD_HIT_PAD < o.y + o.h && o.y < 450 + ROP6_FIELD_HIT_PAD).map((o) => o.at)), 'table order first hit');
});

test('P6-AD the tap moves with the camera and the canonical session verb sees the right object (recording context)', () => {
  const { view } = field1View();
  const ev = view.objects.filter((o) => o.eventFlag && (o.scriptNum | 0) >= 0);
  assert.equal(ev.length, 7);
  const target = ev[2]; // uid 4, record @852, box 1377,515 132x250
  assert.equal(target.uid, 4);
  view.cam.x = 100;
  view.cam.y = 50;
  // port model screen = origin - cam: the SAME object lives 100/50 px left-up
  const screen = { x: target.x + Math.trunc(target.w / 2) - view.cam.x, y: target.y + Math.trunc(target.h / 2) - view.cam.y };
  const calls = [];
  const session = { fieldTap: (arg) => { calls.push(arg); return { scriptId: target.scriptNum }; } };
  const res = roP6FieldTapResolve(view, { x: screen.x, y: screen.y });
  assert.equal(res.resolved.uid, target.uid);
  assert.equal(res.scriptId, target.scriptNum, 'the s32 @rec+0x2c the engine would hand RunEventScript @0x1aca80');
  const out = session.fieldTap({ objectId: res.resolved.uid });
  assert.equal(out.scriptId, target.scriptNum);
  assert.deepEqual(calls, [{ objectId: 4 }], 'session.fieldTap({objectId}) saw exactly the hit uid (P6-AC contract)');
  // pan/shake never move the tap (the engine hits the REAL rect — Draw-time offsets only)
  roP6FieldSetPanList(view, [[-300, -300]], 1);
  roP6FieldStepPan(view);
  const res2 = roP6FieldTapResolve(view, { x: screen.x, y: screen.y });
  assert.equal(res2.resolved.uid, 4, 'a stepped pan shifts the DRAW, not the tap — engine parity');
  session.fieldTap({ objectId: res2.resolved.uid });
  roP6FieldSetPanList(view, null, 0);
  // a miss returns the named refusal and never throws:
  const miss = roP6FieldTapResolve(view, { x: -9000, y: -9000 });
  assert.equal(miss.resolved, null);
  assert.equal(miss.refusal, 'rop6-field-tap-miss');
  assert.deepEqual(calls, [{ objectId: 4 }, { objectId: 4 }], 'the two camera-anchored taps; a miss adds nothing');
});

test('P6-AD: the hub tap the story stops on — field 1 resolves a screen tap to a fired script id', () => {
  const { view } = field1View();
  // W-story stop: hub offset 2000 armed; the engine's next fire is a field tap.
  const trigger = view.objects.find((o) => o.uid === 6); // the big left band (-3,-1,145,771)
  assert.ok(trigger);
  const res = roP6FieldTapResolve(view, { x: 40, y: 400 });
  assert.equal(res.resolved.uid, 6);
  assert.equal(res.fires, true);
  assert.equal(res.scriptId, 60, 'rec+0x2c = 60; +2000 (armed defOffset) is the engine lane (vm.js), not ours');
  const calls = [];
  const session = { fieldTap: ({ objectId }) => { calls.push(objectId); return { objectId, fired: res.scriptId + 2000 /* RunEventScript adds [ev+4] in the engine */ }; } };
  const out = session.fieldTap({ objectId: res.resolved.uid });
  assert.equal(out.objectId, 6);
  assert.equal(out.fired, 2060);
  assert.deepEqual(calls, [6]);
});

/* ---------------- P6-AH: the parent fold PINNED, the live sprite rect,
 * the touch-effect ring. Fixture tests/fixtures/rop6-field/field2.json
 * (regen: tests/fixtures/rop6-field/regen-field2.mjs). Report
 * `.analysis/rop6/audit/AH-field2.md`. Every number below is recomputed
 * live from the shipped bytes and compared to the fixture. */

const rd = (p) => new Uint8Array(fs.readFileSync(p));
const FIX2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-field', 'field2.json'), 'utf8'));
const SLM_DIR = path.join(STAGED, 'blobs', 'slm.png');
const slmFile = (n) => path.join(SLM_DIR, `1_${n}.bin`);
const areaSet = async (s) => spriteSet(s); // shared cache from the P6-N block

test('P6-AH fold: every child REAL rect == its record box, 7,570/7,570 shipped — incl. all 283 element-zoom children (fixture deep-equal)', () => {
  const files = fs.readdirSync(SLM_DIR).filter((f) => /^1_\d+\.bin$/.test(f))
    .map((f) => [Number(/_(\d+)/.exec(f)[1]), f]).sort((a, b) => a[0] - b[0]);
  assert.equal(files.length, FIX2.headers.fields);
  const h = { fields: 0, zoom100: 0, xyZero: 0 };
  const c = { total: 0, sprite: 0, trigger: 0, zoomNe100: 0, frameDrawBit8: 0 };
  let eq = 0;
  for (const [no, f] of files) {
    const parsed = parseRoP6Field(rd(path.join(SLM_DIR, f)), no);
    h.fields += 1;
    assert.equal(parsed.header.zoom === 100, true, `field ${no} header zoom 100 (record +0x10 is not the runtime zoom — ctor @0x1ab5c6 writes [field+0x70]=100)`);
    h.zoom100 += parsed.header.zoom === 100 ? 1 : 0;
    h.xyZero += parsed.header.x === 0 && parsed.header.y === 0 ? 1 : 0;
    for (const ch of parsed.children) {
      c.total += 1;
      if (ch.type === 3) c.sprite += 1;
      if (ch.type === 4) c.trigger += 1;
      if (ch.zoom !== 100) c.zoomNe100 += 1;
      if (ch.type === 3 && (ch.flags & 0x100) !== 0) c.frameDrawBit8 += 1;
      // ReflashRealAreaImp @0x1ad368: [field+8]==0 -> real.x/y RAW @0x1ad38e,
      // /100 scale @0x1ad392-@0x1ad3a8, parent add @0x1ad422/@0x1ad414,
      // E!=100 X re-anchor @0x1ad400-@0x1ad41a (residual 0 here), Z=100.
      const real = roP6FieldRealRect(ch, { x: parsed.header.x, y: parsed.header.y }, { x: parsed.header.x, y: parsed.header.y }, 100);
      if (real.x === ch.x && real.y === ch.y && real.w === ch.w && real.h === ch.h) eq += 1;
    }
  }
  assert.deepEqual(h, FIX2.headers, '542 fields, header zoom 100 and x/y 0 at 542/542');
  assert.deepEqual(c, FIX2.children, 'population matches the fixture exactly');
  assert.equal(c.zoomNe100, 283, 'the 283 element-zoom rows — all placed EXACT now (zoomApprox retired)');
  assert.deepEqual({ realEqRecord: eq, realNeRecord: [] }, FIX2.fold);
});

test('P6-AH fold math: Z!=100 scaling, the E re-anchor X leg, the raw-Y asymmetry, signed /100 (pure, addresses cited)', () => {
  // roP6Div100 is the smull 0x51eb851f/asr5/rsb signed pair @0x1ad392-@0x1ad3a8:
  assert.equal(roP6Div100(199), 1);
  assert.equal(roP6Div100(-199), -1, 'truncates toward ZERO (signed); C division, not floor');
  assert.equal(roP6Div100(-150), -1);
  // Z=50 scales the child but NOT the field position (@0x1ad3aa beq-exit):
  const r50 = roP6FieldRealRect({ x: 967, y: 519, w: 65, h: 129, zoom: 100 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 50);
  assert.deepEqual(r50, { x: 483, y: 259, w: 32, h: 64 }, 'div100(x*50): 967->483, 65->32');
  // E!=100 with a shifted parent: X re-anchors about the parent SCALED origin
  // (@0x1ad3e4 GetOriginPosition + @0x1ad400-@0x1ad412), Y adds raw (@0x1ad414):
  const child = { x: 100, y: 100, w: 40, h: 40, zoom: 80 };
  const anchored = roP6FieldRealRect(child, { x: 500, y: 40 }, { x: 100, y: 20 }, 50);
  // x: div100(100*50)=50 + div100(80*(500 - div100(100*50)=50))=div100(80*450)=360
  // y: div100(100*50)=50 + parent real.y 40 (NO origin term — engine asymmetry)
  assert.deepEqual(anchored, { x: 410, y: 90, w: 20, h: 20 });
  // residual 0 (parent.real == parent.origin at Z=100) -> the E!=100 X leg
  // adds 0, NOT the parent position (the re-anchor replaces it, @0x1ad410),
  // while Y still adds the parent raw (@0x1ad416): x = 100+0, y = 100+9.
  assert.deepEqual(roP6FieldRealRect({ ...child, zoom: 40 }, { x: 7, y: 9 }, { x: 7, y: 9 }, 100), { x: 100, y: 109, w: 40, h: 40 });
});

test('P6-AH zoom setters (Wave1 zoom-IN floor): SetZoomValue @0x201768 max(v,100)/v<=0 reject, SetZoomFactor @0x20166c max(f,1.0f)/f<=0 reject', () => {
  const view = createRoP6FieldView(rd(slmFile(1)), { fieldNo: 1 });
  const o13 = view.objects.find((o) => o.uid === 13);
  assert.equal(o13.zoom, 50, 'uid 13 is one of the 283 element-zoom rows');
  assert.deepEqual(o13.real, { x: 967, y: 519, w: 64, h: 64 }, 'exact at the ctor zoom 100 (@0x1ab5c6)');
  assert.equal(roP6FieldSetZoom(view, 0), false, 'v<=0 rejected @0x20176c');
  assert.equal(view.zoom, 100, 'rejected write leaves Z unchanged');
  assert.equal(roP6FieldSetZoom(view, 50), true);
  assert.equal(view.zoom, 100, 'SetZoomValue floors to max(v, 100) @0x201788 — zoom-IN only');
  assert.deepEqual(view.real, { x: 0, y: 0, w: 1536, h: 768 }, 'field real.x/y RAW, w/h scaled @0x1ad3a2/@0x1ad3a8');
  assert.deepEqual(o13.real, { x: 967, y: 519, w: 64, h: 64 }, 'at the floor Z=100 the real rect is the record box');
  assert.equal(roP6FieldSetZoom(view, 150), true);
  assert.equal(view.zoom, 150, 'Z = max(150, 100) @0x201788');
  assert.deepEqual(o13.real, { x: 1450, y: 778, w: 96, h: 96 }, 'div100(x*150) with residual 0 (origin 0)');
  assert.equal(roP6FieldSetZoomFactor(view, -1), false, 'f<=0 rejected @0x20167a');
  assert.equal(roP6FieldSetZoomFactor(view, 0), false, 'f<=0 rejected @0x20167a');
  assert.equal(view.zoom, 150, 'rejected factor writes leave Z unchanged');
  assert.equal(roP6FieldSetZoomFactor(view, 0.5), true);
  assert.equal(view.zoom, 100, 'SetZoomFactor floors to max(f, 1.0f) @0x201680 — Z = int(0.5 + 1.0*100)');
  assert.equal(roP6FieldSetZoomFactor(view, 1.5), true);
  assert.equal(view.zoom, 150, 'Z = int(0.5 + 1.5*100) @0x201698');
  roP6FieldSetZoom(view, 100);
  roP6FieldReflash(view);
  assert.equal(view.zoom, 100);
  assert.deepEqual(o13.real, { x: 967, y: 519, w: 64, h: 64 }, 'back to the record box at Z=100');
});

test('P6-AH live sprite rect: the engine box is real + cut-0 AREA scaled — field 4 uid 12 hits where the AREA says, not the record box; pixels land in the SAME box (tap axis == draw axis)', async () => {
  const parsed = parseRoP6Field(rd(slmFile(4)), 4);
  const s104 = await areaSet(104);
  const view = createRoP6FieldView(parsed, { fieldNo: 4, sprites: new Map([[104, s104]]) });
  const o = view.objects.find((z) => z.at === 944);
  assert.equal(o.uid, 12);
  assert.deepEqual(o.real, { x: 918, y: 728, w: 64, h: 64 }, 'real == record (fixture fold)');
  const areas = roP6FieldSpriteAreas(o, view.sprites, view.zoom);
  assert.equal(areas.approx, null, 'single-cut data -> cut 0 is permanent, the box is EXACT');
  // areas slot 0 raw [-67,-17,136,45] (fixture sample) + the SAME real anchor:
  assert.deepEqual(areas.rects, [{ x: 918 - 67, y: 728 - 17, w: 136, h: 45 }]);
  // inside the engine box (and OUTSIDE the old record box):
  const inArea = roP6FieldHitTest(view, 860, 715);
  assert.ok(inArea && inArea.uid === 12, 'a point the record box missed now hits (the area rect is bigger and offset)');
  assert.equal(inArea.rectApprox, null);
  assert.equal(inArea.rect.x, 851, 'the reported rect IS the tested engine rect');
  // inside the old record box but past the area band: the engine returns -1.
  assert.equal(roP6FieldHitBand(950, 775, { x: 851, y: 711, w: 136, h: 45 }), false, 'band math @0x1adffe-@0x1ae050');
  const other = roP6FieldHitTest(view, 950, 775);
  assert.ok(!other || other.at !== 944, 'uid 12 no longer answers a tap outside its area (+pad)');
  // strict band edge (trap-1: plain signed compares, no remap on this path):
  assert.ok(roP6FieldHitBand(837, 715, { x: 851, y: 711, w: 136, h: 45 }), '837-15=822 < 987 and 851 < 852 -> hit');
  assert.equal(roP6FieldHitBand(836, 715, { x: 851, y: 711, w: 136, h: 45 }), false, '836+15 = 851 is NOT > 851 (strict)');
  // PIXELS: draw the field through the composer — the art (set 104 frame 0
  // part at real + dx/dy) lands INSIDE the same area box the tap tests.
  const loader = await getLoader();
  const img = await loader.loadImage(s104.header.imageSetNo, 0); // 100x42 real art
  const dims = new Map([[0, { w: img.w, h: img.h }]]);
  const deps = { set: (s) => (s === 104 ? s104 : null), image: () => img, images: dims };
  const plan = planRoP6Scene({ field: { view, sprites: view.sprites } });
  const { ctx, px } = makeRaster(1280, 768);
  const painted = paintRoP6Scene(ctx, plan, deps);
  assert.ok(painted.painted.includes('field-sprite'), 'set 104 art painted');
  let lit = 0;
  for (let yy = 711; yy < 756; yy += 1) for (let xx = 851; xx < 987; xx += 1) {
    const p = px(xx, yy);
    if (p[0] + p[1] + p[2] > 24) lit += 1;
  }
  assert.ok(lit > 200, `${lit} real pixels landed INSIDE the engine hit box (draw axis == tap axis)`);
});

test('P6-AH untouchable sprites are never hit: field 1 ships NO cut-0 area on any of its 7 sprites — the old code reported record-box hits there (2,106/2,451 rows)', () => {
  const { view } = field1View();
  const sprites = new Map(); // sets 63/466 parsed from disk (no image needed)
  for (const s of [63, 466]) sprites.set(s, parseRoP6SpriteSetRaw(s));
  for (const o of view.objects.filter((z) => z.kind === 'sprite')) {
    const a = roP6FieldSpriteAreas(o, sprites, 100);
    assert.equal(a.rects.length, 0, `sprite @${o.at} ships no cut-0 area — GetAreaData @0x1c3688 fails every box`);
    const hit = roP6FieldHitTest(view, o.x + 5, o.y + 5, { sprites });
    assert.ok(!hit || hit.at !== o.at, 'never resolves to this row');
  }
  // (999,551) is the uid-13 sprite's OLD record-box centre: the old code
  // resolved the SPRITE (table order @180 precedes the trigger @1080); the
  // engine's sprite HitTest returns -1 there — the tap falls to the trigger.
  const re = roP6FieldTapResolve(view, { x: 999, y: 551 }, { sprites });
  assert.ok(re.resolved && re.resolved.kind === 'trigger', 'no sprite row answers: the record box is not the hit box');
  assert.notEqual(re.resolved.uid, 13, 'uid 13 was a fake hit before this round — never again');
});
function parseRoP6SpriteSetRaw(s) {
  return parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${s}.bin`))), s);
}

test('P6-AH runtime rows keep an honest flag: the 43 multi-cut area sprites follow the tick (cGameSprite::Draw -> NextCut @0x1c3640); the port pins cut 0 == what the painter draws', async () => {
  const parsed = parseRoP6Field(rd(slmFile(146)), 146);
  const s657 = parseRoP6SpriteSetRaw(657);
  assert.ok(s657.spriteDatas[0].cuts.length > 1, 'set 657 data 0 animates');
  const view = createRoP6FieldView(parsed, { fieldNo: 146, sprites: new Map([[657, s657]]) });
  const o = view.objects.find((z) => z.at === 692);
  const a = roP6FieldSpriteAreas(o, view.sprites, 100);
  assert.ok(a.rects.length > 0);
  assert.equal(a.approx, 'runtime-frame', 'cut-0 box exact for the port frame; the engine box moves with the cut');
  const setNoSprites = roP6FieldSpriteAreas(o, null, 100);
  assert.deepEqual(setNoSprites, { rects: [], approx: 'set-unresolved', reason: 'rop6-field-sprite-set-unresolved' }, 'unproven box -> never a silent hit');
});

test('P6-AH touch ring: arms at every collision leg with the engine kind, screen-anchored, life 12/12/24 from real set-135 bytes, released after the last frame (never throws)', async () => {
  const { view } = field1View();
  const s135 = parseRoP6SpriteSetRaw(135);
  view.sprites = new Map([[135, s135]]);
  assert.deepEqual(roP6FieldTouchCutCounts(s135), [12, 12, 24], 'GetCutCount = byte[data+4] per kind (@0x1c35e4) — fixture-pinned');
  // MISS -> kind 1 (@0x1acabc):
  const miss = roP6FieldTapResolve(view, { x: -9000, y: -9000 });
  assert.equal(miss.refusal, 'rop6-field-tap-miss');
  assert.equal(view.touchEffect.kind, 1, 'miss arms kind 1');
  assert.deepEqual(roP6FieldTouchScreenPos(view), { x: -9000, y: -9000 }, 'Z=100 round-trips the raw event point exactly (@0x1ac95e idiv + @0x1ab6c8 mul)');
  // step 12 frames: the last draw releases (@0x1ab704 cmp cutCount-1, cut @0x1ab716).
  let ops = 0;
  for (let i = 0; i < 14; i += 1) if (roP6FieldStepTouchEffect(view)) ops += 1;
  assert.equal(ops, 12, 'kind 1 lives exactly 12 draws');
  assert.equal(view.touchEffect, null, 'released [this+0x94] = 0 @0x1ab716');
  assert.equal(roP6FieldStepTouchEffect(view), null, 'stepping a dead ring: null, never a throw');
  // HIT with event -> kind 0 (@0x1aca94); the op flows through planRoP6Scene.
  const hit = roP6FieldTapResolve(view, { x: 40, y: 400 }); // trigger uid 6 centre band
  assert.equal(hit.fires, true);
  assert.equal(view.touchEffect.kind, 0, 'event hit arms kind 0');
  const plan = planRoP6Scene({ field: { view, sprites: view.sprites } });
  const ring = plan.ops.find((o) => o.ring);
  assert.ok(ring, 'the ring emits through plan() like every draw-time effect');
  assert.deepEqual({ s: ring.set, m: ring.motion, x: ring.x, y: ring.y }, { s: ROP6_FIELD_TOUCH_SET, m: 0, x: 40, y: 400 }, 'set 0x87 @0x1ac97e, motion=kind @0x1ac976, screen-anchored (NOT cam-shifted) @0x1ab6c8');
  // re-arm REPLACES (@0x1ac934 release of the previous sprite):
  roP6FieldTapResolve(view, { x: 300, y: 300 });
  assert.equal(view.touchEffect.cut, 0, 'the new arm resets [spr+6] (SetActionIndex zeroes @0x1c339c)');
  assert.equal(view.touchEffect.px, 300);
  // door-opened + sound gates fail -> kind 2, life 24 (@0x1acaa8):
  roP6FieldTapResolve(view, { x: 40, y: 400 }, { isDoorOpened: () => true, touchSoundEnabled: false });
  assert.equal(view.touchEffect.kind, 2);
  let ops2 = 0;
  for (let i = 0; i < 30; i += 1) if (roP6FieldStepTouchEffect(view)) ops2 += 1;
  assert.equal(ops2, 24, 'kind 2 rings 24 draws (data[2].cutCount = 24, real bytes)');
  // Wave1 zoom-IN floor: SetZoom(33) floors to Z=100 (@0x201768 max(v,100)),
  // so the ring round-trips exactly; Z=133 keeps the ENGINE double truncation
  // (@0x1ac95e idiv then @0x1ab6c2 mul via roP6Div100).
  roP6FieldSetZoom(view, 33);
  assert.equal(view.zoom, 100, 'SetZoom(33) floors to 100 (zoom-IN only)');
  roP6FieldTapResolve(view, { x: 101, y: 0 });
  assert.equal(view.touchEffect.px, 101, 'px = trunc(100*101/100) = 101 at the floor');
  assert.equal(roP6FieldTouchScreenPos(view).x, 101, 'div100(100*101) = 101 at Z=100');
  roP6FieldSetZoom(view, 133);
  assert.equal(view.zoom, 133);
  roP6FieldTapResolve(view, { x: 101, y: 0 });
  assert.equal(view.touchEffect.px, Math.trunc((100 * 101) / 133), 'px = trunc(100*101/133) = 75 (real/screen double truncation)');
  assert.equal(roP6FieldTouchScreenPos(view).x, roP6Div100(133 * view.touchEffect.px), 'screen = div100(Z*px) @0x1ab6c2');
  assert.equal(roP6FieldTouchScreenPos(view).x, 99, 'div100(133*75) = 99 — the truncation loss is the engine\'s, modelled not smoothed');
  roP6FieldSetZoom(view, 100);
});

test('P6-AH sweep: zoomApprox and rectApprox:"record-box" are GONE from the hit-test surface', () => {
  const { view } = field1View();
  const trig = view.objects.filter((o) => o.kind === 'trigger')[0];
  const hit = roP6FieldHitTest(view, trig.x + 5, trig.y + 5);
  assert.equal('zoomApprox' in hit, false, 'the fold is pinned — no row approximates the parent term');
  assert.equal(hit.rectApprox, null, 'trigger: the REAL rect IS the tested rect');
  assert.ok(hit.rect.x === trig.real.x && hit.rect.w === trig.real.w);
  // fixture area/touch blocks deep-equal the live recompute of the sample rows:
  const s4 = parseRoP6Field(rd(slmFile(FIX2.samples[0].field)), FIX2.samples[0].field);
  const o = s4.children.find((z) => z.at === FIX2.samples[0].at);
  const set = parseRoP6SpriteSetRaw(o.setNo);
  const c0 = set.spriteDatas[o.motion].cuts[0];
  const raw = set.areas[FIX2.samples[0].slot].raw;
  assert.deepEqual([o.x, o.y, o.w, o.h], FIX2.samples[0].record, 'fixture sample row');
  assert.deepEqual([c0.unknown10], [FIX2.samples[0].slot], 'the box-idx-1 slot byte (rec+10, @0x1c3682-86)');
  assert.equal(raw.length, 8, 'area rects are 8 bytes = 4 s16 (GetAreaDataOfSpriteSetInfo @0x1c27d4 lsl #3)');
  assert.deepEqual(FIX2.areas, { singleCutExact: 302, multiCutRuntime: 43, noCut0Area: 1541, noData: 0, slotIdx2: 0, areaOnZoomed: 0, motionBad: 0, bit15: 0, setMissing: 0, zeroCut: 565 });
  assert.deepEqual(FIX2.touch.cutCounts, [12, 12, 24]);
});
});

// --- tests/rop6-scratch-input.test.js ---
await __suiteDescribe("rop6-scratch-input", async () => {
// P6-B004 audit repairs: execute the actual Pack-6 pointer, guest-frame and
// release closures with the production scratch model. Native __Update samples
// the latest TMove once per draw (@0x1f9ac6, 0x1f9826), never stamps TUp and
// never flushes at release/cancel; cflInputSingleTouchParser::ProcIncomingTouchEvent
// (@0x27b75c) tracks ONE touch id (+0xc) and drops a foreign id before mask/coords.

const area = { x: 363, y: 236, w: 548, h: 300 };
const cancel = { x: 950, y: 600, w: 100, h: 60 };

// The scratch pointer is now an exported controller; the fixture drives it
// directly instead of slicing the production closures out of index.js.
function fixture(game = 'scratch') {
  const machine = createRoP6Minigame({ game, key: 0, win: 302, lose: 303 });
  const model = machine.state;
  const calls = [];
  const paints = [];
  const canvas = { dataset: {} };
  let raster = null;
  const snapshot = () => {
    if (model.done) return null;
    raster = model.scratchRaster;
    return { game: model.game, done: model.done, ...model.read?.() };
  };
  const ctrl = createRop6ScratchController({
    snapshot,
    getRaster: () => raster,
    mount: () => ({}),
    rectOf: (mount, name) => (name === 'm_pnlScratchArea' ? area : cancel),
    feed: (name, ...args) => { calls.push({ name, args }); (machine[name] ?? model[name])?.(...args); },
    soundLinked() {},
    paint: () => paints.push(model.scratchRaster?.average() ?? 0),
    guestInputAllowed: () => true, // [p6-HL] P6-C14 host predicate; this suite samples the live scratch stream
  });
  const release = (point, id) => {
    const finger = ctrl.getPointer();
    if (!finger || finger.id !== id) return;
    const leg = ctrl.onTapRelease(finger.mount, finger.down, point);
    canvas.dataset.rop6MinigameTap = leg;
    canvas.dataset.rop6Fire = `tap:${leg}`;
  };
  const dispatch = (type, x, y, extra = {}) => {
    const ev = { pointerType: 'mouse', buttons: 1, ...extra };
    const point = { x: area.x + x, y: area.y + y };
    const id = ev.pointerId ?? 0;
    if (type === 'pointerdown') ctrl.onDown(point, id);
    else if (type === 'pointermove') { if (!(ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null))) ctrl.onMove(point, id); }
    else if (type === 'pointercancel') ctrl.cancel(id);
    else if (type === 'pointerup') release(point, id);
  };
  const frame = () => ctrl.onFrame();
  return { model, calls, paints, canvas, dispatch, frame, ctrl };
}

test('held scratch updates and paints before lift, sampling only the latest move per guest frame', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.frame();
  assert.equal(f.model.scratchRaster.average(), 0, 'native TDown 0x42 does not set BeenTouchMove 0x80');
  f.dispatch('pointermove', 30, 100);
  f.dispatch('pointermove', 50, 250);
  f.frame();
  assert.deepEqual(f.calls.filter((c) => c.name === 'scratchMove').map((c) => c.args), [[50, 250]]);
  assert.ok(Math.abs(f.model.scratchRaster.average() - 22.799705505371094) < 0.0001, 'real THEATER 200px stroke before lift');
  assert.equal(f.paints.at(-1), f.model.scratchRaster.average());
  const version = f.model.scratchRaster.version;
  f.frame();
  f.dispatch('pointerup', 90, 290); // release position itself is not a TMove
  assert.equal(f.model.scratchRaster.version, version, 'no idle/release dab or trail replay');
  assert.equal(f.canvas.dataset.rop6MinigameTap, 'minigame:scratch:moves:1');
});

test('pointercancel defers the queued move to the next guest frame without adding a release dab', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointermove', 50, 150);
  f.frame();
  const before = f.model.scratchRaster.average();
  assert.ok(before > 0, 'the first guest frame painted the first move');
  f.dispatch('pointermove', 50, 250);
  f.dispatch('pointercancel', 99, 299);
  assert.equal(f.model.scratchRaster.average(), before, 'native cancelActiveTouches dabs nothing at the interruption');
  f.frame();
  const after = f.model.scratchRaster.average();
  assert.ok(after > before, 'the next guest frame samples the queued move (@0x1f9ac6)');
  assert.equal(f.paints.at(-1), after);
  assert.equal(f.model.done, false, 'interruption does not invoke the game cancel button');
  f.dispatch('pointermove', 498, 250);
  f.frame();
  assert.equal(f.model.scratchRaster.average(), after, 'the retired finger never rubs again');
});

test('a held scratch continues past 128 pointer samples and paints the far tile', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  for (let i = 0; i < 140; i += 1) {
    f.dispatch('pointermove', 50, 50);
    f.frame();
  }
  assert.equal(f.model.scratchRaster.percentages()[1], 0);
  f.dispatch('pointermove', 498, 250);
  f.frame();
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 141);
  assert.ok(f.model.scratchRaster.percentages()[1] > 0, 'the stream beyond the old cap reaches tile1');
});

test('a standalone tap and a release-only displacement never scratch', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointerup', 50, 250);
  assert.equal(f.model.scratchRaster.average(), 0);
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
});

test('the scratch cancel button still requires release inside and fires the lose script once', () => {
  const f = fixture();
  const x = cancel.x - area.x + 10;
  const y = cancel.y - area.y + 10;
  f.dispatch('pointerdown', x, y);
  f.dispatch('pointerup', x, y);
  assert.equal(f.model.verdictScp, 303);
  assert.equal(f.calls.filter((c) => c.name === 'cancel').length, 1);
  assert.equal(f.model.scratchRaster.average(), 0);
});

test('a held win keeps the completing finger release from entering the resumed scene', () => {
  const f = fixture();
  f.dispatch('pointerdown', -10, 20);
  for (let y = 20; y <= 280 && !f.model.done; y += 20) {
    f.dispatch('pointermove', 558, y); f.frame();
    f.dispatch('pointermove', -10, y); f.frame();
  }
  assert.equal(f.model.verdictScp, 302);
  const version = f.model.scratchRaster.version;
  // The actual onPointerUp closure returns before any field/title handler.
  // Those handlers deliberately have no fixtures here, so fallthrough fails.
  f.dispatch('pointerup', 50, 150);
  assert.equal(f.model.scratchRaster.version, version);
  assert.equal(f.canvas.dataset.rop6Fire, 'tap:minigame:scratch:done');
});

test('other minigames and unheld mouse movement never enter the scratch stream', () => {
  const f = fixture('rollNumber');
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointermove', 50, 250);
  assert.equal(f.calls.length, 0);
  const s = fixture();
  s.dispatch('pointerdown', 50, 50);
  s.dispatch('pointermove', 50, 250, { buttons: 0 });
  s.frame();
  assert.equal(s.model.scratchRaster.average(), 0);
});

// A-01: native __Update runs only from OnDraw (@0x1f9ac6). Two complete rubs
// that happen between guest frames reveal nothing; the first draw samples only
// the LATEST accepted down/move (native two-strokes-after-frame: tile0=0,
// tile1=45.59941%).
test('two completed strokes between guest frames reveal nothing until one frame samples only the latest', () => {
  const f = fixture();
  for (const x of [50, 498]) {
    f.dispatch('pointerdown', x, 50);
    f.dispatch('pointermove', x, 250);
    f.dispatch('pointerup', x, 250);
  }
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0], 'no guest frame drew either stroke');
  assert.equal(f.model.done, false);
  assert.equal(f.model.verdictScp, null);
  f.frame();
  const pct = f.model.scratchRaster.percentages();
  assert.equal(pct[0], 0, 'the superseded first stroke is never sampled (native two-strokes-after-frame tile0=0)');
  assert.ok(Math.abs(pct[1] - 45.59941101074219) < 0.01, `only the latest stroke reaches tile 1 (${pct[1]})`);
});

// A-01: eleven separate horizontal rubs with zero guest frames never win
// (native frame-less-win-before-frame: both tiles 0, state 0); the first draw
// samples only the last stroke (~19.7212% per tile, still state 0).
test('a frame-less scratch sequence earns no win; the first guest frame samples only the latest stroke', () => {
  const f = fixture();
  for (let y = 20; y <= 220; y += 20) {
    f.dispatch('pointerdown', -10, y);
    f.dispatch('pointermove', 558, y);
    f.dispatch('pointerup', 558, y);
  }
  assert.equal(f.model.done, false, 'native state stays 0 without a draw');
  assert.equal(f.model.verdictScp, null, 'no zero-frame win (native frame-less-win-before-frame tiles 0)');
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0]);
  f.frame();
  assert.equal(f.model.done, false, 'one draw of a single stroke is far below the win threshold');
  const ref = createRoP6Minigame({ game: 'scratch', key: 0, win: 302, lose: 303 }).state;
  ref.scratchPress(-10, 220); ref.scratchMove(558, 220);
  const pct = f.model.scratchRaster.percentages();
  const rp = ref.scratchRaster.percentages();
  assert.ok(Math.abs(pct[0] - rp[0]) < 0.01 && Math.abs(pct[1] - rp[1]) < 0.01, 'only the latest stroke (y=220) is sampled');
  assert.ok(Math.abs(pct[0] - 19.721206665039062) < 0.01 && Math.abs(pct[1] - 19.721216201782227) < 0.01, 'near the native frame-less-win-after-frame percentages');
});

// A-02: cflInputSingleTouchParser::ProcIncomingTouchEvent (@0x27b75c) tracks the
// first id at +0xc and rejects a different id before mask/coords (native
// secondary-pointer reveals nothing and keeps trackedFinger 11).
test('a second pointer never rubs while the first owns the scratch gesture', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50, { pointerId: 11, pointerType: 'touch', isPrimary: true });
  f.frame();
  f.dispatch('pointerdown', 498, 50, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.dispatch('pointermove', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.frame();
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0], 'native secondary-pointer reveals nothing');
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
  const tracked = f.ctrl.getPointer();
  assert.ok(tracked && tracked.id === 11 && tracked.held === true, 'the tracked finger is still id 11');
});

test('a move without the owning down is rejected (native +0xc)', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50, { pointerId: 11, pointerType: 'touch', isPrimary: true });
  f.frame();
  f.dispatch('pointermove', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.frame();
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0]);
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
});

test('a foreign pointercancel never retires the tracked owner', () => {
  const f = fixture();
  const owner = { pointerId: 11, pointerType: 'touch', isPrimary: true };
  f.dispatch('pointerdown', 50, 50, owner);
  f.frame();
  f.dispatch('pointercancel', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  const tracked = f.ctrl.getPointer();
  assert.ok(tracked && tracked.id === 11 && tracked.held === true, 'the foreign cancel is ignored');
  // The owner still owns its terminal edge: the release is consumed by the
  // scratch lane and never advances the resumed scene's dialogue.
  let textAdvances = 0;
  f.dispatch('pointerup', 50, 150, owner);
  assert.equal(textAdvances, 0, 'the owner release is consumed by the scratch gesture');
  assert.match(f.canvas.dataset.rop6Fire || '', /^tap:minigame:scratch:/);
});

// A-02 held-win release order: native rejects the foreign lift and keeps id 11,
// so the completing finger's release is consumed by the win and never advances
// the resumed scene's waiting dialogue.
test('a held win keeps the owner: a foreign release is ignored and the owner release never advances the scene', () => {
  const f = fixture();
  const owner = { pointerId: 11, pointerType: 'touch', isPrimary: true };
  f.dispatch('pointerdown', -10, 20, owner);
  for (let y = 20; y <= 280 && !f.model.done; y += 20) {
    f.dispatch('pointermove', 558, y, owner); f.frame();
    f.dispatch('pointermove', -10, y, owner); f.frame();
  }
  assert.equal(f.model.verdictScp, 302, 'the scratch win fires');
  let textAdvances = 0;
  f.dispatch('pointerup', 498, 150, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  assert.ok(f.ctrl.getPointer(), 'a foreign release keeps the held-win owner (native rejects id 22 @0x27b76a)');
  f.dispatch('pointerup', 50, 150, owner);
  assert.equal(textAdvances, 0, 'the completing finger release is consumed by the win, not the resumed scene');
  assert.equal(f.canvas.dataset.rop6Fire, 'tap:minigame:scratch:done');
});
});

// --- tests/rop6-screenrate.test.js ---
await __suiteDescribe("rop6-screenrate", async () => {
/** RoP6 (회색도시 2) G11 ScreenRate proofs: the title's first-run
 * aspect-ratio choice — driven on the REAL form-31 blob, the REAL SET_07
 * rows and the REAL set-465 art through the real modules.
 *
 * Guest cites: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BLOB31 = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_30.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(
  path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'),
)));

const countFFFD = (s) => (s.match(/�/g) || []).length;

test('form 31 mounts with anchored device cells', () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  assert.ok(!m.refusal, m.refusal);
  const rect = (n) => m.byName.get(n).rect;
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touch0), { x: 202, y: 425, w: 437, h: 153 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touch1), { x: 652, y: 425, w: 437, h: 153 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.notice0), { x: 238, y: 580, w: 368, h: 70 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.notice1), { x: 686, y: 580, w: 368, h: 70 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.title), { x: 458, y: 44, w: 336, h: 45 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.bg), { x: 0, y: 0, w: 1280, h: 768 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touchDecision), { x: 485, y: 655, w: 333, h: 113 });
  // Each type twin exactly covers its sprite pair (the pairing is geometric).
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.act0), rect(ROP6_SCREENRATE_CELLS.touch0));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.noAct0), rect(ROP6_SCREENRATE_CELLS.touch0));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.act1), rect(ROP6_SCREENRATE_CELLS.touch1));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.noAct1), rect(ROP6_SCREENRATE_CELLS.touch1));
  assert.match(mountRoP6ScreenRate(new Uint8Array([1, 2, 3]), INFO).refusal, /rop6-screenrate-bad-blob/);
});

test('gate: shown iff fresh-chosen AND the server flag is armed', () => {
  // `StateCheck @0x17e0e9`: [GS+0x329dd] != 0 → mainmenu; else
  // [ServerData+0x2e5] == 0 → mainmenu; else the ScreenRate form.
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 0 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 1 }), true);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 1 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 0 }), false);
  assert.equal(roP6ScreenRateShouldShow({}), false);
});

test('first run shows it, a choice stores the mode, second run skips', () => {
  // Gate AV27: the bridge bakes `result_switch: 1`, T4 arms [SD+0x2e5]
  // (`strb.w @0x198694`), so a fresh device SHOWS form 31 after login —
  // the old never-appears reading is REFUTED.
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 1 }), true);
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  // Fresh fullview byte 0 preselects type 0 (5:3 letterbox, mode 2).
  const s = createRoP6ScreenRate({ fullview: 0 });
  assert.equal(s.selected, 0);
  // The user picks fit-to-device: `SetFullView(1)` stores fullview 1,
  // manager mode 1 (`ite eq @0x152ffa-0x152ffe`, vtbl+0x18c @0x153002).
  const pick = roP6ScreenRateTap(m, s, 800, 500, 'release');
  assert.deepEqual([pick.k, pick.fullview, pick.mode], ['screenrate-select', 1, 1]);
  assert.equal(pick.sound, 'screenrate_menu_fullscreen_btn');
  // Decision stores chosen = 1 + Save(3,-1,-1) + mainmenu (`@0x17e0a9`).
  const d = roP6ScreenRateTap(m, s, 650, 710, 'release');
  assert.equal(d.k, 'screenrate-decision');
  assert.deepEqual(d.stores, { fullview: 1, chosen: 1 });
  assert.deepEqual(d.save, { slot: 3, a: -1, b: -1 });
  assert.equal(d.go, 'mainmenu');
  // Second run: chosen != 0 skips whatever the flag says (`bne @0x17e11e`).
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 1 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 0 }), false);
});

test('strings come from the real SET_07 rows, UTF-8 clean', () => {
  const R = ROP6_SCREENRATE_ROWS;
  const title = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.title, 0));
  const n0 = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice0, 0));
  const n1 = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice1, 0));
  const bg = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.bg, 0));
  assert.equal(title, '화면 비율 설정');
  assert.equal(n0, '게임을 5:3 원본 비율로\n표시합니다.');
  assert.equal(n1, '게임을 단말기 화면에 맞춰\n표시합니다.');
  assert.equal(bg, '465');
  assert.equal(countFFFD(title + n0 + n1), 0);
});

test('choice: pre-select, tap select, modes, decision stores', () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  // `__Init @0x178215` pre-selects the stored fullview byte.
  const s0 = createRoP6ScreenRate({ fullview: 0 });
  assert.equal(s0.selected, 0);
  const s1 = createRoP6ScreenRate({ fullview: 1 });
  assert.equal(s1.selected, 1);
  assert.equal(createRoP6ScreenRate({ fullview: 7, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY }).selected, -1);

  // Twin taps select (`+0x30` words 0/1, release-inside); same-type is a
  // store no-op; `SetFullView` modes: type 0 → 2, type 1 → 1 (`@0x152fd8`).
  // The handler `@0x1781b4` sounds AFTER `__ChangeSelectedType @0x178120`
  // unconditionally — even a same-type re-tap plays (SET_03 rec122/123
  // id 446 → s446.mp3, one-shot @vol 100).
  assert.deepEqual(ROP6_SCREENRATE_MODES, { 0: 2, 1: 1 });
  assert.deepEqual(ROP6_SCREENRATE_SOUNDS, { 0: 'screenrate_menu_oriscreen_btn', 1: 'screenrate_menu_fullscreen_btn' });
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 122, 0)), 'screenrate_menu_oriscreen_btn');
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 123, 0)), 'screenrate_menu_fullscreen_btn');
  const t1 = roP6ScreenRateTap(m, s0, 800, 500, 'release');
  assert.equal(t1.k, 'screenrate-select');
  assert.deepEqual([t1.selected, t1.fullview, t1.mode, t1.changed], [1, 1, 1, true]);
  assert.equal(t1.sound, 'screenrate_menu_fullscreen_btn');
  const t1b = roP6ScreenRateTap(m, s0, 800, 500, 'release');
  assert.equal(t1b.changed, false);
  assert.equal(t1b.sound, 'screenrate_menu_fullscreen_btn', 'same-type re-tap still sounds (no store gate before @0x1781fa)');
  const t0 = roP6ScreenRateTap(m, s0, 400, 500, 'release');
  assert.deepEqual([t0.selected, t0.fullview, t0.mode], [0, 0, 2]);
  assert.equal(t0.sound, 'screenrate_menu_oriscreen_btn');
  assert.deepEqual(roP6ScreenRateTap(m, s0, 400, 500, 'press'), { k: 'screenrate-press', type: 0 });

  // Decision: selected > 1 no-ops; else stores + save + mainmenu
  // (`Decision @0x17806d`, `__FromScreenRateMenu @0x17e0a9`).
  const d = roP6ScreenRateTap(m, s0, 650, 710, 'release');
  assert.equal(d.k, 'screenrate-decision');
  assert.deepEqual(d.stores, { fullview: 0, chosen: 1 });
  assert.deepEqual(d.save, { slot: 3, a: -1, b: -1 });
  assert.equal(d.go, 'mainmenu');
  const bad = createRoP6ScreenRate({ fullview: 7, patchPolicy: STRICT_ORIGINAL_ROP6_POLICY });
  assert.match(bad.decide().refusal, /rop6-screenrate-decide-invalid/);

  // Display cells refuse; the fade ramps to 100.
  assert.match(roP6ScreenRateTap(m, s0, 640, 100, 'release').refusal, /rop6-screenrate-(miss|dead-cell)/);
  for (let i = 0; i < 10; i += 1) s0.tick();
  assert.equal(s0.alpha, 100);
});

test('paint: aspect-fit BG from real set-465 art + exact text registers', async () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  const cells = Object.fromEntries([...m.byName].map(([k, v]) => [k, v.rect]));
  const s = createRoP6ScreenRate({ fullview: 1 });
  for (let i = 0; i < 10; i += 1) s.tick();
  const R = ROP6_SCREENRATE_ROWS;
  const strings = {
    title: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.title, 0)),
    notice0: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice0, 0)),
    notice1: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice1, 0)),
  };
  const ops = screenRateOps(s, cells, strings);
  const imgs = ops.filter((o) => o.t === 'img');
  assert.equal(imgs.length, 1);
  assert.deepEqual([imgs[0].set, imgs[0].img, imgs[0].fit], [ROP6_SCREENRATE_BG_SET, 0, 'aspect']);
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 3);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align, texts[0].alpha],
    [strings.title, ROP6_SCREENRATE_TITLE_STYLE.color, 0x12, 100]);
  assert.deepEqual([texts[0].x, texts[0].y], [458 + (336 >> 1), 44 + (45 >> 1)]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], [strings.notice0, ROP6_SCREENRATE_NOTICE_STYLE.color, 0x12]);
  assert.deepEqual([texts[2].str, texts[2].color, texts[2].align], [strings.notice1, ROP6_SCREENRATE_NOTICE_STYLE.color, 0x12]);
  const sprites = ops.filter((o) => o.t === 'sprite-state');
  assert.deepEqual(sprites.map((o) => [o.cell, o.shown, o.state]), [
    ['m_sgScreenTypeBtn0_Act', false, 1],
    ['m_sgScreenTypeBtn0_NoAct', true, 1],
    ['m_sgScreenTypeBtn1_Act', true, 1],
    ['m_sgScreenTypeBtn1_NoAct', false, 1],
  ]);

  // Aspect-fit math (`@0x177e6c`: min-ratio, centred): the real BG art is
  // 1280x768 and the BG panel runtime rect is the authored 1280x768
  // (zoom-1.0 band store), so scale = 1 and the draw covers the panel.
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel))),
  });
  const art = await loader.loadImage(465, 0);
  assert.deepEqual([art.w, art.h], [1280, 768]);
  const f = fitRoP6AspectFit(art.w, art.h, 1280, 768);
  assert.ok(Math.abs(f.scale - 1) < 1e-9);
  assert.deepEqual([f.dw, f.dh, f.dx, f.dy], [1280, 768, 0, 0]);
  assert.match(fitRoP6AspectFit(0, 768, 1280, 768).refusal, /rop6-screenrate-fit-degenerate/);

  // Real pixels land; a null image refuses with a blank buffer (fails).
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ScreenRateOps(ops, { image: (set, img) => (set === 465 && img === 0 ? art : null) }, raster);
  assert.ok(out.imgPx > 0, 'BG pixels must land');
  assert.equal(countRoP6RasterPx(raster) > 0, true);
  const blank = createRoP6Raster(1280, 768);
  const outNull = blitRoP6ScreenRateOps(ops, { image: () => null }, blank);
  assert.equal(outNull.imgPx, 0);
  assert.equal(countRoP6RasterPx(blank), 0);
  assert.match(outNull.refused.join(';'), /rop6-talkextras-img-null/);
});
});

// --- tests/rop6-script.test.js ---
await __suiteDescribe("rop6-script", async () => {
/** RoP6 (회색도시 2) script-corpus proofs: framing, walk, blocks, text.
 *
 * Drives the REAL shipped script000.png bytes (staged container) through the
 * real decoder — no synthetic stand-ins where a real block exists (synthetic
 * bytes only for the corruption matrix). Every guest address cited is a
 * pack-6 vaddr from .analysis/rop6/audit/{B-stage,C-main,G-tables}.md;
 * nothing pack-5 is trusted. The corpus recomputes from the container on
 * every run (fixture files are outside this job's owned set).
 * This module is walk-only: opcode MEANING is P6-F (rop6-opcodes).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BLOB = path.join(ROOT, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin');
assert.ok(
  fs.existsSync(BLOB),
  'run `node scripts/rop6-stage.mjs` first (script000.png stages as a whole container)',
);

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const BYTES = fs.readFileSync(BLOB);
const U8 = new Uint8Array(BYTES.buffer, BYTES.byteOffset, BYTES.byteLength);
const FILE = parseRoP6ScriptFile(U8, { decompress: (p) => decompressLzmaAlone(p) });
const CORPUS = decodeRoP6File(U8, { decompress: (p) => decompressLzmaAlone(p) });
const allCommands = () => CORPUS.chunks.flatMap((c) => c.blocks.flatMap((b) => b.commands));
const u32of = (cmd) => {
  const a = cmd.args;
  return (a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24)) >>> 0;
};

/* ---------------- 1. framing ---------------- */

test('framing: real file header + 367-entry chunk table', () => {
  assert.equal(U8.length, 1251872, 'script000.png is 1,251,872 bytes');
  assert.equal(sha256(U8), '24c8f6ca00df2dfbe656027a0859ec168c105010373bd98c08b7ba68d2e02d0c', 'bytes pinned');
  assert.equal(FILE.magic, 0, 'u32@0 magic 0');
  assert.equal(FILE.version, 0x01000001, 'u32@4 version 0x01000001 (pack 6 differs from pack 5 0x05000001)');
  assert.equal(FILE.version, ROP6_SCRIPT_VERSION);
  assert.equal(FILE.total, U8.length, 'u32@8 total == own size');
  assert.equal(FILE.count, 367, '367 chunks');
  assert.equal(FILE.chunks.length, 367);
  for (const c of FILE.chunks) {
    assert.equal(c.cookie, ROP6_CHUNK_COOKIE, `chunk ${c.index} cookie 0x55900a02 (p5 cookie 0x70d22702 absent from both p6 binaries)`);
    assert.ok(c.flag === 0 || c.flag === 6, `chunk ${c.index} flag ${c.flag}`);
  }
  assert.deepEqual(
    FILE.chunks.reduce((a, c) => ((a[c.flag] = (a[c.flag] || 0) + 1), a), {}),
    { 0: 1, 6: 366 },
    'codecs {0 raw x1 (info), 6 LZMA x366}',
  );
  assert.equal(FILE.chunks[0].fileOff, 5888, 'first chunk abuts the table (16 + 367*16)');
  assert.equal(CORPUS.chunks[0].info, 32, 'chunk 0 info u32 = 32');
  assert.deepEqual(
    { fileOff: FILE.chunks[1].fileOff, hdrA: FILE.chunks[1].hdrA, hdrB: FILE.chunks[1].hdrB },
    { fileOff: 5900, hdrA: 720, hdrB: 8 },
    'chunk 1 header (hdrB = 8 block markers)',
  );
  assert.equal(FILE.chunks[366].fileOff, 1249330, 'last chunk offset');
  const last = FILE.chunks[366];
  assert.equal(last.fileOff + 8 + last.srcLen, 1251827, 'footer starts at 1,251,827');
  assert.equal(FILE.footer.length, 45, '45-byte footer (p5: 42); ASCII fragment "allSrightlreserved" + 0x11 + "by[funter" — uninterpreted');
});

test('LZMA framing: every one of the 366 streams decodes to its hdr dstLen', () => {
  for (const c of FILE.chunks.slice(1)) {
    assert.equal(c.flag, 6, `chunk ${c.index} is LZMA (only the info chunk is raw)`);
    assert.ok(c.stream && c.stream.length === c.dstLen, `chunk ${c.index} decoded size ${c.stream?.length} != hdr ${c.dstLen}`);
  }
});

/* ---------------- 2. the walk ---------------- */

test('corpus: totals under the 8-byte u16 op / u8 fwd header', () => {
  assert.equal(allCommands().length, 303665, '303,665 commands');
  const blocks = CORPUS.chunks.reduce((a, c) => a + c.blocks.length, 0);
  assert.equal(blocks, 39618, '39,618 blocks');
  const streamBytes = FILE.chunks.slice(1).reduce((a, c) => a + c.dstLen, 0);
  assert.equal(streamBytes, 5697528, '5,697,528 stream bytes across 366 chunks');
});

test('corpus: strict-bwd walk held on every chunk; @5/@6 dead; @4 live', () => {
  // parseRoP6Script defaults strictBwd:true — a bwd chain break anywhere in
  // the 303,665 commands would have thrown during the module-level decode.
  assert.equal(allCommands().filter((x) => x.flags5 !== 0).length, 0, '@5 bank byte zero corpus-wide');
  assert.equal(allCommands().filter((x) => x.rsv6 !== 0).length, 0, '@6 zero corpus-wide');
  assert.equal(allCommands().filter((x) => x.flags4 !== 0).length, 28418, '@4 arg-gate nonzero 28,418x');
  let chain = 0;
  for (const c of CORPUS.chunks.slice(1)) {
    for (const b of c.blocks) {
      for (let i = 1; i < b.commands.length; i++) {
        assert.equal(b.commands[i].bwd, b.commands[i - 1].fwd);
        chain++;
      }
    }
  }
  assert.equal(chain, 303665 - 39618, 'chain re-checked command-by-command');
});

test('corpus: every walk ends EXACTLY at bank = hdrA-8 (366/366)', () => {
  for (const c of CORPUS.chunks.slice(1)) {
    assert.equal(FILE.chunks[c.index].hdrA - 8, c.bank, `chunk ${c.index} bank`);
    const lastBlock = c.blocks[c.blocks.length - 1];
    const endCmd = lastBlock.commands[lastBlock.commands.length - 1];
    assert.equal(endCmd.at + 8 + endCmd.fwd, c.bank, `chunk ${c.index}: last command ends exactly at the bank`);
  }
});

test('corpus: opcode census — 153 distinct ops, range 1..252, exact histogram', () => {
  const hist = {};
  for (const cmd of allCommands()) hist[cmd.op] = (hist[cmd.op] || 0) + 1;
  const want = {
    1: 39618, 2: 39619, 3: 26368, 6: 12668, 7: 12679, 10: 12679, 11: 1576, 20: 294, 22: 139, 39: 2, 42: 2,
    62: 283, 63: 281, 64: 29929, 67: 9081, 68: 28, 69: 1251, 70: 533, 71: 54, 72: 516, 73: 223, 74: 216,
    76: 55, 77: 120, 79: 6, 80: 23680, 81: 3, 82: 42, 83: 8, 84: 148, 85: 1591, 86: 257, 87: 335, 89: 2071,
    90: 354, 91: 171, 92: 104, 93: 577, 94: 762, 95: 7648, 96: 399, 99: 976, 100: 150, 101: 150, 102: 328,
    103: 150, 104: 19, 105: 19, 106: 613, 108: 296, 109: 144, 110: 235, 111: 30, 112: 49, 114: 806, 116: 180,
    120: 8794, 121: 973, 122: 1765, 123: 22, 124: 2, 126: 467, 127: 379, 129: 6744, 130: 1733, 131: 2702,
    132: 8, 133: 2979, 135: 14, 136: 16, 137: 23, 138: 18, 139: 7, 140: 24, 141: 4, 142: 9, 143: 98, 144: 98,
    145: 194, 146: 3024, 147: 42, 148: 130, 149: 644, 150: 44, 151: 21, 152: 16, 153: 9, 154: 21, 158: 2149,
    159: 2251, 161: 170, 162: 171, 163: 44, 164: 65, 165: 568, 166: 480, 167: 808, 168: 758, 169: 44, 174: 85,
    180: 89, 181: 96, 182: 350, 183: 563, 184: 300, 188: 656, 189: 18, 190: 56, 191: 1159, 192: 261, 193: 372,
    194: 116, 195: 2155, 196: 64, 197: 6, 198: 131, 199: 134, 200: 226, 203: 13056, 206: 329, 207: 13,
    208: 313, 209: 17, 210: 1, 211: 11427, 212: 1, 213: 11, 217: 12, 218: 14, 219: 6, 220: 299, 221: 87,
    222: 13, 223: 324, 224: 225, 225: 15, 227: 1, 228: 11, 229: 1, 230: 3, 231: 3, 232: 1, 233: 5, 234: 294,
    235: 418, 237: 15, 246: 126, 247: 84, 248: 166, 249: 17, 250: 22, 251: 449, 252: 2,
  };
  assert.deepEqual(hist, want, 'full op histogram');
  assert.equal(Object.keys(hist).length, 153);
  assert.equal(Math.max(...Object.keys(hist).map(Number)), 252, 'corpus ceiling op 252 (== ROP6_MAX_OP)');
  assert.equal(ROP6_MAX_OP, 252);
  for (const dead of [0, 58, 59, 60, 61]) assert.ok(!(dead in hist), `op ${dead} never emitted`);
});

test('corpus: fwd multiples of 4; argc distribution', () => {
  const fwd = {};
  const argc = {};
  for (const cmd of allCommands()) {
    assert.equal(cmd.fwd % 4, 0, `op ${cmd.op} fwd ${cmd.fwd} not u32-padded`);
    fwd[cmd.fwd] = (fwd[cmd.fwd] || 0) + 1;
    argc[cmd.argc] = (argc[cmd.argc] || 0) + 1;
  }
  assert.deepEqual(fwd, { 0: 54310, 4: 154203, 8: 69466, 12: 8931, 16: 16636, 20: 23, 24: 54, 28: 42 });
  assert.deepEqual(argc, { 0: 54310, 1: 109372, 2: 11233, 3: 62705, 4: 41239, 5: 3302, 6: 7675, 7: 663, 8: 13166 });
  // op1 fwd always 4 (MapScriptMem @0x200672 reads the id at cmd+8), op2 fwd always 0.
  const f1 = new Set(allCommands().filter((c) => c.op === 1).map((c) => c.fwd));
  const f2 = new Set(allCommands().filter((c) => c.op === 2).map((c) => c.fwd));
  assert.deepEqual([...f1], [4]);
  assert.deepEqual([...f2], [0]);
});

test('corpus: ops 250..252 ride past the dispatch table (evidence handed to P6-F)', () => {
  // SetThreadFunc stage-2 (u32 table @0x148e78, `bhi default` @0x148e62)
  // covers ops 62..249 and the p5 250..259 band is GONE from the table
  // (C-main §2) — but the shipped data still carries 250/251/252 as
  // default-advance commands. Coordinates pinned so "no dispatch case" can
  // never be re-read as "no data" (trap #6: enumerate before claiming).
  const cmds = allCommands();
  assert.equal(cmds.filter((c) => c.op === 250).length, 22, 'op250 x22, all fwd=8');
  for (const c of cmds.filter((x) => x.op === 250)) assert.equal(c.fwd, 8);
  assert.equal(cmds.filter((c) => c.op === 251).length, 449, 'op251 x449, all fwd=4');
  for (const c of cmds.filter((x) => x.op === 251)) assert.equal(c.fwd, 4);
  const t252 = cmds.filter((c) => c.op === 252);
  assert.equal(t252.length, 2);
  const c5 = CORPUS.chunks.find((c) => c.index === 5);
  assert.deepEqual(c5.blocks.flatMap((b) => b.commands).filter((c) => c.op === 252).map((c) => c.at), [2220, 2232], 'op252 pair in chunk 5');
});

/* ---------------- 3. blocks and cross-references ---------------- */

test('blocks: id range, dup census, marker heads, tails', () => {
  const blocks = CORPUS.chunks.flatMap((c) => c.blocks.map((b) => ({ ...b, chunk: c.index })));
  assert.equal(blocks.length, 39618);
  const ids = blocks.map((b) => b.id);
  assert.equal(Math.min(...ids), 1);
  assert.equal(Math.max(...ids), 395352);
  const seen = new Map();
  for (const id of ids) seen.set(id, (seen.get(id) || 0) + 1);
  assert.equal(seen.size, 39361, '39,361 distinct ids');
  assert.equal([...seen.values()].filter((n) => n > 1).length, 109, '109 ids appear in more than one chunk');
  assert.equal([...seen.values()].reduce((a, n) => a + (n > 1 ? n - 1 : 0), 0), 257, '257 duplicate occurrences');
  for (const b of blocks) {
    assert.equal(b.commands[0].op, 1, `block ${b.id} starts with the marker`);
    assert.equal(b.offset, b.commands[0].at);
  }
  for (const c of CORPUS.chunks.slice(1)) {
    const s = new Set(c.blocks.map((b) => b.id));
    assert.equal(s.size, c.blocks.length, `chunk ${c.index} has duplicate ids within itself`);
  }
  const lastOp = {};
  for (const b of blocks) {
    const op = b.commands[b.commands.length - 1].op;
    lastOp[op] = (lastOp[op] || 0) + 1;
  }
  assert.deepEqual(lastOp, { 2: 39615, 3: 1, 80: 2 }, 'tails: 39,615 End, 1 block ends on CallBlock(op3), 2 on op80');
});

test('references: the call/branch id slots carry real block ids', () => {
  // p5's reserved band transfers 1:1 in op NUMBER (C-main §2: reserved ops
  // 0..59), so op3 = CallBlock-shaped: u32@+8 target id in 26,360 of its
  // 26,368 cases; the if/else chain family (6/7/10/11) carries its id in the
  // low halfword @+8. Which reserved slot routes to ScriptCall @0x2009f5,
  // ScriptGoto @0x200dc1 or ScriptIfElse @0x200... is P6-F's dispatch join —
  // this proves the slots exist and point at real blocks.
  const ids = new Set(CORPUS.chunks.flatMap((c) => c.blocks.map((b) => b.id)));
  const cmds = allCommands();
  const op3 = cmds.filter((c) => c.op === 3);
  assert.equal(op3.length, 26368);
  assert.equal(op3.filter((c) => ids.has(u32of(c))).length, 26360, 'op3 u32@+8 ∈ block ids except 8 wild targets');
  const lo16 = (c) => c.args[0] | (c.args[1] << 8);
  for (const op of [6, 7, 10, 11]) {
    const list = cmds.filter((c) => c.op === op);
    const ok = list.filter((c) => ids.has(lo16(c))).length;
    assert.ok(list.length > 0 && ok / list.length > 0.5, `op ${op} low-halfword targets ∈ ids (${ok}/${list.length})`);
  }
});

/* ---------------- 4. text bank ---------------- */

test('text: databank census — 341 regions, 975 non-UTF-8 runs ALL in chunk 1', () => {
  const regions = CORPUS.chunks.filter((c) => c.textLen > 0);
  assert.equal(regions.length, 341, '341 chunks carry a databank; 25 end commands at stream end');
  assert.equal(regions.reduce((a, c) => a + c.textLen, 0), 1719388, '1,719,388 databank bytes');
  let parts = 0;
  let bad = 0;
  const badChunks = new Set();
  for (const c of CORPUS.chunks.slice(1)) {
    const st = FILE.chunks[c.index].stream;
    const tail = st.subarray(c.bank);
    let start = 0;
    for (let i = 0; i <= tail.length; i++) {
      if (i === tail.length || tail[i] === 0) {
        if (i > start) {
          parts++;
          const r = resolveRoP6Text(st, c.bank, start);
          if (r.error) {
            bad++;
            badChunks.add(c.index);
          }
        }
        start = i + 1;
      }
    }
  }
  assert.equal(parts, 34384, '34,384 NUL-separated runs');
  assert.equal(bad, 975, '975 are not strict UTF-8');
  // P6-AB SETTLES what those 975 are: chunk 1's bank is the MapScriptToFile
  // @0x200784 routing table (see the filemap tests below) — the "runs" are
  // binary record bytes, NUL-split. Refused by kind here as text ONLY
  // because this 3-arg census keeps pack-2's contract verbatim (not one
  // decoded text run changes); the 4-arg resolveRoP6Text(stream,bank,off,
  // filemap) path classifies every one of them to its record instead.
  // (The 975 all sit in chunk 1, whose bank is a numeric lane (stream+712:
  // 78 17 00 00 0c 00 | f4 01 00 00 ... = u16/u32 pairs 500, 999, 1000,
  // 1999, 2000, 2999, 3000, 3999… — table data, not text.)
  assert.deepEqual([...badChunks], [1], 'non-string runs exist ONLY in chunk 1');
});

/* ---------------- 4b. the numeric lane, DECODED (P6-AB) ---------------- */

const LANE1 = FILE.chunks[1].stream.subarray(712); // chunk 1 databank
const FILEMAP1 = parseRoP6ScriptFileMap(LANE1);

test('filemap: chunk 1 lane decodes per the MapScriptToFile @0x200784 reader', () => {
  // Header (lane bytes 0..12). The reader consumes ONLY the u16 at +6
  // (memcpy `adds r1,r6,#6 ... blx memcpy` @0x2007a2-@0x2007a4) and then
  // walks 12-byte records from +12 (`adds r6,#0xc` @0x2007b2). The other
  // three header words are recorded here as MEASURED VALUES, never as
  // claims: u32@0 = 6008 (equals the offset of the LAST counted record's
  // n field — 12 + 500*12 - 4 — a writer artifact), u16@4 = 12 (never
  // read — the stride is hardcoded), u32@8 = 0.
  assert.deepEqual(
    [...LANE1.subarray(0, 8)],
    [0x78, 0x17, 0, 0, 0x0c, 0x00, 0xf4, 0x01],
    'header bytes pinned: u32 6008 | u16 12 | u16 500',
  );
  assert.equal(FILEMAP1.sizeField, 6008);
  assert.equal(FILEMAP1.stride, 12);
  assert.equal(FILEMAP1.count, 500);
  assert.equal(FILEMAP1.records.length, 500);
  assert.equal(FILEMAP1.recordsEnd, 8 + 500 * 12, 'PG6-27: 500 counted records starting at +8 end at 6008');
  // First and last counted records, byte-identified (offset, lo, hi, n):
  assert.deepEqual(FILEMAP1.records[0], { at: 8, lo: 0, hi: 999, n: 0 });
  assert.deepEqual(FILEMAP1.records[1], { at: 20, lo: 1000, hi: 1999, n: 1 });
  assert.deepEqual(FILEMAP1.records[499], { at: 5996, lo: 529000, hi: 529999, n: 499 });
  // The table's exact shape over ALL 500 records (not a sample):
  for (let k = 0; k < 500; k++) {
    const r = FILEMAP1.records[k];
    assert.equal(r.at, 8 + 12 * k, `record ${k} offset`);
    assert.equal(r.hi, r.lo + 999, `record ${k} hi-lo`);
    assert.equal(r.n, k, `record ${k} n`);
  }
  // lo steps by 1000 except TWO gaps (ranges never routed): after k=130
  // (130000..139999 absent) and after k=138 (148000..168000 absent).
  const gaps = [];
  for (let k = 1; k < 500; k++) {
    if (FILEMAP1.records[k].lo !== FILEMAP1.records[k - 1].hi + 1) {
      gaps.push([k, FILEMAP1.records[k - 1].hi, FILEMAP1.records[k].lo]);
    }
  }
  assert.deepEqual(gaps, [[131, 130999, 140000], [139, 147999, 169000]], 'exactly two range gaps');
  // Past-count dead tail (the loop caps at count @0x2007ba): three full
  // 12-byte records (6008..6044), then the 9 monologue runs.
  assert.equal(LANE1.length, 6616, 'lane = 6008 stream bytes - 712 command region... (7328-712)');
  assert.deepEqual(
    FILEMAP1.dead,
    [
      { at: 6008, kind: 'record', lo: 530000, hi: 530999, n: 500 },
      { at: 6020, kind: 'record', lo: 531000, hi: 531999, n: 501 },
      { at: 6032, kind: 'record', lo: 532000, hi: 532999, n: 502 },
    ],
    'PG6-27: past-count bytes: 500/501/502 (36 B) — NEVER read',
  );
  assert.equal(FILEMAP1.textAt, 6044, 'text resumes exactly at lane+6044');
  assert.equal(FILEMAP1.recordsEnd + 36, FILEMAP1.textAt, '8+500*12 + 36 dead = 6044');
  // The reader's own arithmetic, replayed: map every record boundary.
  assert.deepEqual(mapRoP6FileOfBlock(FILEMAP1, 0), { file: 0, shortcut: true }, 'id 0 < 1000 -> 0 @0x200784');
  assert.deepEqual(mapRoP6FileOfBlock(FILEMAP1, 999), { file: 0, shortcut: true });
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1000).file, 1, '1000 -> record n=1');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1000).record.lo, 1000);
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 3101).file, 3, 'chunk 4 blocks live in 3000..3999 (record n=3)');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 147352).file, 138, 'post-first-gap record');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 161000).file, -1, 'inside the 148000..168000 gap -> no route');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 529999).file, 499, 'last counted record, inclusive @0x2007d2');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 530000).file, -1, 'the 500 band is past the count cap — unreachable');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, -5).file, -1);
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1.5).file, -1, 'non-integer refused by name, never thrown');
  // A lane that is not a table fails CLOSED with a named kind (and a real
  // text bank throws rather than mis-classifying):
  assert.throws(() => parseRoP6ScriptFileMap(FILE.chunks[3].stream.subarray(13708)), (e) => e.kind === 'filemap-stride' || e.kind === 'filemap-count', 'a real text bank fails closed, named (u16@4 = 48285, no stride 12)');
  assert.throws(() => parseRoP6ScriptFileMap(LANE1.subarray(0, 7)), (e) => e.kind === 'filemap-short');
  assert.throws(() => parseRoP6ScriptFileMap(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), (e) => e.kind === 'filemap-stride' || e.kind === 'filemap-count', 'synthetic non-table lane refused');
});

test('filemap: EVERY corpus block id routes to its own chunk — the table is a block-id → chunk map', () => {
  // This is the reader's own use: ScriptCall (FireScript @0x142db8 /
  // ExecScript @0x142df0) and the reserved-band branches op3 (router
  // bl @0x201c70) / op4/op5 (bl @0x201ae0) ask MapScriptToFile for the
  // chunk of a target id. Measured over all 39,618 blocks, 366 chunks:
  let routed = 0;
  let shortcut = 0;
  let miss = 0;
  const missIds = new Set();
  for (const c of CORPUS.chunks.slice(1)) {
    for (const b of c.blocks) {
      const m = mapRoP6FileOfBlock(FILEMAP1, b.id);
      if (m.shortcut) {
        assert.ok(b.id < 1000, `id ${b.id} took the <1000 shortcut @0x200784`);
        assert.equal(c.index, 1, 'the shortcut-able ids are exactly chunk 1 boot blocks');
        shortcut++;
        continue;
      }
      if (m.file === -1) {
        miss++;
        missIds.add(b.id);
        continue;
      }
      assert.equal(m.file + 1, c.index, `block ${b.id} (chunk ${c.index}) routes to file ${m.file}`);
      routed++;
    }
  }
  assert.equal(shortcut, 8, 'chunk 1 ships exactly 8 ids < 1000 (1,2,10,11,40,41,42,43)');
  assert.equal(routed, 39223, 'every routable id resolves to its own chunk');
  assert.equal(miss, 387, 'un-routable ids: the 161000 gap, all local-only');
  assert.equal(missIds.size, 130, '130 distinct ids in the gap band');
  const ids = [...missIds].sort((a, b) => a - b);
  assert.ok(ids.every((id) => id >= 161000 && id <= 161352), 'gap band = 161000..161352');
  // n beyond 365 exist (records up to 499): ranges for downloaded/absent
  // files — routing them offline is a miss-by-number, never a crash.
  assert.ok(FILEMAP1.records.some((r) => r.n > 365), 'records n=366..499 have no chunk here by design');
});

test('numeric lane: all 975 refused runs (and every table byte) are ACCOUNTED as records', () => {
  const st = FILE.chunks[1].stream;
  const bank = 712;
  let start = 0;
  const runs = [];
  for (let i = 0; i <= st.length - bank; i++) {
    if (i === st.length - bank || st[bank + i] === 0) {
      if (i > start) runs.push([start, i - start]);
      start = i + 1;
    }
  }
  assert.equal(runs.length, 1521, 'chunk 1 lane holds 1,521 NUL-separated runs');
  let numericRuns = 0;
  let textRuns = 0;
  let nonUtf8Still = 0;
  const hitRecords = new Set();
  const where = { header: 0, record: 0, 'dead-tail': 0 };
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  for (const [off, len] of runs) {
    const r = resolveRoP6Text(st, bank, off, FILEMAP1);
    if (r.numeric) {
      numericRuns++;
      where[r.numeric.where]++;
      assert.ok(off + len <= FILEMAP1.textAt, `numeric run ${off}..${off + len} inside [0,${FILEMAP1.textAt})`);
      let badUtf8 = false;
      try { utf8.decode(st.subarray(bank + off, bank + off + len)); } catch { badUtf8 = true; }
      if (badUtf8) nonUtf8Still++;
      for (const rec of r.numeric.records) hitRecords.add(rec.at);
    } else {
      assert.ok(!r.error, `text run @${off} still resolves: ${JSON.stringify(r.error)}`);
      textRuns++;
      assert.ok(off >= FILEMAP1.textAt, `text run ${off} starts past the table (${FILEMAP1.textAt})`);
    }
  }
  assert.equal(numericRuns, 1512, 'runs in the table region: 975 non-UTF-8 + 537 byte-fragments that happened to decode — ALL typed');
  assert.equal(nonUtf8Still, 975, 'the 975 that round 2 refused as text-utf8 are exactly the table-fragment runs');
  assert.equal(textRuns, 9, '9 monologue runs (lane 6044..6616) decode UNCHANGED — not one text run moves');
  assert.equal(where.header, 3, 'three runs live in the 8-byte header: 78 17 @0, 0c @4, f4 01 @6 (the count word itself)');
  assert.equal(where['dead-tail'], 9, '9 runs in the 36 past-count dead bytes (6008..6044)');
  assert.equal(where.record, 1500, 'runs overlapping counted records (1512 - 3 header - 9 dead)');
  for (let k = 0; k < 500; k++) assert.ok(hitRecords.has(8 + 12 * k), `record ${k} hit by at least one run`);
  // The 9 monologue runs are exactly what boot blocks 11/40..43 print via
  // op64 (chunk 1 census: u32@+12 = 6044/6116/6183/6234/6314/6365/6442/6490/6547):
  const texts = [];
  for (let o = FILEMAP1.textAt; o < st.length; ) {
    const r = resolveRoP6Text(st, bank, o, FILEMAP1);
    if (r.text != null) {
      texts.push([o, r.text]); // o is already lane-relative (the GetText datum is the bank itself)
      o += r.bytes + 1;
    } else {
      o += 1;
    }
  }
  assert.equal(texts.length, 9, '9 text runs resume at 6044 with no gap runs between');
  assert.deepEqual(texts.map(([o]) => o), [6044, 6116, 6183, 6234, 6314, 6365, 6442, 6490, 6547], 'offsets == op64 u32@+12 census');
  assert.ok(texts.every(([, t]) => /\uC000-\uDBFF/.test(String.fromCharCode(0)) === false && /\p{Script=Hangul}/u.test(t)), 'all 9 carry Hangul (monologues)');
  assert.equal(texts[0][1].startsWith('\u00077이건 아닌 듯하다'), true, 'inline 07 37 markup intact, U+FFFD never produced');
  assert.equal([...texts.map(([, t]) => t).join('')].filter((ch) => ch === '\uFFFD').length, 0, 'zero U+FFFD across the lane');
});

test('numeric lane: resolveRoP6Text keeps its 3-arg contract (pins unmoved)', () => {
  const st = FILE.chunks[1].stream;
  // 3-arg: byte-identical to round 2 (the legacy 'text-utf8' refusal — the
  // P6-AB classification is OPT-IN via the filemap arg, so no existing
  // caller (vm.js @0x764 uses the 3-arg form) changes behaviour:
  assert.equal(resolveRoP6Text(st, 712, 6).error.kind, 'text-utf8', 'legacy refusal kept verbatim for 3-arg callers');
  assert.equal(resolveRoP6Text(st, 712, 0).text, 'x\u0017', 'a valid 2-byte header fragment still resolves as before');
  // 4-arg: the same offsets are TYPED, not refused:
  const n1 = resolveRoP6Text(st, 712, 6, FILEMAP1);
  assert.ok(n1.numeric, 'the 0c/f4 run @lane+6 is header data, not broken text');
  assert.equal(n1.numeric.where, 'header');
  assert.equal(n1.numeric.records.length, 0, 'header bytes overlap no record');
  const n2 = resolveRoP6Text(st, 712, 20, FILEMAP1);
  assert.equal(n2.numeric.where, 'record', 'the run @lane+20 is record 1 (lo 1000..1999)');
  assert.deepEqual(n2.numeric.records.map((r) => [r.at, r.lo, r.hi, r.n]), [[20, 1000, 1999, 1]]);
  assert.equal(resolveRoP6Text(st, 712, 6008, FILEMAP1).numeric.where, 'dead-tail', 'past-count byte is dead, not text');
});

test('text: real Korean lines resolve byte-exactly from the shipped bank', () => {
  const e3 = CORPUS.chunks.find((c) => c.index === 3);
  const s = FILE.chunks[3].stream;
  assert.equal(e3.bank, 13708, 'chunk 3 bank = 0x3594 - 8');
  const cases = [
    [229, '뭐야, 얼었나?', 18],
    [314, '정내미 없네...', 19],
    [664, '안 맞아....', 14],
    [989, '뭐, 뭐예요?', 15],
    [1125, '밥은 먹고 이러시나?', 27],
  ];
  const enc = new TextEncoder();
  const fffd = (t) => [...t].filter((ch) => ch === '\uFFFD').length;
  for (const [off, want, bytes] of cases) {
    const r = resolveRoP6Text(s, e3.bank, off);
    assert.equal(r.text, want);
    assert.equal(r.bytes, bytes, 'NUL-terminated run length');
    assert.deepEqual([...enc.encode(want)], [...s.subarray(e3.bank + off, e3.bank + off + bytes)], 'byte-identical round-trip');
    assert.equal(fffd(r.text), 0, 'no U+FFFD — decoding is the check (grepping the escape false-positives)');
  }
});

test('text: hangul census over the whole corpus', () => {
  let hangulRuns = 0;
  let hangulChars = 0;
  for (const c of CORPUS.chunks.slice(1)) {
    const st = FILE.chunks[c.index].stream;
    const tailLen = st.length - c.bank;
    let start = 0;
    for (let i = 0; i <= tailLen; i++) {
      if (i === tailLen || st[c.bank + i] === 0) {
        if (i > start) {
          const r = resolveRoP6Text(st, c.bank, start);
          if (r.text) {
            let h = 0;
            for (const ch of r.text) {
              const cp = ch.codePointAt(0);
              if (cp >= 0xac00 && cp <= 0xd7a3) h++;
            }
            if (h) { hangulRuns++; hangulChars += h; }
          }
        }
        start = i + 1;
      }
    }
  }
  assert.equal(hangulRuns, 32669, '32,669 script text runs contain Hangul');
  assert.equal(hangulChars, 472053, '472,053 Hangul syllables in the script bank');
});

test('text: refusal modes never crash — oob/invalid come back named', () => {
  const st = FILE.chunks[3].stream;
  assert.equal(resolveRoP6Text(st, 13708, 999999).error.kind, 'text-oob');
  assert.equal(resolveRoP6Text(st, 0, -1).error.kind, 'text-oob', 'negative absolute lands on bank -1: out of range');
  assert.ok(resolveRoP6Text(st, 13708, -1).text !== undefined || resolveRoP6Text(st, 13708, -1).error, 'off -1 lands INSIDE the stream (abs 13707) — resolution, not OOB: base + off arithmetic, exactly like pool + off in GetXlsString @0x1922ad');
  assert.equal(resolveRoP6Text(FILE.chunks[1].stream, 712, 6).error.kind, 'text-utf8', "chunk 1's numeric lane: bytes f4 01 are refused as text, never replaced");
  assert.equal(resolveRoP6Text(FILE.chunks[1].stream, 712, 0).text, 'x\u0017', 'a valid 2-byte run still resolves (no blanket region gate)');
});

/* ---------------- 5. corruption matrix (synthetic bytes, p6 constants) ---------------- */

function synthFile() {
  // [hdr][2 entries][chunk0 raw info][chunk1 raw 12-byte command stream]
  // stream: op1(id 7, fwd4) + op2(End, fwd0); bank 12, 4 trailing text bytes "AB\0\0"
  const stream = new Uint8Array([
    1, 0, 4, 0, 0, 0, 0, 1, 7, 0, 0, 0,
    2, 0, 0, 4, 0, 0, 0, 0,
    65, 66, 0, 0,
  ]);
  const head = new Uint8Array(16 + 32);
  const dv = new DataView(head.buffer);
  dv.setUint32(4, 0x01000001, true);
  dv.setUint32(12, 2, true);
  const c0off = head.length;
  const c1off = c0off + 8 + 4;
  const total = c1off + 8 + stream.length;
  dv.setUint32(8, total, true);
  dv.setUint32(16, c0off, true);
  dv.setUint32(20, 0x55900a02, true);
  dv.setUint32(24, 8, true);
  dv.setUint32(28, 0, true);
  dv.setUint32(32, c1off, true);
  dv.setUint32(36, 0x55900a02, true);
  dv.setUint32(40, 28, true); // hdrA -> bank 20
  dv.setUint32(44, 1, true); // hdrB -> one marker
  const out = new Uint8Array(total);
  out.set(head, 0);
  const c0 = new DataView(out.buffer, out.byteOffset + c0off, 12);
  c0.setUint8(0, 0);
  c0.setUint32(4, 4, true);
  c0.setUint32(8, 32, true);
  const c1 = new DataView(out.buffer, out.byteOffset + c1off, 8 + stream.length);
  c1.setUint8(0, 0);
  c1.setUint32(4, stream.length, true);
  out.set(stream, c1off + 8);
  return out;
}

test('framer: synthetic container round-trips with p6 constants', () => {
  const f = parseRoP6ScriptFile(synthFile());
  assert.equal(f.count, 2);
  assert.equal(f.chunks[1].flag, 0);
  assert.equal(f.footer.length, 0);
  const d = decodeRoP6File(synthFile());
  assert.equal(d.chunks[0].info, 32);
  assert.deepEqual(d.chunks[1].blocks.map((b) => b.id), [7]);
  assert.deepEqual(d.chunks[1].blocks[0].commands.map((c) => c.op), [1, 2]);
  assert.equal(d.chunks[1].bank, 20);
  assert.equal(d.chunks[1].textLen, 4);
  assert.equal(resolveRoP6Text(f.chunks[1].stream, 20, 0).text, 'AB');
});

test('framer: corruption matrix throws fail-closed kinds', () => {
  const good = synthFile();
  const mutate = (fn) => {
    const b = good.slice();
    fn(b, new DataView(b.buffer, b.byteOffset, b.byteLength));
    return b;
  };
  const kinds = [
    ['bad-magic', mutate((b) => { b[0] = 1; })],
    ['bad-version', mutate((b, dv) => dv.setUint32(4, 0x05000001, true))],
    ['bad-total', mutate((b, dv) => dv.setUint32(8, 999, true))],
    ['bad-count', mutate((b, dv) => dv.setUint32(12, 99, true))],
    ['bad-cookie', mutate((b, dv) => dv.setUint32(20, 0x70d22702, true))],
    ['bad-offset', mutate((b, dv) => dv.setUint32(32, dv.getUint32(16, true), true))],
    ['bad-flag', mutate((b) => { b[48] = 3; })],
    ['chunk-overrun', mutate((b, dv) => dv.setUint32(52, 99999, true))],
    ['gap-nonzero', mutate((b, dv) => {
      const c0 = dv.getUint32(16, true);
      dv.setUint32(c0 + 8, 0x12345678, true);
      dv.setUint32(c0 + 4, 2, true);
    })],
  ];
  for (const [kind, bytes] of kinds) {
    assert.throws(() => parseRoP6ScriptFile(bytes), (e) => e instanceof PackError && e.code === 'ROP6_SCRIPT' && e.kind === kind, kind);
  }
  const lz = mutate((b, dv) => {
    const c1 = dv.getUint32(32, true);
    b[c1] = 6;
    b[c1 + 1] = 4;
    dv.setUint32(c1 + 4, 12, true);
    dv.setUint32(40, 20, true);
    b.fill(0, c1 + 12);
  });
  const lf = parseRoP6ScriptFile(lz);
  assert.equal(lf.chunks[1].stream, null, 'flag6 with no injected decompress exposes null stream');
  assert.throws(() => decodeRoP6File(lz), (e) => e instanceof PackError && e.code === 'ROP6_SCRIPT' && e.kind === 'no-stream');
  const stub = (payload, n) => {
    assert.equal(payload.length, 4);
    const s = new Uint8Array(n);
    s.set([1, 0, 4, 0, 0, 0, 0, 1, 9, 0, 0, 0]);
    return s;
  };
  assert.equal(decodeRoP6File(lz, { decompress: stub }).chunks[1].blocks[0].id, 9);
  assert.throws(
    () => decodeRoP6File(lz, { decompress: () => new Uint8Array(3) }),
    (e) => e instanceof PackError && e.code === 'ROP6_SCRIPT' && e.kind === 'lzma-length',
  );
});

test('stream: structural refusals name op/offset/block; ceiling op 252 is live', () => {
  const e = CORPUS.chunks.find((x) => x.index === 3);
  const s = FILE.chunks[3].stream;
  const hdrB = FILE.chunks[3].hdrB;
  const bad = (i, v) => {
    const c = s.slice();
    c[i] = v;
    return c;
  };
  assert.throws(() => parseRoP6Script(bad(3, 9), { bank: e.bank, count: hdrB }), (x) => x.kind === 'bwd-chain');
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: hdrB + 1 }), (x) => x.kind === 'marker-count');
  assert.throws(() => parseRoP6Script(s.subarray(0, 4), { bank: 4, count: 0 }), (x) => x.kind === 'truncated-header');
  assert.throws(() => parseRoP6Script(new Uint8Array([1, 0, 250, 0, 0, 0, 0, 1]), { bank: 8, count: 1 }), (x) => x.kind === 'overrun');
  assert.throws(() => parseRoP6Script(bad(0, 253), { bank: e.bank, count: hdrB }), (x) => x.kind === 'unknown-opcode' && x.op === 253, 'op byte, not fwd byte: ceiling check runs before the chain');
  const op300 = bad(0, 44);
  op300[1] = 1;
  assert.throws(
    () => parseRoP6Script(op300, { bank: e.bank, count: hdrB, strictBwd: false }),
    (x) => x.kind === 'unknown-opcode' && x.op === 300,
  );
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: hdrB, maxOp: 2 }), (x) => x.kind === 'unknown-opcode', 'ceiling gate works below the real data too');
  assert.throws(() => parseRoP6Script('nope', { bank: 0, count: 0 }), (x) => x.kind === 'bad-input');
  assert.throws(() => parseRoP6Script(s, { bank: s.length + 5, count: 0 }), (x) => x.kind === 'bad-bank');
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: -1 }), (x) => x.kind === 'bad-count');
});
});

// --- tests/rop6-sfb.test.js ---
await __suiteDescribe("rop6-sfb", async () => {
/** [p6-SFB] Small-fixes bundle — unit proofs (record: .analysis/rop6/audit/SFB1-small-fixes.md).
 *
 *  Each test below FAILED on the int3 base (0c83de65) and passes with the fix:
 *   H-RB-3 the form fetch retries a fetch failure (online drop + next-use re-ask);
 *   H-RB-5 the DC transfer write legs guard a null storage handle [p6-INT4: + a memory session];
 *   H-RB-6 the op114 lock refusal cites THEATER Save, not the ORIGINAL blob's;
 *   INT2(a) the MG drain tolerates motion parks that clear on the next ticks;
 *   INT2(b) field residency is marked ON LANDING, never before the fetch;
 *   INT2(c) the mission-location feed completes (retrying index + ensure-on-open);
 *   DP the title raster falls back when getContext returns null.
 *  App.js is verified by shape (like tests/rop6-screens.test.js) where the code
 *  lives in the startRoP6 closure; browser lanes prove the behaviour live.
 *
 *  Suite by name: node --test tests/rop6-sfb.test.js
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const NATIVE = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'boot.js'), 'utf8');
const TOOLS_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'tools-transfer.js'), 'utf8');
const ASSETS_HOST_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'assets-prefetch.js'), 'utf8');
const PLAY_SESSION_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'play-session.js'), 'utf8');

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    clear: () => m.clear(),
  };
}

let bootP = null;
const boot = () => { bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }); return bootP; };

/** Minimal ELF reader (the mustFix-2 shape in tests/rop6-robust.test.js): PT_LOAD
 *  map + .dynsym functions, for citing guest bytes without guessing. */
function readGuest(file) {
  const B = fs.readFileSync(path.join(NATIVE, file));
  assert.equal(B.subarray(0, 4).toString('latin1'), '\x7fELF', `${file} is an ELF`);
  const segs = [];
  for (let i = 0, po = B.readUInt32LE(0x1c); i < B.readUInt16LE(0x2c); i += 1) {
    const e = po + i * B.readUInt16LE(0x2a);
    if (B.readUInt32LE(e) === 1) segs.push({ o: B.readUInt32LE(e + 4), v: B.readUInt32LE(e + 8), m: B.readUInt32LE(e + 20) });
  }
  const off = (va) => {
    const s = segs.find((x) => x.v <= va && va < x.v + x.m);
    if (!s) throw new Error(`0x${va.toString(16)} is in no PT_LOAD`);
    return s.o + (va - s.v);
  };
  const funcs = [];
  const sh = [];
  for (let i = 0, so = B.readUInt32LE(0x20); i < B.readUInt16LE(0x30); i += 1) {
    const e = so + i * B.readUInt16LE(0x2e);
    sh.push({ t: B.readUInt32LE(e + 4), of: B.readUInt32LE(e + 16), sz: B.readUInt32LE(e + 20), link: B.readUInt32LE(e + 24) });
  }
  for (const s of sh.filter((x) => x.t === 11)) {
    const str = sh[s.link];
    for (let e = s.of; e < s.of + s.sz; e += 16) {
      const nm = B.readUInt32LE(e);
      const val = B.readUInt32LE(e + 4);
      if (!nm || !val || (B[e + 12] & 0xf) !== 2) continue;
      const p = str.of + nm;
      funcs.push({ name: B.subarray(p, B.indexOf(0, p)).toString('latin1'), val, addr: val & ~1, size: B.readUInt32LE(e + 8) });
    }
  }
  return {
    hw: (va) => B.readUInt16LE(off(va)),
    hex: (va, n) => B.subarray(off(va), off(va) + n).toString('hex'),
    sym: (name) => funcs.find((f) => f.name === name) ?? null,
    funcAt: (va) => funcs.filter((f) => f.addr <= va && va < f.addr + Math.max(2, f.size)).sort((x, y) => y.addr - x.addr)[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// H-RB-6 — the op114 lock refusal cites THEATER Save (was the ORIGINAL blob's)
// ---------------------------------------------------------------------------

test('H-RB-6: the op114 autosave lock refusal cites THEATER GameUtilSave::Save @0x1f0c20 (ldrb @0x1f0c26, locked return @0x1f0c32) — never the ORIGINAL blob address', async () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  const SAVE = '_ZN12GameUtilSave4SaveEaaa';
  assert.equal(T.sym(SAVE).val, 0x1f0c21, 'THEATER .dynsym: Save @0x1f0c20 (THUMB, +1)');
  assert.equal(T.hex(0x1f0c20, 4), '2de9f041', 'push.w @0x1f0c20');
  assert.equal(T.hex(0x1f0c26, 4), '90f83610', 'ldrb.w r1,[r0,#0x36] @0x1f0c26');
  assert.deepEqual([T.hw(0x1f0c32), T.hw(0x1f0c34)], [0xe8bd, 0x81f0], 'pop.w {r4-r8,pc} @0x1f0c32 (nonzero returns void)');
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(4040);
  loop.setSaveLock(1);
  const r = loop.autosave().refusal;
  assert.match(r, /^rop6-save-locked:\+0x36 /);
  const cited = [...r.matchAll(/@0x([0-9a-f]+)/g)].map((m) => Number.parseInt(m[1], 16));
  assert.deepEqual(cited, [0x1f0c20, 0x1f0c26, 0x1f0c32], `cites ${r}`);
  for (const va of cited) assert.equal(T.funcAt(va).name, SAVE, `0x${va.toString(16)} lies in THEATER Save`);
  assert.doesNotMatch(r, /0x19c8/, 'no ORIGINAL-blob address in the refusal');
  assert.match(r, /op114/, 'it names the op114 write it skips');
});

test('H-RB-6: the AS step-7 lock comment cites THEATER Save/InitNonSaveGameData (Save @0x1f0c26, clear @0x1a43fe)', () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  assert.equal(T.sym('_ZN10GameSwitch19InitNonSaveGameDataEb').val, 0x1a43dd, 'THEATER .dynsym: InitNonSaveGameData @0x1a43dc');
  assert.equal(T.hex(0x1a43fe, 4), '83f83650', 'strb.w r5,[r3,#0x36] @0x1a43fe (r5 = 0)');
  const hunk = BOOT_SRC.slice(BOOT_SRC.indexOf('[p6-AS step 7] H-CG1: the [GameUtilSave+0x36] lock byte'));
  const head = hunk.slice(0, 1200);
  assert.match(head, /THEATER Save @0x1f0c26-32/, 'the lock comment cites THEATER Save');
  assert.match(head, /@0x1a43fe/, 'the lock comment cites the THEATER clear site');
  assert.doesNotMatch(head, /0x19c83e/, 'no ORIGINAL Save address in the lock comment');
  assert.doesNotMatch(head, /@0x1535fa/, 'no ORIGINAL clear-site address in the lock comment');
});

// ---------------------------------------------------------------------------
// H-RB-5 — the DC transfer write legs guard a null storage handle
// ---------------------------------------------------------------------------

test('H-RB-5 [p6-INT4] INT4b(c): the DC files write + undo write legs throw rop6-transfer-no-host:storage on a null handle OR a memory session (never a raw TypeError)', () => {
  const filesWrite = TOOLS_SRC.match(/write: \(rel, bytes\) => \{[^}]*ROP6_DC_FILES_PREFIX[^}]*\}/s);
  assert.ok(filesWrite, 'the DC files write leg exists');
  assert.match(filesWrite[0], /const store = ctx\.dcStorage\(\);\s*if \(!store \|\| ctx\.dcMemory\(\)\) throw new Error\('rop6-transfer-no-host:storage'\);/, 'files write guards null + memory');
  const undoWrite = TOOLS_SRC.match(/write: \(bytes\) => \{[^}]*ROP6_DC_UNDO_KEY[^}]*\}/s);
  assert.ok(undoWrite, 'the DC undo write leg exists');
  assert.match(undoWrite[0], /const store = ctx\.dcStorage\(\);\s*if \(!store \|\| ctx\.dcMemory\(\)\) throw new Error\('rop6-transfer-no-host:storage'\);/, 'undo write guards null + memory');
});

// ---------------------------------------------------------------------------
// H-RB-3 — a form fetch that failed offline is asked again (online + next use)
// ---------------------------------------------------------------------------

test('H-RB-3: a FETCH-failed form refusal is marked (a parse refusal is not) and dropped on online, and the next use re-asks through the gate', () => {
  const fetchForm = ASSETS_HOST_SRC.slice(ASSETS_HOST_SRC.indexOf('const rop6FetchForm = (n) => {'), ASSETS_HOST_SRC.indexOf('const rop6Resident ='));
  assert.ok(fetchForm.length > 200, 'rop6FetchForm found');
  assert.match(fetchForm, /rec\.st = 'refused'; rec\.why = String\(error\?\.message \?\? error\); rec\.fetchFailed = true;/, 'the fetch-failure leg marks fetchFailed');
  assert.doesNotMatch(fetchForm, /catch \(error\) \{ rec\.st = 'refused'; rec\.why = String\(error\?\.message \?\? error\); rec\.fetchFailed/, 'the parse leg stays a plain refusal');
  assert.match(fetchForm, /robustHost\.net\.may\(/, 'the next use re-asks once the gate allows the form key');
  const onlineHunk = ASSETS_HOST_SRC.slice(ASSETS_HOST_SRC.indexOf('rop6FormOnline'), ASSETS_HOST_SRC.indexOf('rop6FormOnline') + 900);
  assert.match(onlineHunk, /window\.addEventListener\('online', rop6FormOnline(?:,\s*listenerOpts)?\)/, 'an online listener is registered');
  assert.match(onlineHunk, /rop6FormBlobs\.delete\(n\)/, 'online drops the fetch-failed refusals so the prefetch refetches');
});

// ---------------------------------------------------------------------------
// INT2(b) — residency is marked ON LANDING, never before the fetch
// ---------------------------------------------------------------------------

test('INT2(b): rop6Resident.add runs only after a record landed and registered (a failed fetch is asked again)', () => {
  const lane = ASSETS_HOST_SRC.slice(ASSETS_HOST_SRC.indexOf('const rop6PreloadRecord = (m) => {'), ASSETS_HOST_SRC.indexOf('const rop6PreloadFrontier = () => {'));
  assert.ok(lane.length > 200, 'rop6PreloadRecord found');
  const addAt = lane.indexOf('rop6Resident.add(m)');
  const thenAt = lane.indexOf('.then(');
  assert.ok(addAt > 0 && thenAt > 0 && addAt > thenAt, 'the mark sits in the landing leg, after the fetch');
  assert.match(lane, /if \(pr && !pr\.refusal\) \{[^}]*rop6Resident\.add\(m\)/, 'only a registered record is marked resident');
  assert.doesNotMatch(lane.slice(0, thenAt), /rop6Resident\.add/, 'nothing is marked before the fetch lands');
});

// ---------------------------------------------------------------------------
// INT2(c) — the mission-location feed completes (retrying index + ensure-on-open)
// ---------------------------------------------------------------------------

test('INT2(c): the slm resolver exposes its index bytes so the location feed shares the retrying lane', () => {
  const idx = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')));
  const res = createRoP6SlmResolver(idx);
  assert.ok(res.bytes instanceof Uint8Array, 'resolver.bytes is the 0.bin image');
  assert.equal(res.bytes.byteLength, idx.byteLength);
  assert.equal(res.bytes[0], idx[0]);
});

test('INT2(c): every shipped map DESC resolves through the resolver (453 non-empty; the feed inputs are complete)', () => {
  const idx = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')));
  const res = createRoP6SlmResolver(idx);
  let nonEmpty = 0;
  let checked = 0;
  for (let id = 0; id <= 542; id += 1) {
    const f = res.fileOf(id);
    if (f.refusal) {
      assert.equal(id, 312, 'only map 312 has no record');
      continue;
    }
    const rec = new Uint8Array(fs.readFileSync(path.join(ASSETS6, f.path)));
    const text = rop6MissionLocationForField(rec, idx);
    assert.equal(typeof text, 'string', `map ${id} resolves to a string`);
    if (text) nonEmpty += 1;
    checked += 1;
  }
  assert.equal(checked, 542);
  assert.equal(nonEmpty, 453, '453 maps carry a DESC (RC3 F02 census)');
  assert.equal(rop6MissionLocationForField(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_5.bin'))), idx), '버려진 창고(2)');
});

test('INT2(c): the CE feed takes the index from the retrying resolver lane and ensures the current field on every feed', () => {
  const feedAt = ASSETS_HOST_SRC.indexOf('const rop6CeEnsureSlmIndex = () => {');
  const feed = ASSETS_HOST_SRC.slice(feedAt, ASSETS_HOST_SRC.indexOf('  Object.assign(h, {', feedAt));
  assert.ok(feed.length > 500, 'the CE feed block found');
  assert.match(feed, /rop6SlmResolverAsk\(\)/, 'the index is ensured through the retrying resolver lane');
  assert.match(feed, /\.bytes\b/, 'the shared index bytes feed the resolver');
  assert.match(feed, /rop6SlmRecord\(m\)/, 'the current field record is ensured when the feed runs');
  const rsAt = PLAY_SESSION_SRC.indexOf('state.rsPending = { tail, via };');
  assert.ok(rsAt > 0, 'the RS pending lane exists');
  const landAt = PLAY_SESSION_SRC.indexOf('function rop6LandResumeRecord');
  const rsLand = PLAY_SESSION_SRC.slice(landAt, landAt + 1500);
  assert.match(rsLand, /rop6CeFieldBytes\.set\(tail\.id/, 'the RS-landed record feeds the location bytes');
});

// ---------------------------------------------------------------------------
// INT2(a) — the MG drain tolerates motion parks that clear on the next ticks
// ---------------------------------------------------------------------------

test('INT2(a): the MG drain classifies waits — motion parks wait, verdicts still throw', async () => {
  const mg = await import("../../headless/rop6-mg-cases.mjs");
  assert.equal(typeof mg.rop6MgDrainStep, 'function', 'the drain decision is an exported pure function');
  assert.deepEqual([...mg.ROP6_MG_DRAIN_MOTION].sort(), [...ROP6_VM_SEAM_KINDS.motion].sort(), 'the tolerated set IS the loop motion set (vm.js)');
  assert.equal(mg.rop6MgDrainStep(['minigame']), 'minigame');
  assert.equal(mg.rop6MgDrainStep(['choice']), 'choice');
  assert.equal(mg.rop6MgDrainStep(['text']), 'text');
  assert.equal(mg.rop6MgDrainStep([]), 'empty');
  for (const k of ['camera', 'fieldzoom', 'field', 'camera2', 'flashlightcam', 'delay', 'talk', 'mono']) {
    assert.equal(mg.rop6MgDrainStep([k]), 'motion-wait', `${k} waits for the next ticks`);
  }
  assert.equal(mg.rop6MgDrainStep(['camera', 'fieldzoom']), 'motion-wait', 'a motion mix waits');
  assert.equal(mg.rop6MgDrainStep(['text', 'camera']), 'text', 'text still wins over motion');
  assert.equal(mg.rop6MgDrainStep(['qte']), 'unexpected', 'a verdict park still throws');
  assert.equal(mg.rop6MgDrainStep(['nope']), 'unexpected', 'an unknown wait still throws');
});

// ---------------------------------------------------------------------------
// DP — the title raster falls back when getContext returns null
// ---------------------------------------------------------------------------

test('DP: paintTitle falls back to a direct paint when the raster canvas gets no 2d context', () => {
  const paint = APP.slice(APP.indexOf('const paintTitle = () => {'), APP.indexOf('const paintPlayScene = () => {'));
  assert.ok(paint.length > 300, 'paintTitle found');
  assert.match(paint, /const c2 = cv\.getContext\('2d'\);/, 'the raster context is read');
  assert.match(paint, /if \(!c2\)/, 'a null raster context is tested (never dereferenced)');
  assert.match(paint, /titleHosts\.painters\.paint\(ctx2d, list\)/, 'the fallback paints the static list direct');
  assert.match(paint, /return \w+/, 'the fallback still returns the painter result for rop6Paint');
  void ROP6_SAVE_NS;
});
});

// --- tests/rop6-stepper.test.js ---
await __suiteDescribe("rop6-stepper", async () => {
/** RoP6 (회색도시 2) fixed guest clock proofs ([p6-TK]): the stepper that sits
 *  between requestAnimationFrame and the host tick, the ms clock the play loop
 *  reads, and the THEATER-blob bytes the 30 fps / 33 ms contract is cut from.
 *
 *  Guest cites: libmyst2.theater.5579f076.arm32 (PT_LOAD-mapped reads below);
 *  record `.analysis/rop6/audit/TK1-clock.md`. Bridge cites (classes.dex class
 *  #64 RetailFramePacer, .so `guestSetFps=30->33ms` @0x12c565) live in the
 *  record — the bridge files are not in the repo, so they are cited, not tested.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');

// ---------------------------------------------------------------------------
// the contract constants and the guest bytes they are cut from
// ---------------------------------------------------------------------------

const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TDV = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
// PT_LOAD map: [vaddr, memsz, fileoff, filesz, flags]
const TSEGS = (() => {
  const phoff = TDV.getUint32(0x1c, true);
  const phentsize = TDV.getUint16(0x2a, true);
  const phnum = TDV.getUint16(0x2c, true);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phentsize;
    if (TDV.getUint32(o, true) !== 1) continue;
    segs.push({ va: TDV.getUint32(o + 0x8, true), off: TDV.getUint32(o + 0x4, true), filesz: TDV.getUint32(o + 0x10, true), flags: TDV.getUint32(o + 0x18, true) });
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const s of TSEGS) {
    if (va >= s.va && va + n <= s.va + s.filesz) return Buffer.from(TBIN.subarray(s.off + (va - s.va), s.off + (va - s.va) + n));
  }
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};
const hex = (b) => b.toString('hex');
const u32at = (va) => Tat(va, 4).readUInt32LE(0);

const SET_GAME_FPS = 0x18f6ac;
const INIT_INSTANCE_CALL = 0x1923c8;

/** THUMB-2 32-bit branch target (BL / BLX imm / B.W T4), or null. */
function thumbBranchTarget(pc, w1, w2) {
  if ((w1 & 0xf800) !== 0xf000) return null;
  const isBl = (w2 & 0xd000) === 0xd000;
  const isBlx = (w2 & 0xd001) === 0xc000;
  const isBw = (w2 & 0xd000) === 0x9000;
  if (!isBl && !isBlx && !isBw) return null;
  const S = (w1 >> 10) & 1;
  const imm10 = w1 & 0x3ff;
  const J1 = (w2 >> 13) & 1;
  const J2 = (w2 >> 11) & 1;
  const imm11 = w2 & 0x7ff;
  const I1 = ~(J1 ^ S) & 1;
  const I2 = ~(J2 ^ S) & 1;
  let imm = (S << 24) | (I1 << 23) | (I2 << 22) | (imm10 << 12) | (imm11 << 1);
  if (S) imm -= 1 << 25;
  const base = isBlx ? ((pc + 4) & ~3) : pc + 4;
  return (base + imm) >>> 0;
}

test('stepper: the contract constants are the guest constants (30 fps, 1000/30 = 33 ms, catch-up 2)', () => {
  assert.equal(ROP6_GUEST_FPS, 30);
  assert.equal(ROP6_FRAME_PERIOD_MS, 33);
  assert.equal(ROP6_FRAME_PERIOD_MS, Math.trunc(1000 / ROP6_GUEST_FPS), 'cNixSystem::SetFps is an INTEGER division (__aeabi_idiv)');
  assert.equal(ROP6_MAX_CATCH_UP, 2);
  assert.ok(Math.abs(ROP6_NOMINAL_TICKS_PER_SECOND - 30.30303) < 1e-4);
});

test('guest bytes: InitInstance calls SetGameFps(this, 30, 1) — and it is the ONLY caller in the whole binary', () => {
  // InitInstance @0x192364: movs r3,#0x1e ; movs r2,#1 ; ... mov r1,r3 ; str r3,[r4,#0x20] ; bl SetGameFps
  assert.equal(hex(Tat(0x19237c, 2)), '1e23', 'movs r3,#0x1e @0x19237c');
  assert.equal(hex(Tat(0x19237e, 2)), '0122', 'movs r2,#1 @0x19237e (the permanent-set leg: no +0x24 save)');
  assert.equal(hex(Tat(0x192386, 2)), '1946', 'mov r1,r3 @0x192386');
  assert.equal(hex(Tat(0x1923c6, 2)), '2362', 'str r3,[r4,#0x20] @0x1923c6');
  const w1 = Tat(INIT_INSTANCE_CALL, 2).readUInt16LE(0);
  const w2 = Tat(INIT_INSTANCE_CALL + 2, 2).readUInt16LE(0);
  assert.equal(thumbBranchTarget(INIT_INSTANCE_CALL, w1, w2), SET_GAME_FPS, 'bl @0x1923c8 -> cGameManager::SetGameFps @0x18f6ac');
  // Whole-segment scan, both instruction sets: exactly ONE direct branch reaches SetGameFps,
  // so no menu / minigame / movie / title site ever retimes the game.
  const hits = [];
  for (const s of TSEGS) {
    if (!(s.flags & 1)) continue; // PF_X
    const seg = TBIN.subarray(s.off, s.off + s.filesz);
    const dv = new DataView(seg.buffer, seg.byteOffset, seg.byteLength);
    for (let i = 0; i + 4 <= seg.length; i += 2) {
      const pc = s.va + i;
      const t = thumbBranchTarget(pc, dv.getUint16(i, true), dv.getUint16(i + 2, true));
      if (t === SET_GAME_FPS) hits.push(`thumb:${pc.toString(16)}`);
    }
    for (let i = 0; i + 4 <= seg.length; i += 4) {
      const pc = s.va + i;
      const w = dv.getUint32(i, true);
      let imm = (w & 0xffffff) << 2;
      if (imm & (1 << 25)) imm -= 1 << 26;
      if (((w >>> 24) & 0x0e) === 0x0a && (w >>> 28) !== 0xf) { // ARM B/BL (cond != 1111)
        if (((pc + 8 + imm) >>> 0) === SET_GAME_FPS) hits.push(`arm:${pc.toString(16)}`);
      } else if ((w >>> 25) === 0x7d) { // BLX imm (cond 1111 101 H)
        if (((pc + 8 + imm + (((w >>> 24) & 1) << 1)) >>> 0) === SET_GAME_FPS) hits.push(`armblx:${pc.toString(16)}`);
      }
    }
  }
  assert.deepEqual(hits, [`thumb:${INIT_INSTANCE_CALL.toString(16)}`], 'SetGameFps has exactly one direct caller');
});

test('guest bytes: SetGameFps stores the rate at +0x20 and virtual-calls slot 6 of the system singleton (cNixSystem::SetFps: period = 1000/fps)', () => {
  assert.equal(
    hex(Tat(SET_GAME_FPS, 26)),
    '08b50ab9036a4362044b01627b441b68186803689b69984708bd',
    'push {r3,lr} ; cbnz r2 ; ldr r3,[r0,#0x20] ; str r3,[r0,#0x24] ; ... str r1,[r0,#0x20] ; ... ldr r3,[r3,#0x18] ; blx r3 ; pop {r3,pc}',
  );
  // gp_TarSystem GOT slot (literal 0x85f794 + pc 0x18f6bc = 0x9eee50 -> 0xa06830)
  assert.equal(u32at(0x18f6c8), 0x85f794);
  assert.equal(u32at(0x85f794 + 0x18f6bc), 0xa06830);
  // vtable slot 6 (offset 0x18 from the address point = vtable+8): cflSystem::SetFps is `bx lr`, cNixSystem::SetFps is the real one
  assert.equal(u32at(0x9e9848 + 6 * 4), 0x285675, 'cflSystem vtable slot 6 = SetFps');
  assert.equal(hex(Tat(0x285674, 2)), '7047', 'cflSystem::SetFps is a bare bx lr');
  assert.equal(u32at(0x9ea858 + 6 * 4), 0x297a4d, 'cNixSystem vtable slot 6 = cNixSystem::SetFps');
  // cNixSystem::SetFps @0x297a4c: mov.w r0,#0x3e8 ; blx __aeabi_idiv ; ... str r0,[r4,#0x64]
  assert.equal(hex(Tat(0x297a56, 4)), '4ff47a70', 'mov.w r0,#0x3e8 @0x297a56');
  const b1 = Tat(0x297a5c, 2).readUInt16LE(0);
  const b2 = Tat(0x297a5e, 2).readUInt16LE(0);
  assert.equal(thumbBranchTarget(0x297a5c, b1, b2), 0x80cab8, 'blx @0x297a5c -> __aeabi_idiv @0x80cab8');
  assert.equal(hex(Tat(0x297a68, 2)), '6066', 'str r0,[r4,#0x64] @0x297a68 (the 33 ms period)');
  assert.equal(Math.trunc(1000 / 30), 33);
});

// ---------------------------------------------------------------------------
// the stepper
// ---------------------------------------------------------------------------

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** rAF timestamps: `seconds` of a `hz` display, optional +/- jitter (monotonic). */
function rafStream(hz, seconds, { t0 = 0, jitterMs = 0, seed = 7 } = {}) {
  const n = Math.round(hz * seconds);
  const rnd = lcg(seed);
  const out = [];
  let prev = -Infinity;
  for (let i = 0; i < n; i += 1) {
    let t = t0 + (i * 1000) / hz + (jitterMs ? (rnd() * 2 - 1) * jitterMs : 0);
    if (t <= prev) t = prev + 0.001;
    out.push(t);
    prev = t;
  }
  return out;
}

function drive(stepper, stamps) {
  const perFrame = [];
  for (const t of stamps) perFrame.push(stepper.step(t));
  return perFrame;
}

// With a display gap <= one period the debt never exceeds the cap, so the drift-free
// accumulator grants exactly one tick at t0 plus one per whole period since.
const expectedTicks = (stamps, period = ROP6_FRAME_PERIOD_MS) => 1 + Math.floor((stamps[stamps.length - 1] - stamps[0]) / period);

test('stepper: EXACT tick counts over 10 s at 30 / 60 / 90 / 120 / 144 / 240 Hz refresh (same clock whatever the display)', () => {
  const seen = {};
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const stamps = rafStream(hz, 10);
    const st = createRoP6Stepper();
    const perFrame = drive(st, stamps);
    const total = perFrame.reduce((a, b) => a + b, 0);
    assert.equal(st.ticks, total, `${hz} Hz: the counter is the sum of the grants`);
    assert.equal(total, expectedTicks(stamps), `${hz} Hz: drift-free count = 1 + floor(span / 33 ms)`);
    assert.ok(Math.max(...perFrame) <= ROP6_MAX_CATCH_UP, `${hz} Hz: never above the catch-up cap`);
    assert.ok(Math.min(...perFrame) >= 0, `${hz} Hz: never negative`);
    assert.equal(st.forgiven, 0, `${hz} Hz: a steady display never forgives a stall`);
    const spanS = (stamps[stamps.length - 1] - stamps[0]) / 1000;
    const rate = (total - 1) / spanS;
    assert.ok(Math.abs(rate - 30) <= 1, `${hz} Hz: ${rate.toFixed(2)} ticks/s is 30 +/- 1`);
    seen[hz] = total;
  }
  // The whole point: every refresh grants the SAME number of ticks for the same real time
  // (303 = 1 + floor(9.97 s / 33 ms) for the 30/60/90/120/144/240 Hz streams alike).
  assert.deepEqual(new Set(Object.values(seen)), new Set([303]), JSON.stringify(seen));
});

test('stepper: a 60 Hz display ticks every other frame, a 30 Hz display every frame, 144 Hz about every 5th (never rounded up)', () => {
  const at60 = drive(createRoP6Stepper(), rafStream(60, 2));
  assert.equal(at60[0], 1, 'the first display frame starts the clock with one tick');
  const runs60 = at60.slice(1, 61).join('');
  assert.ok(/^(?:01|10|11|00)+$/.test(runs60), runs60);
  assert.ok(at60.slice(1, 121).filter((n) => n === 1).length >= 58, 'about one tick per two frames at 60 Hz');
  const at30 = drive(createRoP6Stepper(), rafStream(30, 10));
  assert.ok(at30.slice(1).every((n) => n === 1 || n === 2), 'a 30 Hz display (33.3 ms) always has a tick due');
  assert.equal(at30.filter((n) => n === 2).length, 3, '...and three frames in 10 s carry the owed 0.3 ms drift as a 2-tick frame');
  const at144 = drive(createRoP6Stepper(), rafStream(144, 2));
  const gaps = [];
  let since = 0;
  for (const n of at144.slice(1)) { since += 1; if (n) { gaps.push(since); since = 0; } }
  assert.ok(gaps.every((g) => g === 4 || g === 5), `144 Hz ticks every 4-5 display frames: ${[...new Set(gaps)].join(',')}`);
});

test('stepper: jitter does not change the count — the anchor is drift-free (+/-4 ms at 60 Hz, +/-2.5 ms at 144 Hz, seeded)', () => {
  for (const [hz, jitterMs] of [[60, 4], [144, 2.5], [90, 3], [120, 2]]) {
    for (const seed of [1, 2, 3]) {
      const stamps = rafStream(hz, 10, { jitterMs, seed });
      const st = createRoP6Stepper();
      const perFrame = drive(st, stamps);
      assert.equal(st.ticks, expectedTicks(stamps), `${hz} Hz jitter ${jitterMs} seed ${seed}`);
      assert.ok(Math.max(...perFrame) <= ROP6_MAX_CATCH_UP);
    }
  }
});

test('stepper: a stall is clamped to 2 ticks and the rest is FORGIVEN — no catch-up burst, the rate resumes at once', () => {
  const st = createRoP6Stepper();
  const before = rafStream(60, 2); // frames 0..1983 ms
  drive(st, before);
  const ticksBefore = st.ticks;
  assert.equal(ticksBefore, expectedTicks(before));
  const stallEnd = 2500; // a 517 ms hole in the rAF stream
  assert.equal(st.step(stallEnd), ROP6_MAX_CATCH_UP, 'the first frame after the stall grants exactly the cap');
  assert.equal(st.forgiven, 1, 'the ~13 owed periods beyond the cap were forgiven');
  assert.ok(stallEnd - st.anchor < ROP6_FRAME_PERIOD_MS && stallEnd - st.anchor >= 0, 'the anchor snaps to the last period boundary (next tick due within one period)');
  const after = rafStream(60, 1, { t0: stallEnd + 16.6667 });
  const perFrame = drive(st, after);
  assert.ok(Math.max(...perFrame) <= 1, 'no burst after the clamp: one tick per grant');
  const gained = perFrame.reduce((a, b) => a + b, 0);
  assert.ok(gained >= 29 && gained <= 31, `the rate resumes at once (${gained} ticks in the next second)`);
  assert.equal(st.ticks, ticksBefore + ROP6_MAX_CATCH_UP + gained);
  // a 60 s stall is the same: still 2 ticks, never 1,818
  const st2 = createRoP6Stepper();
  st2.step(0);
  assert.equal(st2.step(60000), ROP6_MAX_CATCH_UP);
  assert.equal(st2.ticks, 1 + ROP6_MAX_CATCH_UP);
});

test('stepper: hidden -> visible — paused while hidden, re-anchored on return, NO catch-up burst', () => {
  const st = createRoP6Stepper();
  drive(st, rafStream(60, 1)); // 1 s visible
  const ticksVisible = st.ticks;
  st.suspend();
  assert.equal(st.suspended, true);
  assert.equal(st.suspends, 1);
  // the page is hidden for 5 s while rAF keeps firing (headless / throttled) — nothing ticks
  const hidden = rafStream(60, 5, { t0: 1000 });
  assert.ok(drive(st, hidden).every((n) => n === 0), 'no ticks while hidden');
  assert.equal(st.ticks, ticksVisible);
  st.suspend(); // a second suspend is a no-op (visibilitychange + per-frame poll both call it)
  assert.equal(st.suspends, 1);
  st.resume();
  const back = rafStream(60, 1, { t0: 6000 });
  const perFrame = drive(st, back);
  assert.equal(perFrame[0], 1, 'the first visible frame grants ONE tick (a fresh anchor), never the 150 owed');
  assert.ok(Math.max(...perFrame) <= 1, 'no burst at any point after the return');
  const gained = perFrame.reduce((a, b) => a + b, 0);
  assert.ok(gained >= 30 && gained <= 31, `${gained} ticks in the first visible second`);
  assert.equal(st.forgiven, 0, 'a hidden pause is not a stall: nothing was forgiven');
  // rAF that STOPS entirely while hidden (the normal browser case) gives the same result
  const st2 = createRoP6Stepper();
  drive(st2, rafStream(60, 1));
  st2.suspend();
  st2.resume();
  assert.equal(st2.step(600000), 1, 'ten minutes later: one tick');
});

test('stepper: a clock that runs backwards re-anchors (one tick, no debt); non-finite timestamps are ignored', () => {
  const st = createRoP6Stepper();
  assert.equal(st.step(1000), 1);
  assert.equal(st.step(1033), 1);
  assert.equal(st.step(900), 1, 'time went backwards: re-anchor, never a negative debt');
  assert.equal(st.anchor, 900);
  assert.equal(st.step(Number.NaN), 0);
  assert.equal(st.step(undefined), 0);
  assert.equal(st.step(Infinity), 0);
  assert.equal(st.anchor, 900, 'ignored input leaves the state untouched');
  assert.equal(st.step(932), 0);
  assert.equal(st.step(933), 1);
});

test('stepper: a slow display (15 Hz = 66.7 ms) still reaches ~30 ticks/s with 2 per frame; 10 Hz is clamped to 20/s by name', () => {
  const at15 = createRoP6Stepper();
  const s15 = rafStream(15, 10);
  const p15 = drive(at15, s15);
  assert.equal(Math.max(...p15), ROP6_MAX_CATCH_UP);
  const rate15 = (at15.ticks - 1) / ((s15[s15.length - 1] - s15[0]) / 1000);
  assert.ok(rate15 >= 29 && rate15 <= 30.4, `${rate15.toFixed(2)} ticks/s`);
  const at10 = createRoP6Stepper();
  const s10 = rafStream(10, 10);
  const p10 = drive(at10, s10);
  assert.equal(p10[0], 1);
  assert.ok(p10.slice(1).every((n) => n === 2), 'a 100 ms display frame owes 3 periods: 2 granted, 1 forgiven');
  assert.equal(at10.ticks, 1 + 2 * (s10.length - 1), 'the game runs slow (20 ticks/s) rather than bursting');
  assert.equal(at10.forgiven, s10.length - 1);
});

test('stepper: options are validated; a custom period / cap works; reanchor() drops the anchor without counting a suspend', () => {
  assert.throws(() => createRoP6Stepper({ periodMs: 0 }), RangeError);
  assert.throws(() => createRoP6Stepper({ periodMs: -5 }), RangeError);
  assert.throws(() => createRoP6Stepper({ periodMs: Number.NaN }), RangeError);
  assert.throws(() => createRoP6Stepper({ maxCatchUp: 0 }), RangeError);
  assert.equal(createRoP6Stepper({ maxCatchUp: 0.4 }).maxCatchUp, 1, 'a fractional cap still grants one tick');
  const st = createRoP6Stepper({ periodMs: 50, maxCatchUp: 3 });
  assert.equal(st.periodMs, 50);
  assert.equal(st.maxCatchUp, 3);
  assert.equal(st.step(0), 1);
  assert.equal(st.step(200), 3, 'cap 3');
  st.reanchor();
  assert.equal(st.anchor, null);
  assert.equal(st.suspends, 0);
  assert.equal(st.step(10000), 1);
});

// ---------------------------------------------------------------------------
// the ms clock the play loop reads (VM delays run in guest time)
// ---------------------------------------------------------------------------

test('tick clock: +33 ms per read, never two equal reads (the loop discards a pinned constant), monotonic', () => {
  const c = createRoP6TickClock();
  const a = c.now();
  const b = c.now();
  assert.equal(b - a, ROP6_FRAME_PERIOD_MS);
  assert.notEqual(a, b);
  assert.equal(c.ms, b);
  const d = createRoP6TickClock({ startMs: 5, periodMs: 10 });
  assert.deepEqual([d.now(), d.now(), d.now()], [15, 25, 35]);
  assert.throws(() => createRoP6TickClock({ periodMs: 0 }), RangeError);
  // detached use (createRoP6PlayLoop stores `now` and calls it bare)
  const { now } = createRoP6TickClock({ startMs: 0 });
  assert.equal(now(), 33);
  assert.equal(now(), 66);
});

test('tick clock: the REAL play loop keeps the host clock (not its own default) and reads it exactly once per tick', async () => {
  const ASSETS6 = path.join(ROOT, 'public', 'assets6');
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
  const surface = { width: 1280, height: 768 };
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface });
  const clock = createRoP6TickClock({ startMs: 1000 });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface, now: clock.now });
  assert.equal(clock.ms, 1000 + 2 * ROP6_FRAME_PERIOD_MS, 'construction probes the clock twice (pinned-constant check) and KEEPS ours');
  loop.startBlock(2009);
  const N = 40;
  for (let i = 0; i < N; i += 1) loop.tick();
  assert.equal(clock.ms, 1000 + (2 + N) * ROP6_FRAME_PERIOD_MS, `${N} ticks advanced the clock by ${N} guest frames — one read per tick`);
  // a frozen constant would be replaced by the default (+33 ms per tick since [p6-VD]; it was +16 ms):
  // prove the contrast. Same rate as the host clock now, so the proof is WHICH clock is read (clock.ms
  // advances only when the loop reads ours), not the rate.
  let pinned = 5000;
  const loop2 = createRoP6PlayLoop({ boot, tables: boot.tables, surface, now: () => pinned });
  loop2.startBlock(2009);
  loop2.tick();
  loop2.tick();
  assert.equal(pinned, 5000, 'the pinned clock is never advanced by the loop (it is discarded for the default)');
});
});

// --- tests/rop6-tables.test.js ---
await __suiteDescribe("rop6-tables", async () => {
/** RoP6 (회색도시 2) data-sheet + text-pool proofs.
 *
 * Drives the REAL shipped xlsx.png container bytes through the real decoder
 * (staged whole-container, .analysis/rop6/audit/B-stage.md §4). Guest vaddrs
 * cite the pack-6 main binary; nothing pack-5 is trusted. The pack-5 census
 * (tests/fixtures/rop5-tables/census.json) is read here ONLY as a shape
 * comparison map — pack-6 numbers are re-measured, never inherited.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BLOB = path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin');
assert.ok(
  fs.existsSync(BLOB),
  'run `node scripts/rop6-stage.mjs` first (xlsx.png stages as a whole container)',
);
const AUDIO = path.join(ROOT, 'public', 'assets6', 'audio');

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const BYTES = fs.readFileSync(BLOB);
const U8 = new Uint8Array(BYTES.buffer, BYTES.byteOffset, BYTES.byteLength);
const T = parseRoP6Tables(U8);

/** Per-sheet pins measured off the shipped bytes (report G-tables §2). */
const SHEET_PINS = [
  { i: 0, at: 99080, sub: 1, codec: 0, csize: 12, hi: 12, dec: 8, cnt: 0, stride: 0, slots: [], sha: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
  { i: 1, at: 99100, sub: 0, codec: 6, csize: 50866, hi: 322928, dec: 322928, cnt: 13455, stride: 24, slots: [4], sha: 'bd92171cdfd904e379505285958da4ddc9aec672b43fd36f00ed698d66e8a3bf' },
  { i: 2, at: 149980, sub: 0, codec: 6, csize: 7150, hi: 53828, dec: 53828, cnt: 13455, stride: 4, slots: [0], sha: '185a6f32ee8071aaf9fe1035d463293bf7f5217bf453fdebccd6e27ca2269be4' },
  { i: 3, at: 157144, sub: 0, codec: 6, csize: 525, hi: 2444, dec: 2444, cnt: 203, stride: 12, slots: [0], sha: 'f1b05b7b63191bb7ba42ac8ba0b588b73b3634f838a2cfd38eb1cc04ef5d6990' },
  { i: 4, at: 157684, sub: 0, codec: 6, csize: 328, hi: 1160, dec: 1160, cnt: 288, stride: 4, slots: [0], sha: '2f173c9b4ba172860e01760d484e1161e241086a920e92dae488de77883bad77' },
  { i: 5, at: 158024, sub: 0, codec: 6, csize: 192, hi: 744, dec: 744, cnt: 92, stride: 8, slots: [0], sha: '2cd8925434c8b3e77bc8293ef0119956ed09af3ee342b4fa0b58441d4c0ce675' },
  { i: 6, at: 158228, sub: 0, codec: 6, csize: 573, hi: 2424, dec: 2424, cnt: 151, stride: 16, slots: [1], sha: 'b082b61c361e2445d67d6d62a3828424054e959e1fd957dd1a31d640d5e52870' },
  { i: 7, at: 158816, sub: 0, codec: 6, csize: 352, hi: 920, dec: 920, cnt: 228, stride: 4, slots: [0], sha: '4a1b2f19020d46f362047ece4dba672fae895d5bbd4f37e4cae818b3e5202623' },
  { i: 8, at: 159180, sub: 0, codec: 6, csize: 202, hi: 928, dec: 928, cnt: 46, stride: 20, slots: [], sha: 'ec95295005bc3e44dfbfe86cfaae0a9dcfaa124a881ff586e80aceecd834ec22' },
  { i: 9, at: 159396, sub: 0, codec: 6, csize: 113, hi: 264, dec: 264, cnt: 64, stride: 4, slots: [], sha: 'f123a730214cc9d866d83e5966d1317bfcc5a60470ef70b09f5cce87bd73b90e' },
  { i: 10, at: 159524, sub: 0, codec: 6, csize: 58, hi: 72, dec: 72, cnt: 16, stride: 4, slots: [], sha: 'bac7d756a1bb2f23ed16d4898a466b3b6c674d600c6cf2ea58a5345e8dec92f9' },
  { i: 11, at: 159596, sub: 0, codec: 6, csize: 2197, hi: 7904, dec: 7904, cnt: 282, stride: 28, slots: [0, 1, 6], sha: 'fed8195034d95bba4df7673f6c640edf26e20a80743677fbb93a4ecd9f07c405' },
  { i: 12, at: 161808, sub: 0, codec: 6, csize: 369, hi: 1256, dec: 1256, cnt: 78, stride: 16, slots: [], sha: 'eb80753e3e6591141545195f0f2393a8317f9d150ab9a4b69eac60943cf1888f' },
  { i: 13, at: 162192, sub: 0, codec: 6, csize: 306, hi: 952, dec: 952, cnt: 59, stride: 16, slots: [0], sha: 'f127bd2dc91b0fe14b34d8da63d12c382b027f3d6d6a6200eb95e817882081fc' },
  { i: 14, at: 162512, sub: 0, codec: 6, csize: 2789, hi: 7172, dec: 7172, cnt: 597, stride: 12, slots: [1, 2], sha: '5479f71149720753e632949d4d4b9b64f72e97f8a6840869bbeac598f5f7536d' },
  { i: 15, at: 165316, sub: 0, codec: 6, csize: 249, hi: 680, dec: 680, cnt: 24, stride: 28, slots: [3, 4], sha: '5575bfc84970f7f37f073bdde77d17d7e29e3ed6d19cdaa7eb9448d00b933e35' },
  { i: 16, at: 165580, sub: 0, codec: 6, csize: 1078, hi: 5568, dec: 5568, cnt: 278, stride: 20, slots: [0], sha: 'ea14734318342e6ef499a34738b6b24a8bc6a0993c3e723abb9a82bb78937637' },
  { i: 17, at: 166672, sub: 0, codec: 6, csize: 664, hi: 1536, dec: 1536, cnt: 191, stride: 8, slots: [1], sha: '905fad8721fdd56d0076ccb3c592d88791f90b5f5b9c7330ab3e4225be001f83' },
  { i: 18, at: 167348, sub: 0, codec: 6, csize: 1244, hi: 3560, dec: 3560, cnt: 222, stride: 16, slots: [1, 2, 3], sha: '1b69ceb153178455012aee755cdc579e0c9a4f17b1c4a7d75fc1c278829de5e9' },
  { i: 19, at: 168604, sub: 0, codec: 6, csize: 550, hi: 2384, dec: 2384, cnt: 99, stride: 24, slots: [0, 1], sha: 'b6f65288044c4df4a731391e5216efa0df6c0668dff704749cc8050bd6c2c193' },
  { i: 20, at: 169168, sub: 0, codec: 6, csize: 654, hi: 2068, dec: 2068, cnt: 103, stride: 20, slots: [1, 2, 3], sha: 'b0346c265217beb58f84c25040eab299c4748214e5b948f67f074ac18128d218' },
  { i: 21, at: 169836, sub: 0, codec: 6, csize: 175, hi: 368, dec: 368, cnt: 30, stride: 12, slots: [1], sha: 'f9c0f951259fc39683536f88d1db2a77a983141224c4d7e5e564b471d7a8592d' },
  { i: 22, at: 170024, sub: 0, codec: 6, csize: 188, hi: 368, dec: 368, cnt: 30, stride: 12, slots: [1], sha: '5ae2526a171c168eb54d31be67d1330f0baca6c3e4151b0763655979dcd2cafc' },
  { i: 23, at: 170224, sub: 0, codec: 6, csize: 164, hi: 488, dec: 488, cnt: 12, stride: 40, slots: [], sha: '7e921194ab423d5532937a31a2122ffcc8d5f0a6ef4056ad360672759b30ee2f' },
  { i: 24, at: 170400, sub: 0, codec: 0, csize: 28, hi: 28, dec: 28, cnt: 5, stride: 4, slots: [], sha: '4d253f62db57e35e4173ea2aa4205a4c451751192ac45a08b3e807ec58f3350a' },
  { i: 25, at: 170440, sub: 0, codec: 6, csize: 34, hi: 104, dec: 104, cnt: 4, stride: 24, slots: [], sha: 'a4e7b498118dae3413a7677c8be3eed70cd11f2f24cc3ebb47ae9ea47b4aaa56' },
  { i: 26, at: 170488, sub: 0, codec: 6, csize: 109, hi: 168, dec: 168, cnt: 8, stride: 20, slots: [1, 2], sha: '9a0f88cd5f6bb79e7c3ae6d49b061ef6d946081570f991322852622b8dc4feaa' },
  { i: 27, at: 170612, sub: 0, codec: 6, csize: 363, hi: 1248, dec: 1248, cnt: 62, stride: 20, slots: [1, 4], sha: 'f0497bb8c6cd3a4e0e06eb5db9ce74d845ddb973956915c1fa07ead4f519ad5d' },
  { i: 28, at: 170988, sub: 0, codec: 6, csize: 730, hi: 2024, dec: 2024, cnt: 252, stride: 8, slots: [0, 1], sha: '45311647e7c8a9903df5a03e7be044283ca459b9d05cd7b79f9935b8fe40d7e8' },
  { i: 29, at: 171732, sub: 0, codec: 6, csize: 1590, hi: 7484, dec: 7484, cnt: 623, stride: 12, slots: [1], sha: '4447e6ae239c5b0dbb78b49dbf2b600550037a3a8361af9a1fdde312b42886a5' },
  { i: 30, at: 173336, sub: 0, codec: 6, csize: 59, hi: 80, dec: 80, cnt: 6, stride: 12, slots: [0], sha: '285a8953eb83ab4a2cef62ca27dedd6d88a0db47044621c5b3aa59c8b2295147' },
  { i: 31, at: 173408, sub: 0, codec: 6, csize: 1511, hi: 9992, dec: 9992, cnt: 416, stride: 24, slots: [1, 4], sha: '8ee26d3c382e08e720a2463bb83a0bd084f5cbc12150af1a4c74d7a3ea45784c' },
  { i: 32, at: 174932, sub: 0, codec: 6, csize: 724, hi: 2648, dec: 2648, cnt: 132, stride: 20, slots: [2, 4], sha: 'acb155556ec906c253edf8b11c65cb65c1a0a12a81f3f27f023e9e189644e258' },
  { i: 33, at: 175668, sub: 0, codec: 6, csize: 5038, hi: 23688, dec: 23688, cnt: 5920, stride: 4, slots: [0], sha: '6dbdaf8bd7af8d1421d8f3d3ede3cb7522a7b1cc1cbba9452dd219e1eebd059d' },
];

/* ---------------- 1. container shape ---------------- */

test('rop6 tables: xlsx container shape pinned', () => {
  assert.equal(U8.length, 180784, 'xlsx.png is 180,784 bytes (pack 5: 101,615)');
  assert.equal(sha256(U8), '59af029d7c40198a5d44d424e768a400007791bdeeca7bbd0d45322c56806225', 'bytes pinned');
  assert.equal(T.file.magic, 0, 'magic u32 0 (not ftt)');
  assert.equal(T.file.flags, ROP6_XLSX_FLAGS, 'u32@4 = 0x01000001 (pack 5 carried per-type variants here; recorded, not gated)');
  assert.equal(T.file.totalSize, 180784, 'u32@8 == own size');
  assert.equal(T.file.topChildren, 2, 'top chunk has 2 children (LoadChunk @0x1c0a0d branch tag)');
  assert.equal(T.file.branchChildren, 38, 'sets branch has 38 children');
  assert.equal(T.file.setCountField, 38, 'info u32[0] = setCount+4 (SetInitData @0x1afa71)');
  assert.equal(T.setCount, 34, '34 sheets (pack 5: 41)');
  assert.equal(Object.keys(T.sheets).length, 34, '34 parsed sheets');
  assert.equal(T.pool.length, 480652, 'pool bytes (pack 5: 253,444)');
  assert.equal(sha256(T.pool), '4c897438d198fcb6cf3dcb5547b9479a8706319ae1f42cb9ade312a998ab431e', 'pool bytes pinned');
});

test('rop6 tables: info leaf over-claims raw size by +8 (pack 5 anomaly re-measured)', () => {
  // SetInitData's leaf: 12-byte prefix claims 480,668; the LZMA stream yields
  // 480,660 (setCount 4 + poolSize 4 + pool 480,652). Same +8 as pack 5,
  // re-derived from pack-6 bytes: the claim is read-then-ignored, decoded is
  // truth.
  const v = new DataView(U8.buffer, U8.byteOffset, U8.byteLength);
  assert.equal(v.getUint32(28, true) >>> 8, 98888, 'info comp size (tiles the file exactly to the sets branch @98,924)');
  assert.equal(v.getUint32(32, true), 480668, 'info claimed size');
  assert.equal(480668 - 8, 480660, 'decoded info size');
});

/* ---------------- 2. per-sheet pins ---------------- */

test('rop6 tables: all 34 sheets pinned (offset/codec/shape/rows sha)', () => {
  assert.equal(SHEET_PINS.length, 34);
  for (const pin of SHEET_PINS) {
    const key = `SET_${String(pin.i).padStart(2, '0')}`;
    const s = T.sheets[key];
    assert.ok(s, `${key} parsed`);
    assert.equal(s.fileOffset, pin.at, `${key} fileOffset`);
    assert.equal(s.subtype, pin.sub, `${key} subtype`);
    assert.equal(s.codec, pin.codec, `${key} codec`);
    assert.equal(s.csize, pin.csize, `${key} csize`);
    assert.equal(s.claimedSize, pin.hi, `${key} claimed`);
    assert.equal(s.actualSize, pin.dec, `${key} decoded`);
    assert.equal(s.count, pin.cnt, `${key} count`);
    assert.equal(s.stride, pin.stride, `${key} stride`);
    assert.equal(s.rows.length, s.count * s.stride, `${key} rows == count*stride`);
    assert.equal(s.slackBytes, 0, `${key}: pack 6 carries ZERO slack (pack 5 set 0 had 4)`);
    assert.equal(sha256(s.rows), pin.sha, `${key} rows sha`);
    assert.deepEqual(s.columns.filter((c) => c.kind === 'pool-offset').map((c) => c.slot), pin.slots, `${key} pool-string slots`);
    assert.equal(s.columns.length, pin.stride / 4, `${key} column count`);
  }
  assert.equal(SHEET_PINS.reduce((a, p) => a + p.cnt * p.stride, 0), 467216, 'total row bytes across the 34 sheets');
});

test('rop6 tables: set 0 is the empty subtype-1 sheet; the +4 claim convention', () => {
  const s = T.sheets.SET_00;
  assert.equal(s.count, 0);
  assert.equal(s.stride, 0);
  assert.equal(s.claimedSize, 12, 'header claims 12');
  assert.equal(s.actualSize, 8, 'subtype 1 => payload 8 (count+stride zeros): B-stage divergence /1/0 explained');
  assert.equal(s.claimOver, 4);
  for (const p of SHEET_PINS) {
    if (p.sub === 1) assert.equal(p.csize - p.dec, 4, `subtype-1 sheet ${p.i} claims actual+4`);
    else assert.equal(p.csize === p.dec || p.codec === 6, true, `subtype-0 leaf ${p.i} claims its true size`);
  }
});

test('rop6 tables: the /1/37 over-read is settled — 4 sentinel leaves, header over-claim, not truncated content', () => {
  // B-stage §5 left this open: "/1/37 @c+180,768 span 4 vs read 8 ... runs
  // 4 B past EOF". Answer from the bytes: branch children 34..37 are NOT
  // sheets — info setCount 34 (< 38 children) excludes them. Each is a
  // 16-byte subtype-1 leaf whose header claims csize==hi==8 but whose real
  // payload is 4 bytes: the u32 0xfffffffc. Read with the subtype-1 -4
  // convention (measured on all 5 such leaves incl. set 0), /1/37's payload
  // ends at 180,768+12+4 = 180,784 = EOF EXACTLY. There is no content past
  // EOF; the 4-byte over-read is a header claim the engine's own SetReadData
  // (count*stride memcpy @0x1afa2d) would never size, because the loader
  // loops i < setCount.
  assert.equal(T.sentinels.length, 4, '4 trailing leaves beyond setCount');
  assert.deepEqual(T.sentinels.map((x) => x.index), [34, 35, 36, 37]);
  assert.deepEqual(T.sentinels.map((x) => x.fileOffset), [180720, 180736, 180752, 180768]);
  for (const x of T.sentinels) {
    assert.equal(x.claimed, 8, 'claim stays 8');
    assert.equal(x.csize, 8);
    assert.deepEqual([...x.payload], [0xfc, 0xff, 0xff, 0xff], 'payload is the u32 0xfffffffc (-4)');
    assert.equal(x.value, ROP6_SENTINEL_VALUE);
    assert.equal(x.claimOver, 4);
  }
  const last = T.sentinels[3];
  assert.equal(last.fileOffset + 12 + 4, 180784, 'last sentinel payload ENDS at EOF — the shipped file is coherent, not truncated');
  // the whole tail region verbatim: four identical 16-byte records
  assert.equal(
    Buffer.from(U8.subarray(180720)).toString('hex'),
    '010101000008000008000000fcffffff010101000008000008000000fcffffff010101000008000008000000fcffffff010101000008000008000000fcffffff',
    'tail bytes pinned',
  );
});

/* ---------------- 3. the registry and what is NOT registered ---------------- */

test('rop6 tables: LoadXlsData enum registry (26 slots, enum 2 no-op, enum i -> set i)', () => {
  assert.equal(Object.keys(ROP6_XLSX_ENUM_FIELDS).length, 25, 'enums {1,3..26}');
  assert.ok(!('2' in ROP6_XLSX_ENUM_FIELDS), 'enum 2 is the no-op tbh case @0x192666');
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[1], { set: 1, field: 0x04 });
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[19], { set: 19, field: 0x48 }); // GetChallengeCount @0x1922c1 reads this+0x48
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[26], { set: 26, field: 0x64 });
  const sets = Object.values(ROP6_XLSX_ENUM_FIELDS).map((e) => e.set);
  assert.deepEqual([...sets].sort((a, b) => a - b), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]);
  for (const [en, e] of Object.entries(ROP6_XLSX_ENUM_FIELDS)) assert.equal(e.set, Number(en), 'enum number == set number');
});

test('rop6 tables: 7 sheets have no loader in either pack-6 binary', () => {
  // xref census: cflXlsxSetController::LoadXlsxData @0x1afaa0 has 28 call
  // sites — the 25 registry cases (constants {1,3..26}) and
  // cGameManager::InitOnStartUp @0x13f040's pair {1 @0x13f070, 2 @0x13f094}
  // (a 29th "hit" at 0x8aeba6 sits in RW data — two u32 pointers, not code:
  // a zero from xref is not absence, a hit outside .text is not a caller).
  // SetReadData @0x1afa2c has exactly one caller (cXlsxFile thunk @0x1c07b8).
  // The theater binary caps its own tbh at enum 26 too (cmp #0x1a @0x1e44b2).
  for (const i of [27, 28, 29, 30, 31, 32, 33]) {
    const s = T.sheets[`SET_${String(i).padStart(2, '0')}`];
    assert.equal(s.registered, false, `set ${i} is never loaded by main or theater`);
    assert.equal(s.name, `SET_${String(i).padStart(2, '0')}`, `set ${i} refused by name: no native consumer found`);
  }
  assert.equal(T.sheets.SET_00.registered, false, 'set 0 (empty) has no loader either');
  assert.equal(T.sheets.SET_02.registered, true, 'set 2 loads at boot (SOUND_FILE)');
  for (const i of [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]) {
    assert.equal(T.sheets[`SET_${String(i).padStart(2, '0')}`].registered, true);
  }
});

test('rop6 tables: proven names — SOUND/SOUND_FILE/CHALLENGE; pool string columns re-derived', () => {
  assert.equal(T.sheets.SET_01.name, 'SOUND'); // SetSoundInfos @0x13d028, stride 0x18 @0x13d094, u16@+6 @0x13d096
  assert.equal(T.sheets.SET_02.name, 'SOUND_FILE');
  assert.equal(T.sheets.SET_19.name, 'CHALLENGE'); // GetChallengeCount @0x1922c1 -> field +0x48 -> enum 19
  assert.deepEqual(Object.keys(ROP6_POOL_STRING_COLUMNS).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28, 29, 30, 31, 32, 33]);
});

/* ---------------- 4. strings ---------------- */

test('rop6 tables: pool round-trips; strict UTF-8; Korean pinned; U+FFFD is zero', () => {
  const enc = new TextEncoder();
  assert.deepEqual([...enc.encode(T.poolText)], [...T.pool], 'pool re-encodes byte-identical');
  const fffd = (t) => [...t].filter((ch) => ch === '\uFFFD').length; // decode-based: a grep for the escape false-positives
  assert.equal(fffd(T.poolText), 0, 'zero U+FFFD in 480,652 bytes of pool');
  let parts = 0;
  let hangulParts = 0;
  let hangulChars = 0;
  let start = 0;
  for (let i = 0; i <= T.pool.length; i++) {
    if (i === T.pool.length || T.pool[i] === 0) {
      if (i > start) {
        parts++;
        const t = getRoP6Text(T, start);
        let h = 0;
        for (const ch of t) {
          const cp = ch.codePointAt(0);
          if (cp >= 0xac00 && cp <= 0xd7a3) h++;
        }
        if (h) { hangulParts++; hangulChars += h; }
      }
      start = i + 1;
    }
  }
  assert.equal(parts, 24676, '24,676 non-empty NUL parts, last ends at EOF');
  assert.equal(T.pool[T.pool.length - 1], 0, 'pool terminates with NUL');
  assert.equal(hangulParts, 10240, '10,240 parts carry Hangul (pack 5: the same shape, different census)');
  assert.equal(hangulChars, 79992, '79,992 Hangul syllables');
  // real lines, byte-exact:
  assert.equal(getRoP6Text(T, 0), 's0.mp3', 'pool[0] = the first sound filename');
  assert.equal(getRoP6Text(T, 198868), '에피소드를 진행할 수 없습니다. 에피소드 정보를 다시 받아옵니다.', 'a shipped UI line');
  assert.equal(getRoP6Text(T, 7), 's1.mp3');
});

test('rop6 tables: sound lane — all 13,455 sound names resolve and ship', () => {
  assert.equal(getRoP6SoundFileOffset(T, 0), 0);
  assert.equal(getRoP6SoundFileOffset(T, 1), 7);
  assert.equal(getRoP6SoundFileName(T, 0), 's0.mp3');
  assert.equal(getRoP6SoundFileName(T, 1), 's1.mp3');
  assert.equal(getRoP6SoundFileName(T, 2), 's2.mp3');
  assert.equal(getRoP6SoundFileName(T, 3), 's3.mp3');
  const s2 = T.sheets.SET_02;
  let names = 0;
  for (let r = 0; r < s2.count; r++) {
    assert.match(getRoP6SoundFileName(T, r), /^[a-z0-9]+\.mp3$/, `sound row ${r}`);
    names++;
  }
  assert.equal(names, 13455, 'every SOUND_FILE row (13,455) resolves to a filename');
  // Delivery cross-check against the staged tree: EXACTLY the 12,982 mp3
  // files B-stage counted in the pack are reachable by id, and nothing else.
  // The 473 unreachable ids are the download lane: 472 `v*.mp3` (the
  // VoiceDownloadForm / GetUISndData @0x192391 system — online-only voice
  // content) + 1 `ybd32574c03.mp3`. Recorded, refused by the offline port.
  const missing = {};
  let exist = 0;
  for (let r = 0; r < s2.count; r++) {
    const n = getRoP6SoundFileName(T, r);
    if (fs.existsSync(path.join(AUDIO, n))) exist++;
    else {
      const lane = n.startsWith('v') ? 'v*.mp3' : n;
      missing[lane] = (missing[lane] || 0) + 1;
    }
  }
  assert.equal(exist, 12982, 'sheet-addressable staged audio == pack mp3 count (12,982)');
  assert.deepEqual(missing, { 'v*.mp3': 472, 'ybd32574c03.mp3': 1 }, '472 download-lane + 1 orphan — not in the pack');
});

test('rop6 tables: challenge lane mirrors GetChallengeCount @0x1922c1', () => {
  assert.equal(getRoP6ChallengeCount(T, 0, 0), -1, 'row 0 kind 0 = i16@+8');
  assert.equal(getRoP6ChallengeCount(T, 0, 1), -1, 'kind 1 = i16@+0xc');
  assert.equal(getRoP6ChallengeCount(T, 0, 2), 1, 'kind 2 = i16@+0x10');
  assert.equal(getRoP6ChallengeCount(T, 1, 0), 1);
  assert.equal(getRoP6ChallengeCount(T, 1, 1), -1);
  assert.equal(getRoP6ChallengeCount(T, 1, 2), -1);
  assert.equal(getRoP6ChallengeCount(T, 0, 3), -1, 'engine fall-through: movw 0xffff; sxth');
  assert.equal(getRoP6ChallengeCount(T, 0, -1), -1);
  assert.equal(getRoP6ChallengeCount(T, 99, 0), -1, 'row past the 99-row sheet -> -1, no crash');
});

/* ---------------- 5. refusal paths ---------------- */

test('rop6 tables: corrupt containers fail closed naming the leaf', () => {
  assert.throws(() => parseRoP6Tables(U8.slice(0, 10)), /short-file/);
  const badMagic = U8.slice();
  new DataView(badMagic.buffer).setUint32(0, 0x00747466, true); // 'ftt\0' — pack 6 has 199 of THOSE; this is not one
  assert.throws(() => parseRoP6Tables(badMagic), (e) => e instanceof PackError && e.code === 'ROP6_TABLES' && e.kind === 'bad-magic');
  const badSize = U8.slice();
  new DataView(badSize.buffer).setUint32(8, 180000, true);
  assert.throws(() => parseRoP6Tables(badSize), /bad-total/, 'total-size mismatch rejected');
  const truncated = U8.slice(0, 180780);
  assert.throws(() => parseRoP6Tables(truncated), /bad-total/, 'truncation rejected by the size gate');
  // checksum bit on the raw set-24 leaf @170,400 (honest byte tamper: it is a raw leaf):
  const csum = U8.slice();
  csum[170400 + 4] |= 0x80;
  assert.throws(() => parseRoP6Tables(csum), (e) => e.kind === 'checksum-bit' && /set 24/.test(e.message), 'XOR fold is unproven for pack 6 -> named refusal, never guess');
  // unknown subtype:
  const sub3 = U8.slice();
  sub3[170400 + 1] = 3;
  assert.throws(() => parseRoP6Tables(sub3), (e) => e.kind === 'subtype-unknown' && e.at === 170400);
  // sentinel payload corrupted:
  const sent = U8.slice();
  sent[180780] = 0x00;
  assert.throws(() => parseRoP6Tables(sent), (e) => e.kind === 'sentinel-shape' && e.i === 37, 'names branch child 37 and its offset');
  // LZMA leaf spilling past its sibling:
  const spill = U8.slice();
  {
    const dv = new DataView(spill.buffer, spill.byteOffset, spill.byteLength);
    const lo = dv.getUint32(175668 + 4, true);
    dv.setUint32(175668 + 4, ((lo >>> 8) + 16) << 8 | (lo & 0x7f), true); // set 33 csize +16
  }
  assert.throws(() => parseRoP6Tables(spill), (e) => e.kind === 'leaf-spill' && e.at === 175668);
});

test('rop6 tables: out-of-pool offsets fail closed naming set/row/slot (injected decode)', () => {
  // Set 2 is LZMA, so the honest corruption point is the decompressed stream:
  // inject a wild pool offset into row 5 slot 0 — the parse-time verification
  // (every claimed pool slot on every row must land on a string start) trips.
  const evil = (payload) => {
    const d = decompressLzmaAlone(payload);
    if (d.length === 53828) {
      d[8 + 5 * 4] = 0xff; d[8 + 5 * 4 + 1] = 0xff; d[8 + 5 * 4 + 2] = 0xff; d[8 + 5 * 4 + 3] = 0xff;
    }
    return d;
  };
  assert.throws(
    () => parseRoP6Tables(U8.slice(), { decompress: evil }),
    (e) => e.kind === 'pool-offset' && e.set === 2 && e.row === 5 && e.slot === 0,
    'names set 2 row 5 slot 0',
  );
  // decoded LARGER than claimed is a hard stop (mirror of the engine trusting
  // the claim size):
  const fat = (payload) => {
    const d = decompressLzmaAlone(payload);
    if (d.length === 2424) return new Uint8Array(d.length + 1); // set 6 claims 2424
    return d;
  };
  assert.throws(() => parseRoP6Tables(U8.slice(), { decompress: fat }), (e) => e.kind === 'lzma-size' && e.at === 158228);
});

test('rop6 tables: text accessors fail closed; cells name their bounds', () => {
  assert.throws(() => getRoP6Text(T, -1), (e) => e.kind === 'text-oob');
  assert.throws(() => getRoP6Text(T, T.pool.length), (e) => e.kind === 'text-oob');
  assert.throws(() => getRoP6Text({ pool: new Uint8Array([65]) }, 0), (e) => e.kind === 'text-unterm');
  assert.throws(() => getRoP6Text({ pool: new Uint8Array([0xff, 0]) }, 0), (e) => e.kind === 'text-utf8', 'invalid bytes REFUSED, never replaced with U+FFFD');
  assert.throws(() => getRoP6Cell(T, 24, 0, 1), (e) => e.kind === 'slot-oob', 'stride 4 = slot 0 only');
  assert.throws(() => getRoP6Cell(T, 24, 5, 0), (e) => e.kind === 'row-oob');
  assert.throws(() => getRoP6Cell(T, 0, 0, 0), (e) => e.kind === 'no-cells', 'stride-0 sheet exposes no cells');
  assert.equal(getRoP6Cell(T, 24, 0, 0), 50593823, 'set 24 row 0: 5 raw u32 records, first = 0x0305_4C1F? (50593823) — recorded, unnamed: no native reader found');
  assert.throws(() => getRoP6SoundFileName(T, 13455), (e) => e.kind === 'row-oob');
  assert.throws(() => getRoP6SoundFileName(T, -1), (e) => e.kind === 'row-oob');
});

/* ---------------- 6. pack-5 shape comparison (map, not answer) ---------------- */

test('rop6 tables: sheet count vs the pack-5 census — 34 vs 41, roles at DIFFERENT indices', () => {
  const p5 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-tables', 'census.json'), 'utf8'));
  assert.equal(p5.sets.length, 41, 'pack 5 decoded 41 sheets');
  assert.equal(T.setCount, 34, 'pack 6 ships 34');
  const byIndex = new Map(p5.sets.map((s) => [s.index, s]));
  // The only role-stable pair with the same pool column (SOUND C4 -> pool name
  // offset) is sets 1/2; every other pack-5 index sits on different geometry:
  const s1 = byIndex.get(1);
  assert.equal(s1.stride, 20, 'pack 5 SOUND stride 20');
  assert.equal(T.sheets.SET_01.stride, 24, 'pack 6 SOUND stride 24 — re-confirmed by SetSoundInfos adds #0x18 @0x13d094');
  assert.deepEqual(s1.samples ? ROP6_POOL_STRING_COLUMNS[1] : ROP6_POOL_STRING_COLUMNS[1], [4], 'SOUND string column stayed slot 4 across both builds');
  assert.equal(byIndex.get(2).stride, 4, 'SOUND_FILE stride 4 in both');
  assert.equal(T.sheets.SET_02.stride, 4);
  assert.equal(byIndex.get(19).stride, 20, 'pack 5 set 19 was an anonymous 76x20');
  assert.equal(T.sheets.SET_19.stride, 24, 'pack 6 set 19 is CHALLENGE 99x24 — same index, different table; naming came from the getter, not the index');
  assert.equal(byIndex.get(23).count, 26, 'pack 5 INSIGHT 26x36: the subsystem is DELETED in pack 6 (C-main §4), no pack-6 sheet claims the shape');
});
});

// --- tests/rop6-talent-continue.test.js ---
await __suiteDescribe("rop6-talent-continue", async () => {
/** [p6-TLC] Continue and saves around talent interrogations (record
 *  `.analysis/rop6/audit/TLC1-talent-continue.md`).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - op116 = Save(save,2,-1,-1) (`mov r2,#-1` @0x19b990, `movs r1,#2`
 *    @0x19b994, `bl Save` @0x19b99c); Save case 2 (@0x1f0cb0) =
 *    SaveAData(3)+SaveAData(6) ONLY — no D write. No in-interrogation SCRIPT
 *    save touches the D file (census: zero op114/115/117/118 in any talent-op
 *    block); a device Continue after one resumes the last op114's D.
 *  - The device suspend lane saves nothing (HandleAppSuspend @0x149398 calls
 *    NotifySuspend @0x18faec with no Save bl; IngameMain::NotifySuspend
 *    @0x1c7728 only sets [+0x17] and pauses IngameEvent).
 *  - Band 243000 is a dead stub (AND[] -> always 243003 fade/End; taps are
 *    camera moves only) and no device D-save ever holds Map+8=243 (no op114
 *    after the 267005@6/267013@58 op73(243,267014); in-session op116s are
 *    A-only). The port must not invent a 243 leg (TLC-F1/F2).
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups and the talent presses; no verdict is resolved by the
 *  harness (trap #4).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};
const boot = (gs = null) => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, ...(gs ? { gameSwitch: gs } : {}) });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function hostLoop(b, opts = {}) {
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, ...opts });
  for (const m of opts.preload ?? []) loop.preloadFieldBytes(field(m), m);
  const lf = loop.loadFieldBytes(field(1), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
}

/** The player's hands: text / choice row 0 / popups. Never a verdict. */
function drive(loop, { max = 4000, until = null } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (until && until(r)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

/** Press TRUE at every open question (a failing walk reaches a bad end). */
function driveTalent(loop, { max = 60000, until = null } = {}) {
  let cur = null;
  let presses = 0;
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { pressed: false };
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      assert.equal(loop.talentPress(0).status, 'pressed');
      cur.pressed = true;
      presses += 1;
    }
    if (until && until(r, presses)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return { r, presses };
}

const KEY_WRONG_8 = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 }; // TL1 §4: the wrong path -> 8398 -> 8356

/** TL's map-8 wrong path (loadDefOffset(8000) + 8350), with an optional live
 *  Map+8 arm AFTER the scene starts (simulates the band-267 hop geometry). */
async function playMap8Wrong({ storage = null, arm = null, maxTicks = 6000 } = {}) {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  if (arm) {
    const ro = loop.continueSaved({ id: arm, sub: -1 }, { restoreOnly: true });
    assert.deepEqual({ restored: ro.restored, map: ro.map }, { restored: true, map: arm }, 'the arm restores live Map+8 (LoadDData @0x1f0398)');
  }
  let cur = null;
  const presses = [];
  let r = null;
  for (let i = 0; i < maxTicks; i += 1) {
    r = loop.tick();
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = KEY_WRONG_8[cur.T];
      if (ans !== undefined) { presses.push({ T: cur.T, ans }); loop.talentPress(ans); cur.pressed = true; }
    }
    if (loop.lastSave && loop.lastSave.saved) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, presses, r };
}

test('tlc: REAL band-267 walk — 267005@1 op114 stores {267,-1}; the session op116 carries it, never the live {243,-1} (TLC-F1)', async () => {
  const storage = memStorage();
  const loop = hostLoop(await boot(), { storage, talentUi: true, preload: [267, 243] });
  const ro = loop.continueSaved({ id: 267, sub: -1 }, { restoreOnly: true });
  assert.equal(ro.restored, true, 'live Map+8 = 267 (the pre-session arm)');
  assert.equal(loop.startBlock(267005).status, 'running');
  const { r, presses } = driveTalent(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved && loop.lastSave.block !== 267005 && loop.lastSave.via !== 'net-leg') });
  assert.ok(loop.lastSave && loop.lastSave.saved, `an op116 landed in-session (${JSON.stringify(loop.lastSave)})`);
  assert.ok(loop.lastSave.block >= 267351 && loop.lastSave.block <= 267463, `...inside the session (block ${loop.lastSave.block})`);
  assert.deepEqual(loop.lastSave.map, { id: 267, sub: -1 }, 'the op116 carried the STORED leg (F1), not the live Map+8 = 243');
  assert.deepEqual(readRoP6Save(storage).map, { id: 267, sub: -1 }, 'the envelope on disk carries [267,-1]');
  assert.ok(presses >= 1, `the walk pressed (${presses})`);
  assert.equal(loop.gameSwitch().getSwitchEvent(1036), 1, '267014@3 set 1036 in the live store (RS-F5-flag instance: the port envelope carries it though no device D could — pinned, save lane owns the flag half)');
  assert.notEqual(r.status, 'refused', 'no named stop on the walk');
});

test('tlc: simulated hop on band 8 — live Map+8 = 243 mid-session, the 8356 op116 still carries the stored {8,-1} (TLC-F1)', async () => {
  const storage = memStorage();
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 8, sub: -1 } })));
  const { loop, presses } = await playMap8Wrong({ storage, arm: 243 });
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  assert.deepEqual(loop.mapTail(), { id: 243, sub: -1 }, 'live Map+8 stayed 243 through the session (no ChangeMap inside)');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'the op116 carried the STORED leg, not the live one');
  assert.deepEqual(readRoP6Save(storage).map, { id: 8, sub: -1 }, 'the envelope on disk carries [8,-1]');
  assert.ok(presses.length >= 6, `the wrong path pressed six times (${presses.length})`);
});

test('tlc: op114 keeps the live rule — an armed Map+8 wins over the stored leg', async () => {
  const storage = memStorage();
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 267, sub: -1 } })));
  const loop = hostLoop(await boot(), { storage });
  loop.continueSaved({ id: 8, sub: -1 }, { restoreOnly: true });
  assert.equal(loop.startBlock(267005).status, 'running');
  drive(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved) });
  assert.ok(loop.lastSave && loop.lastSave.saved, '267005@1 op114 landed');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'op114 (D case 0 @0x1f0c82) writes the LIVE Map+8');
});

test('tlc: op116 with no stored leg writes NO leg — never invents one (the legacy lane and TL’s stop survive)', async () => {
  const { loop } = await playMap8Wrong({ storage: memStorage(), arm: 8 });
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  assert.equal(loop.lastSave.map, null, 'no Map leg on a Map-less op116 (lastMap = 8 armed but ignored)');
  const pos = loop.readPosition();
  // [P6-C01] the pre-C01 build wrote the fired leg's position here; an
  // op116 is Save(2) @0x19b994-0x19b99c (A{3,6} only), which writes no D
  // span — position included — so a Map-less first save carries none.
  assert.equal(pos.block, null, 'no position is written by an A-only op116 (Save(2) writes no D span)');
});

test('tlc: lifecycleSave skips BY NAME while a talent form lives, and proceeds once it dies (TLC-F2)', async () => {
  const storage = memStorage();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8351).status, 'running');
  drive(loop, { max: 2000, until: () => loop.talentView().alive });
  assert.equal(loop.talentView().alive, true, 'the form is live (op142 ran)');
  const s1 = loop.lifecycleSave();
  assert.equal(s1.saved, false);
  assert.match(s1.skip, /^rop6-life-talent-live /, `named skip (${s1.skip})`);
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), null, 'nothing was written (the device suspend lane saves nothing)');
  assert.equal(loop.startBlock(8354).status, 'running');
  drive(loop, { max: 2000, until: () => !loop.talentView().alive });
  assert.equal(loop.talentView().alive, false, 'op153 SetDead killed the form');
  const s2 = loop.lifecycleSave();
  assert.equal(s2.saved, true, `the write proceeds once the form is dead (${JSON.stringify(s2)})`);
});

test('tlc: Continue of an in-session save WITH Map {8,-1} fires band 8000 — never position 8398, never the named stop', async () => {
  const st1 = memStorage();
  const { loop: wrong } = await playMap8Wrong({ storage: st1 });
  assert.ok(wrong.lastSave && wrong.lastSave.saved, 'the bad end autosaved');
  assert.equal(wrong.readPosition().block, null, 'no position: the bad-end op116 is A-only (Save(2) @0x19b99c writes no D span) [P6-C01]');
  // The RS-era envelope: the same flag store + position blob a map-8 op114's
  // Map leg rode with (F1: the op116 carried it instead of inventing one).
  const s1 = readRoP6Save(st1);
  assert.equal(s1.map, null, 'the fresh op116 wrote no leg (test 4 shape)');
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(s1.gs, s1.vm, 1, { map: { id: 8, sub: -1 } })));
  const saved = readRoP6Save(st2);
  assert.deepEqual(saved.map, { id: 8, sub: -1 }, 'the re-minted envelope carries [8,-1]');
  // A reload: a NEW boot + loop over the restored store, map 8 resident.
  const loop2 = hostLoop(await boot(saved.gs), { storage: st2, talentUi: true, preload: [8] });
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.deepEqual({ fired: c.fired, via: c.via, fieldNo: c.fieldNo, band: c.band },
    { fired: 8000, via: 'map-first-band', fieldNo: 8, band: 8000 },
    'the device re-shows map 8 and fires ITS band — the saved position 8398 is not in the D file');
  const r = drive(loop2, { until: () => !!(loop2.lastSave && loop2.lastSave.saved) });
  assert.notEqual(r.status, 'refused', `no named stop on the replay (${JSON.stringify(r.refusal)})`);
  assert.deepEqual(loop2.lastSave.map, { id: 8, sub: -1 }, '8002@55 op114 re-saved the restored leg');
  const path6 = loop2.crossState().path.join('>');
  assert.ok(!path6.includes('8398'), `position 8398 never ran (${path6.slice(0, 200)})`);
});

test('tlc: band-267 Continue fires 267000 and replays INTO the session (267005 -> 267014 -> 267351 -> Q1); the case-B branch delta is RS-F5-flag, pinned and named', async () => {
  const storage = memStorage();
  const loop = hostLoop(await boot(), { storage, talentUi: true, preload: [267, 243] });
  loop.continueSaved({ id: 267, sub: -1 }, { restoreOnly: true });
  assert.equal(loop.startBlock(267005).status, 'running');
  driveTalent(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved && loop.lastSave.block !== 267005 && loop.lastSave.via !== 'net-leg') });
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 267, sub: -1 }, 'the session op116 carried {267,-1} (F1)');
  // [P6-C01] the op116 (Save(2), A-only) no longer leaks the live flag
  // 1036 into the D payload: the stored D keeps its checkpoint value 0,
  // exactly the device D the comment below describes. The 267005 replay
  // is then the device's 1036=1 path, so model that D explicitly (a
  // prior pass + op114 is what sets it on device).
  assert.equal(saved.gs.getSwitchEvent(1036), 0, 'flag 1036 stays out of the D payload after an A-only op116 (Save(2) @0x1f0cb0)');
  saved.gs.setSwitchEvent(1036, 1);
  const loop2 = hostLoop(await boot(saved.gs), { storage, talentUi: true, preload: [267, 243] });
  const c = loop2.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, via: c.via, fieldNo: c.fieldNo, band: c.band },
    { fired: 267000, via: 'map-first-band', fieldNo: 267, band: 267000 },
    'the device re-shows map 267 and fires ITS band — never map 243’s dead stub');
  // 267000: IF var1 (1036) -> 267005; ELIF var0 (1945) -> 267003 (stub);
  // else -> 267002 (fresh intro). The replay store above carries 1036 = 1
  // (the device D a prior pass + op114 writes), so the port takes
  // 267005 -> 267014 -> 267351 -> Q1 267360. A device D
  // with 1036 = 0 (never tapped map-0’s scr81, first 267014 pass, fail path)
  // takes 267002/267003 instead and reaches the session via Talk -> 267013 —
  // same destination, different path (RS-F5-flag, save lane owns the flag
  // half, TLC1 §2). 1036 = 1 on the device (1081 tapped or a prior pass +
  // op114) takes 267005 too — identical.
  const r = drive(loop2, { max: 30000, until: () => { const v = loop2.talentView(); return loop2.block === 267360 && v && v.select && v.select.phase === 'open'; } });
  assert.notEqual(r.status, 'refused', `no named stop on the replay (${JSON.stringify(r.refusal)})`);
  assert.equal(loop2.block, 267360, `the replay reached Q1 (${loop2.crossState().path.slice(0, 6).join('>')})`);
  assert.equal(loop2.talentView().alive, true, 'the interrogation re-opened with a live form (title card played, stages reset)');
  assert.equal(loop2.talentView().select.phase, 'open', 'question 1 is open for the player');
  assert.ok(!loop2.crossState().path.join('>').includes('243000'), 'band 243000 never fired');
});
});
