/** RoP3 model-replay harness — shared library (ANALYSIS ONLY, model evidence).
 *
 * Mirrors tests/fixtures/rop2-routes/lib.mjs but for the RoP3 VM
 * (`src/packs/rop3/core/vm.js`). It drives a `RoP3GameSession` through ONLY the
 * legal facade (public GameSession/RoP3GameSession methods):
 *   - `loadMap(sceneId)`  — pack scene entry (boot.js `enterScene`).
 *   - `inspect(eventId)`  — native `EventMgr_OnEventMsgOkKey` hotspot (trigger 2).
 *   - `moveEdge(edge)`    — native `EventMgr_onMsgMoveEdge` (trigger 255).
 *   - `advanceDialogue()` / `moveSelectCursor` + `beginSelectConfirm` (+ the
 *     close-fade frames) / `dismissPopup()` / `releaseCloseUp()`.
 *   - `resolveMinigame({id,outcome})` / `resolveGameOver()`.
 *   - `tick(ms)` — one host frame: the VM's OWN real-ms clocks and FIFO pump.
 * No `setSwitch*` is ever called directly by a route; every switch change must
 * originate from a VM opcode executed during a drain.
 */
import fs from 'node:fs';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { parseRoP3ConditionChunk } from '../../../src/packs/rop3/core/cond.js';
import { ROP3_GEOMETRY, decodeRoP3FunctionChunk, CONDITION_NAMES_ROP3 } from '../../../src/packs/rop3/core/opcode.js';
import { RoP3GameSession, ROP3_TRIGGER_OKKEY, ROP3_TRIGGER_GENERIC, ROP3_TIMER_EVENT_BIT, ROP3_TIMER_EXPIRY_CHUNK, ROP3_MS_PER_SECOND } from '../../../src/packs/rop3/core/vm.js';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { MAPS_FILE, MANIFEST_FILE, CONTENT_FILE } from './chain-paths.mjs';

export { ROP3_TRIGGER_OKKEY, ROP3_TRIGGER_GENERIC, ROP3_TIMER_EVENT_BIT, ROP3_TIMER_EXPIRY_CHUNK, ROP3_MS_PER_SECOND };

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Room-core background sizes (mt/IMG_M_%d) from the manifest. */
function imageDimensions(manifest) {
  const dims = new Map();
  try {
    const byId = new Map((manifest.images || []).map((im) => [im.id, im]));
    for (const r of manifest.records || []) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
  } catch { /* manifest optional in analysis mode */ }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

/** Load the RoP3 scenario keyed by unique scene id (boot.js's construction). */
export function loadWorld() {
  const mapsJson = JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8'));
  const scenario = loadRoP3Scenario(mapsJson);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  const content = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
  const endSections = Array.isArray(content.endings) ? content.endings.map((r) => r.section) : null;
  return { scenario, maps, dims: imageDimensions(manifest), content, endSections };
}

/** The VM's own default LCG (`defaultRoP3Rng` in vm-rop3.js, identical
 *  arithmetic) with its state exposed, so a cloned search session continues
 *  the SAME stream a cold replay draws (the closure-held default would restart
 *  at the seed in every clone and desynchronise see-time / analog draws). */
function harnessRng(seed = 1103515245) {
  const rng = (lo, hi) => {
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) {
      throw new RangeError(`rop3 rng: invalid inclusive range ${lo}..${hi}`);
    }
    rng.state = (rng.state * 1103515245 + 12345) & 0x7fffffff;
    return lo + (rng.state % (hi - lo + 1));
  };
  rng.state = seed;
  return rng;
}

/** Fresh RoP3 session (persistent profile starts empty). */
export function newSession(world) {
  return new RoP3GameSession({
    maps: world.maps, sprites: [], imageDimensions: world.dims, gamePack: ROP3_PACK,
    clearCount: 0, endSections: world.endSections, rng: harnessRng(),
  });
}

const isPlain = (v) => v !== null && typeof v === 'object' && !ArrayBuffer.isView(v)
  && !(v instanceof Map) && !(v instanceof Set) && !Array.isArray(v);

/** Structural deep copy of VM data (typed arrays, Maps, Sets, arrays, plain
 *  objects). Functions are never copied — see assignDeep. */
function deepClone(v, seen = new Map()) {
  if (v === null || typeof v !== 'object') return v;
  if (seen.has(v)) return seen.get(v);
  let out;
  if (ArrayBuffer.isView(v)) out = v.slice();
  else if (v instanceof Map) { out = new Map(); seen.set(v, out); for (const [k, x] of v) out.set(k, deepClone(x, seen)); return out; }
  else if (v instanceof Set) { out = new Set(); seen.set(v, out); for (const x of v) out.add(deepClone(x, seen)); return out; }
  else if (Array.isArray(v)) { out = []; seen.set(v, out); for (const x of v) out.push(deepClone(x, seen)); return out; }
  else {
    out = Object.create(Object.getPrototypeOf(v));
    seen.set(v, out);
    for (const k of Object.keys(v)) if (typeof v[k] !== 'function') out[k] = deepClone(v[k], seen);
    return out;
  }
  seen.set(v, out);
  return out;
}

/** Copy `src`'s data into `dst` IN PLACE, keeping `dst`'s own closures: the
 *  VM's live sub-objects (evtFx byte block, world3 camera/cursor blocks + its
 *  env bound to the owning session) carry functions that close over their
 *  own session/buffers, so they are refilled, never replaced. */
function assignDeep(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (typeof v === 'function') continue;
    const d = dst[k];
    if (ArrayBuffer.isView(v) && ArrayBuffer.isView(d) && d.length === v.length && d.constructor === v.constructor) d.set(v);
    else if (isPlain(v) && isPlain(d)) assignDeep(d, v);
    else dst[k] = deepClone(v);
  }
}

/** Deep-clone a live session for incremental search (analysis only; NOT a
 *  product save/load path). Copies every mutable own property, deep-copies the
 *  run state + profile, and SHARES the read-only maps (the VM only mutates
 *  per-entry `pc`, re-wrapped here). */
export function cloneSession(session) {
  const copy = new RoP3GameSession({
    maps: [...session.mapsById.values()], sprites: [], imageDimensions: session.imageDims,
    gamePack: session.gamePack, clearCount: session.game.clearCount,
    endSections: session.endSections, domains: session.condDomainLimits,
    rng: harnessRng(session.rng?.state),
  });
  const skip = new Set(['mapsById', 'spriteFrames', 'imageDims', 'gamePack', 'profile', 'src', 'endSections', 'condDomainLimits', 'endingLayout', 'scriptGeometry', 'funcQueue', 'characterData', 'rng', 'nativeRandom', 'srcTraceSink', 'world3Hooks']);
  for (const key of Object.keys(session)) {
    if (skip.has(key)) continue;
    const v = session[key];
    if (typeof v === 'function') continue;
    const d = copy[key];
    if (isPlain(v) && isPlain(d)) assignDeep(d, v);
    else copy[key] = deepClone(v);
  }
  copy.profile = deepClone(session.profile);
  copy.funcQueue = session.funcQueue.map((e) => ({ ...deepClone({ ...e, instructions: null }), instructions: e.instructions }));
  copy.characterData = session.characterData;
  copy._rebuildSrc();
  return copy;
}

// ---- bank readers (native encodings: 2-bit MSB-first, 1-bit LSB-first) ----

const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
const bit1 = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };

/** Compact oracle of the legal session state (banks trimmed of trailing 0s). */
export function bankView(session) {
  const g = session.game;
  return {
    mapId: session.mapId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.swEventBytes),
    char: trim(g.swCharBytes),
    keyword: trim(g.swKeywordBytes),
    select: trim(g.swSelectBytes),
    situ: trim(g.swSituBytes),
    mission: trim(g.swMissionBytes),
    profile: trim(g.swProfileBytes),
    passChar: trim(g.passCharBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1],
    cursorType: g.cursorType ?? 0,
    charHp: [...(g.charHp ?? [])],
    rTimerOn: g.rTimerOn === true,
    tickTimeS: g.tickTimeS,
    tickEvtNum: g.tickEvtNum,
    timerLimit: g.timer2?.limitMs ?? 0,
    profileEndings: [...session.profile.endings],
    clearCount: g.clearCount ?? 0,
  };
}

/** Deterministic dedup key over the legal state. */
export function stateKey(session) {
  return JSON.stringify(bankView(session));
}

// ---- live hotspot set (the door-verb rule) ----

/** Native hotspot ids of the CURRENT scene — exactly what a cursor OK-key press
 *  can dispatch in-engine (`Cursor_checkObject @0x354c8` -> `EventMgr_OnEventMsgOkKey
 *  @0x4beb8`, trigger 2): the live door records, the ENABLED event zones, and the
 *  scenario's placed-sprite event ids. A `{door:N}` route step whose N is NOT in
 *  this set is a facade — the replay REFUSES it (see `_replay.mjs`). The timer
 *  expiry (chunk 3 via `GameFrame_TimerGameOver @0x502e8`) is NEVER a hotspot. */
export function liveHotspotIds(session, world) {
  const scene = world?.scenario?.byScene?.get(session.mapId) ?? session.mapsById.get(session.mapId);
  const ids = new Set();
  for (const door of session.game.doors || []) {
    if (door && Number.isInteger(door.eventId) && door.eventId >= 0) ids.add(door.eventId);
  }
  for (const zone of session.game.zones || []) {
    if (zone && zone.enabled !== false && Number.isInteger(zone.eventId)) ids.add(zone.eventId);
  }
  for (const sprite of (scene && scene.sprites) || []) {
    if (Number.isInteger(sprite.eventId)) ids.add(sprite.eventId);
  }
  return ids;
}

/** Open edge verbs (edgeMap[dir] signed > 0): `moveEdge(dir+1)`. */
export function openEdges(session) {
  const out = [];
  const em = session.game.edgeMap || [];
  for (let dir = 0; dir < 4; dir += 1) {
    const raw = em[dir];
    if (raw === undefined || raw === null) continue;
    const s = (raw & 0xff) > 127 ? (raw & 0xff) - 256 : (raw & 0xff);
    if (s > 0) out.push(dir + 1);
  }
  return out;
}

// ---- drains ----

// ---- the player/native frame loop (one VM frame per call) ----

/** One native render frame (the host's room/event slice: `session.tick()`). */
export function frame(session) { return session.tick(); }

/** Answer the NON-BRANCHING waits exactly as the live host loop does for a
 *  player who presses OK whenever OK is honoured, one frame at a time:
 *   - dialogue: a COUNTED box ([em+0x80] dwell, integer) ignores OK and closes
 *     itself on the event frame clock (tickMovie @0x49f18) -> frames only; an
 *     ordinary box takes the OK (advanceDialogue).
 *   - closeUp: OK clears [em+0x7c] (releaseCloseUp); the NEXT frame's
 *     tickMovie frees it and resumes (@0x4a070) -> frame.
 *   - popup: OK (dismissPopup).
 *   - every other engine-owned wait (yield / screenFx camera, see-time,
 *     tone/mosaic latches / title banner / delay ...) and a queued idle: frames.
 *  Returns false for waits the caller must branch on (select / minigame /
 *  gameover / credits) or a drained idle room. */
export function stepPlayerWait(session) {
  switch (session.wait) {
    case 'dialogue':
      if (Number.isInteger(session.dialogue?.dwell) && !session.skipping) frame(session);
      else session.advanceDialogue();
      return true;
    case 'closeUp':
      if (session.game.closeUpOn) session.releaseCloseUp(); else frame(session);
      return true;
    case 'popup': session.dismissPopup(); return true;
    case 'select': case 'minigame': case 'gameover': case 'credits': return false;
    case null:
      if (session.funcQueue.length === 0) return false;
      frame(session);
      return true;
    default: frame(session); return true;
  }
}

/** Answer a SELECT the way the player does on the native select surface:
 *  setSelect opens with NO row highlighted (cursor = row count, STimer
 *  paused), so the player first lands the row (moveSelectCursor), then
 *  presses OK on it (beginSelectConfirm), and the select box runs its close
 *  fade frame by frame (advanceGameTime closePhase) until the script resumes
 *  (finishSelectResume) — never the synchronous respondSelect shortcut. */
export function answerSelect(session, index, { limit = 400 } = {}) {
  const sel = session.select;
  if (session.wait !== 'select' || !sel) throw new Error(`answerSelect: not waiting for selection (wait=${session.wait})`);
  const row = Math.max(0, Math.min(index, sel.options.length - 1));
  if (sel.selected !== row) session.moveSelectCursor(row - sel.selected);
  session.beginSelectConfirm(row, sel.id);
  for (let n = 0; session.wait === 'select' && session.select?.id === sel.id; n += 1) {
    if (n > limit) throw new Error(`answerSelect: select ${sel.id} never closed`);
    frame(session);
  }
  return row;
}

/**
 * Drain the FIFO to the next boundary, answering only the non-branching waits.
 * Returns { terminal } where terminal is 'gameover'|'credits'|null; if a
 * SELECT or MINIGAME wait is reached it is LEFT OPEN (caller branches).
 */
export function drainToBoundary(session, { limit = 6000 } = {}) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`drain halt: ${session.error.message}`);
    if (steps++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId} queue=${session.funcQueue.length}`);
    if (stepPlayerWait(session)) continue;
    switch (session.wait) {
      case 'select': return { boundary: 'select' };
      case 'minigame': return { boundary: 'minigame' };
      case 'gameover': case 'credits': return { boundary: 'terminal', terminal: session.wait };
      default: return { boundary: 'idle' };
    }
  }
}

/** Full drain resolving selects with `index` and minigames with `outcome`
 *  (used by the fresh opening). Terminal waits return their kind. */
export function drain(session, { selectIndex = () => 0, minigameOutcome = () => 'success', limit = 6000 } = {}) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`drain halt: ${session.error.message}`);
    if (steps++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId} queue=${session.funcQueue.length}`);
    if (stepPlayerWait(session)) continue;
    switch (session.wait) {
      case 'select': answerSelect(session, selectIndex(session)); break;
      case 'minigame': session.resolveMinigame({ id: session.pendingRequest.slot, outcome: minigameOutcome(session) }); break;
      case 'gameover': case 'credits': return session.wait;
      default: return null;
    }
  }
}

/** Legal first-room new game: enter scene 0 (RoP3's opening) and drain. */
export function startGame(session) {
  session.effects = [];
  session.loadMap(0);
  return drain(session);
}

// ---- the honest chapter clock (timer-expiry step, first-class verb) ----

/** Real ms for one room-idle host slice while the player waits out the
 *  clock: at most `sliceMs`, and never across a timer threshold — a slice
 *  lands exactly on the op34 alarm edge (remaining < secs*1000) or the
 *  expiry, so the alarm event and the TimerGameOver are crossed on separate
 *  frames as with the native ~50 ms frame (one oversized slice would cross
 *  both inside one GameFrame_drawTimer poll, which no real frame does). */
export function idleSliceMs(session, sliceMs = 1000) {
  const g = session.game;
  let step = sliceMs;
  for (const t of [g.timer2, g.rTimer]) {
    if (!t || !(t.limitMs > 0) || t.paused) continue;
    const remain = t.limitMs - t.elapsedMs;
    if (remain > 0) step = Math.min(step, remain);
    if (Number.isInteger(g.tickTimeS) && g.tickTimeS !== -1) {
      const toAlarm = remain - g.tickTimeS * ROP3_MS_PER_SECOND + 1; // first ms with remaining < secs*1000
      if (toAlarm > 0) step = Math.min(step, toAlarm);
    }
  }
  return Math.max(1, Math.floor(step));
}

/**
 * Accrue the VM's OWN chapter clock in <= `sliceMs` slices until the chapter
 * timer EXPIRES, draining the pump between slices — the Node mirror of
 * boot.js. Expiry runs INSIDE the VM (`_pollRoP3Timer` ->
 * `_fireRoP3TimerExpiry`), which writes event bit 0x2C, turns the timer off
 * and dispatches chunk 3 with trigger 255 — never a door verb, never a direct
 * dispatch.
 */
export function advanceClockToExpiry(session, pump, { sliceMs = 1000, budget = 200000 } = {}) {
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
      if (t.limitMs <= 0) throw new Error(`waitTimer:expire with no armed chapter timer at scene ${session.mapId} (limitMs=${t.limitMs})`);
      if (session.wait === 'gameover' || session.wait === 'credits') break;
      if (session.wait === 'select' || session.wait === 'minigame') break; // caller branches
      // the host's room-idle slice: tick(realMs) resumes the paused clocks
      // (GameFrame_Process @0x50074) and accrues the slice's real ms
      // (MC_knlCurrentTime) before GameFrame_drawTimer polls.
      if (session.wait === null && session.funcQueue.length === 0) session.tick(idleSliceMs(session, sliceMs));
      else session.tick();
      pump(session);
    }
  } finally {
    if (session.dispatchEvent === originalDispatch) delete session.dispatchEvent;
    else session.dispatchEvent = originalDispatch;
  }
  return { expired, effects: session.effects.slice(effectsBefore), dispatches };
}

/** Run the candidate's OWN chapter clock forward in honest slices until the VM
 *  reaches a terminal/ending boundary. This is the vector for every RoP3
 *  timer-driven ending: `GameFrame_drawTimer` (`_pollRoP3Timer`) either fires
 *  the op34 TICK ALARM (`_fireTimerAlarm`, dispatching the armed chunk with
 *  trigger 255) or, once the alarm is disarmed and elapsed >= limit, the
 *  TimerGameOver terminus (`_fireRoP3TimerExpiry`: event bit 0x2C + TimerOff +
 *  chunk 3, trigger 255). Both are INTERNAL to the clock; neither is a verb.
 *  The clock is advanced only through `advanceGameClock` (the sole writer) and
 *  only while the VM is idle. */
export function runChapterClock(session, pump, { sliceMs = 1000, budget = 20000, maxMs = 900000 } = {}) {
  const effectsBefore = session.effects.length;
  const dispatches = [];
  const originalDispatch = session.dispatchEvent;
  session.dispatchEvent = function (triggerType, eventId) {
    dispatches.push([triggerType, eventId]);
    return originalDispatch.call(this, triggerType, eventId);
  };
  let advanced = 0;
  try {
    for (let i = 0; i < budget; i += 1) {
      if (session.error) throw new Error(`waitTimer: VM halt: ${session.error.message}`);
      if (session.wait === 'gameover' || session.wait === 'credits') break;
      if (session.wait === 'select' || session.wait === 'minigame') break;
      const fresh = session.effects.slice(effectsBefore);
      if (fresh.some((e) => e.type === 'gameover' || (e.type === 'ending' && e.endingId !== undefined))) break;
      const t = session.game.timer2;
      if (session.wait === null && session.funcQueue.length === 0 && t.limitMs > 0) {
        // the host's room-idle slice (app rop3GameSlice: tick(sliceWallMs)):
        // resume the paused clocks, accrue the slice's real ms, poll the timer.
        const step = idleSliceMs(session, sliceMs);
        session.tick(step);
        advanced += step;
        pump(session);
        if (advanced > maxMs) break;
        continue;
      }
      session.tick();
      pump(session);
    }
  } finally {
    if (session.dispatchEvent === originalDispatch) delete session.dispatchEvent;
    else session.dispatchEvent = originalDispatch;
  }
  return { advanced, effects: session.effects.slice(effectsBefore), dispatches };
}

/** Assert the honest-clock proof for a `{waitTimer}` step: the VM itself
 *  dispatched the reserved timer chunk (3) with the generic trigger 255, from
 *  either the tick alarm or the TimerGameOver terminus — never a door verb and
 *  never a raw dispatch. Returns the observed path. */
export function assertTimerClockStep(session, pump, { requireExpiry = false } = {}) {
  const res = runChapterClock(session, pump);
  const expiry = res.effects.find((e) => e.type === 'timerExpiry');
  const alarm = res.effects.find((e) => e.type === 'timerAlarm' && (e.eventId === ROP3_TIMER_EXPIRY_CHUNK));
  const chunkDispatches = res.dispatches.filter((d) => d[1] === ROP3_TIMER_EXPIRY_CHUNK && d[0] === ROP3_TRIGGER_GENERIC);
  if (!expiry && !alarm) {
    throw new Error(`waitTimer: the VM clock never produced a timerAlarm(3)/timerExpiry effect (map ${session.mapId})`);
  }
  if (chunkDispatches.length < 1) {
    throw new Error(`waitTimer: chunk ${ROP3_TIMER_EXPIRY_CHUNK} was never dispatched by the VM clock (map ${session.mapId})`);
  }
  const badDispatches = res.dispatches.filter((d) => d[1] === ROP3_TIMER_EXPIRY_CHUNK && d[0] !== ROP3_TRIGGER_GENERIC);
  if (badDispatches.length) {
    throw new Error(`waitTimer: chunk ${ROP3_TIMER_EXPIRY_CHUNK} was dispatched with a non-native trigger ${JSON.stringify(badDispatches)} (only the generic 255 clock dispatch is honest)`);
  }
  if (requireExpiry) {
    if (!expiry || expiry.eventBit !== ROP3_TIMER_EVENT_BIT) throw new Error(`waitTimer: expected the TimerGameOver terminus (event bit ${ROP3_TIMER_EVENT_BIT})`);
    if (session.game.timer2.limitMs !== 0) throw new Error('waitTimer: TimerOff did not disarm the clock');
  }
  return { path: expiry ? 'expiry' : 'alarm', ...res };
}

/** The timer-expiry step as the route format knows it: `{waitTimer:'expire'}`.
 *  ROP3_TIMER_EVENT_BIT is set on the run bank, chunk 3 was dispatched EXACTLY
 *  ONCE and ONLY with trigger 255, and TimerOff disarmed the clock. */
export function assertTimerExpiryStep(session, pump) {
  const res = advanceClockToExpiry(session, pump);
  const expiry = res.effects.find((e) => e.type === 'timerExpiry');
  if (!res.expired || !expiry) throw new Error(`waitTimer: the VM clock never produced a timerExpiry effect (map ${session.mapId})`);
  if (expiry.eventBit !== ROP3_TIMER_EVENT_BIT) throw new Error(`waitTimer: timerExpiry eventBit ${expiry.eventBit} != ${ROP3_TIMER_EVENT_BIT}`);
  if (bit1(session.game.swEventBytes, ROP3_TIMER_EVENT_BIT) !== 1) throw new Error(`waitTimer: event bit ${ROP3_TIMER_EVENT_BIT} not set after expiry`);
  const expiryDispatches = res.dispatches.filter((d) => d[1] === ROP3_TIMER_EXPIRY_CHUNK);
  if (expiryDispatches.length !== 1 || expiryDispatches[0][0] !== ROP3_TRIGGER_GENERIC) {
    throw new Error(`waitTimer: chunk ${ROP3_TIMER_EXPIRY_CHUNK} dispatches ${JSON.stringify(expiryDispatches)} — expected exactly one with trigger ${ROP3_TRIGGER_GENERIC}`);
  }
  if (session.game.timer2.limitMs !== 0) throw new Error('waitTimer: TimerOff did not disarm the clock (limitMs != 0 after expiry)');
  return res;
}

// ---- static corpus analysis (which funcs hold what, gate predicates) ----

const FN_CACHE = new WeakMap();
/** sceneId -> Map(funcId -> instructions|{error}); memoized per world. */
export function sceneFunctions(world) {
  if (FN_CACHE.has(world)) return FN_CACHE.get(world);
  const byScene = new Map();
  for (const scene of world.scenario.byScene.values()) {
    const m = new Map();
    for (const chunk of scene.functions.chunks) {
      try { m.set(chunk.id, decodeRoP3FunctionChunk(hex(chunk.hex), { mapId: scene.sceneId, chunkId: chunk.id })); }
      catch (e) { m.set(chunk.id, { error: e.message }); }
    }
    byScene.set(scene.sceneId, m);
  }
  FN_CACHE.set(world, byScene);
  return byScene;
}

const REF_CACHE = new WeakMap();
/** sceneId -> Map(funcId -> [{condChunk, offset, preds}]); memoized per world. */
export function refsToFunc(world) {
  if (REF_CACHE.has(world)) return REF_CACHE.get(world);
  const byScene = new Map();
  for (const scene of world.scenario.byScene.values()) {
    const fc = scene.functions.chunks.length;
    const m = new Map();
    for (const chunk of scene.conditions.chunks) {
      let nodes;
      try { nodes = parseRoP3ConditionChunk(hex(chunk.hex), fc, { mapId: scene.sceneId, chunkId: chunk.id }, ROP3_GEOMETRY); }
      catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            if (!m.has(n.id)) m.set(n.id, []);
            m.get(n.id).push({ condChunk: chunk.id, offset: n.offset, preds: preds.slice() });
          } else if (n.kind === 'cond') {
            preds.push({ name: CONDITION_NAMES_ROP3[n.code], code: n.code, operands: Array.from(n.operands) });
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    byScene.set(scene.sceneId, m);
  }
  REF_CACHE.set(world, byScene);
  return byScene;
}

const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
const toS16 = (lo, hi) => { const u = (lo | (hi << 8)) & 0xffff; return u > 32767 ? u - 65536 : u; };

/** All cond predicate codes that are genuine bank gates (code >= 13 are
 *  side-effect pseudo-conditions that always return true; code 11 has zero
 *  corpus sites). */
export const GATE_CODES = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);

/** The gate predicates a scene places on a func-id reference. */
export function gatePredsOf(world, sceneId, funcId) {
  const out = [];
  for (const r of (refsToFunc(world).get(sceneId)?.get(funcId) ?? [])) {
    for (const p of r.preds) if (GATE_CODES.includes(p.code)) out.push({ condChunk: r.condChunk, ...p });
  }
  return out;
}

/** Static scene -> scene transition graph (op61 deferred-map targets attributed
 *  to the cond chunks that queue the containing func, plus cond-15 edges). */
const GRAPH_CACHE = new WeakMap();
export function navGraph(world) {
  if (GRAPH_CACHE.has(world)) return GRAPH_CACHE.get(world);
  const byScene = new Map();
  for (const scene of world.scenario.byScene.values()) {
    const fn = sceneFunctions(world).get(scene.sceneId);
    const out = [];
    const funcTargets = new Map();
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode === 61) {
          if (!funcTargets.has(fid)) funcTargets.set(fid, new Set());
          funcTargets.get(fid).add(i.operands[0]);
        }
      }
    }
    const chunkHasTarget = new Map();
    const chunkMeta = new Map();
    for (const chunk of scene.conditions.chunks) {
      let nodes;
      try { nodes = parseRoP3ConditionChunk(hex(chunk.hex), scene.functions.chunks.length, { mapId: scene.sceneId, chunkId: chunk.id }, ROP3_GEOMETRY); }
      catch { continue; }
      const targets = new Set();
      const edges = [];
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'func') for (const t of funcTargets.get(n.id) ?? []) targets.add(t);
          else if (n.kind === 'cond' && n.code === 15) {
            const dir = toS8(n.operands[0]);
            if (dir >= 0 && dir <= 3) edges.push([dir + 1, n.operands[1]]);
          } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
        }
      };
      walk(nodes);
      chunkMeta.set(chunk.id, { edges });
      if (targets.size) chunkHasTarget.set(chunk.id, targets);
    }
    const doorEvs = new Set((scene.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((scene.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    for (const [condId, targets] of chunkHasTarget) {
      for (const t of targets) {
        if (t === scene.sceneId) continue;
        const via = condId === 0 ? 'entry' : doorEvs.has(condId) ? 'door' : spriteEvs.has(condId) ? 'sprite' : 'event';
        out.push({ via, ev: condId, target: t });
      }
    }
    for (const [condId, meta] of chunkMeta) {
      for (const [slot, ev] of meta.edges) {
        for (const t of chunkHasTarget.get(ev) ?? []) if (t !== scene.sceneId) out.push({ via: 'edge', slot, ev, condId, target: t });
      }
    }
    byScene.set(scene.sceneId, out);
  }
  const graph = { byScene };
  GRAPH_CACHE.set(world, graph);
  return graph;
}

/** BFS distance-to-scene over the static transition graph (0 = at scene). */
export function distanceToScene(world, siteScene) {
  const graph = navGraph(world);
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

// ---- needs (gate predicates) + producers (funcs that satisfy them) ----

/** Convert one parsed gate predicate into a bank "need". Codes >= 13 are
 *  side-effect pseudo-conditions (always true) and never yield a need. */
export function predToNeeds(p) {
  const o = p.operands;
  switch (p.code) {
    case 0: return [{ kind: 'char', id: toS8(o[0]), value: toS8(o[1]) }];
    case 1: return [{ kind: 'cursor', value: o[0] & 0xff }];
    case 2: {
      const out = [];
      for (let k = 0; k < 6; k += 2) { const id = toS16(o[k], o[k + 1]); if (id !== -1 && id >= 0) out.push({ kind: 'event', id }); }
      return out;
    }
    case 3: return [{ kind: 'endbit', id: toS8(o[0]) }];
    case 4: return [{ kind: 'charhp', id: toS8(o[0]), threshold: toS8(o[1]), mode: toS8(o[2]) }];
    case 5: return [{ kind: 'item', id: o[0] & 0xff }];
    case 6: return [{ kind: 'keyword', id: toS8(o[0]), value: toS8(o[1]) }];
    case 7: return [{ kind: 'usechar', id: o[0] & 0xff }];
    case 8: return [{ kind: 'select', idx: (o[1] + (o[0] << 2)) & 0xff }];
    case 9: return [{ kind: 'situ', id: o[0] & 0xff }];
    case 10: return [{ kind: 'timer', seconds: toS8(o[0]), mode: toS8(o[1]) }];
    case 12: return [{ kind: 'cursor', value: 1 }, { kind: 'item', id: o[0] & 0xff }, { kind: 'useitemArm', id: o[0] & 0xff }];
    default: return [];
  }
}

const needKey = (n) => `${n.kind}:${n.id ?? n.idx ?? n.value ?? ''}:${n.value ?? ''}:${n.threshold ?? ''}:${n.mode ?? ''}`;

/** Whether a need holds against a bankView snapshot. */
export function needSatisfied(n, bank) {
  switch (n.kind) {
    case 'char': return bits2(bank.char, n.id) === n.value;
    case 'cursor': return bank.cursorType === n.value;
    case 'event': return bit1(bank.events, n.id) === 1;
    case 'endbit': return bit1(bank.profileEndings, n.id) === 1;
    case 'charhp': return n.mode === 0 ? (bank.charHp[n.id] ?? 0) < n.threshold : (bank.charHp[n.id] ?? 0) >= n.threshold;
    case 'item': return bank.inventory.includes(n.id);
    case 'keyword': return bits2(bank.keyword, n.id) === n.value;
    case 'usechar': return bank.useDataChar === n.id;
    case 'select': return bits2(bank.select, n.idx) === 1;
    case 'situ': return bit1(bank.situ, n.id) === 1;
    case 'useitemArm': return (bank.useData[0] ?? -1) === n.id;
    case 'useitem': return bank.cursorType === 1 && (bank.useData[0] ?? -1) === n.id;
    case 'timer': return bank.timerLimit > 0; // armed
    default: return true;
  }
}

/** All gate needs guarding a func reference in a scene (deduped). */
export function needsOfFunc(world, sceneId, funcId) {
  const seen = new Set();
  const out = [];
  for (const r of (refsToFunc(world).get(sceneId)?.get(funcId) ?? [])) {
    for (const p of r.preds) {
      for (const n of predToNeeds({ code: p.code, operands: p.operands })) {
        const k = needKey(n);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ...n, condChunk: r.condChunk });
      }
    }
  }
  return out;
}

/** How a scene's cond chunk can be dispatched in-engine: entry (id 0) is the
 *  loader enter; a door/sprite event id is an OK-key hotspot; a cond-15 edge is
 *  the edge verb. Returns [] when the chunk is only reachable through a
 *  deferred event / tick alarm (the search may still find those dynamically). */
export function dispatchOptions(world, sceneId, condChunk) {
  const scene = world.scenario.byScene.get(sceneId);
  const out = [];
  if (condChunk === 0) out.push({ kind: 'entry' });
  const doorEvs = new Set((scene?.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
  const spriteEvs = new Set((scene?.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
  if (doorEvs.has(condChunk)) out.push({ kind: 'door', ev: condChunk });
  if (spriteEvs.has(condChunk)) out.push({ kind: 'sprite', ev: condChunk });
  for (const chunk of scene?.conditions?.chunks ?? []) {
    let nodes;
    try { nodes = parseRoP3ConditionChunk(hex(chunk.hex), scene.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id }, ROP3_GEOMETRY); }
    catch { continue; }
    const walk = (list) => {
      for (const n of list) {
        if (n.kind === 'cond' && n.code === 15 && (n.operands[1] & 0xff) === condChunk) {
          const dir = toS8(n.operands[0]);
          if (dir >= 0 && dir <= 3) out.push({ kind: 'edge', slot: dir + 1 });
        } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
      }
    };
    walk(nodes);
  }
  return out;
}

/** Every func instruction that directly writes the bank value a need asks for.
 *  Returns [{scene, funcChunk, condChunk, dispatch, op, operands}]. */
export function producersOf(world, need) {
  const matches = (sceneId, fid, ins) => {
    const o = ins.operands;
    switch (need.kind) {
      case 'event': return ins.opcode === 96 && toS16(o[0], o[1]) === need.id && toS8(o[2]) === 1;
      case 'select': {
        if (ins.opcode === 104 && ((o[0] * 4 + o[1]) & 0xff) === need.idx && toS8(o[2]) === 1) return true;
        if (ins.opcode >= 87 && ins.opcode <= 90) {
          const rows = (ins.opcode === 87 || ins.opcode === 89) ? 3 : 2;
          const base = o[o.length - 1];
          return base === (need.idx >> 2) && (need.idx & 3) < rows;
        }
        return false;
      }
      case 'char': return (ins.opcode === 93 || ins.opcode === 94) && toS8(o[0]) === need.id && toS8(o[1]) === need.value;
      case 'keyword': return (ins.opcode === 99 || ins.opcode === 100) && toS8(o[0]) === need.id && toS8(o[1]) === need.value;
      case 'situ': return ins.opcode === 105 && (o[0] & 0xff) === need.id;
      // op37/op38 both store the UNSIGNED id (Item_insertItem @0x6953c `and r4,r4,#0xff`)
      case 'item': return (ins.opcode === 37 || ins.opcode === 38) && (o[0] & 0xff) === need.id;
      case 'charhp': return ins.opcode === 98 && toS8(o[0]) === need.id;
      case 'usechar': return (ins.opcode === 19 && (o[0] & 0xff) === need.id) || ((ins.opcode === 10 || ins.opcode === 12) && toS8(o[1]) === need.id);
      case 'cursor': return (ins.opcode === 10 || ins.opcode === 12) && (o[0] & 0xff) === need.value;
      case 'endbit': return (ins.opcode === 18 || ins.opcode === 95) && (o[0] & 0xff) === need.id;
      case 'useitem': return false;
      case 'timer': return ins.opcode === 31 || ins.opcode === 33;
      default: return false;
    }
  };
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (!matches(sceneId, fid, i)) continue;
        for (const r of (refsToFunc(world).get(sceneId)?.get(fid) ?? [])) {
          const opts = dispatchOptions(world, sceneId, r.condChunk);
          out.push({ scene: sceneId, funcChunk: fid, condChunk: r.condChunk, dispatch: opts, op: i.opcode, operands: Array.from(i.operands) });
        }
      }
    }
  }
  return out;
}

/** All ending sites: endingId -> [{scene, funcChunk, byteOffset, op, arg}]. */
export function endingSites(world) {
  const out = new Map();
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode !== 18 && i.opcode !== 95) continue;
        const id = i.operands[0];
        if (!out.has(id)) out.set(id, []);
        out.get(id).push({ scene: sceneId, funcChunk: fid, byteOffset: i.offset, op: i.opcode, arg: id });
      }
    }
  }
  return out;
}

export { bits2, bit1, toS8, toS16 };