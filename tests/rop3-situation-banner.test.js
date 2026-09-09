/** [P3-C23] The RoP3 situation banner — `GameFrame_drawGameSituation @0x50ac8`.
 *
 *  Pinned to `.analysis/rop3/native/guest3.arm32` (every expectation below was
 *  produced by the native routines in Unicorn first, see
 *  tests/rop3-parity-vm.test.js for the native words and the VM machine):
 *
 *   - the draw plan: `Gbm_getWidth(_cGUIImage, 6)` (@0x50ae8, read before the
 *     [gf+7] gate @0x50aec) / 9 toward zero (smull 0x38e38e39 @0x50b14), x =
 *     s16(-([gf+8] * step)), y = s16(lcdH - 0x12) (@0x50b2c/@0x50b38), tail
 *     `drawUIBack(x, y, 0)` @0x50b50 -> the mode-0 arm @0x507d4 draws child
 *     0x1d on the touch build (`_isTouchPhone` GOT+0xc8c -> 0xb3357,
 *     MainFrame_IsTouchPhone @0x6da7c = mov r0,#1), anchor 9 (@0x507d8).
 *     Unicorn sequence B: x = -32, -28, ... -4, 0 over the nine slide frames;
 *   - the host painter (an exact AST slice of src/app.js): drawGameSituation's
 *     ONLY caller is GameFrame_Render @0x51e14 (after drawGameBotUI @0x51e10,
 *     before drawTimer @0x51e30), so the strip lands only on GameFrame frames,
 *     never under an EventMgr frame nor a shell element; SetElementFunc
 *     (@0x50488) re-arms it from the host closes;
 *   - the '*' key (T_D_IG act 15006 -> 0x2a @0x4f880, keypad '*'):
 *     GameFrame_KeyProc 0x2a @0x5106c = TimerPause(1) @0x51070 +
 *     RTimerPause(1) @0x51078, then checkAndDoEvent(-1, 4) only while
 *     _isSituOn (@0x51084-@0x511e0); the KeyProc entry gates (camera, title
 *     banner, cursor motion) drop it untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { describeHudSituationDraw, ROP3_HUD_SITU, ROP3_HUD_LCD, paintRoP3HudBand } from '../src/render/rop3/hud.js';
import { applyAnchor } from '../src/render/anchors.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import * as W3 from '../src/game/rop3/world3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadWorld, newSession, drain } from './fixtures/rop3-routes/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));

/** i/MGR_GUI children in manifest order with their IHDR size (never viewed). */
const GUI = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/MGR_GUI');
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  return rec.imageIds.map((id, child) => ({ child, width: byId.get(id).width, height: byId.get(id).height }));
})();

/* ---- exact production slices of src/app.js (the rop3-host-player-waits recipe) ---- */
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const EXTRACT = new Set(['paintRoP3SituationFromLoop', 'rop3SituationKey', 'rop3BankRoomWall']);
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
for (const name of EXTRACT) assert.ok(found.has(name), `missing production function ${name}`);
/** `source.slice(indexOf(a), indexOf(b, after a))` — a production span. */
const span = (a, b) => {
  const i = source.indexOf(a);
  assert.ok(i >= 0, `anchor ${a}`);
  const j = source.indexOf(b, i + a.length);
  assert.ok(j > i, `anchor ${b}`);
  return source.slice(i, j);
};

/** Scene-keyed maps carrying their ROOM (as boot.js builds them). */
function situSession(scenes) {
  const maps = scenes.map(({ id, roomId, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}

const ART = { banks: { 'i/MGR_GUI': GUI } };
const LCD = { W: 240, H: 400, CX: 120, CY: 200, dpy: 45 };

/** The production painter with a recording 2D context. */
function makePainter(s) {
  const ctx = { calls: [], globalAlpha: 1, drawImage(...a) { this.calls.push(a); }, save() {}, restore() {}, translate() {}, scale() {} };
  const c = {
    canvas: { dataset: {} }, rop3: { session: s }, rop3Shell: { menu: null, leaf: null },
    renderer: { ctx }, describeHudSituationDraw, ROP3_HUD_SITU, paintRoP3HudBand,
  };
  vm.runInContext(`${found.get('paintRoP3SituationFromLoop')}\nglobalThis.paint = paintRoP3SituationFromLoop;`, vm.createContext(c), { timeout: 10000 });
  return c;
}

/** The production '*' seam (rop3SituationKey + its TimerPause banking half). */
function makeKey(s, extra = {}) {
  const c = {
    canvas: { dataset: {} }, rop3: { session: s }, rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3Host: { saves: {} },
    rop3RoomWallPendingMs: 37.5, rop3RoomWallFracMs: 0, published: 0, ...extra,
  };
  c.publishRoP3VmState = () => { c.published += 1; };
  vm.runInContext(`${found.get('rop3BankRoomWall')}\n${found.get('rop3SituationKey')}\nglobalThis.key = rop3SituationKey;`, vm.createContext(c), { timeout: 10000 });
  return c;
}
const timer = (elapsedMs) => ({ limitMs: 60000, elapsedMs, paused: false, loaded: true, style: 0 });

/* ================================ the draw plan =========================== */

test('[P3-C23] i/MGR_GUI: child 6 (the slide unit) and child 0x1d (the touch strip) are both 42x18; the unit is 4 px', () => {
  assert.equal(GUI.length, 31);
  assert.deepEqual([GUI[6].width, GUI[6].height], [42, 18]);
  assert.deepEqual([GUI[0x1d].width, GUI[0x1d].height], [42, 18]);
  assert.equal(Math.trunc(42 / 9), 4);
  assert.equal(ROP3_HUD_SITU.unitChild, 6);
  assert.equal(ROP3_HUD_SITU.childTouch, 0x1d);
});

test('[P3-C23] mode 0 (hidden) draws nothing — the [gf+7] gate @0x50aec-@0x50afc', () => {
  assert.deepEqual(describeHudSituationDraw({ mode: 0, count: 9, unitWidth: 42 }), []);
});

test('[P3-C23] the slide: counts 9..0 land at x = -36..0 on y = H - 18, child 0x1d, anchor 9 (Unicorn sequence B)', () => {
  const xs = [];
  for (let count = 9; count >= 0; count -= 1) {
    const ops = describeHudSituationDraw({ mode: count === 0 ? 2 : 1, count, unitWidth: GUI[6].width });
    assert.equal(ops.length, 1);
    const op = ops[0];
    assert.equal(op.kind, 'gbm');
    assert.equal(op.record, 'i/MGR_GUI');
    assert.equal(op.y, 382, 'ldrh [_lcdG,#0x4e] - 0x12');
    assert.equal(op.child, 0x1d, 'the touch build draws child 0x1d (@0x507f8)');
    assert.equal(op.anchor, 9, 'TOP|LEFT (@0x507d8)');
    assert.deepEqual(applyAnchor(op.x, op.y, GUI[0x1d].width, GUI[0x1d].height, op.anchor), [op.x, 382]);
    xs.push(op.x);
  }
  assert.deepEqual(xs, [-36, -32, -28, -24, -20, -16, -12, -8, -4, 0]);
  assert.equal(Object.is(xs[9], 0), true, 'the parked x is +0 (the s16 shift), never -0');
  // the parked box [0..42]x[382..400] sits beside the band's right softkey 0x1e
  // box [198..240]x[382..400] (tests/rop3-audit-G2-render.test.js) — no overlap
  const parked = [0, 382, 42, 400];
  const right = [198, 382, 240, 400];
  assert.ok(parked[2] <= right[0], 'the strip never covers the right softkey');
});

test('[P3-C23] keypad build child 6, the LIVE lcd height, and a missing unit width fails closed', () => {
  assert.equal(describeHudSituationDraw({ mode: 2, count: 0, unitWidth: 42, touch: false })[0].child, 6, 'moveq r1,#6 @0x507fc');
  assert.equal(describeHudSituationDraw({ mode: 2, count: 0, unitWidth: 42, lcd: { ...ROP3_HUD_LCD, H: 480 } })[0].y, 462, 'the live [_lcdG,#0x4e], never 400 baked in');
  assert.throws(() => describeHudSituationDraw({ mode: 1, count: 9, unitWidth: null }), RangeError);
});

/* ============================ the host painter ============================ */

test('[P3-C23] host paint: nothing on EventMgr frames, then the 4-px slide on GameFrame frames, parked at (0,382) child 0x1d', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  const c = makePainter(s);
  const d = c.canvas.dataset;
  s.enterMap(0);
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:1:9', 'op105 parked the entry event: an EventMgr frame');
  s.tick();
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:1:9', 'the event-end frame is still EventMgr_Render (tickEvent -> SetElementFunc, no draw)');
  assert.equal(c.renderer.ctx.calls.length, 0, 'no strip drawn under an EventMgr frame');
  const xs = [];
  for (let i = 0; i < 10; i += 1) {
    s.tick();
    c.paint(LCD, ART);
    const call = c.renderer.ctx.calls.at(-1);
    xs.push(call[1]);
    assert.equal(call[2], 382, 'y = H - 18');
    assert.equal(call[0], GUI[0x1d], 'i/MGR_GUI child 0x1d (the touch build)');
  }
  assert.deepEqual(xs, [-32, -28, -24, -20, -16, -12, -8, -4, 0, 0]);
  assert.equal(d.rop3SituPaint, 'situ:2:0:0,382:29');
  const n = c.renderer.ctx.calls.length;
  c.rop3Shell.leaf = { kind: 'mission' };
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:shell', 'a shell element renders itself, never GameFrame_Render');
  assert.equal(c.renderer.ctx.calls.length, n);
  const off = situSession([{ id: 0, roomId: 1 }]);
  off.enterMap(0);
  off.tick();
  const c2 = makePainter(off);
  c2.paint(LCD, ART);
  assert.equal(c2.canvas.dataset.rop3SituPaint, 'situ:off', 'a room whose each-map bit is clear: [gf+7] = 0');
  assert.equal(c2.renderer.ctx.calls.length, 0);
});

test('[P3-C23] host paint fails closed on a missing slide unit (i/MGR_GUI[6], read by Gbm_getWidth @0x50ae8)', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  s.enterMap(0);
  for (let i = 0; i < 14; i += 1) s.tick();
  const c = makePainter(s);
  c.paint(LCD, { banks: { 'i/MGR_GUI': GUI.map((g, i) => (i === 6 ? null : g)) } });
  assert.equal(c.canvas.dataset.rop3SituPaint, 'situ:missing:i/MGR_GUI[6]');
  assert.equal(c.renderer.ctx.calls.length, 0);
});

test('[P3-C23/A-01] host paint: a cursor OK animation that starts an event inside GameFrame_Render Map_drawMap(1) still draws the strip on that frame and suppresses it on the next EventMgr frame', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  for (let i = 0; i < 15; i += 1) s.tick();
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 2, count: 0 });
  const c = makePainter(s);
  const d = c.canvas.dataset;
  // Checkpoint right before the cursor OK animation finishes inside Map_drawMap(1)
  W3.cursorSetCursorMot(s.world3, 0x64, 1, 0);
  new DataView(s.world3.cur.buffer, s.world3.cur.byteOffset, s.world3.cur.byteLength).setInt16(W3.CUR.EVENT, 4, true);
  s.world3.cur[W3.CUR.ARMED] = 1;
  s.tick();
  assert.equal(s.world3LastDispatch?.dispatched, true);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s._frameWasEvent, false);
  assert.equal(s.situView().gameFrame, true, 'GameFrame_Render @0x51e0c->@0x51e14 still owns this frame');
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:2:0:0,382:29');
  assert.equal(c.renderer.ctx.calls.length, 1);
  // Subsequent EventMgr frame suppresses the strip
  s.tick();
  c.paint(LCD, ART);
  assert.equal(d.rop3SituPaint, 'situ:event:2:0');
  assert.equal(c.renderer.ctx.calls.length, 1);
});

test('[P3-C23] host source pins: Render order @0x51e10 -> @0x51e14 -> @0x51e30 -> @0x51e54; SetElementFunc twins re-arm', () => {
  const band = span('    async function paintRoP3HudBandFromLoop(', '    // [rop3-host-r4]');
  const order = ['paintRoP3HudBand(renderer.ctx, plan, art)', 'paintRoP3SituationFromLoop(lcd, art)', 'paintChapterClock(renderer.ctx', 'paintBanner();'];
  assert.match(band, /const paintBanner = \(\) => \{[\s\S]{0,600}?describeHudTitleBannerDraw\(/, 'the banner helper draws GameFrame_drawTitle @0x4f978');
  // [P3-S21-16] The event-owned early branch also names
  // paintRoP3SituationFromLoop (it publishes situ:event and draws nothing);
  // the Render ORDER pin starts at the GameFrame band paint.
  const bandAt = band.indexOf(order[0]);
  assert.ok(bandAt >= 0, `paintRoP3HudBandFromLoop carries ${order[0]}`);
  const at = [bandAt, ...order.slice(1).map((k) => band.indexOf(k, bandAt))];
  for (const [i, k] of order.entries()) assert.ok(at[i] >= 0, `paintRoP3HudBandFromLoop carries ${k}`);
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i] > at[i - 1], `${order[i - 1]} before ${order[i]}`);
  assert.match(band, /const midDrawGameFrame = rop3\.session\._situMidDrawFrame === true && rop3\.session\.situView\(\)\.gameFrame === true;/);
  assert.match(band, /if \(!midDrawGameFrame && wait === 'dialogue'\)/);
  assert.match(band, /if \(!midDrawGameFrame && rop3\.closeUpView\?\.\(\)\)/);
  const setEl = span('    function rop3GameFrameSetElement() {', '    function rop3QmCtx(q) {');
  assert.ok(setEl.indexOf('situReenter()') >= 0, 'rop3GameFrameSetElement re-arms (@0x50488)');
  assert.ok(setEl.indexOf('situReenter()') < setEl.indexOf('if (!rop3ItemEventOccur) return;'), 'the re-arm precedes the item event (@0x50454)');
  const leaf = span('    function rop3CloseLeaf(', '    function rop3OpenLeaf(');
  const gate = leaf.indexOf('nb && !rop3Shell.menu');
  assert.ok(gate >= 0);
  assert.ok(leaf.indexOf('rop3GameFrameSetElement()', gate) > gate, 'MiniMap @0x86d28 / MissionMenu @0x87154 close into SetElementFunc');
});

/* ================================ the '*' key ============================= */

test("[P3-C23] '*' with the banner off: TimerPause banks the pending wall and pauses, no chunk 4 (KeyProc @0x5106c, Unicorn situ 0)", () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s.enterMap(0);
  s.tick();
  s.game.timer2 = timer(1000);
  const c = makeKey(s);
  assert.equal(c.key(), 'off');
  assert.equal(s.game.timer2.elapsedMs, 1037, 'TimerPause(1) @0x5011c-@0x50138 banks the 37 whole ms of the running interval');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(c.rop3RoomWallPendingMs, undefined, 'the wall is consumed once');
  assert.equal(c.rop3RoomWallFracMs, 0.5, 'the sub-ms remainder carries');
  assert.equal(c.published, 0);
  assert.equal(s.game.eventKind, 0, 'checkAndDoEvent is not reached');
});

test("[P3-C23] '*' with the banner on runs the map's chunk 4 (checkAndDoEvent(-1, 4) @0x511d8-@0x511e0, Unicorn situ 1)", () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  for (let i = 0; i < 13; i += 1) s.tick();
  assert.equal(s.situView().on, 1);
  const c = makeKey(s);
  assert.equal(c.key(), 'chunk4');
  assert.equal(s.game.eventKind, 255);
  assert.equal(s.wait, 'dialogue', 'the situation event owns the frame');
  assert.equal(c.published, 1);
  assert.equal(c.key(), 'busy', 'KeyProc only runs on GameFrame frames');
});

test("[P3-C23] '*' is the GameFrame element's key: a shell element refuses it; the KeyProc entry gates drop it untouched", () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s.enterMap(0);
  s.tick();
  assert.equal(makeKey(s, { rop3Shell: { menu: null, leaf: { kind: 'item' } } }).key(), 'refused');
  s.game.timer2 = timer(1000);
  s.game.titleBannerStep = 3; // [em+0x41c] bit 7 clear: the title banner gate @0x50f18
  const c = makeKey(s, { rop3RoomWallPendingMs: 20 });
  assert.equal(c.key(), 'gated:banner');
  assert.equal(c.rop3RoomWallPendingMs, 20, 'a gated key banks nothing (the pump charges the wall later)');
  assert.equal(s.game.timer2.paused, false, 'and pauses nothing');
});

test("[P3-C23] host source pins: hudKey owns 0x2a, the keypad '*' rides the same seam", () => {
  const hud = span('      hudKey(key, point = null) {', '      // ---- in-game GameMenu seam');
  assert.match(hud, /if \(k === 0x2a\) \{[\s\S]{0,300}rop3SituationKey\(\)/);
  assert.ok(!hud.includes('surface is not owned here'), 'the 0x2a arm is owned now');
  const kb = span('// ------------------- keyboard routing (native keypad aliases)', '// Release-family hold');
  assert.match(kb, /'\*': 0x2a/);
  assert.match(kb, /key === '9' \|\| key === '\*'/);
});

test("[P3-C23] real data: scene 2 (room 1) answers '*' with chunk 4 -> f6/f5/f4 by situ bit 2/1/0, nothing for bit 3", () => {
  const w = loadWorld();
  for (const [bit, fn] of [[2, 6], [1, 5], [0, 4], [3, null]]) {
    const s = newSession(w);
    s.game.eachMapSituBytes[0] = 1 << 1; // room 1 -> Map_getMapFileIdx 1
    s.loadMap(2);
    drain(s);
    assert.equal(s.situView().on, 1, 'checkSituSwOn armed it at the load and SetElementFunc re-armed it');
    s.game.swSituBytes = [1 << bit];
    const r = s.situKey();
    assert.equal(s.game.eventKind, 255);
    if (fn === null) {
      assert.equal(r.verdict, 'nofire');
    } else {
      assert.equal(r.verdict, 'chunk4');
      assert.equal(s.funcQueue[0].id, fn, `cond 9 situ ${bit} -> f${fn}`);
    }
  }
});
