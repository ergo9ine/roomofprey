/** Fresh RoP2 ending-conversion driver (SCENARIOS owner, browser-live).
 *
 * Plays one frozen VERIFIED-MODEL route from `.analysis/rop2/routes`
 * (embedded byte-identically in `rop2-ending-routes-data.mjs`) in a REAL
 * Chromium page at `?game=2`, ending at the route's gameover terminal
 * (or the op70 profile-ending unlock screen) and returning
 * runner-validatable ending evidence — the RoP2 mirror of RoP1's
 * `fresh-chain-endingN-native` contract.
 *
 * Honesty-pass rules (timer pass: RoP2 MODELS the chapter clock — commit
 * 0673a43 — so the five TIME-GAMEOVER endings 3/4/6/22/27 end in the
 * first-class {waitTimer:'expire'} clock step, not a faked door):
 * - DOOR-VERB AUDIT first (tests/headless/rop2-scene-model.mjs): a
 *   `{door:N}` step is only played when N is a door/zone/sprite hotspot of
 *   the scene it would fire in (the console verb drives `inspect(N)`, which
 *   dispatches condition chunk N without any hit-test). ANY `{door:13}` (the
 *   native expiry chunk — bit 44 + TimerOff + trigger 255 come from
 *   GameFrame_drawTimer @0x457f4, never from an OK-key) is rejected as
 *   `timer-facade`; other non-hotspot door verbs as `door-not-modelled`.
 *   A rejected route stops at the audited prefix, plays every legal step
 *   with its bank oracle and claims NO ending.
 * - the {waitTimer:'expire'} step runs the page's OWN `routePlanRun` with a
 *   one-step plan (one real click into the fast-plan console, plain cadence,
 *   no skip flag): the VM accrues its chapter clock in 1 s slices until it
 *   EXPIRES; the driver then asserts the native consequence — the published
 *   effects carry `timerExpiry` and the run bank carries event bit 44.
 * - every played route step is ONE real input sequence into a pack-scoped
 *   game-2 control: `새 게임` click (opening), loader-frame scene entry (type
 *   the scene id + click, the legal `loadMap` facade — in-engine transitions
 *   are not wired, BLOCKERS.md G1), and native `checkAndDoEvent` dispatch
 *   (type trigger/event + click). No injected flags/maps/inventory, no
 *   preloaded storage. The input layer is the console, never the canvas:
 *   coverage.inputLayer = 'console-verbs'.
 * - every executed step's published effects must carry NO 'textMissing'
 *   (op21 raises it exactly on an empty scenario-string decode).
 * - the in-page boundary pump resolves the effect/delay waits exactly like
 *   the model replayer's drain (the shell's own 50 ms slice, already proven
 *   by `rop2-opening-play`); a select or minigame handoff without a route
 *   pick STOPS with a visible route error (never auto-picked).
 * - after every step the full run bank (event/under/char/keyword/select/
 *   situ/inventory/hero/cursor/bgImage/clearCount + the 4-byte profile)
 *   is read back and must deep-equal the frozen step oracle.
 * - the gameover boundary is STOPPED AT, never acknowledged; the packed
 *   bank lands under the pack-2 key `roomofprey2.profile` (RoP1's key is
 *   untouched) and the runner's storage snapshots prove the 0→set bit.
 */
import assert from 'node:assert/strict';
import { canvasLitPixels, checkpointShot, poll, statusText } from './helpers.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import { ROP2_PACK } from '../../src/game/registry.js';
import { ROP2_ENDING_ROUTES } from './rop2-ending-routes-data.mjs';
import { loadRoP2StagedModel, auditPlainRoute } from './rop2-scene-model.mjs';

export const ROP2_PROFILE_KEY = 'roomofprey2.profile';

const plainAuditCache = new Map();

export function plainRouteAudit(route) {
  if (plainAuditCache.has(route.ending)) return plainAuditCache.get(route.ending);
  const model = loadRoP2StagedModel();
  if (!model) {
    throw new Error(
      'rop2 ending driver: the staged pack public/assets2 is required for the door-verb audit '
      + '(the gate cannot honestly claim or exclude anything without it). '
      + 'Run scripts/stage-rop2-pack.mjs.',
    );
  }
  const audit = auditPlainRoute(model, route);
  plainAuditCache.set(route.ending, audit);
  return audit;
}

function assertEffectsHaveNoTextMissing(ending, stepN, effectsCsv) {
  const list = String(effectsCsv ?? '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  assert.ok(!list.includes('textMissing'),
    `ending ${ending}: step ${stepN} published a textMissing effect (empty textbox page — scenario string decode regression)`);
}

/** Read the canvas dataset route-publish surface + status line (observation only). */
function readRouteState(page) {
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
      picksSet: d.rop2RoutePicks ?? null,
      // Live native select surface (host-published while wait='select'):
      // identifies the ACTUAL select a route pick was answered against.
      sel: d.rop2Select ?? null,
      selOp: d.rop2SelectOp ?? null,
      selErr: d.rop2SelectError ?? null,
      // Live roll-owner state (credits handoff): the single-step verbs stop
      // AT the slot-26 park exactly like the plan runner, and only the host
      // roll owner may release it (creditsFinished -> resolveCredits).
      credits: d.rop2Credits ?? null,
      creditsFinished: d.rop2CreditsFinished ?? null,
      creditsError: d.rop2CreditsError ?? null,
    };
  }, ROP2_PROFILE_KEY);
}

function liveSelectDigest(st) {
  if (st.sel !== 'open') return `select-surface:${st.sel ?? 'none'}`;
  return `select-surface:open op=${st.selOp ?? '?'} selErr=${st.selErr ?? ''}`;
}

async function waitForRouteStep(page, { expectSeq, expectWait, describe }) {
  return poll(page, async () => {
    const st = await readRouteState(page);
    if (st.error) {
      // Report the live disagreement with its context: the last published
      // bank (previous step), the stuck select surface (op/option site) and
      // the effects line, so a pick-vs-select mismatch names its site.
      return { ok: false, detail: `route step failed in page: ${st.error} | seq=${st.seq} wait=${st.wait} map=${st.bankJson ? (JSON.parse(st.bankJson).mapId ?? '?') : '?'} ${liveSelectDigest(st)} effects=${String(st.effects ?? '').slice(0, 300)}` };
    }
    if (st.seq !== String(expectSeq)) return { ok: false, detail: `seq ${st.seq} != ${expectSeq}` };
    if (st.wait !== expectWait) return { ok: false, detail: `wait ${st.wait} != ${expectWait}` };
    return { ok: true, value: st };
  }, { timeoutMs: 60_000, intervalMs: 100, describe });
}

/** Single-step verb action -> route-plan step action (the SAME pack verbs in
 *  the plan runner's own shapes: mix is a slot pair, disasm carries its
 *  slot). Anything unshaped throws here, never as a silent no-op. */
function toPlanAction(step) {
  const a = step.action;
  if (a.enter !== undefined) return { enter: a.enter };
  if (a.dispatch !== undefined) return { dispatch: a.dispatch, trigger: a.trigger ?? 1 };
  if (a.door !== undefined) return { door: a.door };
  if (a.waitTimer !== undefined) return { waitTimer: a.waitTimer };
  if (a.edge !== undefined) return { edge: a.edge };
  if (a.use !== undefined) return { use: a.use };
  if (a.mix !== undefined) return { mix: [a.mix.slots[0], a.mix.slots[1]] };
  if (a.disasm !== undefined) return { disasm: { slot: a.disasm.slot } };
  if (a.charMenu !== undefined) return { charMenu: a.charMenu };
  throw new Error(`step ${step.n}: unconverted action ${JSON.stringify(a)}`);
}

/** One real input sequence submitting ONE frozen route step as a one-step
 *  fast-plan (one real click into #rop2-plan-go, plain cadence — no skip
 *  flag, so the drain is exactly the single-step pump). The plan carries
 *  picks:[]: the frozen fast tails prove the gallery finals consume no
 *  picks, and a real need would throw `unresolved select` loudly from the
 *  page instead of misaligning the queue (an empty queue has no wrong pick
 *  to consume, and no step follows). Returns a trace tag. */
async function playRouteStepViaPlan(page, step, planAction) {
  await page.fill('#rop2-plan-json', '');
  await page.fill('#rop2-plan-json', JSON.stringify({ steps: [planAction], picks: [] }));
  await page.click('#rop2-plan-go');
  const a = step.action;
  if (a.enter !== undefined) return `plan-enter-${a.enter}`;
  if (a.dispatch !== undefined) return `plan-dispatch-${a.trigger ?? 1}-${a.dispatch}`;
  if (a.door !== undefined) return `plan-door-${a.door}`;
  if (a.waitTimer !== undefined) return 'plan-waitTimer-expire';
  if (a.edge !== undefined) return `plan-edge-${a.edge}`;
  if (a.use !== undefined) return `plan-use-${a.use}`;
  if (a.mix !== undefined) return `plan-mix-${a.mix.slots[0]}-${a.mix.slots[1]}`;
  if (a.disasm !== undefined) return `plan-disasm-${a.disasm.slot}`;
  if (a.charMenu !== undefined) return `plan-char-${a.charMenu}`;
  throw new Error(`step ${step.n}: unconverted action ${JSON.stringify(a)}`);
}

/** Credits-aware one-step-plan wait: the plan may span the slot-26
 *  staff-roll park (gallery finals), where ONLY the host roll owner may
 *  release (creditsFinished -> resolveCredits — the driver never releases
 *  directly, and credits is never terminal). While the plan is still in
 *  flight on the parked wait, fast-forward the roll exactly like play — one
 *  Enter per poll window is the native keyStaff one-frame impulse (never a
 *  skip; the roll cannot be skipped, only fast-forwarded). Enter is pressed
 *  ONLY on the roll owner's `running` key (any other wait is left
 *  untouched), and the plan-go button is blurred first so a focused-button
 *  Enter can never re-fire the console mid-plan.
  */
async function waitForRoutePlanStep(page, { expectSeq, expectWait, describe }) {
  await page.evaluate(() => { try { document.activeElement?.blur?.(); } catch { /* harness */ } });
  let lastImpulse = 0;
  return poll(page, async () => {
    const st = await readRouteState(page);
    if (st.error) {
      return { ok: false, detail: `route step failed in page: ${st.error} | seq=${st.seq} wait=${st.wait} effects=${String(st.effects ?? '').slice(0, 300)}` };
    }
    if (st.creditsError) {
      return { ok: false, detail: `credits roll failed: ${st.creditsError}` };
    }
    if (st.seq !== String(expectSeq)) {
      if (st.credits === 'running' && Date.now() - lastImpulse > 400) {
        lastImpulse = Date.now();
        try { await page.keyboard.press('Enter'); } catch { /* next poll */ }
      }
      return { ok: false, detail: `seq ${st.seq} != ${expectSeq} (credits=${st.credits ?? 'none'})` };
    }
    if (st.wait !== expectWait) return { ok: false, detail: `wait ${st.wait} != ${expectWait}` };
    return { ok: true, value: st };
  }, { timeoutMs: 300_000, intervalMs: 150, describe });
}

function parseBank(st, what) {
  assert.ok(st.bankJson, `${what}: no bank published`);
  return JSON.parse(st.bankJson);
}

// Stale-fixture compatibility for the ONE field the frozen banks predate:
// the live bank now carries profileSwitchBytes (the 23-byte native
// _switchProfile bank), which old recorded banks lack. When the recorded
// bank has no such field, the actual bank is still validated explicitly
// (dense Array, length 23, every entry an integer byte 0..255 with no
// holes) before the field is dropped for the old-shape comparison — never
// a blind strip. When the recorded bank DOES carry the field, the actual
// bank is returned untouched so the caller's deepEqual requires it exact.
function normalizeBankForOracle(actual, expected) {
  if (!actual || typeof actual !== 'object' || !expected || typeof expected !== 'object') return actual;
  if (!Object.hasOwn(expected, 'profileSwitchBytes') && Object.hasOwn(actual, 'profileSwitchBytes')) {
    const bytes = actual.profileSwitchBytes;
    assert.ok(
      Array.isArray(bytes) && bytes.length === 23,
      'profileSwitchBytes must carry the 23-byte native _switchProfile bank',
    );
    for (let i = 0; i < bytes.length; i += 1) {
      assert.ok(
        Object.hasOwn(bytes, i) && Number.isInteger(bytes[i]) && bytes[i] >= 0 && bytes[i] <= 255,
        `profileSwitchBytes[${i}] must be a dense byte (integer 0..255, no holes)`,
      );
    }
    const copy = { ...actual };
    delete copy.profileSwitchBytes;
    return copy;
  }
  return actual;
}

function parseTerminal(st) {
  assert.ok(st.terminalJson && st.terminalJson !== 'none', `terminal payload not published (${st.terminalJson})`);
  return JSON.parse(st.terminalJson);
}

const picksCsv = (picks) => (picks ?? []).map((p) => (typeof p === 'number' ? String(p) : `mg:${p.mg}`)).join(',');

/** One real input sequence driving one frozen route step into the pack-scoped
 *  console controls (G1/G5/G7 verbs: loader enter, native dispatch, door
 *  OK-key hit, edge walk, equip, quick-menu merge/DISASSEMBLE, CharSelMenu
 *  actor switch). Returns a trace tag. */
async function playRouteStep(page, step) {
  const a = step.action;
  if (a.enter !== undefined) {
    await page.click('#rop2-loader-scene');
    await page.keyboard.type(String(a.enter));
    await page.click('#rop2-loader-enter');
    return `enter-${a.enter}`;
  }
  if (a.dispatch !== undefined) {
    const trigger = a.trigger ?? 1;
    await page.click('#rop2-dispatch-trigger');
    await page.keyboard.type(String(trigger));
    await page.click('#rop2-dispatch-event');
    await page.keyboard.type(String(a.dispatch));
    await page.click('#rop2-dispatch-run');
    return `dispatch-${trigger}-${a.dispatch}`;
  }
  if (a.door !== undefined) {
    await page.click('#rop2-door-event');
    await page.fill('#rop2-door-event', '');
    await page.keyboard.type(String(a.door));
    await page.click('#rop2-door-go');
    return `door-${a.door}`;
  }
  if (a.waitTimer !== undefined) {
    if (a.waitTimer !== 'expire') throw new Error(`step ${step.n}: waitTimer only supports 'expire'`);
    // ONE real click into the pack-scoped fast-plan console running the
    // single-step plan {waitTimer:'expire'} — the page's OWN routeAdvanceClock
    // accrues the VM chapter clock in 1 s slices until it fires. Plain
    // cadence: no skip flag (the clock verb itself is real-time independent).
    await page.fill('#rop2-plan-json', '');
    await page.fill('#rop2-plan-json', JSON.stringify({ steps: [{ waitTimer: 'expire' }] }));
    await page.click('#rop2-plan-go');
    return 'waitTimer-expire';
  }
  if (a.edge !== undefined) {
    await page.click('#rop2-edge-dir');
    await page.fill('#rop2-edge-dir', '');
    await page.keyboard.type(String(a.edge));
    await page.click('#rop2-edge-go');
    return `edge-${a.edge}`;
  }
  if (a.use !== undefined) {
    await page.click('#rop2-use-slot');
    await page.fill('#rop2-use-slot', '');
    await page.keyboard.type(String(a.use));
    await page.click('#rop2-use-go');
    return `use-${a.use}`;
  }
  if (a.mix !== undefined) {
    await page.click('#rop2-mix-a');
    await page.fill('#rop2-mix-a', '');
    await page.keyboard.type(String(a.mix.slots[0]));
    await page.click('#rop2-mix-b');
    await page.fill('#rop2-mix-b', '');
    await page.keyboard.type(String(a.mix.slots[1]));
    await page.click('#rop2-mix-go');
    return `mix-${a.mix.slots[0]}-${a.mix.slots[1]}`;
  }
  if (a.disasm !== undefined) {
    await page.click('#rop2-disasm-slot');
    await page.fill('#rop2-disasm-slot', '');
    await page.keyboard.type(String(a.disasm.slot));
    await page.click('#rop2-disasm-go');
    return `disasm-${a.disasm.slot}`;
  }
  if (a.charMenu !== undefined) {
    await page.click('#rop2-char-id');
    await page.fill('#rop2-char-id', '');
    await page.keyboard.type(String(a.charMenu));
    await page.click('#rop2-char-go');
    return `char-${a.charMenu}`;
  }
  throw new Error(`step ${step.n}: unconverted action ${JSON.stringify(a)}`);
}

/** The shared terminal-evidence contract (IDENTICAL for the plain
 *  step-by-step cases and the G6 fast full-playthrough cases — one code path
 *  so the fast lane can never weaken an oracle): ending id + terminal kind,
 *  the exact op15 site (chunk/offset/opcode) or op70 unlock effects, the
 *  native gameover landing (no catalog title: drawGameOver @0x437c8 draws
 *  mosaic+logo+modal only; ids 3..9 rewind to map 15/loadWhat 4, all others
 *  resume the script per freeGameOver @0x43710), the HF script-dialogue
 *  sighting (>=1 glyph) in the published terminal AND the visible status
 *  text, and the persisted 4-byte pack-2 profile bank with the ending bit
 *  set + runner-validatable endingEvidence. The op15 quotient (raw/100) is
 *  discarded by the native (`strb id%100 @0x3ede4`) and survives nowhere. */
export async function assertRoP2EndingEvidence(ctx, { page, route, ending, st, mapsSeen, trace, stamp, phaseLog }) {
  const t = route.terminal;
  const term = parseTerminal(st);
  const status = await statusText(page);
  const lit = await canvasLitPixels(page);
  if (t.kind === 'gameover') {
    // drawGameOver @0x437c8 PHASES IN (fill -> mosaic -> logo-in -> modal ->
    // fade, 50 ms frames): the publish tick can catch a near-black first
    // frame (observed lit 181 vs 6607 ~20 frames later — sweep-ending-routes
    // R-3). Gate on the surface's own first painted frames before sampling.
    await poll(page, async () => {
      const v = await canvasLitPixels(page);
      return v.ok && v.lit > 200 ? { ok: true, value: v } : { ok: false, detail: `lit ${v.lit}` };
    }, { timeoutMs: 5000, intervalMs: 100, describe: 'gameover surface painted its first frames' });
  } else {
    assert.ok(lit.ok === true && lit.lit > 200, `terminal canvas non-blank (lit ${lit.lit})`);
  }
  assert.ok(term.glyphs >= 1, `terminal ending line drawn with HF glyphs (${term.glyphs})`);
  if (t.kind === 'gameover') {
    // NATIVE (drawGameOver @0x437c8 + freeGameOver @0x43710): one screen for
    // every id — mosaic + logo + modal, never a title — with two exits: ids
    // 3..9 rewind to map 15/loadWhat 4, all others resume the script. The
    // harness sighting is the last script dialogue text, never the catalog
    // title. Move-back-means line: if this pin ever names `엔딩N [title]`
    // again, the port re-invented the title card — fix boot.js routeFinish,
    // not this assertion.
    assert.notEqual(term.line, `엔딩${ending} [${route.title}]`, 'no invented catalog title on the native gameover screen');
    if (ending >= 3 && ending <= 9) {
      assert.equal(term.destination?.kind, 'rewind', `ending ${ending}: freeGameOver rewinds (ids 3..9)`);
      assert.equal(term.destination?.mapToLoad, 15, 'freeGameOver @0x43778 _mapToLoad := 15');
      assert.equal(term.destination?.loadWhat, 4, 'setLoadWhat(4) @0x4377c (in-session MAP change)');
    } else {
      assert.equal(term.destination?.kind, 'script-resume', `ending ${ending}: freeGameOver @0x4376c bhi else-arm resumes the script`);
    }
  } else {
    assert.equal(term.line, `엔딩${ending} [${route.title}]`, 'terminal sighting names the frozen route title');
  }
  assert.ok(String(status).includes(term.line), `status carries the exact ending sighting (${status})`);
  assert.ok(term.id === ending, `terminal ending id ${term.id} != ${ending}`);

  if (t.kind === 'gameover') {
    assert.equal(st.state, 'gameover', 'game-2 state is the gameover terminal (never acknowledged)');
    assert.equal(st.gameoverId, String(t.gameoverId), 'published gameover id');
    assert.equal(term.kind, 'gameover', 'terminal kind');
    assert.equal(term.site?.chunk, t.funcChunk, `terminal function chunk F${t.funcChunk}`);
    assert.equal(term.site?.offset, t.opOffset, `terminal op offset ${t.opOffset}`);
    assert.equal(term.site?.opcode, 15, 'terminal executed op15');
    assert.equal(term.kindQuotient, undefined, 'native discards raw/100 (strb id%100 @0x3ede4) — no quotient survives');
  } else {
    assert.equal(t.kind, 'unlock', 'terminal kind is the op70 gallery unlock');
    assert.equal(term.kind, 'unlock', 'published terminal kind');
    assert.ok(String(st.effects).includes('ending'), `effects carry the op70 ending unlock (${st.effects})`);
    assert.ok(String(st.effects).includes('quicksavePrompt'), `effects carry the QuikSave prompt (${st.effects})`);
    assert.equal(st.wait, 'idle', 'gallery ending drains to idle (no gameover)');
  }
  assert.deepEqual(term.site ? { chunk: term.site.chunk, offset: term.site.offset } : null,
    t.kind === 'gameover' ? { chunk: t.funcChunk, offset: t.opOffset } : term.site ? { chunk: term.site.chunk, offset: term.site.offset } : null,
    'terminal site consistency');
  assert.deepEqual(parseBank(st, 'terminal').profileEndings, t.profileEndings, `terminal profile bank ${JSON.stringify(t.profileEndings)}`);

  // Persisted pack-2 profile: exact 4-byte bank, claimed bit derived from the id.
  const final = await readRouteState(page);
  const env = JSON.parse(final.storedRaw ?? 'null');
  assert.ok(env && Array.isArray(env.endings), 'roomofprey2.profile written with an endings bank');
  assert.equal(env.format, 'roomofprey2-profile-v1', 'pack-2 profile envelope');
  assert.deepEqual(env.endings, t.profileEndings, 'stored bank equals the frozen terminal bank');
  const byteIndex = ending >> 3;
  const bit = (env.endings[byteIndex] >>> (ending & 7)) & 1;
  assert.equal(bit, 1, `ending ${ending} bank bit set in byte ${byteIndex}`);
  stamp(`rop2-ending${ending}-terminal-${t.kind}`);
  await checkpointShot(ctx, `rop2-ending${ending}-terminal`);

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [ending],
      inputLayer: 'console-verbs',
      features: ['rop2', 'game2', 'ending-conversion', `rop2-ending${ending}`],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: t.kind, line: term.line, gameoverId: t.kind === 'gameover' ? t.gameoverId : null },
    phaseLog,
    endingEvidence: [{
      ending,
      newgame: {
        action: `fresh game-2 boot, real 새 게임 click, then the frozen VERIFIED-MODEL route ${route.prefix.id} played step-by-step through the pack-scoped game-2 console controls (new-game -> hub-open/door/edge/merge/DISASSEMBLE navigation + loader-frame scene entry where the cond-6 wall requires it${route.picks?.length ? ' + queued 선택 picks' : ''}) to the ending ${ending} terminal`,
        trace,
      },
      terminal: { readback: term.line, boundary: t.kind === 'gameover' ? `gameover-ending${ending}` : 'profile-ending' },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: `endings.${byteIndex}`,
        bitMask: 1 << (ending & 7),
        after: env.endings[byteIndex],
      },
    }],
  };
}

/** Run one fresh game-2 ending route to its terminal. Returns the case
 *  details (coverage + endingEvidence) for `cases.mjs`. Routes whose first
 *  non-hotspot door verb is audited away stop at the audited prefix and
 *  return a named exclusion (coverage.endings stays empty, `excluded`
 *  records why) instead of claiming the ending. */
export async function runFreshRoP2EndingNative(ctx, ending) {
  const route = ROP2_ENDING_ROUTES[ending];
  assert.ok(route, `no batch-1 route embedded for ending ${ending}`);
  const audit = plainRouteAudit(route);
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const trace = [];
  const t0 = Date.now();
  const stamp = (step) => {
    const t = Date.now();
    trace.push({ step, t });
    ctx.record({ traceStep: step, t });
  };

  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  stamp(`rop2-ending${ending}-newgame-goto-game2`);
  ctx.record({ case: `fresh-chain-rop2-ending${ending}-native`, routePrefix: route.prefix.id, steps: route.steps.length });

  const st0 = await readRouteState(page);
  assert.equal(st0.storedRaw, null, `${ROP2_PROFILE_KEY} must be absent at case start (fresh unlock, never preloaded)`);
  stamp(`rop2-ending${ending}-store-unset-at-start`);

  // Native game-2 title, then the real 새 게임 click drains the opening (step 0).
  await poll(page, async () => {
    const st = await readRouteState(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
    return st.game === '2' && st.state === 'title' ? { ok: true, value: st } : { ok: false, detail: `title: ${st.state}` };
  }, { timeoutMs: 45_000, intervalMs: 100, describe: 'game 2 native title' });
  stamp(`rop2-ending${ending}-newgame-click-start`);
  await page.click('#rop2-start');
  // 1bfaa24: the opening PLAYS through the pump (the synthetic 'opening'
  // route-console entry is gone — the console observes live play). Answer it
  // by canvas input (desktop lane: mouse clicks): 49 textboxes, the untimed
  // op65 select on ROW 0 (the same answer the frozen drain took with
  // picks[0] === 0) and the three acquisition popups. The opening's full bank
  // oracle stays the model lane's (tests/rop2-ending-invariants.test.js);
  // the route-console numbering now starts at steps[1] with seq 1.
  const played = await rop2PlayOpeningToMap0(ctx, {
    tap: async (x, y, l) => {
      const box = await page.locator('#game').boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, `${l}: canvas rect unreadable`);
      await page.mouse.click(box.x + (x * box.width) / 240, box.y + (y * box.height) / 400);
      ctx.record({ click: l, logical: { x, y } });
    },
  });
  assert.equal(played.dialogues, 49, `ending ${ending}: the opening played 49 distinct textboxes (${played.dialogues})`);
  assert.equal(played.selects, 1, `ending ${ending}: the opening answered the op65 select once`);
  assert.equal(played.popups, 3, `ending ${ending}: the opening dismissed the three popups`);
  assert.equal(played.state.map, '0', `ending ${ending}: the played opening ends at map 0 idle`);
  assert.deepEqual(String(route.steps[0].bank.mapId), '0', `ending ${ending}: the frozen opening step is the map-0 first room`);
  let st = null;
  const mapsSeen = [route.steps[0].bank.mapId];

  // The walked routes answer queued selects/minigames through the route
  // picks FIFO (same contract the model replayer and the hub driver use) —
  // MINUS the opening pick. The frozen picks INCLUDE the opening select's
  // pick (freeze-time model replay consumes picks[0] in the loadMap(0)
  // drain: scene-0 chunk-24 op65, answered 0 — every frozen route opens
  // with picks[0] === 0). The browser answers that same select inside the
  // PLAYED opening (rop2PlayOpeningToMap0 taps row 0 = 본다, the drain's
  // answer — the map-0/idle/count oracles above prove it) BEFORE the queue
  // mounts, so queueing all of
  // picks leaves a spare leading 0 and shifts every later pick by one.
  // Upstream the shifted picks take bank-convergent branches (oracles stay
  // green), but ending 24's 95/ch4 then receives 1 instead of 0, branches
  // to scene 122, and 122/ch5 op65 meets pick 2: `index 2 out of range
  // for 2 options`. Dropping picks[0] restores the frozen alignment live.
  if (route.picks?.length) {
    const livePicks = route.picks[0] === 0 ? route.picks.slice(1) : [...route.picks];
    await page.fill('#rop2-route-picks', '');
    await page.fill('#rop2-route-picks', picksCsv(livePicks));
    await page.click('#rop2-picks-set');
    const afterPicks = await readRouteState(page);
    assert.equal(afterPicks.error ?? '', '', 'picks queue mounted without error');
    stamp(`rop2-ending${ending}-picks-queued-${livePicks.length}`);
  }

  // One real input sequence per remaining route step, stopping (excluded)
  // at the first door verb the audit rejects as a non-hotspot facade.
  // Gallery finals (the route's last step on an op70 unlock terminal) run
  // as a ONE-STEP PLAN instead of a single-step verb: a final whose drain
  // crosses op26 (ending 26's enter-155) PARKS on the slot-26 credits wait,
  // and a single-step publish goes stale the moment the host roll owner
  // releases it — the post-release unlock tail (op70 ending + profile bit,
  // sitting behind the roll) is only ever published by routePlanRun's
  // re-drain through the page's own awaitCreditsRelease hook. The one-step
  // plan is the same honesty shape as the {waitTimer:'expire'} step (one
  // real click into the fast-plan console, plain cadence, the same verbs);
  // without a park the hook is inert and the evidence is identical to the
  // single-step verbs, with a park the roll runs and releases through the
  // host seam (creditsFinished -> resolveCredits, observed never taken)
  // and the step publishes the full post-release unlock evidence.
  const rejectIndex = audit.rejectIndex;
  const isGalleryTerminal = route.terminal.kind === 'unlock';
  for (let i = 1; i < route.steps.length; i += 1) {
    if (rejectIndex !== null && i >= rejectIndex) break;
    const step = route.steps[i];
    // The console's first live publish is steps[1] (the played opening
    // consumes no seq — 1bfaa24 removed the synthetic 'opening' entry).
    const expectSeq = i;
    const prevMap = st === null ? String(played.state.map) : String(parseBank(st, 'previous step').mapId);
    assert.equal(prevMap, String(step.beforeMap), `step ${step.n}: must start at map ${step.beforeMap}`);
    const galleryFinal = isGalleryTerminal && i === route.steps.length - 1;
    if (galleryFinal) {
      const planAction = toPlanAction(step);
      const tag = await playRouteStepViaPlan(page, step, planAction);
      stamp(`rop2-ending${ending}-step${step.n}-${tag}`);
      st = await waitForRoutePlanStep(page, {
        expectSeq, expectWait: String(step.bank.wait ?? 'idle'),
        describe: `ending ${ending} step ${step.n} drained to ${step.bank.wait ?? 'idle'}`,
      });
    } else {
      const tag = await playRouteStep(page, step);
      stamp(`rop2-ending${ending}-step${step.n}-${tag}`);
      st = await waitForRouteStep(page, {
        expectSeq, expectWait: String(step.bank.wait ?? 'idle'),
        describe: `ending ${ending} step ${step.n} drained to ${step.bank.wait ?? 'idle'}`,
      });
    }
    assert.deepEqual(normalizeBankForOracle(parseBank(st, `step ${step.n}`), step.bank), step.bank, `ending ${ending}: step ${step.n} bank oracle`);
    assertEffectsHaveNoTextMissing(ending, step.n, st.effects);
    if (step.action.waitTimer === 'expire') {
      // NATIVE CONSEQUENCE of the honest clock expiry, asserted against the
      // live page session: the VM fired its own timerExpiry effect and the
      // run bank carries event bit 44. The expiry tail itself (bit 44 +
      // TimerOff + the trigger-255 chunk-13 dispatch) runs INSIDE
      // GameFrame_drawTimer / _fireRoP2TimerExpiry off the pack constants —
      // the step's frozen expiry proof must name exactly those constants,
      // and the chunk-13 dispatch's consequence (the op15 gameover effect
      // reaching the gameover wait) must be live on the page.
      assert.ok(String(st.effects).split(',').map((x) => x.trim()).includes('timerExpiry'),
        `ending ${ending}: step ${step.n} waitTimer published no timerExpiry effect (${st.effects})`);
      assert.deepEqual(step.expiry, {
        chunk: ROP2_PACK.timer.expiryChunk,
        trigger: ROP2_PACK.timer.expiryTrigger,
        eventBit: ROP2_PACK.timer.expiryEventBit,
      }, `ending ${ending}: step ${step.n} expiry proof must name the pack constants the VM used (chunk ${ROP2_PACK.timer.expiryChunk} + trigger ${ROP2_PACK.timer.expiryTrigger} + bit ${ROP2_PACK.timer.expiryEventBit}, never a hand-dispatched pair)`);
      assert.ok(String(st.effects).split(',').map((x) => x.trim()).includes('gameover'),
        `ending ${ending}: step ${step.n} the dispatched expiry chunk must reach its gameover terminal (${st.effects})`);
      const ev44 = parseBank(st, `step ${step.n}`).events;
      assert.equal((ev44[44 >> 3] ?? 0) >> (44 & 7) & 1, 1,
        `ending ${ending}: step ${step.n} expiry must set event bit 44 (bank events ${JSON.stringify(ev44)})`);
    }
    mapsSeen.push(step.bank.mapId);
    if (step.bank.wait === 'gameover') break;
  }

  if (rejectIndex !== null) {
    // HONEST EXCLUSION: the audit's first rejected door verb is NEVER
    // dispatched. Everything before it ran as real console input with full
    // bank oracles; the ending itself is not reachable through the audited
    // input model, so it is excluded by name instead of claimed.
    assert.equal(st.terminalJson, 'none', `ending ${ending}: excluded route must stop before any terminal (${st.terminalJson})`);
    assert.deepEqual(parseBank(st, 'exclusion stop').profileEndings, [0, 0, 0, 0],
      `ending ${ending}: excluded route must leave the profile bank untouched`);
    const tag = audit.reject.tag;
    ctx.record({
      case: `fresh-chain-rop2-ending${ending}-native`,
      unreachable: tag,
      reject: audit.reject,
      note: tag === 'timer-facade'
        ? 'chunk 13 is the chapter timer EXPIRY dispatch (bit 44 + TimerOff + trigger 255 from GameFrame_drawTimer @0x457f4, never an OK-key); the honest TIME-GAMEOVER verb is the {waitTimer:\'expire\'} clock step (re-frozen routes use it), a door verb is the facade'
        : 'the route uses a {door:N} verb whose N is no door/zone/sprite hotspot of the current scene (inspect(N) dispatches the chunk directly — a facade, not play)',
    });
    stamp(`rop2-ending${ending}-excluded-${tag}`);
    await checkpointShot(ctx, `rop2-ending${ending}-excluded`);
    return {
      coverage: {
        maps: [...new Set(mapsSeen)],
        endings: [],
        inputLayer: 'console-verbs',
        features: ['rop2', 'game2', 'ending-conversion', `rop2-ending${ending}`,
          'model-consistency-only', `unreachable:${tag}`],
      },
      mapsSeen: [...new Set(mapsSeen)],
      // cases.mjs records terminal.kind/terminal.line on every plain case
      // result; an excluded route reports its named exclusion there.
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
        executedSteps: rejectIndex,
      }],
      nativeStart: false,
      phaseLog: { mode: 'plain-step-by-step-audited', steps: rejectIndex, totalMs: Date.now() - t0 },
      endingEvidence: [],
    };
  }

  const result = await assertRoP2EndingEvidence(ctx, {
    page, route, ending, st, mapsSeen, trace, stamp,
    phaseLog: { mode: 'plain-step-by-step', steps: route.steps.length - 1, totalMs: Date.now() - t0 },
  });
  return {
    ...result,
    nativeStart: false,
    coverage: { ...result.coverage, inputLayer: 'console-verbs', features: [...result.coverage.features, 'plain-cadence'] },
  };
}
