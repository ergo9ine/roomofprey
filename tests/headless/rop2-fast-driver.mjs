/** Fresh RoP2 G6 model-consistency driver (SCENARIOS owner, browser-live).
 *
 * RELABELED by the QA-gate honesty pass: this lane is a VM model-consistency
 * regression lock (Node mirror == Chromium VM, deterministic replay, bank-
 * neutral skip pump, pack profile-bit write) — it is NOT a proof of real
 * play. Every tail step goes through console verbs (coverage.inputLayer =
 * 'console-verbs'), the boot is the diagnostic `?game=2&inspect=1` page
 * (details.nativeStart = false), and tail plans are audited BEFORE they are
 * handed to the page.
 *
 * Per case:
 *   1. fresh boot + real 새 게임 click -> the opening PLAYED by input
 *      (1bfaa24: 49 textboxes / 1 select / 3 popups to map 0, no synthetic
 *      console step — the map-0 first-room anchor for the frozen step 0);
 *   2. PREFIX CHECKPOINT: load the game's OWN pack room checkpoint through
 *      the `#rop2-qs-load` console control. The loaded bank must deep-equal
 *      the frozen walked-prefix savepoint oracle; then (G6 proof, honesty
 *      pass) the page's OWN `#rop2-qs-save` export is clicked and its
 *      exported checkpoint must deep-equal the embedded envelope byte-for-
 *      byte — the checkpoint round-trips through the real browser session;
 *   3. DOOR-VERB AUDIT (Node mirror, tests/headless/rop2-scene-model.mjs):
 *      a `{door:N}` plan verb is only submitted when N is a door/zone/sprite
 *      hotspot of the scene it would fire in (`inspect(N)` itself never hit-
 *      tests, so an unaudited door verb on a hotspot-less scene is a pure
 *      facade). Chunk 13 is the chapter timer's NATIVE expiry dispatch
 *      (GameFrame_drawTimer @0x457f4: event bit 44 + TimerOff + trigger 255)
 *      and boot.js `assertRoP2PlanStep` bans it from EVERY plan — the five
 *      TIME-GAMEOVER routes (3/4/6/22/27) therefore end in the first-class
 *      {waitTimer:'expire'} clock step (the page accrues its OWN VM clock in
 *      1 s slices until it fires; the driver asserts the published
 *      timerExpiry effect + the event-bit-44 bank consequence), never a
 *      faked door. A rejected door verb tags the case `unreachable:
 *      timer-facade` / `unreachable: door-not-modelled` and the ending is
 *      NOT claimed. Excluded cases still run the hotspot-legal tail prefix
 *      (one click, per-step bank oracles) and claim NO ending;
 *   4. TAIL (clean routes): the divergent remainder runs as ONE real click
 *      into the fast plan console (routePlanRun) through the SAME pack-scoped
 *      verbs as the plain driver; the drain is skip-driven (the game's own
 *      fixed skip flag around the pump — real-time throttle removed, VM
 *      logic identical, bank neutrality pinned by
 *      tests/rop2-skip-neutrality.test.js; selects/popups/handoffs still
 *      stop, so decisions are never skipped).
 * Every executed tail step's run bank must deep-equal the frozen per-step
 * oracle AND its published effects must carry NO 'textMissing' (op21 raises
 * textMissing exactly when a scenario string decodes to an empty page; the
 * per-step textbox textId sequences are frozen in
 * tests/headless/rop2-fast-text-oracle.mjs and locked by
 * tests/rop2-fast-routes-data.test.js). The terminal evidence runs through
 * the SHARED contract function with the plain cases (ending id, op15 site /
 * op70 unlock, HF sighting, 4-byte pack-2 bank bit) — the fast lane can
 * never weaken an oracle.
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import { ROP2_FAST_ROUTES } from './rop2-fast-routes-data.mjs';
import { ROP2_PROFILE_KEY, assertRoP2EndingEvidence } from './rop2-ending-driver.mjs';
import { loadRoP2StagedModel, auditFastRoute } from './rop2-scene-model.mjs';

const auditCache = new Map();

function fastRouteAudit(route) {
  if (auditCache.has(route.ending)) return auditCache.get(route.ending);
  const model = loadRoP2StagedModel();
  if (!model) {
    throw new Error(
      'rop2 fast driver: the staged pack public/assets2 is required for the door-verb audit '
      + '(the gate cannot honestly claim or exclude anything without it). '
      + 'Run scripts/stage-rop2-pack.mjs.',
    );
  }
  const audit = auditFastRoute(model, route);
  auditCache.set(route.ending, audit);
  return audit;
}

function readPlanState(page) {
  return page.evaluate((k) => {
    const d = document.getElementById('game')?.dataset ?? {};
    let stored = null;
    try { stored = window.localStorage.getItem(k); } catch { stored = null; }
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null,
      state: d.rop2State ?? null,
      console: d.rop2RouteConsole ?? null,
      seq: d.rop2RouteSeq ?? null,
      label: d.rop2RouteLabel ?? null,
      error: d.rop2RouteError ?? null,
      wait: d.rop2RouteWait ?? null,
      bankJson: d.rop2BankJson ?? null,
      effects: d.rop2RouteEffects ?? null,
      terminalJson: d.rop2TerminalJson ?? null,
      terminalKind: d.rop2TerminalKind ?? null,
      gameoverId: d.rop2GameoverId ?? null,
      unlockId: d.rop2UnlockId ?? null,
      profileStored: d.rop2ProfileStored ?? null,
      storedRaw: stored,
      planLogJson: d.rop2PlanLog ?? null,
      planMs: d.rop2PlanMs ?? null,
      qsLoadedMap: d.rop2QsLoaded ?? null,
      qsEnvelopeJson: d.rop2QsEnvelope ?? null,
      // Live roll-owner state (credits handoff): the fast plan stops AT the
      // slot-26 park and the host roll runs the native free path while the
      // plan click is still in flight.
      rollState: d.rop2State ?? null,
      credits: d.rop2Credits ?? null,
    };
  }, ROP2_PROFILE_KEY);
}

async function waitForFastStep(page, { expectSeq, describe, timeoutMs = 120_000 }) {
  return poll(page, async () => {
    const st = await readPlanState(page);
    if (st.error) return { ok: false, detail: `route step failed in page: ${st.error}` };
    if (st.seq !== String(expectSeq)) return { ok: false, detail: `seq ${st.seq} != ${expectSeq}` };
    return { ok: true, value: st };
  }, { timeoutMs, intervalMs: 100, describe });
}

/** Credits-aware fast-plan wait: the one-click tail may span the slot-26
 *  staff-roll park (gallery endings), where the host roll owner runs the
 *  native free path while the plan is still in flight. While the page sits
 *  on the credits wait, fast-forward the roll exactly like play — one Enter
 *  per poll window is the native keyStaff one-frame impulse (never a skip;
 *  the roll cannot be skipped, only fast-forwarded). Enter is pressed ONLY
 *  on the credits wait (any other wait is left untouched: a select owns its
 *  own picks FIFO and must never take a UI key), and the plan-go button is
 *  blurred first so a focused-button Enter can never re-fire the console
 *  mid-plan (its field was cleared after parse — a re-fire would throw a
 *  JSON error into the same dataset this waiter polls).
 */
async function waitForFastPlan(page, { expectSeq, describe, timeoutMs = 420_000 }) {
  await page.evaluate(() => { try { document.activeElement?.blur?.(); } catch { /* harness */ } });
  let lastImpulse = 0;
  return poll(page, async () => {
    const st = await readPlanState(page);
    if (st.error) return { ok: false, detail: `route step failed in page: ${st.error}` };
    if (st.seq !== String(expectSeq)) {
      if (st.rollState === 'credits' && Date.now() - lastImpulse > 400) {
        lastImpulse = Date.now();
        try { await page.keyboard.press('Enter'); } catch { /* next poll */ }
      }
      return { ok: false, detail: `seq ${st.seq} != ${expectSeq}` };
    }
    return { ok: true, value: st };
  }, { timeoutMs, intervalMs: 150, describe });
}

function assertNoTextMissing(ending, label, effects) {
  const list = Array.isArray(effects) ? effects : String(effects ?? '').split(',');
  assert.ok(!list.includes('textMissing'),
    `ending ${ending}: ${label} published a textMissing effect (empty textbox page — scenario string decode regression)`);
}

export async function runFreshRoP2FastEnding(ctx, ending) {
  const route = ROP2_FAST_ROUTES[ending];
  assert.ok(route, `no fast route embedded for ending ${ending}`);
  const audit = fastRouteAudit(route);
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const trace = [];
  const timings = {};
  let t = Date.now();
  const stamp = (step) => {
    const now = Date.now();
    trace.push({ step, t: now });
    ctx.record({ traceStep: step, t: now });
  };

  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  timings.gotoBootMs = Date.now() - t;
  stamp(`rop2-fast${ending}-goto-game2`);
  t = Date.now();
  ctx.record({
    case: `fresh-chain-rop2-fast-ending${ending}`,
    routePrefix: route.navigation?.navigated ? 'nav' : 'hub-walk',
    savepointStep: route.savepointStep,
    tailSteps: route.plan.steps.length,
    facadeEnters: route.navigation?.facadeEnters ?? null,
    inEngineTransitions: route.navigation?.inEngineTransitions ?? null,
    lane: 'model-consistency (console verbs; door-verb audited)',
  });

  const st0 = await readPlanState(page);
  assert.equal(st0.storedRaw, null, `${ROP2_PROFILE_KEY} must be absent at case start (fresh unlock, never preloaded)`);
  stamp(`rop2-fast${ending}-store-unset-at-start`);

  await poll(page, async () => {
    const st = await readPlanState(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
    return st.game === '2' && st.state === 'title' ? { ok: true, value: st } : { ok: false, detail: `title: ${st.state}` };
  }, { timeoutMs: 45_000, intervalMs: 100, describe: 'game 2 native title' });

  // 1) NEW GAME (real click): 1bfaa24 removed the synthetic `opening` route
  // entry — the opening PLAYS through the pump and must be answered by input
  // (desktop lane, same as the plain driver). The console numbering starts at
  // the checkpoint publish (seq 1); the full opening bank oracle stays the
  // model lane's (tests/rop2-ending-invariants.test.js). The frozen fast
  // tails already store the UNCONSUMED pick suffix (gen-fast-data spare-pick
  // guard), so the played opening select needs no queue trim here.
  t = Date.now();
  await page.click('#rop2-start');
  const played = await rop2PlayOpeningToMap0(ctx, {
    tap: async (x, y, l) => {
      const box = await page.locator('#game').boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, `${l}: canvas rect unreadable`);
      await page.mouse.click(box.x + (x * box.width) / 240, box.y + (y * box.height) / 400);
      ctx.record({ click: l, logical: { x, y } });
    },
  });
  timings.newgameMs = Date.now() - t;
  assert.equal(played.dialogues, 49, `ending ${ending}: the opening played 49 distinct textboxes (${played.dialogues})`);
  assert.equal(played.selects, 1, `ending ${ending}: the opening answered the op65 select once`);
  assert.equal(played.popups, 3, `ending ${ending}: the opening dismissed the three popups`);
  assert.equal(played.state.map, '0', `ending ${ending}: the played opening ends at map 0 idle`);
  assert.equal(String(route.steps[0].bank.mapId), '0', `ending ${ending}: the frozen opening step is the map-0 first room`);
  let st = await readPlanState(page);
  assert.equal(st.error ?? '', '', `ending ${ending}: route console error-free after the played opening (${st.error})`);
  assert.equal(st.console, 'mounted', 'the pack route console (fast plan + QA checkpoint controls) mounted after the played opening');
  stamp(`rop2-fast${ending}-newgame-opening-played`);

  // 2) PREFIX CHECKPOINT: the game's own pack quicksave load (real click +
  // typed envelope). The loaded bank must equal the walked-prefix oracle.
  t = Date.now();
  await page.fill('#rop2-qs-json', '');
  await page.fill('#rop2-qs-json', JSON.stringify(route.envelope));
  await page.click('#rop2-qs-load');
  st = await waitForFastStep(page, { expectSeq: 1, describe: `ending ${ending} prefix checkpoint loaded` });
  timings.checkpointLoadMs = Date.now() - t;
  assert.deepEqual(normalizeBankForOracle(JSON.parse(st.bankJson), route.savepointBank), route.savepointBank, `ending ${ending}: checkpoint-load bank must equal the walked-prefix savepoint oracle`);
  assert.equal(st.qsLoadedMap, String(route.savepointBank.mapId), 'checkpoint loaded into the savepoint scene');
  stamp(`rop2-fast${ending}-checkpoint-loaded-map-${route.savepointBank.mapId}`);

  // 2b) BROWSER CHECKPOINT EXPORT PROOF (G6, honesty pass): the in-page walk
  // stands at the savepoint step (room idle); the game's own `#rop2-qs-save`
  // control re-exports the checkpoint and the export must deep-equal the
  // embedded envelope byte-for-byte (import -> export fixed point through
  // the real browser session, not just the Node mirror).
  t = Date.now();
  await page.click('#rop2-qs-save');
  st = await waitForFastStep(page, { expectSeq: 2, describe: `ending ${ending} savepoint checkpoint re-exported in page` });
  timings.checkpointSaveMs = Date.now() - t;
  assert.ok(st.qsEnvelopeJson && st.qsEnvelopeJson !== '', `ending ${ending}: in-page checkpoint export published`);
  const saved = JSON.parse(st.qsEnvelopeJson);
  // Live-clock canonicalisation (moves only on TIMER routes — every other
  // envelope word must still round-trip byte-identically): the native
  // quicksave record is (remaining ms @+0x1E2 = limit-accum, alarm bytes
  // @+0x1FA/1FB); loadTimer(remaining) re-arms it PAUSED and the first
  // room-idle tick resumes it (GameFrame_Process resume edge in
  // RoP2GameSession.tick). The page pump runs idle frames between the
  // #rop2-qs-load click above and this #rop2-qs-save, so the browser export
  // is the SAME clock sampled later: elapsedMs up / remaining down by the
  // identical accrual, paused false. elapsedMs/paused/remaining are one
  // port-internal decomposition of the record, not separate state — compare
  // everything else byte-identically and pin the clock by conservation
  // (remaining + elapsed == limitMs on both sides, limit + alarms equal).
  function normalizeBankForOracle(actual, expected) {
    if (!actual || typeof actual !== 'object' || !expected || typeof expected !== 'object') return actual;
    if (!Object.hasOwn(expected, 'profileSwitchBytes') && Object.hasOwn(actual, 'profileSwitchBytes')) {
      assert.ok(
        Array.isArray(actual.profileSwitchBytes) && actual.profileSwitchBytes.length === 23,
        'profileSwitchBytes must carry the 23-byte native _switchProfile bank',
      );
      const copy = { ...actual };
      delete copy.profileSwitchBytes;
      return copy;
    }
    return actual;
  }
  const stripLiveClock = (cp) => {
    const c = JSON.parse(JSON.stringify(cp));
    c.timerRemainingMs = null;
    if (c.rop2?.timer) c.rop2.timer.remainingMs = null;
    if (c.rop2?.state?.timer2) { c.rop2.state.timer2.elapsedMs = null; c.rop2.state.timer2.paused = null; }
    // D5 makes `_lPlayTime` (rop2.state.playTimeMs) the SECOND live-accruing
    // word: GameFrame_Process @0x45940 folds it forward on every room-idle
    // 50 ms frame — the page pump runs idle frames between #rop2-qs-load and
    // #rop2-qs-save, so it is the SAME world clock sampled later (the import
    // load frame itself is suppressed via session.entrySettle). Canonicalise
    // it here and pin its accrual below (forward-only, 50 ms-quantised).
    if (c.rop2?.state) c.rop2.state.playTimeMs = null;
    return c;
  };
  assert.deepEqual(stripLiveClock(saved.checkpoint), stripLiveClock(route.envelope.checkpoint),
    `ending ${ending}: browser-exported checkpoint must deep-equal the embedded envelope (modulo live-clock accrual)`);
  {
    const b = saved.checkpoint, e = route.envelope.checkpoint;
    const bt = b.rop2.state.timer2, et = e.rop2.state.timer2;
    assert.equal(bt.limitMs, et.limitMs, `ending ${ending}: same armed clock limit`);
    assert.deepEqual([bt.tickAlarmMinutes, bt.tickAlarmEventId, bt.loaded],
      [et.tickAlarmMinutes, et.tickAlarmEventId, et.loaded],
      `ending ${ending}: alarm bytes + loaded flag identical`);
    for (const [cp, label] of [[b, 'browser'], [e, 'embedded']]) {
      assert.equal(cp.timerRemainingMs, cp.rop2.state.timer2.limitMs - cp.rop2.state.timer2.elapsedMs,
        `ending ${ending}: ${label} remaining+elapsed conservation`);
      assert.equal(cp.rop2.timer.remainingMs, cp.timerRemainingMs,
        `ending ${ending}: ${label} timer-block remaining matches top-level word`);
    }
    assert.equal(e.timerRemainingMs - b.timerRemainingMs, bt.elapsedMs - et.elapsedMs,
      `ending ${ending}: browser clock is the embedded clock sampled later (accrual conservation)`);
    assert.ok(b.timerRemainingMs <= e.timerRemainingMs,
      `ending ${ending}: live clock only accrues forward`);
    // The playTime word is live-accruing in the same way (D5 fold): forward
    // only and 50 ms-quantised (the room-frame tick), never a state drift.
    const bpt = b.rop2.state.playTimeMs, ept = e.rop2.state.playTimeMs;
    assert.ok(Number.isInteger(bpt) && Number.isInteger(ept), `ending ${ending}: playTimeMs integers`);
    assert.ok(bpt >= ept, `ending ${ending}: playTime only accrues forward (${bpt} < ${ept})`);
    assert.ok((bpt - ept) <= 30000, `ending ${ending}: playTime accrual bounded (${bpt - ept} ms)`);
  }
  assert.deepEqual(normalizeBankForOracle(saved.bank, route.savepointBank), route.savepointBank, `ending ${ending}: browser-exported savepoint bank`);
  stamp(`rop2-fast${ending}-checkpoint-export-verified`);

  // 3) TAIL: submit only the door-audited prefix of the frozen plan.
  const rejectIndex = audit.rejectIndex;
  const tailSteps = route.steps.slice(route.savepointStep + 1);
  const submitSteps = rejectIndex === null ? route.plan.steps : route.plan.steps.slice(0, rejectIndex);
  assert.equal(submitSteps.length, rejectIndex === null ? tailSteps.length : rejectIndex,
    `ending ${ending}: audited submit covers the tail prefix (submit=${submitSteps.length} reject=${rejectIndex})`);
  let planLog = [];
  if (submitSteps.length > 0) {
    t = Date.now();
    await page.fill('#rop2-plan-json', '');
    await page.fill('#rop2-plan-json', JSON.stringify({ steps: submitSteps, picks: route.plan.picks ?? [], fast: route.plan.fast ?? { skip: true } }));
    await page.click('#rop2-plan-go');
    st = await waitForFastPlan(page, { expectSeq: 3, describe: `ending ${ending} fast plan finished` });
    timings.planRoundTripMs = Date.now() - t;
    timings.inPagePlanMs = Number(st.planMs ?? NaN);
    assert.ok(st.planLogJson && st.planLogJson !== '', 'plan log published');
    planLog = JSON.parse(st.planLogJson);
    assert.equal(planLog.length, submitSteps.length, `plan log covers every submitted step (${planLog.length} != ${submitSteps.length})`);
  } else {
    timings.planRoundTripMs = 0;
    timings.inPagePlanMs = 0;
  }
  const mapsSeen = [route.steps[0].bank.mapId, route.savepointBank.mapId];
  for (let i = 0; i < planLog.length; i += 1) {
    assert.deepEqual(normalizeBankForOracle(planLog[i].bank, tailSteps[i].bank), tailSteps[i].bank, `ending ${ending}: tail step ${tailSteps[i].n} bank oracle (fast lane, same strength)`);
    assertNoTextMissing(ending, `tail step ${tailSteps[i].n}`, planLog[i].effects);
    if (tailSteps[i].action.waitTimer === 'expire') {
      // NATIVE CONSEQUENCE of the honest clock expiry on the fast lane: the
      // in-page VM published its timerExpiry effect and the run bank carries
      // event bit 44 (bit + TimerOff + the trigger-255 C13 dispatch all come
      // from GameFrame_drawTimer inside the frozen VM, never from a verb).
      assert.ok(String(planLog[i].effects).split(',').map((x) => x.trim()).includes('timerExpiry'),
        `ending ${ending}: tail step ${tailSteps[i].n} waitTimer published no timerExpiry effect (${JSON.stringify(planLog[i].effects)})`);
      const ev44 = planLog[i].bank.events;
      assert.equal((ev44[44 >> 3] ?? 0) >> (44 & 7) & 1, 1,
        `ending ${ending}: tail step ${tailSteps[i].n} expiry must set event bit 44 (${JSON.stringify(ev44)})`);
    }
    mapsSeen.push(tailSteps[i].bank.mapId);
  }
  stamp(`rop2-fast${ending}-plan-ran-${planLog.length}-steps-in-${timings.inPagePlanMs}ms`);
  timings.tailSteps = planLog.length;

  if (rejectIndex === null) {
    // PICK-QUEUE EXHAUSTION (the spare-pick guard, live): every mounted pick
    // must be consumed exactly once by the tail. pumpRoute answers each
    // select/minigame from the queue FIFO and THROWS on an empty queue, so
    // under-supply already fails loudly — but OVER-supply (a spare leading
    // pick re-mounting the already-answered opening select, the defect the
    // plain driver just fixed) is silent when the shifted picks still find
    // branches: the tail ends *somewhere plausible* with one pick left over.
    // The per-step metrics count every select/minigame resolution, so the
    // resolution total must equal the mounted queue length exactly. A
    // leftover means the queue never lined up with the fixture — fail here,
    // never claim the ending.
    const submitted = (route.plan.picks ?? []).length;
    const resolved = planLog.reduce((n, e) => n + (e.metrics?.select ?? 0) + (e.metrics?.minigame ?? 0), 0);
    assert.equal(resolved, submitted,
      `ending ${ending}: pick-queue misalignment — tail mounted ${submitted} picks but resolved ${resolved} selects/minigames (a leftover pick means a consumed pick was re-mounted; see the plain-driver spare-pick fix)`);
    stamp(`rop2-fast${ending}-picks-exhausted-${resolved}-of-${submitted}`);
  }

  if (rejectIndex !== null) {
    // HONEST EXCLUSION: the tail's first non-hotspot door verb was rejected
    // by the audit and NEVER dispatched; the ending is not proven. The
    // executed hotspot-legal prefix above keeps the VM model-consistency
    // lock for those steps, but the case claims nothing.
    const tag = audit.reject.tag;
    assert.equal(st.terminalJson, 'none', `ending ${ending}: excluded tail must stop before any terminal (${st.terminalJson})`);
    assert.deepEqual(JSON.parse(st.bankJson).profileEndings, [0, 0, 0, 0],
      `ending ${ending}: excluded tail must leave the profile bank untouched`);
    ctx.record({
      case: `fresh-chain-rop2-fast-ending${ending}`,
      unreachable: tag,
      reject: audit.reject,
      note: tag === 'timer-facade'
        ? 'chunk 13 is the chapter timer EXPIRY dispatch (bit 44 + TimerOff + trigger 255 from GameFrame_drawTimer @0x457f4); the honest TIME-GAMEOVER verb is the {waitTimer:\'expire\'} clock step (the re-frozen routes use it), never a door verb'
        : 'the tail uses a {door:N} verb whose N is no door/zone/sprite hotspot of the current scene (inspect(N) dispatches the chunk directly — a facade, not play)',
    });
    stamp(`rop2-fast${ending}-excluded-${tag}`);
    return {
      coverage: {
        maps: [...new Set(mapsSeen)],
        endings: [],
        inputLayer: 'console-verbs',
        features: ['rop2', 'game2', 'ending-conversion', `rop2-ending${ending}`,
          'model-consistency-only', 'prefix-checkpoint', 'skip-drive', `unreachable:${tag}`],
      },
      mapsSeen: [...new Set(mapsSeen)],
      // cases.mjs records terminal.kind/terminal.line on every fast case
      // result; an excluded route reports its named exclusion there (never
      // a fake ending sighting).
      terminal: {
        kind: 'excluded',
        line: `unreachable: ${tag} (ending ${ending} not claimed)`,
        gameoverId: null,
      },
      excluded: [{
        ending,
        unreachable: tag,
        step: audit.reject.n,
        scene: audit.reject.scene,
        door: audit.reject.door,
        executedTailSteps: planLog.length,
      }],
      nativeStart: false,
      phaseLog: timings,
      fastTimings: timings,
      endingEvidence: [],
    };
  }

  const evidenceRoute = {
    title: route.title,
    site: route.site,
    terminal: route.terminal,
    picks: route.picks,
    prefix: { id: `hub-walk-fast-${ending}` },
  };
  const result = await assertRoP2EndingEvidence(ctx, {
    page,
    route: evidenceRoute,
    ending,
    st,
    mapsSeen,
    trace,
    stamp,
    phaseLog: timings,
  });
  const lane = 'pack-2 native ending-bank lane claim (roomofprey2.profile, 4-byte bank, runner --game 2 gate); model-consistency input layer (console verbs)';
  ctx.record({ case: `fresh-chain-rop2-fast-ending${ending}`, fastTimings: timings, lane });
  return {
    ...result,
    fastTimings: timings,
    nativeStart: false,
    coverage: {
      ...result.coverage,
      inputLayer: 'console-verbs',
      features: [...result.coverage.features, 'fast-playthrough', 'prefix-checkpoint', 'skip-drive'],
    },
  };
}
