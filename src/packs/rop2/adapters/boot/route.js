// @ts-check
import { rop2GameOverDestination } from '../../presentation/render/game-over.js';
import { rop2TerminalWaitSpec, assertRoP2PlanStep } from './shared.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {RoP2BootHostState} S
 * @param {any} endingId
 * @returns {any}
 */
export function endingLineImpl(S, endingId) {
  const { endingById } = S;
  const row = endingById?.get(endingId) ?? null;
  return row && row.title ? `엔딩${endingId} [${row.title}]` : `엔딩${endingId}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} effectsBefore
 * @param {any} [dispatched]
 * @returns {Promise<any>}
 */
export async function routeFinishImpl(S, effectsBefore, dispatched = true) {
  const { bankView, endingLine, paintDialogue, renderRoom, session } = S;
  const newEffects = session.effects.slice(effectsBefore);
  const types = newEffects.map(/** @type {(e: any) => any} */ ((e) => e.type));
  const gameoverEffect = newEffects.find(/** @type {(e: any) => any} */ ((e) => e.type === 'gameover')) ?? null;
  const endingEffect = newEffects.find(/** @type {(e: any) => any} */ ((e) => e.type === 'ending')) ?? null;
  const profileSave = newEffects.filter(/** @type {(e: any) => any} */ ((e) => e.type === 'profileSave')).pop() ?? null;
  const head = session.funcQueue[0] ?? null;
  const termIns = head ? head.instructions[head.pc - 1] : null;
  const terminalSite = head && termIns
    ? { chunk: head.id, offset: termIns.offset, opcode: termIns.opcode }
    : null;
  const room = session.error ? null : await renderRoom();
  let terminal = null;
  if (!session.error && session.wait === 'gameover' && gameoverEffect) {
    // Native GameFrame_drawGameOver @0x437c8 draws mosaic + logo + modal
    // only — never an ending title. The sighting is the last script
    // dialogue text (e.g. id25 '{[트루엔딩]&'), never `엔딩N [title]`;
    // every frozen gameover route drains such a line before op15.
    // `destination` is the native freeGameOver @0x43710 landing the host
    // applies after the modal: rewind (ids 3..9 -> map 15/loadWhat 4) or
    // script-resume. The quotient (raw/100) dies at `strb @0x3ede4`.
    const line = (typeof S.lastScriptDialogue === 'string' && S.lastScriptDialogue.length > 0)
      ? S.lastScriptDialogue
      : '';
    const painted = paintDialogue(line);
    terminal = {
      kind: 'gameover',
      id: gameoverEffect.endingId,
      line,
      glyphs: painted.drawn,
      site: terminalSite,
      destination: rop2GameOverDestination(gameoverEffect.endingId),
    };
  } else if (!session.error && session.wait === 'credits' && session.pendingRequest?.type === 'credits') {
    // Slot-26 staff-roll PARK marker — the gameover shape, not a final
    // terminal: the pump stopped AT the park (busy while
    // `_eventManager[0x4b4] != 0`) so the host roll owner can mount, run
    // the native free path (creditsFinished → resolveCredits) and resume
    // the same chunk tail. routePlanRun breaks on this marker and either
    // hands off (no hook: the host owns the roll from here) or awaits the
    // host release and re-drains, so the logged step carries the
    // post-release unlock evidence — never a release taken here.
    const spec = rop2TerminalWaitSpec('credits');
    terminal = {
      kind: 'credits',
      slot: spec.slot,
      site: terminalSite,
    };
  } else if (!session.error && endingEffect) {
    const line = endingLine(endingEffect.endingId);
    const painted = paintDialogue(line);
    terminal = {
      kind: 'unlock',
      id: endingEffect.endingId,
      unlocked: !!endingEffect.unlocked,
      line,
      glyphs: painted.drawn,
      site: terminalSite,
    };
  }
  return {
    bank: bankView(),
    effects: types,
    dispatched,
    room,
    profileSaved: profileSave ? [...profileSave.endings] : null,
    terminal,
  };
}

/** Loader-frame scene entry step (legal `loadMap` facade, never a raw write). */
/**
 * @param {RoP2BootHostState} S
 * @param {any} sceneId
 * @returns {any}
 */
export function routeEnterImpl(S, sceneId) {
  const { enterScene, pumpRoute, routeFinish, session } = S;
  const id = Number(sceneId);
  if (!Number.isInteger(id) || id < 0) throw new Error(`rop2 route: bad scene id ${String(sceneId)}`);
  const effectsBefore = session.effects.length;
  enterScene(id);
  pumpRoute();
  return routeFinish(effectsBefore);
}

/** Native checkAndDoEvent step (legal `dispatchEvent` facade). */
/**
 * @param {RoP2BootHostState} S
 * @param {any} trigger
 * @param {any} eventId
 * @returns {any}
 */
export function routeDispatchImpl(S, trigger, eventId) {
  const { pumpRoute, routeFinish, session } = S;
  const t = Number(trigger);
  const e = Number(eventId);
  if (!Number.isInteger(t) || t < 0 || t > 255) throw new Error(`rop2 route: bad trigger ${String(trigger)}`);
  if (!Number.isInteger(e)) throw new Error(`rop2 route: bad event id ${String(eventId)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.dispatchEvent(t, e);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1 in-engine door/object hit: the cursor OK-key over a door/sprite/zone
 *  carrying this event id (`Cursor_checkObject @ 0x306fc` latch →
 *  `EventMgr_OnEventMsgOkKey @ 0x3f9e8`, trigger 1) → the scene's condition
 * @param {RoP2BootHostState} S
 * @param {any} eventId
 * @returns {any}
 *  chunk runs in the VM; its op46 (@ 0x3f084) switches the map in-engine. */
export function routeDoorImpl(S, eventId) {
  const { pumpRoute, routeFinish, session } = S;
  const e = Number(eventId);
  if (!Number.isInteger(e) || e < 0) throw new Error(`rop2 route: bad door event id ${String(eventId)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.inspect(e);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1 in-engine edge walk: cursor reached map edge `edge` (1=UP, 2=DOWN,
 *  3=LEFT, 4=RIGHT — `Cursor_changeMapCursorDir @ 0x30da8` →
 *  `EventMgr_onMsgMoveEdge @ 0x3f994`): gated by the `_idxEdgeMap` slot
 *  (cond code 13 @ 0x3f484) via `canMoveMap @ 0x398e8`, dispatches the
 * @param {RoP2BootHostState} S
 * @param {any} edge
 * @returns {any}
 *  mapped event chunk with trigger 255. */
export function routeEdgeImpl(S, edge) {
  const { pumpRoute, routeFinish, session } = S;
  const n = Number(edge);
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error(`rop2 route: bad edge ${String(edge)}`);
  const effectsBefore = session.effects.length;
  const dispatched = session.moveEdge(n);
  pumpRoute();
  return routeFinish(effectsBefore, dispatched);
}

/** G1/G5 item combine: the content.json recipe over the two slots is the
 *  catalog the native QuickMenu merge consumes (result1+result0 inserted,
 *  merged type arms the cursor @ 0x6f6f0→@ 0x30280); the VM applies it
 *  through `combineSlots`. The merge-held item is the cursor-ARMED slot:
 *  with the corrected item model the cursor MODE byte is 1 when an item is
 *  armed and `_useData[1]` carries the equipped SLOT (`ItemPop_select
 *  0x58980` reads `_useData`) — NOT a probe of `inv[b] === cursorType`,
 *  which compared an inventory type against the 3-value mode byte and so
 *  never matched (the masked defect). Mirrors the beam's
 *  `mergeDisasmActions` ordering, so a frozen merge replays identically.
 *  The held item's mix bytes (`CSV_getByte(2,type,s+2)` @ 0x57300) are
 * @param {RoP2BootHostState} S
 * @param {any} slotA
 * @param {any} slotB
 * @returns {any}
 *  passed so a menu-dead row (not listed, e.g. recipe 27→133) is rejected. */
export function routeMixImpl(S, slotA, slotB) {
  const { content, pumpRoute, routeFinish, session } = S;
  const a = Number(slotA);
  const b = Number(slotB);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || a < 0 || b < 0) {
    throw new Error(`rop2 route: combine needs two distinct slots, got ${String(slotA)},${String(slotB)}`);
  }
  const inv = session.game.itemSlots;
  const rec = (content?.recipes ?? []).find(/** @type {(r: any) => any} */ ((r) => (r.in0 === inv[a] && r.in1 === inv[b])
    || (r.in1 === inv[a] && r.in0 === inv[b])));
  if (!rec) throw new Error(`rop2 route: no native recipe for slot pair ${String(inv[a])}+${String(inv[b])}`);
  const armed = session.game.cursorType === 1 && Number.isInteger(session.game.useData?.[1]);
  const heldCursor = armed && session.game.useData[1] === b ? b : a;
  const partner = heldCursor === a ? b : a;
  const heldMix = content?.itemById?.get(inv[heldCursor])?.mix ?? null;
  const effectsBefore = session.effects.length;
  session.combineSlots(heldCursor, partner, { ...rec, heldMix });
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G5 item disassemble: quick-menu disasm success (`ItemPop_processItemDisAsm
 *  0x57e4c` mode!=0 → @ 0x57f34 `QuickMenu_MergeDisasmSuc @ 0x6f6f0` →
 *  `Cursor_setItemCursor @ 0x30280`): the content.json DI_4 row over the
 *  slot's item (row = `items[type].disAsm`, parent-bound) removes the item,
 *  inserts the 1..3 outputs and arms the cursor with the last output — the
 * @param {RoP2BootHostState} S
 * @param {any} slot
 * @returns {any}
 *  only writer for item 11 (the scene-2 hub-door key from item 10). */
export function routeDisasmImpl(S, slot) {
  const { content, pumpRoute, routeFinish, session } = S;
  const s = Number(slot);
  if (!Number.isInteger(s) || s < 0) throw new Error(`rop2 route: bad slot ${String(slot)}`);
  const inv = session.game.itemSlots;
  const type = inv[s];
  const item = Number.isInteger(type) ? content?.itemById?.get(type) : null;
  if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) {
    throw new Error(`rop2 route: item ${String(type)} has no disassembly row (disAsm < 0)`);
  }
  const row = content?.disasmById?.get(item.disAsm);
  if (!row || row.parentItem !== type) {
    throw new Error(`rop2 route: disasm row ${item.disAsm} does not belong to item ${type}`);
  }
  const effectsBefore = session.effects.length;
  session.disassembleSlot(s, { id: row.id, parentItem: row.parentItem, outputs: row.outputs, itemDisAsm: item.disAsm });
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G5 equip step: `ItemPop_select @ 0x58980` -> `ItemPop_setUseItemMode
 *  0x5888c` -> `Cursor_setItemCursor @ 0x30280`: the equipped slot lands in
 *  `_useData` {type,slot} and the cursor MODE byte becomes the CONSTANT 1
 *  (cond 1 `cursorTypeEq` / cond 11 `useItemEq` read exactly that); the VM
 * @param {RoP2BootHostState} S
 * @param {any} slot
 * @returns {any}
 *  facade is `selectUseSlot`. */
export function routeUseImpl(S, slot) {
  const { pumpRoute, routeFinish, session } = S;
  const s = Number(slot);
  if (!Number.isInteger(s) || s < 0) throw new Error(`rop2 route: bad slot ${String(slot)}`);
  const effectsBefore = session.effects.length;
  session.selectUseSlot(s);
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** G7 character-switch step: the CharSelMenu OK key (`CharSelMenu_KeyPressed
 *  0x2ff7c` confirm @ 0x2ffdc -> `GameData_setUseChar @ 0x400c0`, tail
 *  `ItemPop_setUseItemMode @ 0x5888c`): acting AS char `c` re-homes the
 *  item-use actor `_useData+3` (what cond-6 @ 0x3f360 compares), keeping the
 *  equipped item. Roster = `getCountEnableChar @ 0x40a20` mode 0 over the
 * @param {RoP2BootHostState} S
 * @param {any} charId
 * @returns {any}
 *  op22 pass-char bank @ 0xa1460; the VM facade is `charMenuSelect`. */
export function routeCharMenuImpl(S, charId) {
  const { pumpRoute, routeFinish, session } = S;
  const c = Number(charId);
  if (!Number.isInteger(c) || c < 0) throw new Error(`rop2 route: bad char id ${String(charId)}`);
  const effectsBefore = session.effects.length;
  session.charMenuSelect(c);
  pumpRoute();
  return routeFinish(effectsBefore, true);
}

/** The roster the CharSelMenu would list right now (`_enAbledCharIdx`). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function routeCharRosterImpl(S) {
  const { session } = S;
  return session.charMenuRoster();
}

/** The GameMenu Character leaf roster (`_enAbledCharIdx` mode 1: in-game
 *  SwitchChar 1|2, out-of-game ListUp 1|2 — `getCountEnableChar @ 0x40a20`
 * @param {RoP2BootHostState} S
 * @param {any} [inGame]
 * @returns {any}
 *  via `CharMenu_init(1, 0) @ 0x4748c`). */
export function routeGameMenuCharRosterImpl(S, inGame = true) {
  const { session } = S;
  return session.gameMenuCharRoster({ inGame });
}

/**
 * HONEST chapter-clock step (timer.md Step 12): repeatedly accrue the
 * VM-owned game clock in <=1 s slices (`session.advanceGameClock`, which
 * runs the drawTimer poll: tick alarm then expiry), draining the route pump
 * between slices, until the timer FIRES (or a script turns it off) or the
 * budget runs out. A paused clock (alarm dispatch pending, menu-style hold)
 * is resumed by the room-idle tick exactly like GameFrame_Process @ 0x45948.
 * `Infinity` = run to expiry. NO door verb is involved: expiry sets event
 * bit 44 + TimerOff and dispatches chunk 13 with the native trigger 255
 * from inside the VM.
 * @param {RoP2BootHostState} S
 * @param {any} totalMs
 * @returns {Promise<any>}
 */
export async function routeAdvanceClockImpl(S, totalMs) {
  const { pumpRoute, routeFinish, session } = S;
  const effectsBefore = session.effects.length;
  let spent = 0;
  let guard = 0;
  for (;;) {
    if (guard++ > 60000) throw new Error('rop2 route: chapter-clock advance budget exhausted');
    if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
    const t = session.game.timer2;
    const expiredAlready = session.effects.slice(effectsBefore).some(/** @type {(e: any) => any} */ ((e) => e.type === 'timerExpiry'));
    if (expiredAlready) break;
    if (t.limitMs <= 0) {
      if (totalMs === Infinity) {
        throw new Error(`rop2 route: waitTimer:expire with no armed chapter timer at scene ${session.mapId} (op28 never ran on this route — the endings must time out honestly)`);
      }
      break; // script turned the timer off mid-walk: the remaining ms die with it (honest)
    }
    if (t.paused) {
      session.tick(0); // room-idle frame = GameFrame_Process resume edge
      pumpRoute();
      continue;
    }
    const remain = t.limitMs - t.elapsedMs;
    const slice = Math.max(1, Math.min(remain, 1000, totalMs === Infinity ? 1000 : totalMs - spent));
    session.advanceGameClock(slice, 0);
    spent += slice;
    pumpRoute();
    if (totalMs !== Infinity && spent >= totalMs) break;
  }
  return routeFinish(effectsBefore, true);
}

/** @returns {any} */
/**
 * @returns {any}
 */
export function freshPumpMetrics() {
  return { ticks: 0, dialogue: 0, popup: 0, select: 0, minigame: 0, gameover: 0, credits: 0 };
}

/** @param {number} i @param {any} a @param {any} r @param {any} metrics @returns {any} */
export function routePlanLogEntry(i, a, r, metrics) {
  return {
    n: i,
    action: a,
    bank: r.bank,
    effects: r.effects,
    room: r.room,
    profileSaved: r.profileSaved,
    terminal: r.terminal,
    metrics,
  };
}

/** Dispatch one frozen plan step onto its route verb (the door:13 façade
 *  ban already ran over the whole plan in assertRoP2PlanStep).
 *  @param {RoP2BootHostState} S @param {any} a @param {number} i @returns {Promise<any>} */
export async function dispatchRoutePlanStep(S, a, i) {
  const { routeDoor, routeAdvanceClock, routeEdge, routeUse, routeCharMenu, routeMix, routeDisasm, routeEnter, routeDispatch } = S;
  // The door:13 façade ban ran over the whole plan in assertRoP2PlanStep
  // before any step executed (chunk 13 belongs to GameFrame_drawTimer
  // @0x457f4: bit 44 + TimerOff + trigger 255, never a door verb).
  if (a.door !== undefined) return routeDoor(a.door);
  if (a.waitTimer !== undefined) {
    if (a.waitTimer !== 'expire') throw new Error(`rop2 route: waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}`);
    return routeAdvanceClock(Infinity);
  }
  if (a.advanceGameMs !== undefined) {
    const n = Number(a.advanceGameMs);
    if (!Number.isFinite(n) || n < 0) throw new Error(`rop2 route: advanceGameMs must be a finite ms amount, got ${String(a.advanceGameMs)}`);
    return routeAdvanceClock(n);
  }
  if (a.edge !== undefined) return routeEdge(a.edge);
  if (a.use !== undefined) return routeUse(a.use);
  if (a.charMenu !== undefined) return routeCharMenu(a.charMenu);
  if (a.mix !== undefined) return routeMix(Number(a.mix[0]), Number(a.mix[1]));
  if (a.disasm !== undefined) return routeDisasm(a.disasm.slot);
  if (a.enter !== undefined) return routeEnter(a.enter);
  if (a.dispatch !== undefined) return routeDispatch(a.trigger ?? 1, a.dispatch);
  throw new Error(`rop2 route: plan step ${i} unknown action ${JSON.stringify(a)}`);
}

/** The credits handoff of one plan step: without a host release hook the
 *  park marker stands and the step breaks; with one, await the NATIVE
 *  release, re-drain the same chunk tail, and re-collect the FULL step
 *  evidence (staffRoll + creditsResolve + the resumed tail's
 *  ending/profileSave — exactly what the Node mirror froze).
 *  @param {RoP2BootHostState} S @param {any} ctx
 *  @returns {Promise<{ entry: any, breakNow: boolean }>} */
export async function resumeCreditsRouteStep(S, ctx) {
  const { session, pumpRoute, routeFinish } = S;
  const { a, i, hooks, r: firstResult, metrics, stepEffectsBefore } = ctx;
  let r = firstResult;
  if (typeof hooks?.awaitCreditsRelease !== 'function') {
    return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: true };
  }
  await hooks.awaitCreditsRelease({ step: i, terminal: r.terminal });
  if (session.error) throw new Error(`rop2 route: VM halt: ${session.error.message}`);
  if (session.wait === 'credits') {
    throw new Error('rop2 route: credits park still held after the host release wait (the roll owner never freed it)');
  }
  S.pumpMetrics = freshPumpMetrics();
  pumpRoute();
  const resumeMetrics = S.pumpMetrics;
  S.pumpMetrics = null;
  for (const k of Object.keys(resumeMetrics)) metrics[k] = (metrics[k] ?? 0) + resumeMetrics[k];
  // Re-collect from the step's own effects floor so the logged step
  // carries the FULL evidence — staffRoll + creditsResolve + the
  // resumed tail's ending/profileSave — exactly what the Node mirror
  // froze (it resolves the same park inline through resolveCredits).
  r = await routeFinish(stepEffectsBefore, r.dispatched);
  return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: false };
}

/** Run one frozen plan step end to end (dispatch, metrics, credits handoff).
 *  @param {RoP2BootHostState} S @param {any} a @param {number} i @param {any} hooks
 *  @returns {Promise<{ entry: any, breakNow: boolean }>} */
export async function runRoutePlanStep(S, a, i, hooks) {
  const { session } = S;
  const stepEffectsBefore = session.effects.length;
  S.pumpMetrics = freshPumpMetrics();
  const r = await dispatchRoutePlanStep(S, a, i);
  const metrics = S.pumpMetrics;
  S.pumpMetrics = null;
  if (!session.error && r.bank.wait === 'credits' && r.terminal?.kind === 'credits') {
    // Credits handoff (the gameover halt shape, then resume): the pump
    // stopped AT the slot-26 park instead of throwing. Without a host
    // hook the park marker stands and the host roll owner takes over
    // from here. WITH the hook (the fast-plan console passes one) the
    // runner awaits the NATIVE release — the mounted roll running to
    // its threshold and firing creditsFinished → resolveCredits — and
    // then re-drains the SAME chunk tail past op26, where the gallery
    // op95 unlocks live. The release NEVER comes from this runner: a
    // direct resolveCredits here would skip the roll the interactive
    // path plays and diverge exactly in the unlock tail.
    return resumeCreditsRouteStep(S, { a, i, hooks, r, metrics, stepEffectsBefore });
  }
  return { entry: routePlanLogEntry(i, a, r, metrics), breakNow: false };
}

/**
 * G6 FAST FULL PLAYTHROUGH — batch one frozen route plan through the SAME
 * pack-scoped verbs the step-by-step console uses (no new mechanics): each
 * plan step maps 1:1 onto routeEnter/routeDispatch/routeDoor/routeEdge/
 * routeMix/routeDisasm/routeUse/routeCharMenu, so the per-step bank oracles
 * and the terminal evidence are produced by the identical drain. The fast
 * part is ONLY the real-time throttle: `fast.skip` arms the game's own
 * skip flag for the drains (tick-accel + skip-drive; selects/popups/
 * handoffs still stop — decisions are never skipped), and every step's
 * {bank,effects,terminal,metrics} is logged for the harness so the whole
 * divergent tail runs in ONE round trip. `picks` is the route FIFO,
 * exactly like setRoutePicks. Stops at the terminal (gameover is halted
 * AT, never acknowledged). A slot-26 staff-roll park stops AT the park
 * like gameover and breaks with a `{kind:'credits'}` marker — unless the
 * caller passes `hooks.awaitCreditsRelease`, in which case the runner
 * awaits the host roll owner's native release (creditsFinished →
 * resolveCredits) and re-drains the same chunk tail, logging the
 * post-release unlock evidence in the same step entry.
 * @param {RoP2BootHostState} S @param {any} plan @param {any} [hooks]
 * @returns {Promise<any>}
 */
export async function routePlanRunImpl(S, plan, hooks = {}) {
  const { session } = S;
  const steps = Array.isArray(plan?.steps) ? plan.steps : null;
  if (!steps || steps.length === 0) throw new Error('rop2 route: plan needs steps[]');
  for (let i = 0; i < steps.length; i += 1) assertRoP2PlanStep(steps[i], i);
  S.routePicks = Array.isArray(plan.picks) ? [...plan.picks] : [];
  S.pumpSkip = plan?.fast?.skip === true;
  const log = [];
  try {
    for (let i = 0; i < steps.length; i += 1) {
      const outcome = await runRoutePlanStep(S, steps[i], i, hooks);
      log.push(outcome.entry);
      if (outcome.breakNow) break;
      if (outcome.entry.terminal || outcome.entry.bank.wait === 'gameover') break;
      if (outcome.entry.bank.wait === 'blocked') throw new Error(`rop2 route: plan step ${i} halted`);
    }
  } finally {
    S.pumpSkip = false;
    S.pumpMetrics = null;
    if (session.skipping) session.setSkipEvent(false);
  }
  const last = log[log.length - 1];
  return { steps: log, bank: last.bank, terminal: last.terminal ?? null };
}

/** G6 PREFIX CHECKPOINT — the pack's own quicksave of a stable room-idle
 *  state (`exportCheckpoint`: GameData_SaveGame fields + the RoP2 bank /
 *  inventory / cursor extensions). Only true room idle qualifies (the base
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  validator), so a checkpoint can never capture a mid-event state. */
export function routeCheckpointSaveImpl(S) {
  const { bankView, session } = S;
  const cp = session.exportCheckpoint();
  session.effects.length = 0;
  return { checkpoint: cp, bank: bankView() };
}

/** Resume a checkpointed prefix IN PLACE (native map-load re-entry + the
 *  saved run state installed byte-for-byte) and drain to the repaint, so
 *  each ending case runs ONLY its divergent tail from the identical bank
 * @param {RoP2BootHostState} S
 * @param {any} cp
 * @returns {Promise<any>}
 *  the walked prefix ended on. */
export async function routeCheckpointLoadImpl(S, cp) {
  const { bankView, renderRoom, session } = S;
  session.importCheckpoint(cp);
  const room = await renderRoom();
  return {
    bank: bankView(),
    effects: session.effects.map(/** @type {(e: any) => any} */ ((e) => e.type)),
    room,
    terminal: null,
    profileSaved: null,
    dispatched: true,
  };
}
