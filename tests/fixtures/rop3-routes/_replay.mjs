/** Shared self-checking route replayer — RoP3 model evidence (ANALYSIS ONLY).
 *
 * Replays tests/fixtures/rop3-routes/ending-N.json on a FRESH RoP3GameSession
 * through ONLY the legal facade (loadMap / inspect / moveEdge / advanceDialogue
 * / dismissPopup / respondSelect / resolveMinigame / selectUseSlot / the honest
 * chapter clock), asserting every per-step bank oracle plus the terminal
 * assertion. Usage: node _replay.mjs 24   (exit 0 <=> VERIFIED-MODEL).
 *
 * THE HOTSPOT RULE (the negative case this file must prove): a `{door:N}` step
 * may only fire where N is a live door/zone/sprite hotspot of the CURRENT scene
 * (`Cursor_checkObject @0x354c8` -> `EventMgr_OnEventMsgOkKey @0x4beb8`). An
 * unvalidated inspect is a facade — the replay REFUSES it. Chunk 3 (the RoP3
 * chapter-timer expiry dispatch, `GameFrame_TimerGameOver @0x502e8`) is NEVER a
 * hotspot, so the honest TIME endings reach it with `{waitTimer:'expire'}`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadWorld, newSession, bankView, liveHotspotIds, assertTimerClockStep, bits2,
  stepPlayerWait, answerSelect,
} from './lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function drainFacade(session, picks) {
  let steps = 0;
  for (;;) {
    if (session.error) throw new Error(`replay VM halt: ${session.error.message}`);
    if (steps++ > 8000) throw new Error(`replay drain stall: wait=${session.wait} map=${session.mapId}`);
    // the shared player frame loop (dialogue OK / counted-box frames,
    // close-up, popup, engine-owned waits, queued frames)
    if (stepPlayerWait(session)) continue;
    switch (session.wait) {
      case 'select': {
        const pick = picks.shift();
        if (!Number.isInteger(pick)) throw new Error('replay hit an unanswered select');
        answerSelect(session, pick); // land the row, OK on it, close-fade frames
        break;
      }
      case 'minigame': {
        const head = picks.shift();
        if (!head || typeof head !== 'object' || !['success', 'failure', 'return'].includes(head.mg)) {
          throw new Error(`replay hit an unresolved minigame handoff (slot ${session.pendingRequest?.slot})`);
        }
        const outcome = head.mg === 'failure' ? 'failure' : 'success';
        session.resolveMinigame({ id: session.pendingRequest.slot, outcome });
        break;
      }
      case 'gameover': return { boundary: 'terminal', terminal: session.wait };
      case 'credits':
        // op30 staff-roll park: the host seam resolveCredits() resumes the
        // same chunk tail (gallery op95 unlocks sit behind one). Honest
        // non-branching wait — resolve and keep draining, exactly as the
        // derivator's settle() does.
        session.resolveCredits();
        break;
      default: return { boundary: 'idle' };
    }
  }
}

/** Parse a route action into the legal verb. Exported for the negative test. */
export function applyRouteAction(session, action, world, stepN, picks) {
  const fail = (m) => { throw new Error(`replay step ${stepN}: ${m}`); };
  if (action.opening) return false;
  if (action.enter !== undefined) { session.loadMap(action.enter); return true; }
  if (action.useItem !== undefined) { session.selectUseSlot(action.useItem); return true; }
  if (action.useChar !== undefined) {
    // Actor honesty (mirrors the derivator gate): the native transfer
    // context (QuickMenu_PassKey @0x89364) requires an armed item, and the
    // actor must be roster-admitted (passChar bank non-zero, ops 26/27).
    // A useChar step outside the 0..15 roster space, without an armed item,
    // or for a non-roster actor is REFUSED like a fabricated door.
    const c = action.useChar;
    if (!Number.isInteger(c) || c < 0 || c > 15) fail(`{useChar:${JSON.stringify(action.useChar)}} is outside the 0..15 passChar roster space`);
    if (!(Number.isInteger(session.game.useData?.[0]) && session.game.useData[0] >= 0)) {
      fail(`{useChar:${c}} with no armed item — the native transfer context requires useData[0] >= 0`);
    }
    if (bits2(session.game.passCharBytes, c) === 0) {
      fail(`{useChar:${c}} is not roster-admitted (passChar row 0 — no op26 write for it)`);
    }
    session.selectUseChar(c);
    return true;
  }
  if (action.door !== undefined) {
    const hot = liveHotspotIds(session, world);
    if (!hot.has(action.door)) {
      fail(`{door:${action.door}} is not a live hotspot of scene ${session.mapId} — refused (a fabricated door is a facade)`);
    }
    session.inspect(action.door);
    return true;
  }
  if (action.waitTimer !== undefined) {
    if (action.waitTimer !== 'expire') fail(`waitTimer only supports 'expire', got ${JSON.stringify(action.waitTimer)}`);
    assertTimerClockStep(session, (s) => { if (s !== session) throw new Error('pump session mismatch'); drainFacade(s, picks); });
    return true;
  }
  if (action.edge !== undefined) { session.moveEdge(action.edge); return true; }
  fail(`unknown action ${JSON.stringify(action)}`);
  return false;
}

/** The shared opening: fresh game -> first-room idle, answering the opening
 *  selects/minigames from the route's picks FIFO. Returns the live session,
 *  the unconsumed picks remainder, and the opening bank oracle. Exported so
 *  the backfill tool and the per-enter gate share this exact code path. */
export function openingBankOf(route, world) {
  const session = newSession(world);
  const picks = [...(route.picks ?? [])];
  session.loadMap(0);
  drainFacade(session, picks);
  return { session, picks, bank: bankView(session) };
}

export function replayEnding(N, { world = loadWorld(), quiet = false } = {}) {
  const route = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${N}.json`), 'utf8'));
  const say = (...a) => { if (!quiet) console.log(...a); };
  const fail = (m) => { throw new Error(`replay-ending-${N}: ${m}`); };
  const { session, picks } = openingBankOf(route, world);
  // The opening bank is part of the frozen oracle (the per-enter gate audits
  // step-0 enters against it): it must be recorded and replay byte-identically.
  if (!route.openingBank) fail('no recorded openingBank — re-freeze with freeze.mjs');
  if (!eq(bankView(session), route.openingBank)) {
    fail(`opening bank drift ${JSON.stringify({ expected: route.openingBank, got: bankView(session) })}`);
  }

  let navMoves = 0;
  for (const step of route.steps) {
    const before = bankView(session);
    if (before.mapId !== step.beforeMap) fail(`step ${step.n}: at map ${before.mapId}, expected ${step.beforeMap}`);
    if (step.action.opening) continue;
    const fxMark = session.effects.length;
    try { applyRouteAction(session, step.action, world, step.n, picks); }
    catch (e) { fail(`step ${step.n} threw: ${e.message}`); }
    drainFacade(session, picks);
    const after = bankView(session);
    if (!eq(after, step.bank)) fail(`step ${step.n}: bank drift ${JSON.stringify({ expected: step.bank, got: after })}`);
    if (after.mapId !== before.mapId) {
      const effs = session.effects.slice(fxMark);
      if (step.action.enter === undefined && !effs.some((e) => e.type === 'transition' || e.type === 'mapLoad')) {
        fail(`step ${step.n}: map ${before.mapId}->${after.mapId} without an in-engine transition effect`);
      }
      navMoves += 1;
    }
  }

  const t = route.terminal;
  if (t.kind === 'gameover') {
    if (session.wait !== 'gameover') fail(`terminal wait is ${session.wait}, expected gameover`);
    if (session.pendingRequest?.type !== 'gameover' || session.pendingRequest?.id !== t.gameoverId) fail(`terminal request ${JSON.stringify(session.pendingRequest)}`);
  } else {
    if (session.wait !== null || session.funcQueue.length > 0) fail(`terminal not idle (wait=${session.wait})`);
    if (!session.effects.some((e) => e.type === 'ending' && e.endingId === N)) fail('no ending-unlock effect observed');
  }
  if (session.mapId !== t.mapId) fail(`terminal map ${session.mapId} != ${t.mapId}`);
  if (!eq([...session.profile.endings], t.profileEndings)) fail(`profile bank ${JSON.stringify(session.profile.endings)} != ${JSON.stringify(t.profileEndings)}`);
  const bit = (session.profile.endings[N >> 3] >> (N & 7)) & 1;
  if (bit !== 1) fail(`ending ${N} bit not set (bank ${JSON.stringify(session.profile.endings)})`);

  const summary = {
    status: 'VERIFIED-MODEL',
    ending: N,
    title: route.title,
    steps: route.steps.length,
    finalMap: session.mapId,
    terminal: t.kind === 'gameover' ? `gameover id=${t.gameoverId}` : 'gallery op95 unlock',
    profileBank: [...session.profile.endings],
    navigation: route.navigation ? { ...route.navigation } : null,
    inEngineTransitions: navMoves,
  };
  say(JSON.stringify(summary));
  return summary;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ids = process.argv.slice(2).map(Number);
  const list = ids.length ? ids : [...Array(30).keys()];
  let ok = 0;
  for (const id of list) {
    if (!fs.existsSync(path.join(HERE, `ending-${id}.json`))) { console.log(`ending-${id}.json: absent`); continue; }
    try { replayEnding(id); ok += 1; } catch (e) { console.log(`E${id}: FAIL ${e.message}`); }
  }
  console.log(`replayed ${ok}/${list.length}`);
  process.exit(ok === list.length ? 0 : 1);
}

