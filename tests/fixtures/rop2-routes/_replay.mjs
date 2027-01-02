/** Shared self-checking route replayer — RoP2 model evidence (ANALYSIS ONLY).
 *
 * Replays routes/ending-N.json on a FRESH Rop2GameSession through ONLY the
 * legal facade (loadMap / dispatchEvent / advanceDialogue / dismissPopup /
 * respondSelect / resolveMinigame / tick — every script switch change
 * originates from a VM opcode; the SUC/FAIL event bits come from the typed
 * MiniGame_ExitMiniGame @0x67ee8 handoff, the native engine writer),
 * asserting every per-step bank oracle plus the terminal assertion.
 * Usage: node replay-ending-N.mjs   (exit 0 ⇔ VERIFIED-MODEL)
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadWorld, newSession, liveHotspotIds, assertTimerExpiryStep } from './lib.mjs';
import { decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { getSwitchEnd } from '../../../src/platform/classic/profile.js';
import { ROP2_PACK } from '../../../src/game/registry.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function bankView(session) {
  const g = session.game;
  const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };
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
    // _useData {type,slot,char}: cond 11 (useItemEq) reads the u8 low byte of
    // useData[0] under the mode gate; the merge-held slot comes from useData[1].
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

export async function replayEnding(N, { quiet = false } = {}) {
  const route = JSON.parse(fs.readFileSync(new URL(`ending-${N}.json`, import.meta.url), 'utf8'));
  const w = loadWorld();
  const say = (...a) => { if (!quiet) console.log(...a); };

  // static proof: the site instruction is really op{15,70}[N] at the recorded offset
  const site = route.site;
  const sc = w.scenario.byScene.get(site.scene);
  const fchunk = sc.functions.chunks.find((c) => c.id === site.funcChunk);
  if (!fchunk) throw new Error(`ending-${N}: scene ${site.scene} has no F${site.funcChunk}`);
  const fins = decodeRoP2Function(fchunk.hex, { mapId: site.scene, chunkId: site.funcChunk });
  const siteIns = fins.find((i) => i.offset === site.byteOffset && i.opcode === site.op && i.operands[0] === site.arg);
  if (!siteIns) throw new Error(`ending-${N}: op${site.op}[${site.arg}] not found at ${site.scene}/F${site.funcChunk}@${site.byteOffset}`);

  // fresh session, legal facade only
  const session = newSession(w);
  session.loadMap(0);
  const fail = (m) => { throw new Error(`replay-ending-${N} step fail: ${m}`); };
  const picks = [...route.picks];
  const effectsBase = () => session.effects.length;
  const drain = (limit = 9000) => {
    let steps = 0;
    for (;;) {
      if (session.error) fail(`VM halt: ${session.error.message}`);
      if (steps++ > limit) fail(`drain stall (wait=${session.wait}, queue=${session.funcQueue.length})`);
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') {
        if (!picks.length || typeof picks[0] !== 'number') fail('route hit an unanswered select');
        session.respondSelect(picks.shift());
      } else if (session.wait === 'minigame') {
        const head = picks.shift();
        if (!head || typeof head !== 'object' || !['success', 'failure', 'return'].includes(head.mg)) {
          fail(`route hit an unresolved minigame handoff (slot ${session.pendingRequest?.slot})`);
        }
        session.resolveMinigame({ id: session.pendingRequest.slot, outcome: head.mg });
      } else if (session.wait === 'credits') {
        // Staff-roll park (op26 `EventMgr_onFunctions` case 26 @0x3ef8c ->
        // `EventMgr_loadStaff @0x3baa4`, busy on `_eventManager[0x4b4]`): the
        // ONLY legal release is resolveCredits() — it refuses unless parked,
        // clears the park AND pumps the SAME chunk tail (the gallery op95
        // unlocks sit behind it), so a manual clear would prove nothing.
        session.resolveCredits();
      } else if (session.wait === 'gameover') return;
      else if (session.wait === null && session.funcQueue.length === 0) return;
      else session.tick();
    }
  };
  drain(); // opening to first-room idle
  let navMoves = 0;
  for (const step of route.steps) {
    const before = bankView(session);
    if (before.mapId !== step.beforeMap) fail(`step ${step.n}: at map ${before.mapId}, expected ${step.beforeMap}`);
    if (step.action.opening) continue;
    const fxMark = effectsBase();
    try {
      if (step.action.enter !== undefined) session.loadMap(step.action.enter);
      else if (step.action.use !== undefined) session.selectUseSlot(step.action.use);
      else if (step.action.door !== undefined) {
        // THE HOTSPOT RULE (the gate job's door-verb audit, ported to the
        // model replayer): a {door:N} step may only fire where N is a real
        // door/zone/sprite hotspot — inspect(N) itself hit-tests NOTHING, so
        // an unvalidated door is a facade. Chunk 13 is the timer-expiry
        // dispatch (bit 44 + TimerOff + trigger 255 from GameFrame_drawTimer
        // @0x457f4): it is NEVER a hotspot, so the honest TIME endings reach
        // it through {waitTimer:'expire'} below, never a door verb.
        const hot = liveHotspotIds(session);
        if (!hot.has(step.action.door)) {
          const facade13 = step.action.door === ROP2_PACK.timer.expiryChunk;
          fail(`step ${step.n}: {door:${step.action.door}} is not a hotspot of scene ${before.mapId}`
            + (facade13 ? ` — chunk ${step.action.door} is the native timer-expiry dispatch; end a TIME-GAMEOVER honestly with {waitTimer:'expire'}` : ''));
        }
        session.inspect(step.action.door);
      } else if (step.action.waitTimer !== undefined) {
        // FIRST-CLASS TIMER-EXPIRY STEP: accrue the VM's OWN chapter clock to
        // zero under accelerated ticking and assert the native consequence
        // (event bit 44 set, chunk 13 dispatched exactly once with the native
        // trigger 255, TimerOff). No direct dispatch, no door verb.
        if (step.action.waitTimer !== 'expire') fail(`step ${step.n}: waitTimer only supports 'expire', got ${JSON.stringify(step.action.waitTimer)}`);
        assertTimerExpiryStep(session, (s) => { if (s !== session) throw new Error('pump session mismatch'); drain(); });
        if (step.expiry) {
          const want = { chunk: ROP2_PACK.timer.expiryChunk, trigger: ROP2_PACK.timer.expiryTrigger, eventBit: ROP2_PACK.timer.expiryEventBit };
          if (!eq(step.expiry, want)) fail(`step ${step.n}: frozen expiry proof ${JSON.stringify(step.expiry)} != native ${JSON.stringify(want)}`);
        }
      }
      else if (step.action.edge !== undefined) session.moveEdge(step.action.edge);
      else if (step.action.charMenu !== undefined) session.charMenuSelect(step.action.charMenu);
      else if (step.action.mix !== undefined) session.combineSlots(step.action.mix.slots[0], step.action.mix.slots[1], step.action.mix.recipe);
      else if (step.action.disasm !== undefined) session.disassembleSlot(step.action.disasm.slot, step.action.disasm.row);
      else session.dispatchEvent(step.action.trigger ?? 1, step.action.dispatch);
    } catch (e) { fail(`step ${step.n} threw: ${e.message}`); }
    drain();
    const after = bankView(session);
    if (!eq(after, step.bank)) fail(`step ${step.n}: bank drift ${JSON.stringify({ expected: step.bank, got: after })}`);
    if (after.mapId !== before.mapId) {
      // A map change WITHOUT a loader enter must carry the in-engine
      // op46 transition effect (base postDrain -> enterMap).
      const effs = session.effects.slice(fxMark);
      if (step.action.enter === undefined) {
        if (!effs.some((e) => e.type === 'transition' || e.type === 'mapLoad')) {
          fail(`step ${step.n}: map ${before.mapId}->${after.mapId} without an in-engine transition effect`);
        }
        navMoves += 1;
      }
    }
  }
  if (route.navigation?.navigated === true && navMoves === 0 && route.steps.length > 1) {
    fail('route claims navigated but recorded no in-engine move');
  }

  // terminal assertions
  const t = route.terminal;
  if (t.kind === 'gameover') {
    if (session.wait !== 'gameover') fail(`terminal wait is ${session.wait}, expected gameover`);
    if (session.pendingRequest?.type !== 'gameover' || session.pendingRequest?.id !== t.gameoverId) fail(`terminal request ${JSON.stringify(session.pendingRequest)}`);
    const head = session.funcQueue[0];
    const ins = head && head.instructions[head.pc - 1];
    if (!head || head.id !== t.funcChunk || ins?.offset !== t.opOffset) fail(`terminal instruction ${head?.id}@${ins?.offset} != F${t.funcChunk}@${t.opOffset}`);
  } else {
    if (session.busy) fail(`terminal not idle (wait=${session.wait})`);
    if (!session.effects.some((e) => e.type === 'ending' && e.endingId === N)) fail('no op70 ending effect observed');
  }
  if (session.mapId !== t.mapId) fail(`terminal map ${session.mapId} != ${t.mapId}`);
  if (!eq([...session.profile.endings], t.profileEndings)) fail(`profile bank ${JSON.stringify(session.profile.endings)} != ${JSON.stringify(t.profileEndings)}`);
  if (getSwitchEnd(session.profile, N, { bankBytes: 4, maxId: 31 }) !== 1) fail(`ending ${N} bit not set`);
  const bit = (session.profile.endings[N >> 3] >> (N & 7)) & 1;
  if (bit !== 1) fail('ending bit check failed');

  const summary = {
    status: 'VERIFIED-MODEL',
    ending: N,
    title: route.title,
    steps: route.steps.length,
    finalMap: session.mapId,
    terminal: t.kind === 'gameover' ? `gameover id=${t.gameoverId} (${t.gameoverKind})` : 'gallery op70 unlock',
    profileBank: [...session.profile.endings],
    prefix: route.prefix,
    navigation: route.navigation ? { ...route.navigation } : null,
    inEngineTransitions: navMoves,
  };
  say(JSON.stringify(summary));
  return summary;
}
