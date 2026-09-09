/** RoP4 pack-4 endings 30..39 — real-input drive scripts proven on the pack VM (job rop4-play-routes-E4).
 *
 *  Node-only (no browser, no shared registries). Per ending:
 *   - the frozen op111 site re-found bytes-in-chunk (derive.mjs method),
 *   - the arrival leg driven through PLAYER-FACING verbs only on a fresh
 *     RoP4GameSession built the way _replay.mjs builds it (loadMap ONLY at
 *     the documented bank-entry boundary; then dispatchEvent(2|255) hot-spot
 *     verb, resolveQte product verdict, respondSelect, dismissItemPopup,
 *     resolveGameOver/resolveCredits host releases, advanceDialogue, tick —
 *     NEVER a bank writer, NEVER applySatisfiers),
 *   - where the gate cond has no port dispatcher, the gate dispatch is a
 *     NAMED stand-in (test name + detail say so; the ending is GUARD-HELD in
 *     tests/fixtures/rop4-routes/play/ending-N.json, never PLAYABLE),
 *   - the component seal: from the title boot set {0,48(purchased),163} the
 *     player-dispatchable closure never reaches any E4 host bank/scene.
 *
 *  Report: .analysis/rop4/audit/E4-routes.md. Frozen corpus read, never edited.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { doorsOf, zonesOf } from '../src/game/rop4/mapfile4.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { ROP4_ENDING_LAYOUT, getSwitchSitu4 } from '../src/game/rop4/state4.js';
import { ROP4_ROUTE_TABLE } from '../src/game/rop4/vm-rop4.js';
import { loadReplayScenario, freshReplaySession, loadRoute } from './fixtures/rop4-routes/_replay.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const scenario = loadReplayScenario();
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'maps.json'), 'utf8'));
const byMapFile = new Map(mapsJson.maps.map((e) => [e.assetId, e.map]));

const s16 = (lo, hi) => (lo & 0xff) | ((hi & 0xff) << 8);
const hexb = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
const ENDINGS = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39];

/** Player-facing pump: releases waits through their host seams; never answers
 *  select/route/qte/minigame (those are the SCRIPT's steps, asserted per case). */
function pumpToIdle(s, log, opts = {}) {
  let guard = 0;
  for (;;) {
    if (s.error) throw new Error(`${log.label ?? ''} VM halt at wait=${s.wait}: ${s.error.message}`);
    const idle = s.wait === null && s.funcQueue.length === 0 && s.rop4PendingGoto == null && s.pendingMapId == null;
    if (idle) return;
    guard += 1;
    assert.ok(guard <= 200000, `${log.label ?? ''} pump budget exceeded (wait=${s.wait})`);
    switch (s.wait) {
      case 'dialogue':
        s.advanceDialogue();
        log.dialogues += 1;
        break;
      case 'itemPopup':
        s.dismissItemPopup();
        log.itemPopups += 1;
        break;
      case 'showTitle':
        s.advanceShowTitle();
        log.showTitles += 1;
        break;
      case 'gameover':
        if (!opts.holdGameover) {
          s.resolveGameOver(); // FreeGameOver @0x809a0 (+0x141:=0xFF @0x809b8) — boot/app host seam
          log.gameovers += 1;
        }
        break;
      case 'credits':
        if (!opts.holdCredits) {
          s.resolveCredits(); // Draw-side FreeStaff @0x7ff90 (+0x77c:=0 @0x7ffbc) — render host seam
          log.credits += 1;
        }
        break;
      case 'qte':
        if (opts.qteVerdict !== undefined) {
          s.resolveQte(opts.qteVerdict); // product verdict lane (rop4FeedVerdict -> resolveQte)
          log.qtes.push(opts.qteVerdict);
          if (opts.qteOnce !== false) opts.qteVerdict = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected QTE park (no scripted verdict)`);
        }
        break;
      case 'select':
        if (opts.selectAnswer !== undefined) {
          s.respondSelect(opts.selectAnswer); // SetSelectOkKey @0x85990 commit+release (host tap seam)
          log.selects.push(opts.selectAnswer);
          opts.selectAnswer = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected select park (no scripted answer)`);
        }
        break;
      case 'route':
        if (opts.routeAnswer !== undefined) {
          s.respondRoute(opts.routeAnswer); // DrawPostRouteSelect @0x82140 commit -> CheckAndDoEvent(255,dst)
          log.routes.push(opts.routeAnswer);
          opts.routeAnswer = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected route park (no scripted answer)`);
        }
        break;
      default:
        s.tick(opts.clockMs ?? null); // delay/yield/tone/cutin/camera/battleCheck parks + op35/op45 tails
        if (opts.clockMs != null) opts.clockMs += 25; // the 25 ms pump lane (H5 rop4SurfaceTick)
        log.ticks += 1;
        break;
    }
  }
}

function freshLog(label) {
  return { label, dialogues: 0, itemPopups: 0, showTitles: 0, gameovers: 0, credits: 0, qtes: [], selects: [], routes: [], ticks: 0 };
}

function assertUnlock(s, N, log, detail) {
  const fx = s.effects.filter((e) => e.type === 'ending' && e.endingId === N);
  const bit = getSwitchEnd(s.profile, N, ROP4_ENDING_LAYOUT);
  assert.equal(fx.length, 1, `ending ${N}: exactly one ending effect with id ${N} (${JSON.stringify(log)}) ${detail ?? ''}`);
  assert.equal(bit, 1, `ending ${N}: profile end-bit set via SetSwitchEnd @0x92f7c path (got ${bit})`);
  return { fx: fx[0], bit };
}

function siteOf(N) {
  const route = loadRoute(N);
  assert.equal(route.status, 'VERIFIED-STATIC', `frozen fixture ${N} must stay VERIFIED-STATIC`);
  const { site } = route;
  const rec = site.bank === 'scene' ? scenario.byScene.get(site.scene) : scenario.bySystem.get(site.asset);
  assert.ok(rec, `ending ${N}: host bank ${site.bank}:${site.bank === 'scene' ? site.scene : site.asset} present`);
  const chunk = rec.functions.chunks.find((c) => c.id === site.funcChunk);
  assert.ok(chunk, `ending ${N}: F${site.funcChunk} present`);
  assert.equal(chunk.hex.slice(site.byteOffset * 2, site.byteOffset * 2 + 4), site.rawHex, `ending ${N}: raw bytes at the site`);
  const ins = decodeRoP4Function(chunk.hex, { mapId: rec.id, chunkId: chunk.id });
  const hit = ins.find((i) => i.offset === site.byteOffset);
  assert.ok(hit && hit.opcode === 111 && hit.operands[0] === N, `ending ${N}: op111[${N}] decoded bytes-in-chunk at F${site.funcChunk}@${site.byteOffset}`);
  return { route, site, rec, ins };
}

function placementEvts(mapFile) {
  const d = byMapFile.get(mapFile);
  if (!d) return null;
  return new Set([...doorsOf(d), ...zonesOf(d)].map((x) => x.evtIdx).filter((e) => Number.isInteger(e) && e >= 0));
}

function armFuncs(rec, cid) {
  const cc = rec.conditions.chunks.find((c) => c.id === cid);
  if (!cc) return [];
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(hexb(cc.hex), rec.functions.chunks.length, { mapId: rec.id, chunkId: cid }, ROP4_GEOMETRY);
  } catch {
    return [];
  }
  const out = [];
  const walk = (l, preds) => {
    for (const n of l) {
      if (n.kind === 'func') out.push({ preds: preds.slice(), f: n.id });
      else if (n.kind === 'cond') preds.push(n.code);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return out;
}

// ---- seal fixpoint helpers -------------------------------------------------

/** Pred classes closed for the seal (never assume): 5 endBit (fresh profile),
 *  8 checkParamValue (save record +0x13B1 only), 4/9 context bytes (NO in-port
 *  writer located), 15 hardFalse. Everything else generous-OPEN (cond 0 =
 *  purchased boot, 3/10/11/1/2/6/7/14/18 = walk-satisfiable classes). */
const SEAL_CLOSED = new Set([4, 5, 8, 9, 15]);
function armOpen(preds) {
  return preds.every((code) => !SEAL_CLOSED.has(code));
}

function funcNavs(rec, fid) {
  const chunk = rec.functions.chunks.find((c) => c.id === fid);
  if (!chunk) return { targets: [], events: [] };
  let ins;
  try {
    ins = decodeRoP4Function(chunk.hex, { mapId: rec.id, chunkId: fid });
  } catch {
    return { targets: [], events: [] };
  }
  const targets = [];
  const events = [];
  for (const i of ins) {
    if (i.opcode === 80) targets.push(s16(i.operands[0], i.operands[1] ?? 0));
    else if (i.opcode === 35) {
      const e = i.operands[0] & 0xff;
      if (e !== 0xff) events.push(e);
    } else if (i.opcode === 38) {
      events.push(i.operands[4] & 0xff, i.operands[5] & 0xff);
    } else if (i.opcode === 34) {
      events.push(i.operands[2] & 0xff, i.operands[3] & 0xff);
    } else if (i.opcode === 41) {
      const row = ROP4_ROUTE_TABLE[i.operands[0] & 0xff];
      if (row) events.push(...row.dsts);
    } else if (i.opcode === 44) {
      if (s16(i.operands[0], i.operands[1] ?? 0) > 0) events.push(3); // zero handoff id (@0x92854 CheckAndDoEvent(-1,3))
    } else if (i.opcode === 46) {
      events.push(i.operands[2] & 0xff); // programmed expiry event (corpus: 3 at every site)
    }
  }
  return { targets, events: [...new Set(events)].filter((e) => e !== 0xff) };
}

// ---- cases ----------------------------------------------------------------

test('E4 sites 30..39: every frozen op111 site re-found bytes-in-chunk (derive method)', () => {
  for (const N of ENDINGS) siteOf(N);
});

test('E4 fixtures: play/ scripts for 30..39 are well-formed and site-consistent', () => {
  for (const N of ENDINGS) {
    const raw = fs.readFileSync(path.join(PLAY, `ending-${N}.json`), 'utf8');
    assert.ok(!raw.includes('\ufffd'), `ending-${N}.json must be mojibake-free`);
    const j = JSON.parse(raw);
    assert.equal(j.ending, N);
    assert.equal(j.source, `ending-${N}.json`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(j.status), `ending ${N}: honest status, got ${j.status}`);
    assert.equal(j.corpusStatus, 'VERIFIED-STATIC');
    assert.ok(Array.isArray(j.steps) && j.steps.length > 0, `ending ${N}: steps present`);
    assert.ok(j.steps.every((s) => ['title', 'scene', 'wait', 'bank'].some((k) => String(s.at).startsWith(k))), `ending ${N}: every step names its at`);
    assert.ok(Array.isArray(j.guards) && j.guards.every((g) => g.kind && g.id && g.satisfiedBy), `ending ${N}: guards carry kind+id+satisfiedBy`);
    assert.ok(j.terminal && j.terminal.site && ['quicksave', 'gameover', 'credits'].includes(j.terminal.presentation) && j.terminal.returnBy === 'state', `ending ${N}: terminal shape`);
    const { site } = siteOf(N);
    assert.deepEqual(j.terminal.site, site, `ending ${N}: terminal.site equals the frozen site`);
    assert.ok(j.steps.some((s) => JSON.stringify(s.expect).includes(`"ending": ${N}`) || JSON.stringify(s.expect).includes(String(N))), `ending ${N}: a step expects the unlock`);
  }
});

test('E4 title funnel: free newgame lands 163; the purchased cash-seam lands 48 then 163', () => {
  // Free boot (shipped port state): the NEW GAME button's loader-frame entry is the ONLY loadMap.
  const free = freshReplaySession(scenario);
  const lfree = freshLog('free');
  free.loadMap(0); // title NewLoad slot handoff (GameFrame start): the loader-frame entry
  pumpToIdle(free, lfree);
  assert.equal(free.mapId, 163, 'free boot: scene 0 default arm F0 -> op80[163] (titleflow evalScene0Entry)');
  assert.deepEqual(free.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId), [0, 163], 'free boot map chain');

  // Purchased boot: buyItems[1] models the cash-file restore (FS_LoadCashData @0x8e6c4
  // strb [gd+0x1847] @0x8e7a4) — an INSTALL transaction, not an in-run bank write
  // (Network_SetBuyComp @0xb7e60 / Network_SuccessRedeem @0xb7a34 / cash file — buygate.md §3b).
  const buy = freshReplaySession(scenario);
  buy.game.buyItems[1] = 1;
  const lbuy = freshLog('purchased');
  buy.loadMap(0);
  pumpToIdle(buy, lbuy);
  assert.equal(buy.mapId, 163, 'purchased boot: 0 -> 48 (F1 arm, cond-0 @0x8bbc4 slot 2), then 48 takes its DEFAULT arm F0 -> op80[163] (fresh profile closes the endBit arms)');
  assert.deepEqual(buy.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId), [0, 48, 163], 'purchased boot map chain visits 48');
});

test('E4 hub seal (roots method on C5/C7): scene 48 cannot dispatch its gallery arms', () => {
  const rec = scenario.byScene.get(48);
  const rows = placementEvts(rec.header.mapFile);
  assert.ok(rows && rows.size === 0, 'scene 48 mapFile 26 (shared by 0 and 349): ZERO door/zone rows (df26_0 exact-EOF, roots.md §1) — no tap reaches C4/C5/C7');
  const dyn = [];
  for (const ch of rec.functions.chunks) {
    const nav = funcNavs(rec, ch.id);
    for (const e of nav.events) dyn.push(e);
    for (const t of nav.targets) if (t === 177 || t === 287) dyn.push(`target${t}@F${ch.id}`);
  }
  assert.ok(!dyn.includes(4) && !dyn.includes(5) && !dyn.includes(7), 'no op35/op41/op38/op34/timer site on 48 dispatches events 4/5/7 (only F6 op35[1], F7 op35[2])');
  // The entry arms themselves: fresh profile closes cond 5, so the F1->459 hop is unreachable
  // on a first run; the default arm navigates 163 (proven by the funnel case above).
  const c0 = armFuncs(rec, 0);
  assert.ok(c0.some((a) => a.preds.includes(5) && a.f === 1), 'C0 carries the endBit(36)+buy arm -> F1 -> op80 v287 (the ONLY corpus source into bank 459)');
});

test('E4 component seal: the player-dispatchable closure from {0,48,163} reaches NO E4 host', () => {
  const banks = new Map();
  for (const [id, rec] of scenario.byScene) banks.set(`S${id}`, rec);
  for (const [asset, rec] of scenario.bySystem) banks.set(`Y${asset}`, rec);
  const seen = new Set(['S0', 'S48', 'S163']);
  const queue = [...seen];
  while (queue.length) {
    const key = queue.shift();
    const rec = banks.get(key);
    if (!rec) continue;
    const open = new Set([0]); // entry dispatch on arrival
    const mf = rec.header?.mapFile; // generous: every bank's A-band rows count as tappable
    const rows = mf != null ? placementEvts(mf) : null;
    if (rows) for (const e of rows) open.add(e);
    const queuedFuncs = new Set();
    const condQueue = [...open];
    while (condQueue.length) {
      const cid = condQueue.shift();
      for (const arm of armFuncs(rec, cid)) {
        if (!armOpen(arm.preds) || queuedFuncs.has(arm.f)) continue;
        queuedFuncs.add(arm.f);
        const nav = funcNavs(rec, arm.f);
        for (const e of nav.events) if (!condQueue.includes(e) && !open.has(e)) { open.add(e); condQueue.push(e); }
        for (const t of nav.targets) {
          const next = t >= 172 && t <= 310 ? `Y${t + 172}` : `S${t}`;
          if (!seen.has(next)) { seen.add(next); queue.push(next); }
        }
      }
    }
  }
  const hosts = ['S89', 'S90', 'S91', 'S97', 'S102', 'S113', 'S125', 'S127', 'S138', 'S147', 'S150', 'S151', 'S152', 'S153', 'S154', 'Y349', 'Y350', 'Y372', 'Y373', 'Y377', 'Y380', 'Y381', 'Y383', 'Y455', 'Y456', 'Y459', 'Y461'];
  const leaked = hosts.filter((h) => seen.has(h));
  assert.deepEqual(leaked, [], `no E4 host is player-reachable from the title (G-HUB: the scene-48 C5 walk into 349 has no supplier; cond5/8/4/9 closed, everything else generous; closure size ${seen.size})`);
  // Positive control: the SAME fixpoint standing the player INSIDE the hub (the
  // blocked G-HUB entry) opens the corridor — 349 -> 90/91 rooms and the
  // 380/381/350 route toward ending 32.
  const fromHub = seen.size; // (closure already includes the free half)
  const reachFrom = (boot) => {
    const s2 = new Set(boot);
    const q2 = [...boot];
    while (q2.length) {
      const key = q2.shift();
      const rec = banks.get(key);
      if (!rec) continue;
      const open = new Set([0]);
      const mf = rec.header?.mapFile;
      const rows = mf != null ? placementEvts(mf) : null;
      if (rows) for (const e of rows) open.add(e);
      // generous dynamic: also allow the bare C1..C8 on a hub reached by the boundary
      for (let c = 1; c <= 8; c += 1) if (rec.conditions.chunks.find((x) => x.id === c)) open.add(c);
      const cq = [...open];
      const done = new Set();
      while (cq.length) {
        const cid = cq.shift();
        for (const arm of armFuncs(rec, cid)) {
          if (!armOpen(arm.preds) || done.has(arm.f)) continue;
          done.add(arm.f);
          const nav = funcNavs(rec, arm.f);
          for (const e of nav.events) if (!cq.includes(e) && !open.has(e)) { open.add(e); cq.push(e); }
          for (const t of nav.targets) {
            const next = t >= 172 && t <= 310 ? `Y${t + 172}` : `S${t}`;
            if (!s2.has(next)) { s2.add(next); q2.push(next); }
          }
        }
      }
    }
    return s2;
  };
  const hub = reachFrom(['Y349']);
  for (const h of ['S90', 'S91', 'Y380', 'Y381', 'Y350', 'S150', 'S154']) {
    assert.ok(hub.has(h), `control: standing on 349 (the blocked G-HUB boundary) opens ${h}`);
  }
  assert.ok(hub.size > fromHub, 'control: the hub boundary reaches strictly more than the sealed boot');
});

test('E4 gate cond rows: 150/C29, 154/C3, 372/C3, 373/C20, 383/C5 carry NO placement hotspot (corpus corrections)', () => {
  const checks = [
    [30, 'S', 150, 115, 29],
    [31, 'S', 154, 132, 3],
    [33, 'Y', 372, 155, 3],
    [34, 'Y', 373, 156, 20],
    [39, 'Y', 383, 171, 5],
  ];
  for (const [N, kind, bankId, mapFile, gate] of checks) {
    const rows = placementEvts(mapFile);
    assert.ok(rows, `map ${mapFile} staged`);
    assert.ok(!rows.has(gate), `ending ${N}: gate cond ${gate} on ${kind}${bankId} has NO door/zone row (df${mapFile}_0 evts {${[...rows].sort((a, b) => a - b).join(',')}}) — the frozen 'tap'/'system-chain' arrival is a verdict/timer/pager dispatch or a facade, never a hot-spot tap`);
  }
  // ending 39 census: all 45 gallery banks carry zero rows.
  let empty = 0;
  for (let a = 383; a <= 427; a += 1) {
    const rec = scenario.bySystem.get(a);
    if (!rec) continue;
    const rows = placementEvts(rec.header.mapFile);
    if (rows && rows.size === 0) empty += 1;
  }
  assert.equal(empty, 45, 'every gallery bank 383..427 is placement-empty (df-map A-band census)');
});

test('E4 dead gallery doors: items 174..177 have zero op48/op49 granters corpus-wide', () => {
  const hits = [];
  const scan = (rec, label) => {
    for (const ch of rec.functions.chunks) {
      let ins;
      try {
        ins = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch {
        continue;
      }
      for (const i of ins) {
        if ((i.opcode === 48 || i.opcode === 49) && [174, 175, 176, 177].includes(i.operands[0])) hits.push(`${label}:F${ch.id}@${i.offset}`);
      }
    }
  };
  for (const [k, r] of scenario.byScene) scan(r, `S${k}`);
  for (const [k, r] of scenario.bySystem) scan(r, `Y${k}`);
  assert.deepEqual(hits, [], 'items 174..177 (the scene-91 gallery-door arms toward banks 383/460/462/463) have no granter anywhere (pack-3 item-64 class; gate-satisfiable.md §3 re-confirmed)');
});

// ---- arrival legs, player verbs after the documented bank-entry boundary ----

test('E30 arrival leg (scene 150, boundary loadMap 150): entry-QTE LOSE -> C29 -> F31 -> gameover -> op111[30]', () => {
  siteOf(30);
  const s = freshReplaySession(scenario);
  s.loadMap(150); // boundary: the 147-door / 349-route arrival the corridor drives live
  const log = freshLog('E30');
  pumpToIdle(s, log, { qteVerdict: false, qteOnce: true }); // LOSE the entry QTE (op38 F0@97 db=29)
  assert.ok(log.qtes.length >= 1, 'the entry QTE verdict was the real-input step');
  assert.ok(log.gameovers >= 1, 'op26 @127 gameover hold released through the FreeGameOver @0x809a0 host seam');
  assert.equal(s.mapId, 150, 'arrival stays on 150 (F31 drains in place)');
  assertUnlock(s, 30, log, '(F31@128 site, profile bit 1)');
});

test('E30 alternate run shape: all-WIN ladder leaves 150 toward 151 (ending 31 leg, no unlock)', () => {
  siteOf(30);
  const s = freshReplaySession(scenario);
  s.loadMap(150);
  const log = freshLog('E30-ladder');
  // win each QTE as it parks: the ladder F0->C25->F27->C26->F28->C27->F29->C28->F30->v151
  pumpToIdle(s, log, { qteVerdict: true, qteOnce: false });
  assert.equal(s.mapId, 151, 'the WIN x4 corridor navigates 150 -> 151 (C28 -> F30 op80[151]@69)');
  assert.equal(s.effects.filter((e) => e.type === 'ending' && e.endingId === 30).length, 0, 'the WIN leg must NOT unlock 30 (choice-dependent wall, route-choice.md B2)');
  assert.equal(log.qtes.length, 4, 'four QTE verdicts armed and won (F0@97, F27@100, F28@82, F29@64)');
});

test('E31 arrival leg (scene 154, boundary loadMap 154): chapter-clock zero handoff -> evt 3 -> F2 -> gameover -> op111[31]', () => {
  siteOf(31);
  const s = freshReplaySession(scenario);
  s.loadMap(154);
  const log = freshLog('E31');
  pumpToIdle(s, log, { clockMs: 1000 }); // entry F0 arms op44[180,0,1]@235 from the injected clock
  assert.equal(s.game.insTimer4.runFlag, 1, 'the 154 chapter clock armed (180 s, show=1)');
  const t0 = s.game.insTimer4;
  // the player stands still: the host pump keeps ticking with a future clock (rop4SurfaceTick lane)
  const clk = t0.baseMs + t0.accMs + 1000; // 181 s after the arm stamp
  s.tick(clk); // DrawTimer @0x92214 frame with remaining <= 0 -> @0x92854 handoff
  log.clockJump = clk - (t0.baseMs + t0.accMs);
  pumpToIdle(s, log, { clockMs: clk });
  const expiry = s.effects.filter((e) => e.type === 'timerExpiry');
  assert.ok(expiry.length >= 1, 'the @0x92854 zero handoff fired (TimerGameOver @0x921d8 -> CheckAndDoEvent(-1, 3))');
  assert.ok(log.gameovers >= 1, 'F2 op26@106 gameover hold released (FreeGameOver @0x809a0)');
  assert.equal(s.mapId, 154, 'arrival stays on 154');
  assertUnlock(s, 31, log, '(F2@107 site, profile bit 1)');
});

test('E32 arrival leg (bank 350, boundary loadMap 350): entry select ANSWER ROW 1 -> op35[24] -> C24 -> F25 -> gameover -> op111[32]', () => {
  siteOf(32);
  const s = freshReplaySession(scenario);
  s.loadMap(350);
  const log = freshLog('E32');
  // run the entry to the select park (no auto-answer)
  for (let guard = 0; guard < 200000; guard += 1) {
    if (s.wait === 'select' || (s.wait === null && s.funcQueue.length === 0 && s.rop4PendingGoto == null && s.pendingMapId == null)) break;
    if (s.error) throw new Error(`E32 entry halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'itemPopup') s.dismissItemPopup();
    else if (s.wait === 'showTitle') s.advanceShowTitle();
    else s.tick();
  }
  assert.equal(s.wait, 'select', 'the 350 entry op107[10,1,26,27,28,31] parked the choice box (SetSelect @0x874e4)');
  assert.equal(s.select.groupBase, 31, 'select group base = 31 (the frozen gate names switch 31 row 1)');
  assert.equal(s.select.options.length, 2, 'op107 = 2 bars (SetSelMenu @0xab6d4 sb=2)');
  s.respondSelect(1); // the REAL answer latches (31<<2)+1 = 125 via commitSelect4 (@0x85990/@0x90a04)
  pumpToIdle(s, log, {});
  assert.ok(log.gameovers >= 1, 'F25 op26@177 gameover hold released');
  assert.equal(s.mapId, 350, 'arrival stays on bank 350');
  assertUnlock(s, 32, log, '(F25@178 site — the gate taken by the player answer, no setSwitchSelect4 facade)');
});

test('E32 negative control: row 0 answers into F24 (sets situ 11) and does NOT unlock 32', () => {
  const s = freshReplaySession(scenario);
  s.loadMap(350);
  for (let guard = 0; guard < 200000; guard += 1) {
    if (s.wait === 'select') break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'itemPopup') s.dismissItemPopup();
    else s.tick();
  }
  s.respondSelect(0);
  const log = freshLog('E32-row0');
  pumpToIdle(s, log);
  assert.equal(s.effects.filter((e) => e.type === 'ending' && e.endingId === 32).length, 0, 'row 0 is the sibling leg (F24 -> op119[11,1] situ + v-179 walk-forward), never the site');
  assert.equal(getSwitchSitu4(s.game, 11), 1, 'F24 set the situ-11 flag that arms 350 C12 -> F9 -> v179 (the tail toward endings 33/34)');
});

test('E33 arrival leg (bank 372, boundary loadMap 372): DOCUMENTED evt-3 stand-in -> F7 -> gameover -> op111[33]', () => {
  siteOf(33);
  const s = freshReplaySession(scenario);
  s.loadMap(372);
  const log = freshLog('E33');
  pumpToIdle(s, log);
  // Stand-in, named: the gate evt 3's only native supplier class is the chapter-clock
  // zero handoff (CheckAndDoEvent(-1, 3) @0x92854 — proven live in the E31 case); its
  // arm sites (Y358 F10@128, Y373 F51/F52) sit behind conds this pass could not dispatch.
  assert.equal(s.dispatchEvent(255, 3), true, 'the 372 gate chunk dispatched F7 (gate BARE — holds vacuously per the frozen fixture)');
  pumpToIdle(s, log);
  assert.ok(log.gameovers >= 1, 'F7 op26@35 gameover hold released');
  assert.equal(s.mapId, 372, 'arrival stays on bank 372');
  assertUnlock(s, 33, log, '(F7@36 site; ending 33 stays GUARD-HELD — see play/ending-33.json G-EVT3)');
});

test('E34 arrival leg (bank 373, boundary loadMap 373): DOCUMENTED evt-20 stand-in -> F54 -> gameover -> op111[34]', () => {
  siteOf(34);
  const s = freshReplaySession(scenario);
  s.loadMap(373);
  const log = freshLog('E34');
  pumpToIdle(s, log);
  // Stand-in, named: evt 20's only suppliers are the op38@F18/F20 LOSE legs, and those
  // launchers sit behind contextByteEq(5) (cond 9 — no located writer) + event switch
  // 1203 behind an ungranted item arm. The dynamic trigger 255 is the verdict class
  // (CheckAndDoEvent @0x88eb8 same-bank); the site run below is the real chain.
  assert.equal(s.dispatchEvent(255, 20), true, 'the 373 gate chunk dispatched F54');
  pumpToIdle(s, log);
  assert.ok(log.gameovers >= 1, 'F54 op26@88 gameover hold released');
  assert.equal(s.mapId, 373, 'arrival stays on bank 373');
  assertUnlock(s, 34, log, '(F54@89 site; GUARD-HELD — G-CTX5, see play/ending-34.json)');
});

test('E35 arrival leg (bank 455, boundary loadMap 455): entry -> F0 credits -> resolveCredits -> op111[35]', () => {
  siteOf(35);
  const s = freshReplaySession(scenario);
  s.loadMap(455);
  const log = freshLog('E35');
  pumpToIdle(s, log);
  assert.ok(log.credits >= 1, 'op43 @180 LoadStaff @0x83630 rolled; the Draw-side FreeStaff @0x7ff90 release (resolveCredits) is the render host seam');
  assert.equal(s.mapId, 455, 'arrival stays on bank 455');
  assertUnlock(s, 35, log, '(F0@213 site, after the roll — the route-choice ENTRY-THROW pin is an H1-era fact, closed by the op43/resolveCredits landing)');
});

test('E36 arrival leg (bank 456, boundary loadMap 456): entry -> credits -> op35[1] -> C1 -> F1 -> op111[36]', () => {
  siteOf(36);
  const s = freshReplaySession(scenario);
  s.loadMap(456);
  const log = freshLog('E36');
  pumpToIdle(s, log);
  assert.ok(log.credits >= 1, 'the F0 credits roll released through resolveCredits (host seam)');
  assert.equal(s.mapId, 456, 'arrival stays on bank 456');
  assertUnlock(s, 36, log, '(F1@22 site via the in-run op35[1]@716 handoff — no bank write anywhere)');
});

test('E37 arrival leg (bank 459, boundary loadMap 459): entry -> dialogues -> op35[1] -> C1 -> F1 -> op111[37]', () => {
  siteOf(37);
  const s = freshReplaySession(scenario);
  s.loadMap(459);
  const log = freshLog('E37');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 459, 'arrival stays on bank 459');
  assertUnlock(s, 37, log, '(F1@10 site; the walk-in is the scene-48 endBit36+purchase arm — GUARD-HELD ordering on ending 36, buygate.md §6)');
});

test('E38 arrival leg (bank 461, boundary loadMap 461): entry -> F0 -> op35[1] -> C1 -> F2 -> op111[38]', () => {
  siteOf(38);
  const s = freshReplaySession(scenario);
  s.loadMap(461);
  const log = freshLog('E38');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 461, 'arrival stays on bank 461');
  assertUnlock(s, 38, log, '(F2@10 site; walk-in behind the dead item-174 gallery door, see the granters case)');
});

test('E39 arrival leg (bank 383, boundary loadMap 383): DOCUMENTED evt-5 stand-in -> F5 -> op111[39]', () => {
  siteOf(39);
  const s = freshReplaySession(scenario);
  s.loadMap(383);
  const log = freshLog('E39');
  pumpToIdle(s, log);
  assert.equal(getSwitchSitu4(s.game, 47), 1, 'the entry F0 set situ switch 47 (op119[47,1]@55, SetSwitchSitu @0x93620) — the bank armed its own pager flag');
  // Stand-in, named: evt 5's only in-bank supplier is the F3 op35[5] tail and F3 needs
  // C3 dispatched; gallery banks 383..427 carry ZERO placement rows (census case).
  assert.equal(s.dispatchEvent(255, 5), true, 'the 383 gate chunk dispatched F5');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 383, 'arrival stays on bank 383 (one-op site run)');
  assertUnlock(s, 39, log, '(F5@10 site of 45 twins; GUARD-HELD — G-ITEM-175 + G-EVT5-383)');
});
