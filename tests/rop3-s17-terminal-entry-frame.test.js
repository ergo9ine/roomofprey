import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

// Native EventMgr_Render @ 0x4bfe4:
// 0x4c024: bl EventMgr_tickEvent
// 0x4c040: ldrb r3, [r6, #0x503]; cmp r3, #0xff; bne #0x4c270 -> EventMgr_drawGameOver
// 0x4c04c: ldrb ip, [r6, #0x5c9]; cmp ip, #0; bne #0x4c264 -> EventMgr_drawStaff
// After tickEvent, EventMgr_Render immediately checks for newly active gameover or credits
// and draws that terminal in the same Render frame without painting an underlying room frame.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set(['rop3GameSlice']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
assert.ok(found.has('rop3GameSlice'), 'missing production function rop3GameSlice');

const noop = () => {};

function createSession(chunk) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: chunk.length / 2, hex: chunk }] },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

function makeGameSliceContext(s) {
  const paints = [];
  const c = {
    rop3: { session: s, syncSceneFromVm: noop },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      saves: {},
      audio: { handle: noop, poll: noop },
      gameover: {
        _status: { mounted: false, freed: false, running: false },
        status() { return this._status; },
        mount(opts) {
          this._status.mounted = true;
          this._status.running = true;
          this._status.endingId = opts?.endingId ?? 0;
          paints.push('mount:gameover');
        },
        tick(dt) { paints.push(`tick:gameover:${dt}`); },
        paint() { paints.push('paint:gameover'); },
        unmount() { this._status.mounted = false; this._status.running = false; paints.push('unmount:gameover'); },
      },
      credits: {
        _status: { mounted: false, freed: false, running: false },
        status() { return this._status; },
        mount() {
          this._status.mounted = true;
          this._status.running = true;
          paints.push('mount:credits');
          return true;
        },
        tick(dt) { paints.push(`tick:credits:${dt}`); },
        paint() { paints.push('paint:credits'); },
        unmount() { this._status.mounted = false; this._status.running = false; paints.push('unmount:credits'); },
      },
    },
    rop3Session: {
      gameoverId: () => s.gameOverId ?? 5,
    },
    ensureRoP3GameOverMount() {
      if (c.rop3Host.gameover.status().mounted) return;
      c.rop3Host.gameover.mount({ endingId: c.rop3Session.gameoverId() });
    },
    ensureRoP3CreditsMount() {
      if (c.rop3Host.credits.status().mounted) return;
      c.rop3Host.credits.mount();
    },
    refreshRoP3RoomAfterTerminal: async () => {},
    rop3Mini: null, rop3Fx: {},
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3ResetWorldNav: noop, syncRoP3DialoguePaging: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { paints.push('paint:room'); },
    rop3PaintRoomAndDialogue: async (t) => { paints.push(`dlg:${t}`); },
    paints,
  };
  vm.runInContext(`${found.get('rop3GameSlice')}\nglobalThis.gameSlice = rop3GameSlice;`,
    vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  return c;
}

test('S17-04: timed wait tick entering gameover paints gameover immediately without extra room frame', async () => {
  // op13(1) [0d 01] followed by op18(5) [12 05]
  const s = createSession('0d011205');
  s.enterMap(0);
  assert.equal(s.wait, 'delay', 'session starts in delay wait');

  const c = makeGameSliceContext(s);
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  assert.equal(s.wait, 'gameover', 'tick entered gameover');
  assert.equal(c.rop3Host.gameover.status().mounted, true, 'gameover must be mounted in the same slice');
  assert.equal(c.paints.includes('paint:room'), false, 'must NOT paint room on terminal entry frame');
  assert.deepEqual(c.paints, ['mount:gameover', 'tick:gameover:50', 'paint:gameover']);
});

test('S17-04: timed wait tick entering credits paints credits immediately without extra room frame', async () => {
  // op13(1) [0d 01] followed by op30 [1e]
  const s = createSession('0d011e');
  s.enterMap(0);
  assert.equal(s.wait, 'delay', 'session starts in delay wait');

  const c = makeGameSliceContext(s);
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  assert.equal(s.wait, 'credits', 'tick entered credits');
  assert.equal(c.rop3Host.credits.status().mounted, true, 'credits must be mounted in the same slice');
  assert.equal(c.paints.includes('paint:room'), false, 'must NOT paint room on terminal entry frame');
  assert.deepEqual(c.paints, ['mount:credits', 'tick:credits:50', 'paint:credits']);
});

test('S17-04: a nonterminal slice reaches its owner Process/Render synchronously', async () => {
  // op55 [37 00 00 01]: manual text box (dwell byte 1) on the real VM.
  // Native MiniGame_Render @0x7dd98 calls Process at 0x7ddcc BEFORE drawing at
  // 0x7de04, and EventMgr_Render @0x4bfe4 only dispatches a terminal after
  // tickEvent @0x4c024. rop3Pump @34590 starts the slice with `void` and paints
  // at 34600, so an ordinary frame must not suspend on a terminal probe.
  const s = createSession('37000001');
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue', 'session parked on the manual hint box');

  const c = makeGameSliceContext(s);
  const slice = c.gameSlice();
  assert.ok(c.paints.some((p) => String(p).startsWith('dlg:')), 'owner paint starts in the same synchronous slice');
  await slice;
  c.check();
});
