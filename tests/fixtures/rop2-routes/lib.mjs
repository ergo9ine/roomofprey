/** RoP2 model-replay harness — shared library (ANALYSIS ONLY, model evidence).
 *
 * Mirrors RoP1's `routes/_replay.mjs` + `explorer/lib.mjs` approach but for the
 * RoP2 VM (`src/game/rop2/vm-rop2.js`). It drives a `RoP2GameSession` through
 * ONLY the legal facade (public GameSession/RoP2GameSession methods):
 *   - `loadMap(sceneId)` — pack map/scene entry (boot.js `drainOpening` uses it;
 *     it is the public facade, NOT a direct switch write).
 *   - `dispatchEvent(triggerType, eventId)` / `inspect(eventId)` — native
 *     `EventMgr_checkAndDoEvent`.
 *   - `advanceDialogue()` / `respondSelect(i)` / `dismissPopup()` — host waits.
 *   - `resolveMinigame({id,outcome})` / `resolveGameOver()` — typed handoffs.
 *   - `tick()` — the FIFO pump.
 * No `setSwitch*` is ever called directly by a route; every switch change must
 * originate from a VM opcode (op71/op76/op32/…) executed during a drain.
 */
import fs from 'node:fs';
import { loadRoP2Scenario, decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { ROP2_GEOMETRY, CONDITION_NAMES_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { MAPS_FILE, MANIFEST_FILE, ROOM_DIMS_FILE } from './chain-paths.mjs';

const MAPS = MAPS_FILE;
const MANIFEST = MANIFEST_FILE;

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Room-core background sizes (mt/IMG_M_%d), extracted from the manifest into
 *  `room-dims.json` next to this harness (self-contained; regenerable). */
function imageDimensions() {
  const dims = new Map();
  try {
    const json = JSON.parse(fs.readFileSync(ROOM_DIMS_FILE, 'utf8'));
    for (const [id, d] of Object.entries(json)) dims.set(Number(id), { w: d.w, h: d.h });
    return dims;
  } catch { /* fall through to manifest */ }
  try {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    const byId = new Map((manifest.images || []).map((im) => [im.id, im]));
    for (const r of manifest.records || []) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
  } catch { /* manifest optional in analysis mode */ }
  return dims;
}

/** Load the RoP2 scenario keyed by unique scene id (boot.js's exact construction). */
export function loadWorld() {
  const mapsJson = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return { scenario, maps, dims: imageDimensions() };
}

/** Fresh RoP2 session (persistent profile starts empty). */
export function newSession(world) {
  return new RoP2GameSession({
    maps: world.maps, sprites: [], imageDimensions: world.dims, gamePack: ROP2_PACK, clearCount: 0,
  });
}

/**
 * Drain the FIFO to idle, resolving only the non-terminal waits through the
 * facade. `policy` decides how blocking waits advance:
 *   dialogue -> advance, select -> pick option index (default 0, or per map/chunk),
 *   popup -> dismiss. minigame/gameover are TERMINAL for the drain (returned).
 * Returns the snapshot when the queue quiets (idle) or a terminal wait is hit.
 */
export function drain(session, { selectChoice = () => 0, limit = 5000 } = {}) {
  let steps = 0;
  for (;;) {
    if (steps++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId} queue=${session.funcQueue.length}`);
    if (session.error) throw new Error(`drain halt: ${session.error.message}`);
    switch (session.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': {
        const opt = session.select;
        const idx = Math.min(selectChoice(session.mapId, opt), Math.max(0, opt.options.length - 1));
        session.respondSelect(idx);
        break;
      }
      case 'minigame': return { snap: session.snapshot(), terminal: 'minigame' };
      case 'gameover': return { snap: session.snapshot(), terminal: 'gameover' };
      case null:
        if (session.funcQueue.length === 0) return { snap: session.snapshot(), terminal: null };
        session.tick();
        break;
      default:
        session.tick();
    }
  }
}

/** Legal first-room new game: enter scene 0 (RoP2's opening) and drain. */
export function startGame(session) {
  session.effects = [];
  session.loadMap(0);
  return drain(session).snap;
}

/**
 * Harness-local session CLONE for incremental search (analysis only; NOT a
 * product save/load path). Deep-copies the full run state — RoP1's
 * `GameSession.serialize/deserialize` constructs the BASE class and cannot
 * carry the pack extensions (select/situ/profile banks, heroChar, room key),
 * so the fork copies every mutable slot explicitly and SHARES the read-only
 * maps + decoded instruction streams (the VM only mutates per-entry `pc`
 * objects, which are re-wrapped here).
 */
export function cloneSession(session) {
  const copy = new RoP2GameSession({
    maps: [...session.mapsById.values()], sprites: [], imageDimensions: session.imageDims,
    gamePack: session.gamePack, clearCount: session.game.clearCount,
  });
  copy.game = JSON.parse(JSON.stringify(session.game));
  copy.mapId = session.mapId;
  copy.funcQueue = session.funcQueue.map((e) => ({ id: e.id, pc: e.pc, instructions: e.instructions }));
  copy.wait = session.wait;
  copy.yieldTo = session.yieldTo === null ? null : { ...session.yieldTo };
  copy.delayTicks = session.delayTicks;
  copy.dialogue = session.dialogue === null ? null : { ...session.dialogue };
  copy.popup = session.popup === null ? null : { ...session.popup };
  copy.select = session.select === null ? null : JSON.parse(JSON.stringify(session.select));
  copy.selectGen = session.selectGen;
  copy.pendingRequest = session.pendingRequest === null ? null : { ...session.pendingRequest };
  copy.pendingMapId = session.pendingMapId;
  copy.skipping = session.skipping;
  copy.effectImage = session.effectImage === null ? null : { ...session.effectImage };
  copy.effectSprite = session.effectSprite === null ? null : { ...session.effectSprite };
  copy.black = session.black;
  copy.alpha = session.alpha;
  copy.screenColor = { ...session.screenColor };
  copy.mapFx = session.mapFx === null ? null : { ...session.mapFx };
  copy.cursorGlide = session.cursorGlide === null ? null : { ...session.cursorGlide };
  copy.camera = { ...session.camera };
  copy.cameraTarget = session.cameraTarget === null ? null : { ...session.cameraTarget };
  copy.cameraKind = session.cameraKind;
  copy.cameraEffOn = session.cameraEffOn;
  copy.cameraPhase = session.cameraPhase;
  copy.viewport = session.viewport === null ? null : { ...session.viewport };
  copy.fade = session.fade === null ? null : { ...session.fade };
  copy.rop2RoomId = session.rop2RoomId;
  copy._rop2Text = session._rop2Text === null ? null : { ...session._rop2Text };
  copy.minigameSlot = session.minigameSlot;
  copy.minigameBackImgIdx = session.minigameBackImgIdx;
  copy.profile = { endings: [...session.profile.endings], options: [...session.profile.options] };
  copy.effects = [];
  return copy;
}

// ---- THE DOOR VERDICT: what the world OK-key can actually reach ----

/**
 * Live hotspot ids of the session's CURRENT scene — exactly what a cursor
 * OK-key press can dispatch in-engine (`Cursor_checkObject @0x306fc` latch ->
 * `EventMgr_OnEventMsgOkKey @0x3f9e8`, trigger 2): the live door containers,
 * the ENABLED event zones, and the scenario's placed-sprite event ids. The
 * gate job's audit (tests/headless/rop2-scene-model.mjs `mirrorHotspotIds`)
 * uses this same rule; a `{door:N}` route step whose N is NOT in this set is
 * a facade (`inspect(N)` hit-tests nothing) — including the blanket case of
 * chunk 13, the timer-expiry dispatch (`GameFrame_drawTimer @0x457f4`: event
 * bit 44 + TimerOff + trigger 255), which no scene lists as a hotspot in its
 * chapter-timer rooms. Every door candidate the beam offers and every door
 * step the replay executes is validated through here.
 */
export function liveHotspotIds(session) {
  const scene = session.mapsById.get(session.mapId);
  const ids = new Set();
  for (const door of session.game.doors || []) {
    if (door && Number.isInteger(door.eventId) && door.eventId > 0) ids.add(door.eventId);
  }
  for (const zone of session.game.zones || []) {
    if (zone && zone.enabled !== false && Number.isInteger(zone.eventId)) ids.add(zone.eventId);
  }
  for (const sprite of (scene && scene.sprites) || []) {
    if (Number.isInteger(sprite.eventId)) ids.add(sprite.eventId);
  }
  return ids;
}

// ---- THE HONEST CHAPTER CLOCK (timer-expiry step, first-class verb) ----

/**
 * Accrue the VM's OWN game clock in <= `sliceMs` slices (default 1 s) until
 * the chapter timer EXPIRES, draining the pump between slices — the Node
 * mirror of boot.js `routeAdvanceClock`: expiry runs INSIDE the VM
 * (`GameFrame_drawTimer @0x45108` -> `_fireRoP2TimerExpiry @0x457d4`), which
 * writes event bit 44, turns the timer off and tail-calls
 * `checkAndDoEvent(255, 13)` — never a door verb, never a direct dispatch.
 * A paused clock (the alarm dispatch or a script froze it) is resumed by the
 * room-idle tick exactly like `GameFrame_Process @0x45948`; a gameover that
 * interrupts the wait stops the loop (the caller then FAILS the expiry
 * assertion — an ALARM-killed route is not the timer-expiry proof).
 * `pump(session)` must drain the session back to an idle/terminal boundary.
 * Returns { expired, effects, dispatches } where `effects` are the fresh
 * session effects since entry and `dispatches` the [trigger, eventId] pairs
 * observed through the wrapped `dispatchEvent` during the wait.
 *
 * OFF-GRID PHASE (the ending-3 boundary): a grid-aligned clock is a
 * simulation artifact — the native accrues per-render-frame deltas (20 fps,
 * the pack's own `timer.tickMs`), so a live session ALWAYS carries sub-second
 * phase between TimerOn and the wait. Slicing whole seconds from
 * elapsedMs == 0 lands the tick alarm EXACTLY on remain == minutes*60000,
 * where the alarm test (remain <=) and cond-9 mode 0 (remain <, strict)
 * disagree. Leading with one native frame puts every whole-minute crossing
 * strictly under its threshold, the way a player crosses it. The rule is
 * stateless and re-arms itself: any grid-aligned elapsed (0 after TimerOn, 0
 * after a mid-wait C0 re-arm) leads with one frame, then whole-second slices
 * resume — the phase is the model's own frame pitch, not a tuned epsilon.
 */
export function advanceClockToExpiry(session, pump, { sliceMs = 1000, budget = 60_000 } = {}) {
  const frameMs = session.gamePack?.timer?.tickMs ?? 50;
  const effectsBefore = session.effects.length;
  const dispatches = [];
  const originalDispatch = session.dispatchEvent;
  session.dispatchEvent = function (triggerType, eventId) {
    dispatches.push([triggerType, eventId]);
    return originalDispatch.call(this, triggerType, eventId);
  };
  let expired = false;
  try {
    let guard = 0;
    for (;;) {
      if (guard++ > budget) throw new Error('waitTimer: chapter-clock advance budget exhausted');
      if (session.error) throw new Error(`waitTimer: VM halt: ${session.error.message}`);
      const t = session.game.timer2;
      if (session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry')) { expired = true; break; }
      if (t.limitMs <= 0) {
        throw new Error(`waitTimer:expire with no armed chapter timer at scene ${session.mapId} (limitMs=${t.limitMs}) — the endings must time out honestly`);
      }
      if (session.wait === 'gameover') break;
      if (t.paused) {
        session.tick(0); // room-idle frame = GameFrame_Process resume edge
        pump(session);
        continue;
      }
      const remain = t.limitMs - t.elapsedMs;
      let slice = Math.max(1, Math.min(remain, sliceMs));
      if (t.elapsedMs % 1000 === 0 && remain > frameMs && frameMs < sliceMs) {
        slice = Math.min(frameMs, remain); // one native frame off the grid (see above)
      }
      session.advanceGameClock(slice, 0);
      pump(session);
    }
  } finally {
    if (session.dispatchEvent === originalDispatch) delete session.dispatchEvent;
    else session.dispatchEvent = originalDispatch;
  }
  return { expired, effects: session.effects.slice(effectsBefore), dispatches };
}

/**
 * The timer-expiry step as the route format knows it: `{waitTimer:'expire'}`.
 * Runs the honest clock to zero AND asserts the native consequences: the
 * `timerExpiry` effect fired, event bit 44 (ROP2_PACK.timer.expiryEventBit)
 * is set on the run bank, and condition chunk 13 was dispatched EXACTLY ONCE
 * and ONLY with the native expiry trigger 255 (a trigger-1/2 dispatch of 13
 * is the banned facade). `pump(session)` drains to the idle/terminal
 * boundary after each slice.
 */
export function assertTimerExpiryStep(session, pump) {
  const timer = ROP2_PACK.timer;
  const res = advanceClockToExpiry(session, pump);
  const expiry = res.effects.find((e) => e.type === 'timerExpiry');
  if (!res.expired || !expiry) {
    throw new Error(`waitTimer: the VM clock never produced a timerExpiry effect (map ${session.mapId})`);
  }
  if (expiry.eventBit !== timer.expiryEventBit) {
    throw new Error(`waitTimer: timerExpiry effect carries eventBit ${expiry.eventBit}, expected ${timer.expiryEventBit}`);
  }
  const bit44 = getSwitchEvent(session.game, timer.expiryEventBit);
  if (bit44 !== 1) throw new Error(`waitTimer: event bit ${timer.expiryEventBit} not set after expiry (got ${bit44})`);
  const expiryDispatches = res.dispatches.filter((d) => d[1] === timer.expiryChunk);
  if (expiryDispatches.length !== 1 || expiryDispatches[0][0] !== timer.expiryTrigger) {
    throw new Error(`waitTimer: chunk ${timer.expiryChunk} dispatches ${JSON.stringify(expiryDispatches)} — expected exactly one with native trigger ${timer.expiryTrigger}`);
  }
  if (session.game.timer2.limitMs !== 0) throw new Error('waitTimer: TimerOff did not disarm the clock (limitMs != 0 after expiry)');
  return res;
}

// ---- G1 navigation: room affordances + the static op46 transition graph ----

/** Pack-2 content recipes (RDI mirror, `.analysis/rop2/spec-content`): the
 *  combine rows {id,in0,in1,result0} the native QuickMenu merge consumes. */
export function loadRecipes() {
  const file = new URL('../../../public/assets2/content.json', import.meta.url);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  return (json.recipes || []).filter((r) => Number.isInteger(r.id));
}

/** Recipe row producing typeA+typeB (either input order), else null. */
export function recipeFor(recipes, typeA, typeB) {
  return recipes.find((r) => (r.in0 === typeA && r.in1 === typeB)
    || (r.in1 === typeA && r.in0 === typeB)) ?? null;
}

/** Full G5 catalog: recipes + item rows (mix/disAsm bytes) + DI_4 disasm rows. */
export function loadContentCatalog() {
  const file = new URL('../../../public/assets2/content.json', import.meta.url);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    recipes: (json.recipes || []).filter((r) => Number.isInteger(r.id)),
    items: new Map((json.items || []).map((r) => [r.id, r])),
    disasm: new Map((json.disassembly || []).map((r) => [r.id, r])),
  };
}

/**
 * G5 legal item-menu actions over an inventory (slots are inventory indices):
 *  - `mix {slots:[held,partner], recipe}` — the QuickMenu merge; the held
 *    slot is the cursor-ARMED slot when an item is armed
 *    (`ItemPop_select @0x58980` reads `_useData` = {type,slot}: with the
 *    cursor mode byte at 1 the armed slot is `useData[1]` — the corrected
 *    model, NOT `inv[x] === cursorType` which probed the old item-type
 *    alias), else the first slot. The rule MIRRORS boot.js `routeMix`
 *    exactly, so a beam-offered merge is byte-reproducible by the browser.
 *    The recipe row carries `result1` (both results inserted
 *    @0x5807c/@0x5809c) and `heldMix` (the held item's 3 mix bytes — a row
 *    no mix byte lists is menu-dead, e.g. recipe 27 → item 133, and is
 *    never offered).
 *  - `disasm {slot, row}` — the QuickMenu disassemble success
 *    (`ItemPop_processItemDisAsm @0x57e4c` mode!=0 → @0x57f34
 *    `QuickMenu_MergeDisasmSuc @0x6f6f0` → cursor = last output @0x30280);
 *    offered for every slot whose item row carries `disAsm >= 0` and the
 *    DI_4 row is parent-bound to the held type.
 */
export function mergeDisasmActions(catalog, inventory, use = {}) {
  const inv = inventory ?? [];
  const cursorType = use.cursorType ?? 0;
  const useData = use.useData ?? [-1, -1, -1];
  const armedSlot = cursorType === 1 ? useData[1] : -1;
  const out = [];
  for (let a = 0; a < inv.length; a += 1) {
    for (let b = a + 1; b < inv.length; b += 1) {
      const rec = recipeFor(catalog.recipes, inv[a], inv[b]);
      if (!rec) continue;
      // One deterministic order, the exact rule boot.js `routeMix` applies:
      // the ARMED slot leads the pair when it is the second slot, else a.
      const held = armedSlot === b ? b : a;
      const partner = held === a ? b : a;
      const heldMix = catalog.items.get(inv[held])?.mix ?? null;
      if (heldMix && !heldMix.includes(rec.id)) {
        // menu-dead as ordered; the swapped order is what boot would compute
        // only if the ARMED item were the partner — do not silently swap.
        continue;
      }
      out.push({
        mix: {
          slots: [held, partner],
          recipe: { id: rec.id, in0: rec.in0, in1: rec.in1, result0: rec.result0, result1: rec.result1 ?? null, heldMix },
        },
      });
    }
    const item = catalog.items.get(inv[a]);
    if (item && Number.isInteger(item.disAsm) && item.disAsm >= 0) {
      const row = catalog.disasm.get(item.disAsm);
      if (row && row.parentItem === inv[a]) {
        out.push({ disasm: { slot: a, row: { id: row.id, parentItem: row.parentItem, outputs: row.outputs, itemDisAsm: item.disAsm } } });
      }
    }
  }
  return out;
}

/**
 * Static nav affordances of one scene, from the parsed corpus:
 *  - `chunks`: every condition-chunk id the cursor OK-key can dispatch
 *    in-engine (door eventIds from the mf room core, sprite eventIds, and
 *    the cond-15 zone ids — all land in `EventMgr_checkAndDoEvent` with
 *    trigger 1 via `Cursor_checkObject @0x306fc` / `OnEventMsgOkKey @0x3f9e8`).
 *  - `edges`: [edgeSlot 1..4, eventId] pairs written by cond code 13
 *    (`setEdgeMap @0x3f484` — the entry/refresh C0 table read by
 *    `canMoveMap @0x398e8` / `onMsgMoveEdge @0x3f994`).
 */
export function sceneAffordances(scene) {
  const chunkIds = (scene.conditions?.chunks ?? []).map((c) => c.id);
  const edges = [];
  for (const chunk of scene.conditions?.chunks ?? []) {
    let nodes;
    try {
      nodes = parseRoP2ConditionChunk(hex(chunk.hex), scene.functions.chunks.length, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
    } catch { continue; }
    const walk = (l) => {
      for (const n of l) {
        if (n.kind === 'cond' && n.code === 13) {
          // setEdgeMap @0x3f484 stores the s8 operand AS THE NATIVE DIRECTION
          // CODE (0=UP, 1=DOWN, 2=LEFT, 3=RIGHT — vm-rop2 case 13 writes
          // edgeMap[slot] and the world fires moveEdge(slot+1)). The corpus's
          // universal (slot 1, event 1) declaration therefore maps to the DOWN
          // band: a walk that used {edge:1} for it must use {edge:2} (the old
          // `slot-1` filing put it under the TOP band and faked the edge plan).
          const dir = n.operands[0] >= 0x80 ? n.operands[0] - 256 : n.operands[0];
          if (dir >= 0 && dir <= 3) edges.push([dir + 1, n.operands[1]]);
        } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
      }
    };
    walk(nodes);
  }
  return { chunks: chunkIds, edges };
}

/**
 * Static scene -> scene transition graph: every function chunk holding an
 * op46 (@0x3f084 `_mapToLoad`) store, attributed to the condition chunks
 * that reference it (door/sprite/zone dispatch) or to the edge table
 * (cond-13 eventId). Gate-blind (admissibility is decided by the live VM);
 * memoized per world (WeakMap keeps it harness-local).
 */
const GRAPH_CACHE = new WeakMap();
export function navGraph(world) {
  if (GRAPH_CACHE.has(world)) return GRAPH_CACHE.get(world);
  const byScene = new Map(); // sceneId -> [{via:'door'|'edge'|'edge-ev', ev?, slot?, target}]
  for (const scene of world.scenario.byScene.values()) {
    const aff = sceneAffordances(scene);
    const out = [];
    const funcTargets = new Map();
    for (const chunk of scene.functions.chunks) {
      try {
        const ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id });
        for (const i of ins) if (i.opcode === 46) {
          if (!funcTargets.has(chunk.id)) funcTargets.set(chunk.id, new Set());
          funcTargets.get(chunk.id).add(i.operands[0]);
        }
      } catch { /* decode defect chunks never walk */ }
    }
    // func -> referencing cond chunks (door/zone/sprite dispatch + edge event)
    const chunkHasTarget = new Map(); // cond chunk id -> Set(target)
    for (const chunk of scene.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP2ConditionChunk(hex(chunk.hex), scene.functions.chunks.length, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
      } catch { continue; }
      const targets = new Set();
      const walk = (l) => {
        for (const n of l) {
          if (n.kind === 'func') for (const t of funcTargets.get(n.id) ?? []) targets.add(t);
          else if (n.kind === 'branch') for (const b of n.branches) walk(b);
        }
      };
      walk(nodes);
      if (targets.size) chunkHasTarget.set(chunk.id, targets);
    }
    const room = world.scenario.byRoom.get(scene.roomId);
    const doorEvs = new Set((room?.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((room?.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    for (const [condId, targets] of chunkHasTarget) {
      for (const t of targets) {
        if (t === scene.sceneId) continue;
        const via = doorEvs.has(condId) ? 'door' : spriteEvs.has(condId) ? 'sprite' : 'event';
        out.push({ via, ev: condId, target: t });
      }
    }
    for (const [slot, ev] of aff.edges) {
      for (const t of chunkHasTarget.get(ev) ?? []) if (t !== scene.sceneId) out.push({ via: 'edge', slot, ev, target: t });
    }
    byScene.set(scene.sceneId, out);
  }
  const graph = { byScene, chunkHasTarget: null };
  GRAPH_CACHE.set(world, graph);
  return graph;
}

/** BFS distance-to-site over the static transition graph (0 = at site). */
export function distanceToScene(graph, siteScene) {
  const dist = new Map([[siteScene, 0]]);
  const incoming = new Map();
  for (const [from, edges] of graph.byScene) {
    for (const e of edges) {
      if (!incoming.has(e.target)) incoming.set(e.target, []);
      incoming.get(e.target).push(from);
    }
  }
  const queue = [siteScene];
  while (queue.length) {
    const cur = queue.shift();
    for (const prev of incoming.get(cur) ?? []) {
      if (!dist.has(prev)) { dist.set(prev, dist.get(cur) + 1); queue.push(prev); }
    }
  }
  return dist;
}

// ---- static scene analysis (which funcs hold gameover/unlock, gate predicates) ----

/** All function-chunk instructions for a scene, decoded (may throw on the one
 *  known defect chunk — callers guard). */
export function sceneFunctions(scene) {
  const out = new Map();
  for (const chunk of scene.functions.chunks) {
    try {
      out.set(chunk.id, decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }));
    } catch (e) {
      out.set(chunk.id, { error: e.message });
    }
  }
  return out;
}

/** Predicates that dominate a given func-id reference within a cond chunk. */
export function refsToFunc(scene, funcId) {
  const fc = scene.functions.chunks.length;
  const results = [];
  for (const chunk of scene.conditions.chunks) {
    let nodes;
    try { nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY); }
    catch { continue; }
    const walk = (list, preds) => {
      for (const n of list) {
        if (n.kind === 'func') {
          if (n.id === funcId) results.push({ condChunk: chunk.id, offset: n.offset, preds: preds.slice() });
        } else if (n.kind === 'cond') {
          if (n.code <= 11) preds.push({ name: CONDITION_NAMES_ROP2[n.code], code: n.code, operands: Array.from(n.operands) });
        } else if (n.kind === 'branch') {
          for (const b of n.branches) walk(b, preds.slice());
        }
      }
    };
    walk(nodes, []);
  }
  return results;
}
