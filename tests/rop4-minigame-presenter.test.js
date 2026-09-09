// The minigame presenter lifecycle: src/ui/rop4/minigame.js over src/game/rop4/minigame4/*
// (the bodies themselves are replayed against the shipped code under Unicorn by
// tests/rop4-parity-minigames.test.js). This file proves the frame wiring with the real
// staged art: the native state-2 DrawDefSingle tail (sidebar + give-up button,
// EventMgr::DrawDefSingle @0x7eed8 via GameFrame::PostRender @0x96338) and the
// FinishMiniGame first-wins + synchronous free (EventMgr::FinishMiniGame @0x89810 /
// FreeMiniGame @0x84864): a give-up during the win-settle frame must latch loss.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMinigamePresenter } from '../src/ui/rop4/minigame.js';
import { createUmRand } from '../src/game/rop4/umrand4.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const regionsOf = (ops) => ops.filter((o) => o.op === 'region' || o.op === 'region2');
const hex = (ids) => ids.map((s) => `0x${s.toString(16)}`);

async function open() {
  let t = 1000;
  const sounds = [];
  const pres = await createMinigamePresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  // the caller-owned clock advances one applied FPS period per native frame (fresh trunc(1000/30) = 33 ms), like framehost.step()
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += Math.trunc(1000 / 30); ops = pres.step(); } return ops; };
  const tap = (x, y) => { pres.pointer('press', x, y); step(); pres.pointer('release', x, y); step(); };
  const begin = (gameIdx, { str = null, rand = null } = {}) => pres.begin({
    gameIdx, str, getSwitchEvent: () => 0, rand: rand ?? createUmRand(1),
    sinks: { sound: (id) => sounds.push(id) },
  });
  return { pres, sounds, step, tap, begin };
}

/** BFS-solve the dealt Block board with real taps (verify-muse-codex repro-bd02 route). */
async function solveBlock(h) {
  const { pres, tap } = h;
  await h.begin(0);
  h.step();
  const mg = pres.mg;
  const cell = (a, b) => mg.m.s8(0xe9 + 3 * a + b);
  const goal = (s) => s[0] === 1 && s[1] === 4 && s[2] === 7 && s[3] === 2 && s[4] === 5 && s[5] === 8 && s[6] === 3 && s[7] === 6;
  const key = (s) => s.join(',');
  const start = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => cell(Math.trunc(k / 3), k % 3));
  const prev = new Map([[key(start), null]]);
  const q = [start];
  let found = goal(start) ? start : null;
  while (q.length && !found) {
    const s = q.shift();
    const gi = s.indexOf(0);
    const ga = Math.trunc(gi / 3); const gb = gi % 3;
    for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const na = ga + da; const nb = gb + db;
      if (na < 0 || na > 2 || nb < 0 || nb > 2) continue;
      const s2 = [...s]; const ni = na * 3 + nb;
      s2[gi] = s2[ni]; s2[ni] = 0;
      const k = key(s2);
      if (prev.has(k)) continue;
      prev.set(k, { from: key(s), tap: [na, nb] });
      if (goal(s2)) { found = s2; break; }
      q.push(s2);
    }
  }
  assert.ok(found, 'the seed-1 board is solvable');
  const moves = [];
  for (let k = key(found); prev.get(k); k = prev.get(k).from) moves.unshift(prev.get(k).tap);
  const PX = [100, 180, 260]; const PY = [50, 110, 170];
  for (const [a, b] of moves) tap(PX[a], PY[b]);
  return moves.length;
}

test('minigame frame 1 paints the sidebar and give-up singles after the puzzle (DrawDefSingle @0x7eed8 scene-1 tail)', async () => {
  const h = await open();
  await h.begin(0);
  const recs = regionsOf(h.step()).map((o) => o.rec);
  assert.ok(recs.includes('df2166_0'), 'the Block puzzle still draws (preRender)');
  assert.ok(recs.includes('df1893_0'), 'comp 6 sidebar single is painted');
  assert.ok(recs.includes('df1896_0'), 'comp 0x13 give-up single is painted');
  const lastPuzzle = recs.lastIndexOf('df2166_0');
  const firstUi = Math.min(recs.indexOf('df1893_0'), recs.indexOf('df1896_0'));
  assert.ok(lastPuzzle >= 0 && firstUi >= 0 && lastPuzzle < firstUi, 'puzzle (PreRender) precedes the UI singles (PostRender tail)');
});

test('the painted give-up button is live, then goes dark with the freed puzzle (single(0x13,false) @0x848b8)', async () => {
  const h = await open();
  await h.begin(0);
  h.step();
  const n0 = h.sounds.length;
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'MiniGame::onReleasedComponent @0xafbb8 -> FinishMiniGame(false)');
  assert.deepEqual(hex(h.sounds.slice(n0)), ['0x656'], 'the give-up sound only');
  const recs = regionsOf(h.step()).map((o) => o.rec);
  assert.ok(!recs.includes('df1896_0'), 'the back single is off after FreeMiniGame');
  assert.ok(recs.includes('df1893_0'), 'the sidebar comp 6 stays single');
  assert.ok(!recs.includes('df2166_0'), 'the freed puzzle no longer renders');
});

test('give-up during the Block win-settle frame latches loss (first FinishMiniGame wins @0x89810)', async () => {
  const h = await open();
  const moves = await solveBlock(h);
  assert.equal(moves, 10, 'the seed-1 solution length is pinned');
  const mg = h.pres.mg;
  assert.equal(mg.m.s8(0xe8), 2, 'the win is pending (phase 2)');
  assert.equal(mg.m.u8(0xe), 0, 'MiniGame_Result has not run yet');
  assert.equal(h.pres.takeVerdict(), null, 'no verdict before the give-up');
  const n0 = h.sounds.length;
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'native: loss (the free stops the pending win)');
  assert.deepEqual(hex(h.sounds.slice(n0)), ['0x656'], 'no win sound 0x673 after the free');
  assert.equal(h.pres.mg, null, 'the object is detached ([ev+0xf0] = 0)');
  assert.equal(h.pres.isOpen, false);
  h.step(3);
  assert.equal(h.pres.takeVerdict(), null, 'nothing pending can overwrite the latched loss');
  assert.equal(h.sounds.length, n0 + 1, 'the detached object stays silent');
});

test('give-up during the keypad win hold latches loss (scene 25 answer 12369#)', async () => {
  const h = await open();
  const str = Uint8Array.from('12369#', (ch) => ch.charCodeAt(0) & 0xff);
  await h.begin(8, { str, rand: { next: () => 0 } });
  h.step();
  const m = h.pres.mg.m;
  const tapKey = (n) => {
    const x = [140, 185, 225][(n - 1) % 3];
    const y = [110, 143, 172, 200][Math.trunc((n - 1) / 3)];
    h.pres.pointer('press', x, y);
    h.pres.pointer('release', x, y);
    h.step();
    for (let i = 0; i < 8 && m.s8(0xfb) !== -1; i += 1) h.step();
  };
  for (const n of [1, 2, 3, 6, 9, 12]) tapKey(n);
  let guard = 0;
  while (!(m.s8(0x12b) === 5 && m.u8(0x12c) === 15) && guard++ < 60) h.step();
  assert.equal(m.s8(0x12b), 5, 'armed in the phase-5 win hold');
  assert.equal(m.u8(0x12c), 15);
  assert.equal(h.pres.takeVerdict(), null, 'no verdict before the give-up');
  const n0 = h.sounds.length;
  h.pres.pointer('press', 380, 220);
  h.step();
  h.pres.pointer('release', 380, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'native: loss + event d9, not win + d8');
  assert.ok(!h.sounds.slice(n0).includes(0x673), `no win sound after the free (tail ${hex(h.sounds.slice(n0))})`);
  assert.ok(h.sounds.slice(n0).includes(0x656), 'the give-up sound plays');
  assert.equal(h.pres.mg, null, 'the object is detached');
});

test('a settled win is not overwritten by a later give-up tap (second finish is a no-op)', async () => {
  const h = await open();
  await solveBlock(h);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: true }, 'phase 2 settles the win on the next frame');
  const n0 = h.sounds.length;
  assert.ok(h.sounds.includes(0x673), 'the win sound plays');
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step(2);
  assert.equal(h.pres.takeVerdict(), null, 'no second verdict (native f4=2 never reaches MiniGame::onReleasedComponent)');
  assert.equal(h.sounds.length, n0, 'no give-up sound after the free');
});
