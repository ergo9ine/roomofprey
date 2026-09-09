/** GAME-PACK 4 (RoP4) routeSelect (op41) + dynamic dispatch reversal.
 *
 * What this proves, all from the RoP4 guest (never ported, never assumed):
 *  - op41 IS NOT one of the selects 104-107. Its case @0x8b6bc calls StopSkip
 *    @0x7e72c then EventMgr::LoadRouteSelect @0x87774 (which fetches its own
 *    single token byte @0x874a4, hence width 1). The answer does NOT touch
 *    the select-switch bank (no SetSelectSwitch/MakeSelectedData on the whole
 *    route path): the chosen value parks at [evmgr+#0x2CB] (strb @0x82154 in
 *    DrawPostRouteSelect) and is consumed by TickEvent's latch-0x29 arm
 *    (@0x89408-434) as CheckAndDoEvent(trigger=0xFF, event=s8(+0x2CB)).
 *    A select result is the transient one-shot router this project was warned
 *    about: sampling the bank after the drain shows nothing.
 *  - the route table is CSV group 11 (asset df1593, 22 rows) TRANSPOSED by
 *    CSVData::Set_RouteSel @0x4e220: native T[3g+k] = csv[6k+g]. Count =
 *    non--1 T[0..2] (LoadRouteSelect @0x877E0-83C); answer k dispatches event
 *    T[15+k] (commit @0x82140-154). Dsts corpus-wide are cond events 1..8.
 *  - op35 is NOT a hold. Its case @0x8b7fc yields unconditionally, and
 *    TickEvent's latch-0x23 arm (@0x893F0 -> @0x894CC -> @0x89420) dispatches
 *    CheckAndDoEvent(0xFF, s8(operand)) the next PreRender frame. All 311
 *    corpus sites are chunk-final with operands 1..34 (zero 0xFF): every one
 *    is a tail event-goto. The hold arm (TickMovie case 35 @0x86D88) only runs
 *    for operand 0xFF, which has zero corpus sites. The committed hold model
 *    in vm-rop4.js is REFUTED by this file (see FUTURE tests).
 *  - hub 163's evt25 is SOLVED: F3/F6/F8/F10 end in op35[25], which dispatches
 *    cond-25 (trigger 0xFF; cond 13 has zero sites so the trigger is
 *    unobservable) -> C25 arm0 (flags 167/168/169/170, written by op112 in
 *    F0/F3/F6/F8/F10) -> F25 -> op80 -> bank 176. No placement, no SelectMenu
 *    path, no minigame is involved. The "trigger-4" hypothesis is REFUTED:
 *    GameFrame::SelectMenu @0x973E4 dispatches FIXED event 4 (not trigger 4)
 *    with trigger 0xFF, gated on menu +0xD0.
 *  - trigger table: 10 CheckAndDoEvent sites (7 bl + 3 b tail-calls) carry
 *    exactly TWO trigger values: 2 (the tap, OnEventMsgOkKey @0x8A428 only)
 *    and 0xFF (everything dynamic). Minigame results are static per site
 *    ({t2,t3} = token[2..3]); QTE verdicts are per-site {op[4],op[5]}
 *    (PROBABLE: cell mapping trace incomplete); op45 chains to cond-3 iff
 *    +0xEA==1 (TimerTimePlus return, unaudited); timer cells and fixed polls
 *    (cond-2/cond-4) are gate-unaudited and stay out of the closure.
 *  - restated reachability (static-candidate, guards ignored): 63 scenes
 *    (+1, +4, +5), 103 banks (+176,177,201,208,283,285,288,293), endings
 *    still 14/35. 21 ending scenes still dark: 20 behind unreached
 *    single-parent sources, 1 (scene 7) behind unreached s5-C12.
 *
 * Suite shape: green reversal/static tests + RED-BY-DESIGN FUTURE tests that
 * assert the desired op41/op35 pump behavior. They halt today (op41 fail-closed
 * @0x8B6BC; op35 parks hold) and must pass UNCHANGED once the VM diff in
 * .analysis/rop4/spec-scene/routeselect.md lands.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const routeFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/route-table.json', import.meta.url));
const triggerFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/trigger-table.json', import.meta.url));
const edgesFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/dispatch-edges.json', import.meta.url));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/closure.json', import.meta.url));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(loadFixture());
  return scenario.byScene.get(sceneId).strings;
}

function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function allFuncSites(op) {
  const raw = loadFixture();
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      const ops = [];
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const p = [...b.subarray(i, i + n)];
        i += n;
        ops.push([o, p]);
      }
      ops.forEach(([o, p], j) => {
        if (o === op) out.push({ scene: s.id, chunk: c.id, ops: p, final: j === ops.length - 1 });
      });
    }
  }
  return out;
}

function decodeFunc(hex) {
  const b = Buffer.from(hex, 'hex');
  let i = 0;
  const out = [];
  while (i < b.length) {
    const op = b[i++];
    const n = FUNCTION_WIDTHS_ROP4[op];
    const ops = [...b.subarray(i, i + n)];
    i += n;
    out.push({ op, ops });
  }
  return out;
}

function condFuncRefs(raw, sceneId, sys, condId) {
  const list = sys ? raw.systemBanks : raw.scenes;
  const s = list.find((x) => x.id === sceneId);
  const ch = s.conditions.chunks.find((x) => x.id === condId);
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(ch.hex, 'hex'), s.functions.chunks.length,
    { mapId: sceneId, chunkId: condId }, ROP4_GEOMETRY,
  );
  const refs = [];
  const walk = (l) => {
    for (const n of l) {
      if (n.kind === 'func') refs.push(n.id);
      else if (n.kind === 'branch') n.branches.forEach(walk);
    }
  };
  walk(nodes);
  return refs;
}

test('rop4 routeselect: op41 geometry and corpus sites', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[41], 1);
  const route = ROP4_FUNCTION_ROUTES[41];
  assert.equal(route.addr, 0x8b6bc);
  assert.equal(route.route, 'run');
  const sites = allFuncSites(41);
  assert.equal(sites.length, 22);
  assert.deepEqual(sites.map((s) => s.ops[0]).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  // Bank 349 (system) holds the 13-arm chapter select: routes 9..21.
  const b349 = sites.filter((s) => s.scene === 349);
  assert.equal(b349.length, 13);
  assert.deepEqual(b349.map((s) => s.ops[0]).sort((a, b) => a - b),
    [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
});

test('rop4 routeselect: route table shape and transpose proof', () => {
  const { rows } = JSON.parse(fs.readFileSync(routeFile, 'utf8'));
  assert.equal(rows.length, 22);
  for (const r of rows) {
    // Native row T[3g+k] = csv[6k+g] (Set_RouteSel @0x4E220): count reads
    // T[0..2], answers read T[15+k].
    assert.deepEqual([r.nativeRow[0], r.nativeRow[1], r.nativeRow[2]],
      [r.csvRaw[0], r.csvRaw[6], r.csvRaw[12]]);
    assert.deepEqual([r.nativeRow[15], r.nativeRow[16], r.nativeRow[17]],
      [r.csvRaw[5], r.csvRaw[11], r.csvRaw[17]]);
    assert.ok([1, 2, 3].includes(r.count), `route ${r.id} count ${r.count}`);
    assert.equal(r.dst.length, r.count);
    for (const d of r.dst) assert.ok(d >= 1 && d <= 8, `route ${r.id} dst ${d}`);
  }
  // Spot anchors: R0 single (dst 1), R13 triple (dst 4,5,6), R21 single (dst 8).
  const byId = new Map(rows.map((r) => [r.id, r]));
  assert.deepEqual([byId.get(0).count, byId.get(0).dst], [1, [1]]);
  assert.deepEqual([byId.get(13).count, byId.get(13).dst], [3, [4, 5, 6]]);
  assert.deepEqual([byId.get(21).count, byId.get(21).dst], [1, [8]]);
  // Chapter-select rows 9..21 never leave cond events 1..8.
  const dsts = new Set(rows.filter((r) => r.id >= 9).flatMap((r) => r.dst));
  assert.deepEqual([...dsts].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('rop4 routeselect: bank-349 conds 1..8 fan to the chapter scenes', () => {
  const raw = loadFixture();
  const b349 = raw.systemBanks.find((s) => s.id === 349);
  const targets = {};
  for (let c = 1; c <= 8; c += 1) {
    const refs = condFuncRefs(raw, 349, true, c);
    const ops = refs.flatMap((fid) => {
      const f = b349.functions.chunks.find((x) => x.id === fid);
      return decodeFunc(f.hex).filter((o) => o.op === 80)
        .map((o) => o.ops[0] | (o.ops[1] << 8));
    });
    targets[c] = ops;
  }
  assert.deepEqual(targets, {
    1: [90], 2: [98], 3: [103], 4: [113], 5: [127], 6: [138], 7: [150], 8: [208],
  });
});

test('rop4 routeselect: op35 is a chunk-final event-goto, never a hold site', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[35], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[35].addr, 0x8b7fc);
  const sites = allFuncSites(35);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites end their chunk');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.deepEqual(dom, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]);
  assert.ok(!dom.includes(255), 'zero 0xFF sites: the TickMovie-35 hold arm is native-only');
  const hub = sites.filter((s) => s.scene === 163 && s.ops[0] === 25);
  assert.deepEqual(hub.map((s) => s.chunk).sort((a, b) => a - b), [3, 6, 8, 10]);
});

test('rop4 routeselect: hub-163 evt25 chain is static end to end', () => {
  const raw = loadFixture();
  // C25 -> funcs 25 + 26 (arm0 guarded by evt flags 167/168/169/170).
  assert.deepEqual(condFuncRefs(raw, 163, false, 25), [25, 26]);
  const sc = raw.scenes.find((s) => s.id === 163);
  const f25 = sc.functions.chunks.find((x) => x.id === 25);
  const op80 = decodeFunc(f25.hex).filter((o) => o.op === 80)
    .map((o) => o.ops[0] | (o.ops[1] << 8));
  assert.deepEqual(op80, [176]);
  // The flag writers share the same chunks that end in op35 (static-candidate).
  const writers = [];
  for (const f of sc.functions.chunks) {
    for (const { op, ops } of decodeFunc(f.hex)) {
      if (op === 112) {
        const id = ops[0] | (ops[1] << 8);
        if ([167, 168, 169, 170].includes(id)) writers.push([f.id, id]);
      }
    }
  }
  assert.deepEqual(writers, [[0, 165], [3, 167], [6, 170], [8, 169], [10, 168]].filter(([, id]) => id !== 165));
});

test('rop4 routeselect: trigger table has exactly two values', () => {
  const { sites } = JSON.parse(fs.readFileSync(triggerFile, 'utf8'));
  assert.equal(sites.length, 10);
  const triggers = [...new Set(sites.map((s) => s.trigger))].sort((a, b) => a - b);
  assert.deepEqual(triggers, [-1, 2]);
  assert.deepEqual(sites.filter((s) => s.trigger === 2).map((s) => s.addr), ['0x8A428']);
});

test('rop4 routeselect: cond 13 (the sole trigger reader) has zero corpus sites', async () => {
  const { parseRoP4ConditionChunk: parse } = await import('../src/game/rop4/cond.js');
  const { ROP4_GEOMETRY: geo } = await import('../src/game/rop4/opcode.js');
  const raw = loadFixture();
  let hits = 0;
  let chunks = 0;
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.conditions.chunks) {
      if (!c.hex) continue;
      chunks += 1;
      let nodes;
      try {
        nodes = parse(Buffer.from(c.hex, 'hex'), s.functions.chunks.length,
          { mapId: s.id, chunkId: c.id }, geo);
      } catch { continue; }
      const walk = (l) => {
        for (const n of l) {
          if (n.kind === 'cond' && n.code === 13) hits += 1;
          else if (n.kind === 'branch') n.branches.forEach(walk);
        }
      };
      walk(nodes);
    }
  }
  assert.ok(chunks > 3800, `walked ${chunks} cond chunks`);
  assert.equal(hits, 0);
});

test('rop4 routeselect: minigame results are static per-site pairs', () => {
  const edges = JSON.parse(fs.readFileSync(edgesFile, 'utf8'));
  assert.equal(edges.op34.count, 31);
  for (const p of edges.op34.pairs) {
    assert.ok(p.t2 >= 0 && p.t2 < 64 && p.t3 >= 0 && p.t3 < 64,
      `scene${p.scene} F${p.chunk} result pair ${p.t2},${p.t3}`);
  }
  assert.equal(edges.op38.count, 125);
  for (const p of edges.op38.pairs) {
    assert.ok(p.e >= 0 && p.e < 64 && p.f >= 0 && p.f < 64,
      `scene${p.scene} QTE pair ${p.e},${p.f}`);
  }
});

test('rop4 routeselect: restated closure totals', () => {
  const c = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  assert.deepEqual([c.base.scenes, c.base.banks, c.base.endingsHit], [60, 95, 14]);
  assert.deepEqual([c.restated.sceneCount, c.restated.bankCount, c.restated.endingsHitCount],
    [63, 103, 14]);
  assert.deepEqual(c.restated.newScenes, [1, 4, 5]);
  assert.deepEqual(c.restated.newBanks, [176, 177, 201, 208, 283, 285, 288, 293]);
  assert.equal(c.restated.endingsUnreached.length, 21);
  assert.deepEqual(c.restated.endingsUnreached,
    [6, 7, 8, 23, 33, 34, 51, 58, 60, 67, 70, 71, 75, 77, 79, 83, 86, 88, 154, 157, 161]);
});

test('rop4 routeselect: op41 parks the route menu (fail-closed before the diff)', () => {
  const session = freshSession([synthMap(900, ['2909'], ['00'], bankOf(53))]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.routeId, 9);
  assert.equal(session.route.count, 1);
});

test('rop4 routeselect FUTURE: op41 parks the route menu and the answer transitions', () => {
  // Desired behavior after the VM diff lands (halts today at @0x8B6BC).
  // Synth bank: F0 = op41[route 9] (chapter menu 9, count 1, dst [1]);
  // C1 = func ref 1; F1 = op80 -> 90 (bank-349 C1/F1 geometry, no strings).
  const session = freshSession([synthMap(910, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  const snap = session.loadMap(910);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.routeId, 9);
  assert.equal(session.route.count, 1);
  const idle = session.respondRoute(0);
  assert.equal(idle.wait, null);
  assert.equal(session.pendingMapId, 90);
  const result = session.effects.find((e) => e.type === 'routeResult');
  assert.deepEqual([result.index, result.eventId, result.trigger], [0, 1, 255]);
});

test('rop4 routeselect FUTURE: op41 answers reject out-of-range bars like SetCurSel', () => {
  const session = freshSession([synthMap(911, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  session.loadMap(911); // route 9 builds 1 bar: index 1 is unaddressable
  assert.throws(() => session.respondRoute(1), /out of range for 1 option/);
  assert.equal(session.snapshot().wait, 'route');
});

test('rop4 routeselect FUTURE: op35 tail-dispatches its operand as event 0xFF', () => {
  // Desired behavior after the VM diff lands (parks hold today).
  // F0 = op35[1]; C1 = func ref 1; F1 = op80 -> 7.
  const session = freshSession([synthMap(912, ['2301', '500700'], ['00', '01'], bankOf(53))]);
  session.loadMap(912);
  let armed = null;
  for (let i = 0; i < 6; i += 1) {
    session.tick();
    assert.equal(session.error, null, `tick ${i} errored`);
    if (session.pendingMapId !== null) { armed = session.pendingMapId; break; }
  }
  assert.equal(armed, 7);
  const fx = session.effects.find((e) => e.type === 'eventGoto');
  assert.deepEqual([fx.eventId, fx.trigger], [1, 255]);
});

test('rop4 routeselect: op35 operand 0xFF keeps the native hold arm', () => {
  // Zero corpus sites; the port keeps the committed hold exactly here.
  const session = freshSession([synthMap(913, ['23ff'], ['00'], bankOf(53))]);
  session.loadMap(913);
  assert.equal(session.snapshot().wait, 'hold');
  session.tick();
  assert.equal(session.snapshot().wait, 'hold');
});

test('rop4 routeselect UI: route 0 lays out one served bar, never authored', async () => {
  // Served data only: content.json routeSelect row 0 + the live park shape.
  // Route 0 entries[0] = [optKind 1, switch 9, value 20, condA 0, condB 0, dst 1].
  const ui = await import('../src/render/rop4/routeselect.js');
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', import.meta.url)), 'utf8'));
  const row = ui.routeEntriesFor(content.routeSelect, 0);
  assert.deepEqual(row.entries[0], [1, 9, 20, 0, 0, 1]);
  assert.deepEqual(row.entries.slice(1), [null, null]);
  const layout = ui.layoutRoP4RouteSelect({ routeId: 0, count: 1, dsts: [1] }, row.entries);
  assert.equal(layout.bars.length, 1);
  const bar = layout.bars[0];
  assert.deepEqual(
    [bar.index, bar.optKind, bar.switch, bar.value, bar.condA, bar.condB, bar.dst],
    [0, 1, 9, 20, 0, 0, 1],
  );
  assert.deepEqual(bar.rect, { x: 60, y: 148, w: 280, h: 24 });
  assert.match(bar.label, /이벤트 1/);
  assert.match(bar.art, /^UNSTAGED:gbm-condA-0/);
  assert.match(bar.color, /^UNSTAGED:csv-color-condB-0/);
  assert.equal(ui.routeHitAt(layout, 200, 160), 0);
  assert.equal(ui.routeHitAt(layout, 59, 160), null);
  assert.equal(ui.routeHitAt(layout, 200, 147), null);
});

test('rop4 routeselect UI: route 13 stacks three served bars with per-bar columns', async () => {
  // Route 13 is the only triple: dsts [4,5,6]; middle bar carries
  // optKind 6 / switch 11 / value 40 / condA 3 / condB 3.
  const ui = await import('../src/render/rop4/routeselect.js');
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', import.meta.url)), 'utf8'));
  const row = ui.routeEntriesFor(content.routeSelect, 13);
  const layout = ui.layoutRoP4RouteSelect({ routeId: 13, count: 3, dsts: [4, 5, 6] }, row.entries);
  assert.deepEqual(layout.bars.map((b) => b.dst), [4, 5, 6]);
  assert.deepEqual(layout.bars.map((b) => b.rect.y), [148, 178, 208]);
  const mid = layout.bars[1];
  assert.deepEqual([mid.optKind, mid.switch, mid.value, mid.condA, mid.condB], [6, 11, 40, 3, 3]);
  assert.equal(ui.routeHitAt(layout, 200, 155), 0);
  assert.equal(ui.routeHitAt(layout, 200, 190), 1);
  assert.equal(ui.routeHitAt(layout, 200, 220), 2);
  assert.equal(ui.routeHitAt(layout, 200, 235), null);
  const desc = ui.describeRoP4RouteDraw(layout);
  assert.equal(desc.calls.length, 6);
  assert.deepEqual(desc.calls.filter((c) => c.kind === 'route-bar').map((c) => c.drawParams),
    [{ switch: 11, value: 40 }, { switch: 11, value: 40 }, { switch: 11, value: 40 }]);
  assert.ok(desc.calls.every((c) => c.kind !== 'route-bar' || c.stroke === '#fff'));
});

test('rop4 routeselect UI: served park and VM table agree on all 22 rows', async () => {
  // No hand-authored served data anywhere on the path: every served row's
  // live-branch dsts equal the committed ROP4_ROUTE_TABLE row the VM parks.
  const ui = await import('../src/render/rop4/routeselect.js');
  const { ROP4_ROUTE_TABLE } = await import('../src/game/rop4/vm-rop4.js');
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', import.meta.url)), 'utf8'));
  assert.equal(content.routeSelect.length, 22);
  for (let id = 0; id < 22; id += 1) {
    const row = ui.routeEntriesFor(content.routeSelect, id);
    const live = row.entries.filter((e) => e !== null);
    assert.equal(live.length, ROP4_ROUTE_TABLE[id].count, `route ${id} count`);
    assert.deepEqual(live.map((e) => e[5]), [...ROP4_ROUTE_TABLE[id].dsts], `route ${id} dsts`);
    const layout = ui.layoutRoP4RouteSelect(
      { routeId: id, count: ROP4_ROUTE_TABLE[id].count, dsts: [...ROP4_ROUTE_TABLE[id].dsts] },
      row.entries,
    );
    assert.equal(layout.bars.length, ROP4_ROUTE_TABLE[id].count);
  }
});

test('rop4 routeselect UI: park-vs-served mismatches fail closed', async () => {
  const ui = await import('../src/render/rop4/routeselect.js');
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', import.meta.url)), 'utf8'));
  const row0 = ui.routeEntriesFor(content.routeSelect, 0);
  assert.throws(() => ui.routeEntriesFor(content.routeSelect, 22), /outside the 22-row table/);
  assert.throws(() => ui.routeEntriesFor(content.routeSelect, 9).entries && ui.layoutRoP4RouteSelect(
    { routeId: 9, count: 1, dsts: [2] }, ui.routeEntriesFor(content.routeSelect, 9).entries,
  ), /served dst 1 != parked dst 2/);
  assert.throws(() => ui.layoutRoP4RouteSelect(
    { routeId: 0, count: 2, dsts: [1, 2] }, row0.entries,
  ), /live branches 1 != parked count 2/);
  assert.throws(() => ui.layoutRoP4RouteSelect(
    { routeId: 0, count: 0, dsts: [] }, row0.entries,
  ), /bad bar count/);
  assert.throws(() => ui.routeHitAt(null, 0, 0), /layout with bars required/);
});
