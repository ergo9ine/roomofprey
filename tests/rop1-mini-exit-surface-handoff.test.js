// Actual host functions + actual VM over byte-array canvas/DOM doubles.
// Certifies full-byte transfer and Process ownership, not Android pixel parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession, GameHaltError, MINIGAME_SUCCESS_FLAGS } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { native565RasterCanvas } from '../src/render/native-presentation.js';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
function canvas(value, log, name) {
  const bytes = new Uint8ClampedArray(240 * 400 * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof value === 'function' ? value(i) : value;
  const node = { width: 240, height: 400, hidden: name === 'main' };
  const ctx = {
    globalAlpha: 0.125,
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
      log.push(`${name}:read`);
      return { width: w, height: h, data: new Uint8ClampedArray(bytes) };
    },
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0]); log.push(`${name}:copy`); bytes.set(image.data);
    },
  };
  node.getContext = type => { assert.equal(type, '2d'); return ctx; };
  return { node, ctx, bytes };
}
function core(id, pack) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '370501' }, { id: 1, hex: `13${id.toString(16).padStart(2, '0')}370601` }] },
    strings: { entries: [] } };
  const s = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(105); assert.equal(s.inspect(1), true); s.tick(); if (pack === 1) s.tick();
  assert.equal(s.wait, 'minigame'); setSwitchEvent(s.game, 5, 0); s.drainEffects();
  return s;
}
function make({ id = 6, pack = 1, frame = 16, appSource = source } = {}) {
  const log = [], errors = [], s = core(id, pack), main = canvas(165, log, 'main');
  const mini = canvas(i => (i * 17 + 31) & 255, log, 'mini'), miniSession = { id };
  const controller = { nativeKeyRender: [0, 2, 3, 4, 5, 6].includes(id) && pack === 1,
    nativeDryerInput: id === 1 && pack === 1, active: true,
    setActive(active) { this.active = active; } };
  const owner = { sessionRef: s, token: 1, miniSession, id, mounted: true, consumed: false, failed: false };
  const mounted = { controller, currentCanvas: () => mini.node, destroy() {
    log.push('mini:destroy');
    if (pack === 1) assert.deepEqual(main.bytes, mini.bytes, 'copy must precede mini teardown');
  } };
  const mg = { id, session: miniSession, controller, view: mounted, timerPaintOwner: owner, presentation: {} };
  let time = 1000;
  const c = vm.createContext({ session: s, request: 1, mg, miniLoaderOwner: null, canvas: main.node,
    lastSnap: s.snapshot(), gameFrame: frame, pageIndex: 3, revealShown: 7, lastDialogueKey: 'retained',
    gate: { isCurrent: token => token === c.request },
    renderer: { ctx: main.ctx, present: noop, invalidate: () => log.push('renderer:invalidate') },
    native565RasterCanvas,
    panelMinigame: { hidden: false }, frameWrap: {}, panelsEl: {},
    restoreMini: () => { log.push('mini:restore'); main.node.hidden = false; },
    timerRun: { running: true, minutes: 1, endsAt: 6000, remainingMs: 5000 }, timerExpired: false,
    Date: { now: () => time }, pendingRoomTimerResume: null, pendingNativeMenuOpen: null,
    // Audio is out of scope here: muted keeps the real serviceNativeMapBgm a no-op.
    GAME_PACK: { id: 1 }, muted: true, bgmEnabled: true, menuRepaintWanted: null, quickSaveState: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null, nativeCursorOwner: null,
    pauseWithBoundary: error => errors.push(error), syncChrome: () => log.push('chrome:sync'),
    lastPanelSig: null, paintOwner: { busy: () => false }, audioOwner: { markRoomTransition: () => log.push('room:audio') },
    pendingScriptBgm: null, ensureTrack: noop, trackKeyFor: () => null,
    placedSprites: { reset: () => log.push('placed:reset') }, portraits: { reset: () => log.push('portraits:reset') },
    lastPlacedMapId: null, armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    screen: 'game', appHidden: false, paused: false, halt: false, secondary: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle, GameHaltError, syncPlacedBank: noop, lastMapId: 105, dialogueKeyOf: () => null,
    notify: noop, wrapHalt: error => error, renderGame: () => { log.push(`room:render:${c.gameFrame}`); main.bytes.fill(42); },
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'miniExitDeliveryIsCurrent', 'retainMiniExitSurface', 'onMiniExit', 'destroyMinigame',
    'pauseTimer', 'stopTimer', 'resumeTimer', 'shouldResumeTimer', 'processEffects', 'consumeEntryEffects', 'gameStep',
    'pendingQuickSaveIsCurrent', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'nativeMapBgmKey', 'serviceNativeMapBgm',
  ]).source, c);
  const enterMap = s.enterMap.bind(s), resolveMini = s.resolveMinigame.bind(s);
  s.enterMap = mapId => { log.push('core:entry'); return enterMap(mapId); };
  s.resolveMinigame = packet => { log.push(`core:resolve:${packet.outcome}`); return resolveMini(packet); };
  const receipt = () => ({ kind: 'native-key-render-exit', controller, session: miniSession, canvas: mini.node });
  return { c, s, mg, owner, main, mini, controller, log, errors, receipt,
    delivery: () => ({ owner, receipt: controller.nativeKeyRender || controller.nativeDryerInput ? receipt() : null }),
    nextProcess: () => { time += 55; c.gameStep(c.request); } };
}

for (let id = 0; id <= 6; id++) for (const outcome of ['success', 'failure', 'return']) {
  test(`mini${id} ${outcome}: actual last surface and phase held until next real loader7 Process`, () => {
    const h = make({ id, frame: outcome === 'success' ? 16 : 4 });
    const phase = h.c.gameFrame;
    h.c.onMiniExit({ id, outcome }, null, h.delivery());
    assert.equal(h.s.wait, 'loader'); assert.equal(h.c.lastSnap.wait, 'loader');
    assert.deepEqual(plain(h.s.pendingLoader), { kind: 7, reason: 'minigame-exit', originMapId: 105, targetMapId: 105 });
    assert.equal(h.c.gameFrame, phase); assert.equal(h.c.pageIndex, 3); assert.equal(h.c.revealShown, 7);
    assert.equal(h.c.lastDialogueKey, 'retained'); assert.equal(h.c.mg, null);
    assert.deepEqual(h.main.bytes, h.mini.bytes); assert.equal(h.main.node.hidden, false);
    assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 5000);
    assert.equal(getSwitchEvent(h.s.game, 5), 0); assert.equal(getSwitchEvent(h.s.game, 6), 0);
    assert.equal(getSwitchEvent(h.s.game, MINIGAME_SUCCESS_FLAGS[id]), outcome === 'success' ? 1 : 0);
    assert.equal(h.log.includes('core:entry'), false); assert.equal(h.log.some(x => x.startsWith('room:render')), false);
    assert.equal(h.log.includes('portraits:reset'), false); assert.equal(h.log.includes('placed:reset'), false);
    assert.ok(h.log.indexOf('renderer:invalidate') < h.log.indexOf('main:copy'));
    assert.ok(h.log.indexOf('main:copy') < h.log.indexOf('mini:restore'));
    assert.ok(h.log.indexOf('mini:restore') < h.log.indexOf('mini:destroy'));
    h.nextProcess();
    assert.equal(h.s.wait, null); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.gameFrame, 0);
    assert.equal(getSwitchEvent(h.s.game, 5), 1); assert.equal(getSwitchEvent(h.s.game, 6), 0);
    assert.equal(h.log.filter(x => x === 'core:entry').length, 1);
    assert.deepEqual(h.log.filter(x => x.startsWith('room:render')), ['room:render:0']);
    assert.ok(h.main.bytes.every(value => value === 42));
    assert.equal(h.c.timerRun.running, false, 'loader Process is not an extra idle GameFrame_Process');
    h.nextProcess(); assert.equal(h.c.gameFrame, 1);
    assert.equal(h.log.filter(x => x === 'core:entry').length, 1); assert.equal(h.c.timerRun.running, true);
    assert.deepEqual(h.errors, []);
  });
}

test('incidental actual renderGame cannot overwrite held loader surface', async () => {
  const h = make(); h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  vm.runInContext(extractHostFunctions(source, ['renderGame', 'nativeTitleReturnOwnsInput']).source, h.c);
  const log = [...h.log]; await h.c.renderGame(1);
  assert.deepEqual(h.log, log); assert.deepEqual(h.main.bytes, h.mini.bytes);
});

for (const [name, mutate] of [
  ['old request', h => { h.c.request = 2; }],
  ['new same-ID mini owner', h => { h.c.mg = { ...h.mg, timerPaintOwner: { ...h.owner } }; }],
  ['new core session', h => { h.c.session = core(6, 1); }],
  ['different pending ID', h => { h.s.pendingRequest = { type: 'minigame', id: 5 }; }],
  ['unpublished mount', h => { h.owner.mounted = false; }],
]) test(`${name} cannot copy, resolve or destroy current mini`, () => {
  const h = make(); const delivery = h.delivery(); mutate(h);
  h.c.onMiniExit({ id: 6, outcome: 'success' }, null, delivery);
  assert.equal(h.log.length, 0); assert.equal(h.s.wait, 'minigame'); assert.equal(h.c.mg.id, 6);
  assert.ok(h.main.bytes.every(value => value === 165)); assert.deepEqual(h.errors, []);
});

for (const [name, mutate] of [
  ['wrong result ID', packet => { packet.id = 5; }],
  ['wrong outcome', packet => { packet.outcome = 'invented'; }],
]) test(`${name} is rejected before teardown or canvas writes`, () => {
  const h = make(), packet = { id: 6, outcome: 'success' }; mutate(packet);
  h.c.onMiniExit(packet, null, h.delivery());
  assert.equal(h.log.length, 0); assert.equal(h.s.wait, 'minigame'); assert.equal(h.c.mg, h.mg);
  assert.equal(h.errors.length, 1);
});

for (const [name, mutate] of [
  ['wrong controller receipt', (_h, d) => { d.receipt.controller = {}; }],
  ['wrong session receipt', (_h, d) => { d.receipt.session = {}; }],
  ['wrong canvas receipt', (_h, d) => { d.receipt.canvas = {}; }],
  ['wrong receipt kind', (_h, d) => { d.receipt.kind = 'unbound'; }],
  ['missing actual canvas', h => { h.mg.view.currentCanvas = () => null; }],
  ['source dimension', h => { h.mini.node.width = 239; }],
  ['destination dimension', h => { h.main.node.height = 399; }],
  ['read failure', h => { h.mini.ctx.getImageData = () => { throw new Error('read test'); }; }],
  ['write failure', h => { h.main.ctx.putImageData = () => { throw new Error('write test'); }; }],
]) for (const id of [1, 3, 6]) test(`mini${id} ${name} keeps visible mini and does not fabricate loader success`, () => {
  const h = make({ id }), delivery = h.delivery(); mutate(h, delivery);
  const outcome = id === 3 ? 'return' : 'success';
  h.c.onMiniExit({ id, outcome }, null, delivery);
  assert.equal(h.s.wait, 'minigame'); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.mg, h.mg);
  assert.equal(h.main.node.hidden, true); assert.equal(h.owner.failed, true); assert.equal(h.controller.active, false);
  assert.equal(h.log.includes('mini:destroy'), false); assert.equal(h.log.includes(`core:resolve:${outcome}`), false);
  assert.ok(h.main.bytes.every(value => value === 165)); assert.equal(h.errors.length, 1);
});

test('duplicate occurrence delivery cannot resolve or copy twice', () => {
  const h = make(), delivery = h.delivery(); h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, delivery);
  const log = [...h.log]; h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, delivery);
  assert.deepEqual(h.log, log); assert.equal(h.log.filter(x => x === 'main:copy').length, 1);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} immediate exit canary does not copy or reserve Pack1 loader`, () => {
  const h = make({ pack }); h.mg.view.currentCanvas = () => { throw new Error('Pack1-only surface access'); };
  h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  assert.equal(h.s.wait, null); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.gameFrame, 16);
  assert.equal(h.log.filter(x => x === 'core:entry').length, 1);
  assert.equal(h.log.includes('main:copy'), false); assert.ok(h.log.includes('room:render:16'));
  assert.deepEqual(h.errors, []);
});

test('retained timeout uses existing typed GameOver path, not normal loader7 copy', () => {
  const h = make(); h.owner.consumed = true; h.main.bytes.set(h.mini.bytes);
  h.c.onMiniExit({ id: 6, outcome: 'timeout' }, h.owner);
  assert.equal(h.s.wait, 'gameover'); assert.equal(h.s.pendingRequest.id, 0); assert.equal(h.s.pendingLoader, null);
  assert.equal(h.log.includes('main:copy'), false); assert.equal(h.log.includes('core:entry'), false);
  assert.equal(h.log.some(x => x.startsWith('room:render')), false); assert.deepEqual(h.errors, []);
});

test('negative control resetting ACK phase exposes mismatch before real loader Process', () => {
  const needle = "if (effect.kind === 7 && effect.phase === 'retired'\n            && (effect.reason === 'minigame-exit' || effect.reason === 'gameover-retry')) break;";
  assert.equal(source.split(needle).length, 2);
  const h = make({ appSource: source.replace(needle, '/* negative control: reset ACK too early */') });
  h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  assert.equal(h.s.wait, 'loader'); assert.equal(h.c.gameFrame, 0);
  assert.equal(h.log.includes('portraits:reset'), true);
});
