// @ts-check
/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {any} color
 * @returns {any}
 */
export function rgbHex(color) {
  const n = Number.isInteger(color) ? color : 0xffffff;
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function bankViewImpl(S) {
  const { session } = S;
  const g = session.game;
  const trim = /** @type {(a: any) => any} */ ((a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; });
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes),
    under: trim(g.underBytes),
    char: trim(g.charBytes),
    pass: trim(g.passCharBytes),
    listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes),
    select: trim(g.selectBytes),
    situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
  heroChar: g.heroChar ?? 0,
  useDataChar: g.useDataChar ?? 0,
  roster: session.charMenuRoster(),
  cursorType: g.cursorType,
  // _useData {type,slot,char} — cond 11 (`useItemEq`) matches the u8 low
  // byte of useData[0] under the mode gate cursorType===1; routeMix picks
  // the merge-held slot from useData[1] when the cursor is armed.
  useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
  bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
    // Proof-driver observation only: the native 23-byte _switchProfile bank
    // (GameData_getSwitch 0x3fec0, 2-bit MSB rows). Never written by bankView;
    // missing high bytes read as zero exactly like the save codec's slice(23).
    profileSwitchBytes: Array.from({ length: 23 }, (_, i) => (g.profileSwitchBytes?.[i] ?? 0) & 0xff),
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} picks
 * @returns {any}
 */
export function setRoutePicksImpl(S, picks) {
  S.routePicks = Array.isArray(picks) ? [...picks] : [];
  return S.routePicks.length;
}

/** Waits that stop the skip fast-forward arm (interactive stops, the
 *  slot-26 staff-roll park, and the same-run yield/screenFx continuations a
 *  re-arm would corrupt — see pumpRoute).
 *  @type {string[]} */
export const PUMP_SKIP_STOPS = ['select', 'popup', 'minigame', 'gameover', 'credits', 'yield', 'screenFx'];

/** Arm the fast-forward ONLY on a non-interactive stop (see pumpRoute).
 *  @param {RoP2BootHostState} S */
export function armPumpSkip(S) {
  const { session } = S;
  if (S.pumpSkip && !PUMP_SKIP_STOPS.includes(session.wait)) session.setSkipEvent(true);
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
export function pumpDialogueStep(S, bump) {
  const { session } = S;
  bump('dialogue');
  const live = session.dialogue?.rawText;
  if (typeof live === 'string' && live.length > 0) S.lastScriptDialogue = live;
  // While the skip flag holds, keys are ignored (0x37914) and the
  // movieSkip tick owns progress: advance through tick(), never
  // advanceDialogue() (a skip-gated no-op there would stall the
  // drain). The accelerator's frame is synthetic, so it passes 0
  // (S02-V02 / S18-03: a skipped frame otherwise charges its real delta).
  // Without the flag this is the plain drain.
  if (session.skipping) session.tick(0);
  else session.advanceDialogue();
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
export function pumpPopupStep(S, bump) {
  const { session } = S;
  bump('popup');
  // A popup STOPs the fast-forward (like a select: interactive):
  // clear the flag first, then dismiss through the ordinary facade.
  if (session.skipping) session.setSkipEvent(false);
  session.dismissPopup();
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
export function pumpSelectStep(S, bump) {
  const { session } = S;
  if (S.routePicks.length === 0 || typeof S.routePicks[0] !== 'number') {
    throw new Error('rop2 route: unresolved select (choice picks are a later conversion phase)');
  }
  bump('select');
  // Interactive stop: the responder is skip-gated, so never confirm
  // while the fast-forward flag holds.
  if (session.skipping) session.setSkipEvent(false);
  session.respondSelect(S.routePicks.shift());
}

/** @param {RoP2BootHostState} S @param {(k: string) => void} bump */
export function pumpMinigameStep(S, bump) {
  const { session } = S;
  const head = S.routePicks[0];
  if (!head || typeof head !== 'object' || (head.mg !== 'success' && head.mg !== 'failure' && head.mg !== 'return')) {
    throw new Error('rop2 route: unresolved minigame handoff (typed picks are a later conversion phase)');
  }
  bump('minigame');
  S.routePicks.shift();
  if (session.skipping) session.setSkipEvent(false);
  // Frozen contract outcomes are success|failure only: a legacy
  // 'return' pick is the puzzle's CLR exit — a real
  // MiniGame_ExitMiniGame(0) whose FAIL[7] = 0xFF latches no bit,
  // i.e. an honest 'failure' verdict (never a silent no-op).
  session.resolveMinigame({
    id: session.pendingRequest.slot,
    outcome: head.mg === 'return' ? 'failure' : head.mg,
  });
}

/** One pump iteration dispatched on the VM wait: 'continue' to drain the
 *  next boundary, 'return' when the pump stops AT it (gameover / credits
 *  park / room idle).
 *  @param {RoP2BootHostState} S @param {(k: string) => void} bump
 *  @returns {'continue' | 'return'} */
export function pumpRouteStep(S, bump) {
  const { session } = S;
  if (session.wait === 'dialogue') { pumpDialogueStep(S, bump); return 'continue'; }
  if (session.wait === 'popup') { pumpPopupStep(S, bump); return 'continue'; }
  if (session.wait === 'select') { pumpSelectStep(S, bump); return 'continue'; }
  if (session.wait === 'minigame') { pumpMinigameStep(S, bump); return 'continue'; }
  if (session.wait === 'gameover') { bump('gameover'); return 'return'; }
  // The slot-26 staff-roll park STOPS the drain exactly like gameover:
  // op26 (`EventMgr_onFunctions` case 26 @0x3ef8c) parks the interpreter
  // on wait='credits' (busy while `_eventManager[0x4b4] != 0`, released
  // by `EventMgr_freeStaff @0x3b844`) and ONLY the host roll owner may
  // release it (creditsFinished → resolveCredits, which also pumps the
  // same chunk tail — the gallery op95 unlocks sit behind it). Ticking
  // past it here would stall on the busy field, and resolving it here
  // would skip the roll the interactive path plays.
  if (session.wait === 'credits') { bump('credits'); return 'return'; }
  if (session.wait === null && session.funcQueue.length === 0) return 'return';
  bump('ticks');
  // Synthetic frame: the accelerator advances the script, not wall time.
  // A skipped frame still charges its REAL delta to the running chapter
  // clock (EventMgr_movieSkip never pauses it — S02-V02 / S18-03), so the
  // helper drive passes 0 and never fabricates chapter seconds.
  if (session.skipping) session.tick(0);
  else session.tick();
  return 'continue';
}

/** Drain the FIFO to the next boundary (idle / gameover), resolving only the
 *  non-terminal waits exactly like the model replayer's drain. G6 fast-QA:
 *  when `pumpSkip` is armed the drain FIRST raises the game's own skip flag
 *  (`setSkipEvent` -> the FIXED `tickSkipping` movieSkip policy
 *  `EventMgr_movieSkip @ 0x37a5c`): connective dialogue/delay/fade/camera
 *  waits fast-finish inside the same tick, while selects/popups/handoffs
 *  stop exactly like they do in play (op64/65 clears the flag before the
 *  select publishes), so decisions are NEVER skipped. `pumpMetrics` counts
 *  the real-time equivalents (ticks/dialogue beats) the accelerated drain
 *  consumed, for the plain-playthrough wall-clock estimate.
 *  @param {RoP2BootHostState} S @param {number} [limit] */
export function pumpRouteImpl(S, limit = 5000) {
  const { session } = S;
  let steps = 0;
  const bump = /** @type {(k: any) => any} */ ((k) => { if (S.pumpMetrics) S.pumpMetrics[k] = (S.pumpMetrics[k] ?? 0) + 1; });
  // Arm the fast-forward ONLY on a non-interactive stop: a verb's own
  // dispatch may already have reached a select/gameover/credits, and the
  // skip-gated responder APIs (beginSelectConfirm) must never face the flag.
  // (credits parks the interpreter exactly like gameover: the slot-26 roll
  // owner — never the skip drain — releases it, so it is an arm stop too.)
  // [p2-F5] 'yield' is NOT a stop to arm over: it is the SAME onFunctions
  // run continuing next frame (@0x3eb4c epilogue; op10 @0x3ee24, op54
  // @0x3ebdc after its +0x17 clear). Arming across a yield re-raises a skip
  // flag the run itself just cancelled — natively only the player's own
  // key-down sets +0x17, never the pump — and silently folded every
  // following dialogue of the chunk (the fast-ending terminal line went
  // empty: the tail never read like the model drain). 'screenFx' is the
  // same class since the op54 camera arm: op54 clears +0x17 @0x3ebdc then
  // parks 'screenFx' (`_parkCameraArm`), so timer-expiry #3/#6 reach the
  // pump already parked there -- arming re-raised the cancelled flag and
  // the terminal dialogue was tick-skipped unseen (glyphs 0).
  armPumpSkip(S);
  try {
    for (;;) {
      if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
      if (steps++ > limit) throw new Error(`rop2 route: drain stall (wait=${session.wait}, queue=${session.funcQueue.length})`);
      if (pumpRouteStep(S, bump) === 'return') return;
    }
  } finally {
    if (S.pumpSkip && session.skipping) session.setSkipEvent(false);
  }
}
