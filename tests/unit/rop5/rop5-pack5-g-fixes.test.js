// Pack 5 remediation pins (w7-pack5): P5-G01/G02/G06/G09/G10/G14/G15/G16/
// G19/G20/G23/G26/G27 + the aria-label typo. Each test names its finding.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP5PlayLoop, createRoP5TitleHosts, rop5CameraFocusPoint, rop5CameraVisualState,
  rop5DecodeScript, rop5BuildWorldMapModel, rop5PosWinsOverBand, rop5RouterForms,
  ROP5_FIELD_DRAG_THRESHOLD_PX,
} from '../../../src/packs/rop5/host/boot.js';
import {
  rop5FieldCameraFocusTarget, rop5FieldCameraStep, applyRoP5BgEffectEvent,
  planRoP5BgEffectOps, ROP5_QUICK_SCROLL_FRAMES, roP5WorldMapRows as rop5WorldMapSheetRows,
} from '../../../src/packs/rop5/render/field.js';
import { createRoP5GameSwitch } from '../../../src/packs/rop5/core/vm.js';
import { planRoP5TalkChrome, paintRoP5ExtraPop, ROP5_FORM_HYDRATION, ROP5_FORM_REQUIRED_SETS } from '../../../src/packs/rop5/render/form-paint.js';
import { rop5IntroRowMeta } from '../../../src/packs/rop5/ui/intro-meta.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiIntroForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { rop5HudControlVerdict } from '../../../src/packs/rop5/ui/hud.js';
import { createRoP5Inquiry, roP5InquiryActivate, createRoP5InsightView, roP5InsightActivate } from '../../../src/packs/rop5/ui/inquiry.js';
import { createRoP5WorldMapView, rop5WorldMapRows, rop5WorldMapActivate } from '../../../src/packs/rop5/ui/worldmap.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { createOptionState, optionPress } from '../../../src/packs/rop5/ui/screens.js';
import { bindRoP5InputBridge } from '../../../src/packs/rop5/host/input-bridge.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { bootRoP5Host } from '../../helpers/rop5-host-fixture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const loadTables = () => parseRoP5Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))));

// --- P5-G01: camera focus decode + smooth pan + drag step -------------------
test('P5-G01: op90 target decodes to the object centre; receipt carries the focus', () => {
  const view = {
    field: { width: 2000, height: 1200 },
    camera: { x: 0, y: 0, viewW: 960, viewH: 640 },
    objects: [{ index: 3, uid: 14, x: 1183, y: 300, w: 256, h: 120 }],
    byUid: new Map([[14, 0]]),
  };
  const focus = rop5CameraFocusPoint(view, { on: true, target: 14, args: [14, 1, 5] });
  assert.deepEqual({ uid: focus.uid, tx: focus.tx, ty: focus.ty }, { uid: 14, tx: 1311, ty: 360 });
  assert.equal(rop5CameraFocusPoint(view, { on: false, target: 14 }), null, 'op91 releases, never pans');
  assert.equal(rop5CameraFocusPoint(view, { on: true, target: 999 }), null, 'unknown uid stays receipt-only');
  const receipt = rop5CameraVisualState({ op: 90, args: [14, 1, 5], on: true, target: 14 }, 'field', focus);
  assert.equal(receipt.surface, 'field');
  assert.equal(receipt.focus.tx, 1311);
  assert.equal(receipt.withheld, false);
});

test('P5-G01: focus pan is smooth (stepped, clamped) and drag pan obeys the tap threshold', () => {
  const view = { field: { width: 2000, height: 1200 }, camera: { x: 0, y: 0, viewW: 960, viewH: 640 }, objects: [] };
  const armed = rop5FieldCameraFocusTarget(view, 1311, 360);
  assert.deepEqual(armed.camera.focusTarget, { x: 831, y: 40 });
  const stepped = rop5FieldCameraStep(armed);
  assert.ok(stepped.camera.x > 0 && stepped.camera.x < 831, 'one frame moves part-way (smooth)');
  let cur = armed;
  for (let i = 0; i < 40 && cur.camera.focusTarget; i += 1) cur = rop5FieldCameraStep(cur);
  assert.equal(cur.camera.focusTarget, null);
  assert.deepEqual({ x: cur.camera.x, y: cur.camera.y }, { x: 831, y: 40 });
});

test('P5-G01: drag step latches moved only past the threshold and clamps to the field', async () => {
  const boot = await import('../../../src/packs/rop5/host/boot.js');
  const bounds = { fieldW: 2000, fieldH: 1200, viewW: 960, viewH: 640 };
  const drag = { x: 500, y: 300, camX: 400, camY: 200, moved: false };
  const tap = boot.rop5FieldDragStep(drag, 502, 301, bounds);
  assert.equal(tap.moved, false, 'short tap does not pan');
  assert.deepEqual([tap.camX, tap.camY], [400, 200]);
  const beyond = boot.rop5FieldDragStep(drag, 500 + ROP5_FIELD_DRAG_THRESHOLD_PX, 300, bounds);
  assert.equal(beyond.moved, true, 'threshold distance latches moved');
  const far = boot.rop5FieldDragStep(drag, 5000, -5000, bounds);
  assert.equal(far.camX, 0, 'camera clamps at the field edge');
  assert.equal(far.camY, 1040 - 1040 + 560, 'camera clamps at the far edge');
});

// --- P5-G02: title hosts mount 53/54 and advance into 44 --------------------
async function titleHostsForTest() {
  const manifest = await fetchJson('manifest.json');
  const stubDrawable = async ({ w, h }) => ({ stub: 'drawable', w, h });
  const els = [];
  const stubAudio = () => () => {
    const el = {
      src: '', loop: false, volume: 1, paused: true, ended: false,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; },
    };
    els.push(el);
    return el;
  };
  return createRoP5TitleHosts({
    fetchJson, fetchBytes, manifest, tables: loadTables(),
    // 4:3 live surface: native anchored Form 53 rects put Kakao at (480,443)
    // and Guest at (480,513), while (480,320) sits off both buttons.
    surface: { width: 800, height: 600 }, createDrawable: stubDrawable, createAudioElement: stubAudio,
  });
}

test('P5-G02: Form 53 mounts, off-button refuses, Kakao/Guest release advance, Enter advances, Form 54 mounts', async () => {
  const hosts = await titleHostsForTest();
  const entered = hosts.formHost.enterForm(53);
  assert.equal(entered.formId, 53);
  const list = hosts.formHost.drawList();
  assert.equal(list.formId, 53);
  assert.ok(list.stats.sprites > 0, 'staged pre-title sprites paint');
  assert.equal(list.stats.missingImages, 0);

  // Off-button press/release must not advance.
  const offPress = hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 480, y: 320 });
  assert.equal(offPress.status, 'press');
  const offRel = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 480, y: 320 });
  assert.equal(offRel.status, 'release', 'off-button release stays a release, not an advance');
  assert.equal(hosts.formHost.process(), null, 'off-button tap queues no advanceTitle');

  // Kakao (reg 28) release-inside advances to Form 43 (RouteMap), never 44.
  hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 480, y: 443 });
  const kakaoRel = hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'release', x: 480, y: 443 });
  assert.equal(kakaoRel.status, 'advance');
  assert.deepEqual({ ...hosts.formHost.process().advanceTitle }, { from: 53, to: 43, dest: 'route', guest: false });

  // Guest (reg 29) release-inside advances straight into EP.1 play.
  hosts.formHost.enterForm(53);
  hosts.formHost.handleInput({ seq: 5, kind: 'touch', phase: 'press', x: 480, y: 513 });
  const guestRel = hosts.formHost.handleInput({ seq: 6, kind: 'touch', phase: 'release', x: 480, y: 513 });
  assert.equal(guestRel.status, 'advance');
  assert.deepEqual({ ...hosts.formHost.process().advanceTitle }, { from: 53, to: 1, dest: 'guest-ep1', guest: true });

  // Enter advances to the route too.
  hosts.formHost.enterForm(53);
  const key = hosts.formHost.handleInput({ seq: 7, kind: 'key', phase: 'press', code: 13 });
  assert.equal(key.status, 'advance');
  assert.deepEqual({ ...hosts.formHost.process().advanceTitle }, { from: 53, to: 43, dest: 'route', guest: false });
  // Small-surface sibling mounts on the same hosts.
  assert.equal(hosts.formHost.enterForm(54).formId, 54);
  assert.equal(hosts.formHost.drawList().formId, 54);
  // And the intro still mounts afterwards (reached via a RouteMap node).
  assert.equal(hosts.formHost.enterForm(44).formId, 44);
});

// --- P5-G06: world-map model + router screen + VM park -----------------------
test('P5-G06: SET_14 model unlocks by local progress; view select/lock/no-cancel refusal', () => {
  const tables = loadTables();
  const rows = rop5WorldMapSheetRows(tables);
  const first = rows[0].entries.find((e) => e.mapNo >= 0);
  const model = rop5BuildWorldMapModel(tables, 0, { curMap: first.mapNo, fieldMap: -1, chapter: -1, cleared: [] });
  assert.ok(model, 'row 0 model built');
  assert.equal(model.entries.find((e) => e.mapNo === first.mapNo).unlocked, true, 'current map is unlocked');
  const view = createRoP5WorldMapView(model);
  const rowsOut = rop5WorldMapRows(view, 960, 640);
  const locRow = rowsOut.find((r) => r.kind === 'location' && r.mapNo === first.mapNo);
  assert.ok(locRow, 'location row exists');
  const picked = rop5WorldMapActivate(view, locRow);
  assert.ok(picked.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveWorldMap' && f.args[0] === first.mapNo));
  const lockedEntry = model.entries.find((e) => e.mapNo >= 0 && !e.unlocked);
  if (lockedEntry) {
    const lockedRow = rowsOut.find((r) => r.kind === 'location' && r.entry === lockedEntry.index);
    const refused = rop5WorldMapActivate(view, lockedRow);
    assert.equal(refused.fx[0].type, 'refusal');
    assert.match(refused.fx[0].reason, /worldmap-location-locked/);
  }
  // Native Form 35 has NO cancel control: rowsOut never synthesizes one, and
  // a cancel-shaped row is refused instead of emitting a -1 vm-verb.
  assert.ok(!rowsOut.some((r) => r.kind === 'cancel'), 'Form 35 rowsOut has no cancel row');
  const cancelRefused = rop5WorldMapActivate(view, { kind: 'cancel', panel: 'CancelBtn' });
  assert.equal(cancelRefused.fx[0].type, 'refusal');
  assert.match(cancelRefused.fx[0].reason, /rop5-worldmap-no-cancel/);
  assert.ok(!cancelRefused.fx.some((f) => f.type === 'vm-verb'), 'a cancel tap never emits resolveWorldMap(-1)');
});

test('P5-G06: router mounts the worldmap screen and a tap queues resolveWorldMap', async () => {
  const tables = loadTables();
  const forms = await rop5RouterForms(fetchBytes);
  assert.ok(forms[35], 'form 35 blob parsed by rop5RouterForms');
  const router = createRoP5FormRouter({ forms, surface: { width: 960, height: 640 }, tables });
  const rows = rop5WorldMapSheetRows(tables);
  const first = rows[0].entries.find((e) => e.mapNo >= 0);
  const model = rop5BuildWorldMapModel(tables, 0, { curMap: first.mapNo, fieldMap: -1, chapter: -1, cleared: [] });
  const opened = router.vmOpen('worldmap', model);
  assert.equal(opened.opened, true);
  const locRow = router.rowsOf('worldmap').find((r) => r.kind === 'location' && r.mapNo === first.mapNo);
  assert.ok(locRow, 'worldmap rows mounted');
  router.press(locRow.rect.x + 2, locRow.rect.y + 2);
  router.release(locRow.rect.x + 2, locRow.rect.y + 2);
  const verbs = router.vmVerbs();
  assert.ok(verbs.some((v) => v.verb === 'resolveWorldMap' && v.args[0] === first.mapNo), JSON.stringify(verbs));
});

test('P5-G06: op77 mounts form 35 (script tail continues) and selection records the pick', async () => {
  const script = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/script000.png/container.bin')));
  const { decoded, streams } = rop5DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  const tables = loadTables();
  const audio = { playAudioEvent() {}, tickSound() {}, snapshot() { return { ch: [] }; } };
  // Drive candidate op77 blocks tap-through-text until one parks; the first
  // candidate whose op77 is unconditional (end-of-block tail) must park.
  let parked = null;
  const allForms = await rop5RouterForms(fetchBytes);
  for (const blockId of [19004, 26324, 10028]) {
    const opened = [];
    const inner = createRoP5FormRouter({ forms: allForms, surface: { width: 960, height: 640 }, tables });
    const router = {
      ...inner,
      vmOpen: (screen, model) => {
        const r = inner.vmOpen(screen, model);
        if (screen === 'worldmap') opened.push({ screen, model });
        return r;
      },
    };
    let clock = 1000;
    let seq = 0;
    const play = createRoP5PlayLoop({
      boot: { script: { streams, decoded }, suspendedOf: () => false, ctx2dOf: () => null },
      tables, audio, surface: { width: 960, height: 640 }, measure: () => 8, storage: null,
      now: () => (clock += 250), router,
    });
    play.startBlock(blockId);
    for (let i = 0; i < 3000; i += 1) {
      const f = play.frame();
      const waits = f.waits ?? [];
      if (opened.length > 0) { parked = { play, opened }; break; }
      if (f.refusal || f.phase === 'done') break;
      if (waits.includes('text') || waits.includes('popup')) {
        play.handleTouch({ kind: 'touch', phase: 'press', seq: ++seq, x: 480, y: 320 });
        play.handleTouch({ kind: 'touch', phase: 'release', seq: ++seq, x: 480, y: 320 });
      }
    }
    if (parked) break;
  }
  assert.ok(parked, 'an op77 block mounts the worldmap screen');
  assert.equal(parked.opened[0]?.screen, 'worldmap');
  assert.equal(parked.opened[0].model.entries.length, 5);
  parked.play.sessionOf().resolveWorldMap(0, -1);
  assert.deepEqual({ ...parked.play.sessionOf().worldMapSelectionOf() }, { mapNo: 0, second: -1 });
  assert.equal(parked.play.sessionOf().mapState().next, 0, 'selection arms the load-next lane');
});

// --- P5-G09: hydration banked + intuition notice flow ------------------------
test('P5-G09: forms 22/28/31/34 are hydrated in the form bank', () => {
  for (const id of [22, 28, 31, 34]) {
    const entry = ROP5_FORM_HYDRATION[id];
    assert.ok(entry, `form ${id} hydration entry exists`);
    assert.ok(Object.isFrozen(entry), `form ${id} hydration entry frozen`);
    for (const key of ['panels', 'sprites', 'hideSets']) {
      assert.ok(Array.isArray(entry[key]) && Object.isFrozen(entry[key]), `form ${id} ${key} frozen array`);
    }
    // Every form still declares its native warm sets even when the rest
    // sprites are stage-driven (empty 0x8000 bank).
    const sets = ROP5_FORM_REQUIRED_SETS[id];
    assert.ok(Array.isArray(sets) && sets.length > 0, `form ${id} declares required native sets`);
    for (const setNo of sets) assert.ok(Number.isInteger(setNo), `form ${id} set ${setNo}`);
  }
  // Wave 2 canonical Form 28 bank: native info-popup roles + non-empty SET_85 rest art.
  assert.ok(ROP5_FORM_HYDRATION[28].sprites.length > 0, 'Form 28 hydrates rest sprites');
  assert.ok(ROP5_FORM_HYDRATION[28].sprites.every((s) => typeof s.role === 'string' && s.role.length > 0), 'popupItem sprites carry native roles');
  assert.ok(ROP5_FORM_HYDRATION[28].sprites.some((s) => s.set === 85), 'popupItem bank includes set 85');
  // Forms 22/31/34 keep their 0x8000 subtrees stage-gated so a static rest
  // sprite never bleeds beneath the STATE_START title banner; their live
  // sprites come from the stage tables and required sets above.
  for (const id of [22, 31, 34]) {
    assert.equal(ROP5_FORM_HYDRATION[id].sprites.length, 0, `form ${id} stays 0x8000 stage-gated`);
  }
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[22]], [31, 37, 67, 564]);
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[31]], [67, 201, 289, 564, 918]);
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[34]], [67, 297, 300, 564]);
});

test('P5-G09: intuition buttons emit the offline-notice fx (inquiry + insight)', () => {
  const v = Object.freeze({ ...createRoP5Inquiry({}), stage: 'answer' });
  const fx = roP5InquiryActivate(v, { panel: 'pnlIntuBut' }).fx;
  assert.equal(fx[0].type, 'offline-notice');
  assert.equal(fx[0].kind, 'intuition');
  const iv = createRoP5InsightView({});
  const ifx = roP5InsightActivate(iv, { panel: 'pnlIntuButR' }).fx;
  assert.equal(ifx[0].type, 'offline-notice');
});

// --- P5-G10: band-vs-pos gate -------------------------------------------------
test('P5-G10: an in-band pos wins over the band head; below-band pos keeps native Continue', () => {
  assert.equal(rop5PosWinsOverBand({ kind: 'pos', block: 2002 }, 2000, 8000), true, 'EP.1: 2002 inside map 0 band [2000,8000)');
  assert.equal(rop5PosWinsOverBand({ kind: 'pos', block: 1600 }, 16000, 17000), false, 'below-band entry head: band wins');
  assert.equal(rop5PosWinsOverBand({ kind: 'pos', block: 9000 }, 2000, 8000), false, 'past the next band: not this map');
  assert.equal(rop5PosWinsOverBand({ kind: 'pos', block: 2002 }, 2000, null), true, 'unknown next band: >= band wins');
  assert.equal(rop5PosWinsOverBand({ kind: 'caller', block: 2002 }, 2000, 8000), false);
  assert.equal(rop5PosWinsOverBand(null, 2000, 8000), false);
});

// --- P5-G14: live goal store ---------------------------------------------------
test('P5-G14: GameSwitch goal lanes are live, fresh -1, and round-trip', () => {
  const gs = createRoP5GameSwitch({ goalSheet: { count: () => 200, row: () => ({ kind: 0, arg: 0 }) } });
  assert.equal(gs.getSwitchGoalIdx(), -1, 'fresh profile arms no goal');
  assert.equal(gs.getSwitchGoalShown(0), 0);
  assert.equal(gs.getSwitchGoalShown(-1), -1, 'unsigned idx > 0xbb7 answers -1 @0x11a668');
  gs.setSwitchGoalState(3, 1); // kind-0 row: big scalar + shown bit (tail @0x11a5f2)
  assert.equal(gs.getSwitchGoalIdx(), 3);
  assert.deepEqual([...gs.goalScalars()], [3, -1, -1, -1]);
  assert.equal(gs.getSwitchGoalState(3), 1, '2-bit state field @0x25238');
  assert.equal(gs.getSwitchGoalShown(3), 1, 'kind-0 tail marks the shown bit');
  gs.startBigGoalIdx(7);
  assert.equal(gs.getStartBigGoalIdx(), 7, 'UserData+4 lane @0x11b7b8, not the small0 scalar');
  assert.equal(gs.goalScalars()[1], -1);
  gs.setSwitchGoalShown(4);
  assert.equal(gs.getSwitchGoalShown(4), 1);
  assert.equal(gs.getSwitchGoalShown(5), 0);
  assert.equal(gs.getSwitchGoalShown(3000), -1);
  gs.setSwitchGoalState(3, 2); // mode 2 on a kind-0 row clears all four scalars
  assert.deepEqual([...gs.goalScalars()], [-1, -1, -1, -1]);
  assert.equal(gs.getSwitchGoalState(3), 2);
  gs.setSwitchGoalState(3, 1);
  const saved = gs.goalScalars();
  const savedStates = gs.goalStateBytes();
  const gs2 = createRoP5GameSwitch({});
  assert.equal(gs2.restoreGoalScalars(saved), null);
  assert.equal(gs2.restoreGoalStateBytes(savedStates), null);
  assert.equal(gs2.getSwitchGoalIdx(), 3);
  assert.equal(gs2.getSwitchGoalState(3), 1);
  assert.equal(gs2.getSwitchGoalShown(3), 0, 'shown bits are not part of the D scalars/state spans');
  gs2.initSaveDGameData();
  assert.equal(gs2.getSwitchGoalIdx(), -1, 'InitSaveDGameData resets the goal lanes');
  assert.equal(gs2.getSwitchGoalState(3), 0);
});

// --- P5-G15: quick-scroll 8-frame animation ------------------------------------
test('P5-G15: QuickScrollLine runs the native 8 frames with advancing cut/offset', () => {
  const st = applyRoP5BgEffectEvent(null, { name: 'PlayBGEffect_QuickScrollLine', args: [3, 200, 0] });
  assert.equal(st.quickScroll.total, ROP5_QUICK_SCROLL_FRAMES);
  assert.equal(ROP5_QUICK_SCROLL_FRAMES, 8);
  assert.equal(st.quickScroll.xSpeed, 200);
  const f0 = planRoP5BgEffectOps(st, 960, 640)[0];
  assert.equal(f0.sprite.cutIdx, 0);
  const st2 = { ...st, quickScroll: { ...st.quickScroll, tick: 3 } };
  const f3 = planRoP5BgEffectOps(st2, 960, 640)[0];
  assert.equal(f3.sprite.cutIdx, 3, 'cut advances with the tick');
  assert.equal(f3.x, (960 >> 1) + 3 * 200, 'anchor accumulates xSpeed per tick');
});

// --- P5-G16: ExtraPop 14px measurer -------------------------------------------
test('P5-G16: ExtraPop wraps at 14px, not with the 38px dialogue measurer', () => {
  const filled = [];
  const ctx2d = {
    canvas: { width: 960, height: 640 },
    fillText(t) { filled.push(String(t)); },
    strokeText() {},
    fillRect() {},
    save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
    measureText(t) { return { width: [...String(t)].length * 14 }; },
  };
  const assets = { spriteSet: () => null, imageAt: () => null, imageSize: () => null, measure: () => 9999 };
  paintRoP5ExtraPop(ctx2d, { kind: 3, idx: 0, state: 2, x: 0, y: 0, set: 295, action: 0, cut: 0, title: '긴박' }, assets, { tables: null, surface: { width: 960, height: 640 } });
  assert.ok(filled.includes('사운드트랙 등록'), `header painted on one line: ${JSON.stringify(filled)}`);
});

// --- P5-G19: TalkS hide gate -----------------------------------------------------
test('P5-G19: hideTalkButtons suppresses Auto/BackLog/Skip ops (box still paints)', () => {
  const shown = planRoP5TalkChrome({ printForm: 'S', surface: { width: 960, height: 640 } });
  assert.ok(shown.some((o) => o.role === 'talk-skip'));
  const hidden = planRoP5TalkChrome({ printForm: 'S', surface: { width: 960, height: 640 }, hideTalkButtons: true });
  assert.ok(!hidden.some((o) => ['talk-auto', 'talk-backlog', 'talk-skip'].includes(o.role)), 'corner buttons hidden');
  assert.ok(hidden.some((o) => o.role === 'talk-box'), 'dialogue box still paints');
});

// --- P5-G20: Form 44 portrait integer origin via cfl-ui intro-form ---------------
test('P5-G20: Form 44 portrait draws at integer origin through cfl-ui intro-form', () => {
  const tables = loadTables();
  const meta = rop5IntroRowMeta(tables, 0);
  const form44 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_43.bin'))),
    { formIndex: 43 },
  );
  const faceBytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, `blobs/sprite.png/1_${meta.face}.bin`)));
  const parsed = parseRoP5SpriteSet(faceBytes, meta.face);
  const adapter = createCflUiIntroForm(form44, {
    surface: { width: 960, height: 640 },
    introMeta: meta,
    menu: { b22c: 1, b22d: 0, b22e: 0 },
    animatePanels: false,
  });
  const ops = [];
  const assets = {
    spriteSet: (setNo) => (setNo === meta.face ? parsed : null),
    spriteImage: () => ({ width: 50, height: 50 }),
    imageAt: () => null,
  };
  drawCflUiForm(null, adapter.form, assets, { traceSink: (op) => ops.push(op) });
  const faceOp = ops.find((op) => op.kind === 'sprite' && op.panel === 'pnlCharcterFace');
  assert.ok(faceOp, 'face panel sprite op emitted');
  assert.ok(Number.isInteger(faceOp.x) && Number.isInteger(faceOp.y), `integer origin (${faceOp.x},${faceOp.y})`);
});

// --- P5-G23: M quick-mute respects editable targets -------------------------------
test('P5-G23: M toggles mute outside editable targets only', async () => {
  const listeners = {};
  const canvas = { addEventListener: () => {}, dataset: {}, contains: () => false };
  const doc = { addEventListener: (t, h) => { listeners[t] = h; }, body: {} };
  let muteCalls = 0;
  const keyCalls = [];
  const bridge = bindRoP5InputBridge({
    ports: { input: { subscribe: () => () => {} } },
    doc, canvas, designSurface: { width: 960, height: 640 },
    isActive: () => true, isHidden: () => false,
    getBoot: () => ({ keyPress: (c) => { keyCalls.push(c); return {}; }, formIdOf: () => 44, suspendedOf: () => false }),
    getRouter: () => null, isPlayActive: () => false,
    onRouteTitle: () => {}, repaintTitle: () => {}, syncRouterDataset: () => {},
    unlockAudio: () => {}, afterInput: () => {}, updateIntroHover: () => {}, clearHover: () => false,
    onTouch: () => {}, onKey: () => {}, onMuteKey: () => { muteCalls += 1; }, onEscape: () => false,
  });
  const kd = listeners.keydown;
  assert.ok(typeof kd === 'function', 'keydown listener registered');
  kd({ type: 'keydown', key: 'm', keyCode: 77, target: { tagName: 'TEXTAREA' }, preventDefault() {} });
  await Promise.resolve();
  assert.equal(muteCalls, 0, 'typing in a textarea never mutes');
  assert.deepEqual(keyCalls, [77], 'the key still reaches the boot queue');
  kd({ type: 'keydown', key: 'm', keyCode: 77, target: canvas, preventDefault() {} });
  await Promise.resolve();
  assert.equal(muteCalls, 1, 'plain M on the canvas toggles mute');
  assert.deepEqual(keyCalls, [77], 'mute consumes the key (no boot queue entry)');
  bridge.dispose();
});

// --- P5-G26: observe verdict -------------------------------------------------------
test('P5-G26: ObserveBtn release requests the offline grant (no refusal)', () => {
  const v = rop5HudControlVerdict('observeBtn', 3, { observeActive: false });
  assert.equal(v.refusal, null);
  assert.equal(v.observeOn, true);
  assert.equal(v.art, 'activatedRest');
  assert.equal(v.consumed, true);
});

// --- P5-G27: options push default + account popup fx -------------------------------
test('P5-G27: router option state defaults push to a deterministic boolean', () => {
  const router = createRoP5FormRouter({ forms: {}, surface: { width: 960, height: 640 } });
  assert.equal(router.optionStateOf().push, 0);
  const toggled = optionPress(createOptionState({ push: 0 }), 'GamePlay_Line2_RBtn');
  assert.equal(toggled.state.push, 1, 'push toggle works from the default');
  const cc = optionPress(createOptionState({ push: 0 }), 'Touch_CustomerCenterBtn');
  assert.ok(cc.fx.some((f) => f.type === 'popup' && f.callback === 'CustomerCenter'), 'CustomerCenter surfaces a popup');
});

// --- P5-G22: printbox 1-frame park hold ----------------------------------------------
// The op69 printbox mount (ticks 0) must paint for one stepped frame before
// resolveSimplePark releases it: on the mount frame resolveParks sees
// ticks === 0 and holds, so the session stays parked on 'printbox'; the
// release (session.resolvePrintBox) lands on the NEXT tick, after the box
// has been stepped exactly once.
test('[P5-G22]: printbox stays parked at least 1 frame (ticks 0 held before resolvePrintBox)', () => {
  const script = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/script000.png/container.bin')));
  const { decoded, streams } = rop5DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  const audio = { playAudioEvent() {}, tickSound() {}, snapshot() { return { ch: [] }; } };
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { script: { streams, decoded }, suspendedOf: () => false, ctx2dOf: () => null },
    tables: loadTables(), audio, surface: { width: 960, height: 640 }, measure: () => 8, storage: null,
    now: () => (clock += 250),
  });
  play.startBlock(1);
  const f1 = play.frame();
  assert.deepEqual(f1.waits, ['printbox'], 'mount frame parks on printbox');
  assert.equal(f1.printbox.ticks, 0, 'mount frame publishes the held ticks=0 box');
  const f2 = play.frame();
  assert.deepEqual(f2.waits, ['printbox'], 'still parked next tick: the release lands during this pump, after the tick waits snapshot');
  assert.equal(f2.printbox.ticks, 1, 'the held frame stepped the box exactly once');
  const f3 = play.frame();
  assert.equal(f3.waits[0], 'effdelay', 'resolvePrintBox ran on a subsequent tick (op195 effdelay is the next park)');
});

// --- aria-label typo ------------------------------------------------------------------
test('aria-label names the right game (회색도시 1, not 5)', async () => {
  const { runtime, mock } = await bootRoP5Host();
  assert.equal(mock.canvas.getAttribute('aria-label'), '회색도시 1');
  runtime.dispose();
  mock.dispose();
});
