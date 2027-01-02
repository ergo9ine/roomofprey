/** RoP2 honest door-verb scene model (SCENARIOS owner, Node-side).
 *
 * The fast/plain route drivers submit `{door:N}` console verbs into the page
 * (`#rop2-door-go` / the fast plan -> `routeDoor` -> `session.inspect(N)`).
 * Natively that verb stands for the cursor OK key over a door/zone/sprite
 * hotspot (`Cursor_checkObject @0x306fc` latch -> `OnEventMsgOkKey @0x3f9e8`,
 * trigger 2 — ROP2_PACK.triggers.ok). `inspect(N)` does NOT hit-test: it
 * dispatches condition chunk N
 * whatever the room contains, so a `{door:N}` on a scene with no N hotspot is
 * a programmatic facade, not play. This module mirrors the pack VM on Node
 * (deterministic, same code the browser runs) and answers, per route step:
 *   - is the door id a real hotspot of the CURRENT scene? (live door
 *     containers + live event zones + the scenario's placed-sprite event ids,
 *     parsed from the staged `public/assets2/maps.json` exactly like the room
 *     renderer resolves its scene record);
 *   - which textbox text ids does the step produce (`op21 -> 'textbox'` /
 *     `'textMissing'` effects), for the frozen per-step textId oracle;
 *   - does the tail run identically with the skip-drive armed (neutrality)?
 *
 * Timer facades are named: ANY rejected `{door:13}` tags `timer-facade` —
 * chunk 13 is the chapter timer's EXPIRY dispatch (`GameFrame_drawTimer
 * @0x457f4`: event bit 44 + TimerOff + trigger 255), boot.js
 * `assertRoP2PlanStep` bans it from every plan (scene-blind), and the honest
 * TIME-GAMEOVER verb is the first-class `{waitTimer:'expire'}` clock step
 * (mirrored below in `mirrorVerb`; the VM clock accrues through the pack's
 * own `advanceGameClock` until it fires — never a door verb, never a direct
 * dispatch). Re-frozen routes carry zero door:13: hub-scene C13 beats stand
 * on real zone/sprite hotspots and are recorded as their native
 * `dispatch(2,13)` equivalent. Any other rejected door verb tags
 * `door-not-modelled`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP2Scenario } from '../../src/packs/rop2/domain/scenario.js';
import { Rop2GameSession } from '../../src/packs/rop2/application/vm.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import { loadRoP2Content } from '../../src/packs/rop2/domain/data/catalogs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAPS_PATH = path.join(ROOT, 'public', 'assets2', 'maps.json');
const CONTENT_PATH = path.join(ROOT, 'public', 'assets2', 'content.json');
const SOURCE_CORPUS = path.join(ROOT, '.analysis', 'rop2', 'assets');
const ROOM_DIMS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes', 'room-dims.json');

/** Staged-pack state, honestly reported (never a silent half-model). */
export function roP2PackState() {
  const staged = fs.existsSync(MAPS_PATH) && fs.existsSync(CONTENT_PATH);
  const sourcePresent = fs.existsSync(SOURCE_CORPUS);
  return {
    staged,
    sourcePresent,
    mapsPath: MAPS_PATH,
    hint: 'run: node scripts/stage-rop2-pack.mjs (stages public/assets2 from .analysis/rop2/assets)',
  };
}

/** Load the staged scenario + content, or return null (caller decides). */
export function loadRoP2StagedModel() {
  const state = roP2PackState();
  if (!state.staged) return null;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8')));
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(CONTENT_PATH, 'utf8')));
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene, id: scene.sceneId, conditions: scene.conditions,
      functions: scene.functions, strings: scene.strings,
    });
  }
  // The real mt/IMG_M_* sizes (the tracked chain input the route generator
  // replays with): scripted camera moves clamp to the map width
  // (Map_procCamera), so a placeholder size changes how many frames a move
  // takes and the prefix replay would drift from the frozen envelope.
  const roomDims = JSON.parse(fs.readFileSync(ROOM_DIMS_PATH, 'utf8'));
  const imageDimensions = new Map();
  for (const scene of maps) {
    const d = roomDims[String(scene.imageId)];
    if (!d) throw new Error(`rop2 scene model: no room size for image ${scene.imageId} in ${ROOM_DIMS_PATH}`);
    if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: d.w, h: d.h });
  }
  return { state, scenario, content, maps, imageDimensions };
}

export function newRoP2MirrorSession(model) {
  return new Rop2GameSession({
    maps: model.maps,
    sprites: [],
    imageDimensions: model.imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

const trimBytes = (a) => {
  const x = [...(a || [])];
  while (x.length && x[x.length - 1] === 0) x.pop();
  return x;
};

/** Full run bank of a mirror session — the same oracle fields the drivers
 *  compare per step (mirrors boot.js `bankView`). */
export function mirrorBank(session) {
  const g = session.game;
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trimBytes(g.eventBytes),
    under: trimBytes(g.underBytes),
    char: trimBytes(g.charBytes),
    pass: trimBytes(g.passCharBytes),
    listUp: trimBytes(g.listUpCharBytes),
    keywords: trimBytes(g.keywordBytes),
    select: trimBytes(g.selectBytes),
    situ: trimBytes(g.situBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    roster: session.charMenuRoster(),
    cursorType: g.cursorType,
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

/** Node mirror of boot.js `pumpRoute`: drains dialogue/popup/select/minigame
 *  waits to the next idle/gameover boundary. `skipArmed` reproduces the fast
 *  lane's skip-drive exactly (flag raised only on non-interactive stops --
 *  never over select/popup/minigame/gameover/credits, nor over the
 *  'yield'/'screenFx' parks where the script itself cancelled skip, op54
 *  @0x3ebdc parking 'screenFx' via `_parkCameraArm` -- dialogue advanced
 *  through tick() while skipping, cleared at every interactive stop and
 *  in the finally). `picks` is the route pick FIFO. */
export function pumpMirror(session, picks, { skipArmed = false, limit = 9000 } = {}) {
  const routePicks = picks;
  let steps = 0;
  const noArmStop = () => ['select', 'popup', 'minigame', 'gameover', 'credits', 'yield', 'screenFx'].includes(session.wait);
  if (skipArmed && !noArmStop()) session.setSkipEvent(true);
  try {
    for (;;) {
      if (session.error) throw new Error(`rop2 mirror: VM halt: ${session.error.message}`);
      if (steps++ > limit) throw new Error(`rop2 mirror: drain stall (wait=${session.wait}, queue=${session.funcQueue.length})`);
      if (session.wait === 'dialogue') {
        // Synthetic accelerator frame: pass 0 so a skipped frame does not
        // fabricate chapter seconds (S02-V02 / S18-03: real skipped frames DO charge).
        if (session.skipping) session.tick(0);
        else session.advanceDialogue();
        continue;
      }
      if (session.wait === 'popup') {
        if (session.skipping) session.setSkipEvent(false);
        session.dismissPopup();
        continue;
      }
      if (session.wait === 'select') {
        if (routePicks.length === 0 || typeof routePicks[0] !== 'number') {
          throw new Error('rop2 mirror: unresolved select');
        }
        if (session.skipping) session.setSkipEvent(false);
        session.respondSelect(routePicks.shift());
        continue;
      }
      if (session.wait === 'minigame') {
        const head = routePicks[0];
        if (!head || typeof head !== 'object'
          || (head.mg !== 'success' && head.mg !== 'failure' && head.mg !== 'return')) {
          throw new Error('rop2 mirror: unresolved minigame handoff');
        }
        routePicks.shift();
        if (session.skipping) session.setSkipEvent(false);
        session.resolveMinigame({ id: session.pendingRequest.slot, outcome: head.mg });
        continue;
      }
      if (session.wait === 'gameover') return;
      if (session.wait === 'credits') {
        // Staff-roll park (op26 `EventMgr_onFunctions` case 26 @0x3ef8c ->
        // `EventMgr_loadStaff @0x3baa4`, busy on `_eventManager[0x4b4]`): the
        // host releases it ONLY through resolveCredits() (the app.js
        // `creditsFinished` seam: the credits adapter ran the roll to its
        // native threshold `floor((16L+395)/3)`, i.e. the `EventMgr_freeStaff
        // @0x3b844` half — Text_unloadText(5) + em[0x4b4]=0). resolveCredits
        // refuses unless parked, clears the park AND pumps the SAME chunk
        // tail (the gallery op95 unlocks sit behind it) — never a manual
        // clear past it, or the oracle would freeze a tail nothing ran.
        session.resolveCredits();
        continue;
      }
      if (session.wait === null && session.funcQueue.length === 0) return;
      if (session.skipping) session.tick(0); // synthetic accelerator frame (S02-V02 / S18-03)
      else session.tick();
    }
  } finally {
    if (skipArmed && session.skipping) session.setSkipEvent(false);
  }
}

/** Door/object/zone hit-test model of the CURRENT mirror state (hotspot ids
 *  the native cursor could latch): live door containers, live event zones
 *  (enabled), and the staged scenario's placed-sprite event ids for the
 *  scene record — the same `scenario.byScene` record the room renderer
 *  paints (`boot.renderRoom` -> `planRoomSprites(currentRoom)`). */
export function mirrorHotspotIds(model, session) {
  const scene = model.scenario.byScene.get(session.mapId);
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

function condChunkOf(model, sceneId, chunkId) {
  const scene = model.scenario.byScene.get(sceneId);
  return scene?.conditions?.chunks?.find((c) => c.id === chunkId) ?? null;
}

function isTrivialSetupChunk(hex) {
  return typeof hex === 'string' && hex.length > 0 && hex.length / 2 <= 4;
}

/** One route verb through the mirror, exactly like boot.js routePlanRun maps
 *  plan steps onto the pack-scoped verbs (mix uses the content recipe lookup,
 *  disasm the content DI row lookup, waitTimer the honest chapter-clock
 *  advance — boot.js `routeAdvanceClock`: 1 s slices of the VM's OWN
 *  `advanceGameClock`, pump between slices, stop when the timer EXPIRES
 *  (timerExpiry effect: bit 44 + TimerOff + trigger-255 C13 dispatch inside
 *  the frozen VM; never a door verb, never a direct dispatch)).
 *  Returns the effect types of the step. */
export function mirrorVerb(model, session, action, picks, { skipArmed = false } = {}) {
  const a = action;
  const effectsBefore = session.effects.length;
  let dispatched = true;
  if (a.door !== undefined) dispatched = session.inspect(Number(a.door));
  else if (a.waitTimer !== undefined) {
    if (a.waitTimer !== 'expire') throw new Error(`rop2 mirror: waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}`);
    let guard = 0;
    for (;;) {
      if (guard++ > 60000) throw new Error('rop2 mirror: chapter-clock advance budget exhausted');
      if (session.error) throw new Error(`rop2 mirror: VM halt: ${session.error.message}`);
      const t = session.game.timer2;
      if (session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry')) break;
      if (t.limitMs <= 0) {
        throw new Error(`rop2 mirror: waitTimer:expire with no armed chapter timer at scene ${session.mapId} (op28 never ran — the endings must time out honestly)`);
      }
      if (session.wait === 'gameover') break;
      if (t.paused) {
        session.tick(0); // room-idle frame = GameFrame_Process resume edge
        pumpMirror(session, picks, { skipArmed });
        continue;
      }
      const remain = t.limitMs - t.elapsedMs;
      // OFF-GRID PHASE (the ending-3 boundary, same rule as the fixtures'
      // advanceClockToExpiry in tests/fixtures/rop2-routes/lib.mjs): a
      // grid-aligned clock is a simulation artifact — the native accrues
      // per-render-frame deltas (the pack's own `timer.tickMs`), so a live
      // session ALWAYS carries sub-second phase between TimerOn and the wait.
      // Slicing whole seconds from elapsedMs == 0 lands the tick alarm
      // EXACTLY on remain == minutes*60000, where the alarm test (remain <=)
      // and cond-9 mode 0 (remain <, strict) disagree. Leading with one
      // native frame puts every whole-minute crossing strictly under its
      // threshold, the way a player crosses it.
      const frameMs = session.gamePack?.timer?.tickMs ?? ROP2_PACK.timer.tickMs;
      let slice = Math.max(1, Math.min(remain, 1000));
      if (t.elapsedMs % 1000 === 0 && remain > frameMs && frameMs < 1000) {
        slice = Math.min(frameMs, remain); // one native frame off the grid
      }
      session.advanceGameClock(slice, 0);
      pumpMirror(session, picks, { skipArmed });
    }
    dispatched = true;
  }
  else if (a.edge !== undefined) dispatched = session.moveEdge(Number(a.edge));
  else if (a.use !== undefined) session.selectUseSlot(Number(a.use));
  else if (a.charMenu !== undefined) session.charMenuSelect(Number(a.charMenu));
  else if (a.mix !== undefined) {
    const slots = Array.isArray(a.mix) ? a.mix : a.mix.slots;
    const A = Number(slots[0]);
    const B = Number(slots[1]);
    const inv = session.game.itemSlots;
    const rec = model.content.recipes.find((x) => (x.in0 === inv[A] && x.in1 === inv[B])
      || (x.in1 === inv[A] && x.in0 === inv[B]));
    if (!rec) throw new Error(`rop2 mirror: no native recipe for slot pair ${String(inv[A])}+${String(inv[B])}`);
    // Same corrected held-slot rule as boot.js `routeMix`: the merge-held
    // item is the cursor-ARMED slot (`useData[1]` while the mode byte is 1),
    // never an `inv[b] === cursorType` probe of the (item-type-aliased)
    // cursor byte the old model used.
    const armed = session.game.cursorType === 1 && Number.isInteger(session.game.useData?.[1]);
    const heldCursor = armed && session.game.useData[1] === B ? B : A;
    const partner = heldCursor === A ? B : A;
    const heldMix = model.content.itemById.get(inv[heldCursor])?.mix ?? null;
    session.combineSlots(heldCursor, partner, { ...rec, heldMix });
  } else if (a.disasm !== undefined) {
    const slot = Number(a.disasm.slot);
    const type = session.game.itemSlots[slot];
    const item = model.content.itemById.get(type);
    if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) {
      throw new Error(`rop2 mirror: item ${String(type)} has no disassembly row`);
    }
    const row = model.content.disasmById.get(item.disAsm);
    if (!row || row.parentItem !== type) {
      throw new Error(`rop2 mirror: disasm row ${item.disAsm} does not belong to item ${type}`);
    }
    session.disassembleSlot(slot, {
      id: row.id, parentItem: row.parentItem, outputs: row.outputs, itemDisAsm: item.disAsm,
    });
  } else if (a.enter !== undefined) session.loadMap(Number(a.enter));
  else if (a.dispatch !== undefined) dispatched = session.dispatchEvent(Number(a.trigger ?? 1), Number(a.dispatch));
  else if (a.opening === true) { session.loadMap(0); dispatched = true; }
  else throw new Error(`rop2 mirror: unknown action ${JSON.stringify(a)}`);
  pumpMirror(session, picks, { skipArmed });
  return { effects: session.effects.slice(effectsBefore), dispatched };
}

/** Decode a staged-scene string id exactly like `mapStringSafe` (op21). */
export function mirrorString(model, mapId, textId) {
  const scene = model.scenario.byScene.get(mapId);
  const entry = scene?.strings?.entries?.find((item) => item.id === textId);
  return entry ? String(entry.text ?? '') : '';
}

/** Replay a verb list on the mirror, stopping at (and excluding) the first
 *  door verb the audit rejects: any `{door:13}` (boot.js `assertRoP2PlanStep`
 *  bans the expiry chunk from every plan, scene-blind — the honest timer verb
 *  is `{waitTimer:'expire'}`), or a `{door:N}` that is NOT a hotspot of the
 *  scene it would fire in. Result: { rejectIndex, reject: {i,n,scene,door,
 *  tag}|null, stepsRun, stepEffects: [[type..]..] } — one shared pass feeds
 *  the door audit, the textId oracle and the textMissing guard. */
function replayUntilDoorReject(model, session, actions, picks, numbers) {
  const stepEffects = [];
  for (let i = 0; i < actions.length; i += 1) {
    const a = actions[i];
    if (a.door !== undefined) {
      const id = Number(a.door);
      if (id === ROP2_PACK.timer.expiryChunk) {
        return {
          rejectIndex: i,
          reject: { i, n: numbers ? numbers[i] : i, scene: session.mapId, door: id, tag: 'timer-facade' },
          stepsRun: i,
          stepEffects,
          finalBank: mirrorBank(session),
        };
      }
      if (!mirrorHotspotIds(model, session).has(id)) {
        return {
          rejectIndex: i,
          reject: { i, n: numbers ? numbers[i] : i, scene: session.mapId, door: id, tag: 'door-not-modelled' },
          stepsRun: i,
          stepEffects,
          finalBank: mirrorBank(session),
        };
      }
    }
    const before = session.effects.length;
    mirrorVerb(model, session, a, picks);
    stepEffects.push(session.effects.slice(before).map((e) => e));
    if (session.wait === 'gameover') return { rejectIndex: null, reject: null, stepsRun: i + 1, stepEffects, terminal: true, finalBank: mirrorBank(session) };
  }
  return { rejectIndex: null, reject: null, stepsRun: actions.length, stepEffects, terminal: false, finalBank: mirrorBank(session) };
}

/** Audit a FAST route tail: envelope-imported savepoint state, plan verbs
 *  (boot-verb shapes) and plan.picks — exactly what the page's one-click
 *  `#rop2-plan-go` submission runs. `textIds[i]` is the frozen per-step
 *  textbox sequence; `textMissing` must stay 0 (empty-textbox decode
 *  regressions produce `textMissing` effects through `op21`). */
export function auditFastRoute(model, route) {
  const session = newRoP2MirrorSession(model);
  // The embed's checkpoint object must never be installed by reference:
  // importCheckpoint aliases rop2.state into the live game, so a reused
  // envelope would carry one replay's mutations into the next.
  session.importCheckpoint(JSON.parse(JSON.stringify(route.envelope.checkpoint)));
  const tail = route.steps.slice(route.savepointStep + 1);
  const replay = replayUntilDoorReject(model, session, route.plan.steps,
    [...(route.plan.picks || [])], tail.map((s) => s.n));
  const textIds = [];
  let textMissing = 0;
  for (let i = 0; i < replay.stepEffects.length; i += 1) {
    const ids = [];
    let scene = tail[i]?.beforeMap ?? null;
    for (const e of replay.stepEffects[i]) {
      if (e.type === 'textMissing') textMissing += 1;
      if (e.type === 'textbox' && Number.isInteger(e.textId)) ids.push(e.textId);
      if (Number.isInteger(e.mapId)) scene = e.mapId;
    }
    textIds.push({ n: tail[i]?.n ?? i, scene, textIds: ids });
  }
  return { ...replay, textIds, textMissing, tailSteps: tail.length };
}

/** Audit a PLAIN (step-by-step) route: from the new-game opening through all
 *  frozen steps with the route pick FIFO. */
export function auditPlainRoute(model, route) {
  const session = newRoP2MirrorSession(model);
  return replayUntilDoorReject(model, session, route.steps.map((s) => s.action),
    [...(route.picks || [])], route.steps.map((s) => s.n));
}

/** Skip-drive neutrality: the same plan tail from the envelope must produce
 *  byte-identical per-step banks with the skip flag disarmed vs armed (the
 *  fast lane's only deviation from plain play is the real-time throttle). */
export function fastRouteSkipNeutrality(model, route) {
  const run = (skipArmed) => {
    const session = newRoP2MirrorSession(model);
    session.importCheckpoint(JSON.parse(JSON.stringify(route.envelope.checkpoint)));
    const picks = [...(route.plan.picks || [])];
    const banks = [];
    for (const a of route.plan.steps) {
      mirrorVerb(model, session, a, picks, { skipArmed });
      banks.push(mirrorBank(session));
      if (session.wait === 'gameover') break;
    }
    return banks;
  };
  return { plain: run(false), skip: run(true) };
}

/** Prefix replay through the SAME frozen verbs: new game + steps
 *  [0..savepointStep] -> exportCheckpoint() (the game's own save seam),
 *  canonicalised through ONE import -> export round trip exactly like
 *  gen-fast-data.mjs (the frozen VM's loadTimer re-arm installs an armed
 *  clock PAUSED, so the stored envelope is the fixed-point export the
 *  browser `#rop2-qs-save` reproduces). */
export function replayRoutePrefix(model, route) {
  const session = newRoP2MirrorSession(model);
  const picks = [...(route.picks || [])];
  for (const step of route.steps.slice(0, route.savepointStep + 1)) {
    mirrorVerb(model, session, step.action, picks);
  }
  const cp = session.exportCheckpoint();
  const norm = newRoP2MirrorSession(model);
  norm.importCheckpoint(JSON.parse(JSON.stringify(cp)));
  return norm.exportCheckpoint();
}
