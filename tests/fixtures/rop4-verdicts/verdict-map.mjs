/**
 * RoP4 QTE verdict-to-event mapping (NEW module — no VM diff against
 * vm-rop4.js / state4.js; this is the standalone verdict cell model).
 *
 * Native chain (all libroomofprey4.arm32), one address per step:
 *
 * 1. ARM:  op38 qteInit @0x8b6e4 (width 6 via GetFuncByteToken @0x874a4).
 *     StopSkip @0x7e72c, QTE object new(0x74) @0x61514, QTE::C1 @0xc5788,
 *     QTE::init @0xc55cc, active flag [ev+#0xba] := 1 @0x8b764.
 *     Operand routing: token bytes d6,d7,d8 -> init args x,y,kind;
 *     d9,da,db -> init stack args @0x8b754-8b75c.
 * 2. LATCH: QTE::init @0xc55cc stores da -> [+0x5b] @0xc5690,
 *     db -> [+0x5c] @0xc5694, clears [+0x6e] := 0 @0xc56a8.
 * 3. RUN:  win paths store [+0x6e] := 1 — in-window tap @0xc5140
 *     (strb r0 = isPressRightKey @0xc49ec), mash saturate @0xc502c,
 *     synchro resolve @0xc5408 (strbls). Timeout leaves [+0x6e] = 0
 *     (lose sprite 0x56 vs win 0x55 @0xc4eb8-4ed4).
 * 4. POLL: EventMgr::Process @0x8acd8: QTE::proc @0xc5560 @0x8ad54,
 *     QTE::getProcEvtNum @0xc49d0 @0x8ad60 (sampled while latched),
 *     still-running iff low byte == 0xff @0x8ad64 (finished returns
 *     sext([+0x6e]) = 0/1 via @0xc535c -> @0xc5380, skipping mov #0xff).
 * 5. DRAIN (the one-shot transition): TimerPause @0x91cd8 @0x8ad74,
 *     FreeQTE @0x8482c @0x8ad80 ([ev+#0xba] := 0, [ev+#0xbc] := 0
 *     @0x84858-5c — the latch is destroyed here), then
 *     CheckAndDoEvent(ev, -1, s8evt) @0x88eb8 @0x8ad98 (mvn r1,#0).
 * 6. SINK: CheckAndDoEvent @0x88eb8 (trigger -> [ev+#0xc0] @0x88ebc)
 *     -> Interpreter::DoEvent @0xa0010 -> getToken(cond bank) @0x9fa74
 *     -> doEvent @0x9fc94 (resolveEvtIdx rule, committed in
 *     src/game/rop4/events4.js). The dispatched id is a COND-bank evtIdx
 *     in the HOST unit — fingerprinted by this consumer, not by range.
 *
 * Polarity (proved by code, against the recon labels): WIN ([+0x6e] != 0)
 * dispatches da = op38 operand index 4 ([+0x5b], ldrbne @0xc49d8);
 * LOSE ([+0x6e] == 0) dispatches db = operand index 5 ([+0x5c],
 * ldrbeq @0xc49dc). The launch-sites.json evtFail/evtSucc tags and the
 * qte-battle.md "[+0x5c] (=evtSucc) when [+0x6e]!=0" line are swapped.
 */

/** Native addresses pinning each verdict-cell step. */
export const VERDICT_ADDRS = Object.freeze({
  op38: 0x8b6e4,
  fetch6: 0x874a4,
  activeFlag: 0x8b764,
  init: 0xc55cc,
  storeWinCell: 0xc5690,
  storeLoseCell: 0xc5694,
  clearVerdict: 0xc56a8,
  winTap: 0xc5140,
  winMash: 0xc502c,
  winSynchro: 0xc5408,
  getProcEvtNum: 0xc49d0,
  winSelect: 0xc49d8,
  loseSelect: 0xc49dc,
  process: 0x8acd8,
  procPoll: 0x8ad54,
  evtPoll: 0x8ad60,
  runningCheck: 0x8ad64,
  timerPause: 0x8ad74,
  freeQte: 0x8ad80,
  dispatch: 0x8ad98,
  checkAndDoEvent: 0x88eb8,
  doEvent: 0xa0010,
  getToken: 0x9fa74,
});

/**
 * The dispatched event id for one op38 site.
 * @param {number[]} ops six operand bytes [xPct,yPct,kind,aux,da,db]
 * @param {boolean} won [+0x6e] != 0 (win) vs == 0 (lose/timeout)
 * @returns {number} cond-bank evtIdx dispatched with trigger 0xFF
 */
export function qteVerdictEvent(ops, won) {
  if (!Array.isArray(ops) || ops.length !== 6) {
    throw new RangeError('rop4 verdict: op38 needs exactly 6 operand bytes');
  }
  // WIN -> [+0x5b] <- da (ldrbne @0xc49d8); LOSE -> [+0x5c] <- db.
  return won ? ops[4] : ops[5];
}

/**
 * One-shot latch transition: armed -> finished -> dispatched AND cleared.
 * Sampling after the drain ([ev+#0xba]=0, [ev+#0xbc]=0 via FreeQTE
 * @0x8482c) looks like no QTE ever ran — the RoP3 op96 trap recurring.
 */
export function qteTransition() {
  const st = { active: false, obj: false, verdict: null, dispatched: null };
  return {
    /** op38 @0x8b6e4: [ev+#0xba] := 1, [ev+#0xbc] := obj. */
    arm() { st.active = true; st.obj = true; return { ...st }; },
    /**
     * Process @0x8ad50-98: poll, TimerPause, FreeQTE (clear), dispatch.
     * @param {number[]} ops site operands
     * @param {boolean} won verdict
     */
    finish(ops, won) {
      if (!st.active || !st.obj) throw new Error('rop4 verdict: finish without arm');
      st.verdict = won ? 1 : 0;
      st.dispatched = qteVerdictEvent(ops, won);
      st.active = false; // FreeQTE @0x84858-5c clears before @0x8ad98
      st.obj = false;
      return { ...st };
    },
    read() { return { ...st }; },
  };
}

/**
 * The three gap verdicts (measured against tests/fixtures/rop4-scenario).
 * winEvt is the gap cond's tested event in every case: all three gaps
 * are one QTE WIN away at the verdict cell.
 */
export const GAP_VERDICTS = Object.freeze([
  Object.freeze({
    scene: 8, site: Object.freeze({ func: 7, ops: Object.freeze([60, 50, 4, 1, 8, 2]) }),
    winEvt: 8, loseEvt: 2, gapCond: 8, gapCondHex: '08', gapFunc: 8,
    onward: Object.freeze({ op: 80, target: 19 }),
    verdict: 'open', player: 'win the F7 QTE (kind 4)',
  }),
  Object.freeze({
    scene: 43, site: Object.freeze({ func: 18, ops: Object.freeze([60, 50, 3, 1, 21, 22]) }),
    winEvt: 21, loseEvt: 22, gapCond: 21, gapCondHex: '2f', gapFunc: 47,
    onward: Object.freeze({ op: 80, target: 44 }),
    verdict: 'open', player: 'win the F18 QTE (kind 3)',
  }),
  Object.freeze({
    scene: 150, site: Object.freeze({ func: 29, ops: Object.freeze([30, 40, 7, 1, 28, 29]) }),
    winEvt: 28, loseEvt: 29, gapCond: 28, gapCondHex: '1e', gapFunc: 30,
    onward: Object.freeze({ op: 80, target: 151 }),
    verdict: 'open', player: 'win the F29 QTE (kind 7)',
  }),
]);
