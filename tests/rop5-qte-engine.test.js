// [p5-S13] P5-C48 / P5-C49 / P5-C50 — the native quick-time engine
// (src/render/rop5/qte-engine.js) and its play-loop wiring.
//
// Every number pinned here is a Unicorn run of the v5 guest routines
// (libmyst.original.arm32: GameQuickTimeEvent ctor @0x11db18, Activate*
// @0x11df5c..@0x11e244, Update @0x11dedc, Draw @0x11def8, ExitQTE @0x11e2ea and
// the QTEElement_* family) with the shipped SET_40 row and sprite cut counts:
// each frame = the parser's events, `Update` once per op140-146 thread slot,
// one `Draw`, `Unlock`. "poll k" = the k-th Update frame after activation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createRoP5QteEngine, createRoP5TouchParser, noteRoP5Touch, unlockRoP5Touch,
  roP5QteActivate, roP5QteUpdate, roP5QteDraw, roP5QteExit, roP5QteArtTables,
  ROP5_QTE_CUT_COUNTS,
} from '../src/render/rop5/qte-engine.js';
import { parseRoP5SpriteSet } from '../src/render/rop5/sprite.js';
import { planRoP5Scene } from '../src/render/rop5/scene.js';
import { roP5QteLiveSurface } from '../src/ui/rop5/qte.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEW = { w: 960, h: 640 };

/** One QTE driven like the guest frame loop. `touches(k)` -> [[phase,x,y],...]
 *  delivered before poll k; `nupd` = Update calls per frame (thread slots). */
function drive(op, args, { bars = [], touches = () => null, nupd = 1, cap = 600, eng = null } = {}) {
  const e = eng ?? createRoP5QteEngine();
  const p = createRoP5TouchParser();
  assert.equal(roP5QteActivate(e, op, args, VIEW), 1, `activate op${op}`);
  for (const b of bars) assert.equal(roP5QteActivate(e, 145, b, VIEW), 1, 'op145 bar');
  const fires = [];
  const se = [];
  const alerts = [];
  const draws = {};
  let last = null;
  for (let k = 1; k <= cap; k += 1) {
    for (const [phase, x, y] of touches(k) ?? []) noteRoP5Touch(p, { phase, x, y }, 0, null);
    let done = 0;
    for (let n = 0; n < nupd; n += 1) {
      const r = roP5QteUpdate(e, p);
      for (const id of r.se) se.push([k, id]);
      if (r.terminal) fires.push([k, r.fire]);
      done |= r.done;
    }
    const a = e.alert ? e.alert.mot : null;
    if (a !== null && a !== last) alerts.push([k, a]);
    last = a;
    draws[k] = roP5QteDraw(e, { view: VIEW });
    unlockRoP5Touch(p);
    if (done) return { fires, se, alerts, draws, eng: e, polls: k };
  }
  return { fires, se, alerts, draws, eng: e, polls: cap };
}
const tapAt = (poll, x, y) => (k) => (k === poll ? [['press', x, y], ['release', x, y]] : null);
const opShape = (o) => (o.kind === 'rect' ? ['rect', o.el.alpha]
  : o.kind === 'sprite' ? ['sprite', o.sprite.setNo, o.sprite.dataIdx, o.sprite.cutIdx, o.x, o.y]
    : ['clip', o.el.setNo, o.el.imgNo, o.el.box.x, o.el.box.y, o.el.sx, o.el.sy, o.el.sw, o.el.sh]);

test('GetCutCount table == the staged sprite bytes; every SET_40 QTE record resolves', () => {
  for (const [set, cuts] of Object.entries(ROP5_QTE_CUT_COUNTS)) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', `1_${set}.bin`)));
    const parsed = parseRoP5SpriteSet(bytes, Number(set));
    assert.deepEqual(parsed.spriteDatas.map((d) => d.cutCount), [...cuts], `set ${set}`);
  }
  const art = roP5QteArtTables(null);
  for (const r of [...art.state, ...art.slide, ...art.text, art.timer, art.timeout]) {
    if (r.set < 0) continue;
    assert.ok(Number.isInteger(ROP5_QTE_CUT_COUNTS[r.set]?.[r.mot]), `${r.set}:${r.mot}`);
  }
  for (const m of art.alertMots) assert.ok(Number.isInteger(ROP5_QTE_CUT_COUNTS[art.alertSet][m]));
});

test('roP5QteArtTables reads the ctor windows of the shipped SET_40 row (@0x11db84-@0x11deae)', async () => {
  const { buildDeps } = await import('./fixtures/rop5-vm/regen-seams.mjs');
  const deps = await buildDeps();
  const live = roP5QteArtTables(deps.boot.tables);
  assert.deepEqual(live, roP5QteArtTables(null), 'the fallback equals the shipped row');
  const s = (r) => `${r.set}:${r.mot}`;
  assert.deepEqual(live.state.map(s), [
    '68:0', '68:1', '68:2', '68:3', '68:4', '68:5', '68:6', '68:7', '215:0', '215:1', '215:2', '215:3',
    '-1:-1', '-1:-1', '-1:-1', '-1:-1', '84:0', '84:1', '84:2', '84:3', '84:0', '84:1', '84:2', '84:3',
  ]);
  assert.deepEqual(live.slide.slice(0, 8).map(s), ['216:0', '216:1', '216:2', '216:3', '71:0', '71:1', '71:2', '71:3']);
  assert.deepEqual(live.text.slice(9, 12).map(s), ['216:11', '216:12', '216:13']);
  assert.deepEqual([s(live.timer), s(live.timeout), live.gaugeSet, live.timeImg, live.alertSet, [...live.alertMots]],
    ['68:8', '68:9', 70, 5, 219, [0, 1, 2, 3]]);
});

test('tab (op146 2061: q120 x20 y50 win15 lose16 se125): Appear 11, Current 24 cuts at 0.2/poll, Fail 21', () => {
  const t = (poll, x = 192, y = 320) => drive(146, [120, 20, 50, 15, 16, 125], { touches: tapAt(poll, x, y) });
  assert.deepEqual(drive(146, [120, 20, 50, 15, 16, 125]).fires, [[155, 16]], 'no touch: LOSE on poll 155');
  assert.deepEqual(t(12).fires, [[155, 16]], 'poll 12 is the Appear->Current Update: the edge is not read');
  const w13 = t(13);
  assert.deepEqual([w13.fires, w13.se], [[[39, 15]], [[13, 125]]], 'first Current poll wins; Success 25 cuts');
  assert.deepEqual(t(50).fires, [[76, 15]]);
  assert.deepEqual(t(132).fires, [[158, 15]], 'the last Current poll');
  assert.deepEqual(t(133).fires, [[155, 16]], 'cut 24 >= 24 fails before the touch test (@0x11d3d4)');
  assert.deepEqual(t(50, 267, 320).fires, [[76, 15]], 'dx 75: inside (<= r^2 @0x11cd58)');
  assert.deepEqual(t(50, 268, 320).fires, [[155, 16]], 'dx 76: outside');
  const hold = drive(146, [120, 20, 50, 15, 16, 125], { touches: (k) => (k === 20 ? [['press', 192, 320]] : null) });
  assert.deepEqual(hold.fires, [[46, 15]], 'a held finger is ONE down edge (vtbl+0x5c BeenTouchDown)');
});

test('timing (op142 2273: q50 win274 lose302): the window is cut [5,29] = polls 28..68', () => {
  assert.deepEqual(drive(142, [50, 274, 302, -1]).fires, [[88, 302]]);
  for (let poll = 17; poll <= 69; poll += 1) {
    const got = drive(142, [50, 274, 302, -1], { touches: tapAt(poll, 480, 320) }).fires;
    let want;
    if (poll <= 18 || poll >= 69) want = [[88, 302]]; // Appear / timed out: ignored
    else if (poll <= 27) want = [[poll + 19, 302]]; // inside, cut < 5: Fail at once (18-cut Fail)
    else want = [[poll + 17, 274]]; // inside the window: Success (16 cuts)
    assert.deepEqual(got, want, `tap on poll ${poll}`);
  }
});

test('rush (op140 2024: q120 div4): the 48-cut q-clock + 6-cut timeout LOSE; 4 down edges x72 WIN', () => {
  const none = drive(140, [120, 4, 25, 26, 119]);
  assert.deepEqual([none.fires, none.alerts], [[[172, 26]], [[49, 0], [71, 1], [96, 2], [119, 3]]]);
  const taps = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual([taps.fires, taps.se], [[[43, 25]], [[21, 119], [22, 119], [23, 119], [24, 119]]]);
  const hold = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k === 21 ? [['press', 480, 320]] : null) });
  assert.deepEqual(hold.fires, [[172, 26]], 'holding is one edge: 72 < 288');
  const q50 = drive(140, [50, 10, 25, 26, 119]);
  assert.deepEqual([q50.fires, q50.alerts], [[[102, 26]], [[33, 0], [42, 1], [53, 2], [62, 3]]]);
});

test('rush Draw: dim, state sprite, the two gauge clips of image set 70, the timer sprite (Timer::__Draw @0x11d7b4)', () => {
  const taps = drive(140, [120, 4, 25, 26, 119], { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual(taps.draws[20].map(opShape), [
    ['rect', 0.6], ['sprite', 68, 5, 0, 480, 320],
    ['clip', 70, 7, 336, 464, 0, 288, 288, 0], ['clip', 70, 5, 336, 464, 0, 288, 288, 0], ['sprite', 68, 8, 0, 480, 320],
  ]);
  assert.deepEqual(taps.draws[21].map(opShape).slice(2, 4), [['clip', 70, 7, 336, 392, 0, 216, 288, 72], ['clip', 70, 5, 336, 464, 0, 288, 288, 0]]);
  assert.deepEqual(taps.draws[24].map(opShape).slice(2), [
    ['clip', 70, 7, 336, 176, 0, 0, 288, 288], ['clip', 70, 5, 336, 458, 0, 282, 288, 6], ['sprite', 68, 8, 1, 480, 320],
  ]);
  assert.deepEqual(taps.draws[25].map(opShape), [['rect', 0.6], ['sprite', 68, 6, 0, 480, 320]], 'Success: no gauge');
  const none = drive(140, [120, 4, 25, 26, 119]);
  assert.deepEqual(none.draws[140].map(opShape).slice(1), [['sprite', 219, 3, 0, 480, 320], ['sprite', 68, 5, 0, 480, 320], ['clip', 70, 7, 336, 464, 0, 288, 288, 0], ['clip', 70, 5, 336, 182, 0, 6, 288, 282], ['sprite', 68, 8, 47, 480, 320]],
    'code 4 (pct > 80): the (219,3) alert at the centre; the 47th timer cut');
  assert.deepEqual(none.draws[141].map(opShape).slice(1), [['sprite', 219, 3, 0, 480, 320], ['sprite', 68, 5, 0, 480, 320], ['sprite', 68, 9, 0, 480, 320]],
    'the timeout plays (68,9) with no gauge; the code-4 alert (219,3) sits at the centre');
});

test('release (op141 2142: q120 div30): only the HELD level fills (9.6/poll) and the clock waits while held', () => {
  const a = [120, 30, 145, 146, 121];
  const none = drive(141, a);
  assert.deepEqual([none.fires, none.alerts], [[[175, 146]], [[48, 0], [70, 1], [95, 2], [118, 3]]]);
  const hold = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320]] : null) });
  assert.deepEqual([hold.fires, hold.se], [[[69, 145]], [[21, 121]]], 'SE once ([0x40] latch)');
  const spam = drive(141, a, { touches: (k) => (k >= 21 ? [['press', 480, 320], ['release', 480, 320]] : null) });
  assert.deepEqual(spam.fires, [[175, 146]], 'a sub-frame tap leaves no held level (TUp clears bit 2)');
  const partial = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320]] : k === 41 ? [['release', 480, 320]] : null) });
  assert.deepEqual([partial.fires, partial.alerts], [[[196, 146]], [[69, 0], [91, 1], [116, 2], [139, 3]]]);
  const early = drive(141, a, { touches: (k) => (k === 10 ? [['press', 480, 320]] : null) });
  assert.deepEqual([early.fires, early.se], [[[68, 145]], [[20, 121]]], 'a press held through Appear fills from the first Current poll');
  const out = drive(141, a, { touches: (k) => (k === 21 ? [['press', 480, 320], ['moved', 700, 320]] : k === 30 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([out.fires, out.se], [[[78, 145]], [[30, 121]]], 'held OUTSIDE r=140 decays; back inside fills');
});

test('slide (op143 2038: q120 dir 3 = down-left): a drag past isqrt(960^2+640^2)/6 = 192 px WINS', () => {
  const a = [120, 3, 36, 37, 44];
  const drag = (k0, pts) => (k) => (k === k0 ? [['press', ...pts[0]]] : (k > k0 && k < k0 + pts.length ? [['moved', ...pts[k - k0]]] : null));
  const none = drive(143, a);
  assert.equal(none.eng.state, -1);
  assert.deepEqual([none.fires, none.alerts], [[[157, 37]], [[40, 0], [64, 1], [88, 2], [112, 3]]], 'q=120 Current polls, then Fail');
  const ok = drive(143, a, { touches: drag(30, [[600, 200], [500, 300], [400, 400]]) });
  assert.deepEqual([ok.fires, ok.se], [[[56, 36]], [[32, 44]]], 'distance 282 > 192 on poll 32; [7] then runs at 2/poll');
  assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [464, 336]]) }).fires, [[157, 37]], 'isqrt(36992) = 192: not > 192');
  assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [463, 337]]) }).fires, [[55, 36]], 'isqrt(37538) = 193');
  assert.deepEqual(drive(143, a, { touches: (k) => (k === 30 ? [['press', 600, 200], ['release', 300, 500]] : null) }).fires,
    [[157, 37]], 'a down in the same frame records the start only (@0x11d52c-46)');
  assert.deepEqual(drive(143, a, { touches: (k) => (k === 30 ? [['press', 600, 200]] : k === 31 ? [['release', 300, 500]] : null) }).fires,
    [[55, 36]], 'the release point judges the next frame');
  assert.deepEqual(drive(143, a, { touches: drag(30, [[600, 200], [800, 400]]) }).fires, [[157, 37]], 'wrong direction');
  assert.deepEqual(drive(143, a, { touches: drag(5, [[600, 200], [400, 400]]) }).fires, [[157, 37]], 'Appear ignores input');
  const sp = drive(143, a).draws[1].map(opShape);
  assert.deepEqual(sp, [['rect', 0.6], ['sprite', 216, 4, 0, 480, 320], ['sprite', 216, 12, 0, 480, 320]], 'dir 3: slide (216,4) + text (216,12)');
});

test('mini-rush (op144 2277 + 4x op145): N op145 thread slots = N Updates per frame', () => {
  const bars = [[200, 35, 45, 5, 121], [200, 45, 85, 40, 120], [200, 75, 85, 30, 119], [200, 55, 55, 50, 121]];
  const taps = { 14: [336, 288], 24: [432, 544], 32: [720, 544], 45: [528, 352] };
  assert.deepEqual(drive(144, [4, 278, 279, -1], { bars, nupd: 4 }).fires, [[85, 279]]);
  assert.deepEqual(drive(144, [4, 278, 279, -1], { bars, nupd: 1 }).fires, [[240, 279]], 'one slot is a different game');
  const all = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: (k) => (taps[k] ? [['press', ...taps[k]], ['release', ...taps[k]]] : null) });
  assert.deepEqual([all.fires, all.se], [[[70, 278]], [[14, 121], [24, 120], [32, 119], [45, 121]]], 'every bar won -> WIN');
  const centre = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: () => [['press', 480, 320], ['release', 480, 320]] });
  assert.deepEqual([centre.fires, centre.se], [[[85, 279]], [[44, 121]]], 'only bar 4 (528,352) lies within 75 px of the centre');
  const miss = drive(144, [4, 278, 279, -1], { bars, nupd: 4, touches: (k) => (k !== 45 && taps[k] ? [['press', ...taps[k]], ['release', ...taps[k]]] : null) });
  assert.deepEqual(miss.fires, [[116, 279]], 'one failed bar LOSES at once (@0x11e446)');
  assert.deepEqual(all.draws[2].map(opShape), [['rect', 0.6], ['sprite', 84, 0, 0, 336, 288]], 'bar 1 spawns on poll 2 (delay 5)');
  assert.deepEqual(all.draws[13].map(opShape).slice(1), [['sprite', 84, 1, 0, 336, 288], ['sprite', 84, 0, 1, 432, 544]]);
});

test('ExitQTE keeps the [0x1a] spawn timer: a lost mini-rush hands its count to the next one', () => {
  const e = createRoP5QteEngine();
  const lost = drive(144, [2, 278, 279, -1], { bars: [[200, 35, 45, 5, 121], [200, 45, 85, 1000, 120]], nupd: 2, eng: e });
  assert.deepEqual(lost.fires, [[136, 279]]);
  assert.equal(e.spawnTimer, 265, '[0x1a] survives ExitQTE @0x11e2ea');
  const next = drive(144, [1, 278, 279, -1], { bars: [[200, 35, 45, 5, 121]], nupd: 1, eng: e, cap: 1 });
  assert.equal(next.eng.elements.length, 1, '265 > delay 5: the first bar spawns on poll 1');
});

test('activation gates: busy refuses every arm; op145 needs a live mini-rush with a free bar', () => {
  const e = createRoP5QteEngine();
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 0, 'no mini-rush (@0x11dfbc)');
  assert.equal(roP5QteActivate(e, 146, [120, 20, 50, 15, 16, 125], VIEW), 1);
  for (const [op, args] of [[140, [50, 10, 1, 2, 3]], [141, [50, 10, 1, 2, 3]], [142, [50, 1, 2, 3]], [143, [50, 1, 1, 2, 3]], [144, [4, 1, 2, -1]], [146, [1, 1, 1, 1, 1, 1]]]) {
    assert.equal(roP5QteActivate(e, op, args, VIEW), 0, `op${op} while busy`);
  }
  roP5QteExit(e);
  assert.equal(roP5QteActivate(e, 144, [1, 278, 279, 0], VIEW), 1);
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 1);
  assert.equal(roP5QteActivate(e, 145, [200, 35, 45, 5, 121], VIEW), 0, 'added >= bars (@0x11dfc0-ca)');
  const slide = createRoP5QteEngine();
  roP5QteActivate(slide, 143, [100, 0x106, 1, 2, 3], VIEW);
  assert.equal(slide.elements[0].dir, 0, 's8 0x06 > 5 -> direction 0 (@0x11da2e-42)');
});

test('touch parser: a sub-frame tap is a down edge with no level; a press keeps its level across Unlock', () => {
  const p = createRoP5TouchParser();
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  noteRoP5Touch(p, { phase: 'release', x: 30, y: 40 });
  assert.equal(p.status, 0x440);
  unlockRoP5Touch(p);
  assert.equal(p.status, 0);
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  unlockRoP5Touch(p);
  assert.equal(p.status, 0x02, 'bit 2 survives Unlock @0x1b8830');
  noteRoP5Touch(p, { phase: 'release', x: 40, y: 20 }, 100, () => true);
  assert.equal(p.status, 0x600, 'a flick release also raises 0x200 with the release point');
  assert.deepEqual(p.ev[9], { x: 40, y: 20 });
});

test('touch parser contact gate (mfix A-01): orphan move/release and a duplicate down are rejected (@0x1b87b6-0x1b87d6)', () => {
  const p = createRoP5TouchParser();
  noteRoP5Touch(p, { phase: 'moved', x: 480, y: 320 });
  noteRoP5Touch(p, { phase: 'release', x: 480, y: 320 });
  assert.deepEqual([p.status, p.latest, p.down, p.other, p.contact, p.ev], [0, null, null, null, false, {}],
    'no contact [+0xc]: only TDown (type 6) passes');
  noteRoP5Touch(p, { phase: 'press', x: 10, y: 20 });
  noteRoP5Touch(p, { phase: 'press', x: 99, y: 99 });
  assert.deepEqual(p.down, { x: 10, y: 20 }, 'a second TDown returns while the contact is held');
  noteRoP5Touch(p, { phase: 'release', x: 10, y: 20 });
  assert.equal(p.contact, false, 'TUp clears [+0xc] @0x1b880e-10');
  // Engine level: the auditor tapes now LOSE exactly as the guest does.
  const rel = drive(141, [120, 30, 145, 146, 121], { touches: (k) => (k === 21 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([rel.fires, rel.se], [[[175, 146]], []], 'orphan move never latches the held level');
  const mv = drive(143, [120, 1, 36, 37, 44], { touches: (k) => (k === 30 ? [['moved', 480, 320]] : null) });
  assert.deepEqual([mv.fires, mv.se], [[[157, 37]], []], 'slide dir 1: orphan move measures nothing');
  const up = drive(143, [120, 1, 36, 37, 44], { touches: (k) => (k === 30 ? [['release', 480, 320]] : null) });
  assert.deepEqual([up.fires, up.se], [[[157, 37]], []], 'slide dir 1: orphan up measures nothing');
});

test('roP5QteLiveSurface: null while idle; the first Current element is the target', () => {
  const e = createRoP5QteEngine();
  assert.equal(roP5QteLiveSurface(e), null);
  roP5QteActivate(e, 144, [2, 278, 279, -1], VIEW);
  roP5QteActivate(e, 145, [200, 35, 45, 0, 121], VIEW);
  roP5QteActivate(e, 145, [200, 45, 85, 0, 120], VIEW);
  const p = createRoP5TouchParser();
  for (let k = 0; k < 12; k += 1) { roP5QteUpdate(e, p); roP5QteDraw(e, { view: VIEW }); }
  const s = roP5QteLiveSurface(e);
  assert.equal(s.kind, 'mini-rush');
  assert.deepEqual(s.bars, { total: 2, added: 2, spawned: 2 });
  assert.deepEqual(s.targets.map((t) => [t.phase, t.x, t.y, t.r]), [['current', 336, 288, 75], ['appear', 432, 544, 75]]);
  assert.deepEqual(s.target, { x: 336, y: 288, r: 75 });
  assert.deepEqual(s.refusals, []);
});

// ---------------------------------------------------------------------------
// Play-loop wiring (boot.js): the parser feed, the per-slot Update, the Draw stage.
// ---------------------------------------------------------------------------
let depsP = null;
async function loopOf({ streams = null, art = false } = {}) {
  const { buildDeps } = await import('./fixtures/rop5-vm/regen-seams.mjs');
  depsP ??= buildDeps();
  const deps = await depsP;
  let clock = 1000;
  const audioEvents = [];
  const play = deps.createRoP5PlayLoop({
    boot: streams ? { script: { streams }, suspendedOf: () => false, ctx2dOf: () => null } : deps.boot,
    tables: deps.boot.tables,
    audio: {
      playAudioEvent: (ev) => audioEvents.push(ev), tickSound() {},
      snapshot: () => ({ ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })), opt: { vib: 1, bg: 60, eff: 60, voice: 60 } }),
      playUiSound: (s) => ({ id: s }), setOption() {}, playBgmFromSaved: () => ({ state: 'deferred' }),
    },
    surface: { width: 960, height: 640 },
    storage: { getItem: () => null, setItem() {}, removeItem() {} },
    measure: (b, p, l) => (l === 3 ? 14 : 7), now: () => (clock += 16), rng: () => 1, router: null,
    art: art ? deps.art : null,
  });
  play.setChapter(0);
  return { play, audioEvents, deps };
}
let seq = 0;
const touch = (play, phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
const tapLoop = (play, x, y) => { touch(play, 'press', x, y); return touch(play, 'release', x, y); };
/** Fire `block`, answer text before the QTE, call `onPoll(since)` after every
 *  frame from the activation frame (since 0); a touch made after frame
 *  `since` reaches poll since+1. Returns [first 'qte:' event, since, refusal]. */
function walk(play, block, onPoll = null, cap = 900) {
  play.startBlock(block);
  let since = null;
  for (let i = 0; i < cap; i += 1) {
    const f = play.frame();
    if (since === null && f.waits.includes('qte')) since = 0;
    else if (since !== null) since += 1;
    const ev = play.status().events.filter((x) => /^qte:/.test(String(x))).at(-1);
    if (ev) return [ev, since, f.refusal];
    if (f.refusal) return ['refusal', since, f.refusal];
    if (since === null && f.waits.includes('text')) {
      const a = tapLoop(play, 500, 300);
      if (a.verb === 'reveal-skip') { play.frame(); tapLoop(play, 500, 300); }
    }
    if (since !== null && onPoll) onPoll(since, play);
  }
  return ['cap', since, null];
}
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
async function synth(id, op, arg) {
  const { deps } = await loopOf();
  const out = [];
  let prev = -1;
  const push = (o, a = [], argc = 0) => { out.push(o & 0xff, (o >> 8) & 0xff, a.length, prev < 0 ? 0 : prev, 0, 0, 0, argc, ...a); prev = a.length; };
  push(1, u32le(id), 1);
  push(op, arg);
  push(2);
  const streams = new Map(deps.boot.script.streams);
  streams.set(3, { bytes: new Uint8Array(out), bank: out.length, count: 1 });
  return streams;
}

test('[loop] P5-C50 + HL-13: block 2061 paints the QTE on the qte stage from the activation frame', async () => {
  const { play } = await loopOf();
  play.startBlock(2061);
  const f0 = play.frame();
  assert.deepEqual(f0.waits, ['qte']);
  const fx = () => play.sceneView().fx.filter((o) => o.stage === 'qte').map(opShape);
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 0, 0, 192, 320]]);
  const q = play.sceneView().runner.qte;
  assert.deepEqual([q.kind, q.phase, q.target], ['tab', 'appear', { x: 192, y: 320, r: 75 }]);
  assert.ok(Object.isFrozen(play.sessionOf().vmRunnerState()), 'the vm snapshot stays frozen; the merge is a copy');
  for (let k = 1; k <= 5; k += 1) play.frame();
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 0, 4, 192, 320]]);
  for (let k = 6; k <= 12; k += 1) play.frame();
  assert.deepEqual(fx(), [['rect', 0.6], ['sprite', 84, 1, 0, 192, 320]], 'poll 12: Current');
  const plan = planRoP5Scene(play.sceneView());
  assert.deepEqual(plan.ops.filter((o) => o.stage === 'qte').map((o) => [o.kind, o.addr]), [['rect', 0x151686], ['sprite', 0x151686]]);
});

test('[loop] a tab tap through handleTouch wins and sounds the touch SE on channel 2', async () => {
  const { play, audioEvents } = await loopOf();
  const r = walk(play, 2061, (since, p) => { if (since === 19) tapLoop(p, 192, 320); });
  assert.deepEqual(r.slice(0, 2), ['qte:15', 46]);
  assert.match(String(r[2]), /unknown-block:15/, 'standalone: the band-relative win id is not loadable');
  assert.deepEqual(audioEvents.filter((ev) => ev.ch === 2), [{ k: 'play', bus: 1, ch: 2, id: 125, vol: 100, loop: 1, frames: 0 }]);
  assert.ok(play.status().audio.includes('play:1:2:125'));
});

test('[loop] P5-C49: the 1236 -> 100007 timing QTE (q=20) wins only on polls 23..38', async () => {
  for (const [poll, want] of [[22, ['qte:23', 41]], [23, ['qte:22', 40]], [38, ['qte:22', 55]], [39, ['qte:23', 58]]]) {
    const { play } = await loopOf();
    const r = walk(play, 1236, (since, p) => { if (since === poll - 1) tapLoop(p, 480, 320); });
    assert.deepEqual(r.slice(0, 2), want, `tap on poll ${poll}`);
  }
  const { play } = await loopOf();
  assert.deepEqual(walk(play, 1236).slice(0, 2), ['qte:23', 58], 'no tap: the cut budget runs out');
});

test('[loop] P5-C49: op141 release fills only while HELD; op143 slide judges the drag', async () => {
  const rel = await synth(1506, 141, [...u16le(120), ...u16le(30), ...u16le(145), ...u16le(146), ...u32le(121)]);
  let l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s === 19) touch(p, 'press', 480, 320); }).slice(0, 2), ['qte:145', 68]);
  l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s >= 19) tapLoop(p, 480, 320); }).slice(0, 2), ['qte:146', 175]);
  const sl = await synth(1507, 143, [...u16le(120), ...u16le(3), ...u16le(36), ...u16le(37), ...u32le(44)]);
  l = await loopOf({ streams: sl });
  assert.deepEqual(walk(l.play, 1507, (s, p) => {
    if (s === 29) touch(p, 'press', 600, 200);
    if (s === 30) touch(p, 'moved', 500, 300);
    if (s === 31) touch(p, 'moved', 400, 400);
  }).slice(0, 2), ['qte:36', 56]);
  l = await loopOf({ streams: sl });
  assert.deepEqual(walk(l.play, 1507, (s, p) => { if (s === 29) tapLoop(p, 400, 400); }).slice(0, 2), ['qte:37', 157]);
});

test('[loop] S09 U2 + VMF-031: 2277 reads the GameSwitch byte 10 (no fight record) and runs its mini-rush group', async () => {
  const { play } = await loopOf({ art: true });
  const r = walk(play, 2277, null, 1600);
  assert.equal(play.sessionOf().vmRunnerState().fight, null, 'no StartFight ran: the byte is the InitSaveDGameData 10');
  assert.deepEqual(play.status().events.filter((x) => /^14[45]:/.test(x)), ['144:qte', '145:qte', '145:qte', '145:qte', '145:qte']);
  assert.deepEqual(r.slice(0, 2), ['qte:279', 85], 'four op145 slots poll Update 4x per frame; no touch -> LOSE');
  assert.match(String(r[2]), /unknown-block:279/);
});

test('[loop] mfix A-01: an orphan moved through handleTouch does not fill a release QTE', async () => {
  const rel = await synth(1506, 141, [...u16le(120), ...u16le(30), ...u16le(145), ...u16le(146), ...u32le(121)]);
  const l = await loopOf({ streams: rel });
  assert.deepEqual(walk(l.play, 1506, (s, p) => { if (s === 20) touch(p, 'moved', 480, 320); }).slice(0, 2),
    ['qte:146', 175], 'no accepted Down: the parser rejects the move (@0x1b87c4-c8), the q-clock loses');
});

