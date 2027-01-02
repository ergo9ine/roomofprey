/** Shared self-checking route replayer — RoP1 frozen-route evidence (ANALYSIS ONLY).
 *
 * Replays tests/fixtures/rop1-routes/ending-N.json on a FRESH GameSession
 * through ONLY the legal facade (startNewGame / loadMap / inspect / moveEdge /
 * selectUseSlot / dispatchEvent / fireTimerExpiry / advanceDialogue /
 * dismissPopup / respondSelect / resolveMinigame / tick — every switch change
 * originates from a VM opcode; the SUC bits come from the typed
 * resolveMinigame handoff, the native engine writer), asserting the recorded
 * opening bank, every per-step bank oracle, and the terminal assertion.
 * Usage: node freeze.mjs writes the route; tests/rop1-frozen-route.test.js
 * replays it cold via replayRoute(N). Exit/status VERIFIED-MODEL on success.
 *
 * Pack-1 fingerprints (do NOT port pack-2/3 numbers):
 *   - boot is startNewGame() (Loader case 6 -> map 105 -> drains to map 0);
 *     loadMap is the loader-frame entry, kept only for the documented hop.
 *   - inspect trigger is 1 (TRIGGER_INSPECT), entry trigger 255.
 *   - in-engine map moves are op25-deferred (pendingMapId -> 'mapLoad'
 *     effect); the loader enter pushes 'mapEnter'.
 *   - timer expiry is fireTimerExpiry() (event bit 110 + TimerOff +
 *     trigger-255 chunk-11 dispatch); the honest timer tail uses
 *     {waitTimer:'expire'}, never a trigger-1 door verb on chunk 11
 *     (chunk 11 CAN be a legit sprite/zone hotspot in some scenes —
 *     e.g. an enabled zone 11 at map 0 — but a trigger-1 dispatch is
 *     never the timer-expiry path, so the replay keeps the verbs apart).
 *   - terminals are op54 ending-bit unlocks followed by an op18 gameover
 *     handoff (never op18 sites alone, never op70/95 gallery unlocks).
 *
 * THE HOTSPOT RULE (the negative case this file must prove): a {door:N} step
 * may only fire where N is a live door/zone/sprite hotspot of the CURRENT
 * scene — inspect(N) itself hit-tests NOTHING, so an unvalidated door is a
 * facade. Chunk 11 (the timer-expiry dispatch) is never a hotspot, so an
 * honest timer tail uses {waitTimer:'expire'}, never a door verb. A gate
 * nobody has seen reject anything is not known to be a gate: the frozen-route
 * test feeds a fabricated door AND a hand-built teleport and asserts both
 * are REFUSED.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { getSwitchEnd } from '../../../src/platform/classic/profile.js';
import { MAPS_FILE } from './chain-paths.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };

/** Staged pack inputs, exactly as the headless host builds them. */
export function loadInputs() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8'));
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.images.find((image) => image.id === record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  return { mapsJson, spritesJson, imageDimensions };
}

/** Fresh pack-1 session: empty persistent profile, clearCount 0. */
export function newSession(inputs = loadInputs()) {
  return new GameSession({ ...inputs, clearCount: 0 });
}

/**
 * Drain the FIFO to idle, resolving only non-terminal waits through the
 * facade. Select answers come from the picks FIFO (default 0); minigame and
 * gameover are TERMINAL boundaries (returned, never auto-resolved).
 */
export function drain(session, picks = [], { limit = 60000 } = {}) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`drain halt: ${session.error.message}`);
    if (steps++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId} queue=${session.funcQueue.length}`);
    const w = session.wait;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'popup') session.dismissPopup();
    else if (w === 'select') {
      const pick = picks.length ? picks.shift() : 0;
      session.respondSelect(Math.max(0, Math.min(pick, session.select.options.length - 1)));
    } else if (w === 'minigame') return 'minigame';
    else if (w === 'gameover') return 'gameover';
    else if (w === 'animation' || w === 'title') { try { session.didRender(); } catch { /* headless: no renderer */ } session.tick(); }
    else if (w === null && session.funcQueue.length === 0) return 'idle';
    else session.tick();
  }
}

/** Compact oracle of the legal session state (banks trimmed of trailing 0s). */
export function bankView(session) {
  const g = session.game;
  return {
    mapId: session.mapId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes),
    under: trim(g.underBytes),
    char: trim(g.charBytes),
    quest: trim(g.questBytes),
    keywords: trim(g.keywordBytes),
    minimap: trim(g.minimapBytes),
    inventory: [...g.itemSlots],
    useData: [...g.useData],
    cursorType: g.cursorType ?? 0,
    edgeMap: [...g.edgeMap],
    doors: (g.doors || []).map((d) => d.eventId),
    zones: (g.zones || []).filter((z) => z && z.enabled !== false).map((z) => z.eventId),
    clearCount: g.clearCount ?? 0,
    profileEndings: [...session.profile.endings],
  };
}

/**
 * Live hotspot ids of the session's CURRENT scene — exactly what a cursor
 * OK-key press can dispatch in-engine (trigger 1): the live door containers,
 * the ENABLED event zones, and the staged scene's placed-sprite event ids.
 * A {door:N} route step whose N is NOT in this set is a facade — the replay
 * REFUSES it. Note the pack-1 subtlety: chunk 11 (the timer-expiry dispatch)
 * CAN be a legit zone/sprite hotspot in some scenes, but only with trigger 1;
 * the honest expiry path (bit 110 + TimerOff + trigger 255) is reachable
 * solely through {waitTimer:'expire'}, so the verbs stay apart.
 */
export function liveHotspotIds(session, inputs) {
  const ids = new Set();
  for (const door of session.game.doors || []) {
    if (door && Number.isInteger(door.eventId)) ids.add(door.eventId);
  }
  for (const zone of session.game.zones || []) {
    if (zone && zone.enabled !== false && Number.isInteger(zone.eventId)) ids.add(zone.eventId);
  }
  const maps = (inputs ?? loadInputs()).mapsJson;
  const scene = maps.maps.find((m) => m.id === session.mapId);
  for (const sprite of (scene && scene.sprites) || []) {
    if (Number.isInteger(sprite.eventId)) ids.add(sprite.eventId);
  }
  return ids;
}

/** Parse one route action into the legal verb. Exported for the negative test. */
export function applyRouteAction(session, action, inputs, stepN, picks) {
  const fail = (m) => { throw new Error(`replay step ${stepN}: ${m}`); };
  if (action.opening) return false;
  if (action.enter !== undefined) { session.loadMap(action.enter); return true; }
  if (action.use !== undefined) { session.selectUseSlot(action.use); return true; }
  if (action.door !== undefined) {
    const hot = liveHotspotIds(session, inputs);
    if (!hot.has(action.door)) {
      fail(`{door:${action.door}} is not a live hotspot of scene ${session.mapId} — refused (a fabricated door is a facade)`);
    }
    session.inspect(action.door);
    return true;
  }
  if (action.edge !== undefined) { session.moveEdge(action.edge); return true; }
  if (action.dispatch !== undefined) { session.dispatchEvent(action.trigger ?? 1, action.dispatch); return true; }
  if (action.waitTimer !== undefined) {
    if (action.waitTimer !== 'expire') fail(`waitTimer only supports 'expire', got ${JSON.stringify(action.waitTimer)}`);
    session.fireTimerExpiry();
    return true;
  }
  fail(`unknown action ${JSON.stringify(action)}`);
  return false;
}

/**
 * Cold-replay a frozen route doc on a FRESH session through the legal facade
 * only. Asserts the opening bank, every per-step beforeMap + bank oracle, and
 * the terminal (gameover wait + pending id + parked instruction + map +
 * profile bank + ending bit). Returns the VERIFIED-MODEL summary. Throws on
 * any drift, teleport, or fabricated step.
 */
export function replayRouteDoc(doc, { inputs = loadInputs(), quiet = false } = {}) {
  const N = doc.ending;
  const say = (...a) => { if (!quiet) console.log(...a); };
  const fail = (m) => { throw new Error(`replay-ending-${N}: ${m}`); };
  const eqOr = (a, b, m) => { if (!eq(a, b)) fail(`${m} ${JSON.stringify({ expected: b, got: a })}`); };

  // Static proof: the site instruction is really op54[N] at the recorded offset.
  const site = doc.site;
  const scene = inputs.mapsJson.maps.find((m) => m.id === site.scene);
  if (!scene) fail(`scene ${site.scene} absent from staged maps.json`);
  const fchunk = scene.functions.chunks.find((c) => c.id === site.funcChunk);
  if (!fchunk) fail(`scene ${site.scene} has no F${site.funcChunk}`);
  const fins = decodeFunctionChunk(Buffer.from(fchunk.hex, 'hex'), { mapId: site.scene, chunkId: site.funcChunk });
  const siteIns = fins.find((i) => i.offset === site.byteOffset && i.opcode === 54 && i.operands[0] === N);
  if (!siteIns) fail(`op54[${N}] not found at M${site.scene}/F${site.funcChunk}@${site.byteOffset}`);

  // Fresh session, legal facade only. The opening bank is part of the frozen
  // oracle: it must be recorded and replay byte-identically.
  const session = newSession(inputs);
  const picks = [...(doc.picks ?? [])];
  session.startNewGame();
  const boundary = drain(session, picks);
  void boundary;
  if (!doc.openingBank) fail('no recorded openingBank — re-freeze with freeze.mjs');
  eqOr(bankView(session), doc.openingBank, 'opening bank drift');

  let navMoves = 0;
  let facadeEnters = 0;
  for (const step of doc.steps) {
    const before = bankView(session);
    if (before.mapId !== step.beforeMap) fail(`step ${step.n}: at map ${before.mapId}, expected ${step.beforeMap}`);
    if (step.action.opening) continue;
    const fxMark = session.effects.length;
    try { applyRouteAction(session, step.action, inputs, step.n, picks); }
    catch (e) { fail(`step ${step.n} threw: ${e.message}`); }
    drain(session, picks);
    const after = bankView(session);
    eqOr(after, step.bank, `step ${step.n}: bank drift`);
    if (step.action.enter !== undefined) {
      facadeEnters += 1;
    }
    if (after.mapId !== before.mapId) {
      // A map change WITHOUT a loader enter must carry the in-engine op25
      // transition effect (endEventToIdle -> mapLoad). A loader enter pushes
      // mapEnter instead and is counted as a facade hop above.
      const effs = session.effects.slice(fxMark);
      if (step.action.enter === undefined) {
        if (!effs.some((e) => e.type === 'transition' || e.type === 'mapLoad')) {
          fail(`step ${step.n}: map ${before.mapId}->${after.mapId} without an in-engine transition effect`);
        }
        navMoves += 1;
      }
    }
  }
  if (doc.navigation?.navigated === true && navMoves === 0 && doc.steps.length > 1) {
    fail('route claims navigated but recorded no in-engine move');
  }

  // Terminal assertions: the REAL gates. A hand-built teleport to another
  // scene drains to the wrong idle bank (step oracle rejects it) or never
  // parks at the terminal (these reject it) — either way it cannot verify.
  const t = doc.terminal;
  if (t.kind === 'gameover') {
    if (session.wait !== 'gameover') fail(`terminal wait is ${session.wait}, expected gameover`);
    if (session.pendingRequest?.type !== 'gameover' || session.pendingRequest?.id !== t.gameoverId) {
      fail(`terminal request ${JSON.stringify(session.pendingRequest)} != gameover id ${t.gameoverId}`);
    }
    const head = session.funcQueue[0];
    const ins = head && head.instructions[head.pc - 1];
    if (!head || head.id !== t.funcChunk || ins?.offset !== t.opOffset || ins?.opcode !== 18) {
      fail(`terminal instruction ${head?.id}@${ins?.offset}/op${ins?.opcode} != F${t.funcChunk}@${t.opOffset}/op18`);
    }
  } else {
    fail(`unknown terminal kind ${JSON.stringify(t.kind)} (pack 1 has no gallery unlocks)`);
  }
  if (session.mapId !== t.mapId) fail(`terminal map ${session.mapId} != ${t.mapId}`);
  eqOr([...session.profile.endings], t.profileEndings, 'profile bank drift');
  if (getSwitchEnd(session.profile, N) !== 1) fail(`ending ${N} bit not set`);
  const bit = (session.profile.endings[N >> 3] >> (N & 7)) & 1;
  if (bit !== 1) fail(`ending ${N} bit check failed`);

  const summary = {
    status: 'VERIFIED-MODEL',
    ending: N,
    title: doc.title,
    steps: doc.steps.length,
    finalMap: session.mapId,
    terminal: `gameover id=${t.gameoverId}`,
    profileBank: [...session.profile.endings],
    navigation: doc.navigation ? { ...doc.navigation } : null,
    inEngineTransitions: navMoves,
    facadeEnters,
  };
  say(JSON.stringify(summary));
  return summary;
}

/** Cold-replay tests/fixtures/rop1-routes/ending-N.json. */
export function replayRoute(N, opts = {}) {
  const doc = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${N}.json`), 'utf8'));
  return replayRouteDoc(doc, opts);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ids = process.argv.slice(2).map(Number);
  const list = ids.length ? ids : [3];
  let ok = 0;
  for (const id of list) {
    try { replayRoute(id); ok += 1; } catch (e) { console.log(`E${id}: FAIL ${e.message}`); }
  }
  console.log(`replayed ${ok}/${list.length}`);
  process.exit(ok === list.length ? 0 : 1);
}
