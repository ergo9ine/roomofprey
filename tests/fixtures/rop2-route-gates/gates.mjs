/** Gate-pin helpers for the pack-2 route-gate lock (ANALYSIS ONLY).
 *
 * Ports pack 3's two test-time gates to pack 2 WITHOUT touching the frozen
 * routes or the deriver:
 *  - the negative fabricated-door probe (pack 3: `{door:9999}` + `{door:3}`
 *    refused by `applyRouteAction` with /not a live hotspot/);
 *  - the per-enter / terminal loader-hop gates with a LIVE opening-bank
 *    re-derivation (pack 3: `openingBankOf` + `enterHopVerdicts` +
 *    `terminalGateOk`).
 *
 * `bankView` is a byte-identical copy of the oracle in
 * `tests/fixtures/rop2-routes/_replay.mjs` (which does not export it), so the
 * re-derived opening bank compares exactly against the frozen step-0 bank.
 */
import { loadWorld, newSession, liveHotspotIds } from '../rop2-routes/lib.mjs';
import { ROP2_PACK } from '../../../src/game/registry.js';

export const EXPIRY_CHUNK = ROP2_PACK.timer.expiryChunk; // 13: the native timer-expiry dispatch
export { loadWorld, newSession, liveHotspotIds };

const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };

/** Byte-identical copy of the `_replay.mjs` bank oracle (see header note). */
export function bankView(session) {
  const g = session.game;
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes), under: trim(g.underBytes), char: trim(g.charBytes),
    pass: trim(g.passCharBytes), listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes), select: trim(g.selectBytes), situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    roster: session.charMenuRoster ? session.charMenuRoster() : [],
    cursorType: g.cursorType,
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

/** Drain to idle/terminal answering selects + minigames from the picks FIFO
 *  (the `_replay.mjs` drain convention). Mutates `picks`. */
export function drainToIdle(session, picks, { limit = 9000 } = {}) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (steps++ > limit) throw new Error(`drain stall (wait=${session.wait}, queue=${session.funcQueue.length})`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') {
      const p = picks.shift();
      if (!Number.isInteger(p)) throw new Error('drain hit an unanswered select');
      session.respondSelect(p);
    } else if (session.wait === 'minigame') {
      const head = picks.shift();
      if (!head || typeof head !== 'object' || !['success', 'failure', 'return'].includes(head.mg)) {
        throw new Error(`drain hit an unresolved minigame handoff (slot ${session.pendingRequest?.slot})`);
      }
      session.resolveMinigame({ id: session.pendingRequest.slot, outcome: head.mg });
    } else if (session.wait === 'credits') session.resolveCredits();
    else if (session.wait === 'gameover') return 'gameover';
    else if (session.wait === null && session.funcQueue.length === 0) return 'idle';
    else session.tick();
  }
}

/** Live opening-bank re-derivation (pack 3's `openingBankOf` shape): fresh
 *  session, `loadMap(0)`, drain answering the route's picks FIFO. The caller
 *  compares the result against the frozen step-0 bank — never the reverse. */
export function openingBankOf(route, world) {
  const session = newSession(world);
  const picks = [...(route.picks ?? [])];
  session.loadMap(0);
  drainToIdle(session, picks);
  return { session, picks, bank: bankView(session) };
}

/** The replay's door-verb rule, factored for the negative probe (mirrors
 *  `_replay.mjs`: a `{door:N}` step may only fire where N is a live hotspot
 *  of the CURRENT scene — `inspect(N)` hit-tests nothing, so an unvalidated
 *  door is a facade). Throws /not a live hotspot/ on refusal. */
export function applyDoorGate(session, door, stepN = '?') {
  const hot = liveHotspotIds(session);
  if (!hot.has(door)) {
    const facade13 = door === EXPIRY_CHUNK;
    throw new Error(`replay step ${stepN}: {door:${door}} is not a live hotspot of scene ${session.mapId} — refused (a fabricated door is a facade)`
      + (facade13 ? ` — chunk ${door} is the native timer-expiry dispatch; end a TIME-GAMEOVER honestly with {waitTimer:'expire'}` : ''));
  }
  session.inspect(door);
  return true;
}

/** The CURRENT pack-2 replay's step-level checks, faithfully including its
 *  inline hotspot refusal for doors: fresh session, opening drain, then per
 *  step beforeMap + bank equality. A hand-edited teleport `{enter:T}` with
 *  VM-true (self-consistent) banks PASSES this — `loadMap` never refuses —
 *  which is exactly the hole the loader-hop gates close. Returns the live
 *  session for terminal inspection. */
export function replayStepsAccept(steps, world, picksSeed = []) {
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fail = (m) => { throw new Error(`forged-replay step fail: ${m}`); };
  const session = newSession(world);
  const picks = [...picksSeed];
  session.loadMap(0);
  drainToIdle(session, picks);
  if (!eq(bankView(session), steps[0].bank)) fail('opening bank drift');
  for (let k = 1; k < steps.length; k += 1) {
    const step = steps[k];
    const before = bankView(session);
    if (before.mapId !== step.beforeMap) fail(`step ${k}: at map ${before.mapId}, expected ${step.beforeMap}`);
    if (step.action.opening) continue;
    if (step.action.enter !== undefined) session.loadMap(step.action.enter);
    else if (step.action.door !== undefined) applyDoorGate(session, step.action.door, k);
    else fail(`step ${k}: unsupported forged verb ${JSON.stringify(step.action)}`);
    drainToIdle(session, picks);
    if (!eq(bankView(session), step.bank)) fail(`step ${k}: bank drift`);
  }
  return session;
}
