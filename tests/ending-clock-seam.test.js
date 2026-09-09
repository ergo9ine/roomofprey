/** Bounded ending/clock host seam through the actual `processEffects` consumer.
 *
 * Uses the repository established host-seam approach: the real
 * `endingStatusText` + private `isNewCycleGameoverResolve` /
 * `handleGameoverResolveClock` / `processEffects` sources are
 * espree-extracted from `src/app.js` and executed in a vm sandbox with
 * real core/catalog dependencies. No shipped test-only clock mutation API
 * is used (none remains in product source). Inputs are realistic
 * VM-emitted shapes (synth opcode-54 ending unlocks and synth opcode-18
 * typed gameover confirms drained from a real GameSession).
 *
 * All clocks/profiles here are labeled synthetic model fixtures driving the
 * isolated host/core seam; nothing here is claimed as fresh browser
 * progression. The independent actual-Chrome probe (parent owned) covers
 * real DOM confirm, real frames, and the real save envelope; this file
 * covers the same consumer branches at unit scope.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { createProfile } from '../src/game/profile.js';
import { ENDING_MAX_ID } from '../src/game/profile.js';
import { loadCatalogs, getEndingTitle } from '../src/resources/catalogs.js';

const root = new URL('..', import.meta.url);
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

function extractedHostFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  // Product-surface guard: no permanent clock/state mutation hooks for tests.
  assert.ok(!source.includes('__setHostPlaytimeForTest'), 'shipped __setHostPlaytimeForTest must be absent');
  assert.ok(!source.includes('__hostPlaytimeForTest'), 'shipped __hostPlaytimeForTest must be absent');
  assert.ok(!source.includes('export function isNewCycleGameoverResolve'), 'clock predicate must stay private');
  assert.ok(!source.includes('export function handleGameoverResolveClock'), 'clock handler must stay private');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'endingStatusText',
    'isNewCycleGameoverResolve',
    'handleGameoverResolveClock',
    'processEffects',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    } else if (
      node.type === 'ExportNamedDeclaration'
      && node.declaration?.type === 'FunctionDeclaration'
      && names.has(node.declaration.id.name)
    ) {
      parts.push(source.slice(...node.declaration.range));
    }
  }
  assert.equal(parts.length, 4, `expected 4 extracted host functions, got ${parts.length}`);
  const joined = parts.join('\n');
  assert.ok(joined.includes('ENDING_MAX_ID'), 'ending status must use the core packed-bank bound');
  return joined;
}

const functions = extractedHostFunctions();

function sandbox({ playtimeMs = 0, lastPlaytimeTick = 0, request = 7 } = {}) {
  const notices = [];
  const profileCanary = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
  const timerCanary = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  const ctx = {
    // Live host clock owner (module lets in product source).
    playtimeMs,
    lastPlaytimeTick,
    request,
    gate: null,
    catalogs,
    getEndingTitle,
    ENDING_MAX_ID,
    notify: (message) => notices.push(message),
    // Unrelated branches stay stubbed; ending/gameoverResolve never touch them.
    ensureTrack: () => {},
    playEffectSound: () => {},
    startTimer: () => {},
    stopTimer: () => {},
    profile: { ...profileCanary, options: [...profileCanary.options], endings: [...profileCanary.endings] },
    session: null,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    mergeProfile: (value) => value,
    loadProfile: () => profileCanary,
    storeProfile: () => {},
    maps: new Map(),
    lastSnap: null,
    lastPanelSig: null,
    placedSprites: { reset: () => {} },
    lastPlacedMapId: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    timerExpired: false,
    timerRun: { ...timerCanary },
    mapTitleText: () => null,
    pendingScriptBgm: null,
  };
  ctx.gate = { isCurrent: (token) => token === ctx.request };
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    notices,
    profileCanary,
    timerCanary,
    run: (effects, token = ctx.request) => {
      ctx.noticesCountBefore = notices.length;
      vm.runInContext(`processEffects(${JSON.stringify(effects)}, ${JSON.stringify(token)})`, ctx);
    },
    runRaw: (code) => vm.runInContext(code, ctx),
  };
}

// ---- Realistic VM effect factories (actual confirm path, synth maps) ----
function synthSession(funcs, { profile = null } = {}) {
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 105, imageId: 0, doors: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    ...(profile ? { profile } : {}),
  });
  return session;
}

function driveUntil(session, predicate, limit = 5000) {
  let n = 0;
  for (;;) {
    const snap = session.snapshot();
    if (predicate(snap)) return snap;
    if (snap.status !== 'waiting') return snap;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
}

/** Real VM-emitted `{type:'ending',...}` via synth opcode 54 (0x36). */
function realEndingEffect(endingId) {
  const session = synthSession(['', `36${String(endingId).padStart(2, '0')}`]);
  session.loadMap(105);
  driveUntil(session, (snap) => snap.status !== 'waiting');
  const effects = session.drainEffects();
  const ending = effects.find((e) => e.type === 'ending');
  assert.ok(ending, 'VM must emit a real ending effect');
  assert.equal(ending.endingId, endingId);
  assert.equal(ending.unlocked, true);
  return ending;
}

/** Real VM-emitted gameoverResolve via synth opcode 18 (0x12) + confirm. */
function realGameoverResolve(kind) {
  let session;
  if (kind === 0) {
    session = new GameSession({
      mapsJson: {
        maps: [
          {
            id: 105, imageId: 0, doors: [],
            conditions: { chunks: [{ id: 0, hex: '01' }] },
            functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1200' }] },
            strings: { entries: [] },
          },
          {
            id: 16, imageId: 0, doors: [],
            conditions: { chunks: [{ id: 0, hex: '01' }] },
            functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e01' }] },
            strings: { entries: [] },
          },
        ],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 275, h: 206 } },
    });
  } else {
    session = synthSession(['', `12${String(kind).padStart(2, '0')}`]);
  }
  session.loadMap(105);
  driveUntil(session, (snap) => snap.wait === 'gameover' || snap.wait === 'credits');
  session.drainEffects();
  if (kind === 2 || kind === 3) {
    const before = session.drainEffects();
    assert.ok(!before.some((e) => e.type === 'gameoverResolve'), 'credits/menu path emits no gameoverResolve');
    return { session, effect: null };
  }
  session.resolveGameOver();
  const effects = session.drainEffects();
  const resolve = effects.find((e) => e.type === 'gameoverResolve');
  assert.ok(resolve, `VM must emit a real gameoverResolve for kind ${kind}`);
  return { session, effect: resolve };
}

/** Exact frameLoop playtime lines (src/app.js): falsy anchor reanchors without catchup. */
function accrueFrame(ctx, now) {
  if (!ctx.lastPlaytimeTick) ctx.lastPlaytimeTick = now;
  ctx.playtimeMs += Math.max(0, now - ctx.lastPlaytimeTick);
  ctx.lastPlaytimeTick = now;
}

// ---------- actual consumer: ending notice ----------

test('actual processEffects does not notify ending title on unlock (GameOver_Render @0x3e180)', () => {
  const effect = realEndingEffect(1);
  assert.deepEqual(
    { type: effect.type, endingId: effect.endingId, unlocked: effect.unlocked },
    { type: 'ending', endingId: 1, unlocked: true },
  );
  const seam = sandbox();
  seam.run([effect]);
  assert.equal(seam.notices.length, 0, 'no status notice from ending effect');
  assert.equal(seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`), '엔딩: 종극');
  assert.deepEqual(seam.ctx.profile.endings, [2, 128, 192]);
});

test('endingStatusText formats valid ending0/2 titles (never a bare zero fallback)', () => {
  for (const [id, title] of [[0, '엔딩: 타임 오버'], [2, '엔딩: 시작되는 악몽']]) {
    const effect = realEndingEffect(id);
    const seam = sandbox();
    seam.run([effect]);
    assert.equal(seam.notices.length, 0, 'no status notice from ending effect');
    assert.equal(seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`), title, `ending ${id} title`);
  }
});

test('endingStatusText uses legal-bank fallback and generic safety without inventing unlocks', () => {
  const seam = sandbox();
  // Legal named + legal unnamed bank ids through the real consumer.
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true })`), '엔딩: 종극');
  for (const id of [18, 23]) {
    assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: ${id}, unlocked: true, isNew: true })`), `엔딩 ${id}번.`, `legal unnamed bank id ${id} keeps numeric fallback`);
  }
  // Missing/non-integer/out-of-range ids through the real consumer.
  for (const effect of [
    { type: 'ending', mapId: 109 },
    { type: 'ending', mapId: 109, endingId: undefined },
    { type: 'ending', mapId: 109, endingId: null },
    { type: 'ending', mapId: 109, endingId: '1' },
    { type: 'ending', mapId: 109, endingId: 1.5 },
    { type: 'ending', mapId: 109, endingId: NaN },
    { type: 'ending', mapId: 109, endingId: Infinity },
    { type: 'ending', mapId: 109, endingId: -1 },
    { type: 'ending', mapId: 109, endingId: 24 },
    { type: 'ending', mapId: 109, endingId: 99 },
    { type: 'ending', value: 7 },
    null,
    undefined,
  ]) {
    const res = seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`);
    assert.equal(res, '엔딩 안내를 표시합니다.', `generic for ${JSON.stringify(effect)}`);
    assert.ok(!res.includes('undefined'));
    assert.ok(!res.includes('종극'), 'malformed id must not invent the ending1 title');
  }
  // Missing host catalogs degrade a legal id to numeric, never undefined.
  const noCatalog = sandbox();
  noCatalog.ctx.catalogs = null;
  assert.equal(noCatalog.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true })`), '엔딩 1번.');
});

test('endingStatusText never conflates a GameOver kind with the unlocked ending id', () => {
  const seam = sandbox();
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, kind: 1, gameOverId: 1, id: 1, value: 1 })`), '엔딩 안내를 표시합니다.', 'kind-only effect stays generic');
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 2, kind: 1, unlocked: true, isNew: true })`), '엔딩: 시작되는 악몽', 'ending2 with unrelated kind still renders ending 2');
});

// ---------- actual consumer: gameoverResolve clock ----------

test('actual kind-1 reserves loader6 before next Process resets synthetic host playtime with a fresh anchor', () => {
  const profile = createProfile({ options: [0, 1, 1, 4, 1], endings: [2, 128, 192] });
  const session = synthSession(['', '1201'], { profile });
  session.loadMap(105);
  driveUntil(session, (snap) => snap.wait === 'gameover');
  session.drainEffects();
  // Labeled synthetic fixture: a first cycle with real accumulated time.
  const seam = sandbox({ playtimeMs: 789000, lastPlaytimeTick: 123456789 });
  session.resolveGameOver();
  assert.equal(session.wait, 'loader'); assert.equal(session.game.clearCount, 0);
  assert.deepEqual(session.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 105, targetMapId: 105, route: 1 });
  const reserved = session.drainEffects();
  assert.equal(reserved.some(e => e.type === 'gameoverResolve' || e.type === 'newGame'), false);
  seam.run(reserved);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [789000, 123456789]);
  session.tick();
  const effects = session.drainEffects();
  const resolve = effects.find((e) => e.type === 'gameoverResolve');
  assert.deepEqual(
    { type: resolve.type, mapId: resolve.mapId, kind: resolve.kind, route: resolve.route },
    { type: 'gameoverResolve', mapId: null, kind: 1, route: 1 },
  );
  assert.ok(!effects.some((e) => e.type === 'newGame'), 'kind-1 loader carries its typed clock effect, not a title newGame effect');
  // Committed new-cycle presentation with the persistent profile intact.
  assert.equal(session.snapshot().mapId, 105);
  assert.deepEqual(session.exportProfile().options, [0, 1, 1, 4, 1]);
  assert.deepEqual(session.exportProfile().endings, [2, 128, 192]);
  // Core run timer is the fresh default (gas off); host must not invent gas.
  assert.deepEqual(session.game.timer, { minutes: 0, running: false });
  // The actual host consumer zeroes the total and reanchors before accrual.
  const noticesBefore = seam.notices.length;
  seam.run([resolve]);
  assert.equal(seam.ctx.playtimeMs, 0, 'actual consumer zeroes kind-1 total');
  assert.equal(seam.ctx.lastPlaytimeTick, 0, 'actual consumer reanchors to uninitialized 0');
  assert.equal(seam.notices.length, noticesBefore, 'clock reset posts no notice');
  assert.deepEqual(seam.ctx.profile.endings, [2, 128, 192], 'profile bytes preserved');
  assert.deepEqual(seam.ctx.timerRun, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, 'gas stays zero/off');
  // Next frames accrue only new-run time with no old-anchor catchup spike.
  accrueFrame(seam.ctx, 120100);
  assert.equal(seam.ctx.playtimeMs, 0, 'first frame after reset reanchors without charging');
  accrueFrame(seam.ctx, 120700);
  assert.equal(seam.ctx.playtimeMs, 600, 'second frame accrues exactly the new-run delta');
});

test('actual non-kind-1 handoffs never reset the host clock and stale tokens do nothing', () => {
  // Kind-0 retry keeps accumulated time (real VM shape).
  const { effect: retry } = realGameoverResolve(0);
  assert.deepEqual({ type: retry.type, kind: retry.kind }, { type: 'gameoverResolve', kind: 0 });
  const seam = sandbox({ playtimeMs: 456000, lastPlaytimeTick: 987654321 });
  seam.run([retry]);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [456000, 987654321]);
  // Credits/menu/normal effects keep their clocks too.
  seam.ctx.playtimeMs = 111000;
  seam.ctx.lastPlaytimeTick = 222333444;
  for (const effect of [
    { type: 'credits', mapId: 109, gameOverId: 2 },
    { type: 'menu', mapId: null, gameOverId: 3 },
    { type: 'mapEnter', mapId: 105 },
    { type: 'gameoverResolve', mapId: 105, kind: 0 },
    { type: 'gameoverResolve', mapId: 105, kind: 2 },
    null,
  ]) {
    seam.run([effect]);
  }
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [111000, 222333444]);
  // A newly accrued post-reset total is not cleared by a later retry handoff.
  seam.ctx.playtimeMs = 5000;
  seam.ctx.lastPlaytimeTick = 777888999;
  seam.run([retry]);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [5000, 777888999]);
  // Existing token/once-consumption ownership stays intact: stale tokens commit nothing.
  const stale = sandbox({ playtimeMs: 90000, lastPlaytimeTick: 119000, request: 7 });
  stale.run([{ type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true }], 6);
  assert.equal(stale.notices.length, 0, 'stale token must not notify');
  stale.run([{ type: 'gameoverResolve', mapId: null, kind: 1, route: 1 }], 6);
  assert.deepEqual([stale.ctx.playtimeMs, stale.ctx.lastPlaytimeTick], [90000, 119000], 'stale token must not reset');
});
