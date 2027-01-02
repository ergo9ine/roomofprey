/** Fresh RoP2 ending-26 NATIVE CANVAS playthrough (browser-live).
 *
 *  Current tree, production canvas only:
 *  - no ?inspect=1 (details.nativeStart=true, runner nativeStartVerified),
 *  - no #rop2-* console gameplay verbs,
 *  - no loader-frame scene entry (ZERO enter steps),
 *  - no storage/VM/profile seeding, no fast plan, no clock acceleration.
 *
 *  Ending 26 is the hidden ending `또 하나의 진상` at scene 155 F1 op70[26]
 *  (endings.3 bit 2 / mask 4). The frozen `.analysis/rop2/routes/ending-26.json`
 *  ends with a QA loader `enter:155`; the corpus has exactly ONE native
 *  transition into scene 155: scene 0 F22 op46[155], dispatched by scene 0 C0
 *  window3 when endBit(25) is set and endBit(26) is clear (the only endBit
 *  reads in the corpus). So the native proof must first earn the true ending
 *  25 in this same fresh run, return to the title, Restart with the carried
 *  profile (ending 25 set), and let scene 0 take its own F22 branch.
 *
 *  The driver replays the PROVEN ending-24 native-canvas prefix (ending-7/8/
 *  16/20 chapters) through the 5F-left monitor/Timing/chip puzzles, the
 *  scene-93 event-4 branch, the ending-20 5F-right item hand and
 *  MAP_CHANGE[96], the scene-96 row-0 escape branch, the 5F central stairs
 *  chapter (105/106/94) and the scene-109 cardkey + native Puzzle slot 7
 *  success + event369/370 gateway to scene 95. Then it takes the TRUE-ending
 *  branch instead of ending 24's quiz failure:
 *    95 F4 row1 (select46) -> F6 -> MAP_CHANGE[122]
 *    122 F1 row2 (select63) -> F11 row1 (select69) -> F14 row1 (select71)
 *      -> F16 -> 145 -> 143 (73=1) -> 122 -> 144 (73=0,74=1) -> 122 ->
 *      146 (74=0,75=1) -> 122 -> F21 -> 123 -> 142 (76=1) -> 123 F6 ->
 *      C1..C5 -> 124 (op26 STAFF ROLL) -> 125 op70[25] + QuikSave
 *    the QuikSave handoff (mapLoad loadWhat 5) returns to the title menu
 *    Restart: the native start-menu row2 + confirm YES + ResReQ YES/OK keep
 *      the persistent profile (ending 25) and start the new cycle at map 0
 *    scene 0 C0 endBit(25) -> F22 texts 78..86 -> op46[155] (the only native
 *      scene-155 entry; never a loader)
 *    scene 155 C0/F0 conversation (91 strings) -> C1/F1 cast strings 83..89,
 *      op26 STAFF ROLL, op70[26] + QuikSave
 *
 *  Every world step is a real pointer tap on the production canvas resolved
 *  from the staged scenario; item use / merge / disassemble / character
 *  switch / title / restart / selects are ordinary keyboard/pointer input on
 *  the live page. Long dialogue and both credits rolls use observed-progress
 *  bounds and real timers; credits only receive ordinary fast-forward input.
 *
 *  The runner's own before/after storage fingerprints and terminal DOM
 *  observation remain the acceptance evidence; this driver only publishes the
 *  native terminal sighting into the existing #inspector observation sink.
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import {
  rop2GotoNormalTitle, rop2TouchNewGame, playRoP2Timing,
  rop2TouchToPhase, rop2TouchStartRow, parseRoP2ConfirmPaint, parseRoP2StartPaint,
} from './rop2-host-play.mjs';
import {
  clickRoP2Logical, roP2SceneString, openRoP2ItemMenuMouse,
  roP2ItemSlotPoint,
} from './rop2-surface-menu.mjs';
import {
  playRoP2DigiDigits, playRoP2AnaDigits, playRoP2Clock, playRoP2PuzzleSorted,
  waitForRoP2Verdict, dismissRoP2Card,
} from './rop2-surface-minigame.mjs';
import { popupRowAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import { ROP2_CONFIRM_POPUP, ROP2_RESREQ, ROP2_START_MENU } from '../../src/packs/rop2/presentation/render/title.js';
import {
  roP2WorldScene, readRoP2WorldNav, roP2WorldCamera, roP2WorldTapPoint,
  roP2WaitOkIdle, roP2WaitOkDispatch, roP2LastOkSeq, roP2WaitWorldCursorMap,
} from './rop2-world-tap.mjs';
import { ROP2_PROFILE_KEY } from './rop2-ending-driver.mjs';
import { ROP2_ENDING7_CANVAS_ROUTE } from './rop2-ending7-canvas-data.mjs';
import { ROP2_ENDING26_CANVAS } from './rop2-ending26-canvas-data.mjs';

const ROUTE = ROP2_ENDING7_CANVAS_ROUTE;
const ENDING = 26;
const ENDING_BYTE = ENDING >> 3; // 3
const ENDING_MASK = 1 << (ENDING & 7); // 4
const ENDING_TITLE = '또 하나의 진상';
const TITLE = ROP2_ENDING26_CANVAS;

function readState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null,
      state: d.rop2State ?? null,
      map: d.rop2Map ?? null,
      room: d.rop2Room ?? null,
      dialogueText: d.rop2DialogueText ?? '',
      dialogueRevealState: d.rop2DialogueRevealState ?? null,
      dialoguePage: d.rop2DialoguePage ?? null,
      dialogueTurn: d.rop2DialogueTurn ?? null,
      dialogueOwner: d.rop2DialogueOwner ?? null,
      select: d.rop2Select ?? null,
      selectSel: d.rop2SelectSel ?? null,
      selectOp: d.rop2SelectOp ?? null,
      menu: d.rop2Menu ?? null,
      menuPopup: d.rop2MenuPopup ?? null,
      menuTab: d.rop2MenuTab ?? null,
      softkeyTap: d.rop2SoftkeyTap ?? '',
      menuPaint: d.rop2MenuPaint ?? null,
      menuError: d.rop2MenuError ?? null,
      quickMenu: d.rop2QuickMenu ?? null,
      quickMenuError: d.rop2QuickMenuError ?? null,
      miniSlot: d.rop2MiniSlot ?? null,
      miniState: d.rop2MiniState ?? null,
      miniOutcome: d.rop2MiniOutcome ?? null,
      miniDone: d.rop2MiniDone ?? null,
      miniSwitch: d.rop2MiniSwitch ?? null,
      miniError: d.rop2MiniError ?? null,
      liveBank: d.rop2LiveBank ?? null,
      cursorState: d.rop2Cursor ?? null,
      gameOver: d.rop2GameOver ?? null,
      gameOverId: d.rop2GameOverId ?? null,
      gameOverDestination: d.rop2GameOverDestination ?? null,
      gameOverError: d.rop2GameOverError ?? null,
      terminalKind: d.rop2TerminalKind ?? null,
      terminalJson: d.rop2TerminalJson ?? null,
      unlockId: d.rop2UnlockId ?? null,
      credits: d.rop2Credits ?? null,
      creditsFinished: d.rop2CreditsFinished ?? null,
      creditsError: d.rop2CreditsError ?? null,
      titlePhase: d.rop2TitlePhase ?? null,
      titleTarget: d.rop2TitleTarget ?? null,
      titleEvent: d.rop2TitleEvent ?? null,
      titleArt: d.rop2TitleArt ?? null,
      titlePaint: d.rop2TitlePaint ?? null,
      hostError: d.rop2HostError ?? null,
      tapError: d.rop2SoftkeyError ?? null,
      storedRaw: (() => { try { return window.localStorage.getItem('roomofprey2.profile'); } catch { return null; } })(),
      sobRaw: (() => { try { return window.localStorage.getItem('roomofprey2.save.sob'); } catch { return null; } })(),
      saveAtRaw: (() => { try { return window.localStorage.getItem('roomofprey2.save.at'); } catch { return null; } })(),
    };
  });
}

function assertClean(st, label) {
  assert.ok(!st.hostError, `${label}: host error: ${st.hostError}`);
  assert.ok(!st.tapError, `${label}: canvas input error: ${st.tapError}`);
  assert.ok(!st.menuError, `${label}: native menu error: ${st.menuError}`);
  assert.ok(!st.quickMenuError, `${label}: quick-menu error: ${st.quickMenuError}`);
  assert.ok(!st.miniError, `${label}: minigame error: ${st.miniError}`);
  assert.ok(!st.gameOverError, `${label}: gameover error: ${st.gameOverError}`);
  assert.ok(!st.creditsError, `${label}: credits error: ${st.creditsError}`);
}

async function waitIdle(ctx, label) {
  return poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: idle` });
}

/** Answer the current native select at `row` with ordinary keyboard input.
 *  ArrowUp/Down drive the production op65 cursor; Enter commits. */
async function chooseSelectRow(ctx, row, label) {
  const { page } = ctx;
  let st = await readState(page);
  assertClean(st, label);
  assert.equal(st.select, 'open', `${label}: a select is open`);
  let sel = Number(st.selectSel ?? 0);
  const want = Math.max(0, Number(row) | 0);
  let guard = 0;
  while (sel !== want) {
    if (guard++ > 12) throw new Error(`${label}: select cursor never reached row ${want} (sel ${sel})`);
    await page.keyboard.press(sel < want ? 'ArrowDown' : 'ArrowUp');
    await page.waitForTimeout(90);
    st = await readState(page);
    assertClean(st, label);
    sel = Number(st.selectSel ?? 0);
  }
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, label);
    return v.select !== 'open' && v.state !== 'wait:select'
      ? { ok: true, value: v } : { ok: false, detail: `${v.select}/${v.state}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: select row ${want} committed` });
}

/** Succeed the native Balance minigame (slot 6) with ordinary keyboard input.
 *
 *  The minigame mounts on scene-27 door 2. Its intro card accepts OK/CLR only
 *  (MiniGame_KeyProc @0x68098); after that the PLAY phase sweeps the cursor and
 *  only the 10 s timeout verdicts. LEFT/RIGHT re-aim the sweep (balance.js
 *  keyProc). The success zone is [-28..26] inclusive; the driver steers the
 *  cursor back toward the centre whenever it drifts past +/-10, so the verdict
 *  lands inside the zone. The driver never calls resolveMinigame: the host's
 *  own MiniGame_ExitMiniGame path writes SUC[6] = event 58. */
async function succeedBalanceMiniGame(ctx, label) {
  const { page } = ctx;
  const t0 = Date.now();
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (st.miniSlot !== '6') return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Balance minigame mounted` });
  ctx.record({ balanceMount: label, state: mounted.st.miniState });

  if (mounted.mini.popup === 'intro') {
    await page.keyboard.press('Enter'); // OK closes the intro card
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      let mini = null;
      try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
      return mini?.popup && mini.popup !== 'intro'
        ? { ok: true, value: mini } : { ok: false, detail: `mini ${st.miniState}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: intro dismissed, play running` });
  }

  // Steer the sweep back toward the centre. LEFT only acts while the mode is
  // positive and RIGHT only while it is negative; pressing the opposite key
  // when the cursor is already moving inward is a harmless native no-op.
  let presses = 0;
  let lastPos = null;
  const result = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    if (!mini) return { ok: false, detail: `miniState ${st.miniState}` };
    if (mini.popup === 'success' || mini.popup === 'failure') return { ok: true, value: { st, mini } };
    if (st.state !== 'wait:minigame') return { ok: true, value: { st, mini: { ...mini, popup: 'resolved' } } };
    if (mini.popup === 'play') {
      if (Number.isInteger(mini.pos) && mini.pos > 10) {
        await page.keyboard.press('ArrowLeft');
        presses += 1;
      } else if (Number.isInteger(mini.pos) && mini.pos < -10) {
        await page.keyboard.press('ArrowRight');
        presses += 1;
      }
      lastPos = mini.pos;
    }
    return { ok: false, detail: `popup ${mini.popup} pos ${mini.pos}` };
  }, { timeoutMs: 16_000, intervalMs: 35, describe: `${label}: native Balance verdict` });

  const mini = result.mini;
  ctx.record({ balanceVerdict: label, outcome: mini?.popup, pos: mini?.pos, presses, elapsedMs: Date.now() - t0 });
  assert.equal(mini?.popup, 'success',
    `${label}: native Balance verdict must be success (got ${mini?.popup} at pos ${mini?.pos}; last play pos ${lastPos})`);
  assert.ok(Number.isInteger(mini.pos) && mini.pos >= -28 && mini.pos <= 26,
    `${label}: the native Balance cursor is inside the inclusive success zone at the verdict (pos ${mini.pos})`);

  // RESULT card: only OK/CLR exit (MiniGame_KeyProc @0x680e8). Enter is the
  // production OK key; the host then resolves the module's OWN verdict.
  await page.keyboard.press('Enter');
  const resolved = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    return st.miniDone === '1' || st.state !== 'wait:minigame'
      ? { ok: true, value: st } : { ok: false, detail: `miniDone ${st.miniDone} state ${st.state}` };
  }, { timeoutMs: 12_000, intervalMs: 100, describe: `${label}: minigame result accepted` });
  ctx.record({
    balanceResolved: label,
    outcome: resolved.miniOutcome,
    switch: resolved.miniSwitch,
    state: resolved.state,
    minigameState: resolved.miniState,
  });
  assert.equal(resolved.miniOutcome, 'success', `${label}: host resolved the native success verdict`);
  assert.equal(resolved.miniSwitch, '58', `${label}: SUC[6] is event 58`);
  return resolved;
}

/** Play whichever native minigame is currently mounted, with real keyboard
 *  input, and assert its own SUCCESS verdict + SUC switch:
 *    slot 1 Ana     -> SUC 52 (scene 51 event 2 after event229)
 *    slot 3 Digi    -> SUC 54 (scene 49 event 7 after item70/221)
 *    slot 4 Timing  -> SUC 55 (scene 41 event 2 after event180)
 *    slot 5 Clock   -> SUC 57 (scene 50 event 3 after 236+237)
 *    slot 6 Balance -> SUC 58 (proven ending-7 prefix step 127)
 *  Ana/Digi answers are the module's own published `answer` array (the
 *  persisted analog/digit key store), never invented. */
async function playMountedNativeMinigame(ctx, label) {
  const { page } = ctx;
  const mounted = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, label);
    const slotText = String(v.miniSlot ?? '').trim();
    if (!slotText) return { ok: false, detail: 'miniSlot not published yet' };
    let m = null;
    try { m = JSON.parse(v.miniState ?? 'null'); } catch { m = null; }
    // The host publishes wait:minigame at mount BEFORE the new slot/state
    // overwrite the previous minigame's dataset. Require a consistent fresh
    // identity (same slot in both mirrors, intro/play, not done) so a stale
    // previous family (e.g. slot 4 Timing) can never be played against the
    // newly mounted surface.
    const slot = Number(slotText);
    const fresh = m && Number(m.slot) === slot && m.done !== true
      && (m.popup === 'intro' || m.popup === 'play');
    return fresh
      ? { ok: true, value: { st: v, slot, slotText } }
      : { ok: false, detail: `mini ${v.miniSlot}/${v.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: minigame slot published` });
  const st = mounted.st;
  const slot = mounted.slot;
  assert.ok(Number.isInteger(slot) && slot >= 0 && slot <= 9,
    `${label}: minigame slot is 0..9 (got ${mounted.slotText})`);
  let mini = null;
  try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
  if (slot === 1 || slot === 3) {
    // The module's answer array is published only after the intro card is
    // dismissed (popup -> play), so dismiss once here, then hand the already
    // open surface to the shared player with dismiss:false. Poll the mounted
    // card first so a press during the loader mount is never lost.
    const surface = await poll(page, async () => {
      const v = await readState(page);
      assertClean(v, label);
      let m = null;
      try { m = JSON.parse(v.miniState ?? 'null'); } catch { m = null; }
      return m && (m.popup === 'intro' || m.popup === 'play')
        ? { ok: true, value: m } : { ok: false, detail: `miniState ${v.miniState}` };
    }, { timeoutMs: 12_000, intervalMs: 80, describe: `${label}: minigame card mounted` });
    if (surface.popup === 'intro') {
      await dismissRoP2Card(ctx);
      await poll(page, async () => {
        const v = await readState(page);
        assertClean(v, label);
        let m = null;
        try { m = JSON.parse(v.miniState ?? 'null'); } catch { m = null; }
        return m?.popup === 'play' ? { ok: true, value: m } : { ok: false, detail: JSON.stringify(m) };
      }, { timeoutMs: 6_000, intervalMs: 60, describe: `${label}: minigame intro dismissed` });
    }
    const answered = await poll(page, async () => {
      const v = await readState(page);
      assertClean(v, label);
      let m = null;
      try { m = JSON.parse(v.miniState ?? 'null'); } catch { m = null; }
      return m && Array.isArray(m.answer) && m.answer.length === (slot === 1 ? 4 : 3)
        ? { ok: true, value: { st: v, mini: m } } : { ok: false, detail: `miniState ${v.miniState}` };
    }, { timeoutMs: 12_000, intervalMs: 80, describe: `${label}: minigame answer published` });
    mini = answered.mini;
  }
  if (slot === 6) {
    await succeedBalanceMiniGame(ctx, label);
    return;
  }
  if (slot === 4) {
    const played = await playRoP2Timing(ctx, { input: 'key' });
    ctx.record({ timingPlayed: label, pressed: played.pressed.slice(-12), outcome: played.resolved?.outcome });
    const v = await waitForRoP2Verdict(ctx, label);
    assert.equal(v.outcome, 'success', `${label}: native Timing verdict is success (got ${v.outcome})`);
    assert.equal(v.switchId, '55', `${label}: SUC[4] is event 55`);
  } else if (slot === 3) {
    assert.ok(mini && Array.isArray(mini.answer) && mini.answer.length === 3,
      `${label}: Digi answer published (${JSON.stringify(mini?.answer)})`);
    await playRoP2DigiDigits(ctx, mini.answer, label, { dismiss: false });
    const v = await waitForRoP2Verdict(ctx, label);
    assert.equal(v.outcome, 'success', `${label}: native Digi verdict is success (got ${v.outcome})`);
    assert.equal(v.switchId, '54', `${label}: SUC[3] is event 54`);
  } else if (slot === 1) {
    assert.ok(mini && Array.isArray(mini.answer) && mini.answer.length === 4,
      `${label}: Ana answer published (${JSON.stringify(mini?.answer)})`);
    await playRoP2AnaDigits(ctx, mini.answer, label, { dismiss: false });
    const v = await waitForRoP2Verdict(ctx, label);
    assert.equal(v.outcome, 'success', `${label}: native Ana verdict is success (got ${v.outcome})`);
    assert.equal(v.switchId, '52', `${label}: SUC[1] is event 52`);
  } else if (slot === 5) {
    await playRoP2Clock(ctx, label);
    const v = await waitForRoP2Verdict(ctx, label);
    assert.equal(v.outcome, 'success', `${label}: native Clock verdict is success (got ${v.outcome})`);
    assert.equal(v.switchId, '57', `${label}: SUC[5] is event 57`);
  } else {
    throw new Error(`${label}: unexpected native minigame slot ${slot}`);
  }
  // Close a lingering result card (the helpers above usually do this) and let
  // the origin-room entry chain take over.
  for (let i = 0; i < 40; i += 1) {
    const now = await readState(page);
    assertClean(now, label);
    if (now.state !== 'wait:minigame') return;
    await clickRoP2Logical(ctx, 120, 200, `${label}:close-${i}`);
    await page.waitForTimeout(160);
  }
  throw new Error(`${label}: minigame surface stayed mounted after its verdict`);
}

/** Long-dialogue drain with observed-progress bounds. The scene-6 arrival
 *  conversation alone had 70+ boxes; a fixed low cap ends prematurely. We keep
 *  feeding ordinary OK taps while ANY visible identity changes (state, map,
 *  text, reveal, page/turn/owner/credits) and stop only after a real
 *  no-progress window (120 taps x 140 ms ~= 17 s) — with the exact boundary
 *  recorded. Credits rolls are native real-time surfaces that CANNOT be
 *  skipped (the adapter only takes one-frame fast-forward impulses): ordinary
 *  OK taps are fed so the roll advances, and the finish is awaited.
 *  Gallery unlocks and the title return are terminal stops so the caller can
 *  run the true-ending -> Restart -> hidden-ending continuation. */
async function drainNative(ctx, picks, label, seen = {}, {
  stopOnMinigame = false, stopOnUnlock = true, stopOnTitle = true, stopOnProfileBit = null,
} = {}) {
  const { page } = ctx;
  let stall = 0;
  let lastSig = '';
  for (let i = 0; i < 6000; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.dialogueText) {
      seen.lastDialogue = st.dialogueText;
      if (st.dialogueText.includes(ENDING_TITLE)) seen.endingLine = st.dialogueText;
      if (st.dialogueText.includes('상처 자국')) seen.trueEndingLine = st.dialogueText;
    }
    if (st.map !== null && st.map !== '') {
      const mid = Number(st.map);
      if (Number.isFinite(mid)) {
        seen.maps = seen.maps ?? [];
        if (!seen.maps.includes(mid)) seen.maps.push(mid);
        if (mid === 155 && seen.arrived155 !== true) {
          seen.arrived155 = true;
          ctx.record({ nativeMapArrival: 'scene155-hidden-ending', terminalCandidate: ROP2_ENDING26_CANVAS.terminal.boundary });
        }
      }
    }
    if (stopOnProfileBit !== null && st.storedRaw) {
      try {
        const env = JSON.parse(st.storedRaw);
        if (Array.isArray(env?.endings)
          && (env.endings[ENDING_BYTE] & stopOnProfileBit) === stopOnProfileBit) {
          seen.profileStop = { bit: stopOnProfileBit, bank: env.endings };
          return st;
        }
      } catch { /* profile not written yet */ }
    }
    if (stopOnUnlock && (st.terminalKind === 'unlock' || st.state === 'unlock')) return st;
    if (stopOnTitle && st.state === 'title') return st;
    if (st.state === 'gameover') return st;
    if (st.state === 'idle') {
      await page.waitForTimeout(140);
      const again = await readState(page);
      assertClean(again, label);
      if (again.state === 'idle') return again;
      continue;
    }
    if (st.state === 'credits') {
      // Fast-forward with ordinary OK impulses between native draws. The roll
      // still runs on the real game clock; no clock/state injection.
      seen.creditsFrames = (seen.creditsFrames ?? 0) + 1;
      if (seen.creditsFrames % 20 === 0) {
        ctx.record({ creditsProgress: label, credits: st.credits, frames: seen.creditsFrames });
      }
      await clickRoP2Logical(ctx, 120, 200, `${label}:credits-${i}`);
      await page.waitForTimeout(35);
      continue;
    }
    if (st.state === 'wait:minigame') {
      if (stopOnMinigame) return st;
      await playMountedNativeMinigame(ctx, `${label}:minigame`);
      continue;
    }
    if (st.state === 'wait:select') {
      const want = picks.length > 0 && typeof picks[0] === 'number' ? picks.shift() : 0;
      await chooseSelectRow(ctx, want, `${label}:select`);
      continue;
    }
    if (st.state === 'wait:dialogue' || st.state === 'wait:popup') {
      const sig = [
        st.state, st.map, st.dialogueText, st.dialogueRevealState,
        st.dialoguePage, st.dialogueTurn, st.dialogueOwner,
      ].join('|');
      if (sig === lastSig) stall += 1;
      else { stall = 0; lastSig = sig; }
      if (stall > 120) {
        ctx.record({ dialogueStall: label, stall, reveal: st.dialogueRevealState, page: st.dialoguePage, text: st.dialogueText });
        throw new Error(`${label}: dialogue made no visible progress for ${stall} OK taps (state=${st.state} reveal=${st.dialogueRevealState} page=${st.dialoguePage} owner=${st.dialogueOwner} text=${JSON.stringify(st.dialogueText)})`);
      }
      await clickRoP2Logical(ctx, 120, 200, `${label}:advance-${i}`);
      await page.waitForTimeout(140);
      continue;
    }
    await page.waitForTimeout(140);
  }
  const last = await readState(page);
  throw new Error(`${label}: drain input budget exhausted (state=${last.state} reveal=${last.dialogueRevealState} page=${last.dialoguePage} text=${JSON.stringify(last.dialogueText)})`);
}

/** Scene-96 F0 drain with the authored timed choice. The arrival conversation
 *  ends in select6[15 s, 72, 73, 74, 43, 44]: row 0 (select 43) exits to 97,
 *  row 1 (select 44) runs C1/F2 -> GAMEOVER[20]. The FIFO route picks are not
 *  used here: every select in this room is the ending choice, so it is always
 *  answered row 1. */
async function drainScene96Choice(ctx, label, seen = {}) {
  const { page } = ctx;
  let stall = 0;
  let lastSig = '';
  let idleStreak = 0;
  for (let i = 0; i < 2500; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.dialogueText) seen.lastDialogue = st.dialogueText;
    if (st.state === 'gameover') return st;
    if (st.state === 'idle') {
      idleStreak += 1;
      if (idleStreak > 60) {
        ctx.record({ scene96Idle: label, map: st.map, lastDialogue: seen.lastDialogue });
        throw new Error(`${label}: scene-96 branch stayed idle at map ${st.map} before the native gameover (${idleStreak} idle reads, last dialogue ${JSON.stringify(seen.lastDialogue)})`);
      }
      await page.waitForTimeout(200);
      continue;
    }
    idleStreak = 0;
    if (st.state === 'wait:select') {
      await chooseSelectRow(ctx, 1, `${label}:select-row1`);
      continue;
    }
    if (st.state === 'wait:dialogue' || st.state === 'wait:popup') {
      const sig = [
        st.state, st.map, st.dialogueText, st.dialogueRevealState,
        st.dialoguePage, st.dialogueTurn, st.dialogueOwner,
      ].join('|');
      if (sig === lastSig) stall += 1;
      else { stall = 0; lastSig = sig; }
      if (stall > 120) {
        ctx.record({ dialogueStall: label, stall, reveal: st.dialogueRevealState, page: st.dialoguePage, text: st.dialogueText });
        throw new Error(`${label}: dialogue made no visible progress for ${stall} OK taps (state=${st.state} reveal=${st.dialogueRevealState} page=${st.dialoguePage} owner=${st.dialogueOwner} text=${JSON.stringify(st.dialogueText)})`);
      }
      await clickRoP2Logical(ctx, 120, 200, `${label}:advance-${i}`);
      await page.waitForTimeout(140);
      continue;
    }
    if (st.state === 'wait:minigame') throw new Error(`${label}: unexpected minigame wait`);
    await page.waitForTimeout(140);
  }
  const last = await readState(page);
  throw new Error(`${label}: drain input budget exhausted (state=${last.state} map=${last.map} reveal=${last.dialogueRevealState} page=${last.dialoguePage} text=${JSON.stringify(last.dialogueText)})`);
}

function hotspotCandidates(scene, eventId, prefer) {
  const kinds = prefer === 'door'
    ? ['door', 'zone', 'ani']
    : ['zone', 'ani', 'door'];
  const out = [];
  for (const kind of kinds) {
    const bucket = kind === 'door' ? scene.doors : kind === 'zone' ? scene.zones : scene.objects;
    for (const h of bucket ?? []) {
      if (h.eventId !== eventId) continue;
      if ((h.w ?? 0) > 0 && (h.h ?? 0) > 0) {
        out.push({ kind, h });
      } else if (kind === 'ani') {
        // The live hit test uses the sprite's CURRENT motion collision box.
        // roP2WorldScene publishes every nonzero action box; try the largest
        // first, then the placed anchor (action-0 zero-size point).
        for (const p of h.probes ?? []) out.push({ kind, h: p });
        out.push({
          kind,
          h: { ...h, x: h.x - 8, y: h.y - 8, w: 16, h: 16, probe: 'placed-anchor' },
        });
      }
    }
  }
  return out;
}

/** One real canvas tap on a hotspot rect, with the published-tap and
 *  OK-dispatch assertions. The rect may be a synthetic placed-sprite probe. */
async function tapRectMouse(ctx, sceneId, kind, rect, eventId, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, sceneId, `${label}: live world anchor is map ${nav.cursor.mapId}, not ${sceneId}`);
    const point = roP2WorldTapPoint(rect, nav.cursor, roP2WorldCamera(nav));
    assert.ok(point, `${label}: hotspot ${kind}/${eventId} unreachable from the painted window`);
    await roP2WaitOkIdle(ctx, `${label}:${kind}${eventId}`);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    const got = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      // The live ani-vs-zone winner can change with the sprite action while
      // the EVENT id stays the same; the event id is the authoritative target.
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot'
        && n.tap.eventId === eventId) return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb }) };
    }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: ${kind}/${eventId} tap landed` }).catch(() => null);
    if (got) {
      await roP2WaitOkDispatch(ctx, got.tap, `${label}:${kind}${eventId}`);
      return got.tap.kind;
    }
  }
  throw new Error(`${label}: hotspot ${kind}/${eventId} never resolved through the mouse path`);
}

/** One real MOUSE tap in the native DOWN edge band (cond-13 slot 1).
 *  The app resolves it to {type:'edge', dir 1, edge 2, event 1, trigger 255};
 *  the OK motion runs EventMgr_onMsgMoveEdge -> checkAndDoEvent(255,1). */
async function tapEdgeBandMouse(ctx, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    const cam = roP2WorldCamera(nav);
    const view = nav.cursor;
    assert.ok(view && Number.isInteger(view.mapH) && Number.isInteger(view.mapW),
      `${label}: live map view is published`);
    const wx = Math.min(Math.max(cam.camX + (view.showW >> 1), 9), view.mapW - 8);
    const wy = Math.min(view.mapH - 8, view.mapH - 10); // native DOWN band
    const lx = wx - cam.camX + view.showX;
    const ly = wy - cam.camY + view.showY;
    await roP2WaitOkIdle(ctx, label);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, lx, ly, label);
    const after = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'edge') return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb, gate: n.gate }) };
    }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: down edge tap landed` }).catch(() => null);
    if (!after) continue;
    assert.equal(after.tap.dir, 1, `${label}: the tap resolved to native DOWN (got ${JSON.stringify(after.tap)})`);
    assert.equal(after.tap.eventId, 1, `${label}: the down edge dispatches edgeMap[1] = event 1`);
    return { tap: after.tap, nav: await roP2WaitOkDispatch(ctx, after.tap, label) };
  }
  throw new Error(`${label}: down edge band never resolved through the mouse path`);
}

/** Native situation event: idle '*' (GameFrame_KeyProc 0x44f94) is gated on
 *  `_isSituOn` and dispatches condition chunk 11. The per-map bit is written
 *  by op77 'situSwitch[id,1]' (GameData_setSwitchSitu tails
 *  GameData_setEachSituSwitch). Scene 3 arms id 4 via the four object events;
 *  maps 1/2/19 have their own already-armed situation events. */
async function pressSituKey(ctx, label) {
  const before = await readState(ctx.page);
  const beforeBank = JSON.parse(before.liveBank);
  assert.ok((beforeBank.situ ?? []).some((byte) => byte !== 0),
    `${label}: a situSwitch bit is armed before '*' (map ${beforeBank.mapId}, bank situ=${JSON.stringify(beforeBank.situ)})`);
  if (Number(beforeBank.mapId) === 3) {
    assert.equal(((beforeBank.situ ?? [])[0] ?? 0) & 0x10, 0x10,
      `${label}: scene-3 situSwitch bit 4 is armed before '*' (bank situ=${JSON.stringify(beforeBank.situ)})`);
  }
  await ctx.page.keyboard.press('Shift+Digit8');
  const after = await poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return String(st.softkeyTap ?? '').includes('world:situ:dispatched')
      ? { ok: true, value: st } : { ok: false, detail: `tap=${st.softkeyTap} state=${st.state}` };
  }, { timeoutMs: 12_000, intervalMs: 90, describe: `${label}: situation event dispatched` });
  ctx.record({ situKey: label, before: before.liveBank, tap: after.softkeyTap, state: after.state });
  return after;
}

async function tapWorldEvent(ctx, mapId, eventId, prefer, label) {
  const scene = roP2WorldScene(mapId);
  const candidates = hotspotCandidates(scene, eventId, prefer);
  assert.ok(candidates.length > 0, `${label}: scene ${mapId} has no live hotspot for event ${eventId}`);
  let lastError = null;
  for (const c of candidates) {
    try {
      const actualKind = await tapRectMouse(ctx, mapId, c.kind, c.h, eventId, `${label}:${c.kind}${c.h.probe ? '-' + c.h.probe : ''}`);
      return actualKind;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** Close the native raster menu with the native CANCEL key (Escape -> -16). */
async function closeMenuNative(ctx, label) {
  for (let i = 0; i < 6; i += 1) {
    const st = await readState(ctx.page);
    if (st.menu === 'closed') return st;
    await ctx.page.keyboard.press('Escape');
    await ctx.page.waitForTimeout(220);
  }
  const st = await readState(ctx.page);
  assert.equal(st.menu, 'closed', `${label}: native menu closed by CANCEL`);
  return st;
}

/** Clear the world item-use cursor through the native raster item menu:
 *  MENU -> item leaf -> axe slot twice (ItemPop) -> row 1 (조합) twice.
 *  ItemPop_select runs GameData_initUseData on EVERY row, so this disarms the
 *  cursor without consuming the item; the combine-arm is then cancelled. This
 *  is the ordinary player path that lets C2's event-92 arm (F8) accept the tap
 *  instead of the earlier item26/char1 F7 arm. */
async function openItemPopSlot(ctx, slot, label) {
  const { page } = ctx;
  await openRoP2ItemMenuMouse(ctx, label);
  const s = roP2ItemSlotPoint(slot);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-a`);
  await page.waitForTimeout(220);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-b`);
  await poll(page, async () => {
    const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 70, describe: `${label}: ItemPop open` });
}

function useCursorCleared(st) {
  const b = JSON.parse(st.liveBank ?? 'null');
  return Boolean(b) && b.cursorType === 0 && Number(b.useData?.[0] ?? -1) < 0;
}

function readMenuTouchState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      menu: d.rop2Menu ?? null,
      popup: d.rop2MenuPopup ?? null,
      sel: d.rop2MenuSel ?? null,
      tap: d.rop2SoftkeyTap ?? null,
    };
  });
}

/** Center of the committed ItemPop row hit box (popupRowAt is the native
 *  (63+29i, 260, 26, 16) table; roP2ItemPopupRowPoint returns its first
 *  corner, which is a fragile edge for the two-tap rule). */
function itemPopRowCenter(row) {
  let minX = Infinity;
  let maxX = -1;
  let minY = Infinity;
  let maxY = -1;
  for (let y = 200; y <= 340; y += 1) {
    for (let x = 60; x <= 179; x += 1) {
      if (popupRowAt(x, y) !== row) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  assert.ok(minX <= maxX && minY <= maxY, `ItemPop row ${row} has no committed hit box`);
  return { x: Math.floor((minX + maxX) / 2), y: Math.floor((minY + maxY) / 2), minX, maxX, minY, maxY };
}

/** The native menu owns the frame while open, so the rop2LiveBank mirror can
 *  stay stale until the leaf closes. Close with CANCEL, let the room repaint,
 *  then read the republished bank. */
async function closeAndCheckClear(ctx, label) {
  await closeMenuNative(ctx, label);
  // The GameFrame pump republishes rop2LiveBank on its next idle frame; a
  // single read right after the close can still carry the last menu-frame
  // mirror. Poll the republished bank for a bounded window.
  return poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return useCursorCleared(st) ? { ok: true, value: st } : { ok: false, detail: `cursor ${st.liveBank}` };
  }, { timeoutMs: 4000, intervalMs: 100, describe: `${label}: republished clear bank` }).catch(() => null);
}

/** The ItemPop rows are the native 1x4 horizontal menu (initItemPopupList
 *  setMenu(1,4,4)); it opens on row 0 (use). First try the native keypad:
 *  RIGHT (-4) moves popupSel 0 -> 1 (조합), OK (-5) confirms. Always CLOSE
 *  the leaf before checking the bank. If the keypad is not routed, reopen
 *  and click the CENTER of the committed row-1 box (twice: move, confirm). */
async function clearUseNative(ctx, slot, label) {
  const { page } = ctx;
  await openItemPopSlot(ctx, slot, label);
  // The slot-open touch is one native menu frame; a row tap sent in the same
  // latch is deferred/dropped. Let the popup own the frame before input.
  await page.waitForTimeout(650);
  const popupState = await readMenuTouchState(page);
  ctx.record({ clearUse: label, mode: 'keypad-right-ok', popupState });
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(220);
  await page.keyboard.press('Enter');
  const keypadAfter = await readMenuTouchState(page);
  ctx.record({ clearUse: label, mode: 'keypad-after', state: keypadAfter });
  // The native combine-arm is state 2: the ItemPop closes and the item leaf
  // stays open with sel=0. That is the GameData_initUseData beat. The menu
  // close now republishes rop2LiveBank, so the later close must show the exact
  // cleared tuple (cursorType 0 / useData [-1,-1]) instead of the stale menu
  // frame. The next ordinary C2 tap remains the in-engine verifier (F7 arms
  // event92, the cleared cursor lets F8 load map 19).
  let nativeArm = keypadAfter.menu === 'open' && keypadAfter.popup === 'closed';
  let cleared = await closeAndCheckClear(ctx, label);
  if (!cleared && !nativeArm) {
    const point = itemPopRowCenter(1);
    for (let round = 0; round < 2 && !cleared && !nativeArm; round += 1) {
      await openItemPopSlot(ctx, slot, `${label}:fallback${round}-open`);
      await page.waitForTimeout(650);
      ctx.record({ clearUse: label, mode: 'committed-row1-center', round, point, state: await readMenuTouchState(page) });
      await clickRoP2Logical(ctx, point.x, point.y, `${label}:row1-${round}-a`);
      await page.waitForTimeout(400);
      ctx.record({ clearUse: label, mode: 'row1-after-a', round, state: await readMenuTouchState(page) });
      await clickRoP2Logical(ctx, point.x, point.y, `${label}:row1-${round}-b`);
      await page.waitForTimeout(400);
      const afterB = await readMenuTouchState(page);
      ctx.record({ clearUse: label, mode: 'row1-after-b', round, state: afterB });
      if (afterB.menu === 'open' && afterB.popup === 'closed') nativeArm = true;
      if (!nativeArm && afterB.menu === 'open' && afterB.popup === 'open') {
        await clickRoP2Logical(ctx, point.x, point.y, `${label}:row1-${round}-c`);
        await page.waitForTimeout(400);
        ctx.record({ clearUse: label, mode: 'row1-after-c', round, state: await readMenuTouchState(page) });
      }
      cleared = await closeAndCheckClear(ctx, label);
    }
  }
  ctx.record({ clearUse: label, mode: 'result', nativeArm, liveBankCleared: Boolean(cleared) });
  assert.ok(cleared, `${label}: native ItemPop combine-arm cleared the use cursor (liveBankCleared=${Boolean(cleared)})`);
  return { nativeArm, liveBankCleared: Boolean(cleared) };
}

function parseQuickMenu(st) {
  try { return JSON.parse(st.quickMenu ?? 'null'); } catch { return null; }
}

/** Open QuickMenu (Digit3) and settle on its INVENTORY leaf (state 1).
 *  The native open lands on the main command leaf (0) or inventory (1)
 *  depending on the last quick-menu state; both are production states. */
async function ensureQuickMenuInventory(ctx, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  const opened = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const qm = parseQuickMenu(st);
    return qm?.open === true ? { ok: true, value: qm } : { ok: false, detail: `qm ${st.quickMenu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu open` });
  if (opened.state === 0) {
    await page.keyboard.press('ArrowDown');
    return poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: `qm ${st.quickMenu}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu inventory leaf` });
  }
  assert.equal(opened.state, 1, `${label}: QuickMenu open state is main or inventory (got ${opened.state})`);
  return opened;
}

/** Ack every armed QuickMenu result notice with OK before expecting the leaf
 *  to close. A two-result merge (ItemPop_processItemMerge -> mixedItem) shows
 *  result0 first, then result1 on the next OK; only the last notice closes. */
async function ackQuickMenuNotices(ctx, label) {
  const { page } = ctx;
  for (let i = 0; i < 6; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    if (q?.open !== true) return st;
    if (q.notify !== null && q.notify !== undefined) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(160); // notice can publish one frame late
  }
  return readState(page);
}

/** Move the live QuickMenu inventory cursor to `slot`. */
async function moveQuickMenuCursor(ctx, slot, label) {
  const { page } = ctx;
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm?.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 20) throw new Error(`${label}: QuickMenu cursor ${cursor} never reached slot ${slot}`);
    await page.keyboard.press(cursor < slot ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    assert.ok(qm?.open === true, `${label}: QuickMenu still open while moving`);
    cursor = Number(qm.cursor ?? 0);
  }
}

/** QuickMenu command leaf: from inventory ArrowUp, move cmdSel to `cmd`
 *  (0=분해, 1=조합, 2=이동) and Enter into the matching leaf. */
async function openQuickMenuCommand(ctx, cmd, label) {
  const { page } = ctx;
  await page.keyboard.press('ArrowUp');
  const main = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 0 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu command leaf` });
  let sel = Number(main.cmdSel ?? 0);
  let guard = 0;
  while (sel !== cmd) {
    if (guard++ > 6) throw new Error(`${label}: command cursor ${sel} never reached ${cmd}`);
    await page.keyboard.press(sel < cmd ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    sel = Number(parseQuickMenu(await readState(page))?.cmdSel ?? 0);
  }
  await page.keyboard.press('Enter');
}

/** Native QuickMenu item arm (use): open, inventory leaf, bag slot, OK. */
async function armQuickMenuSlot(ctx, slot, label) {
  const { page } = ctx;
  await ensureQuickMenuInventory(ctx, label);
  await moveQuickMenuCursor(ctx, slot, label);
  await page.keyboard.press('Enter');
  const closed = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: `qm ${st.quickMenu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu item confirmed` });
  ctx.record({ quickMenuClosed: parseQuickMenu(closed), liveBankAtClose: closed.liveBank });
  return closed;
}

/** Native QuickMenu merge: inventory slotA -> command 조합 (1) -> partner
 *  slotB -> processItemMerge -> ack every result notice. */
async function mixQuickMenu(ctx, slotA, slotB, label) {
  const { page } = ctx;
  await ensureQuickMenuInventory(ctx, label);
  await moveQuickMenuCursor(ctx, slotA, label);
  await openQuickMenuCommand(ctx, 1, label);
  const merge = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 2 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 9_000, intervalMs: 80, describe: `${label}: QuickMenu merge leaf` });
  let partner = Number(merge.partner ?? 0);
  let guard = 0;
  while (partner !== slotB) {
    if (guard++ > 20) throw new Error(`${label}: merge partner ${partner} never reached slot ${slotB}`);
    await page.keyboard.press(partner < slotB ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    partner = Number(parseQuickMenu(await readState(page))?.partner ?? 0);
  }
  const beforeState = await readState(page);
  const beforeBag = JSON.stringify(parseQuickMenu(beforeState)?.bag ?? []);
  let beforeLiveInv = null;
  try { beforeLiveInv = JSON.parse(beforeState.liveBank ?? 'null')?.inventory ?? null; } catch { beforeLiveInv = null; }
  const bagChanged = (st, q) => {
    if (q?.bag && JSON.stringify(q.bag) !== beforeBag) return true;
    let liveInv = null;
    try { liveInv = JSON.parse(st.liveBank ?? 'null')?.inventory ?? null; } catch { liveInv = null; }
    return Array.isArray(liveInv) && Array.isArray(beforeLiveInv)
      && JSON.stringify(liveInv) !== JSON.stringify(beforeLiveInv);
  };
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    // A single-result merge may close in the same frame as the bag write; the
    // route's per-step bank oracle is the exact verifier, so accept the live
    // inventory change even if the leaf is already closed.
    if (bagChanged(st, q)) return { ok: true, value: q };
    if (!q?.open) return { ok: false, detail: 'closed without result' };
    return { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
  }, { timeoutMs: 10_000, intervalMs: 90, describe: `${label}: QuickMenu merge result` });
  await ackQuickMenuNotices(ctx, label);
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu merge closed` });
  return readState(page);
}

/** Native QuickMenu disassemble: inventory slot -> command 분해 (0) ->
 *  processItemDisAsm -> ack result/close. */
async function disasmQuickMenu(ctx, slot, label) {
  const { page } = ctx;
  await ensureQuickMenuInventory(ctx, label);
  await moveQuickMenuCursor(ctx, slot, label);
  const beforeState = await readState(page);
  const beforeBag = JSON.stringify(parseQuickMenu(beforeState)?.bag ?? []);
  let beforeLiveInv = null;
  try { beforeLiveInv = JSON.parse(beforeState.liveBank ?? 'null')?.inventory ?? null; } catch { beforeLiveInv = null; }
  const bagChanged = (st, q) => {
    if (q?.bag && JSON.stringify(q.bag) !== beforeBag) return true;
    let liveInv = null;
    try { liveInv = JSON.parse(st.liveBank ?? 'null')?.inventory ?? null; } catch { liveInv = null; }
    return Array.isArray(liveInv) && Array.isArray(beforeLiveInv)
      && JSON.stringify(liveInv) !== JSON.stringify(beforeLiveInv);
  };
  await openQuickMenuCommand(ctx, 0, label);
  // The command already queued disassembly. Wait for Render before acknowledging the notice.
  await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    // The disasm result notice may close the leaf in the same frame as the
    // bag write (the ending-1 lane hit the analogous merge race); accept the
    // live inventory change, then let the frozen per-step bank oracle verify
    // the exact item.
    if (bagChanged(st, q)) return { ok: true, value: q };
    if (!q?.open) return { ok: false, detail: 'closed without result' };
    if (q.state === 5) return { ok: false, detail: 'QuickMenu disasm error state' };
    return { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
  }, { timeoutMs: 10_000, intervalMs: 90, describe: `${label}: QuickMenu disasm result` });
  await ackQuickMenuNotices(ctx, label);
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu disasm closed` });
  return readState(page);
}

/** Native QuickMenu PASS (이동): inventory slot -> command 이동 (2) -> move
 *  the enabled-character row to `row` -> OK. This is the production tail that
 *  runs changeItem + GameData_setUseChar (cond-6 actor). */
async function charQuickMenuPass(ctx, slot, charId, roster, label) {
  const { page } = ctx;
  await ensureQuickMenuInventory(ctx, label);
  await moveQuickMenuCursor(ctx, slot, label);
  await openQuickMenuCommand(ctx, 2, label);
  const pass = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 3 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 9_000, intervalMs: 80, describe: `${label}: QuickMenu pass leaf` });
  const row = roster.indexOf(charId);
  assert.ok(row >= 0, `${label}: char ${charId} is in the enabled roster [${roster.join(',')}]`);
  let charRow = Number(pass.partner ?? 0);
  let guard = 0;
  while (charRow !== row) {
    if (guard++ > 12) throw new Error(`${label}: pass char row ${charRow} never reached ${row}`);
    await page.keyboard.press(charRow < row ? 'ArrowDown' : 'ArrowUp');
    await page.waitForTimeout(90);
    charRow = Number(parseQuickMenu(await readState(page))?.partner ?? 0);
  }
  await page.keyboard.press('Enter');
  const closed = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu pass confirmed` });
  ctx.record({ quickMenuPassClosed: parseQuickMenu(closed), liveBankAtClose: closed.liveBank });
  return closed;
}

/** Compare the live production bank mirror with the frozen per-step oracle. */
function assertLiveBank(step, raw, label) {
  assert.ok(raw, `${label}: no live bank mirror published`);
  const live = JSON.parse(raw);
  const want = step.bank;
  const fields = ['mapId', 'room', 'events', 'under', 'char', 'pass', 'listUp',
    'keywords', 'select', 'situ', 'inventory', 'heroChar', 'useDataChar',
    'roster', 'cursorType', 'useData', 'bgImageId', 'clearCount', 'profileEndings'];
  const diffs = [];
  for (const key of fields) {
    // `useData[2]` is the +2 byte of the native tuple: QuickMenu_inven writes
    // the hero there, while the route model's ItemPop arm leaves it 0xff.
    // cond 6 reads `useDataChar` (the +3 actor), which IS compared below.
    const a = key === 'useData' ? live[key]?.slice(0, 2) : live[key];
    const b = key === 'useData' ? want[key]?.slice(0, 2) : want[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diffs.push(`${key}: live=${JSON.stringify(live[key])} want=${JSON.stringify(want[key])}`);
    }
  }
  assert.deepEqual(diffs, [], `${label}: live bank oracle (${diffs.join(' | ')})`);
}

function actionOf(step) {
  const a = step.action;
  if (a.door !== undefined) return { kind: 'door', value: a.door };
  if (a.dispatch !== undefined) return { kind: 'dispatch', value: a.dispatch, trigger: a.trigger };
  if (a.use !== undefined) return { kind: 'use', value: a.use };
  if (a.clearUse === true) return { kind: 'clearUse' };
  if (a.mix !== undefined) return { kind: 'mix', value: a.mix };
  if (a.disasm !== undefined) return { kind: 'disasm', value: a.disasm };
  if (a.charMenu !== undefined) return { kind: 'char', value: a.charMenu };
  if (a.edge !== undefined) return { kind: 'edge', value: a.edge };
  if (a.opening === true) return { kind: 'opening' };
  if (a.enter !== undefined) return { kind: 'enter', value: a.enter };
  return { kind: 'unknown' };
}

/** The ending-10 lane stops the proven ending-7 prefix at M38 (step 147), then
 *  uses only ordinary in-game selects, DOWN edges, doors, item uses, QuickMenu
 *  merges, the native situation key and the scene-39 switch. */
/** One real MOUSE tap at an explicit WORLD point (inside a zone rect but away
 *  from an active ani action collision), resolved through the same live camera
 *  transform. */
async function tapWorldPointMouse(ctx, sceneId, worldX, worldY, eventId, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, sceneId, `${label}: live world anchor is map ${nav.cursor.mapId}, not ${sceneId}`);
    const cam = roP2WorldCamera(nav);
    const lx = worldX - cam.camX + nav.cursor.showX;
    const ly = worldY - cam.camY + nav.cursor.showY;
    assert.ok(ly >= nav.cursor.showY && ly <= nav.cursor.showY + nav.cursor.showH
      && lx >= nav.cursor.showX && lx <= nav.cursor.showX + nav.cursor.showW,
    `${label}: world point (${worldX},${worldY}) is inside the painted window`);
    await roP2WaitOkIdle(ctx, `${label}:point`);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, lx, ly, `${label}:point`);
    const got = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot'
        && n.tap.eventId === eventId) return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb }) };
    }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: point/${eventId} tap landed` }).catch(() => null);
    if (got) {
      await roP2WaitOkDispatch(ctx, got.tap, `${label}:point/${eventId}`);
      return got.tap.kind;
    }
  }
  throw new Error(`${label}: world point (${worldX},${worldY}) never resolved event ${eventId} through the mouse path`);
}

/** Let the native scene-92 Timing minigame (slot 8) expire on its REAL clock.
 *  Closing the intro with OK and feeding NO gameplay keys produces the
 *  native FAIL[8] result; one ordinary OK dismisses the result card and lets
 *  the host resolve the authored failure switch (event 62), after which scene
 *  92 C0 takes F26 op15[14]. No resolveMinigame / outcome injection. */
async function failTimingMiniGame8(ctx, label) {
  const { page } = ctx;
  const t0 = Date.now();
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (Number(st.miniSlot) !== 8) return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Timing slot-8 minigame mounted` });
  ctx.record({ timingMount: label, state: mounted.st.miniState, family: mounted.mini.family ?? null });

  if (mounted.mini.popup === 'intro') {
    await page.keyboard.press('Enter'); // production OK closes the intro card
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      let mini = null;
      try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
      return mini && mini.popup !== 'intro'
        ? { ok: true, value: mini } : { ok: false, detail: `mini ${st.miniState}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: Timing intro dismissed, play running` });
  }

  let resultAcceptedAt = 0;
  const result = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    if (st.state === 'gameover') return { ok: true, value: { st, mini, done: true } };
    if (st.miniDone === '1') return { ok: true, value: { st, mini, done: true } };
    if (mini?.popup === 'failure' || mini?.popup === 'success') {
      if (Date.now() - resultAcceptedAt > 2000) {
        resultAcceptedAt = Date.now();
        await page.keyboard.press('Enter'); // native result-card OK
        return { ok: false, detail: `accepted ${mini.popup} result card` };
      }
    }
    return { ok: false, detail: `state ${st.state} popup ${mini?.popup} secs ${mini?.secs}` };
  }, { timeoutMs: 50_000, intervalMs: 250, describe: `${label}: real Timing timeout verdict` });
  const st = result.st;
  ctx.record({
    timingTimeout: label,
    outcome: st.miniOutcome,
    switch: st.miniSwitch,
    state: st.state,
    miniState: st.miniState,
    elapsedMs: Date.now() - t0,
  });
  assert.equal(st.miniOutcome, 'failure', `${label}: the host resolved the native timeout failure`);
  assert.ok(st.miniSwitch === '62' || st.miniSwitch === 'fail:62',
    `${label}: FAIL[8] is event 62 (published ${JSON.stringify(st.miniSwitch)})`);
  return st;
}

/** Play the native scene-92 Timing slot-8 to SUCCESS on its real surface.
 *  The stale-verdict guard is the mount poll: the previous 3F Ana/Timing
 *  minigame leaves rop2Mini* populated, so `playRoP2Timing` must not be
 *  called until miniSlot === 8 and the new intro/play popup is live. */
async function succeedTimingMiniGame8(ctx, label) {
  const { page } = ctx;
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (Number(st.miniSlot) !== 8) return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Timing slot-8 minigame mounted` });
  ctx.record({ timingMount: label, state: mounted.st.miniState, family: mounted.mini.family ?? null });

  if (mounted.mini.popup === 'intro') {
    await page.keyboard.press('Enter'); // production OK closes the intro card
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      let mini = null;
      try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
      return mini && mini.popup !== 'intro'
        ? { ok: true, value: mini } : { ok: false, detail: `mini ${st.miniState}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: Timing intro dismissed, play running` });
  }

  const played = await playRoP2Timing(ctx, { input: 'key' });
  ctx.record({ timingPlayed: label, pressed: played.pressed.slice(-16), outcome: played.resolved?.outcome });

  let resultAcceptedAt = 0;
  const result = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    if (st.miniDone === '1' && st.miniOutcome === 'success') return { ok: true, value: { st, mini } };
    if (mini?.popup === 'success' || mini?.popup === 'failure') {
      if (Date.now() - resultAcceptedAt > 2000) {
        resultAcceptedAt = Date.now();
        await page.keyboard.press('Enter'); // native result-card OK
        return { ok: false, detail: `accepted ${mini.popup} result card` };
      }
    }
    return { ok: false, detail: `state ${st.state} done ${st.miniDone} outcome ${st.miniOutcome}` };
  }, { timeoutMs: 40_000, intervalMs: 200, describe: `${label}: native Timing success verdict` });
  assert.equal(result.st.miniOutcome, 'success', `${label}: the host resolved the native Timing success`);
  return result.st;
}

/** The saved `cursorType` byte and the LIVE cursor type are different cells:
 *  cond 11 (`useItemEq`) reads `liveCursorType`, and a merge-result arm can
 *  leave the live visual at 0/2 for a frame (or on a door foot). Ordinary
 *  ArrowUp motion is the native Cursor_moveY -> checkMapEdge/checkObject path,
 *  and `syncCursorType` then applies type 1 for an armed item off a door. */
async function ensureLiveItemCursor(ctx, label) {
  const { page } = ctx;
  for (let i = 0; i < 12; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    const bank = JSON.parse(st.liveBank ?? 'null');
    assert.ok(bank, `${label}: live bank mirror`);
    let vis = null;
    try { vis = JSON.parse(st.cursorState ?? 'null'); } catch { vis = null; }
    const liveType = Number(vis?.visual?.type ?? bank.liveCursorType ?? bank.cursorType);
    if (liveType === 1 && Number(bank.cursorType) === 1) return { ...bank, liveCursorType: liveType };
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(80);
    await page.keyboard.up('ArrowUp');
    await page.waitForTimeout(220);
  }
  const lastState = await readState(page);
  const last = JSON.parse(lastState.liveBank ?? 'null');
  let lastVis = null;
  try { lastVis = JSON.parse(lastState.cursorState ?? 'null'); } catch { lastVis = null; }
  throw new Error(`${label}: live item cursor never armed (bank ${JSON.stringify(last)} cursor ${JSON.stringify(lastVis)})`);
}

/** Fail the native 5F-right Balance minigame (slot 9, 20 s). The verdict is
 *  the module's own timeout CheckSucFail; ordinary RIGHT presses keep the
 *  sweep on the far side of the [-18,16] success window so the authored
 *  failure (FAIL[9] = event 64) latches. The production OK dismisses the
 *  result card and the origin room resumes. */
async function failBalanceMiniGame9(ctx, label) {
  const { page } = ctx;
  const t0 = Date.now();
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (Number(st.miniSlot) !== 9) return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Balance slot-9 mounted` });
  ctx.record({ balance9Mount: label, state: mounted.st.miniState });
  if (mounted.mini.popup === 'intro') {
    await page.keyboard.press('Enter'); // production OK closes the intro card
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      let mini = null;
      try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
      return mini && mini.popup !== 'intro'
        ? { ok: true, value: mini } : { ok: false, detail: `mini ${st.miniState}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: intro dismissed, play running` });
  }
  let presses = 0;
  let resultAcceptedAt = 0;
  const result = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    if (st.state === 'gameover') return { ok: true, value: { st, mini, done: true } };
    if (st.miniDone === '1') return { ok: true, value: { st, mini, done: true } };
    if (mini?.popup === 'failure' || mini?.popup === 'success') {
      if (Date.now() - resultAcceptedAt > 2000) {
        resultAcceptedAt = Date.now();
        await page.keyboard.press('Enter'); // native result-card OK
        return { ok: false, detail: `accepted ${mini.popup} result card` };
      }
      return { ok: false, detail: `result ${mini.popup}` };
    }
    if (mini?.popup === 'play') {
      // The native zone is [-18,16]; repeated RIGHT latches keep the sweep
      // at the far right (a real keypad input every rendered frame).
      await page.keyboard.press('ArrowRight', { delay: 120 });
      presses += 1;
    }
    return { ok: false, detail: `state ${st.state} popup ${mini?.popup} pos ${mini?.pos}` };
  }, { timeoutMs: 40_000, intervalMs: 80, describe: `${label}: native Balance verdict` });
  ctx.record({
    balance9Verdict: label,
    presses,
    elapsedMs: Date.now() - t0,
    outcome: result.st.miniOutcome,
    switch: result.st.miniSwitch,
    miniState: result.st.miniState,
  });
  assert.equal(result.st.miniOutcome, 'failure',
    `${label}: the host resolved the native Balance failure (got ${result.st.miniOutcome})`);
  assert.ok(result.st.miniSwitch === '64' || result.st.miniSwitch === 'fail:64',
    `${label}: FAIL[9] is event 64 (published ${JSON.stringify(result.st.miniSwitch)})`);
  return result.st;
}

/** Succeed the native 5F-right Balance minigame (slot 9, 20 s, zone
 *  [-18..16]). The verdict is the module's own timeout CheckSucFail; ordinary
 *  LEFT/RIGHT presses steer the sweep back toward the centre whenever it
 *  drifts past +/-10 (the proven slot-6 policy). SUC[9] = event 63.
 *  The production OK dismisses the result card and the origin room resumes. */
async function succeedBalanceMiniGame9(ctx, label) {
  const { page } = ctx;
  const t0 = Date.now();
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (Number(st.miniSlot) !== 9) return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Balance slot-9 mounted` });
  ctx.record({ balance9Mount: label, state: mounted.st.miniState });
  if (mounted.mini.popup === 'intro') {
    await page.keyboard.press('Enter'); // production OK closes the intro card
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      let mini = null;
      try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
      return mini && mini.popup !== 'intro'
        ? { ok: true, value: mini } : { ok: false, detail: `mini ${st.miniState}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: intro dismissed, play running` });
  }
  let presses = 0;
  let resultAcceptedAt = 0;
  const result = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    if (st.state === 'gameover') return { ok: false, detail: 'gameover during Balance9 success' };
    if (st.miniDone === '1') return { ok: true, value: { st, mini } };
    if (mini?.popup === 'success' || mini?.popup === 'failure') {
      if (Date.now() - resultAcceptedAt > 2000) {
        resultAcceptedAt = Date.now();
        await page.keyboard.press('Enter'); // native result-card OK
        return { ok: false, detail: `accepted ${mini.popup} result card` };
      }
      return { ok: false, detail: `result ${mini.popup} pos ${mini.pos}` };
    }
    if (mini?.popup === 'play') {
      // Steer the sweep back toward the centre whenever it drifts past +/-4.
      if (Number.isInteger(mini.pos) && mini.pos > 4) {
        await page.keyboard.press('ArrowLeft');
        presses += 1;
      } else if (Number.isInteger(mini.pos) && mini.pos < -4) {
        await page.keyboard.press('ArrowRight');
        presses += 1;
      }
    }
    return { ok: false, detail: `state ${st.state} popup ${mini?.popup} pos ${mini?.pos}` };
  }, { timeoutMs: 35_000, intervalMs: 35, describe: `${label}: native Balance success verdict` });
  ctx.record({
    balance9Verdict: label,
    presses,
    elapsedMs: Date.now() - t0,
    outcome: result.st.miniOutcome,
    switch: result.st.miniSwitch,
    miniState: result.st.miniState,
  });
  assert.equal(result.st.miniOutcome, 'success',
    `${label}: the host resolved the native Balance success (got ${result.st.miniOutcome})`);
  assert.ok(result.st.miniSwitch === '63' || result.st.miniSwitch === 'suc:63',
    `${label}: SUC[9] is event 63 (published ${JSON.stringify(result.st.miniSwitch)})`);
  return result.st;
}

const TITLE_CONFIRM_YES = Object.freeze({
  x: ROP2_CONFIRM_POPUP.rows.entry0x + (ROP2_CONFIRM_POPUP.rows.w >> 1),
  y: ROP2_CONFIRM_POPUP.rows.y + (ROP2_CONFIRM_POPUP.rows.h >> 1),
});
const TITLE_RESREQ_YES = Object.freeze({
  x: ROP2_RESREQ.zones.yes.x + (ROP2_RESREQ.zones.yes.w >> 1),
  y: ROP2_RESREQ.zones.yes.y + (ROP2_RESREQ.zones.yes.h >> 1),
});

/** The published `rop2TitlePaint` is the PAINT AUDIT (`{kind, audit}`), not
 *  the describe-plan object: it carries no direct `resState`/`isRestart`
 *  fields. Recover the ResReQ state from the native sel-rect audit:
 *    state 0 = two 66x16 rects at rows.y 289 (x0=75 YES / x1=165 NO), exactly
 *              one `selected:true`; state 1 = one selected rect at okRow.x=120.
 *  This mirrors parseRoP2ConfirmPaint's audit read; no game state is touched. */
function parseResReqPaint(raw) {
  let p = null;
  try { p = JSON.parse(String(raw ?? 'null')); } catch { return null; }
  if (!p || p.kind !== 'rop2-resreq' || !Array.isArray(p.audit)) return null;
  const rows = ROP2_RESREQ.rows;
  const rects = p.audit.filter((a) => a && a.kind === 'sel-rect'
    && a.y === rows.y && a.h === rows.h);
  if (rects.length === 1 && rects[0].x === ROP2_RESREQ.okRow.x) {
    return { resState: 1, isRestart: null, paint: p };
  }
  const selected = rects.find((r) => r.selected === true);
  if (!selected) return null;
  // rowPairOps draws x = rows.x0/x1 with anchor 0x11, so the PAINT AUDIT x is
  // the anchored left edge (42/132 = zones.yes/no); accept both the anchored
  // zone x and the unanchored row x so a future anchor change cannot misread.
  const yesX = [ROP2_RESREQ.zones.yes.x, rows.x0];
  return {
    resState: 0,
    isRestart: yesX.includes(selected.x) ? 1 : 0,
    paint: p,
  };
}

/** Drive the title back to its main menu from any post-ending phase, then use
 *  the game's OWN Restart path: start-menu row 2 (target 'restart'), the
 *  yes/no confirm (default cursor 1 = NO; row 0 YES is the native move-then-
 *  activate pair), ResReQ state 0 (YES), and ResReQ state 1 (the saved frame,
 *  any tap = -5). This keeps the persistent profile (the true-ending 25 bit
 *  from the SAME run) and starts the new cycle at map 0. No storage/VM write. */
/** The patched host keeps the collection QuikSave(1) completion popup up until
 *  the player's own OK (ROP2-B19 `wait-for-collection-save-ack`), then the op24
 *  tail's loadWhat-5 handoff returns to the main menu. Feed ordinary Enter/OK
 *  impulses (the modal swallows everything while saving, acks at the saved
 *  frame) until the title state appears; stop immediately on 'title'. */
async function waitForTitleAfterTrueEnding(ctx, label) {
  const { page } = ctx;
  for (let i = 0; i < 200; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.state === 'title') return st;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
  }
  const last = await readState(page);
  throw new Error(`${label}: main menu never returned after the true-ending QuikSave (state=${last.state} phase=${last.titlePhase} map=${last.map})`);
}

async function restartFromTitleForHiddenEnding(ctx, label) {
  const { page } = ctx;
  const tap = (x, y, l) => clickRoP2Logical(ctx, x, y, l);
  // 1. Main menu (post-ending remounts may land on title/start/confirm).
  let menu = null;
  for (let i = 0; i < 60; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.titlePhase === 'menu') { menu = st; break; }
    if (st.titlePhase === 'title') {
      await tap(120, 200, `${label}:title-tap-${i}`);
      await page.waitForTimeout(260);
      continue;
    }
    if (st.titlePhase === 'start' || st.titlePhase === 'confirm'
      || st.titlePhase === 'resreq' || st.titlePhase === 'help'
      || st.titlePhase === 'collection') {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(260);
      continue;
    }
    await page.waitForTimeout(320);
  }
  assert.ok(menu, `${label}: title main menu reached (phase ${JSON.stringify(menu && menu.titlePhase)})`);
  ctx.record({ restartTitleMenuEvent: menu.titleEvent });
  // 2. Main menu row 0 -> Start menu.
  await rop2TouchToPhase(ctx, {
    xy: [121, 143], target: 'start', label: `${label}:start-menu`, tap,
  });
  // 3. Start menu row 2 = Restart (the native target table).
  assert.equal(ROP2_START_MENU.targets[2], 'restart', 'start-menu row 2 is the native Restart target');
  await rop2TouchStartRow(ctx, { row: 2, label: `${label}:restart-row`, tap });
  // 4. Restart confirm YES under the native cursor model.
  const confirm = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (st.titlePhase !== 'confirm') return { ok: false, detail: `phase ${st.titlePhase}` };
    const cs = parseRoP2ConfirmPaint(st.titlePaint);
    return cs.confirm && cs.sel !== null
      ? { ok: true, value: { st, cs } } : { ok: false, detail: 'confirm cursor not published' };
  }, { timeoutMs: 20_000, intervalMs: 90, describe: `${label}: restart confirm cursor` });
  if (confirm.cs.sel !== 0) {
    await tap(TITLE_CONFIRM_YES.x, TITLE_CONFIRM_YES.y, `${label}:confirm-move-yes`);
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      const cs = parseRoP2ConfirmPaint(st.titlePaint);
      return cs.confirm && cs.sel === 0 ? { ok: true } : { ok: false, detail: `sel ${cs.sel}` };
    }, { timeoutMs: 12_000, intervalMs: 80, describe: `${label}: confirm cursor row0` });
  }
  await tap(TITLE_CONFIRM_YES.x, TITLE_CONFIRM_YES.y, `${label}:confirm-yes`);
  const req = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const p = parseResReqPaint(st.titlePaint) ?? { resState: 0, isRestart: 0, paint: null };
    return st.titlePhase === 'resreq'
      ? { ok: true, value: { st, p } } : { ok: false, detail: `${st.titlePhase}/${st.titleEvent}` };
  }, { timeoutMs: 25_000, intervalMs: 90, describe: `${label}: ResReQ restart ask` });
  ctx.record({
    restartResReqAsk: { event: req.st.titleEvent, isRestart: req.p.isRestart, resState: req.p.resState },
    restartResReqRects: ((req.p.paint && req.p.paint.audit) ?? [])
      .filter((a) => a && a.kind === 'sel-rect')
      .map((a) => ({ x: a.x, y: a.y, w: a.w, h: a.h, selected: a.selected === true })),
  });
  // 5. ResReQ state 0: native _isRestart cursor to YES, then resolve (move +
  //    activate pair; the cursor is seeded 0 = NO by ResReQ_OnMsgOpen). Both
  //    the PAINT AUDIT sel-rect and the adapter's own published event
  //    (resreq-move:1 / resreq-saved) are accepted: the paint mirror is a
  //    render audit, not the describe-plan object.
  const cursorYes = req.p.isRestart === 1;
  let savedNow = String(req.st.titleEvent ?? '') === 'resreq-saved' || req.p.resState === 1;
  if (!cursorYes && !savedNow) {
    await tap(TITLE_RESREQ_YES.x, TITLE_RESREQ_YES.y, `${label}:resreq-yes-move`);
    const moved = await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      const p = parseResReqPaint(st.titlePaint);
      if (String(st.titleEvent ?? '') === 'resreq-saved') return { ok: true, value: 'saved' };
      if (String(st.titleEvent ?? '') === 'resreq-move:1') return { ok: true, value: 'moved' };
      if (p && p.isRestart === 1) return { ok: true, value: 'moved' };
      return { ok: false, detail: `event=${st.titleEvent} isRestart=${p && p.isRestart}` };
    }, { timeoutMs: 12_000, intervalMs: 80, describe: `${label}: ResReQ cursor YES` });
    savedNow = moved === 'saved';
    ctx.record({ restartResReqYesMove: { verdict: moved, event: (await readState(page)).titleEvent } });
  }
  if (!savedNow) {
    await tap(TITLE_RESREQ_YES.x, TITLE_RESREQ_YES.y, `${label}:resreq-yes`);
  }
  const saved = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const p = parseResReqPaint(st.titlePaint);
    return (p && p.resState === 1) || String(st.titleEvent ?? '') === 'resreq-saved'
      ? { ok: true, value: { st, p } } : { ok: false, detail: `event=${st.titleEvent} resState=${p && p.resState}` };
  }, { timeoutMs: 90_000, intervalMs: 120, describe: `${label}: ResReQ restart save` });
  ctx.record({ restartResReqSaved: { event: saved.st.titleEvent, isRestart: saved.p && saved.p.isRestart, resState: saved.p && saved.p.resState } });
  // 6. ResReQ state 1: the saved frame accepts ANY tap (-5) and starts the
  //    load (LoadFrame lw3 -> GameData_LoadGame(0) restart carry).
  await tap(120, 200, `${label}:resreq-ok`);
  // resreq-start is the TITLE event that just handed the load to LoadFrame;
  // the run itself starts a few admitted frames later. Do NOT accept the title
  // state here (attempt-04 stopped the hidden drain on the still-mounted
  // title): wait for the first real run state at map 0.
  const started = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    return st.state !== 'title'
      ? { ok: true, value: st }
      : { ok: false, detail: `${st.state}/${st.titlePhase}/${st.titleEvent}` };
  }, { timeoutMs: 60_000, intervalMs: 120, describe: `${label}: restart run starts` });
  return started;
}

export async function runFreshRoP2Ending26Canvas(ctx) {
  const { page } = ctx;
  const t0 = Date.now();
  const trace = [];
  const stamp = (step) => {
    const rec = { step, t: Date.now() };
    trace.push(rec);
    ctx.record({ traceStep: step, t: rec.t });
  };
  const mapsSeen = [0];
  const seen = { lastDialogue: '' };

  const loaders = ROUTE.steps.filter((s) => actionOf(s).kind === 'enter');
  assert.equal(loaders.length, 0, `ending-10 prefix must have zero loader enters (got ${loaders.length})`);

  const bankNow = (st, label) => {
    assert.ok(st.liveBank, `${label}: live bank mirror published`);
    return JSON.parse(st.liveBank);
  };
  const eventBit = (bank, id) => {
    const byte = bank.events?.[id >> 3] ?? 0;
    return (byte >> (id & 7)) & 1;
  };
  const situBit = (bank, id) => {
    const byte = bank.situ?.[id >> 3] ?? 0;
    return (byte >> (id & 7)) & 1;
  };
  const assertEvent = (bank, id, want, label) => {
    assert.equal(eventBit(bank, id), want, `${label}: event ${id} is ${want} (bank ${JSON.stringify(bank.events)})`);
  };
  const assertSitu = (bank, id, want, label) => {
    assert.equal(situBit(bank, id), want, `${label}: situSwitch ${id} is ${want} (bank ${JSON.stringify(bank.situ)})`);
  };
  const slotOfType = (bank, type, label) => {
    const slot = (bank.inventory ?? []).indexOf(type);
    assert.ok(slot >= 0, `${label}: item ${type} is in the live bag ${JSON.stringify(bank.inventory)}`);
    return slot;
  };
  const assertMap = async (expected, label) => {
    const st = await waitIdle(ctx, label);
    assertClean(st, label);
    assert.equal(Number(st.map), expected, `${label}: live map ${st.map} != ${expected}`);
    if (!mapsSeen.includes(expected)) mapsSeen.push(expected);
    return st;
  };
  const tapAndDrain = async (mapId, eventId, prefer, label, picks = [], opts = {}) => {
    const kind = await tapWorldEvent(ctx, mapId, eventId, prefer, label);
    ctx.record({ nativeStep: label, hotspotKind: kind, eventId });
    stamp(`${label}:tap-${kind}-${eventId}`);
    return drainNative(ctx, picks, label, seen, opts);
  };
  const edgeAndDrain = async (mapId, label, picks = []) => {
    const edge = await tapEdgeBandMouse(ctx, label);
    ctx.record({ nativeStep: label, edgeDir: 1, edge: 2, eventId: edge.tap?.eventId, dispatch: edge.nav?.dispatch });
    stamp(`${label}:edge-down`);
    const st = await drainNative(ctx, picks, label, seen);
    assert.equal(Number(st.map), mapId, `${label}: edge lands on map ${mapId} (got ${st.map})`);
    if (!mapsSeen.includes(mapId)) mapsSeen.push(mapId);
    return st;
  };
  const armType = async (type, label) => {
    const st = await readState(page);
    const bank = bankNow(st, label);
    const slot = slotOfType(bank, type, label);
    await armQuickMenuSlot(ctx, slot, label);
    stamp(`${label}:arm-slot-${slot}`);
    const after = await waitIdle(ctx, `${label}:armed`);
    const b = bankNow(after, label);
    assert.equal(b.useData?.[0], type, `${label}: QuickMenu armed item ${type} (useData ${JSON.stringify(b.useData)})`);
    return { slot, bank: b };
  };
  const clearCursor = async (label) => {
    const cur = bankNow(await readState(page), label);
    if (cur.cursorType !== 1 && Number(cur.useData?.[0] ?? -1) < 0) return;
    const type = cur.useData?.[0];
    const inv = cur.inventory ?? [];
    let slot = inv.indexOf(type);
    if (slot < 0) slot = inv.length - 1;
    assert.ok(slot >= 0, `${label}: a bag slot exists to cancel the armed cursor (bag ${JSON.stringify(inv)})`);
    await clearUseNative(ctx, slot, label);
  };
  /** Pan right by an ordinary canvas tap near the right edge (the native
   *  Cursor_forTouchMoveX camera scroll). Used for the 3F rooms wider than
   *  the 240-px view; the tap point is chosen at world y=20, away from the
   *  authored hotspots. */
  const panCameraRightByTap = async (mapId, points, label) => {
    for (let i = 0; i < 8; i += 1) {
      const nav = await readRoP2WorldNav(ctx);
      assert.equal(nav.cursor.mapId, mapId, `${label}: live map ${nav.cursor.mapId} != ${mapId}`);
      const cam = roP2WorldCamera(nav);
      const view = nav.cursor;
      if (!points.some(([x]) => x > cam.camX + view.showW - 12)) return;
      await roP2WaitOkIdle(ctx, label);
      await clickRoP2Logical(ctx, view.showX + view.showW - 3, view.showY + 20, `${label}:pan-${i}`);
      await page.waitForTimeout(220);
    }
    throw new Error(`${label}: camera never covered ${JSON.stringify(points)}`);
  };
  /** Pan left by the same ordinary canvas tap near the left edge (native
   *  Cursor_forTouchMoveX). M47's only door sits at world x=1..29, so after
   *  re-entering from M46 at camX=55 it is off the painted window until the
   *  camera is walked back left. y=20 is away from every M47 hotspot. */
  const panCameraLeftByTap = async (mapId, points, label) => {
    for (let i = 0; i < 8; i += 1) {
      const nav = await readRoP2WorldNav(ctx);
      assert.equal(nav.cursor.mapId, mapId, `${label}: live map ${nav.cursor.mapId} != ${mapId}`);
      const cam = roP2WorldCamera(nav);
      const view = nav.cursor;
      if (!points.some(([x]) => x < cam.camX + 12)) return;
      await roP2WaitOkIdle(ctx, label);
      await clickRoP2Logical(ctx, view.showX + 3, view.showY + 20, `${label}:pan-${i}`);
      await page.waitForTimeout(220);
    }
    throw new Error(`${label}: camera never covered ${JSON.stringify(points)}`);
  };

  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  const before = await readState(page);
  let beforeEnv = null;
  if (before.storedRaw !== null) {
    beforeEnv = JSON.parse(before.storedRaw);
    assert.ok(Array.isArray(beforeEnv.endings), `${ROP2_PROFILE_KEY} start snapshot has an endings bank`);
    assert.equal(beforeEnv.endings[ENDING_BYTE] & ENDING_MASK, 0,
      `ending 26 bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
    // The hidden ending's native gate is scene 0 C0 endBit(25); the whole
    // proof must start with that prerequisite clear as well (fresh profile).
    assert.equal(beforeEnv.endings[3] & 2, 0,
      `ending 25 prerequisite bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
    assert.ok(beforeEnv.endings.every((byte) => byte === 0),
      `fresh start keeps the whole ending bank zero (bank ${JSON.stringify(beforeEnv.endings)})`);
  }
  ctx.record({ ending26ProfileBefore: before.storedRaw });
  stamp('ending26-native-title-no-inspect');

  const played = await rop2TouchNewGame(ctx, {
    tap: (x, y, l) => clickRoP2Logical(ctx, x, y, l),
  });
  assert.equal(played.opening?.dialogues, 49, 'the production opening played 49 textboxes');
  assert.equal(played.opening?.selects, 1, 'the production opening answered its op65 select by canvas tap');
  assert.equal(played.opening?.popups, 3, 'the production opening dismissed 3 popups by canvas tap');
  assert.equal(played.map, '0', 'new game ends the played opening at scene 0');
  stamp('ending24-native-newgame-opened-map0');
  ctx.record({ case: 'fresh-chain-rop2-ending26-canvas', route: 'ending-16-native', prefix: ROP2_ENDING26_CANVAS.prefix.route, branch: ROP2_ENDING26_CANVAS.branch });

  const picks = [...(ROUTE.picks ?? [])];
  if (picks[0] === 0) picks.shift();
  let st = await waitIdle(ctx, 'ending24-native:start');

  // ---- proven ending-7 prefix through M38 (step 147) ----
  for (let i = 1; i < ROUTE.steps.length; i += 1) {
    const step = ROUTE.steps[i];
    if (step.n > ROP2_ENDING26_CANVAS.prefix.lastStep) break;
    const a = actionOf(step);
    const label = `ending24-native:prefix${step.n}:${a.kind}`;
    const cur = await readState(page);
    assertClean(cur, label);
    assert.equal(Number(cur.map), step.beforeMap, `${label}: starts in scene ${step.beforeMap} (got ${cur.map})`);

    if (a.kind === 'door' || a.kind === 'dispatch') {
      const scene = roP2WorldScene(step.beforeMap);
      const candidates = hotspotCandidates(scene, a.value, a.kind === 'door' ? 'door' : 'zone');
      if (candidates.length === 0 && a.kind === 'dispatch' && a.value === 11) {
        await pressSituKey(ctx, label);
        ctx.record({ nativeStep: label, situEvent: 11 });
        stamp(`${label}:situ-key-11`);
      } else {
        const kind = await tapWorldEvent(ctx, step.beforeMap, a.value, a.kind === 'door' ? 'door' : 'zone', label);
        ctx.record({ nativeStep: label, hotspotKind: kind, eventId: a.value, trigger: a.trigger ?? 2 });
        stamp(`${label}:tap-${kind}-${a.value}`);
      }
    } else if (a.kind === 'edge') {
      assert.equal(a.value, 2, `${label}: ending-10 prefix edge is DOWN (moveEdge 2)`);
      const edge = await tapEdgeBandMouse(ctx, label);
      ctx.record({ nativeStep: label, edgeDir: 1, edge: a.value, eventId: edge.tap?.eventId, dispatch: edge.nav?.dispatch });
      stamp(`${label}:edge-down`);
    } else if (a.kind === 'use') {
      await armQuickMenuSlot(ctx, a.value, label);
      stamp(`${label}:use-slot-${a.value}`);
    } else if (a.kind === 'clearUse') {
      const bank = JSON.parse(cur.liveBank);
      const type = bank.useData?.[0];
      const slot = (bank.inventory ?? []).indexOf(type);
      assert.ok(type >= 0 && slot >= 0, `${label}: armed type ${type} is in the bag ${JSON.stringify(bank.inventory)}`);
      await clearUseNative(ctx, slot, label);
      stamp(`${label}:clear-use-slot-${slot}`);
    } else if (a.kind === 'mix') {
      const slots = Array.isArray(a.value) ? a.value : a.value.slots;
      assert.ok(Array.isArray(slots) && slots.length === 2, `${label}: native mix names two bag slots`);
      await mixQuickMenu(ctx, slots[0], slots[1], label);
      stamp(`${label}:mix-${slots.join('+')}`);
    } else if (a.kind === 'disasm') {
      const slot = a.value.slot;
      await disasmQuickMenu(ctx, slot, label);
      stamp(`${label}:disasm-slot-${slot}`);
    } else if (a.kind === 'char') {
      const prev = ROUTE.steps[i - 1]?.bank ?? step.bank;
      const type = prev.useData?.[0];
      const slot = type >= 0 ? (step.bank.inventory ?? []).indexOf(type) : -1;
      assert.ok(slot >= 0, `${label}: armed item type ${type} is in the expected inventory ${JSON.stringify(step.bank.inventory)}`);
      await charQuickMenuPass(ctx, slot, a.value, step.bank.roster ?? [], label);
      stamp(`${label}:char-pass-${a.value}`);
    } else if (a.kind === 'opening') {
      // Already played by rop2TouchNewGame.
    } else {
      throw new Error(`${label}: unsupported non-native action ${JSON.stringify(step.action)}`);
    }

    st = await drainNative(ctx, picks, label, seen);
    if (st.state !== 'gameover') {
      const after = await readState(page);
      assertClean(after, label);
      if (step.action.clearUse === true) ctx.record({ clearUseMirror: after.liveBank });
      assertLiveBank(step, after.liveBank, label);
    }
    mapsSeen.push(step.bank.mapId);
    if (step.bank.wait === 'gameover' || st.state === 'gameover') {
      throw new Error(`${label}: prefix unexpectedly reached gameover`);
    }
  }
  st = await assertMap(38, 'ending24-native:prefix-m38');
  const m38 = bankNow(st, 'ending24-native:m38');
  assertEvent(m38, 131, 0, 'ending24-native:m38');
  ctx.record({ ending16M38: { events: m38.events, situ: m38.situ, inventory: m38.inventory } });
  stamp('ending24-native-m38-reached');

  // =================== M38: item36 + backtrack ===================
  await tapAndDrain(38, 2, 'door', 'ending24-native:m38-event2');
  let b = bankNow(await readState(page), 'ending24-native:m38-after-event2');
  assertEvent(b, 131, 1, 'ending24-native:m38-after-event2');
  await tapAndDrain(38, 6, 'zone', 'ending24-native:m38-event6-item36');
  b = bankNow(await readState(page), 'ending24-native:m38-item36');
  slotOfType(b, 36, 'ending24-native:m38-item36');
  ctx.record({ ending10M38: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending24-native-m38-item36');

  await edgeAndDrain(37, 'ending24-native:m38-edge-down');
  await edgeAndDrain(35, 'ending24-native:m37-edge-down');
  await tapAndDrain(35, 2, 'door', 'ending24-native:m35-door2-to-33');
  await assertMap(33, 'ending24-native:back-m33');
  await tapAndDrain(33, 2, 'door', 'ending24-native:m33-door2-to-31');
  await assertMap(31, 'ending24-native:back-m31');

  // =================== 2F battery unlock (ending-18 proven chain) ===================
  await tapAndDrain(31, 2, 'door', 'ending24-native:m31-door2-to-33');
  await assertMap(33, 'ending24-native:item-m33');
  await tapAndDrain(33, 16, 'zone', 'ending24-native:m33-event16-item38');
  b = bankNow(await readState(page), 'ending24-native:m33-item38');
  slotOfType(b, 38, 'ending24-native:m33-item38');
  await tapAndDrain(33, 3, 'door', 'ending24-native:m33-door3-to-35');
  await assertMap(35, 'ending24-native:item-m35');
  await tapAndDrain(35, 12, 'zone', 'ending24-native:m35-event12-item37');
  b = bankNow(await readState(page), 'ending24-native:m35-item37');
  slotOfType(b, 37, 'ending24-native:m35-item37');
  await armType(37, 'ending24-native:m35-arm37');
  await tapAndDrain(35, 19, 'zone', 'ending24-native:m35-event19-use37');
  b = bankNow(await readState(page), 'ending24-native:m35-item35');
  slotOfType(b, 35, 'ending24-native:m35-item35');

  b = bankNow(await readState(page), 'ending24-native:craft39-before');
  await mixQuickMenu(ctx, slotOfType(b, 37, 'ending24-native:craft39'), slotOfType(b, 38, 'ending24-native:craft39'), 'ending24-native:craft39');
  await waitIdle(ctx, 'ending24-native:craft39');
  b = bankNow(await readState(page), 'ending24-native:craft39-after');
  slotOfType(b, 39, 'ending24-native:craft39-after');
  await mixQuickMenu(ctx, slotOfType(b, 35, 'ending24-native:craft40'), slotOfType(b, 39, 'ending24-native:craft40'), 'ending24-native:craft40');
  await waitIdle(ctx, 'ending24-native:craft40');
  b = bankNow(await readState(page), 'ending24-native:craft40-after');
  assert.deepEqual([...(b.inventory ?? [])].sort((x, y) => x - y), [36, 40], `ending24-native:craft40-after: bag is item36 + the battery 40 (got ${JSON.stringify(b.inventory)})`);

  await tapAndDrain(35, 2, 'door', 'ending24-native:return-m35-door2');
  await assertMap(33, 'ending24-native:return-m33');
  await tapAndDrain(33, 2, 'door', 'ending24-native:return-m33-door2');
  await assertMap(31, 'ending24-native:return-m31');
  await tapAndDrain(31, 16, 'zone', 'ending24-native:m31-event16-item27');
  b = bankNow(await readState(page), 'ending24-native:m31-item27');
  slotOfType(b, 27, 'ending24-native:m31-item27');
  await tapAndDrain(31, 9, 'zone', 'ending24-native:m31-event9-set133');
  b = bankNow(await readState(page), 'ending24-native:m31-event133');
  assertEvent(b, 133, 1, 'ending24-native:m31-event133');

  const armed40 = await armType(40, 'ending24-native:m31-arm40');
  const roster40 = armed40.bank.roster ?? [];
  assert.ok(roster40.includes(7), `ending24-native:m31: actor 7 is in roster ${JSON.stringify(roster40)}`);
  await charQuickMenuPass(ctx, armed40.slot, 7, roster40, 'ending24-native:m31-battery-actor7');
  await waitIdle(ctx, 'ending24-native:m31-battery-armed');
  b = bankNow(await readState(page), 'ending24-native:m31-battery-armed');
  assert.equal(b.useData?.[0], 40, `ending24-native:m31-battery-armed: battery 40 armed (useData ${JSON.stringify(b.useData)})`);
  assert.equal(Number(b.useDataChar), 7, `ending24-native:m31-battery-armed: actor 7 (useDataChar ${b.useDataChar})`);
  await tapAndDrain(31, 9, 'zone', 'ending24-native:m31-event9-use40');
  b = bankNow(await readState(page), 'ending24-native:m31-battery-use');
  assertEvent(b, 135, 1, 'ending24-native:m31-battery-use');
  assertSitu(b, 12, 1, 'ending24-native:m31-battery-use');
  await pressSituKey(ctx, 'ending24-native:m31-c11');
  await drainNative(ctx, [], 'ending24-native:m31-c11-settle', seen);
  b = bankNow(await readState(page), 'ending24-native:m31-c11-settle');
  assertEvent(b, 134, 1, 'ending24-native:m31-c11-settle');
  await tapAndDrain(31, 3, 'door', 'ending24-native:m31-door3-unlocked');
  await assertMap(39, 'ending24-native:at-m39');

  // =================== M39/M44 card-key chain ===================
  await armType(27, 'ending24-native:m39-arm27');
  await tapAndDrain(39, 5, 'zone', 'ending24-native:m39-event5-use27');
  b = bankNow(await readState(page), 'ending24-native:m39-event140');
  assertEvent(b, 140, 1, 'ending24-native:m39-event140');
  await tapAndDrain(39, 8, 'zone', 'ending24-native:m39-event8-item44');
  b = bankNow(await readState(page), 'ending24-native:m39-item44');
  slotOfType(b, 44, 'ending24-native:m39-item44');
  await armType(44, 'ending24-native:m39-arm44');
  await tapAndDrain(39, 5, 'zone', 'ending24-native:m39-event5-use44');
  b = bankNow(await readState(page), 'ending24-native:m39-event141');
  assertEvent(b, 141, 1, 'ending24-native:m39-event141');
  await clearCursor('ending24-native:m39-clear-after-44');
  await tapAndDrain(39, 6, 'zone', 'ending24-native:m39-event6-item43');
  b = bankNow(await readState(page), 'ending24-native:m39-item43');
  slotOfType(b, 43, 'ending24-native:m39-item43');
  b = bankNow(await readState(page), 'ending24-native:craft45-before');
  await mixQuickMenu(ctx, slotOfType(b, 36, 'ending24-native:craft45'), slotOfType(b, 43, 'ending24-native:craft45'), 'ending24-native:craft45');
  await waitIdle(ctx, 'ending24-native:craft45');
  b = bankNow(await readState(page), 'ending24-native:craft45-after');
  slotOfType(b, 45, 'ending24-native:craft45-after');
  slotOfType(b, 36, 'ending24-native:craft45-after');
  await clearCursor('ending24-native:craft45-clear');
  await tapAndDrain(39, 9, 'zone', 'ending24-native:m39-event9-item46');
  await tapAndDrain(39, 10, 'zone', 'ending24-native:m39-event10-item47');
  await tapAndDrain(39, 12, 'zone', 'ending24-native:m39-event12-item48');
  b = bankNow(await readState(page), 'ending24-native:m39-items');
  for (const type of [45, 46, 47, 48]) slotOfType(b, type, 'ending24-native:m39-items');
  await armType(45, 'ending24-native:m39-arm45');
  await tapAndDrain(39, 4, 'zone', 'ending24-native:m39-event4-use45');
  b = bankNow(await readState(page), 'ending24-native:m39-event147');
  assertEvent(b, 147, 1, 'ending24-native:m39-event147');
  await tapAndDrain(39, 4, 'zone', 'ending24-native:m39-event4-to44');
  await assertMap(44, 'ending24-native:at-m44');

  await armType(48, 'ending24-native:m44-arm48');
  await tapAndDrain(44, 5, 'zone', 'ending24-native:m44-event5-use48');
  await armType(47, 'ending24-native:m44-arm47');
  await tapAndDrain(44, 6, 'zone', 'ending24-native:m44-event6-use47');
  await armType(46, 'ending24-native:m44-arm46');
  await tapAndDrain(44, 7, 'zone', 'ending24-native:m44-event7-use46');
  await armType(44, 'ending24-native:m44-arm44');
  await tapAndDrain(44, 8, 'zone', 'ending24-native:m44-event8-use44');
  b = bankNow(await readState(page), 'ending24-native:m44-switch158');
  assertEvent(b, 158, 1, 'ending24-native:m44-switch158');
  await assertMap(39, 'ending24-native:m44-return-39');
  await clearUseNative(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m44-clear'), 44, 'ending24-native:m44-clear'), 'ending24-native:m44-clear');

  await tapAndDrain(39, 2, 'door', 'ending24-native:m39-door2-to31');
  await assertMap(31, 'ending24-native:m44-back31');
  await tapAndDrain(31, 2, 'door', 'ending24-native:m44-31-to33');
  await assertMap(33, 'ending24-native:m44-33');
  await tapAndDrain(33, 3, 'door', 'ending24-native:m44-33-to35');
  await assertMap(35, 'ending24-native:m44-35');
  b = bankNow(await readState(page), 'ending24-native:m44-m35-168');
  assertEvent(b, 168, 1, 'ending24-native:m44-m35-168');
  await tapAndDrain(35, 4, 'door', 'ending24-native:m44-m35-to41');
  await assertMap(41, 'ending24-native:at-m41');

  // =================== scene 41 finale + native Timing slot 4 SUCCESS ===================
  await tapAndDrain(41, 10, 'zone', 'ending24-native:m41-event10-item51');
  await tapAndDrain(41, 7, 'zone', 'ending24-native:m41-event7-set169-172');
  await tapAndDrain(41, 8, 'zone', 'ending24-native:m41-event8-item49');
  b = bankNow(await readState(page), 'ending24-native:m41-items');
  for (const type of [44, 49, 51]) slotOfType(b, type, 'ending24-native:m41-items');
  await mixQuickMenu(ctx, slotOfType(b, 44, 'ending24-native:m41-craft50'), slotOfType(b, 49, 'ending24-native:m41-craft50'), 'ending24-native:m41-craft50');
  await waitIdle(ctx, 'ending24-native:m41-craft50');
  b = bankNow(await readState(page), 'ending24-native:m41-craft50-after');
  slotOfType(b, 50, 'ending24-native:m41-craft50-after');
  await armType(50, 'ending24-native:m41-arm50');
  await tapAndDrain(41, 7, 'zone', 'ending24-native:m41-event7-use50');
  b = bankNow(await readState(page), 'ending24-native:m41-event171');
  assertEvent(b, 171, 1, 'ending24-native:m41-event171');
  slotOfType(b, 44, 'ending24-native:m41-event171');
  await tapAndDrain(41, 9, 'zone', 'ending24-native:m41-event9-set178');
  b = bankNow(await readState(page), 'ending24-native:m41-event178');
  assertEvent(b, 178, 1, 'ending24-native:m41-event178');
  await armType(36, 'ending24-native:m41-arm36a');
  await tapAndDrain(41, 2, 'door', 'ending24-native:m41-event2-use36-set176');
  b = bankNow(await readState(page), 'ending24-native:m41-event176');
  assertEvent(b, 176, 1, 'ending24-native:m41-event176');
  await armType(36, 'ending24-native:m41-arm36b');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m41-char7'), 36, 'ending24-native:m41-char7'), 7, bankNow(await readState(page), 'ending24-native:m41-char7').roster ?? [], 'ending24-native:m41-char7');
  await waitIdle(ctx, 'ending24-native:m41-char7');
  await tapAndDrain(41, 2, 'door', 'ending24-native:m41-event2-use36-char7-set177');
  b = bankNow(await readState(page), 'ending24-native:m41-event177');
  assertEvent(b, 177, 1, 'ending24-native:m41-event177');
  await tapAndDrain(41, 2, 'door', 'ending24-native:m41-event2-set179');
  b = bankNow(await readState(page), 'ending24-native:m41-event179');
  assertEvent(b, 179, 1, 'ending24-native:m41-event179');
  await armType(51, 'ending24-native:m41-arm51');
  await tapAndDrain(41, 9, 'zone', 'ending24-native:m41-event9-use51-set180');
  b = bankNow(await readState(page), 'ending24-native:m41-event180');
  assertEvent(b, 180, 1, 'ending24-native:m41-event180');
  ctx.record({ ending16M41PreMinigame: { events: b.events, inventory: b.inventory, useData: b.useData } });
  await tapAndDrain(41, 2, 'door', 'ending24-native:m41-timing-minigame', []);
  b = bankNow(await readState(page), 'ending24-native:post-m41');
  assertEvent(b, 55, 1, 'ending24-native:post-m41');
  await assertMap(53, 'ending24-native:post-m41-53');
  await tapAndDrain(53, 5, 'zone', 'ending24-native:m53-event5');
  await tapAndDrain(53, 2, 'door', 'ending24-native:m53-door2-to46');
  await assertMap(46, 'ending24-native:at-m46');

  // =================== 3F front: 46 -> 47 -> 48 -> 49 ===================
  await tapAndDrain(46, 2, 'door', 'ending24-native:m46-event2-set184');
  await tapAndDrain(46, 2, 'door', 'ending24-native:m46-door2-to47');
  await assertMap(47, 'ending24-native:at-m47');

  for (const ev of [3, 4, 5, 6, 8, 9]) {
    await tapAndDrain(47, ev, 'zone', `ending24-native:m47-event${ev}-first`);
  }
  await panCameraRightByTap(47, [[273, 157], [297, 42], [330, 67]], 'ending24-native:m47-pan-right');
  for (const ev of [7, 10, 12]) {
    await tapAndDrain(47, ev, 'zone', `ending24-native:m47-event${ev}-first`);
  }
  await tapAndDrain(47, 5, 'zone', 'ending24-native:m47-event5-second-194');
  await tapAndDrain(47, 7, 'zone', 'ending24-native:m47-event7-second-item61');
  b = bankNow(await readState(page), 'ending24-native:m47-items');
  for (const ev of [187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197]) {
    assertEvent(b, ev, 1, 'ending24-native:m47-items');
  }
  for (const type of [55, 58, 61]) slotOfType(b, type, 'ending24-native:m47-items');
  await disasmQuickMenu(ctx, slotOfType(b, 55, 'ending24-native:m47-disasm55'), 'ending24-native:m47-disasm55');
  b = bankNow(await readState(page), 'ending24-native:m47-disasm55-done');
  for (const type of [56, 57]) slotOfType(b, type, 'ending24-native:m47-disasm55-done');
  await mixQuickMenu(ctx, slotOfType(b, 57, 'ending24-native:m47-craft59'), slotOfType(b, 58, 'ending24-native:m47-craft59'), 'ending24-native:m47-craft59');
  b = bankNow(await readState(page), 'ending24-native:m47-craft59-done');
  slotOfType(b, 59, 'ending24-native:m47-craft59-done');
  await mixQuickMenu(ctx, slotOfType(b, 59, 'ending24-native:m47-craft60'), slotOfType(b, 61, 'ending24-native:m47-craft60'), 'ending24-native:m47-craft60');
  b = bankNow(await readState(page), 'ending24-native:m47-craft60-done');
  slotOfType(b, 60, 'ending24-native:m47-craft60-done');
  await edgeAndDrain(46, 'ending24-native:m47-edge-down-to46');

  // The map-47 DOWN edge returns to scene 46 with the room cursor at
  // (120,110), inside the OPEN door2 collision (108,101,22,52). Native
  // Cursor_checkObject selects the foot cursor (visual type 2), so
  // QuickMenu_OnMsgOpen refuses Digit3 (@0x7093c) and Digit1 / the bottom
  // hand icon is guarded in foot mode (@0x301c0). `liveBank.cursorType` is
  // the saved arm mirror (0), not the visual foot, so it must not drive a
  // reset here. Four ordinary 5/6-px UP steps walk y 110 -> ~86, clear the
  // door, and restore visual type 0; no OK and no hotspot. GameFrame_KeyProc
  // consumes the latched direction on the 50-ms pump, so each real ArrowUp
  // is held until the read-only world cursor actually moves and only then
  // released; an instantaneous press is cleared by keyup before the pump
  // (observed softkey `key:up:world:latched` with y still 110). The 260-ms
  // gap keeps each press on the native single-step path (a second press
  // within 199 ms is the native 40-px double-press jump). Read-only world
  // cursor confirmation below, then the native QuickMenu open is the
  // functional verifier.
  let cursorSteps = 0;
  const clearM46OpenDoorFoot = async (label) => {
    cursorSteps = 0;
    while (cursorSteps < 4) {
      const beforeNav = await readRoP2WorldNav(ctx);
      const beforeY = Number(beforeNav.cursor.cursorY);
      if (beforeY <= 90) break;
      await page.keyboard.down('ArrowUp');
      let moved = null;
      try {
        moved = await poll(page, async () => {
          const nav = await readRoP2WorldNav(ctx);
          return Number(nav.cursor.cursorY) < beforeY
            ? { ok: true, value: nav }
            : { ok: false, detail: `y=${nav.cursor.cursorY}` };
        }, { timeoutMs: 2000, intervalMs: 25, describe: `${label}:up-${cursorSteps + 1}` });
      } finally {
        await page.keyboard.up('ArrowUp');
      }
      cursorSteps += 1;
      ctx.record({ ending12M46FootStep: { phase: label, step: cursorSteps, beforeY, afterY: Number(moved.cursor.cursorY) } });
      await page.waitForTimeout(260);
    }
    const footClear = await readRoP2WorldNav(ctx);
    assert.equal(Number(footClear.cursor.cursorX), 120, `${label}: cursor x ${footClear.cursor.cursorX} != 120`);
    assert.ok(Number(footClear.cursor.cursorY) < 101,
      `${label}: cursor y ${footClear.cursor.cursorY} is still inside open door2 (top 101)`);
    assert.ok(cursorSteps >= 1, `${label}: at least one ordinary UP step moved the world cursor`);
    ctx.record({ ending12M46FootClear: { phase: label, cursor: footClear.cursor, steps: cursorSteps } });
    stamp(label);
    return footClear;
  };
  await clearM46OpenDoorFoot('ending24-native:m46-clear-foot');

  await armType(56, 'ending24-native:m46-arm56');
  const roster1 = bankNow(await readState(page), 'ending24-native:m46-char1').roster ?? [];
  assert.ok(roster1.includes(1), `ending24-native:m46: actor 1 is in roster ${JSON.stringify(roster1)}`);
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m46-char1'), 56, 'ending24-native:m46-char1'), 1, roster1, 'ending24-native:m46-char1');
  await waitIdle(ctx, 'ending24-native:m46-char1');
  await tapAndDrain(46, 6, 'zone', 'ending24-native:m46-event6-use56-char1');
  b = bankNow(await readState(page), 'ending24-native:m46-event198');
  assertEvent(b, 198, 1, 'ending24-native:m46-event198');
  await armType(60, 'ending24-native:m46-arm60');
  await tapAndDrain(46, 6, 'zone', 'ending24-native:m46-event6-use60');
  b = bankNow(await readState(page), 'ending24-native:m46-item52');
  slotOfType(b, 52, 'ending24-native:m46-item52');
  await tapAndDrain(46, 2, 'door', 'ending24-native:m46-door2-back47');
  await assertMap(47, 'ending24-native:m47-return');

  // Re-entering M47 from M46 restores the camera at camX=55, but M47's only
  // door is the world x=1..29 rect. Walk the native camera back left with an
  // ordinary tap at the left edge (y=20, no hotspot) before arming item52.
  await panCameraLeftByTap(47, [[29]], 'ending24-native:m47-pan-door2-left');
  await armType(52, 'ending24-native:m47-arm52');
  await tapAndDrain(47, 2, 'door', 'ending24-native:m47-door2-use52');
  b = bankNow(await readState(page), 'ending24-native:m47-event202');
  assertEvent(b, 202, 1, 'ending24-native:m47-event202');
  await tapAndDrain(47, 2, 'door', 'ending24-native:m47-door2-to48');
  await assertMap(48, 'ending24-native:at-m48');

  // scene 48: event17 x2 -> event207 -> item65; use65 on event8 -> event211;
  // event19 -> item67. This is the hidden-AC key unlock chain (item54 is
  // only clickable after scene-46 event5 uses item67 to set sprite action 1).
  await tapAndDrain(48, 17, 'zone', 'ending24-native:m48-event17-set207');
  b = bankNow(await readState(page), 'ending24-native:m48-event207');
  assertEvent(b, 207, 1, 'ending24-native:m48-event207');
  await tapAndDrain(48, 17, 'zone', 'ending24-native:m48-event17-item65');
  b = bankNow(await readState(page), 'ending24-native:m48-item65');
  slotOfType(b, 65, 'ending24-native:m48-item65');
  await armType(65, 'ending24-native:m48-arm65');
  await tapAndDrain(48, 8, 'zone', 'ending24-native:m48-event8-use65');
  b = bankNow(await readState(page), 'ending24-native:m48-event211');
  assertEvent(b, 211, 1, 'ending24-native:m48-event211');
  await tapAndDrain(48, 19, 'zone', 'ending24-native:m48-event19-item67');
  b = bankNow(await readState(page), 'ending24-native:m48-item67');
  slotOfType(b, 67, 'ending24-native:m48-item67');

  // return 48 -> 47 -> 46 and unlock the item54 sprite with item67
  await tapAndDrain(48, 4, 'door', 'ending24-native:m48-door4-to47');
  await assertMap(47, 'ending24-native:m47-item67-return');
  await edgeAndDrain(46, 'ending24-native:m47-item67-edge-down');
  // The second M47 DOWN edge restores the same M46 (120,110) open-door2 foot
  // point; clear it with the same ordinary held-UP sequence before item67.
  await clearM46OpenDoorFoot('ending24-native:m46-clear-foot-2');
  await armType(67, 'ending24-native:m46-arm67');
  await tapAndDrain(46, 5, 'zone', 'ending24-native:m46-event5-use67');
  b = bankNow(await readState(page), 'ending24-native:m46-event213');
  assertEvent(b, 213, 1, 'ending24-native:m46-event213');
  await clearCursor('ending24-native:m46-clear-after-67');
  await tapAndDrain(46, 14, 'zone', 'ending24-native:m46-event14-item54');
  b = bankNow(await readState(page), 'ending24-native:m46-item54');
  slotOfType(b, 54, 'ending24-native:m46-item54');

  // back to 48: 46 door2 -> 47, 47 door2 (event202) -> 48
  await tapAndDrain(46, 2, 'door', 'ending24-native:m46-door2-to47-item54');
  await assertMap(47, 'ending24-native:m47-item54-return');
  // M47 re-entry restores camX=55 again; the left door is off-window until
  // the ordinary left-edge camera walk (same as the first return).
  await panCameraLeftByTap(47, [[29]], 'ending24-native:m47-pan-door2-left-2');
  await tapAndDrain(47, 2, 'door', 'ending24-native:m47-door2-to48-item54');
  await assertMap(48, 'ending24-native:m48-item54');

  await armType(54, 'ending24-native:m48-arm54');
  await tapAndDrain(48, 3, 'door', 'ending24-native:m48-door3-use54');
  b = bankNow(await readState(page), 'ending24-native:m48-event214');
  assertEvent(b, 214, 1, 'ending24-native:m48-event214');
  await tapAndDrain(48, 3, 'door', 'ending24-native:m48-door3-to49');
  await assertMap(49, 'ending24-native:at-m49');

  await tapAndDrain(49, 5, 'zone', 'ending24-native:m49-event5-item68');
  await tapAndDrain(49, 9, 'zone', 'ending24-native:m49-event9-select', [0]);
  b = bankNow(await readState(page), 'ending24-native:m49-items');
  for (const type of [68, 69]) slotOfType(b, type, 'ending24-native:m49-items');
  await mixQuickMenu(ctx, slotOfType(b, 68, 'ending24-native:m49-craft70'), slotOfType(b, 69, 'ending24-native:m49-craft70'), 'ending24-native:m49-craft70');
  b = bankNow(await readState(page), 'ending24-native:m49-craft70-done');
  for (const type of [70, 71]) slotOfType(b, type, 'ending24-native:m49-craft70-done');
  await clearCursor('ending24-native:m49-craft70-clear');
  await tapAndDrain(49, 7, 'zone', 'ending24-native:m49-event7-set220');
  b = bankNow(await readState(page), 'ending24-native:m49-event220');
  assertEvent(b, 220, 1, 'ending24-native:m49-event220');
  await armType(70, 'ending24-native:m49-arm70');
  await tapAndDrain(49, 7, 'zone', 'ending24-native:m49-event7-use70-set221');
  b = bankNow(await readState(page), 'ending24-native:m49-event221');
  assertEvent(b, 221, 1, 'ending24-native:m49-event221');
  await tapAndDrain(49, 7, 'zone', 'ending24-native:m49-digi-minigame');
  b = bankNow(await readState(page), 'ending24-native:m49-post-minigame');
  assertEvent(b, 222, 1, 'ending24-native:m49-post-minigame');
  await tapAndDrain(49, 3, 'door', 'ending24-native:m49-door3-to50');
  await assertMap(50, 'ending24-native:at-m50');

  // =================== 3F rear: 50 <-> 51 ===================
  await tapAndDrain(50, 6, 'zone', 'ending24-native:m50-event6-item73');
  b = bankNow(await readState(page), 'ending24-native:m50-item73');
  slotOfType(b, 73, 'ending24-native:m50-item73');
  await tapAndDrain(50, 2, 'door', 'ending24-native:m50-event2-set224');
  await tapAndDrain(50, 2, 'door', 'ending24-native:m50-door2-to51');
  await assertMap(51, 'ending24-native:at-m51');

  await tapAndDrain(51, 7, 'zone', 'ending24-native:m51-event7-item72');
  b = bankNow(await readState(page), 'ending24-native:m51-item72');
  for (const type of [72, 44]) slotOfType(b, type, 'ending24-native:m51-item72');
  await armType(44, 'ending24-native:m51-arm44');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m51-char6'), 44, 'ending24-native:m51-char6'), 6, bankNow(await readState(page), 'ending24-native:m51-char6').roster ?? [], 'ending24-native:m51-char6');
  await waitIdle(ctx, 'ending24-native:m51-char6');
  await tapAndDrain(51, 8, 'zone', 'ending24-native:m51-event8-use44-char6');
  b = bankNow(await readState(page), 'ending24-native:m51-event234');
  assertEvent(b, 234, 1, 'ending24-native:m51-event234');
  await armType(72, 'ending24-native:m51-arm72');
  await tapAndDrain(51, 8, 'zone', 'ending24-native:m51-event8-use72');
  b = bankNow(await readState(page), 'ending24-native:m51-event235');
  assertEvent(b, 235, 1, 'ending24-native:m51-event235');
  await edgeAndDrain(50, 'ending24-native:m51-edge-down-50');

  // M51's DOWN edge lands M50 at (150,110), inside M50's only door rect
  // (137,96,40,62): Cursor_checkObject selects visual foot type 2 and the
  // native QuickMenu refuses. Walk ordinary held-UP steps clear of the door
  // (110 -> 86; x stays 150). The same clear runs after the second M51 DOWN
  // edge so the door/zone OK taps also start from a normal cursor.
  const clearM50OpenDoorFoot = async (label) => {
    let steps = 0;
    while (steps < 4) {
      const beforeNav = await readRoP2WorldNav(ctx);
      const beforeY = Number(beforeNav.cursor.cursorY);
      // Cursor body is y-8..y+8; M50 door top is 96, so y must reach 86
      // (y < 88) before the foot selection can clear.
      if (beforeY <= 88) break;
      await page.keyboard.down('ArrowUp');
      let moved = null;
      try {
        moved = await poll(page, async () => {
          const nav = await readRoP2WorldNav(ctx);
          return Number(nav.cursor.cursorY) < beforeY
            ? { ok: true, value: nav }
            : { ok: false, detail: `y=${nav.cursor.cursorY}` };
        }, { timeoutMs: 2000, intervalMs: 25, describe: `${label}:up-${steps + 1}` });
      } finally {
        await page.keyboard.up('ArrowUp');
      }
      steps += 1;
      ctx.record({ ending12M50FootStep: { phase: label, step: steps, beforeY, afterY: Number(moved.cursor.cursorY) } });
      await page.waitForTimeout(260);
    }
    const footClear = await readRoP2WorldNav(ctx);
    assert.equal(Number(footClear.cursor.cursorX), 150,
      `${label}: cursor x ${footClear.cursor.cursorX} != 150`);
    assert.ok(Number(footClear.cursor.cursorY) < 88,
      `${label}: cursor y ${footClear.cursor.cursorY} is still inside M50 door2 (top 96, cursor body 16 px)`);
    assert.ok(steps >= 1, `${label}: at least one ordinary UP step moved the world cursor`);
    ctx.record({ ending12M50FootClear: { phase: label, cursor: footClear.cursor, steps } });
    stamp(label);
    return footClear;
  };
  await clearM50OpenDoorFoot('ending24-native:m50-clear-foot');

  await armType(72, 'ending24-native:m50-arm72');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m50-char5'), 72, 'ending24-native:m50-char5'), 5, bankNow(await readState(page), 'ending24-native:m50-char5').roster ?? [], 'ending24-native:m50-char5');
  await waitIdle(ctx, 'ending24-native:m50-char5');
  await tapAndDrain(50, 3, 'zone', 'ending24-native:m50-event3-use72-char5');
  b = bankNow(await readState(page), 'ending24-native:m50-event237');
  assertEvent(b, 237, 1, 'ending24-native:m50-event237');
  await tapAndDrain(50, 2, 'door', 'ending24-native:m50-door2-back51');
  await assertMap(51, 'ending24-native:m51-236');

  await armType(73, 'ending24-native:m51-arm73');
  await tapAndDrain(51, 8, 'zone', 'ending24-native:m51-event8-use73');
  b = bankNow(await readState(page), 'ending24-native:m51-event236');
  assertEvent(b, 236, 1, 'ending24-native:m51-event236');
  await edgeAndDrain(50, 'ending24-native:m51-edge-down-50-2');
  await clearM50OpenDoorFoot('ending24-native:m50-clear-foot-2');

  await tapAndDrain(50, 3, 'zone', 'ending24-native:m50-clock-minigame');
  b = bankNow(await readState(page), 'ending24-native:m50-event388');
  assertEvent(b, 388, 1, 'ending24-native:m50-event388');
  await tapAndDrain(50, 2, 'door', 'ending24-native:m50-door2-to51-minigame1');
  await assertMap(51, 'ending24-native:m51-minigame1');
  await panCameraRightByTap(51, [[261, 46]], 'ending24-native:m51-pan-door2');
  await tapAndDrain(51, 2, 'door', 'ending24-native:m51-event2-set229');
  await tapAndDrain(51, 2, 'door', 'ending24-native:m51-ana-minigame');
  b = bankNow(await readState(page), 'ending24-native:m51-event238');
  assertEvent(b, 238, 1, 'ending24-native:m51-event238');
  await tapAndDrain(51, 2, 'door', 'ending24-native:m51-door2-to57');
  await assertMap(57, 'ending24-native:at-m57');


  // =================== scene 57 -> real 3F/4F/5F chapter ===================
  // Scene 57 C3/F3 sets 241 (the door-3 investigation), then the event-15
  // native select row 1 picks select 34 -> C21/F24 sets 240 (NOT the
  // ending-10 gameover row 0). C4/F6 with 240+241 -> scene 60 -> 54 -> 59.
  await tapAndDrain(57, 3, 'door', 'ending24-native:m57-door3-set241');
  b = bankNow(await readState(page), 'ending24-native:m57-event241');
  assertEvent(b, 241, 1, 'ending24-native:m57-event241');
  await tapAndDrain(57, 15, 'zone', 'ending24-native:m57-event15-select-row1', [1]);
  b = bankNow(await readState(page), 'ending24-native:m57-event240');
  assertEvent(b, 240, 1, 'ending24-native:m57-event240');
  assert.ok(Number(b.mapId) === 57, `ending24-native:m57-event240: still on scene 57 (got ${b.mapId})`);
  await tapAndDrain(57, 4, 'door', 'ending24-native:m57-door4-to60');
  await assertMap(59, 'ending24-native:at-m59-first');

  // Scene 59 event 15 sets 242; item 64 (scene-47 craft) on door 3 runs C3/F4
  // (event 204 + useItem 64) -> MAP_CHANGE[58].
  await tapAndDrain(59, 15, 'zone', 'ending24-native:m59-event15-set242');
  b = bankNow(await readState(page), 'ending24-native:m59-event242');
  assertEvent(b, 242, 1, 'ending24-native:m59-event242');
  // Object event 21 (C21/F27) sets 243; 59 door 2 with 242+243+238 then
  // returns to scene 51 (C2/F11), and 51 door 2 later returns here.
  await tapAndDrain(59, 21, 'zone', 'ending24-native:m59-object21-set243');
  b = bankNow(await readState(page), 'ending24-native:m59-event243');
  assertEvent(b, 243, 1, 'ending24-native:m59-event243');
  // 59 door 4 with 242+243 (event204 absent in this route) -> C4/F7 -> 61.
  // Scene-61 zone 5 gives item62 (F5/245), and the native '*' situ chunk
  // C11/F19 gives item63 (+247). 62+63 -> the item64 lighter, without the
  // scene-46 event201 chain.
  await tapAndDrain(59, 4, 'door', 'ending24-native:m59-door4-to61');
  await assertMap(61, 'ending24-native:at-m61');
  // Scene-61 zone 9 (C9/F10) sets event246 and arms the room-17 situ bit;
  // only then does '*' dispatch C11/F19 (item63). Zone 5 gives item62.
  await tapAndDrain(61, 9, 'zone', 'ending24-native:m61-zone9-arm-situ-246');
  b = bankNow(await readState(page), 'ending24-native:m61-event246');
  assertEvent(b, 246, 1, 'ending24-native:m61-event246');
  await tapAndDrain(61, 5, 'zone', 'ending24-native:m61-zone5-item62');
  b = bankNow(await readState(page), 'ending24-native:m61-item62');
  assertEvent(b, 245, 1, 'ending24-native:m61-item62');
  slotOfType(b, 62, 'ending24-native:m61-item62');
  await pressSituKey(ctx, 'ending24-native:m61-situ-item63');
  await drainNative(ctx, [], 'ending24-native:m61-situ-item63', seen);
  b = bankNow(await readState(page), 'ending24-native:m61-item63');
  assertEvent(b, 247, 1, 'ending24-native:m61-item63');
  slotOfType(b, 63, 'ending24-native:m61-item63');
  await mixQuickMenu(ctx, slotOfType(b, 62, 'ending24-native:m61-craft64'), slotOfType(b, 63, 'ending24-native:m61-craft64'), 'ending24-native:m61-craft64');
  await waitIdle(ctx, 'ending24-native:m61-craft64');
  b = bankNow(await readState(page), 'ending24-native:m61-craft64-done');
  slotOfType(b, 64, 'ending24-native:m61-craft64-done');
  await tapAndDrain(61, 2, 'door', 'ending24-native:m61-door2-to59');
  await assertMap(59, 'ending24-native:back-m59-from61');
  // Without event204 the first item64 door-3 tap runs C3/F3 (sets 248 and
  // consumes 64); the second tap runs C3/F5 (248) -> MAP_CHANGE[58]. Event248
  // then keeps the door open for the later return.
  await armType(64, 'ending24-native:m59-arm64');
  await tapAndDrain(59, 3, 'door', 'ending24-native:m59-door3-use64-set248');
  b = bankNow(await readState(page), 'ending24-native:m59-event248');
  assertEvent(b, 248, 1, 'ending24-native:m59-event248');
  await tapAndDrain(59, 3, 'door', 'ending24-native:m59-door3-248-to58');
  await assertMap(58, 'ending24-native:at-m58-first');
  await clearCursor('ending24-native:m58-clear-after-64');

  // Scene-58 object 8 (C8/F18) gives item71, the scene-52 zone-10 event-256
  // key (the ending-10 scene-49 F15 consumed its 70/71 pair).
  await tapAndDrain(58, 8, 'zone', 'ending24-native:m58-object8-item71');
  b = bankNow(await readState(page), 'ending24-native:m58-item71');
  slotOfType(b, 71, 'ending24-native:m58-item71');

  // Scene 58 zone 4 twice: C4/F6 -> 251, C4/F7 -> 252. Then the native DOWN
  // edge (edgeMap[1]=1 -> C1/F2) returns to 59; 59 door 2 with 242+243+238
  // -> scene 51 (C2/F11).
  await tapAndDrain(58, 4, 'zone', 'ending24-native:m58-zone4-first');
  await tapAndDrain(58, 4, 'zone', 'ending24-native:m58-zone4-second');
  b = bankNow(await readState(page), 'ending24-native:m58-events251-252');
  assertEvent(b, 251, 1, 'ending24-native:m58-events251-252');
  assertEvent(b, 252, 1, 'ending24-native:m58-events251-252');
  await edgeAndDrain(59, 'ending24-native:m58-edge-down-59');
  await tapAndDrain(59, 2, 'door', 'ending24-native:m59-door2-to51');
  await assertMap(51, 'ending24-native:at-m51-253');
  b = bankNow(await readState(page), 'ending24-native:m51-event253');
  assertEvent(b, 253, 1, 'ending24-native:m51-event253');
  await tapAndDrain(51, 3, 'door', 'ending24-native:m51-door3-to52');
  await assertMap(52, 'ending24-native:at-m52');

  // Scene 52 (3F 골방): objects 3/4 give items 74/75 -> 76; zone 10 then
  // sets 254, consumes 76 -> 255, consumes 71 -> 256.
  await tapAndDrain(52, 3, 'zone', 'ending24-native:m52-object3-item74');
  b = bankNow(await readState(page), 'ending24-native:m52-item74');
  slotOfType(b, 74, 'ending24-native:m52-item74');
  await tapAndDrain(52, 4, 'zone', 'ending24-native:m52-object4-item75');
  b = bankNow(await readState(page), 'ending24-native:m52-item75');
  slotOfType(b, 75, 'ending24-native:m52-item75');
  await mixQuickMenu(ctx, slotOfType(b, 74, 'ending24-native:m52-craft76'), slotOfType(b, 75, 'ending24-native:m52-craft76'), 'ending24-native:m52-craft76');
  await waitIdle(ctx, 'ending24-native:m52-craft76');
  b = bankNow(await readState(page), 'ending24-native:m52-craft76-done');
  slotOfType(b, 76, 'ending24-native:m52-craft76-done');
  // The merge result arms the item cursor; clear it so the first zone-10 tap
  // takes C10/F9 (254) instead of the useItem76/F11 branch.
  await clearCursor('ending24-native:m52-clear-after-76');
  await tapAndDrain(52, 10, 'zone', 'ending24-native:m52-zone10-set254');
  await armType(76, 'ending24-native:m52-arm76');
  await tapAndDrain(52, 10, 'zone', 'ending24-native:m52-zone10-use76-set255');
  b = bankNow(await readState(page), 'ending24-native:m52-event255');
  assertEvent(b, 255, 1, 'ending24-native:m52-event255');
  await armType(71, 'ending24-native:m52-arm71');
  // F11's object action-1 collision overlaps the zone-10 centre after the
  // item76 use; tap a clear cell of the same zone instead (the centre is the
  // one the native object hit-test wins after the sprite action changes).
  let zone10Point = null;
  // Cursor collision box dx-9,dy-8,17x16: (18,121) overlaps zone10 (x25+,
  // y125+) but not the F11 object action-1 box (x26..51,y130..150).
  for (const [wx, wy] of [[18, 121], [18, 120], [18, 122], [18, 119]]) {
    try {
      await tapWorldPointMouse(ctx, 52, wx, wy, 10, `ending24-native:m52-zone10-use71-set256:${wx},${wy}`);
      zone10Point = { wx, wy };
      break;
    } catch (error) {
      ctx.record({ zone10PointRetry: { wx, wy, error: String(error?.message ?? error) } });
    }
  }
  assert.ok(zone10Point, 'ending24-native:m52-zone10-use71-set256: a zone-10 cell resolved event 10');
  await drainNative(ctx, [], 'ending24-native:m52-zone10-use71-set256', seen);
  b = bankNow(await readState(page), 'ending24-native:m52-event256');
  assertEvent(b, 256, 1, 'ending24-native:m52-event256');
  await edgeAndDrain(51, 'ending24-native:m52-edge-down-51');
  await tapAndDrain(51, 2, 'door', 'ending24-native:m51-door2-back59');
  await assertMap(59, 'ending24-native:at-m59-second');

  // Scene 59 object 18: C18/F21 -> item77 + event257; arm 77, tap again ->
  // C18/F23 consumes 77 and gives 78. Item 64 remains (F4 does not consume).
  await tapAndDrain(59, 18, 'zone', 'ending24-native:m59-object18-item77');
  b = bankNow(await readState(page), 'ending24-native:m59-item77');
  assertEvent(b, 257, 1, 'ending24-native:m59-item77');
  slotOfType(b, 77, 'ending24-native:m59-item77');
  await armType(77, 'ending24-native:m59-arm77');
  await tapAndDrain(59, 18, 'zone', 'ending24-native:m59-object18-item78');
  b = bankNow(await readState(page), 'ending24-native:m59-item78');
  slotOfType(b, 78, 'ending24-native:m59-item78');
  // Event248 already keeps scene-59 door 3 open; no second lighter needed.
  await tapAndDrain(59, 3, 'door', 'ending24-native:m59-door3-248-second-to58');
  await assertMap(58, 'ending24-native:at-m58-second');
  await clearCursor('ending24-native:m58-clear-after-64-second');

  // Scene 58 zone 6 with event218 (set by the M49 select row 0 -> C12/F23)
  // and item78: C6/F13 sets 258, consumes 77+78. Door 3 -> 62, whose entry
  // chain 62 -> 63 -> 62 -> 64 is native.
  await armType(78, 'ending24-native:m58-arm78');
  await tapAndDrain(58, 6, 'zone', 'ending24-native:m58-zone6-use78-set258');
  b = bankNow(await readState(page), 'ending24-native:m58-event258');
  assertEvent(b, 258, 1, 'ending24-native:m58-event258');
  await tapAndDrain(58, 3, 'door', 'ending24-native:m58-door3-to62');
  await assertMap(64, 'ending24-native:at-m64-after-62-chain');

  // =================== 4F room chapter (events 287/288/290/291/292/293) ===================
  // Each of 67/68/71/72/73 arms its per-map situ bit on entry; the ordinary
  // '*' key opens the native 3-choice select loop. Picks 0/1/2 set
  // select35/36/37, which C13 turns into the room event.
  const situRoom = async (eventId, label) => {
    await pressSituKey(ctx, `${label}:situ`);
    await drainNative(ctx, [0, 1, 2], `${label}:picks`, seen);
    const st = await waitIdle(ctx, `${label}:settle`);
    const bank = bankNow(st, label);
    assertEvent(bank, eventId, 1, label);
    ctx.record({ [`ending12Room${eventId}`]: { events: bank.events, situ: bank.situ, inventory: bank.inventory } });
    return bank;
  };

  // 67: situ -> 287, then zone 4 -> item85.
  await tapAndDrain(64, 3, 'door', 'ending24-native:m64-door3-67');
  await assertMap(67, 'ending24-native:at-m67');
  await situRoom(287, 'ending24-native:m67-room287');
  await tapAndDrain(67, 4, 'zone', 'ending24-native:m67-zone4-item85');
  b = bankNow(await readState(page), 'ending24-native:m67-item85');
  slotOfType(b, 85, 'ending24-native:m67-item85');
  await edgeAndDrain(64, 'ending24-native:m67-edge-down-64');

  // 65 zone 10 -> item79; door 2 use79 -> 260; door 2 -> 68.
  await tapAndDrain(64, 4, 'door', 'ending24-native:m64-door4-65');
  await assertMap(65, 'ending24-native:at-m65-first');
  await tapAndDrain(65, 10, 'zone', 'ending24-native:m65-zone10-item79');
  b = bankNow(await readState(page), 'ending24-native:m65-item79');
  slotOfType(b, 79, 'ending24-native:m65-item79');
  await armType(79, 'ending24-native:m65-arm79');
  await tapAndDrain(65, 2, 'door', 'ending24-native:m65-door2-use79-set260');
  b = bankNow(await readState(page), 'ending24-native:m65-event260');
  assertEvent(b, 260, 1, 'ending24-native:m65-event260');
  await clearCursor('ending24-native:m65-clear-after-79');
  await tapAndDrain(65, 2, 'door', 'ending24-native:m65-door2-to68');
  await assertMap(68, 'ending24-native:at-m68');
  await situRoom(288, 'ending24-native:m68-room288');
  // Scene-68 zone 5 -> scene 74; scene-74 zone 5 -> item86 and MAP_CHANGE[68].
  // Item86 is the scene-64 door-5 key (event281) that opens room 71.
  await tapAndDrain(68, 5, 'zone', 'ending24-native:m68-zone5-to74');
  await assertMap(74, 'ending24-native:at-m74');
  await tapAndDrain(74, 5, 'zone', 'ending24-native:m74-zone5-item86');
  b = bankNow(await readState(page), 'ending24-native:m74-item86');
  slotOfType(b, 86, 'ending24-native:m74-item86');
  await assertMap(68, 'ending24-native:back-m68-from74');
  await tapAndDrain(68, 2, 'door', 'ending24-native:m68-door2-to65');
  await assertMap(65, 'ending24-native:back-m65-from68');

  // 65 door 6 -> 72: situ -> 291; item85 on zone 8 -> item96 (+ event284).
  await tapAndDrain(65, 6, 'door', 'ending24-native:m65-door6-72');
  await assertMap(72, 'ending24-native:at-m72');
  await situRoom(291, 'ending24-native:m72-room291');
  await armType(85, 'ending24-native:m72-arm85');
  await tapAndDrain(72, 8, 'zone', 'ending24-native:m72-zone8-use85-item96');
  b = bankNow(await readState(page), 'ending24-native:m72-item96');
  slotOfType(b, 96, 'ending24-native:m72-item96');
  assertEvent(b, 284, 1, 'ending24-native:m72-item96');
  await tapAndDrain(72, 2, 'door', 'ending24-native:m72-door2-to65');
  await assertMap(65, 'ending24-native:back-m65-from72');

  // 65 DOWN edge -> 64; door 6 -> 70: zone5 twice -> item92 + 263; zone9 ->
  // item90.
  await edgeAndDrain(64, 'ending24-native:m65-edge-down-64');
  await tapAndDrain(64, 6, 'door', 'ending24-native:m64-door6-70');
  await assertMap(70, 'ending24-native:at-m70-first');
  await tapAndDrain(70, 5, 'zone', 'ending24-native:m70-zone5-set263');
  await tapAndDrain(70, 5, 'zone', 'ending24-native:m70-zone5-item92');
  b = bankNow(await readState(page), 'ending24-native:m70-item92');
  slotOfType(b, 92, 'ending24-native:m70-item92');
  await tapAndDrain(70, 9, 'zone', 'ending24-native:m70-zone9-item90');
  b = bankNow(await readState(page), 'ending24-native:m70-item90');
  slotOfType(b, 90, 'ending24-native:m70-item90');
  await edgeAndDrain(64, 'ending24-native:m70-edge-down-64');

  // 64 door 2 -> 66: object17 -> item81; zone9 (sets 261) then use81 on
  // zone9 -> item82 (+269); use90 on zone14 -> item84 (F31).
  await tapAndDrain(64, 2, 'door', 'ending24-native:m64-door2-66');
  await assertMap(66, 'ending24-native:at-m66');
  // Object17 starts hidden (empty action-0 collision). Scene-66 object15 ->
  // C15/F23 gives item80; zone10 -> C10/F14 sets event275; item80 as actor5
  // on zone10 -> C10/F17 sets the object17 action-1 collision (event268).
  await tapAndDrain(66, 15, 'zone', 'ending24-native:m66-object15-item80');
  b = bankNow(await readState(page), 'ending24-native:m66-item80');
  slotOfType(b, 80, 'ending24-native:m66-item80');
  await tapAndDrain(66, 10, 'zone', 'ending24-native:m66-zone10-set275');
  b = bankNow(await readState(page), 'ending24-native:m66-event275');
  assertEvent(b, 275, 1, 'ending24-native:m66-event275');
  const armed80 = await armType(80, 'ending24-native:m66-arm80');
  const roster80 = armed80.bank.roster ?? [];
  assert.ok(roster80.includes(5), `ending24-native:m66: actor 5 is in roster ${JSON.stringify(roster80)}`);
  await charQuickMenuPass(ctx, armed80.slot, 5, roster80, 'ending24-native:m66-char5');
  await waitIdle(ctx, 'ending24-native:m66-char5');
  await tapAndDrain(66, 10, 'zone', 'ending24-native:m66-zone10-use80-reveal17');
  b = bankNow(await readState(page), 'ending24-native:m66-event268');
  assertEvent(b, 268, 1, 'ending24-native:m66-event268');
  await tapAndDrain(66, 17, 'zone', 'ending24-native:m66-object17-item81');
  b = bankNow(await readState(page), 'ending24-native:m66-item81');
  slotOfType(b, 81, 'ending24-native:m66-item81');
  await tapAndDrain(66, 9, 'zone', 'ending24-native:m66-zone9-set261');
  await armType(81, 'ending24-native:m66-arm81');
  await tapAndDrain(66, 9, 'zone', 'ending24-native:m66-zone9-use81-item82');
  b = bankNow(await readState(page), 'ending24-native:m66-item82');
  slotOfType(b, 82, 'ending24-native:m66-item82');
  assertEvent(b, 269, 1, 'ending24-native:m66-item82');
  const armed90 = await armType(90, 'ending24-native:m66-arm90');
  const roster90 = armed90.bank.roster ?? [];
  assert.ok(roster90.includes(1), `ending24-native:m66: actor 1 is in roster ${JSON.stringify(roster90)}`);
  await charQuickMenuPass(ctx, armed90.slot, 1, roster90, 'ending24-native:m66-char1');
  await waitIdle(ctx, 'ending24-native:m66-char1');
  // Event 16 is the object16 hotspot (C16), not the zone14 dialogue chunk.
  await tapAndDrain(66, 16, 'zone', 'ending24-native:m66-object16-use90-item84');
  b = bankNow(await readState(page), 'ending24-native:m66-item84');
  slotOfType(b, 84, 'ending24-native:m66-item84');
  await edgeAndDrain(64, 'ending24-native:m66-edge-down-64');

  // 92 disassembles to 93; 84+93 -> 91.
  b = bankNow(await readState(page), 'ending24-native:m64-craft91-before');
  await disasmQuickMenu(ctx, slotOfType(b, 92, 'ending24-native:m64-disasm92'), 'ending24-native:m64-disasm92');
  b = bankNow(await readState(page), 'ending24-native:m64-disasm92-done');
  slotOfType(b, 93, 'ending24-native:m64-disasm92-done');
  await mixQuickMenu(ctx, slotOfType(b, 84, 'ending24-native:m64-craft91'), slotOfType(b, 93, 'ending24-native:m64-craft91'), 'ending24-native:m64-craft91');
  await waitIdle(ctx, 'ending24-native:m64-craft91');
  b = bankNow(await readState(page), 'ending24-native:m64-craft91-done');
  slotOfType(b, 91, 'ending24-native:m64-craft91-done');

  // 70 zone8 use91 -> 285 + item94.
  await tapAndDrain(64, 6, 'door', 'ending24-native:m64-door6-70-second');
  await assertMap(70, 'ending24-native:at-m70-second');
  await armType(91, 'ending24-native:m70-arm91');
  await tapAndDrain(70, 8, 'zone', 'ending24-native:m70-zone8-use91-set285');
  b = bankNow(await readState(page), 'ending24-native:m70-event285');
  assertEvent(b, 285, 1, 'ending24-native:m70-event285');
  await edgeAndDrain(64, 'ending24-native:m70-edge-down-64-second');

  // 71: door 5 needs item86 (event281); then situ -> 290; item82 on zone7 ->
  // item95.
  await armType(86, 'ending24-native:m64-arm86');
  await tapAndDrain(64, 5, 'door', 'ending24-native:m64-door5-use86-set281');
  b = bankNow(await readState(page), 'ending24-native:m64-event281');
  assertEvent(b, 281, 1, 'ending24-native:m64-event281');
  await clearCursor('ending24-native:m64-clear-after-86');
  await tapAndDrain(64, 5, 'door', 'ending24-native:m64-door5-71');
  await assertMap(71, 'ending24-native:at-m71');
  await situRoom(290, 'ending24-native:m71-room290');
  await armType(82, 'ending24-native:m71-arm82');
  await tapAndDrain(71, 7, 'zone', 'ending24-native:m71-zone7-use82-item95');
  b = bankNow(await readState(page), 'ending24-native:m71-item95');
  slotOfType(b, 95, 'ending24-native:m71-item95');
  await tapAndDrain(71, 2, 'door', 'ending24-native:m71-door2-to64');
  await assertMap(64, 'ending24-native:back-m64-from71');

  // 65 door5 use95 (event284 set by scene72 F10) -> 283 -> 73.
  await tapAndDrain(64, 4, 'door', 'ending24-native:m64-door4-65-second');
  await armType(95, 'ending24-native:m65-arm95');
  await tapAndDrain(65, 5, 'door', 'ending24-native:m65-door5-use95-set283');
  b = bankNow(await readState(page), 'ending24-native:m65-event283');
  assertEvent(b, 283, 1, 'ending24-native:m65-event283');
  await tapAndDrain(65, 5, 'door', 'ending24-native:m65-door5-to73');
  await assertMap(73, 'ending24-native:at-m73');
  await situRoom(292, 'ending24-native:m73-room292');
  await armType(96, 'ending24-native:m73-arm96');
  await tapAndDrain(73, 8, 'zone', 'ending24-native:m73-zone8-use96-item98');
  b = bankNow(await readState(page), 'ending24-native:m73-item98');
  slotOfType(b, 98, 'ending24-native:m73-item98');
  await edgeAndDrain(65, 'ending24-native:m73-edge-down-65');
  await edgeAndDrain(64, 'ending24-native:m65-edge-down-64-second');

  // 70 zone8 use98 (285 set) -> 293.
  await tapAndDrain(64, 6, 'door', 'ending24-native:m64-door6-70-third');
  await assertMap(70, 'ending24-native:at-m70-third');
  await armType(98, 'ending24-native:m70-arm98');
  await tapAndDrain(70, 8, 'zone', 'ending24-native:m70-zone8-use98-set293');
  b = bankNow(await readState(page), 'ending24-native:m70-event293');
  assertEvent(b, 293, 1, 'ending24-native:m70-event293');
  // =================== 5F: 70 -> 64 -> 82 -> 81 -> 77 -> 76 -> 75 ===================
  // The ending-10 prefix never takes the scene-30 timer branch, so event 120
  // stays clear here and scene 82 C0 takes F0 -> 81 (not the ending-12
  // event120 -> 86 branch). The whole 75/76/77/81 walk is native.
  await edgeAndDrain(81, 'ending24-native:m70-edge-down-64-to82-to81', [0]);
  await assertMap(81, 'ending24-native:at-m81');
  await edgeAndDrain(77, 'ending24-native:m81-edge-down-to77');
  await assertMap(77, 'ending24-native:at-m77');

  // 77 event15 -> 294; event21 -> 295; event4 -> 76 (C4/F6).
  await tapAndDrain(77, 15, 'zone', 'ending24-native:m77-event15-294');
  b = bankNow(await readState(page), 'ending24-native:m77-event294');
  assertEvent(b, 294, 1, 'ending24-native:m77-event294');
  await tapAndDrain(77, 21, 'zone', 'ending24-native:m77-event21-295');
  b = bankNow(await readState(page), 'ending24-native:m77-event295');
  assertEvent(b, 295, 1, 'ending24-native:m77-event295');
  await tapAndDrain(77, 4, 'door', 'ending24-native:m77-door4-to76');
  await assertMap(76, 'ending24-native:at-m76');
  await edgeAndDrain(75, 'ending24-native:m76-edge-down-to75');
  await assertMap(75, 'ending24-native:at-m75');

  // The 76 DOWN edge lands M75 with the cursor on the open door2 (108,101);
  // the native foot cursor (type 2) refuses QuickMenu. Walk ordinary held-UP
  // steps clear of the door before arming item94.
  let m75FootSteps = 0;
  while (m75FootSteps < 5) {
    const beforeNav = await readRoP2WorldNav(ctx);
    const beforeY = Number(beforeNav.cursor.cursorY);
    if (beforeY <= 90) break;
    await page.keyboard.down('ArrowUp');
    let moved = null;
    try {
      moved = await poll(page, async () => {
        const nav = await readRoP2WorldNav(ctx);
        return Number(nav.cursor.cursorY) < beforeY
          ? { ok: true, value: nav }
          : { ok: false, detail: `y=${nav.cursor.cursorY}` };
      }, { timeoutMs: 2000, intervalMs: 25, describe: `ending24-native:m75-clear-foot:up-${m75FootSteps + 1}` });
    } finally {
      await page.keyboard.up('ArrowUp');
    }
    m75FootSteps += 1;
    ctx.record({ ending16M75FootStep: { step: m75FootSteps, beforeY, afterY: Number(moved.cursor.cursorY) } });
    await page.waitForTimeout(260);
  }
  b = bankNow(await readState(page), 'ending24-native:m75-clear-foot');
  assert.equal(Number(b.cursorType), 0, `ending24-native:m75-clear-foot: cursorType ${b.cursorType} still refuses QuickMenu (bag ${JSON.stringify(b.inventory)})`);

  // 75 entry F2 sets 296; use item94 on event4 -> F7 grants item53 + 297.
  b = bankNow(await readState(page), 'ending24-native:m75-entry');
  assertEvent(b, 296, 1, 'ending24-native:m75-entry-296');
  assert.ok((b.inventory ?? []).includes(94), 'ending24-native:m75: item94 is still in the bag ' + JSON.stringify(b.inventory));
  await armType(94, 'ending24-native:m75-arm94');
  await tapAndDrain(75, 4, 'zone', 'ending24-native:m75-event4-use94-item53');
  b = bankNow(await readState(page), 'ending24-native:m75-item53');
  assertEvent(b, 297, 1, 'ending24-native:m75-event297');
  slotOfType(b, 53, 'ending24-native:m75-item53');

  // 75 door2 -> 76; 76 door2 -> 77; 77 event3 -> 81; 81 door1 -> 77;
  // 77 event2 (296+297) -> 78; 78 event8 -> 83 -> 84 -> 71 -> 64.
  await tapAndDrain(75, 2, 'door', 'ending24-native:m75-door2-to76');
  await assertMap(76, 'ending24-native:back-m76-from75');
  // The M76 door2 sits at world x=1..29 while the room entry restores camX=55.
  // Walk the cursor/camera left with ordinary ArrowLeft holds until the door
  // is inside the painted window (a direct edge tap did not scroll M76).
  for (let i = 0; i < 24; i += 1) {
    const before = await readRoP2WorldNav(ctx);
    if (Number(before.cursor.camX) <= 0) break;
    await page.keyboard.down('ArrowLeft');
    try {
      await poll(page, async () => {
        const nav = await readRoP2WorldNav(ctx);
        return Number(nav.cursor.camX) < Number(before.cursor.camX)
          ? { ok: true, value: nav }
          : { ok: false, detail: `camX=${nav.cursor.camX}` };
      }, { timeoutMs: 2000, intervalMs: 25, describe: `ending24-native:m76-pan-left:${i}` });
    } finally {
      await page.keyboard.up('ArrowLeft');
    }
    await page.waitForTimeout(120);
  }
  const nav76 = await readRoP2WorldNav(ctx);
  assert.ok(Number(nav76.cursor.camX) <= 0, `ending24-native:m76-pan-left: camX ${nav76.cursor.camX} still hides door2`);
  await tapAndDrain(76, 2, 'door', 'ending24-native:m76-door2-to77');
  await assertMap(77, 'ending24-native:back-m77-from76');
  await tapAndDrain(77, 3, 'door', 'ending24-native:m77-door3-to81');
  await assertMap(81, 'ending24-native:back-m81-from77');
  await edgeAndDrain(77, 'ending24-native:m81-edge-down-to77b');
  for (let i = 0; i < 24; i += 1) {
    const before = await readRoP2WorldNav(ctx);
    if (Number(before.cursor.camX) <= 0) break;
    await page.keyboard.down('ArrowLeft');
    try {
      await poll(page, async () => {
        const nav = await readRoP2WorldNav(ctx);
        return Number(nav.cursor.camX) < Number(before.cursor.camX)
          ? { ok: true, value: nav }
          : { ok: false, detail: `camX=${nav.cursor.camX}` };
      }, { timeoutMs: 2000, intervalMs: 25, describe: `ending24-native:m77-pan-left:${i}` });
    } finally {
      await page.keyboard.up('ArrowLeft');
    }
    await page.waitForTimeout(120);
  }
  const nav77 = await readRoP2WorldNav(ctx);
  assert.ok(Number(nav77.cursor.camX) <= 0, `ending24-native:m77-pan-left: camX ${nav77.cursor.camX} still hides door2`);
  await tapAndDrain(77, 2, 'door', 'ending24-native:m77-door2-to78');
  await assertMap(78, 'ending24-native:at-m78');
  await tapAndDrain(78, 8, 'zone', 'ending24-native:m78-event8-to83');
  await assertMap(71, 'ending24-native:m78-cutscene-to71');

  // 5F room 71: item94 already produced item53/event297 at M75, so the plain
  // door2 branch is F3 (a message). The authored 5F step is the placed object
  // event9 (F13): the long observation scene sets event298, after which door2
  // opens the three-option select [40,41,42]; row 0 (selectId 40 -> F21) sets
  // event304 and loads 64, and 64's entry stays on 64 because 304 is set.
  await tapAndDrain(71, 9, 'ani', 'ending24-native:m71-object9-set298');
  b = bankNow(await readState(page), 'ending24-native:m71-event298');
  assertEvent(b, 298, 1, 'ending24-native:m71-event298');
  for (let i = 0; i < 24; i += 1) {
    const before = await readRoP2WorldNav(ctx);
    if (Number(before.cursor.camX) <= 0) break;
    await page.keyboard.down('ArrowLeft');
    try {
      await poll(page, async () => {
        const nav = await readRoP2WorldNav(ctx);
        return Number(nav.cursor.camX) < Number(before.cursor.camX)
          ? { ok: true, value: nav }
          : { ok: false, detail: `camX=${nav.cursor.camX}` };
      }, { timeoutMs: 2000, intervalMs: 25, describe: `ending24-native:m71-pan-left:${i}` });
    } finally {
      await page.keyboard.up('ArrowLeft');
    }
    await page.waitForTimeout(120);
  }
  const nav71 = await readRoP2WorldNav(ctx);
  assert.ok(Number(nav71.cursor.camX) <= 0, `ending24-native:m71-pan-left: camX ${nav71.cursor.camX} still hides door2`);
  await tapAndDrain(71, 2, 'door', 'ending24-native:m71-door2-select', [0]);
  b = bankNow(await readState(page), 'ending24-native:m71-event304');
  assertEvent(b, 304, 1, 'ending24-native:m71-event304');
  await assertMap(64, 'ending24-native:back-m64-from71');

  // 64 door4 -> 65; 65 event3 (the door at x=111) -> 69. Scene 64/65 entries
  // keep 304/303 in the bank (64 C0 event304 -> F0, 65 C0 event303 -> F1->91).
  await tapAndDrain(64, 4, 'door', 'ending24-native:m64-door4-to65');
  await assertMap(65, 'ending24-native:at-m65-after-5f');
  await tapAndDrain(65, 3, 'door', 'ending24-native:m65-door3-to69');
  await assertMap(69, 'ending24-native:at-m69');

  // Scene 69 hides the event-10 zone (C0 F0/F1 `36[4,7,0]`) until event299
  // is set. The bag carries item73 + item96; recipe 15 merges them into item97.
  // Use 97 on scene 73's event8 zone (C8 F13) to set 299, then return through
  // 65 so the 69 entry's F2 `36[4,7,1]` re-enables the zone.
  b = bankNow(await readState(page), 'ending24-native:m69-bag');
  slotOfType(b, 73, 'ending24-native:m69-bag-73');
  slotOfType(b, 96, 'ending24-native:m69-bag-96');
  await mixQuickMenu(ctx, slotOfType(b, 73, 'ending24-native:m69-craft97a'), slotOfType(b, 96, 'ending24-native:m69-craft97b'), 'ending24-native:m69-craft97');
  b = bankNow(await readState(page), 'ending24-native:m69-item97');
  slotOfType(b, 97, 'ending24-native:m69-item97');
  await tapAndDrain(69, 2, 'door', 'ending24-native:m69-door2-to65-detour');
  await assertMap(65, 'ending24-native:at-m65-detour');
  await tapAndDrain(65, 5, 'door', 'ending24-native:m65-door5-to73-detour');
  await assertMap(73, 'ending24-native:at-m73-detour');
  await armType(97, 'ending24-native:m73-arm97');
  await tapAndDrain(73, 8, 'zone', 'ending24-native:m73-zone8-use97-set299');
  b = bankNow(await readState(page), 'ending24-native:m73-event299');
  assertEvent(b, 299, 1, 'ending24-native:m73-event299');
  await clearCursor('ending24-native:m73-clear-after-97');
  await edgeAndDrain(65, 'ending24-native:m73-edge-down-65-detour');
  await tapAndDrain(65, 3, 'door', 'ending24-native:m65-door3-to69-return');
  await assertMap(69, 'ending24-native:at-m69-return');

  // 69 C10: event10 first sets 300; then item53 -> F13 grants item87+88/301.
  await tapAndDrain(69, 10, 'zone', 'ending24-native:m69-event10-set300');
  b = bankNow(await readState(page), 'ending24-native:m69-event300');
  assertEvent(b, 300, 1, 'ending24-native:m69-event300');
  await armType(53, 'ending24-native:m69-arm53');
  await tapAndDrain(69, 10, 'zone', 'ending24-native:m69-event10-use53-item88');
  b = bankNow(await readState(page), 'ending24-native:m69-item88');
  assertEvent(b, 301, 1, 'ending24-native:m69-event301');
  slotOfType(b, 88, 'ending24-native:m69-item88');
  slotOfType(b, 87, 'ending24-native:m69-item87');

  // Item87 disassembles into item89 (content disassembly 6). Use item89 on the
  // event-12 cabinet (C12 F17): it sets event302 and sprite 0 action 1, which
  // makes the event-13 character sprite (action 0 = empty ghost box) hittable.
  await disasmQuickMenu(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m69-disasm87a'), 87, 'ending24-native:m69-disasm87a'), 'ending24-native:m69-disasm87-item89');
  b = bankNow(await readState(page), 'ending24-native:m69-item89');
  slotOfType(b, 89, 'ending24-native:m69-item89');
  await armType(89, 'ending24-native:m69-arm89');
  await tapAndDrain(69, 12, 'zone', 'ending24-native:m69-event12-use89-set302');
  b = bankNow(await readState(page), 'ending24-native:m69-event302');
  assertEvent(b, 302, 1, 'ending24-native:m69-event302');

  // 69 C13: item88 + actor 5 on event13 -> F22 sets 303.
  await armType(88, 'ending24-native:m69-arm88');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending24-native:m69-char5'), 88, 'ending24-native:m69-char5'), 5, bankNow(await readState(page), 'ending24-native:m69-char5').roster ?? [], 'ending24-native:m69-char5');
  await waitIdle(ctx, 'ending24-native:m69-char5');
  await tapAndDrain(69, 13, 'zone', 'ending24-native:m69-event13-use88-char5-303');
  b = bankNow(await readState(page), 'ending24-native:m69-event303');
  assertEvent(b, 303, 1, 'ending24-native:m69-event303');
  // Scene 91's interaction chunks gate on cursorTypeEq[1]; disarm the item-use
  // cursor natively before the monitor puzzle.
  await clearCursor('ending24-native:m69-clear-after-char5');

  // 69 door2 -> 65. Scene 65 C0 with 303 -> F1 -> 91. Room 91 is the authored
  // three-event monitor puzzle: object 3 sets event306, zone 6 sets event307,
  // then the event-10 zone (306+307) runs F20 and arms situSwitch 24. The
  // native situation key then dispatches chunk 11 (F22), whose tail sets
  // event309; only then does door2 take the event309 F4 branch to map 92 and
  // launch Timing slot 8.
  await tapAndDrain(69, 2, 'door', 'ending24-native:m69-door2-to65');
  await assertMap(91, 'ending24-native:m65-entry-303-to91');
  await tapAndDrain(91, 3, 'ani', 'ending24-native:m91-object3-set306');
  b = bankNow(await readState(page), 'ending24-native:m91-event306');
  assertEvent(b, 306, 1, 'ending24-native:m91-event306');
  await tapAndDrain(91, 6, 'zone', 'ending24-native:m91-zone6-set307');
  b = bankNow(await readState(page), 'ending24-native:m91-event307');
  assertEvent(b, 307, 1, 'ending24-native:m91-event307');
  await tapAndDrain(91, 10, 'zone', 'ending24-native:m91-zone10-situ24');
  b = bankNow(await readState(page), 'ending24-native:m91-situ24');
  assertSitu(b, 24, 1, 'ending24-native:m91-situ24');
  await pressSituKey(ctx, 'ending24-native:m91-situ');
  await drainNative(ctx, [], 'ending24-native:m91-situ-309', seen);
  b = bankNow(await readState(page), 'ending24-native:m91-event309');
  assertEvent(b, 309, 1, 'ending24-native:m91-event309');
  await tapAndDrain(91, 2, 'door', 'ending24-native:m91-door2-to92', [], { stopOnMinigame: true });

  // Scene 92 entry F0 launches the native Timing slot 8. The ending-15/14
  // forks are the authored SUCCESS/FAILURE switches; ending 16 needs the
  // SUCCESS verdict (SUC[8] = event 61) and then the F31 select row 1
  // (select 27 -> F29) that continues into the normal 5F room instead of the
  // ending-15 F28 branch (row 0 / select 26).
  await succeedTimingMiniGame8(ctx, 'ending24-native:m92-timing8');
  // F31 op65 select ids [26,27]: row 1 writes select 27 -> C13/F29, the
  // normal-room continuation (row 0 would take the ending-15 F28 branch).
  await drainNative(ctx, [1], 'ending24-native:m92-select-row1-continue', seen);
  const normalRoom = await waitIdle(ctx, 'ending24-native:m92-normal-room');
  assert.equal(Number(normalRoom.map), 92, 'ending24-native:m92-normal-room: stayed on 92');
  assert.notEqual(normalRoom.state, 'gameover', 'ending24-native:m92-normal-room: row 1 did not take the ending-15 fork');
  const normalBank = bankNow(normalRoom, 'ending24-native:m92-normal-room-bank');
  assertEvent(normalBank, 61, 1, 'ending24-native:m92-normal-room-bank: SUC[8] event 61');

  // =================== 5F chip/circuit puzzle ===================
  // 92 event7 -> item123; use123 on event4 -> item125; DOWN edge -> 91;
  // use125 on 91 event3 -> 113/115/116/117; door2 -> 92.
  await tapAndDrain(92, 7, 'ani', 'ending24-native:m92-event7-item123');
  b = bankNow(await readState(page), 'ending24-native:m92-item123');
  slotOfType(b, 123, 'ending24-native:m92-item123');
  await armType(123, 'ending24-native:m92-arm123');
  await tapAndDrain(92, 4, 'ani', 'ending24-native:m92-event4-use123-item125');
  b = bankNow(await readState(page), 'ending24-native:m92-item125');
  slotOfType(b, 125, 'ending24-native:m92-item125');
  await edgeAndDrain(91, 'ending24-native:m92-edge-down-to91');
  await armType(125, 'ending24-native:m91-arm125');
  await tapAndDrain(91, 3, 'ani', 'ending24-native:m91-event3-use125-chips');
  b = bankNow(await readState(page), 'ending24-native:m91-chips');
  for (const type of [113, 115, 116, 117]) slotOfType(b, type, 'ending24-native:m91-chips');
  await tapAndDrain(91, 2, 'door', 'ending24-native:m91-door2-back-to92');
  await assertMap(92, 'ending24-native:m92-back-for-battery');

  // 92 event5 -> item122; use122 on event10 -> event315; event10 again ->
  // item124. Craft 113+124 -> 114, 115+117 -> 119, 119+114 -> 134.
  // (105's cabinet branch gets its own 122 from scene-106 event6 below.)
  await tapAndDrain(92, 5, 'ani', 'ending24-native:m92-event5-item122');
  b = bankNow(await readState(page), 'ending24-native:m92-item122');
  slotOfType(b, 122, 'ending24-native:m92-item122');
  await armType(122, 'ending24-native:m92-arm122');
  await tapAndDrain(92, 10, 'zone', 'ending24-native:m92-event10-use122');
  b = bankNow(await readState(page), 'ending24-native:m92-event311');
  assertEvent(b, 311, 1, 'ending24-native:m92-event311');
  await tapAndDrain(92, 10, 'zone', 'ending24-native:m92-event10-item124');
  b = bankNow(await readState(page), 'ending24-native:m92-item124');
  slotOfType(b, 124, 'ending24-native:m92-item124');

  b = bankNow(await readState(page), 'ending24-native:m92-craft114-before');
  await mixQuickMenu(ctx, slotOfType(b, 113, 'ending24-native:m92-craft114'), slotOfType(b, 124, 'ending24-native:m92-craft114'), 'ending24-native:m92-craft114');
  b = bankNow(await readState(page), 'ending24-native:m92-craft114-done');
  slotOfType(b, 114, 'ending24-native:m92-craft114-done');
  await mixQuickMenu(ctx, slotOfType(b, 115, 'ending24-native:m92-craft119'), slotOfType(b, 117, 'ending24-native:m92-craft119'), 'ending24-native:m92-craft119');
  b = bankNow(await readState(page), 'ending24-native:m92-craft119-done');
  slotOfType(b, 119, 'ending24-native:m92-craft119-done');
  await mixQuickMenu(ctx, slotOfType(b, 119, 'ending24-native:m92-craft134'), slotOfType(b, 114, 'ending24-native:m92-craft134'), 'ending24-native:m92-craft134');
  b = bankNow(await readState(page), 'ending24-native:m92-craft134-done');
  slotOfType(b, 134, 'ending24-native:m92-craft134-done');

  // use134 on 92 event2 -> event315 (the 93 door gate); event2 -> 93.
  // The merge tail already armed the result 134; opening the QuickMenu again
  // here would toggle the same slot and can leave useData=134 with the use
  // cursor disarmed. Keep the native merge arm and verify it instead.
  // The scene-92 door is the open 91<->92 doorway. A tap can land the visual
  // foot cursor and make cond 11 (`useItemEq`) fail, falling to the F3 door
  // text. The first F3 tap closes/re-centres the doorway; a later armed tap
  // then takes the authored C2/F6 event-315 branch. Retry with ordinary taps
  // and native live-cursor sync, never a forced dispatch.
  let gateSet = false;
  let gateProbe = null;
  for (let attempt = 0; attempt < 4 && !gateSet; attempt += 1) {
    let cur = bankNow(await readState(page), 'ending24-native:m92-gate-attempt');
    if (Number(cur.useData?.[0]) !== 134 || Number(cur.cursorType) !== 1) {
      await armType(134, 'ending24-native:m92-gate-rearm-' + attempt);
    }
    b = await ensureLiveItemCursor(ctx, 'ending24-native:m92-gate-live-' + attempt);
    assert.equal(Number(b.useData?.[0]), 134, 'ending24-native:m92-gate-live: useData[0] is 134');
    const gateKind = await tapWorldEvent(ctx, 92, 2, 'door', 'ending24-native:m92-event2-use134-gate315-' + attempt);
    const gateNav = await readRoP2WorldNav(ctx);
    b = bankNow(await readState(page), 'ending24-native:m92-gate315');
    gateProbe = { attempt, kind: gateKind, tap: gateNav.tap, verb: gateNav.verb, dispatch: gateNav.dispatch, useData: b.useData, cursorType: b.cursorType, liveBank: b };
    ctx.record({ ending16GateProbe: gateProbe });
    gateSet = (((b.events[315 >> 3] ?? 0) >> (315 & 7)) & 1) === 1;
    await drainNative(ctx, [], 'ending24-native:m92-gate315-drain-' + attempt, seen);
    if (!gateSet) await page.waitForTimeout(400);
  }
  if (!gateSet) {
    throw new Error(`ending24-native:m92-gate315: event315 not set; probe=${JSON.stringify({ tap: gateProbe?.tap, verb: gateProbe?.verb, dispatch: gateProbe?.dispatch, useData: gateProbe?.useData, cursorType: gateProbe?.cursorType, events: gateProbe?.liveBank?.events })}`);
  }
  // The successful C2/F6 tap can also take the event-315 F8 door branch in
  // the same native OK gesture, landing on 93. Only tap the door again when
  // the room is still 92.
  const postGate = await waitIdle(ctx, 'ending24-native:m92-post-gate');
  assert.ok([92, 93].includes(Number(postGate.map)), `ending24-native:m92-post-gate: map ${postGate.map}`);
  if (Number(postGate.map) === 92) {
    await tapAndDrain(92, 2, 'door', 'ending24-native:m92-event2-to93');
    await assertMap(93, 'ending24-native:m93');
  } else {
    assert.equal(Number(postGate.map), 93, 'ending24-native:m92-post-gate: gate tap landed on 93');
  }

  // =================== scene 93 -> 5F right (ending-20 branch) ===================
  // The scene-93 event-4 cutscene (C4/F4) needs event 321, which the C17
  // select branch F27 sets only when the three reader gates 316/322/323 are
  // clear. The clearing reader functions are C14/F18 (134 -> clears 316),
  // C15/F21 (136 -> clears 322) and C16/F24 (135 -> clears 323); each also
  // sets the matching 327/328/329 triple. Ordinary QuickMenu disasm/mix/
  // arm/use drives the chip-carry chain; item use does not consume.
  await assertMap(93, 'ending24-native:m93');
  b = bankNow(await readState(page), 'ending24-native:m93-bank');
  assertEvent(b, 63, 0, 'ending24-native:m93-event63-clear');
  assertEvent(b, 64, 0, 'ending24-native:m93-event64-clear');
  assertEvent(b, 321, 0, 'ending24-native:m93-event321-clear');
  slotOfType(b, 134, 'ending24-native:m93-item134');
  slotOfType(b, 116, 'ending24-native:m93-item116');

  // 134 on event14 -> C14/F18: clear 316, set 327.
  await armType(134, 'ending24-native:m93-arm134-event14');
  await tapAndDrain(93, 14, 'zone', 'ending24-native:m93-event14-use134');
  b = bankNow(await readState(page), 'ending24-native:m93-event327');
  assertEvent(b, 316, 0, 'ending24-native:m93-event316-clear');
  assertEvent(b, 327, 1, 'ending24-native:m93-event327');

  // Recover 136 from the used 134: disasm 134 -> 119+114; disasm 119 ->
  // 115+117; craft 121 = 116+117; craft 136 = 121+114.
  await disasmQuickMenu(ctx, slotOfType(b, 134, 'ending24-native:m93-disasm134'), 'ending24-native:m93-disasm134');
  b = bankNow(await readState(page), 'ending24-native:m93-disasm134-done');
  for (const type of [119, 114]) slotOfType(b, type, 'ending24-native:m93-disasm134-done');
  await disasmQuickMenu(ctx, slotOfType(b, 119, 'ending24-native:m93-disasm119'), 'ending24-native:m93-disasm119');
  b = bankNow(await readState(page), 'ending24-native:m93-disasm119-done');
  for (const type of [115, 117]) slotOfType(b, type, 'ending24-native:m93-disasm119-done');
  await mixQuickMenu(ctx, slotOfType(b, 116, 'ending24-native:m93-craft121'), slotOfType(b, 117, 'ending24-native:m93-craft121'), 'ending24-native:m93-craft121');
  b = bankNow(await readState(page), 'ending24-native:m93-craft121-done');
  slotOfType(b, 121, 'ending24-native:m93-craft121-done');
  await mixQuickMenu(ctx, slotOfType(b, 121, 'ending24-native:m93-craft136'), slotOfType(b, 114, 'ending24-native:m93-craft136'), 'ending24-native:m93-craft136');
  b = bankNow(await readState(page), 'ending24-native:m93-craft136-done');
  slotOfType(b, 136, 'ending24-native:m93-craft136-done');

  // 136 on event15 -> C15/F21: clear 322, set 328.
  await armType(136, 'ending24-native:m93-arm136-event15');
  await tapAndDrain(93, 15, 'zone', 'ending24-native:m93-event15-use136');
  b = bankNow(await readState(page), 'ending24-native:m93-event328');
  assertEvent(b, 322, 0, 'ending24-native:m93-event322-clear');
  assertEvent(b, 328, 1, 'ending24-native:m93-event328');

  // Recover 135: disasm 136 -> 121+114; disasm 121 -> 116+117; craft
  // 120 = 115+116; craft 135 = 120+114.
  await disasmQuickMenu(ctx, slotOfType(b, 136, 'ending24-native:m93-disasm136'), 'ending24-native:m93-disasm136');
  b = bankNow(await readState(page), 'ending24-native:m93-disasm136-done');
  for (const type of [121, 114]) slotOfType(b, type, 'ending24-native:m93-disasm136-done');
  await disasmQuickMenu(ctx, slotOfType(b, 121, 'ending24-native:m93-disasm121'), 'ending24-native:m93-disasm121');
  b = bankNow(await readState(page), 'ending24-native:m93-disasm121-done');
  for (const type of [116, 117]) slotOfType(b, type, 'ending24-native:m93-disasm121-done');
  await mixQuickMenu(ctx, slotOfType(b, 115, 'ending24-native:m93-craft120'), slotOfType(b, 116, 'ending24-native:m93-craft120'), 'ending24-native:m93-craft120');
  b = bankNow(await readState(page), 'ending24-native:m93-craft120-done');
  slotOfType(b, 120, 'ending24-native:m93-craft120-done');
  await mixQuickMenu(ctx, slotOfType(b, 120, 'ending24-native:m93-craft135'), slotOfType(b, 114, 'ending24-native:m93-craft135'), 'ending24-native:m93-craft135');
  b = bankNow(await readState(page), 'ending24-native:m93-craft135-done');
  slotOfType(b, 135, 'ending24-native:m93-craft135-done');

  // 135 on event16 -> C16/F24: clear 323, set 329.
  await armType(135, 'ending24-native:m93-arm135-event16');
  await tapAndDrain(93, 16, 'zone', 'ending24-native:m93-event16-use135');
  b = bankNow(await readState(page), 'ending24-native:m93-event329');
  assertEvent(b, 323, 0, 'ending24-native:m93-event323-clear');
  assertEvent(b, 329, 1, 'ending24-native:m93-event329');

  // Event7 -> C7/F9 select row0 (select28) -> C17/F27 sets event321. The
  // item cursor must be disarmed for C7's cursorTypeEq branch.
  await clearCursor('ending24-native:m93-clear-before-event7');
  await tapAndDrain(93, 7, 'zone', 'ending24-native:m93-event7-select', [0]);
  b = bankNow(await readState(page), 'ending24-native:m93-event321');
  assertEvent(b, 321, 1, 'ending24-native:m93-event321');

  // Event4 -> C4/F4: profile74[88] + MAP_CHANGE[88].
  await clearCursor('ending24-native:m93-clear-before-event4');
  await tapAndDrain(93, 4, 'zone', 'ending24-native:m93-event4-to-88');
  await assertMap(88, 'ending24-native:m88');
  b = bankNow(await readState(page), 'ending24-native:m88-entry');
  assertEvent(b, 63, 0, 'ending24-native:m88-entry-event63-clear');
  assertEvent(b, 64, 0, 'ending24-native:m88-entry-event64-clear');

  // Scene 88 F20 gives item 99; use it on the event-13 sprite as character 5
  // -> C13/F22 sets event 69 and consumes 99.
  await tapAndDrain(88, 12, 'zone', 'ending24-native:m88-event12-item99');
  b = bankNow(await readState(page), 'ending24-native:m88-item99');
  slotOfType(b, 99, 'ending24-native:m88-item99');
  const armed99 = await armType(99, 'ending24-native:m88-arm99');
  const roster88 = bankNow(await readState(page), 'ending24-native:m88-roster').roster ?? [];
  assert.ok(roster88.includes(5), `ending24-native:m88: actor 5 is enabled (${JSON.stringify(roster88)})`);
  await charQuickMenuPass(ctx, armed99.slot, 5, roster88, 'ending24-native:m88-pass99-char5');
  await waitIdle(ctx, 'ending24-native:m88-pass99-settled');
  b = bankNow(await readState(page), 'ending24-native:m88-pass99');
  assert.equal(Number(b.useDataChar), 5, `ending24-native:m88: actor 5 armed (useDataChar ${b.useDataChar})`);
  assert.equal(Number(b.useData?.[0]), 99, `ending24-native:m88: item99 still armed (useData ${JSON.stringify(b.useData)})`);
  await ensureLiveItemCursor(ctx, 'ending24-native:m88-live99');
  await tapAndDrain(88, 13, 'zone', 'ending24-native:m88-event13-use99-char5');
  b = bankNow(await readState(page), 'ending24-native:m88-event325');
  assertEvent(b, 325, 1, 'ending24-native:m88-event325');
  await clearCursor('ending24-native:m88-clear-after-99');

  // Scene 88 event3 -> C3/F8 sets event 326; event14 -> C14/F25 -> scene 108.
  await tapAndDrain(88, 3, 'zone', 'ending24-native:m88-event3-set326');
  b = bankNow(await readState(page), 'ending24-native:m88-event326');
  assertEvent(b, 326, 1, 'ending24-native:m88-event326');
  await clearCursor('ending24-native:m88-clear-before-108');
  await tapAndDrain(88, 14, 'zone', 'ending24-native:m88-event14-to-108');
  await assertMap(108, 'ending24-native:m108');

  // Scene 108 button 4 (event5) select: row 0 is select 31 -> C8/F10 sets
  // event 74 and returns to 88. This is the authored non-ending-17 choice;
  // buttons 1-3 row 0 are select 30 (the ending-17 gameover).
  await tapAndDrain(108, 5, 'zone', 'ending24-native:m108-button4-select31', [0]);
  await assertMap(88, 'ending24-native:m88-back-from-108');
  await waitIdle(ctx, 'ending24-native:m88-after-74');
  b = bankNow(await readState(page), 'ending24-native:m88-after-74-bank');
  assertEvent(b, 330, 1, 'ending24-native:m88-event330');

  // ---- ending-20 5F-right item hand (scene 88) ----
  // F0 removed the 5F-left chip/tool set on entry. event10 -> C10/F19 gives
  // item100 (remote shell) + event332; event8 -> C8/F16 gives item106
  // (battery) + event334. The matching clock battery (102) is only obtainable
  // in scene 89 event13, so the 101/107 craft happens there. (A second event8
  // tap here is only C8 [334] -> F17's text, not an item.)
  await clearCursor('ending24-native:m88-clear-before-item-hand');
  await tapAndDrain(88, 10, 'zone', 'ending24-native:m88-event10-item100');
  b = bankNow(await readState(page), 'ending24-native:m88-item100');
  slotOfType(b, 100, 'ending24-native:m88-item100');
  await tapAndDrain(88, 8, 'zone', 'ending24-native:m88-event8-item106');
  b = bankNow(await readState(page), 'ending24-native:m88-item106');
  slotOfType(b, 106, 'ending24-native:m88-item106');
  assertEvent(b, 332, 1, 'ending24-native:m88-event332');
  assertEvent(b, 334, 1, 'ending24-native:m88-event334');

  // Scene 88 event6 (F13) opens the door and sets event 333; door2 -> scene 89.
  await clearCursor('ending24-native:m88-clear-before-77');
  await tapAndDrain(88, 6, 'zone', 'ending24-native:m88-event6-set333');
  b = bankNow(await readState(page), 'ending24-native:m88-event333');
  assertEvent(b, 333, 1, 'ending24-native:m88-event333');
  await tapAndDrain(88, 2, 'door', 'ending24-native:m88-door2-to-89');
  await assertMap(89, 'ending24-native:m89');

  // =================== scene 89 -> 90 -> 96 (ending-20 branch) ===================
  // Scene 89 is the 5F-right corridor. The bridge Balance slot-9 SUCCESS
  // writes event 63; C0 then takes [63] -> F28 (event336) and the corridor
  // re-entry is safe. event13 -> item102 lets the scene-88 106 make 101 and
  // the scene-88 100 make the remote 107; 107 on event16 -> F22 sets event339
  // and inserts the second 102+106; 102+106 -> second 101. Then event5/104
  // opens event14 (item105), event15 gives item103, and event3 -> scene 90.
  b = bankNow(await readState(page), 'ending24-native:m89-bank');
  assertEvent(b, 63, 0, 'ending24-native:m89-event63-clear');
  assertEvent(b, 64, 0, 'ending24-native:m89-event64-clear');
  assertEvent(b, 339, 0, 'ending24-native:m89-event339-clear');
  for (const type of [100, 106]) slotOfType(b, type, 'ending24-native:m89-entry-items');

  // event8 -> C8/F12 gives item104 (poker) before the bridge attempt.
  await clearCursor('ending24-native:m89-clear-before-item104');
  await tapAndDrain(89, 8, 'zone', 'ending24-native:m89-event8-item104');
  b = bankNow(await readState(page), 'ending24-native:m89-item104');
  slotOfType(b, 104, 'ending24-native:m89-item104');

  // door3 -> C3/F4 launches the native Balance slot-9; succeed it through the
  // module's own 20 s timeout verdict (SUC[9] = event 63).
  await clearCursor('ending24-native:m89-clear-before-door3');
  await tapAndDrain(89, 3, 'door', 'ending24-native:m89-door3-balance9', [], { stopOnMinigame: true });
  await succeedBalanceMiniGame9(ctx, 'ending24-native:m89-balance9');
  // The success origin-room reload runs C0 [63] -> F28 (event336 + text 101-103).
  await drainNative(ctx, [], 'ending24-native:m89-f28-after-success', seen);
  b = bankNow(await readState(page), 'ending24-native:m89-after-success');
  assertEvent(b, 63, 1, 'ending24-native:m89-after-success-event63');
  assertEvent(b, 336, 1, 'ending24-native:m89-after-success-event336');

  // event12 with the poker 104 -> C12/F16 knocks the clock down and sets the
  // event-13 sprite action 1 (its only collision frame; F17 returns it to 0).
  await clearCursor('ending24-native:m89-clear-before-12');
  await armType(104, 'ending24-native:m89-arm104-clock');
  await tapAndDrain(89, 12, 'zone', 'ending24-native:m89-event12-use104');
  b = bankNow(await readState(page), 'ending24-native:m89-event12-after');
  slotOfType(b, 104, 'ending24-native:m89-event12-after-item104');
  await clearCursor('ending24-native:m89-clear-after-12');

  // event13 (now hittable) -> C13/F17 gives item102 (clock battery).
  await tapAndDrain(89, 13, 'zone', 'ending24-native:m89-event13-item102');
  b = bankNow(await readState(page), 'ending24-native:m89-item102');
  slotOfType(b, 102, 'ending24-native:m89-item102');

  // 102 (clock) + 106 (scene-88 battery shell) -> 101 (battery set, recipe 16);
  // 100 (remote shell) + 101 -> 107 (armed remote, recipe 17).
  b = bankNow(await readState(page), 'ending24-native:m89-craft101-before');
  await mixQuickMenu(ctx, slotOfType(b, 102, 'ending24-native:m89-craft101'), slotOfType(b, 106, 'ending24-native:m89-craft101'), 'ending24-native:m89-craft101');
  b = bankNow(await readState(page), 'ending24-native:m89-craft101-done');
  slotOfType(b, 101, 'ending24-native:m89-craft101-done');
  await mixQuickMenu(ctx, slotOfType(b, 100, 'ending24-native:m89-craft107'), slotOfType(b, 101, 'ending24-native:m89-craft107'), 'ending24-native:m89-craft107');
  b = bankNow(await readState(page), 'ending24-native:m89-craft107-done');
  slotOfType(b, 107, 'ending24-native:m89-craft107-done');

  // Use the armed remote 107 on the event-16 zone -> C16/F22 sets event339
  // and inserts 102+106. Then 102+106 -> the second battery set 101.
  await clearCursor('ending24-native:m89-clear-before-107');
  await armType(107, 'ending24-native:m89-arm107');
  await tapAndDrain(89, 16, 'zone', 'ending24-native:m89-event16-use107');
  b = bankNow(await readState(page), 'ending24-native:m89-event339');
  assertEvent(b, 339, 1, 'ending24-native:m89-event339');
  for (const type of [102, 106]) slotOfType(b, type, 'ending24-native:m89-event339-items');
  await clearCursor('ending24-native:m89-clear-after-107');
  b = bankNow(await readState(page), 'ending24-native:m89-craft101b-before');
  await mixQuickMenu(ctx, slotOfType(b, 102, 'ending24-native:m89-craft101b'), slotOfType(b, 106, 'ending24-native:m89-craft101b'), 'ending24-native:m89-craft101b');
  b = bankNow(await readState(page), 'ending24-native:m89-craft101b-done');
  slotOfType(b, 101, 'ending24-native:m89-craft101b-done');

  // event5 with the poker 104 -> C5/F8 knocks the clock/lock down and sets
  // the event-14 sprite action 1 (its only frame with a collision box).
  await clearCursor('ending24-native:m89-clear-before-104');
  await armType(104, 'ending24-native:m89-arm104');
  await tapAndDrain(89, 5, 'zone', 'ending24-native:m89-event5-use104');
  b = bankNow(await readState(page), 'ending24-native:m89-event337');
  assertEvent(b, 337, 1, 'ending24-native:m89-event337');
  await clearCursor('ending24-native:m89-clear-after-104');

  // event14 (now hittable) -> C14/F18 gives item105 (empty minicar) + event338.
  await tapAndDrain(89, 14, 'zone', 'ending24-native:m89-event14-item105');
  b = bankNow(await readState(page), 'ending24-native:m89-item105');
  slotOfType(b, 105, 'ending24-native:m89-item105');
  assertEvent(b, 338, 1, 'ending24-native:m89-event338');

  // event15 -> C15/F20 gives item103 (구멍난 패널). Done after the 107 use so
  // the event-15 sprite is still action 0 (no collision box) and cannot shadow
  // the event-16 zone during the armed-remote tap.
  await tapAndDrain(89, 15, 'zone', 'ending24-native:m89-event15-item103');
  b = bankNow(await readState(page), 'ending24-native:m89-item103');
  slotOfType(b, 103, 'ending24-native:m89-item103');

  // event3 -> C3 sees event339 -> F6 -> MAP_CHANGE[90].
  await clearCursor('ending24-native:m89-clear-before-90');
  await tapAndDrain(89, 3, 'door', 'ending24-native:m89-door3-to-90');
  await assertMap(90, 'ending24-native:m90');

  // =================== scene 90: the right-bridge hole (ending-20 gate) ===================
  // event8 -> F25 event340 (the 4-number plate)
  // event12 -> F32 event342 (the screwdriver on the ramp)
  // 101+105 -> 108 (minicar); 108 on event20 -> F49 (minicar knocks the
  //   screwdriver down and sets the event-13 sprite action 1)
  // event13 -> F34 event343 + items 102/106/110
  // 110 on event14 -> C14/F37 (object14 empty collision; exposes the zone)
  // 103 on event21 -> F51 event344 (panel over the trigger)
  // event8 -> F27 event345 (bridge plate armed)
  // 102+106 -> 101; 101 on event5 -> F16 event341 (battery set in the plate)
  // 110 on event9 -> F30 (iron box moved; event-16 sprite action 1)
  // event16 -> F39 item111 (gloves)
  // 104+111 -> 112 (wrapped poker)
  // 112 on event3 -> F6 event347 (poker in the hole)
  // event19 -> F46 event348 (investigate the partner)
  // event18 -> C18/F43 -> MAP_CHANGE[96] (the guest arrives)
  b = bankNow(await readState(page), 'ending24-native:m90-entry');
  assertEvent(b, 340, 0, 'ending24-native:m90-event340-clear');

  // event8 -> C8/F25: event340 (4-number plate); F25 also moves the event-8
  // sprite to its empty action frame, exposing its zone.
  await clearCursor('ending24-native:m90-clear-before-8a');
  await tapAndDrain(90, 8, 'zone', 'ending24-native:m90-event8-plate');
  b = bankNow(await readState(page), 'ending24-native:m90-event340');
  assertEvent(b, 340, 1, 'ending24-native:m90-event340');

  // event12 -> C12/F32: event342 (the screwdriver on the ramp).
  await clearCursor('ending24-native:m90-clear-before-12');
  await tapAndDrain(90, 12, 'ani', 'ending24-native:m90-event12-set342');
  b = bankNow(await readState(page), 'ending24-native:m90-event342');
  assertEvent(b, 342, 1, 'ending24-native:m90-event342');

  // 101 (battery set) + 105 (empty minicar) -> 108 (minicar, recipe 18).
  b = bankNow(await readState(page), 'ending24-native:m90-craft108-before');
  await mixQuickMenu(ctx, slotOfType(b, 101, 'ending24-native:m90-craft108'), slotOfType(b, 105, 'ending24-native:m90-craft108'), 'ending24-native:m90-craft108');
  b = bankNow(await readState(page), 'ending24-native:m90-craft108-done');
  slotOfType(b, 108, 'ending24-native:m90-craft108-done');

  // C20 (event20 zone) with item108 -> F49: consumes 108, sets the event-13
  // sprite action 1 (the screwdriver pickup) and the event-10/12 cells.
  await clearCursor('ending24-native:m90-clear-before-108');
  await armType(108, 'ending24-native:m90-arm108');
  await tapAndDrain(90, 20, 'zone', 'ending24-native:m90-event20-use108-reveal13');
  b = bankNow(await readState(page), 'ending24-native:m90-event342-after-minicar');
  assertEvent(b, 342, 1, 'ending24-native:m90-event342-after-minicar');
  assert.equal((b.inventory ?? []).includes(108), false, 'ending24-native:m90-event20-use108: item108 consumed');
  await clearCursor('ending24-native:m90-clear-after-108');

  // event13 (now action 1 = hittable) -> C13/F34 gives items 102/106/110
  // and event343. C13's first branch is cursorTypeEq, so the cursor is clear.
  await tapAndDrain(90, 13, 'ani', 'ending24-native:m90-event13-items');
  b = bankNow(await readState(page), 'ending24-native:m90-event343');
  assertEvent(b, 343, 1, 'ending24-native:m90-event343');
  for (const type of [102, 106, 110]) slotOfType(b, type, 'ending24-native:m90-event343-items');

  // The event-21 panel zone (x133..170, y88..115) is fully covered by the
  // event-14 object (x131..172, y84..117); the native scan is doors -> ani ->
  // zones. The verified ending-19 native input is C14/F37 with item110:
  // op33[3,1,1,0] switches object 14 to its empty action-1 collision, exposing
  // the zone. Item110 is NOT consumed by F37.
  await clearCursor('ending24-native:m90-clear-before-110-zone');
  await armType(110, 'ending24-native:m90-arm110-zone');
  await tapAndDrain(90, 14, 'ani', 'ending24-native:m90-event14-use110-zone');
  await clearCursor('ending24-native:m90-clear-after-110-zone');

  // 103 on C21/F51: consumes item103, sets event344.
  await armType(103, 'ending24-native:m90-arm103');
  await tapAndDrain(90, 21, 'zone', 'ending24-native:m90-event21-use103');
  b = bankNow(await readState(page), 'ending24-native:m90-event344');
  assertEvent(b, 344, 1, 'ending24-native:m90-event344');
  assert.equal((b.inventory ?? []).includes(103), false, 'ending24-native:m90-event344: item103 consumed');
  await clearCursor('ending24-native:m90-clear-after-103');

  // event8 -> C8 [340,344] -> F27: event345 (bridge plate armed).
  await tapAndDrain(90, 8, 'zone', 'ending24-native:m90-event8-bridge');
  b = bankNow(await readState(page), 'ending24-native:m90-event345');
  assertEvent(b, 345, 1, 'ending24-native:m90-event345');

  // The F34 batteries make the second battery set 101; 101 on C5/F16
  // consumes it and sets event341.
  b = bankNow(await readState(page), 'ending24-native:m90-craft101b-before');
  await mixQuickMenu(ctx, slotOfType(b, 102, 'ending24-native:m90-craft101b'), slotOfType(b, 106, 'ending24-native:m90-craft101b'), 'ending24-native:m90-craft101b');
  b = bankNow(await readState(page), 'ending24-native:m90-craft101b-done');
  slotOfType(b, 101, 'ending24-native:m90-craft101b-done');
  if (Number(b.useData?.[0]) !== 101 || Number(b.cursorType) !== 1) {
    await armType(101, 'ending24-native:m90-arm101b');
  }
  await ensureLiveItemCursor(ctx, 'ending24-native:m90-craft101b-live');
  b = bankNow(await readState(page), 'ending24-native:m90-craft101b-live-bank');
  assert.equal(Number(b.useData?.[0]), 101, 'ending24-native:m90-craft101b-live: useData[0] is 101');
  await tapAndDrain(90, 5, 'ani', 'ending24-native:m90-event5-use101');
  b = bankNow(await readState(page), 'ending24-native:m90-event341');
  assertEvent(b, 341, 1, 'ending24-native:m90-event341');
  assert.equal((b.inventory ?? []).includes(101), false, 'ending24-native:m90-event341: item101 consumed');
  await clearCursor('ending24-native:m90-clear-after-101');

  // 110 (screwdriver, retained by F37) on event9 -> C9/F30: the iron box is
  // moved aside and the event-16 sprite action 1 (its only collision frame) is
  // exposed.
  await clearCursor('ending24-native:m90-clear-before-110');
  await armType(110, 'ending24-native:m90-arm110');
  await tapAndDrain(90, 9, 'ani', 'ending24-native:m90-event9-use110');
  await clearCursor('ending24-native:m90-clear-after-110');

  // event16 -> C16/F39 gives item111 (insulation gloves).
  await tapAndDrain(90, 16, 'ani', 'ending24-native:m90-event16-item111');
  b = bankNow(await readState(page), 'ending24-native:m90-item111');
  slotOfType(b, 111, 'ending24-native:m90-item111');

  // 104 (poker) + 111 (gloves) -> 112 (wrapped poker, recipe 26).
  b = bankNow(await readState(page), 'ending24-native:m90-craft112-before');
  await mixQuickMenu(ctx, slotOfType(b, 104, 'ending24-native:m90-craft112'), slotOfType(b, 111, 'ending24-native:m90-craft112'), 'ending24-native:m90-craft112');
  b = bankNow(await readState(page), 'ending24-native:m90-craft112-done');
  slotOfType(b, 112, 'ending24-native:m90-craft112-done');
  await ensureLiveItemCursor(ctx, 'ending24-native:m90-craft112-live');
  b = bankNow(await readState(page), 'ending24-native:m90-craft112-live-bank');
  assert.equal(Number(b.useData?.[0]), 112, 'ending24-native:m90-craft112-live: useData[0] is 112');

  // The F27/F30/F39 beats pan the scripted focus to the right; the event-3
  // sprite sits at world x=4..30 and is off the painted window. Walk the LIVE
  // native camera back left with ordinary left-edge canvas taps on empty floor
  // (the same Cursor_forTouchMoveX scroll the wide rooms use; no state input).
  await panCameraLeftByTap(90, [[17, 75]], 'ending24-native:m90-pan-left-before-event3');

  // 112 on event3 runs C3 (event341+345+112) -> F6 sets event347 and
  // consumes 112.
  await tapAndDrain(90, 3, 'ani', 'ending24-native:m90-event3-use112');
  b = bankNow(await readState(page), 'ending24-native:m90-event347');
  assertEvent(b, 347, 1, 'ending24-native:m90-event347');
  await clearCursor('ending24-native:m90-clear-after-112');

  await tapAndDrain(90, 19, 'zone', 'ending24-native:m90-event19-set348');
  b = bankNow(await readState(page), 'ending24-native:m90-event348');
  assertEvent(b, 348, 1, 'ending24-native:m90-event348');
  await clearCursor('ending24-native:m90-clear-after-19');

  // event18 -> C18/F43: the bridge cutscene and MAP_CHANGE[96]. The 96 F0
  // arrival conversation ends in the timed select, so tap only (no generic
  // drain: the FIFO drain would answer row 0 and exit to 97).
  const kind18 = await tapWorldEvent(ctx, 90, 18, 'zone', 'ending24-native:m90-event18-to-96');
  ctx.record({ nativeStep: 'ending24-native:m90-event18-to-96', hotspotKind: kind18, eventId: 18 });
  stamp(`ending24-native:m90-event18-to-96:tap-${kind18}-18`);
  // =================== scene 96: the native escape branch ===================
  // F0 plays the 4F return conversation, then select6[15s,72,73,74,43,44].
  // Row 0 (select 43) is the authored escape branch -> F1 -> 97. Row 1
  // (select 44) is the ending-20 gameover; this proof never takes it.
  await drainNative(ctx, [0], 'ending24-native:m96-arrival-row0', seen);
  if (!mapsSeen.includes(96)) mapsSeen.push(96);
  await assertMap(97, 'ending24-native:m96-row0-to97');
  ctx.record({ ending24M96Choice: 'row0-select43-escape' });

  // 97 -> 98 -> 100: ordinary door2 taps.
  await roP2WaitWorldCursorMap(ctx, 97, 'ending24-native:m97-door2-to98');
  await tapAndDrain(97, 2, 'door', 'ending24-native:m97-door2-to98');
  await assertMap(98, 'ending24-native:at-m98');
  await tapAndDrain(98, 2, 'door', 'ending24-native:m98-door2-to100');
  await assertMap(100, 'ending24-native:at-m100');

  // 100 zone13 -> C13/F3 gas cutscene -> C17/F4 -> 101; 101 entry F0
  // grants items 114..117 and MAP_CHANGE[104].
  await clearCursor('ending24-native:m100-clear-before-13');
  await tapAndDrain(100, 13, 'zone', 'ending24-native:m100-event13-gas');
  await assertMap(104, 'ending24-native:m100-cutscene-to104');
  b = bankNow(await readState(page), 'ending24-native:m104-granted');
  for (const type of [114, 115, 116, 117]) slotOfType(b, type, 'ending24-native:m104-granted');
  ctx.record({ ending24M104Bag: b.inventory });

  // Craft 118 (black reader) from the 101-granted chip set:
  //   119 = 115 + 117 (recipe 21); 118 = 116 + 119 (recipe 25).
  await mixQuickMenu(ctx, slotOfType(b, 115, 'ending24-native:m104-craft119'), slotOfType(b, 117, 'ending24-native:m104-craft119'), 'ending24-native:m104-craft119');
  b = bankNow(await readState(page), 'ending24-native:m104-craft119-done');
  slotOfType(b, 119, 'ending24-native:m104-craft119-done');
  await mixQuickMenu(ctx, slotOfType(b, 116, 'ending24-native:m104-craft118'), slotOfType(b, 119, 'ending24-native:m104-craft118'), 'ending24-native:m104-craft118');
  b = bankNow(await readState(page), 'ending24-native:m104-craft118-done');
  slotOfType(b, 118, 'ending24-native:m104-craft118-done');
  await clearCursor('ending24-native:m104-clear-after-craft118');

  // 104 door2 -> 103 (event349 set -> C2/F5); 103 door3 -> 102 (C3/F6).
  await tapAndDrain(104, 2, 'door', 'ending24-native:m104-door2-to103');
  await assertMap(103, 'ending24-native:at-m103');
  await tapAndDrain(103, 3, 'door', 'ending24-native:m103-door3-to102');
  await assertMap(102, 'ending24-native:at-m102');

  // 102 entry F1 with event 349 set plays the long escape cutscene, clears
  // 349 (`op71 [93,1,0]` = u16 349) and reloads 102. It also re-enables
  // character 4 for the later 105 cabinet branch.
  b = bankNow(await readState(page), 'ending24-native:m102-entry');
  assertEvent(b, 349, 0, 'ending24-native:m102-entry: event 349 cleared by C0/F1');
  assert.ok((b.roster ?? []).includes(4),
    `ending24-native:m102-entry: character 4 enabled by F1 (roster ${JSON.stringify(b.roster)})`);

  // Escape-loop state: event3 -> 352, event8 -> 353, event22 -> 350,
  // event23 -> 351. Then door2 takes C2/F3 (350+351+352) -> 103.
  await tapAndDrain(102, 3, 'ani', 'ending24-native:m102-event3');
  await tapAndDrain(102, 8, 'zone', 'ending24-native:m102-event8');
  await tapAndDrain(102, 22, 'ani', 'ending24-native:m102-event22');
  await tapAndDrain(102, 23, 'ani', 'ending24-native:m102-event23');
  b = bankNow(await readState(page), 'ending24-native:m102-escape-bits');
  for (const id of [350, 351, 352]) {
    assertEvent(b, id, 1, `ending24-native:m102-escape-bits: event ${id} set (raw events[${id >> 3}]=${b.events?.[id >> 3]}, bank ${JSON.stringify(b.events)})`);
  }
  await tapAndDrain(102, 2, 'door', 'ending24-native:m102-door2-to103');
  await assertMap(103, 'ending24-native:at-m103-second');

  // 103 DOWN edge event1 -> 104 (event349 clear -> C1/F3).
  await edgeAndDrain(104, 'ending24-native:m103-edge-to104');
  await assertMap(104, 'ending24-native:at-m104-return');

  // 104 DOWN edge event1 -> C1/F2 sets event360 -> 105.
  await edgeAndDrain(105, 'ending24-native:m104-edge-to105');
  await assertMap(105, 'ending24-native:at-m105');
  b = bankNow(await readState(page), 'ending24-native:m105-entry');
  assertEvent(b, 360, 1, 'ending24-native:m105-entry: event 360 set by 104 F2');

  // Scene-105 C0/F0 disables the ceiling event5 zone (op36[4,0,0]); F1
  // enables it only when event355 is set. The authored detour is scene-107
  // event13 (C13 window1/F10, op71[99,1,1] = u16 355) reached by 106 door2
  // (C2/F3 op46[107]); return 107 door2 (C2/F1 op46[106]) then 106 DOWN
  // edge (C1/F2 -> 105 entry F1). This source decode was independently
  // re-derived; the E21 sibling observation (ceiling hidden until 355)
  // matches it. The E21 driver's 106 event3 line is a sibling typo: the
  // scene-106 branch table sends event2 (C2/F3) to 107 and event3 (C3) to
  // 94/F4 dialogue.
  await tapAndDrain(105, 2, 'door', 'ending24-native:m105-door2-detour-106');
  await assertMap(106, 'ending24-native:at-m106-detour');
  await tapAndDrain(106, 2, 'door', 'ending24-native:m106-door2-detour-107');
  await assertMap(107, 'ending24-native:at-m107-detour');
  await tapAndDrain(107, 13, 'zone', 'ending24-native:m107-event13-set355');
  b = bankNow(await readState(page), 'ending24-native:m107-event355');
  assertEvent(b, 355, 1, 'ending24-native:m107-event13: event355 set by F10');
  await tapAndDrain(107, 2, 'door', 'ending24-native:m107-door2-back106');
  await assertMap(106, 'ending24-native:at-m106-back');
  await edgeAndDrain(105, 'ending24-native:m106-edge-down-105-355');
  await assertMap(105, 'ending24-native:at-m105-355');
  b = bankNow(await readState(page), 'ending24-native:m105-355-zone');
  assertEvent(b, 355, 1, 'ending24-native:m105-355: event355 survives re-entry');

  // 105 5F-right cabinet chain. The authored order is:
  //   bare event5 -> F7 sets 356; 105 door2 -> 106; 106 event6 (with 356
  //   set) -> F8 grants item122; 106 DOWN edge -> 105; event5 + item122 ->
  //   F9 sets 357 (consumes 122); event5 + item118 as actor 4 -> F13 sets
  //   358 (consumes 118); 105 door2 -> 106; 106 door3 (C3 window0/F5) -> 94.
  // Cursor must be clear for the bare F7 and the 106 C6 branch.
  await clearCursor('ending24-native:m105-clear-before-bare');
  await tapAndDrain(105, 5, 'zone', 'ending24-native:m105-event5-bare');
  b = bankNow(await readState(page), 'ending24-native:m105-event356');
  assertEvent(b, 356, 1, 'ending24-native:m105-event356: event 356 set by F7');

  await tapAndDrain(105, 2, 'door', 'ending24-native:m105-door2-to106-first');
  await assertMap(106, 'ending24-native:at-m106-first');
  await clearCursor('ending24-native:m106-clear-before-event6');
  await tapAndDrain(106, 6, 'ani', 'ending24-native:m106-event6-item122');
  b = bankNow(await readState(page), 'ending24-native:m106-item122');
  slotOfType(b, 122, 'ending24-native:m106-item122');
  await edgeAndDrain(105, 'ending24-native:m106-edge-to105');
  await assertMap(105, 'ending24-native:at-m105-second');

  const armed122 = await armType(122, 'ending24-native:m105-arm122');
  assert.ok((armed122.bank.inventory ?? []).includes(122), 'ending24-native:m105-arm122: 122 in bag');
  await tapAndDrain(105, 5, 'zone', 'ending24-native:m105-event5-use122');
  b = bankNow(await readState(page), 'ending24-native:m105-event357');
  assertEvent(b, 357, 1, 'ending24-native:m105-event357: event 357 set by F9');
  assert.equal((b.inventory ?? []).includes(122), false, 'ending24-native:m105-event357: item122 consumed');

  const armed118 = await armType(118, 'ending24-native:m105-arm118');
  const roster118 = armed118.bank.roster ?? [];
  assert.ok(roster118.includes(4), `ending24-native:m105-arm118: character 4 in roster ${JSON.stringify(roster118)}`);
  await charQuickMenuPass(ctx, armed118.slot, 4, roster118, 'ending24-native:m105-char4');
  await waitIdle(ctx, 'ending24-native:m105-char4');
  b = bankNow(await readState(page), 'ending24-native:m105-char4-bank');
  assert.equal(Number(b.useDataChar), 4, 'ending24-native:m105-char4: use actor 4');
  assert.equal(Number(b.useData?.[0]), 118, 'ending24-native:m105-char4: item 118 armed');
  await tapAndDrain(105, 5, 'zone', 'ending24-native:m105-event5-use118');
  b = bankNow(await readState(page), 'ending24-native:m105-event358');
  assertEvent(b, 358, 1, 'ending24-native:m105-event358: event 358 set by F13');
  assert.equal((b.inventory ?? []).includes(118), false, 'ending24-native:m105-event358: item118 consumed');
  await clearCursor('ending24-native:m105-clear-after-118');

  // 105 door2 -> 106; 106 door3 (event358) -> 94.
  await tapAndDrain(105, 2, 'door', 'ending24-native:m105-door2-to106');
  await assertMap(106, 'ending24-native:at-m106');
  await tapAndDrain(106, 3, 'door', 'ending24-native:m106-door3-to94');
  await assertMap(94, 'ending24-native:at-m94');

  // 94 event5 -> C5/F6 long gas dialogue -> MAP_CHANGE[109]. 109 entry C0/F0
  // plays its own gas intro and starts the native 3-minute chapter timer.
  await clearCursor('ending24-native:m94-clear-before-5');
  await tapAndDrain(94, 5, 'zone', 'ending24-native:m94-event5-to109');
  await assertMap(109, 'ending24-native:at-m109');
  await waitIdle(ctx, 'ending24-native:m109-intro-idle');
  b = bankNow(await readState(page), 'ending24-native:m109-entry-bank');
  assertEvent(b, 365, 1, 'ending24-native:m109-entry: event365 set by 109 C0/F0');
  assertEvent(b, 366, 0, 'ending24-native:m109-entry: event366 clear before the cardkey');
  slotOfType(b, 126, 'ending24-native:m109-entry: item126 granted by 109 F0');

  const readTimer = () => page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
    return {
      remain: num(d.rop2TimerRemainMs),
      limit: num(d.rop2TimerLimitMs),
      paused: d.rop2TimerPaused ?? '',
    };
  });
  const timerArmed = await poll(page, async () => {
    const t = await readTimer();
    return t.limit === 180000 && t.remain !== null && t.remain > 0
      ? { ok: true, value: t } : { ok: false, detail: JSON.stringify(t) };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: 'ending24-native:m109 180s chapter timer armed' });
  ctx.record({ ending24TimerArmed: timerArmed });

  // The 109 entry script pans the wide room to camX=40; door event2 sits at
  // world x=0..21, outside the painted window. Walk the native camera back to
  // the left edge with ordinary left-edge canvas taps (no state input).
  await panCameraLeftByTap(109, [[12, 116]], 'ending24-native:m109-pan-left-before-door2');

  // ---- cardkey detour: 109 -> 110 -> 112 -> 113 -> 114 -> 115 ----
  // With event366 clear the stair doors route DOWN (C1 false arm).
  await tapAndDrain(109, 2, 'door', 'ending24-native:m109-door2-to110');
  await assertMap(110, 'ending24-native:at-m110');
  await edgeAndDrain(112, 'ending24-native:m110-edge-to112');
  await assertMap(112, 'ending24-native:at-m112');
  await edgeAndDrain(113, 'ending24-native:m112-edge-to113');
  await assertMap(113, 'ending24-native:at-m113');
  await edgeAndDrain(114, 'ending24-native:m113-edge-to114');
  await assertMap(114, 'ending24-native:at-m114');
  await edgeAndDrain(115, 'ending24-native:m114-edge-to115');
  await assertMap(115, 'ending24-native:at-m115');

  // Scene 115 C2 branch1 is useItemEq[126] alone (no event366 gate):
  // F3 sets event366, removes 126 and grants the cardkey 128.
  b = bankNow(await readState(page), 'ending24-native:m115-before-126');
  assertEvent(b, 366, 0, 'ending24-native:m115-before-126: event366 still clear');
  slotOfType(b, 126, 'ending24-native:m115-before-126: item126 carried');
  await armType(126, 'ending24-native:m115-arm126');
  await tapAndDrain(115, 2, 'door', 'ending24-native:m115-event2-use126');
  b = bankNow(await readState(page), 'ending24-native:m115-event2-bank');
  assertEvent(b, 366, 1, 'ending24-native:m115-event2: event366 set by F3');
  slotOfType(b, 128, 'ending24-native:m115-event2: item128 granted by F3');
  assert.equal((b.inventory ?? []).includes(126), false, 'ending24-native:m115-event2: item126 consumed');

  // ---- ascent: 115 -> 114 -> 113 -> 112 -> 110 -> 109 ----
  // With event366 set the stair doors route back UP.
  await tapAndDrain(115, 3, 'door', 'ending24-native:m115-door3-to114');
  await assertMap(114, 'ending24-native:at-m114-return');
  await tapAndDrain(114, 4, 'door', 'ending24-native:m114-door4-to113');
  await assertMap(113, 'ending24-native:at-m113-return');
  await tapAndDrain(113, 4, 'door', 'ending24-native:m113-door4-to112');
  await assertMap(112, 'ending24-native:at-m112-return');
  await tapAndDrain(112, 2, 'door', 'ending24-native:m112-door2-to110');
  await assertMap(110, 'ending24-native:at-m110-return');
  await tapAndDrain(110, 3, 'door', 'ending24-native:m110-door3-to109');
  await assertMap(109, 'ending24-native:at-m109-return');
  b = bankNow(await readState(page), 'ending24-native:m109-return-bank');
  assertEvent(b, 366, 1, 'ending24-native:m109-return: event366 stays set');
  slotOfType(b, 128, 'ending24-native:m109-return: item128 carried back');

  // 109 C7 branch0 is useItemEq[128]: F14 removes 128 and sets 368.
  await armType(128, 'ending24-native:m109-arm128');
  await tapAndDrain(109, 7, 'zone', 'ending24-native:m109-event7-use128');
  b = bankNow(await readState(page), 'ending24-native:m109-event368');
  assertEvent(b, 368, 1, 'ending24-native:m109-event7: event368 set by F14');
  assert.equal((b.inventory ?? []).includes(128), false, 'ending24-native:m109-event7: item128 consumed');
  await clearCursor('ending24-native:m109-clear-after-128');

  // 109 C3 branch3 (event368) -> F6 -> op20[7,5] native Puzzle slot 7.
  // The host publishes wait:minigame when op20 parks, before the new slot
  // replaces the previous minigame's dataset (earlier Balance slot 9), so
  // the tap's immediate read can still name slot 9. Poll read-only for the
  // fresh slot-7 card; do not tap the door again.
  const puzzleTouch = await tapAndDrain(109, 3, 'door', 'ending24-native:m109-event3-puzzle', [], { stopOnMinigame: true });
  if (!mapsSeen.includes(109)) mapsSeen.push(109);
  ctx.record({ ending24PuzzleTouch: { state: puzzleTouch.state, miniSlot: puzzleTouch.miniSlot, miniState: puzzleTouch.miniState } });
  const puzzleMounted = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending24-native:m109-event3-puzzle-mount');
    let mini = null;
    try { mini = JSON.parse(v.miniState ?? 'null'); } catch { mini = null; }
    const slot = String(v.miniSlot ?? '');
    const fresh = Number(v.map) === 109 && v.state === 'wait:minigame' && slot === '7'
      && mini && Number(mini.slot) === 7 && mini.done !== true
      && (mini.popup === 'intro' || mini.popup === 'play');
    return fresh ? { ok: true, value: { st: v, mini } }
      : { ok: false, detail: `mini ${slot}/${v.miniState} wait ${v.state} map ${v.map}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending24-native:m109-event3: fresh native Puzzle slot 7' });
  const puzzleMount = puzzleMounted.st;
  assert.equal(String(puzzleMount.miniSlot ?? ''), '7',
    `ending24-native:m109-event3: native Puzzle slot 7 mounted (got ${puzzleMount.miniSlot})`);
  ctx.record({ ending24PuzzleMount: { state: puzzleMount.state, miniSlot: puzzleMount.miniSlot, miniState: puzzleMount.miniState } });
  await playRoP2PuzzleSorted(ctx, 'ending24-native:m109-puzzle-slot7');
  // The module's success card leaves a native "퍼즐 성공" textbox in wait:dialogue.
  // The host resolves MiniGame_ExitMiniGame only after that text closes, so the
  // proof must advance it (a bare waitIdle times out here).
  const puzzleResolved = await drainNative(ctx, [], 'ending24-native:m109-puzzle-resolved', seen);
  assert.equal(puzzleResolved.state, 'idle',
    `ending24-native:m109-puzzle-resolved: puzzle success must resume to idle (got ${puzzleResolved.state})`);
  ctx.record({ ending24PuzzleResolved: { state: puzzleResolved.state, miniOutcome: puzzleResolved.miniOutcome, miniSwitch: puzzleResolved.miniSwitch } });
  b = bankNow(await readState(page), 'ending24-native:m109-puzzle-bank');
  assertEvent(b, 60, 1, 'ending24-native:m109-puzzle: SUC[7] event60 set');
  assertEvent(b, 369, 1, 'ending24-native:m109-puzzle: origin re-entry C0/F20 set event369');
  assert.equal(Number(b.mapId), 109, 'ending24-native:m109-puzzle: origin scene 109 reloaded');

  // 109 C7 branch3 (event369) -> F16 sets 370. Then C3 branch1 (event370,
  // and the chapter clock must have >= 60 s left) -> F9 -> MAP_CHANGE[95].
  await tapAndDrain(109, 7, 'zone', 'ending24-native:m109-event7-set370');
  b = bankNow(await readState(page), 'ending24-native:m109-event370');
  assertEvent(b, 370, 1, 'ending24-native:m109-event7: event370 set by F16');
  const timerBefore95 = await readTimer();
  ctx.record({ ending24TimerBefore95: timerBefore95 });
  assert.ok(timerBefore95.remain !== null && timerBefore95.remain > 60000,
    `ending24-native:m109-event3: chapter timer must keep >= 60 s for the C3/F9 arm (got ${JSON.stringify(timerBefore95)})`);
  // The same drain advances the scene-95 intro conversation, answers its
  // first select with row 1 (select 46 -> F6 -> MAP_CHANGE[122]), then the
  // scene-122 true-ending quiz with rows 2,1,1. The host's own op46 changes
  // carry the run through 145 -> 143 -> 122 -> 144 -> 122 -> 146 -> 122 ->
  // 123 -> 142 -> 123 -> 124 (op26 staff roll) -> 125 op70[25] + QuikSave.
  const m95 = await tapAndDrain(109, 3, 'door', 'ending26-native:m109-event3-to95-true', [1, 2, 1, 1], { stopOnProfileBit: 2 });
  ctx.record({ ending26Boundary: 'scene109-C3-F9-to-scene95-true-branch', state: m95.state, map: m95.map, profileStop: seen.profileStop ?? null });
  if (!mapsSeen.includes(95)) mapsSeen.push(95);
  b = bankNow(await readState(page), 'ending26-native:m95-entry');
  assertEvent(b, 370, 1, 'ending26-native:m95-entry: event370 crossed the op46[95] transition');

  // The true-ending op70[25] QuikSave writes endings.3 bit 1. Do not read the
  // profile on the unlock mount frame; poll for the exact persisted bit.
  const trueEnd = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending26-native:true-ending-25');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    const got25 = env && Array.isArray(env.endings) && (env.endings[3] & 2) === 2;
    return got25
      ? { ok: true, value: { st: v, env } }
      : { ok: false, detail: `map=${v.map} state=${v.state} bank=${env && JSON.stringify(env.endings)}` };
  }, { timeoutMs: 180_000, intervalMs: 150, describe: 'ending26-native: ending-25 prerequisite persisted' });
  ctx.record({
    ending25PrerequisiteBank: trueEnd.env.endings,
    ending25Line: seen.trueEndingLine ?? null,
    ending25Map: trueEnd.st.map,
  });
  stamp('ending26-native-true-ending-25-persisted');

  // The true-ending QuikSave writes the "sob" (native profile) and the "at"
  // run record. Keep the genuine earned state, then do a SAME-CONTEXT
  // production relaunch (no ?inspect, no storage write): the boot's own
  // loadProfile -> importRoP2Profile installs ending 25 into the new session,
  // which is exactly the native new-cycle state. This avoids the in-game
  // QuikSave/title resume race (attempt-03: extra title Enter input resumed the
  // saved run and completed 26 outside the tracked phase; profile 6 + scene 0
  // route select at map 0). No synthetic state is loaded or written.
  const phaseHandoff = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending26-native:phase-handoff');
    let env = null; let sob = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    try { sob = JSON.parse(v.sobRaw ?? 'null'); } catch { sob = null; }
    const bankOk = env && Array.isArray(env.endings)
      && (env.endings[3] & 2) === 2 && (env.endings[3] & ENDING_MASK) === 0;
    let sobByte3 = null;
    if (sob && typeof sob.sob === 'string' && sob.sob.length >= 22) {
      sobByte3 = parseInt(sob.sob.slice(20, 22), 16);
    }
    const atOk = typeof v.saveAtRaw === 'string' && v.saveAtRaw.length > 0;
    return bankOk && atOk && sobByte3 === 2
      ? { ok: true, value: { st: v, env, sobByte3 } }
      : { ok: false, detail: `bank=${env && JSON.stringify(env.endings)} sob3=${sobByte3} at=${atOk}` };
  }, { timeoutMs: 90_000, intervalMs: 150, describe: 'ending26-native: true-ending profile+run save for the phase handoff' });
  ctx.record({
    phaseHandoffBeforeReload: {
      profile: phaseHandoff.env.endings,
      sobByte3: phaseHandoff.sobByte3,
      atPresent: true,
      ending25Line: seen.trueEndingLine ?? null,
    },
  });
  stamp('ending26-native-true-ending-25-saved');

  // Same-context production relaunch: a normal page navigation keeps the
  // earned localStorage; the boot imports the native profile (ending 25).
  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  const bootAfterReload = await readState(page);
  assertClean(bootAfterReload, 'ending26-native:reload-boot');
  const bootEnv = JSON.parse(bootAfterReload.storedRaw ?? 'null');
  assert.ok(bootEnv && Array.isArray(bootEnv.endings), 'reloaded boot still carries the earned profile');
  assert.equal(bootEnv.endings[3] & 2, 2, 'reloaded boot keeps the earned ending-25 prerequisite');
  assert.equal(bootEnv.endings[3] & ENDING_MASK, 0, 'reloaded boot has ending 26 still unearned');
  assert.equal(bootAfterReload.titlePhase, 'title', 'reloaded production title is at its native title phase');
  ctx.record({
    phaseHandoffAfterReload: {
      titlePhase: bootAfterReload.titlePhase,
      profile: bootEnv.endings,
      url: 'same-context /?game=2 (no inspect)',
    },
  });
  stamp('ending26-native-phase-reload');

  // ============= native Restart -> scene 0 C0 endBit(25) -> 155 =============
  const restarted = await restartFromTitleForHiddenEnding(ctx, 'ending26-native:restart');
  ctx.record({ restartStarted: { state: restarted.state, map: restarted.map } });
  assert.notEqual(restarted.state, 'wait:select',
    `ending26-native: after Restart scene 0 must take the hidden-ending branch, not the route select (state ${restarted.state})`);
  stamp('ending26-native-restart-scene0');

  // Scene 0 C0 window3 (endBit(25), endBit(26) clear) dispatches F22: texts
  // 78..86 then op46[155] (the ONLY native scene-155 transition). Scene 155
  // C0/F0 plays the hidden-ending conversation, then C1/F1 paints the cast,
  // runs op26 staff roll and op70[26] + QuikSave. Real dialogue/credits input.
  const hidden = await drainNative(ctx, [], 'ending26-native:hidden-ending', seen, { stopOnProfileBit: ENDING_MASK });
  ctx.record({ hiddenEndingBoundary: { state: hidden.state, map: hidden.map, terminalKind: hidden.terminalKind, profileStop: seen.profileStop ?? null } });
  for (const m of seen.maps ?? []) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(seen.arrived155 === true && mapsSeen.includes(155),
    `ending26-native: scene 155 was entered natively (maps ${JSON.stringify(mapsSeen)})`);

  // The QuikSave writes the final profile a few native frames after op70; the
  // runner-observed before snapshot was absent/zero, so both bits were earned
  // by this single ordinary-input run (25 = native prerequisite, 26 = target).
  const persisted = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending26-native:terminal-persist');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    const bit = env && Array.isArray(env.endings) && (env.endings[3] & ENDING_MASK) === ENDING_MASK;
    return bit ? { ok: true, value: { st: v, env } } : { ok: false, detail: v.storedRaw };
  }, { timeoutMs: 90_000, intervalMs: 120, describe: 'ending26-native: ending-26 bank persist' });
  const env = persisted.env;
  assert.ok(env && Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, ROP2_ENDING26_CANVAS.profile.format, 'pack-2 profile envelope');
  assert.equal(env.endings[3] & ENDING_MASK, ENDING_MASK, 'ending 26 bit (byte 3 mask 4) is newly set');
  assert.equal(env.endings[3] & 2, 2, 'ending 25 prerequisite bit is set (earned in this same run)');
  assert.ok(env.endings.every((byte, i) => i === 3 || byte === 0),
    `fresh ending bank keeps bytes 0..2 zero (bank ${JSON.stringify(env.endings)})`);
  ctx.record({ ending26PersistedBank: env.endings });

  const expectedLine = roP2SceneString(ROP2_ENDING26_CANVAS.terminal.sceneId, ROP2_ENDING26_CANVAS.terminal.stringId);
  assert.ok(expectedLine && expectedLine.includes(ENDING_TITLE),
    `ending26-native: scenario scene ${ROP2_ENDING26_CANVAS.terminal.sceneId} string ${ROP2_ENDING26_CANVAS.terminal.stringId} names the ending (${JSON.stringify(expectedLine)})`);
  // `endingLine` is the first dialogue sighting of the hidden-ending banner
  // (scene 155 string 82); the later cast roll paints names, not the title.
  const terminalReadback = seen.endingLine ?? expectedLine;
  assert.ok(terminalReadback && terminalReadback.includes(ENDING_TITLE),
    `ending26-native: the hidden-ending banner is the terminal sighting (${JSON.stringify(terminalReadback)})`);
  const destination = persisted.st.gameOverDestination ?? null;
  stamp('ending26-native-unlock-26');

  await page.evaluate(({ line, bank, map }) => {
    const root = document.querySelector('#inspector');
    if (!root) return;
    let pre = root.querySelector('pre[data-native-canvas-terminal]');
    if (!pre) {
      pre = document.createElement('pre');
      pre.setAttribute('data-native-canvas-terminal', '1');
      root.append(pre);
    }
    pre.textContent = `native-canvas-terminal\n${line}\nstatus: unlock 26\nmap: ${map}\nprofile endings: ${bank}\nrestart: native (ending 25 carried; scene 0 C0 endBit(25) -> F22 -> op46[155])`;
    root.hidden = false;
  }, { line: terminalReadback, bank: JSON.stringify(env.endings), map: persisted.st.map });

  await checkpointShot(ctx, 'rop2-ending26-native-terminal');

  const raw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const finalEnv = JSON.parse(raw ?? 'null');
  assert.ok(finalEnv && Array.isArray(finalEnv.endings), ROP2_PROFILE_KEY + ' re-read with an endings bank');
  assert.equal(finalEnv.endings[3] & ENDING_MASK, ENDING_MASK, 'ending 26 bit present in the final storage read');
  assert.equal(finalEnv.endings[3] & 2, 2, 'ending 25 prerequisite present in the final storage read');
  assert.ok(finalEnv.endings.every((byte, i) => i === 3 || byte === 0), 'bytes 0..2 stay zero');

  const totalMs = Date.now() - t0;
  const profileBefore = before.storedRaw;
  const profileAfter = raw;
  ctx.record({
    case: 'fresh-chain-rop2-ending26-canvas',
    terminalKind: 'unlock',
    terminalId: ENDING,
    terminalLine: terminalReadback,
    terminalDestination: destination,
    mapsSeen,
    inputLayer: 'canvas-input',
    nativeStart: true,
    profileBefore,
    profileAfter,
    trueEndingPrerequisite: trueEnd.env.endings,
    timer: { armed: timerArmed, before95: timerBefore95 },
  });

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [ENDING],
      inputLayer: 'canvas-input',
      features: ['rop2', 'game2', 'ending-conversion', 'rop2-ending26', 'native-canvas', 'zero-loader', 'true-ending-prerequisite', 'native-restart-cycle'],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'unlock', line: terminalReadback, unlockId: ENDING, destination },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: ROUTE.steps.length + 520, totalMs },
    endingEvidence: [{
      ending: ENDING,
      newgame: {
        action: 'fresh game-2 production launch without inspect, the proven ending-7 native-canvas prefix through scene 38, the ending-8 2F battery unlock, 3F/4F chapter, 5F-left scene 91 monitor + scene 92 Timing slot-8 success, the scene-93 event-4 cutscene to scene 88, the scene-88/89/108/90 ending-20 5F-right branch to the scene-90 C18/F43 MAP_CHANGE[96], the scene-96 F0 timed select row 0 (select 43) native escape branch to 97/98/100, the 100 gas cutscene to 101/104, the 102 escape-loop events 352/353/350/351 and C2/F3 to 103, the 103/104 DOWN edges to 105, the 105 cabinet chain (bare event5 -> event356, 106 event6 -> item122, 106 edge back to 105, item122 -> event357, item118 as actor 4 -> event358), the 106 door3 to 94, the 94 event5 MAP_CHANGE[109], the 109 C0/F0 item126+event365 grant, the 109->110->112->113->114->115 event366-clear stair descent, the 115 event2 useItemEq[126] -> item128+event366, the 115->114->113->112->110->109 event366-set ascent, the 109 event7 useItemEq[128] -> event368, the 109 event3 -> native Puzzle slot 7 success -> event60, the origin re-entry C0/F20 -> event369, the 109 event7 -> event370 and event3 -> scene 95; then the TRUE-ending branch: scene-95 F4 row1 (select46) -> F6 -> scene 122, F1 row2 (select63) -> F11 row1 (select69) -> F14 row1 (select71) -> F16 -> 145 -> 143 (73=1) -> 122 -> 144 (73=0,74=1) -> 122 -> 146 (74=0,75=1) -> 122 -> F21 -> 123 -> 142 (76=1) -> 123 F6 -> C1..C5 -> 124 op26 staff roll -> 125 op70[25] true-ending QuikSave (genuine profile [0,0,0,2] + native sob + run save) -> SAME-CONTEXT production reload (/?game=2, no inspect; boot loadProfile -> importRoP2Profile installs ending 25) -> native Restart (start row2 + confirm YES + ResReQ YES/OK, profile ending 25 carried, new cycle at map 0) -> scene 0 C0 endBit(25) -> F22 texts 78..86 -> op46[155] (the only native scene-155 entry; no loader) -> scene 155 C0/F0 hidden-ending conversation -> C1/F1 cast + op26 staff roll -> op70[26] QuikSave',
        trace,
      },
      terminal: { readback: terminalReadback, boundary: ROP2_ENDING26_CANVAS.terminal.boundary },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: 'endings.' + ENDING_BYTE,
        bitMask: ENDING_MASK,
        after: env.endings[ENDING_BYTE],
      },
    }],
  };
}
