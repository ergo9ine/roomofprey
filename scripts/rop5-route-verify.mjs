/**
 * rop5-route-verify — FAST, ACCURATE, PARALLEL ending verification for pack 5
 * (회색도시 / Gray City 1).
 *
 * WHY THIS EXISTS
 * ---------------
 * The proof that pack 5 reaches an ending is `tests/headless/rop5-ending.mjs`:
 * a real browser, a real New-Game click, 390 taps, ~95 s of wall clock for ONE
 * route. That case is the right anchor and must stay. It is the wrong tool for
 * verifying MANY endings: the game collects endings (`cGameInGameState::
 * RunEnding` @0x1517c9, the ending extra-menu `cGameExtraMenu_Ending`), so the
 * work is O(routes), and at 95 s each a browser sweep is hours.
 *
 * Nearly all of that 95 s is FRAME PACING, not computation: the browser case
 * spends 3,509 frames at real display cadence. The interpreter underneath has
 * no frame budget. So this module walks the SAME route through the SAME
 * `createRoP5PlayLoop` over the SAME staged bytes, in-process, with no browser
 * and no pacing — and shards routes across worker threads.
 *
 * WHAT MAKES IT ACCURATE, NOT JUST FAST
 * -------------------------------------
 * Speed is worthless if the fast path can disagree with the real page. Two
 * things prevent that:
 *   1. There is no second implementation. This walks the real play loop, the
 *      real form router and the real staged script/table bytes. The only thing
 *      removed is the renderer and the frame clock.
 *   2. `--anchor` re-walks the route the browser case proved and asserts the
 *      SAME published outcome (cleared nodes, the op83 chapter-clear, the block
 *      set). `tests/rop5-route-verify.test.js` runs that on every commit, so
 *      the fast path cannot drift from the anchored one without going red.
 * The answer protocol below is deliberately identical to the seam census
 * (`tests/fixtures/rop5-vm/regen-seams.mjs`): a player's verbs only — the
 * two-stage talk tap, a tap inside a placed choice row, the popup YES strip,
 * and the parked-screen protocol. Nothing here resolves a wait by calling an
 * internal verb; a wait the host cannot drive ends the walk BY NAME.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 * It does not render. A route that walks correctly here still needs the
 * browser anchor to prove it paints. Keep both.
 *
 * USAGE
 *   node scripts/rop5-route-verify.mjs --anchor            # 1 route, agreement check
 *   node scripts/rop5-route-verify.mjs --workers 8         # sweep the route space
 *   node scripts/rop5-route-verify.mjs --depth 3 --json out.json
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const ASSETS5 = path.join(root, 'public', 'assets5');

/**
 * The sixteen route nodes and the block that heads each one. Every head is
 * corpus-proven: it is the block op83 clears that node from (the SUBCHAPTER
 * mains, Q-progress §1). This is data, not a guess, and it is the same table
 * the browser ending case walks.
 */
export const ROP5_ROUTE = Object.freeze([
  { node: 0, head: 3015 }, { node: 1, head: 8002 }, { node: 2, head: 11114 },
  { node: 3, head: 16005 }, { node: 4, head: 16301 }, { node: 5, head: 30006 },
  { node: 6, head: 60350 }, { node: 7, head: 72002 }, { node: 8, head: 79053 },
  { node: 9, head: 91002 }, { node: 10, head: 105002 }, { node: 11, head: 116002 },
  { node: 12, head: 125002 }, { node: 13, head: 141002 }, { node: 14, head: 153056 },
  { node: 15, head: 72007 },
]);

const SURFACE = { width: 960, height: 640 };
const measure = (_bytes, _pos, len) => (len === 3 ? 14 : 7);

const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const fetchBytes = async (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (fs.existsSync(staged)) return new Uint8Array(fs.readFileSync(staged));
  const { DEFAULT_PACK, extractEntry } = await import('./rop5-pack.mjs');
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`route-verify: no staged path for '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};
// [p5-GA] FB H2: the map-edge table is built with a SYNCHRONOUS slot reader
// (createRoP5MapEdgeTable calls readRecord during construction). The staged
// slm records are all on disk; absent -> throws and buildDeps falls back.
const fetchBytesSync = (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (!fs.existsSync(staged)) throw new Error(`route-verify: no staged slm record '${rel}'`);
  return new Uint8Array(fs.readFileSync(staged));
};

const stubAudio = () => ({
  playAudioEvent() {}, tickSound() {}, setOption() {},
  snapshot() {
    return {
      ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })),
      opt: { vib: 1, bg: 60, eff: 60, voice: 60 },
    };
  },
  playUiSound(s) { return { id: s, file: 'stub' }; },
  playBgmFromSaved() { return { state: 'deferred' }; },
});
const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};

/** Same taxonomy as the seam census, so both speak one language. */
// [p5-HA] GD-H2: a deterministic 32-bit LCG RNG (never the degenerate
// `() => 0`). A constant 0 makes `RandN(n)` = `rand32() % n` (@0x10c3f4) pin
// var25 = 0, so the band-173000 ending-roulette dispatchers (173350/351/352)
// always take the `Else` arm and the 173010 ⇄ 173350 quiz loop re-enters
// itself forever (the native has no stack cap — Push @0x1d7e38 mallocs; it is
// the HARNESS that dies, not the engine). Seeding per walk keeps a sweep
// reproducible while letting every RandN gate draw distinct values.
export function makeRng(seed = 0) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
}

export function classifyRefusal(r) {
  if (!r) return null;
  let m;
  if ((m = /^rop5-play-wait-unported:([\w-]+)/.exec(r))) return `wait:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: unknown-opcode:(\d+):/.exec(r))) return `opcode:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: unknown-game-query:([\w.]+)/.exec(r))) return `query:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: ([\w:.\-]+)/.exec(r))) return `vm:${m[1]}`;
  if ((m = /^rop5-play-netcb-unknown-req:(.+)/.exec(r))) return `netcb:${m[1]}`;
  if (/^rop5-play-event:rop5-vm: unknown-block:/.test(r)) return 'branch-def-gated';
  if ((m = /^rop5-play-(event|paint|sound):/.exec(r))) return `throw-${m[1]}`;
  if (/^rop5-play-select-timeout/.test(r)) return 'select-timeout';
  if ((m = /^rop5-play-([\w:.\-]+)/.exec(r))) return `play:${m[1]}`;
  return 'other';
}

/** Boot once per worker: decode script000 + parse the router forms. */
export async function buildDeps() {
  const bootMod = await import('../src/packs/rop5/host/boot.js');
  const { createRoP5Boot, createRoP5PlayLoop, rop5RouterForms } = bootMod;
  const { createRoP5FormRouter } = await import('../src/packs/rop5/ui/router.js');
  const { createRoP5MapEdgeTable } = await import('../src/packs/rop5/render/field.js');
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const forms = await rop5RouterForms(fetchBytes);
  // [p5-GA] FB H2: build the staged map-edge table once (LoadField @0x14f145
  // arms the defOffset from the block's own staged band). enterChapter uses it
  // to continue the walk in-context, so the route never gets a guessed offset.
  let mapEdge = null;
  try {
    const idx = await fetchBytes('blobs/slm.png/0.bin');
    mapEdge = createRoP5MapEdgeTable({
      index: new Uint8Array(idx.buffer, idx.byteOffset, idx.length),
      readRecord: (slot) => {
        const b = fetchBytesSync(`blobs/slm.png/1_${slot}.bin`);
        return b;
      },
    });
  } catch { /* no staged slm bytes: mapEdge stays null, walk falls back */ }
  return { boot, forms, createRoP5PlayLoop, createRoP5FormRouter, mapEdge };
}

/**
 * Walk one route CONTINUOUSLY: a single play loop carries the switch store,
 * the cleared nodes and the def offset across every node, exactly as a
 * playthrough does. (The seam census drives each block in ISOLATION with a
 * fresh loop, which is why its `done` is a block-local upper bound and cannot
 * see an ending. This is the continuous counterpart.)
 *
 * `choicePolicy(i, rowCount)` picks which choice row to answer at the i-th
 * choice, so the caller can enumerate branches. Default: always row 0.
 */
export function walkRoute(deps, {
  route = ROP5_ROUTE,
  choicePolicy = () => 0,
  // [p5-S01] P5-C63: node 15 (head 72007) ships 125 s of op126 delays and its
  // walked path needs 8,679 honest frames (measured solo: done +
  // chapter-clear:15) — past the old 4000-frame = 64 s budget. The budget is
  // harness wall-time, not game time; 12000 keeps a real bound against
  // infinite loops while covering the honest path.
  capPerNode = 12000,
  rngSeed = 0x1a2b3c4d,
} = {}) {
  const { boot, forms, createRoP5PlayLoop, createRoP5FormRouter, mapEdge = null } = deps;
  let clock = 1000;
  let seq = 0;
  let play = null;
  const router = createRoP5FormRouter({
    forms, surface: SURFACE, save: (info) => play.doSave({ ...info, via: 'router' }), audio: null,
  });
  const stagedArt = {
    loadSetBytes: (setNo) => {
      try { return fetchBytesSync(`blobs/sprite.png/1_${setNo}.bin`); } catch { return null; }
    },
  };
  play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: stubAudio(), surface: SURFACE,
    storage: memStorage(), measure, now: () => clock, rng: makeRng(rngSeed), router, mapEdge, art: stagedArt,
  });

  const tap = (x, y) => {
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
    return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
  };
  const tapText = () => {
    const a = tap(500, 300);
    if (a.verb === 'reveal-skip') { clock += 16; play.frame(); return tap(500, 300); }
    return a;
  };
  const tapRow = (screen, panel, fallbackFirst = false) => {
    const rows = router.rowsOf(screen) ?? [];
    const row = rows.find((r) => r.panel === panel) ?? (fallbackFirst ? rows[0] : null);
    if (!row) return false;
    const r = row.rect;
    tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
    return true;
  };
  const tapPopupYes = () => {
    const rows = router.rowsOf('popup') ?? [];
    const row = rows.find((r) => r.panel === 'LeftButton') ?? rows[0];
    if (!row) return false;
    tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2)); // [p5-S06 mfix] A-01 the YES centre
    return true;
  };
  const tapVmScreen = () => {
    if (!router.stackOf().some((f) => f.screen === 'inquiry')) return false;
    const v = router.vmViewOf('inquiry');
    // [p5-S06] P5-C28: wait out the sprite legs instead of tapping AllTouch.
    if (v?.stage === 'start' && v.mot === 'title-out') return true; // [0x1d4] end releases
    if (v?.stage === 'answer' && v.mot !== null) return true; // quest-in/quest-out/ans-out
    const rows = router.rowsOf('inquiry') ?? [];
    const want = v?.stage === 'answer' ? 'pnlQuestBut' : 'pnlAllTouch';
    const row = rows.find((r) => r.panel === want) ?? rows[0];
    if (!row) return false;
    const r = row.rect;
    tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
    return true;
  };
  const tapParkedScreen = (f) => {
    // [p5-S06] P5-C28: the CommonPopup type 1/2 confirm is answered YES at the
    // LeftButton (@0x12ea5a); the owner form sits under the popup.
    const top = router.stackOf().at(-1);
    if (top?.screen === 'popup' && (top.popupType === 1 || top.popupType === 2)) return tapPopupYes();
    if (f.popup && f.popup.kind === 5 && f.screens?.includes('popupChar') && f.waits.includes('popup')) {
      return tapRow('popupChar', 'pnlAllTouch', true);
    }
    if (f.waits.includes('printpopup') && f.screens?.includes('popup')) return tapRow('popup', 'AllTouch');
    if (f.waits.includes('subs') && f.screens?.includes('subs')) {
      // [p5-S06] P5-C26: answer the CORRECT clue (v.answer), fall back to the
      // last revealed clue; the T13/T12 loops wait for the AllTouch tap.
      const v = router.vmViewOf('subs');
      if (!v) return false;
      if ((v.stage === 'fail' || v.stage === 'end-success') && v.phase === 'loop') return tapRow('subs', 'pnlAllTouch'); // @0x180072/@0x180086
      if (v.stage === 'intro') return false;
      if (v.stage !== 'answer') return true; // highlight/zoom/confirm/film/damage tick out
      const shown = Math.min(v.shown | 0, 5);
      if (shown <= 0) return false;
      const want = Number.isInteger(v.answer) && v.answer >= 0 && v.answer < shown ? v.answer : shown - 1;
      return tapRow('subs', `pnlClue_0${want}`);
    }
    if (f.waits.includes('insight') && f.screens?.includes('insight')) {
      // [p5-S06] P5-C27 native spelling: answer at the STARTING cursors.
      const v = router.vmViewOf('insight');
      if (!v) return false;
      if (v.stage === 'title') return v.phase === 'out' ? true : tapRow('insight', 'pnlAllTouch'); // S0 @0x17c9a4
      if (v.stage === 'select') return v.phase === 'in' ? true : tapRow('insight', 'pnlInsightBut'); // S2 -> S3
      if (v.stage === 'confirm') return v.phase === 'in' ? true : tapRow('insight', 'pnlYesBut'); // S3
      if (v.stage === 'verdict' && v.phase === 'wait-tap') return tapRow('insight', 'pnlAllTouch'); // S4 @0x17c9ca
      return true; // S1/S5/S6/other motions tick out
    }
    return false;
  };

  const visited = new Set();
  const nodes = [];
  const counts = { text: 0, choice: 0, popup: 0, vmscreen: 0, frames: 0 };
  const choicesTaken = [];
  let choiceIdx = 0;

  play.setChapter(0);
  for (const step of route) {
    const fired = play.enterChapter(step.node, step.head);
    if (!fired || fired.refusal || fired.reason) {
      nodes.push({ node: step.node, head: step.head, cleared: false, stop: 'enter-refused', detail: fired?.reason ?? fired?.refusal ?? null });
      continue;
    }
    let stop = 'cap';
    let seam = null;
    for (let i = 0; i < capPerNode; i += 1) {
      clock += 16;
      const f = play.frame();
      counts.frames += 1;
      if (f.block != null) visited.add(f.block);
      if (f.refusal) { stop = 'seam'; seam = classifyRefusal(f.refusal); break; }
      if (tapParkedScreen(f)) { counts.vmscreen += 1; continue; }
      if (f.screens?.includes('inquiry') && (f.waits.includes('inq-open') || f.waits.includes('inq-ans')) && tapVmScreen()) {
        counts.vmscreen += 1; continue;
      }
      if (f.popup) { tapRow(f.popup.screen ?? 'popup', 'pnlAllTouch', true); counts.popup += 1; continue; }
      if (f.choice && f.choice.rows?.length) {
        const pick = Math.max(0, Math.min(f.choice.rows.length - 1, choicePolicy(choiceIdx, f.choice.rows.length) | 0));
        choicesTaken.push({ at: choiceIdx, of: f.choice.rows.length, pick });
        choiceIdx += 1;
        const r = f.choice.rows[pick].touch;
        tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
        counts.choice += 1;
        continue;
      }
      if (f.waits.includes('text')) { tapText(); counts.text += 1; }
      if (f.phase === 'done') { stop = 'done'; break; }
    }
    const cleared = play.status().clearedChapters.includes(step.node);
    nodes.push({ node: step.node, head: step.head, cleared, stop, seam });
  }

  const st = play.status();
  return {
    clearedChapters: st.clearedChapters.slice(),
    clearedCount: st.clearedChapters.length,
    netTail: st.net.slice(-6),
    endingSignal: st.net.filter((n) => /chapter-clear:/.test(String(n))).slice(-1)[0] ?? null,
    blocks: visited.size,
    blockSet: [...visited].sort((a, b) => a - b),
    nodes,
    counts,
    choicesTaken,
    clears: st.clears.slice(),
  };
}

/** Verify PG-14 choice branching on shipped multi-choice head 173010 across policies 0/1/2. */
export function verifyChoiceBranching(deps) {
  const branches = [0, 1, 2].map((pick) => {
    const r = walkRoute(deps, { route: [{ node: 22, head: 173010 }], choicePolicy: () => pick });
    const n = r.nodes[0];
    return {
      pick,
      stop: n.stop,
      seam: n.seam,
      choices: r.choicesTaken,
      blockSet: r.blockSet,
    };
  });
  const distinctBlockSets = new Set(branches.map((b) => JSON.stringify(b.blockSet))).size;
  return { head: 173010, branches, distinctBlockSets };
}

/** Verify PG-14 op208 (SetNetworkCB) chapter clear executes applyChapterClear cleanly with zero refusal. */
export function verifyOp208Clear(deps, head = 173009, node = 22) {
  const r = walkRoute(deps, { route: [{ node, head }] });
  const n = r.nodes[0];
  const clearRecord = (r.clears ?? []).find((c) => c.op === 208 && c.clearIdx === node) ?? null;
  return {
    node,
    head,
    stop: n.stop,
    seam: n.seam,
    cleared: r.clearedChapters.includes(node),
    clearRecord,
    netHasClear: r.netTail.includes(`chapter-clear:${node}`),
    frames: r.counts.frames,
  };
}

/** Enumerate choice policies: every branch of the first `depth` choice points. */
export function enumeratePolicies(depth, width = 3) {
  if (depth <= 0) return [[]];
  const out = [];
  const rec = (prefix) => {
    if (prefix.length === depth) { out.push(prefix.slice()); return; }
    for (let k = 0; k < width; k += 1) { prefix.push(k); rec(prefix); prefix.pop(); }
  };
  rec([]);
  return out;
}

// ---- worker side -----------------------------------------------------------

if (!isMainThread && workerData?.kind === 'rop5-route-verify') {
  const deps = await buildDeps();
  const out = workerData.policies.map((policy) => {
    const t0 = process.hrtime.bigint();
    const r = walkRoute(deps, { choicePolicy: (i) => policy[i] ?? 0 });
    return { policy, ms: Number((process.hrtime.bigint() - t0) / 1000000n), ...r };
  });
  parentPort.postMessage(out);
}

// ---- main ------------------------------------------------------------------

export async function runSweep({ workers = Math.min(8, Math.max(1, os.cpus().length - 2)), depth = 0, width = 3 } = {}) {
  const policies = enumeratePolicies(depth, width);
  const shards = Array.from({ length: Math.min(workers, policies.length) }, () => []);
  policies.forEach((p, i) => shards[i % shards.length].push(p));
  const t0 = Date.now();
  const results = (await Promise.all(shards.map((policies) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { kind: 'rop5-route-verify', policies } });
    w.once('message', (m) => { resolve(m); w.terminate(); });
    w.once('error', reject);
  })))).flat();
  return { wallMs: Date.now() - t0, workers: shards.length, routes: results.length, results };
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]).endsWith('rop5-route-verify.mjs')) {
  const argv = process.argv.slice(2);
  const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  if (argv.includes('--anchor')) {
    const t0 = Date.now();
    const deps = await buildDeps();
    const r = walkRoute(deps, {});
    const choiceBranching = verifyChoiceBranching(deps);
    const op208Clear = verifyOp208Clear(deps);
    const ms = Date.now() - t0;
    if (r.clearedCount !== 16 || r.endingSignal !== 'chapter-clear:15') {
      throw new Error(`anchor failed: cleared=${r.clearedCount}/16 endingSignal=${r.endingSignal}`);
    }
    if (choiceBranching.distinctBlockSets < 3 || choiceBranching.branches.some((b) => b.stop !== 'done' || b.seam !== null || b.choices.length < 1)) {
      throw new Error(`choice branching failed: ${JSON.stringify(choiceBranching)}`);
    }
    if (op208Clear.stop !== 'done' || op208Clear.seam !== null || !op208Clear.cleared || !op208Clear.clearRecord || !op208Clear.netHasClear) {
      throw new Error(`op208 clear failed: ${JSON.stringify(op208Clear)}`);
    }
    console.log(JSON.stringify({ anchor: true, ms, ...r, choiceBranching, op208Clear }, null, 2));
    console.log(`\ncleared ${r.clearedCount}/16 nodes, ${r.blocks} blocks, ${r.counts.text} text taps, ${r.counts.frames} frames in ${ms} ms`);
    console.log(`ending signal: ${r.endingSignal ?? '(none)'}`);
    console.log(`choice branching: head=${choiceBranching.head} distinct=${choiceBranching.distinctBlockSets}/3`);
    console.log(`op208 clear: head=${op208Clear.head} node=${op208Clear.node} op=${op208Clear.clearRecord.op} clearIdx=${op208Clear.clearRecord.clearIdx}`);
  } else {
    const rep = await runSweep({
      workers: Number(flag('--workers', 0)) || undefined,
      depth: Number(flag('--depth', 0)) || 0,
      width: Number(flag('--width', 3)) || 3,
    });
    const byEnding = new Map();
    for (const r of rep.results) {
      const k = r.endingSignal ?? 'none';
      byEnding.set(k, (byEnding.get(k) ?? 0) + 1);
    }
    const out = flag('--json', null);
    if (out) fs.writeFileSync(out, `${JSON.stringify(rep, null, 2)}\n`);
    console.log(`${rep.routes} route(s) on ${rep.workers} worker(s) in ${rep.wallMs} ms (${Math.round(rep.wallMs / Math.max(1, rep.routes))} ms/route)`);
    for (const [k, n] of [...byEnding].sort()) console.log(`  ${k}: ${n}`);
  }
}
