// Actual host functions + VM + presenter/terminal controller over explicit
// synthetic DOM and byte-array canvas doubles. These tests certify ordering
// and lossless transfer of supplied bytes, not native or Android pixel parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession, GameHaltError } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { presentMini, restoreMini } from '../src/minigames/present.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan } from '../src/render/native-gameover.js';
import { loadSprites } from '../src/resources/sprites.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));
const noop = () => {};

class Node {
  constructor() { this.children = []; this.parentNode = null; this.hidden = false; this.style = {}; }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() { const siblings = this.parentNode?.children ?? []; return siblings[siblings.indexOf(this) + 1] ?? null; }
  append(child) { this.insertBefore(child, null); }
  insertBefore(child, before) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    const index = this.children.indexOf(before);
    this.children.splice(index < 0 ? this.children.length : index, 0, child);
  }
  removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; }
}

function surface(value, log, name) {
  const canvas = new Node();
  canvas.width = 240; canvas.height = 400;
  const bytes = new Uint8ClampedArray(240 * 400 * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof value === 'function' ? value(i) : value;
  const ctx = {
    canvas, globalAlpha: 0.25,
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
      log.push(`${name}:read`); return { width: 240, height: 400, data: new Uint8ClampedArray(bytes) };
    },
    putImageData(data, x, y) {
      assert.deepEqual([x, y, data.width, data.height], [0, 0, 240, 400]);
      log.push(`${name}:copy`); bytes.set(data.data);
    },
  };
  canvas.getContext = kind => { assert.equal(kind, '2d'); return ctx; };
  return { canvas, ctx, bytes };
}

function core(id) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `160113${id.toString(16).padStart(2, '0')}` }] },
    strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects();
  for (let i = 0; session.wait !== 'minigame' && i < 4; i++) { session.tick(); session.drainEffects(); }
  assert.equal(session.wait, 'minigame');
  return session;
}

function make({ id = 0, appSource = source, publish = true } = {}) {
  const log = [], errors = [], session = core(id), miniSession = new MiniGameSession({ id });
  const main = surface(165, log, 'main'), mini = surface(i => (i * 13 + 7) & 255, log, 'mini');
  const frameWrap = new Node(), panels = new Node(), miniPanel = new Node();
  frameWrap.append(main.canvas); panels.append(miniPanel); miniPanel.append(mini.canvas);
  const strip = { width: 107, height: 11 };
  let now = 1000, releaseAssets;
  const readyAssets = new Promise(resolve => { releaseAssets = resolve; });
  const c = vm.createContext({ session, request: 1, lastSnap: session.snapshot(), screen: 'game', halt: false,
    paused: false, mg: null, miniLoaderOwner: null, pendingRoomTimerResume: null,
    canvas: main.canvas, renderer: { ctx: main.ctx, invalidate: () => log.push('renderer:invalidate'), present: noop },
    native565RasterCanvas: canvas => canvas,
    frameWrap, panelsEl: panels, panelMinigame: miniPanel, restoreMini, presentMini,
    gate: { isCurrent: token => token === c.request }, Date: { now: () => now }, performance: { now: () => now },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 1 }, timerExpired: false,
    minigameTimerStrip: () => strip, timerRemainingMs: () => c.timerRun.remainingMs,
    lastPanelSig: null, paintOwner: { busy: () => false }, renderGame: () => log.push('room:render'),
    pauseWithBoundary: error => errors.push(error), notify: noop, INSPECT: false,
    GameHaltError, terminalGo: null, terminalCredits: null, terminalSessionToken: 1,
    terminalOccurrence: 0, terminalNoteSessionRef: noop, createNativeGameOver, gameOverPlan,
    resolveGameOverAssets: () => readyAssets, sprites, gameTickMs: 55,
    paintGameOverPlan: noop, createTerminalReceipt: value => value,
    pushTerminalReceipt: () => log.push('terminal:receipt'),
    stageAndCommitTerminalPlan: (_renderer, _assets, _plan, _paint, current) => {
      if (!current()) return 'stale';
      log.push('terminal:paint'); main.bytes.fill(68); return 'painted';
    },
    syncChrome: () => { log.push('chrome:sync'); if (c.lastSnap.wait === 'gameover') c.ensureGameOverOwner(); },
    audioOwner: { markRoomTransition: noop }, pendingScriptBgm: null, armedUseSlot: null,
    armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    placedSprites: { reset: noop }, lastPlacedMapId: null,
    GAME_PACK: { id: 1 }, gameFrame: 0, retainedNativePlaytimePaused: false,
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint', 'handleMiniTimerPaint',
    'onMiniExit', 'destroyMinigame', 'stopTimer', 'processEffects', 'consumeEntryEffects',
    'ensureGameOverOwner', 'destroyTerminalGo', 'destroyTerminalCredits',
    'stepGameOverOwner', 'nextTickAnchor',
  ]).source, c);
  const owner = { sessionRef: session, token: 1, miniSession, id,
    mounted: false, pending: null, consumed: false, timer: c.timerRun };
  const mounted = { session: miniSession, controller: { destroyed: false, active: true,
    setActive(value) { this.active = value; } }, destroy() {
    log.push('mini:destroy'); mounted.controller.destroyed = true;
    // Buffer compare: a failed deepEqual would diff 384 KB of bytes and exhaust memory.
    assert.ok(Buffer.from(main.bytes).equals(Buffer.from(mini.bytes)), 'complete mini bytes must precede restoring/destroying presentation');
    miniPanel.children.length = 0;
  } };
  const mg = { view: mounted, controller: mounted.controller, session: miniSession,
    id, miniPaused: true, timerPaintOwner: owner, presentation: null };
  function publishOwner() {
    c.mg = mg;
    mg.presentation = presentMini({ frameWrap, gameCanvas: main.canvas, panels, miniPanel });
    owner.mounted = true;
  }
  if (publish) publishOwner();
  const resolveMinigame = session.resolveMinigame.bind(session);
  session.resolveMinigame = result => { log.push(`core:${result.outcome}`); return resolveMinigame(result); };
  const receipt = () => ({ session: miniSession, snapshot: miniSession.snapshot(),
    remainingMs: 0, strip, stripReady: true, canvas: mini.canvas });
  return { c, owner, mounted, mg, session, miniSession, main, mini, log, errors, strip, receipt, publishOwner,
    setTime: value => { now = value; },
    releaseAssets: () => releaseAssets({ rem0: Array(8).fill(strip), rec0: Array(8).fill(strip) }) };
}

for (let id = 0; id <= 6; id++) test(`mini${id} timer tail preserves every supplied RGBA byte before teardown and GameOver0`, () => {
  const h = make({ id });
  assert.equal(h.c.handleMiniTimerPaint(h.owner, h.receipt()), true);
  assert.equal(h.session.snapshot().wait, 'gameover');
  assert.equal(h.session.snapshot().pendingRequest.id, 0);
  assert.equal(h.c.mg, null);
  assert.equal(h.main.canvas.hidden, false);
  assert.deepEqual(h.main.bytes, h.mini.bytes);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.minutes, 0);
  assert.equal(h.c.timerRun.remainingMs, 0);
  assert.equal(h.session.game.timer.running, false);
  assert.equal(h.owner.consumed, true);
  assert.ok(h.log.indexOf('renderer:invalidate') < h.log.indexOf('main:copy'));
  assert.ok(h.log.indexOf('main:copy') < h.log.indexOf('mini:destroy'));
  assert.equal(h.log.filter(x => x === 'core:timeout').length, 1);
  assert.equal(h.log.includes('room:render'), false);
  assert.equal(h.log.includes('terminal:paint'), false, 'same stack reserves only, no terminal rendering');
  assert.deepEqual(h.errors, []);
});

test('first paint can be buffered before mount publication then consumed without repainting', () => {
  const h = make({ publish: false });
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.log.includes('main:copy'), false);
  assert.ok(h.owner.pending);
  h.publishOwner();
  assert.equal(h.c.consumeMiniTimerPaint(h.owner), true);
  assert.equal(h.session.wait, 'gameover');
  assert.deepEqual(h.main.bytes, h.mini.bytes);
  assert.equal(h.log.filter(x => x === 'main:copy').length, 1);
  assert.equal(h.log.filter(x => x === 'core:timeout').length, 1);
});

test('duplicate timer receipt cannot copy, resolve or destroy twice', () => {
  const h = make(); const receipt = h.receipt();
  h.c.handleMiniTimerPaint(h.owner, receipt);
  const log = [...h.log];
  h.c.handleMiniTimerPaint(h.owner, receipt); h.c.consumeMiniTimerPaint(h.owner);
  assert.deepEqual(h.log, log);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['core session', h => { h.c.session = core(0); }],
  ['equal-valued timer object', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['same-id mini occurrence', h => { h.c.mg = { ...h.mg, timerPaintOwner: { ...h.owner } }; }],
  ['pending mini identity', h => { h.session.pendingRequest = { type: 'minigame', id: 1 }; }],
]) test(`stale ${name} receipt has zero canvas/core/presenter writes`, () => {
  const h = make(); replace(h);
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.log.length, 0);
});

for (const [name, change] of [
  ['never-started timer', h => { h.c.timerRun.minutes = 0; }],
  ['positive paused remainder', (_h, r) => { r.remainingMs = 1; }],
  ['missing decoded image', (_h, r) => { r.strip = null; }],
  ['no successful paint', (_h, r) => { r.stripReady = false; }],
  ['wrong painted mini session', (_h, r) => { r.session = new MiniGameSession({ id: 0 }); }],
]) test(`${name} cannot produce a native timer expiry`, () => {
  const h = make(); const r = h.receipt(); change(h, r);
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.log.length, 0);
});

test('a buffered first-paint receipt cannot migrate to a replacement request before publication', () => {
  const h = make({ publish: false });
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  h.c.request = 2; h.publishOwner();
  h.c.consumeMiniTimerPaint(h.owner);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.equal(h.log.length, 0);
});

for (const [name, breakCopy] of [
  ['missing painted canvas', (_h, r) => { r.canvas = null; }],
  ['wrong source dimensions', h => { h.mini.canvas.width = 239; }],
  ['wrong destination dimensions', h => { h.main.canvas.height = 399; }],
  ['readback failure', h => { h.mini.ctx.getImageData = () => { throw new Error('readback test'); }; }],
  ['write failure', h => { h.main.ctx.putImageData = () => { throw new Error('write test'); }; }],
]) test(`${name} cannot tear down the still-visible mini or fabricate a terminal result`, () => {
  const h = make(); const r = h.receipt(); breakCopy(h, r);
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.ok(h.main.bytes.every(value => value === 165));
  assert.equal(h.log.includes('core:timeout'), false);
  assert.equal(h.log.includes('mini:destroy'), false);
  assert.equal(h.owner.failed, true);
  assert.equal(h.mounted.controller.active, false);
  assert.equal(h.errors.length, 1);
});

test('teardown reentrancy cannot consume the same pending timeout again', () => {
  const h = make(); const r = h.receipt();
  const destroy = h.mounted.destroy;
  h.mounted.destroy = () => {
    h.c.handleMiniTimerPaint(h.owner, r);
    h.c.consumeMiniTimerPaint(h.owner);
    destroy();
  };
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.log.filter(value => value === 'core:timeout').length, 1);
  assert.equal(h.log.filter(value => value === 'mini:destroy').length, 1);
  assert.equal(h.log.filter(value => value === 'main:copy').length, 1);
});

test('host TimerOff precedes the typed core timeout resolver', () => {
  const h = make(), resolveMinigame = h.session.resolveMinigame.bind(h.session);
  h.session.resolveMinigame = result => {
    assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
    return resolveMinigame(result);
  };
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover');
});

for (const pack of [2, 3, 4]) test(`Pack${pack} cannot enter the Pack1 timer-paint handoff`, () => {
  const h = make(); h.session.gamePack = { ...h.session.gamePack, id: pack };
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.log.length, 0);
});

test('unready terminal preflight retains mini bytes, then existing terminal paint can replace them', async () => {
  const h = make(); h.c.handleMiniTimerPaint(h.owner, h.receipt());
  const owner = h.c.ensureGameOverOwner();
  assert.ok(owner); assert.equal(owner.ready, false);
  h.c.stepGameOverOwner(2000);
  assert.deepEqual(h.main.bytes, h.mini.bytes); assert.equal(owner.paintSerial, 0);
  h.releaseAssets(); assert.equal(await owner.preflight, 'ready');
  h.c.stepGameOverOwner(2055);
  assert.equal(owner.paintSerial, 1);
  assert.equal(h.log.filter(x => x === 'terminal:paint').length, 1);
  assert.ok(h.main.bytes.every(value => value === 68));
});

test('negative control omitting the pixel copy exposes old room bytes despite logical timeout success', () => {
  const needle = '  dst.putImageData(pixels, 0, 0);';
  assert.equal(source.split(needle).length, 2);
  const h = make({ appSource: source.replace(needle, '  // negative control: omit the copy') });
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover');
  assert.equal(h.main.canvas.hidden, false);
  assert.ok(h.main.bytes.every(value => value === 165), 'the old room is exposed by this mutation');
  assert.equal(h.main.bytes.every((value, index) => value === h.mini.bytes[index]), false,
    'logical GameOver alone cannot satisfy the surface-preservation assertion');
});

test('negative control omitting timer identity allows a stale receipt to retire a replacement clock', () => {
  const needle = "session?.gamePack?.id !== 1 || owner.timer !== timerRun || ";
  assert.equal(source.split(needle).length, 2);
  const h = make({ appSource: source.replace(needle, "session?.gamePack?.id !== 1 || ") });
  h.c.timerRun = { ...h.c.timerRun };
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover', 'the mutation violates the zero-exit stale-clock contract');
  assert.equal(h.log.filter(value => value === 'core:timeout').length, 1);
});
