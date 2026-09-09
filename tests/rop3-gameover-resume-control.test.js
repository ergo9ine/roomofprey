/** G1-fix CONTROL (pack 3, gameover resume): dismissal resumes the parked
 *  tail IN PLACE — but a chunk that natively DOES change scene after the
 *  gameover still changes it. Native ground truth (fixture words,
 *  tests/fixtures/rop3-itemuse-gameover-faithful/native-words.json):
 *  op18 @0x4b30c drives the single 5-state machine (no kind dispatch,
 *  interp[0x505] write-only); the release is EventMgr_freeGameOver @0x43548
 *  (pure teardown: 0xFF @0x43568, two frees, `b @0x967f8`, NO loader —
 *  noLoaderCall) and EventMgr_initTimeGameOver @0x4194c is `bx lr`; the save
 *  modal's OnMsgEvent @0x41f54 lets the interpreter continue the tail, and
 *  post-death scene changes run through THAT tail (op61 -> _mapToLoad).
 *  Companion to the moved-forward E5 in rop3-itemuse-gameover-faithful.test.js
 *  (vm-rop3.js resolveGameOver = teardown + wait/pendingRequest clear + pump).
 *  move back means: an enterMap reload in resolveGameOver discards the parked
 *  tail, so control 1 never reaches map 1 and the death parks a second time in
 *  the entry scene.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadWorld, newSession, drainToBoundary } from './fixtures/rop3-routes/lib.mjs';

const WORDS = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('fixtures/rop3-itemuse-gameover-faithful/native-words.json', import.meta.url)), 'utf8',
));

/* [P3-C20/EG-004] extract the production terminal refresh and run it against the
 * real VM. It must re-anchor + repaint only: a thrower stands in for runToIdle. */
const appSource = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const refreshFn = (() => {
  let text = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'refreshRoP3RoomAfterTerminal') text = appSource.slice(...node.range);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(text, 'missing production function refreshRoP3RoomAfterTerminal');
  return text;
})();
const noop = () => {};
function refreshHost(s) {
  const c = {
    canvas: { dataset: {} },
    rop3: { session: s, syncSceneFromVm: noop, runToIdle() { throw new Error('[P3-C20] a live terminal refresh must never drain'); } },
    rop3RenderRoomWithBand: async () => ({}),
    // The refresh paints a resumed text box in the same slice (native
    // EventMgr_Render @0x4c024 tickEvent -> drawText @0x4c284): the paint leg
    // spies below observe it; the no-drain control still stands (runToIdle
    // throws, and no tick/pump runs here).
    rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3DialoguePaging: noop,
    rop3PaintRoomAndDialogue: async (text, opts) => { c.painted.push({ text, opts }); },
    painted: [],
    rop3Fx: {}, rop3ResetWorldNav: noop, publishRoP3VmState: noop,
  };
  vm.runInContext(`${refreshFn}\nglobalThis.refresh = refreshRoP3RoomAfterTerminal;`, vm.createContext(c), { timeout: 10000 });
  return c;
}

function scene(id, funcs) {
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 1, position: 0, length: 1, hex: '00' },
      ],
    },
    functions: { count: funcs.length, chunks: funcs.map((hex, fid) => ({ id: fid, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
}

function twoSceneSession(funcsScene0) {
  return new RoP3GameSession({
    maps: [scene(0, funcsScene0), scene(1, [''])],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }], [1, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: new Array(30).fill(3),
  });
}

test('fixture anchor: the resume proof rides freeGameOver@0x43548 noLoaderCall + op18@0x4b30c single exit', () => {
  assert.equal(WORDS.gameover.freeGameOver.noLoaderCall, true, 'no setLoadWhat/map load in the native release');
  assert.equal(WORDS.gameover.noPerIdDispatch, true, 'one 5-state machine, no kinds');
  assert.ok(WORDS.gameover.op18.words.some((w) => String(w).includes('0x4b35c')), 'loadGameOver is op18\u2019s only gameover exit');
  assert.deepEqual(WORDS.gameover.initTimeGameOver.words, ['bx lr @0x4194c (no-op)'], 'no timer writer on the path');
});

test('CONTROL 1: [op18, op61 map 1] — dismissal resumes the tail and the scripted post-death scene change STILL loads (one gameover, one mapLoad)', () => {
  const g = twoSceneSession(['12053d01']); // op18 id 5, then op61 -> _mapToLoad = 1
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0, 'the resolve itself performs no load (no loader half)');
  assert.equal(g.wait, 'yield', 'the resumed tail ran op61: the deferred map owns the next frame');
  assert.equal(g.pendingMapId, 1, '_mapToLoad armed by the resumed tail');
  g.tick(50); // tickEvent end: LoadFrame_setLoadWhat(4) @0x4bfa0 requests the loader
  assert.equal(g.mapId, 0, 'the request frame keeps the old room live');
  assert.equal(g.wait, 'loader');
  g.tick(50); // LoadFrame_Process/Finalize owns the next frame
  assert.equal(g.mapId, 1, 'the scripted post-death change loads exactly as the native tail drives it');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1, 'still ONE death: the scene change never re-fires op18');
  assert.equal(g.effects.filter((e) => e.type === 'mapLoad').length, 1, 'exactly one loader handoff, from the tail');
});

test('CONTROL 2: a tailless death settles room-idle in the SAME scene; an explicit re-trigger may die again (script-driven, not entry-driven)', () => {
  const g = twoSceneSession(['1205']); // op18 id 5, no tail
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0);
  assert.equal(g.wait, null, 'parked tail was empty: pump drains to the room-idle epilogue');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1);
  g.dispatchEvent(255, 1); // the same EVENT re-triggered by input, not the entry chunk
  assert.equal(g.wait, 'gameover', 'a fresh dispatch re-runs the chunk — native semantics of an explicit trigger');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 2, 'the second death is the trigger\u2019s, not a reload re-arm');
});

test('CONTROL 3: resolveGameOver fails closed outside the park (the wait/pending identity is the release gate)', () => {
  const g = twoSceneSession(['1205']);
  g.enterMap(0);
  assert.throws(() => g.resolveGameOver(), /not waiting for game over/);
  g.dispatchEvent(255, 1);
  g.resolveGameOver();
  assert.throws(() => g.resolveGameOver(), /not waiting for game over/, 'a released park cannot be released twice');
});

test('CONTROL 4 [P3-C20/EG-004]: after death 13 the sync-only refresh leaves the manual HINT parked; only the OK reaches op28', async () => {
  const s = newSession(loadWorld());
  s.loadMap(112);
  const b = drainToBoundary(s);
  assert.deepEqual(b, { boundary: 'terminal', terminal: 'gameover' }, 'scene 112 reaches the op18 gameover');
  assert.equal(s.pendingRequest.id, 13, 'death 13');
  const c = refreshHost(s);
  const fx0 = s.effects.length;
  s.resolveGameOver();
  await c.refresh();
  assert.equal(c.canvas.dataset.rop3HostError, undefined, 'the sync-only refresh publishes no host error');
  assert.equal(s.wait, 'dialogue', 'the resumed tail parks on its own manual HINT');
  assert.equal(s.dialogue.textId, 14);
  assert.equal(s.dialogue.opcode, 55, 'the HINT is an op55 tap box');
  assert.equal(s.dialogue.dwell, null, 'dwell byte 1 -> a manual box (@0x4a79c/@0x4a7a8)');
  assert.equal(s.dialogue.rawText, '{HINT&;남은 총알과 하무열 선택지에 유의.;늦은 경우 재시작도 방법이다.');
  assert.equal(c.painted.length, 1, 'the resumed HINT paints in the same refresh (drawText @0x4c284)');
  assert.equal(c.painted[0].text, s.dialogue.rawText);
  assert.equal(c.painted[0].opts?.opcode, 55);
  for (let i = 0; i < 30; i += 1) s.tick(50);
  assert.equal(s.wait, 'dialogue', 'the HINT still owns the frame (tickMovie @0x49f94)');
  assert.equal(s.dialogue.textId, 14, 'the HINT text is unchanged without a key');
  const op28 = (e) => e.type === 'sceneResources' && e.loadWhat === 5;
  assert.equal(s.effects.slice(fx0).some(op28), false, 'no op28 lw5 hand-off while the HINT is held');
  s.advanceDialogue();
  for (let i = 0; i < 5 && !s.effects.slice(fx0).some(op28); i += 1) s.tick(50);
  assert.equal(s.effects.slice(fx0).some(op28), true, 'the player OK reaches op28');
});

test('CONTROL 5 [P3-C20/EG-004 credits twin]: resolveCredits parks on the first post-roll box; only the player reaches idle', async () => {
  const s = newSession(loadWorld());
  s.loadMap(131);
  const b = drainToBoundary(s);
  assert.deepEqual(b, { boundary: 'terminal', terminal: 'credits' }, 'scene 131 reaches the op30 credits wait');
  const c = refreshHost(s);
  s.resolveCredits();
  await c.refresh();
  assert.equal(c.canvas.dataset.rop3HostError, undefined, 'the sync-only refresh publishes no host error');
  assert.equal(s.wait, 'delay', 'the refresh did not step the 30 delay frames');
  let n = 0;
  while (n < 100 && s.wait !== 'dialogue') { s.tick(50); n += 1; }
  assert.equal(s.wait, 'dialogue', 'the tail reaches the first authored box');
  assert.equal(s.dialogue.textId, 74);
  assert.equal(s.dialogue.opcode, 55);
  assert.equal(s.dialogue.dwell, null);
  assert.equal(s.dialogue.rawText, '{특전엔딩& [정신붕괴]');
  for (let i = 0; i < 30; i += 1) s.tick(50);
  assert.equal(s.wait, 'dialogue', 'the box still owns the frame');
  assert.equal(s.dialogue.textId, 74, 'the text did not advance without a key');
  const seen = [];
  for (let guard = 0; guard < 400; guard += 1) {
    if (s.wait === 'dialogue') {
      if (seen[seen.length - 1] !== s.dialogue.textId) seen.push(s.dialogue.textId);
      s.advanceDialogue();
    } else if (s.wait === 'popup') {
      if (s.popup !== null) s.dismissPopup(); else s.tick(50);
    } else if (s.wait === null && s.funcQueue.length === 0) {
      break;
    } else {
      s.tick(50);
    }
  }
  assert.deepEqual(seen, [74, 75, 76], 'the player walks texts 74 -> 75 -> 76');
  assert.equal(s.wait, null, 'the tail ends idle');
  assert.equal(s.mapId, 131, 'the credits tail stays on scene 131');
});
