// Regression for the saved normal second-cycle rows 24352 and 24355..24365:
// native KeyPressed(-2)/KeyPressed(53) only update selection/phase/quest/latch;
// app input must not repaint and consume an extra phase before the next RAF.
// These are extracted actual app input functions with a render-call spy and
// the real VM/controller. They are not an APK run or full-frame parity proof.
// ELF: EventMgr_KeyPressed 0x378fc, phase8 store 0x37984, quest 0x37988,
// proceed latch 0x37990 -> 0x35450; drawSelect decrements only at 0x35bf0.
// Saved Choice51 point(120,186) then Down: PointPressed stores the point,
// KeyPressed changes selection, then Render consumes touch before tickEvent.
// Normal close: isSelectPopup phase>0 (0x35554..0x35560), tickMovie op50/51
// 0x37d44, then tickEvent 0x3960c -> opcode20; next Render 0x3959c enters F29.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createNativeChoice, pointInRowInclusive } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan } from '../src/render/native-choice.js';
import { choiceRequestFor, isChoiceSoftkeyPoint } from '../src/game/native-choice-host.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const inputNames = [
  'choiceOwnerLive', 'choiceSelectRow', 'choiceConfirmRow', 'handleChoiceKey', 'choiceTapRow',
  'queueNativeChoicePoint', 'queueNativeChoiceRow', 'consumeNativeChoicePoint',
];
const actual = extractHostFunctions(source, [...inputNames, 'commitNativeMenuOpen']);
const pointerStart = '// Native blocking choice owns canvas taps.';
const pointerEnd = '// Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700):';
assert.equal(source.split(pointerStart).length, 2, 'one actual canvas choice branch');
assert.equal(source.split(pointerEnd).length, 2, 'one actual canvas choice branch end');
const pointerBranch = source.slice(source.indexOf(pointerStart), source.indexOf(pointerEnd));
assert.match(pointerBranch, /choiceOwner\.controller\.handleTap\(logical\.x, logical\.y\)/);
assert.match(pointerBranch, /queueNativeChoicePoint\(logical\.x, logical\.y\)/);

function make(pack = 1, opcode = 51) {
  const command = opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
      strings: { entries: [[7, 'Choose'], [8, 'First'], [9, 'Second'], [10, 'Third']]
        .map(([id, text]) => ({ id, text })) },
    }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.wait, 'select');
  session.gamePack = { ...session.gamePack, id: pack };
  const controller = createNativeChoice(choiceRequestFor(session.snapshot()));
  const renders = [], openedMenus = [];
  const c = {
    session, screen: 'game', halt: null, paused: false, mg: null, INSPECT: false,
    request: 11, pendingActions: [], lastPanelSig: null, paintBusy: false,
    choiceOwner: { session, id: session.select.id, controller, pendingPoint: null },
    menuOpen: false,
    nativeMenu: { isOpen: () => c.menuOpen,
      open: (tab, options) => { c.menuOpen = true; openedMenus.push([tab, options]); },
      syncExternal() {} },
    minimapController: { isOpen: () => false },
    paintOwner: { busy: () => c.paintBusy }, pointInRowInclusive, isChoiceSoftkeyPoint,
    runAction: (_label, thunk) => thunk(c.request),
    renderGame: token => renders.push({ token, phase: controller.snapshot().phase }),
    syncChrome() {}, buildInspector() {}, unlockAudio() {},
    openNativeMenu: (...args) => openedMenus.push(args),
    timerRun: { running: false }, pauseTimer() {}, resetOverviewPresentation() {},
    gameTouchClock: () => 100, armedCombineSlot: null, transferDraft: null,
  };
  vm.createContext(c);
  vm.runInContext(`${actual.source}\nfunction actualCanvasChoice(logical) {\n${pointerBranch}\nreturn 'unhandled';\n}`, c);
  session.drainEffects();
  return { c, session, controller, renders, openedMenus,
    tap(index) {
      const row = controller.snapshot().rows[index];
      c.actualCanvasChoice({ x: row.x + 3, y: row.y + 3 });
    },
  };
}

test('ROP1 actual up/down changes selection but never invokes renderGame from keydown', () => {
  for (const opcode of [50, 51]) {
    const h = make(1, opcode);
    assert.equal(h.c.handleChoiceKey('down'), true);
    assert.equal(h.session.select.selected, 1);
    assert.equal(h.controller.snapshot().phase, 9);
    assert.equal(h.renders.length, 0, 'row24352 must retain the previous complete framebuffer');
    assert.equal(h.c.handleChoiceKey('up'), true);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.renders.length, 0);
    assert.equal(h.c.choiceOwner.textboxProceed, undefined);
    assert.deepEqual(h.session.drainEffects(), []);
  }
});

test('ROP1 actual confirm commits once but retains phase8 until a scheduled paint', () => {
  for (const opcode of [50, 51]) {
    const h = make(1, opcode), body = h.session.dialogue;
    assert.equal(h.c.handleChoiceKey('confirm'), true);
    assert.equal(h.session.select.confirmed, true);
    assert.equal(h.controller.snapshot().phase, 8);
    assert.equal(h.c.choiceOwner.textboxProceed.textbox, body);
    assert.equal(h.renders.length, 0, 'row24355 must not spend the first phase8 paint');
    assert.equal(h.c.handleChoiceKey('confirm'), true);
    assert.equal(h.c.handleChoiceKey('down'), true);
    assert.equal(h.renders.length, 0);
    assert.equal(h.session.drainEffects().filter(e => e.type === 'selectResult').length, 1);
  }
});

test('ROP1 actual row selection and selected-row confirmation also remain non-painting', () => {
  const h = make(), id = h.session.select.id;
  h.c.choiceSelectRow(1, id);
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.renders.length, 0);
  h.c.choiceSelectRow(1, id);
  assert.equal(h.session.select.confirmedIndex, 1);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
});

test('ROP1 actual canvas selection branch does not repaint before the next render', () => {
  const h = make();
  h.tap(1);
  assert.equal(h.session.select.selected, 0, 'input stores touch without selecting');
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.controller.snapshot().phase, 9);
  assert.equal(h.renders.length, 0);
  assert.ok(h.c.choiceOwner.pendingPoint, 'the extracted pointer branch really ran');
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.renders.length, 0, 'touch service does not add an input paint');
});

test('ROP1 actual canvas selected-row confirmation uses the same single non-painting confirm', () => {
  const h = make();
  h.tap(0);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.controller.snapshot().phase, 9);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 0);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
  h.tap(0);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.c.choiceOwner.pendingPoint, null, 'phase8 drops a later touch');
  assert.equal(h.session.drainEffects().filter(e => e.type === 'selectResult').length, 1);
});

test('actual canvas gap stays inert and choice softkey installs the reference menu at Render', () => {
  const h = make();
  h.c.actualCanvasChoice({ x: 0, y: 0 });
  h.c.consumeNativeChoicePoint();
  assert.equal(h.renders.length, 0);
  assert.equal(h.session.select.selected, 0);
  assert.equal(h.session.select.confirmed, false);
  h.c.actualCanvasChoice({ x: 210, y: 390 });
  assert.equal(h.openedMenus.length, 0, 'softkey shares the point latch until Render');
  h.c.consumeNativeChoicePoint();
  // S10-01: GMenuFrame_SetElementFunc 0x3af28 installs GMenuFrame_Render for
  // the next tick inside EventMgr_Render 0x39688; gameStep commits the menu
  // state after this tick's retiring choice paint (host tick test pins it).
  assert.equal(h.openedMenus.length, 0, 'the install commits after the Render paint');
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true);
  assert.equal(h.renders.length, 0);
});

test('ROP1 point(120,186) then Down confirms row1 before the actual gameStep VM tick', async () => {
  const root = resolve(import.meta.dirname, '..');
  const modules = await loadDialogueChoiceModules(root);
  const host = extractHostFunctions(source, [...new Set([...HOST_NAMES, ...inputNames])]);
  const h = makeDialogueChoiceHost(host, modules, { opcode: 51, command: [51, 7, 8, 9, 29, 30],
    strings: [{ id: 7, text: '}...반격을!!&' }, { id: 8, text: '팔꿈치로 공격한다' },
      { id: 9, text: '무기로 공격한다' }] });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintOwner: { busy: () => false },
    pointInRowInclusive, runAction: (_label, action) => action(1) });
  h.paint();
  const owner = c.choiceOwner, body = h.session.dialogue;
  assert.equal(pointInRowInclusive(120, 186, owner.controller.snapshot().rows[1]), true);
  let commits = 0;
  const confirm = h.session.beginSelectConfirm.bind(h.session);
  h.session.beginSelectConfirm = (...args) => { commits++; return confirm(...args); };
  const beforeTick = [];
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    beforeTick.push({ selected: h.session.select.selected, confirmed: h.session.select.confirmed,
      index: h.session.select.confirmedIndex, phase: owner.controller.snapshot().phase,
      proceed: owner.textboxProceed?.textbox === body });
    return tick(...args);
  };
  c.queueNativeChoicePoint(120, 186);
  assert.equal(h.session.select.selected, 0);
  assert.equal(c.handleChoiceKey('down'), true);
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.paints.length, 1, 'point and Down retain the prior complete paint');
  h.step();
  assert.deepEqual(beforeTick, [{ selected: 1, confirmed: true, index: 1, phase: 8, proceed: true }]);
  assert.equal(owner.pendingPoint, null);
  assert.equal(commits, 1);
  assert.equal(h.paints.length, 2, 'only the ordinary gameStep paint runs');
  c.consumeNativeChoicePoint();
  assert.equal(commits, 1, 'the stored touch is single use');
});

// Approved ROP1-B20 (S06-07): queueNativeChoicePoint keeps pending X>=0.
// A negative stored X is still replaceable.
test('Approved ROP1-B20 (S06-07): pending X=0 is kept and a negative point is still replaced', () => {
  const h = make();
  h.c.actualCanvasChoice({ x: 0, y: 0 });
  h.c.actualCanvasChoice({ x: 120, y: 186 });
  h.tap(0);
  h.c.queueNativeChoicePoint(NaN, 186);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 0);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 0);
  assert.equal(h.session.select.selected, 0);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 0, 'the locked X=0 point is not the later row');
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.renders.length, 0);
  h.c.choiceOwner.pendingPoint = { x: -1, y: 0 };
  h.c.queueNativeChoicePoint(120, 186);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 186);
});

test('ROP1 queued DOM row uses the same delayed touch and rejects a stale mounted id', () => {
  const h = make(), id = h.session.select.id;
  h.c.queueNativeChoiceRow(1, 'stale-id');
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  h.c.queueNativeChoiceRow(1, id);
  assert.equal(h.session.select.selected, 0);
  assert.equal(h.c.handleChoiceKey('down'), true);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 1);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   stores the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port: mountNativeChoiceLayer delivers physical DOWN coordinates (e.g. 120, 175) to queueNativeChoicePoint,
//   not row center on click; leading boundary miss (120, 175) keeps row 0 selected while (120, 176) selects row 1.
test('S22-01: immediate choice-row DOWN delivers actual projected point; leading boundary y175 misses row 1 while y176 selects', () => {
  const h = make();
  const id = h.session.select.id;
  // Row 1 box is (32, 176, 176, 20).
  // A projected touch at (120, 175) lands just above row 1.
  h.c.queueNativeChoicePoint(120, 175);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 175);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 0, 'y175 misses row 1 and does not change selection');
  assert.equal(h.controller.snapshot().selection, 0);
  assert.equal(h.c.choiceOwner.pendingPoint, null);

  // An admitted DOWN at the inclusive top edge (120, 176) hits row 1 and selects it.
  h.c.queueNativeChoicePoint(120, 176);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 176);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 1, 'y176 hits row 1 and updates selection');
  assert.equal(h.controller.snapshot().selection, 1);
  assert.equal(h.controller.snapshot().phase, 9, 'selection does not pre-confirm');

  // Detail-0 click (keyboard/accessibility) preserves row activation semantic via queueNativeChoiceRow
  h.c.queueNativeChoiceRow(1, id);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120, 'row center substitution is preserved for detail-0');
  assert.equal(h.c.choiceOwner.pendingPoint.y, 186);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 1, 'selected row confirms');
  assert.equal(h.controller.snapshot().phase, 8);
});

test('ROP1 actual menu commit clears pending row touch before reference-menu return', () => {
  const h = make();
  h.tap(0);
  assert.ok(h.c.choiceOwner.pendingPoint);
  assert.equal(h.c.commitNativeMenuOpen(1, true, false), true);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.openedMenus.length, 1);
  assert.equal(h.openedMenus[0][1].choiceRef, true);
  h.c.menuOpen = false;
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmed, false, 'return cannot replay the old selected-row touch');
  assert.equal(h.controller.snapshot().phase, 9);
  assert.equal(h.renders.length, 0);
});

test('ROP1 queued touch cannot mutate a stale owner, replaced session or closed choice', () => {
  for (const stale of ['session', 'id', 'replaced-session', 'replaced-owner', 'detached', 'closed']) {
    const h = make(), owner = h.c.choiceOwner;
    h.tap(0);
    if (stale === 'session') owner.session = {};
    else if (stale === 'id') owner.id = 'stale-id';
    else if (stale === 'replaced-session') h.c.session = make().session;
    else if (stale === 'replaced-owner') h.c.choiceOwner = { ...owner, pendingPoint: null };
    else if (stale === 'detached') owner.controller.teardown();
    else {
      owner.controller.handleKey('Enter');
      for (let phase = 8; phase >= 0; phase--) owner.controller.onPaintSuccess();
    }
    h.c.consumeNativeChoicePoint();
    assert.equal(h.session.select.confirmed, false, stale);
    assert.equal(h.c.session.select.confirmed, false, `${stale} current session`);
    assert.deepEqual(h.session.drainEffects(), [], stale);
    assert.equal(h.renders.length, 0, stale);
  }
});

test('ROP1 busy paint retains touch until service and temporary owners drop it without acting', () => {
  const busy = make();
  busy.tap(0);
  busy.c.paintBusy = true;
  busy.c.consumeNativeChoicePoint();
  assert.ok(busy.c.choiceOwner.pendingPoint);
  assert.equal(busy.session.select.confirmed, false);
  busy.c.paintBusy = false;
  busy.c.consumeNativeChoicePoint();
  assert.equal(busy.session.select.confirmedIndex, 0);
  assert.equal(busy.renders.length, 0);
  for (const temporary of ['menu', 'pause', 'mini', 'minimap']) {
    const h = make();
    h.tap(0);
    if (temporary === 'menu') h.c.menuOpen = true;
    else if (temporary === 'pause') h.c.paused = true;
    else if (temporary === 'mini') h.c.mg = {};
    else h.c.minimapController.isOpen = () => true;
    h.c.consumeNativeChoicePoint();
    assert.equal(h.c.choiceOwner.pendingPoint, null, temporary);
    assert.equal(h.session.select.confirmed, false, temporary);
    assert.equal(h.renders.length, 0, temporary);
  }
});

test('other-pack shared-host canaries retain their existing immediate redraw', () => {
  for (const pack of [2, 3, 4]) {
    const key = make(pack);
    key.c.handleChoiceKey('down');
    assert.equal(key.renders.length, 1, `pack${pack} key selection redraw`);
    key.c.handleChoiceKey('confirm');
    assert.equal(key.renders.length, 2, `pack${pack} confirm redraw`);
    const row = make(pack);
    row.c.choiceSelectRow(1, row.session.select.id);
    assert.equal(row.renders.length, 1, `pack${pack} row selection redraw`);
    const pointer = make(pack);
    pointer.tap(1);
    assert.equal(pointer.renders.length, 1, `pack${pack} canvas selection redraw`);
    pointer.tap(1);
    assert.equal(pointer.renders.length, 2, `pack${pack} canvas confirmation redraw`);
  }
});

test('queued ROP1 confirmation retains same-owner validation without repainting', () => {
  const h = make();
  h.c.paintBusy = true;
  h.c.choiceConfirmRow(0, h.session.select.id);
  assert.equal(h.c.pendingActions.length, 1);
  assert.equal(h.session.select.confirmed, false);
  h.c.paintBusy = false;
  h.c.pendingActions.shift().thunk();
  assert.equal(h.session.select.confirmed, true);
  assert.equal(h.renders.length, 0);
  const stale = make();
  stale.c.paintBusy = true;
  stale.c.choiceConfirmRow(0, stale.session.select.id);
  stale.c.choiceOwner = { ...stale.c.choiceOwner };
  stale.c.paintBusy = false;
  stale.c.pendingActions.shift().thunk();
  assert.equal(stale.session.select.confirmed, false);
  assert.equal(stale.renders.length, 0);
});

test('pinned APK text-frame softkey is MENU only while the select phase is positive', () => {
  const n = readReviewedNative(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url)));
  const word = address => n.read(address, 4).readUInt32LE();
  const branch = address => {
    const w = word(address);
    assert.equal((w >>> 25) & 7, 5);
    return address + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(branch(0x36f14), 0x35534, 'drawTextFrame queries isSelectPopup, not opcode/wait alone');
  assert.equal(word(0x35544), 0xe1d231dc, 'signed popup type');
  assert.equal(word(0x35548), 0xe3530003, 'select type3');
  assert.equal(word(0x35554), 0xe1d201de, 'signed phase byte');
  assert.equal(word(0x35558), 0xe3500000, 'compare phase with zero');
  assert.equal(word(0x3555c), 0xd3a00000, 'phase<=0 returns false');
  assert.equal(word(0x35560), 0xc3a00001, 'phase>0 returns true');
  assert.equal(word(0x36f18), 0xe3500000, 'test predicate result');
  assert.equal(word(0x36f1c) >>> 28, 0, 'false branch is EQ');
  assert.equal(branch(0x36f1c), 0x36f7c);
  assert.equal(branch(0x36f2c), 0x3cac4, 'positive phase -> MENU right backing');
  assert.equal(branch(0x36f7c), 0x3c9b4, 'phase0 -> original SKIP raster');
});

async function makeCloseHud(pack = 1, opcode = 51) {
  const root = resolve(import.meta.dirname, '..');
  const modules = await loadDialogueChoiceModules(root);
  const host = extractHostFunctions(source, [...new Set([...HOST_NAMES, ...inputNames])]);
  const h = makeDialogueChoiceHost(host, modules, { opcode, text: 'Still visible&' });
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  Object.assign(h.ctx, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  h.paint();
  const owner = h.ctx.choiceOwner;
  owner.controller.handleKey('Enter');
  h.session.beginSelectConfirm(0, owner.id);
  const scene = () => h.ctx.buildSceneState(h.session.snapshot());
  const toZero = () => {
    for (let phase = 8; phase >= 1; phase--) {
      assert.equal(owner.controller.snapshot().phase, phase);
      assert.equal(scene().hud.textRight, 'menu', `phase${phase} keeps MENU`);
      owner.controller.onPaintSuccess(); // explicit component receipt, not APK/frame execution
    }
    assert.equal(owner.controller.snapshot().phase, 0);
  };
  return { ...h, owner, scene, toZero };
}

test('actual ROP1 close-frame scene switches MENU to SKIP before VM select retirement', async () => {
  for (const opcode of [50, 51]) {
    const h = await makeCloseHud(1, opcode);
    h.toZero();
    const before = JSON.stringify(h.session.snapshot());
    const scene = h.scene();
    assert.equal(scene.hud.textRight, 'skip', 'row24365 phase0 uses isSelectPopup=false');
    assert.notEqual(scene.text, null, 'the retained framed body still paints');
    assert.equal(JSON.stringify(h.session.snapshot()), before, 'HUD planning must not retire or rewrite the VM');
    assert.equal(h.session.wait, 'select');
  }
});

test('close-frame HUD keeps retired/centered body labels absent', async () => {
  const h = await makeCloseHud();
  h.toZero();
  const snap = h.session.snapshot();
  for (const mode of [2, 3]) {
    const scene = h.ctx.buildSceneState({ ...snap, dialogue: { ...snap.dialogue, mode } });
    assert.equal(scene.hud?.textRight ?? null, null, `mode${mode} never gains SKIP`);
  }
  h.ctx.pagesCache.textbox = h.session.dialogue;
  h.ctx.pagesCache.nativeTextboxRetired = true;
  const retired = h.scene();
  assert.equal(retired.hud?.textRight ?? null, null);
  assert.equal(retired.text, null);
});

test('phase0 HUD override is exclusive to the matching ROP1 owner', async () => {
  for (const pack of [2, 3]) {
    const h = await makeCloseHud(pack);
    h.toZero();
    assert.equal(h.scene().hud.textRight, 'menu', `pack${pack} existing shared-host behavior`);
  }
  for (const stale of ['session', 'id', 'detached', 'closed']) {
    const h = await makeCloseHud();
    h.toZero();
    if (stale === 'session') h.ctx.choiceOwner.session = {};
    else if (stale === 'id') h.ctx.choiceOwner.id = 'stale-id';
    else if (stale === 'detached') h.owner.controller.teardown();
    else h.owner.controller.onPaintSuccess();
    assert.equal(h.scene().hud.textRight, 'menu', 'a stale owner cannot override the live HUD');
  }
});

function loadChoiceResumeDue() {
  const picked = extractHostFunctions(source, ['choiceResumeDue']);
  const c = {};
  vm.createContext(c);
  vm.runInContext(picked.source, c);
  assert.equal(typeof c.choiceResumeDue, 'function');
  return c.choiceResumeDue;
}

test('ROP1 paint receipts never resume; other packs retain their close receipt', () => {
  // EventMgr_Render 0x396a8 ticks BEFORE drawSelect 0x39720. At the
  // phase1 paint tickMovie 0x37d44 still waits; 0x35bf4 stores phase0
  // afterwards. Only the following scheduled event tick may resume.
  const due = loadChoiceResumeDue();
  const id = 'c1';
  assert.equal(due({ effect: 'close', id, phase: 0 }, 0, id, 1), false);
  assert.equal(due({ effect: 'close', id, phase: 0 }, 0, id, 2), true);
  assert.equal(due({ effect: 'painted', id, phase: 0 }, 1, id, 1), false);
  assert.equal(due({ effect: 'painted', id, phase: 0 }, 1, id, 2), false);
  assert.equal(due({ effect: 'painted', id, phase: 1 }, 2, id, 1), false);
  assert.equal(due({ effect: 'painted', id, phase: 9 }, 9, id, 1), false);
  assert.equal(due({ effect: 'detached', id, phase: 1 }, 1, id, 1), false);
  assert.equal(due({ effect: 'none', id, phase: 0 }, 0, id, 1), false);
  assert.equal(due(null, 1, id, 1), false);
  assert.equal(due({ effect: 'close', id: 'other', phase: 0 }, 0, id, 1), false);
  // Wiring: the paint path consults the helper for the post-paint resume.
  assert.ok(source.includes('choiceResumeDue(tick, choicePhaseAtPaint, choiceOwnerAtPaint.id'));
});

test('ROP1 eighth confirmation paint retains the choice for the next event tick', () => {
  const h = make(1, 51), id = h.session.select.id;
  const due = loadChoiceResumeDue();
  assert.equal(h.c.handleChoiceKey('confirm'), true);
  assert.equal(h.controller.snapshot().phase, 8);
  let lastTick = null;
  for (let phase = 8; phase >= 1; phase--) {
    assert.equal(h.controller.snapshot().phase, phase);
    const plan = buildNativeChoicePlan(h.controller.snapshot());
    assert.equal(plan.close ?? false, false, `phase-${phase} still paints rows`);
    assert.ok(plan.rows.length > 0);
    lastTick = h.controller.onPaintSuccess();
    assert.equal(lastTick.effect, 'painted');
    assert.equal(
      due(lastTick, phase, id, 1),
      false,
      `phase-${phase} paint cannot execute the continuation`,
    );
    assert.equal(h.session.wait, 'select', `still selecting after phase-${phase} paint`);
  }
  // The VM still owns this choice between frames8 and9. Explicitly invoke
  // the next tick's VM seam here; the complete scheduled host/render path
  // is exercised in rop1-s10-choice-continuation.test.js.
  assert.equal(h.controller.snapshot().phase, 0);
  assert.equal(lastTick.drawn, 1);
  assert.equal(h.session.select.id, id);
  h.session.finishSelectResume(id);
  const fresh = h.session.snapshot();
  assert.notEqual(fresh.wait, 'select');
  assert.equal(fresh.select, null);
  const close = buildNativeChoicePlan(h.controller.snapshot());
  assert.equal(close.close, true);
  assert.deepEqual(close.rows, []);
});
