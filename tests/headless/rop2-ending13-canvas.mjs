/** Fresh RoP2 ending-13 NATIVE CANVAS playthrough (browser-live).
 *
 *  Current tree, production canvas only:
 *  - no `?inspect=1` (details.nativeStart=true, runner nativeStartVerified),
 *  - no `#rop2-*` console gameplay verbs,
 *  - no loader-frame scene entry (the frozen guide's `enter:85` is REPLACED by
 *    the real conditional 3F/4F chapter: 51 -> 57 -> 60 -> 54 -> 59 -> 58 ->
 *    62 -> 63 -> 62 -> 64 -> 82 -> 86 -> 85),
 *  - no storage/VM/profile seeding, no fast plan, no clock injection.
 *
 *  Ending 11 is the scene-85 4F stairs select death
 *  (`scene 85 func 3 op15(11)` -> gameover id 11 -> `endings.1` bit 8).
 *  This driver first replays the PROVEN ending-7 native canvas prefix through
 *  scene 38 (M38), then the PROVEN ending-10 native 2F/3F branch through scene
 *  57, and finally the real 4F chapter with ordinary in-game input only:
 *
 *  1. M38 event 2 -> C2/F3 sets event131; event 6 -> item 36; native DOWN
 *     edge back to M37 -> M35 -> M33 -> M31.
 *  2. Ending-8 battery unlock: M33 event16 item38, M35 event12 item37,
 *     use37 on event19 -> item35, merges 37+38 -> 39, 35+39 -> 40;
 *     M31 event16 item27, event9 event133, battery40 as actor7 on event9
 *     -> event135 + situSwitch[12,1], native C11 -> event134, door3 -> M39.
 *  3. M39/M44 card-key chain (27->140, 44->141, event6 item43,
 *     36+43 -> 45+36, 45 on event4 -> 147 -> scene44, 48/47/46 on zones
 *     5/6/7 -> 149/152/155, 44 on zone8 -> 158) back to M31/M33/M35;
 *     M35 entry sets168, door4 -> scene41.
 *  4. Scene 41: door10 item51, event7 sets 169/172, event8 item49,
 *     merge 44+49 -> 50, item50 on event7 sets171 (gives 44 back),
 *     event9 sets178, item36+event2 sets176, item36+char7+event2 sets177,
 *     event2 sets179, item51+event9 sets180, event2 launches the native
 *     Timing minigame slot 4. SUCCESS -> entry F37 -> scene121 -> 53,
 *     event5 -> 46.
 *  5. 3F: scene46 event14 item54, door2 sets184 -> 47; scene47 events
 *     187..197, item55/58/61; disassemble 55 -> 56+57, merge 57+58 -> 59,
 *     merge 59+61 -> 60; DOWN -> 46; item56+char1 on event6 sets198;
 *     item60 on event6 -> item52; 47 door2 use52 -> 202 -> 48; 48 door3
 *     use54 -> 214 -> 49; 49 event5 item68, event9 select item69,
 *     merge 68+69 -> 70+71, event7 sets220, item70 -> 221, event7 launches
 *     Digi minigame slot 3. SUCCESS -> 54 -> entry F2 sets222 -> door3 -> 50.
 *  6. 3F rear: scene50 entry gives item44, event6 gives item73; door2 ->
 *     51; scene51 event7 gives item72; item44+char6 on event8 sets234;
 *     item72 on event8 sets235; DOWN edge -> 50; item72+char5 on event3
 *     sets237; 50 door2 -> 51; item73 on event8 sets236; DOWN -> 50;
 *     event3 launches Clock minigame slot 5 after setting event388.
 *     SUCCESS -> 50 door2 -> 51; door2 -> minigame slot 1 (Ana) SUCCESS ->
 *     event52; entry F2 with 52+388 sets238; door2 -> scene57.
 *  7. Scene57 event15 select row0 -> scene57 F23 `GAMEOVER[10]`.
 *
 *  Every world step is a real pointer tap on the production canvas resolved
 *  from the staged scenario (`roP2WorldScene` + `tapRoP2HotspotMouse`); item
 *  use / merge / character switch / disassemble are real QuickMenu keyboard
 *  input on the live page (Digit3 / arrows / Enter). Minigames are played
 *  through their own native surfaces with real keyboard input; the answer
 *  digits come from the module's own published state. Dialogue drains on
 *  observed progress, never a fixed low cap.
 *
 *  The runner's own before/after storage fingerprints and terminal DOM
 *  observation remain the acceptance evidence; this driver only publishes the
 *  native terminal sighting into the existing #inspector observation sink
 *  (the same text source the console driver uses, never a gameplay verb).
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import { rop2GotoNormalTitle, rop2TouchNewGame, playRoP2Timing } from './rop2-host-play.mjs';
import {
  clickRoP2Logical, roP2SceneString, openRoP2ItemMenuMouse,
  roP2ItemSlotPoint,
} from './rop2-surface-menu.mjs';
import {
  playRoP2DigiDigits, playRoP2AnaDigits, playRoP2Clock,
  waitForRoP2Verdict, dismissRoP2Card,
} from './rop2-surface-minigame.mjs';
import { popupRowAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import {
  roP2WorldScene, readRoP2WorldNav, roP2WorldCamera, roP2WorldTapPoint,
  roP2WaitOkIdle, roP2WaitOkDispatch, roP2LastOkSeq,
} from './rop2-world-tap.mjs';
import { ROP2_PROFILE_KEY } from './rop2-ending-driver.mjs';
import { ROP2_ENDING7_CANVAS_ROUTE } from './rop2-ending7-canvas-data.mjs';
import { ROP2_ENDING13_CANVAS } from './rop2-ending13-canvas-data.mjs';

const ROUTE = ROP2_ENDING7_CANVAS_ROUTE;
const ENDING = 13;
const ENDING_BYTE = ENDING >> 3; // 1
const ENDING_MASK = 1 << (ENDING & 7); // 32
const ENDING_TITLE = ROP2_ENDING13_CANVAS.title;
const PROFILE_FORMAT = ROP2_ENDING13_CANVAS.profile.format;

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
      gameOver: d.rop2GameOver ?? null,
      gameOverId: d.rop2GameOverId ?? null,
      gameOverDestination: d.rop2GameOverDestination ?? null,
      gameOverError: d.rop2GameOverError ?? null,
      hostError: d.rop2HostError ?? null,
      tapError: d.rop2SoftkeyError ?? null,
      storedRaw: (() => { try { return window.localStorage.getItem('roomofprey2.profile'); } catch { return null; } })(),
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
}

async function waitIdle(ctx, label) {
  return poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs: 20_000, intervalMs: 40, describe: `${label}: idle` });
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
    await page.waitForTimeout(50);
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
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: select row ${want} committed` });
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
  }, { timeoutMs: 20_000, intervalMs: 40, describe: `${label}: native Balance minigame mounted` });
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
    }, { timeoutMs: 8_000, intervalMs: 40, describe: `${label}: intro dismissed, play running` });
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
  }, { timeoutMs: 12_000, intervalMs: 40, describe: `${label}: minigame result accepted` });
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
  }, { timeoutMs: 20_000, intervalMs: 40, describe: `${label}: minigame slot published` });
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
    }, { timeoutMs: 12_000, intervalMs: 40, describe: `${label}: minigame card mounted` });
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
    }, { timeoutMs: 12_000, intervalMs: 40, describe: `${label}: minigame answer published` });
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
 *  text, reveal, page/turn/owner) and stop only after a real no-progress
 *  window (120 taps x 140 ms ~= 17 s) — with the exact boundary recorded. */
async function drainNative(ctx, picks, label, seen = {}) {
  const { page } = ctx;
  let stall = 0;
  let lastSig = '';
  for (let i = 0; i < 2000; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.dialogueText) seen.lastDialogue = st.dialogueText;
    if (st.state === 'gameover') return st;
    if (st.state === 'idle') {
      await page.waitForTimeout(50);
      const again = await readState(page);
      assertClean(again, label);
      if (again.state === 'idle') return again;
      continue;
    }
    if (st.state === 'wait:minigame') {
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
      await page.waitForTimeout(50);
      continue;
    }
    await page.waitForTimeout(50);
  }
  const last = await readState(page);
  throw new Error(`${label}: drain input budget exhausted (state=${last.state} reveal=${last.dialogueRevealState} page=${last.dialoguePage} text=${JSON.stringify(last.dialogueText)})`);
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
        // A placed event sprite whose action-0 collision is a zero-size point
        // is still latched by the native hit test at that point (objects are
        // tested before zones). Probe the placed anchor with the native cursor
        // rect reach rather than dropping the sprite carrying the event id.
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
  }, { timeoutMs: 4000, intervalMs: 40, describe: `${label}: republished clear bank` }).catch(() => null);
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
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: QuickMenu open` });
  if (opened.state === 0) {
    await page.keyboard.press('ArrowDown');
    return poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: `qm ${st.quickMenu}` };
    }, { timeoutMs: 8_000, intervalMs: 40, describe: `${label}: QuickMenu inventory leaf` });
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
    await page.waitForTimeout(50);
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
  }, { timeoutMs: 8_000, intervalMs: 40, describe: `${label}: QuickMenu command leaf` });
  let sel = Number(main.cmdSel ?? 0);
  let guard = 0;
  while (sel !== cmd) {
    if (guard++ > 6) throw new Error(`${label}: command cursor ${sel} never reached ${cmd}`);
    await page.keyboard.press(sel < cmd ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(50);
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
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: QuickMenu item confirmed` });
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
  }, { timeoutMs: 9_000, intervalMs: 40, describe: `${label}: QuickMenu merge leaf` });
  let partner = Number(merge.partner ?? 0);
  let guard = 0;
  while (partner !== slotB) {
    if (guard++ > 20) throw new Error(`${label}: merge partner ${partner} never reached slot ${slotB}`);
    await page.keyboard.press(partner < slotB ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(50);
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
    // A result notice may close the leaf in the same frame as the bag write;
    // the live-bank mirror can be one frame stale. The per-step bank oracle
    // below is the exact verifier, so accept the close and let it decide.
    if (!q?.open) return { ok: true, value: q };
    return { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
  }, { timeoutMs: 10_000, intervalMs: 90, describe: `${label}: QuickMenu merge result` });
  await ackQuickMenuNotices(ctx, label);
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: QuickMenu merge closed` });
  return readState(page);
}

/** Native QuickMenu disassemble: inventory slot -> command 분해 (0) ->
 *  processItemDisAsm -> ack result/close. */
async function disasmQuickMenu(ctx, slot, label) {
  const { page } = ctx;
  // Capture the pre-command bag: the native command-leaf Enter can already
  // execute the disassembly in the same frame on fast input, so a snapshot
  // taken after openQuickMenuCommand can be the post-disasm bag and make the
  // result poll wait forever on a change that already happened.
  const beforeState = await readState(page);
  const beforeBag = JSON.stringify(parseQuickMenu(beforeState)?.bag ?? []);
  let beforeLiveInv = null;
  try { beforeLiveInv = JSON.parse(beforeState.liveBank ?? 'null')?.inventory ?? null; } catch { beforeLiveInv = null; }
  await ensureQuickMenuInventory(ctx, label);
  await moveQuickMenuCursor(ctx, slot, label);
  await openQuickMenuCommand(ctx, 0, label);
  const bagChanged = (st, q) => {
    if (q?.bag && JSON.stringify(q.bag) !== beforeBag) return true;
    let liveInv = null;
    try { liveInv = JSON.parse(st.liveBank ?? 'null')?.inventory ?? null; } catch { liveInv = null; }
    return Array.isArray(liveInv) && Array.isArray(beforeLiveInv)
      && JSON.stringify(liveInv) !== JSON.stringify(beforeLiveInv);
  };
  // The command already queued disassembly. Wait for Render before acknowledging the notice.
  await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    // The disasm result notice may close the leaf in the same frame as the
    // bag write (the ending-1 lane hit the analogous merge race); accept the
    // live inventory change, then let the frozen per-step bank oracle verify
    // the exact item.
    if (bagChanged(st, q)) return { ok: true, value: q };
    if (q.state === 5) return { ok: false, detail: 'QuickMenu disasm error state' };
    // Same-frame close/bag-write race: accept the close; the step bank oracle
    // verifies the exact disassembly outputs.
    if (!q?.open) return { ok: true, value: q };
    return { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
  }, { timeoutMs: 10_000, intervalMs: 90, describe: `${label}: QuickMenu disasm result` });
  await ackQuickMenuNotices(ctx, label);
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: QuickMenu disasm closed` });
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
  }, { timeoutMs: 9_000, intervalMs: 40, describe: `${label}: QuickMenu pass leaf` });
  const row = roster.indexOf(charId);
  assert.ok(row >= 0, `${label}: char ${charId} is in the enabled roster [${roster.join(',')}]`);
  let charRow = Number(pass.partner ?? 0);
  let guard = 0;
  while (charRow !== row) {
    if (guard++ > 12) throw new Error(`${label}: pass char row ${charRow} never reached ${row}`);
    await page.keyboard.press(charRow < row ? 'ArrowDown' : 'ArrowUp');
    await page.waitForTimeout(50);
    charRow = Number(parseQuickMenu(await readState(page))?.partner ?? 0);
  }
  await page.keyboard.press('Enter');
  const closed = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 40, describe: `${label}: QuickMenu pass confirmed` });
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
/** Let the armed chapter clock run in REAL time while feeding any alarm
 *  dialogue/select through ordinary canvas input. The map-24 entry op28[10]
 *  arms 10 minutes; scene-30 C2/F5 needs timerRemain < 3 minutes to set
 *  event120 (the 4F access bit) on the ordinary door-2 tap. No clock write. */
async function waitChapterClock(ctx, seen, label, durationMs) {
  const { page } = ctx;
  const started = Date.now();
  let advances = 0;
  while (Date.now() - started < durationMs) {
    const st = await readState(page);
    assertClean(st, label);
    if (st.dialogueText) seen.lastDialogue = st.dialogueText;
    if (st.state === 'gameover') {
      throw new Error(`${label}: chapter clock expired into gameover ${st.gameOverId} after ${Date.now() - started}ms`);
    }
    if (st.state === 'wait:minigame') throw new Error(`${label}: unexpected minigame during the chapter-clock wait`);
    if (st.state === 'wait:select') {
      await chooseSelectRow(ctx, 0, `${label}:select`);
      continue;
    }
    if (st.state === 'wait:dialogue' || st.state === 'wait:popup') {
      advances += 1;
      await clickRoP2Logical(ctx, 120, 200, `${label}:advance-${advances}`);
      await page.waitForTimeout(60);
      continue;
    }
    await page.waitForTimeout(1000);
  }
  ctx.record({ chapterClockWait: { label, durationMs, elapsedMs: Date.now() - started, advances } });
  return readState(page);
}

export async function runFreshRoP2Ending13Canvas(ctx) {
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
  const tapAndDrain = async (mapId, eventId, prefer, label, picks = []) => {
    const kind = await tapWorldEvent(ctx, mapId, eventId, prefer, label);
    ctx.record({ nativeStep: label, hotspotKind: kind, eventId });
    stamp(`${label}:tap-${kind}-${eventId}`);
    return drainNative(ctx, picks, label, seen);
  };
  const edgeAndDrain = async (mapId, label) => {
    const edge = await tapEdgeBandMouse(ctx, label);
    ctx.record({ nativeStep: label, edgeDir: 1, edge: 2, eventId: edge.tap?.eventId, dispatch: edge.nav?.dispatch });
    stamp(`${label}:edge-down`);
    const st = await drainNative(ctx, [], label, seen);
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
      `ending 8 bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
  }
  ctx.record({ ending13ProfileBefore: before.storedRaw });
  stamp('ending13-canvas-title-no-inspect');

  const played = await rop2TouchNewGame(ctx, {
    tap: (x, y, l) => clickRoP2Logical(ctx, x, y, l),
  });
  assert.equal(played.opening?.dialogues, 49, 'the production opening played 49 textboxes');
  assert.equal(played.opening?.selects, 1, 'the production opening answered its op65 select by canvas tap');
  assert.equal(played.opening?.popups, 3, 'the production opening dismissed 3 popups by canvas tap');
  assert.equal(played.map, '0', 'new game ends the played opening at scene 0');
  stamp('ending13-canvas-newgame-opened-map0');
  ctx.record({ case: 'fresh-chain-rop2-ending13-canvas', route: 'ending-13-native', prefix: 'ending-7-canvas', branch: 'ending-10-native-prefix + 4F chapter' });

  const picks = [...(ROUTE.picks ?? [])];
  if (picks[0] === 0) picks.shift();
  let st = await waitIdle(ctx, 'ending13-canvas:start');

  // ---- proven ending-7 prefix through M38 (step 147) ----
  for (let i = 1; i < ROUTE.steps.length; i += 1) {
    const step = ROUTE.steps[i];
    if (step.n > 147) break;
    const a = actionOf(step);
    const label = `ending13-canvas:prefix${step.n}:${a.kind}`;
    const cur = await readState(page);
    assertClean(cur, label);
    assert.equal(Number(cur.map), step.beforeMap, `${label}: starts in scene ${step.beforeMap} (got ${cur.map})`);

    // Real 4F access: the ending-7 route's second scene-30 visit already ran
    // event7 (C7/F21 sets event119). Let the 10-minute chapter clock run in
    // real time until scene-30 C2/F5's <3-minute arm is true, then the
    // ordinary door-2 tap sets event120 and walks 30 -> 43 -> 31. This
    // replaces the route's loader-free-but-4F-blind step 143.
    if (step.n === 143) {
      let clockBank = bankNow(await readState(page), `${label}:clock`);
      if ((((clockBank.events ?? [])[119 >> 3] ?? 0) >> (119 & 7) & 1) !== 1) {
        await tapAndDrain(30, 7, 'zone', `${label}:event7-set119`);
        clockBank = bankNow(await readState(page), `${label}:clock-119`);
      }
      assertEvent(clockBank, 119, 1, `${label}:event119`);
      // Ending 13 does not need the scene-82/85 4F-stairs gate (event120).
      // Once event119 is armed, the ordinary scene-30 door-2 tap takes the
      // C2/F6 branch and walks 30 -> 43 -> 31 directly. This is the same
      // in-engine chapter transition without the 7-minute clock wait.
      const clockMap = Number((await readState(page)).map);
      if (clockMap === 30) {
        await tapAndDrain(30, 2, 'door', `${label}:door2-event119-to-31`);
      } else if (clockMap === 29) {
        await tapAndDrain(29, 2, 'door', `${label}:door2-event119-to-31`);
      } else {
        throw new Error(`${label}: chapter transition ended on unexpected scene ${clockMap}`);
      }
      st = await readState(page);
      assert.equal(Number(st.map), 31, `${label}: the event119 30/29 -> 43 -> 31 landing (got ${st.map})`);
      const clockAfter = bankNow(st, `${label}:clock-after`);
      assertEvent(clockAfter, 119, 1, `${label}:event119-preserved`);
      ctx.record({ ending13ClockAccess: { event119: 1, map: Number(st.map), inventory: clockAfter.inventory } });
      mapsSeen.push(31);
      stamp(`${label}:event119-30-43-31`);
      continue;
    }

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
      if (step.n < 143) {
        assertLiveBank(step, after.liveBank, label);
      } else {
        // Step 143 is replaced by the real timer-gated 4F access (event120);
        // later frozen banks predate that bit, so verify the map landing and
        // the driver's explicit event assertions instead of the stale bank.
        assert.equal(Number(after.map), step.bank.mapId,
          `${label}: scene landing ${step.bank.mapId} (got ${after.map})`);
      }
    }
    mapsSeen.push(step.bank.mapId);
    if (step.bank.wait === 'gameover' || st.state === 'gameover') {
      throw new Error(`${label}: prefix unexpectedly reached gameover`);
    }
  }
  st = await assertMap(38, 'ending13-canvas:prefix-m38');
  const m38 = bankNow(st, 'ending13-canvas:m38');
  assertEvent(m38, 131, 0, 'ending13-canvas:m38');
  ctx.record({ ending13M38: { events: m38.events, situ: m38.situ, inventory: m38.inventory } });
  stamp('ending13-canvas-m38-reached');

  // =================== M38: item36 + backtrack ===================
  await tapAndDrain(38, 2, 'door', 'ending13-canvas:m38-event2');
  let b = bankNow(await readState(page), 'ending13-canvas:m38-after-event2');
  assertEvent(b, 131, 1, 'ending13-canvas:m38-after-event2');
  await tapAndDrain(38, 6, 'zone', 'ending13-canvas:m38-event6-item36');
  b = bankNow(await readState(page), 'ending13-canvas:m38-item36');
  slotOfType(b, 36, 'ending13-canvas:m38-item36');
  ctx.record({ ending13M38: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending13-canvas-m38-item36');

  await edgeAndDrain(37, 'ending13-canvas:m38-edge-down');
  await edgeAndDrain(35, 'ending13-canvas:m37-edge-down');
  await tapAndDrain(35, 2, 'door', 'ending13-canvas:m35-door2-to-33');
  await assertMap(33, 'ending13-canvas:back-m33');
  await tapAndDrain(33, 2, 'door', 'ending13-canvas:m33-door2-to-31');
  await assertMap(31, 'ending13-canvas:back-m31');

  // =================== 2F battery unlock (ending-8 proven chain) ===================
  await tapAndDrain(31, 2, 'door', 'ending13-canvas:m31-door2-to-33');
  await assertMap(33, 'ending13-canvas:item-m33');
  await tapAndDrain(33, 16, 'zone', 'ending13-canvas:m33-event16-item38');
  b = bankNow(await readState(page), 'ending13-canvas:m33-item38');
  slotOfType(b, 38, 'ending13-canvas:m33-item38');
  await tapAndDrain(33, 3, 'door', 'ending13-canvas:m33-door3-to-35');
  await assertMap(35, 'ending13-canvas:item-m35');
  await tapAndDrain(35, 12, 'zone', 'ending13-canvas:m35-event12-item37');
  b = bankNow(await readState(page), 'ending13-canvas:m35-item37');
  slotOfType(b, 37, 'ending13-canvas:m35-item37');
  await armType(37, 'ending13-canvas:m35-arm37');
  await tapAndDrain(35, 19, 'zone', 'ending13-canvas:m35-event19-use37');
  b = bankNow(await readState(page), 'ending13-canvas:m35-item35');
  slotOfType(b, 35, 'ending13-canvas:m35-item35');

  b = bankNow(await readState(page), 'ending13-canvas:craft39-before');
  await mixQuickMenu(ctx, slotOfType(b, 37, 'ending13-canvas:craft39'), slotOfType(b, 38, 'ending13-canvas:craft39'), 'ending13-canvas:craft39');
  await waitIdle(ctx, 'ending13-canvas:craft39');
  b = bankNow(await readState(page), 'ending13-canvas:craft39-after');
  slotOfType(b, 39, 'ending13-canvas:craft39-after');
  await mixQuickMenu(ctx, slotOfType(b, 35, 'ending13-canvas:craft40'), slotOfType(b, 39, 'ending13-canvas:craft40'), 'ending13-canvas:craft40');
  await waitIdle(ctx, 'ending13-canvas:craft40');
  b = bankNow(await readState(page), 'ending13-canvas:craft40-after');
  assert.deepEqual([...(b.inventory ?? [])].sort((x, y) => x - y), [36, 40], `ending13-canvas:craft40-after: bag is item36 + the battery 40 (got ${JSON.stringify(b.inventory)})`);

  await tapAndDrain(35, 2, 'door', 'ending13-canvas:return-m35-door2');
  await assertMap(33, 'ending13-canvas:return-m33');
  await tapAndDrain(33, 2, 'door', 'ending13-canvas:return-m33-door2');
  await assertMap(31, 'ending13-canvas:return-m31');
  await tapAndDrain(31, 16, 'zone', 'ending13-canvas:m31-event16-item27');
  b = bankNow(await readState(page), 'ending13-canvas:m31-item27');
  slotOfType(b, 27, 'ending13-canvas:m31-item27');
  await tapAndDrain(31, 9, 'zone', 'ending13-canvas:m31-event9-set133');
  b = bankNow(await readState(page), 'ending13-canvas:m31-event133');
  assertEvent(b, 133, 1, 'ending13-canvas:m31-event133');

  const armed40 = await armType(40, 'ending13-canvas:m31-arm40');
  const roster40 = armed40.bank.roster ?? [];
  assert.ok(roster40.includes(7), `ending13-canvas:m31: actor 7 is in roster ${JSON.stringify(roster40)}`);
  await charQuickMenuPass(ctx, armed40.slot, 7, roster40, 'ending13-canvas:m31-battery-actor7');
  await waitIdle(ctx, 'ending13-canvas:m31-battery-armed');
  b = bankNow(await readState(page), 'ending13-canvas:m31-battery-armed');
  assert.equal(b.useData?.[0], 40, `ending13-canvas:m31-battery-armed: battery 40 armed (useData ${JSON.stringify(b.useData)})`);
  assert.equal(Number(b.useDataChar), 7, `ending13-canvas:m31-battery-armed: actor 7 (useDataChar ${b.useDataChar})`);
  await tapAndDrain(31, 9, 'zone', 'ending13-canvas:m31-event9-use40');
  b = bankNow(await readState(page), 'ending13-canvas:m31-battery-use');
  assertEvent(b, 135, 1, 'ending13-canvas:m31-battery-use');
  assertSitu(b, 12, 1, 'ending13-canvas:m31-battery-use');
  await pressSituKey(ctx, 'ending13-canvas:m31-c11');
  await drainNative(ctx, [], 'ending13-canvas:m31-c11-settle', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m31-c11-settle');
  assertEvent(b, 134, 1, 'ending13-canvas:m31-c11-settle');
  await tapAndDrain(31, 3, 'door', 'ending13-canvas:m31-door3-unlocked');
  await assertMap(39, 'ending13-canvas:at-m39');

  // =================== M39/M44 card-key chain ===================
  await armType(27, 'ending13-canvas:m39-arm27');
  await tapAndDrain(39, 5, 'zone', 'ending13-canvas:m39-event5-use27');
  b = bankNow(await readState(page), 'ending13-canvas:m39-event140');
  assertEvent(b, 140, 1, 'ending13-canvas:m39-event140');
  await tapAndDrain(39, 8, 'zone', 'ending13-canvas:m39-event8-item44');
  b = bankNow(await readState(page), 'ending13-canvas:m39-item44');
  slotOfType(b, 44, 'ending13-canvas:m39-item44');
  await armType(44, 'ending13-canvas:m39-arm44');
  await tapAndDrain(39, 5, 'zone', 'ending13-canvas:m39-event5-use44');
  b = bankNow(await readState(page), 'ending13-canvas:m39-event141');
  assertEvent(b, 141, 1, 'ending13-canvas:m39-event141');
  await clearCursor('ending13-canvas:m39-clear-after-44');
  await tapAndDrain(39, 6, 'zone', 'ending13-canvas:m39-event6-item43');
  b = bankNow(await readState(page), 'ending13-canvas:m39-item43');
  slotOfType(b, 43, 'ending13-canvas:m39-item43');
  b = bankNow(await readState(page), 'ending13-canvas:craft45-before');
  await mixQuickMenu(ctx, slotOfType(b, 36, 'ending13-canvas:craft45'), slotOfType(b, 43, 'ending13-canvas:craft45'), 'ending13-canvas:craft45');
  await waitIdle(ctx, 'ending13-canvas:craft45');
  b = bankNow(await readState(page), 'ending13-canvas:craft45-after');
  slotOfType(b, 45, 'ending13-canvas:craft45-after');
  slotOfType(b, 36, 'ending13-canvas:craft45-after');
  await clearCursor('ending13-canvas:craft45-clear');
  await tapAndDrain(39, 9, 'zone', 'ending13-canvas:m39-event9-item46');
  await tapAndDrain(39, 10, 'zone', 'ending13-canvas:m39-event10-item47');
  await tapAndDrain(39, 12, 'zone', 'ending13-canvas:m39-event12-item48');
  b = bankNow(await readState(page), 'ending13-canvas:m39-items');
  for (const type of [45, 46, 47, 48]) slotOfType(b, type, 'ending13-canvas:m39-items');
  await armType(45, 'ending13-canvas:m39-arm45');
  await tapAndDrain(39, 4, 'zone', 'ending13-canvas:m39-event4-use45');
  b = bankNow(await readState(page), 'ending13-canvas:m39-event147');
  assertEvent(b, 147, 1, 'ending13-canvas:m39-event147');
  await tapAndDrain(39, 4, 'zone', 'ending13-canvas:m39-event4-to44');
  await assertMap(44, 'ending13-canvas:at-m44');

  await armType(48, 'ending13-canvas:m44-arm48');
  await tapAndDrain(44, 5, 'zone', 'ending13-canvas:m44-event5-use48');
  await armType(47, 'ending13-canvas:m44-arm47');
  await tapAndDrain(44, 6, 'zone', 'ending13-canvas:m44-event6-use47');
  await armType(46, 'ending13-canvas:m44-arm46');
  await tapAndDrain(44, 7, 'zone', 'ending13-canvas:m44-event7-use46');
  await armType(44, 'ending13-canvas:m44-arm44');
  await tapAndDrain(44, 8, 'zone', 'ending13-canvas:m44-event8-use44');
  b = bankNow(await readState(page), 'ending13-canvas:m44-switch158');
  assertEvent(b, 158, 1, 'ending13-canvas:m44-switch158');
  await assertMap(39, 'ending13-canvas:m44-return-39');
  await clearUseNative(ctx, slotOfType(bankNow(await readState(page), 'ending13-canvas:m44-clear'), 44, 'ending13-canvas:m44-clear'), 'ending13-canvas:m44-clear');

  await tapAndDrain(39, 2, 'door', 'ending13-canvas:m39-door2-to31');
  await assertMap(31, 'ending13-canvas:m44-back31');
  await tapAndDrain(31, 2, 'door', 'ending13-canvas:m44-31-to33');
  await assertMap(33, 'ending13-canvas:m44-33');
  await tapAndDrain(33, 3, 'door', 'ending13-canvas:m44-33-to35');
  await assertMap(35, 'ending13-canvas:m44-35');
  b = bankNow(await readState(page), 'ending13-canvas:m44-m35-168');
  assertEvent(b, 168, 1, 'ending13-canvas:m44-m35-168');
  await tapAndDrain(35, 4, 'door', 'ending13-canvas:m44-m35-to41');
  await assertMap(41, 'ending13-canvas:at-m41');

  // =================== scene 41 finale + native Timing slot 4 SUCCESS ===================
  await tapAndDrain(41, 10, 'zone', 'ending13-canvas:m41-event10-item51');
  await tapAndDrain(41, 7, 'zone', 'ending13-canvas:m41-event7-set169-172');
  await tapAndDrain(41, 8, 'zone', 'ending13-canvas:m41-event8-item49');
  b = bankNow(await readState(page), 'ending13-canvas:m41-items');
  for (const type of [44, 49, 51]) slotOfType(b, type, 'ending13-canvas:m41-items');
  await mixQuickMenu(ctx, slotOfType(b, 44, 'ending13-canvas:m41-craft50'), slotOfType(b, 49, 'ending13-canvas:m41-craft50'), 'ending13-canvas:m41-craft50');
  await waitIdle(ctx, 'ending13-canvas:m41-craft50');
  b = bankNow(await readState(page), 'ending13-canvas:m41-craft50-after');
  slotOfType(b, 50, 'ending13-canvas:m41-craft50-after');
  await armType(50, 'ending13-canvas:m41-arm50');
  await tapAndDrain(41, 7, 'zone', 'ending13-canvas:m41-event7-use50');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event171');
  assertEvent(b, 171, 1, 'ending13-canvas:m41-event171');
  slotOfType(b, 44, 'ending13-canvas:m41-event171');
  await tapAndDrain(41, 9, 'zone', 'ending13-canvas:m41-event9-set178');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event178');
  assertEvent(b, 178, 1, 'ending13-canvas:m41-event178');
  await armType(36, 'ending13-canvas:m41-arm36a');
  await tapAndDrain(41, 2, 'door', 'ending13-canvas:m41-event2-use36-set176');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event176');
  assertEvent(b, 176, 1, 'ending13-canvas:m41-event176');
  await armType(36, 'ending13-canvas:m41-arm36b');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending13-canvas:m41-char7'), 36, 'ending13-canvas:m41-char7'), 7, bankNow(await readState(page), 'ending13-canvas:m41-char7').roster ?? [], 'ending13-canvas:m41-char7');
  await waitIdle(ctx, 'ending13-canvas:m41-char7');
  await tapAndDrain(41, 2, 'door', 'ending13-canvas:m41-event2-use36-char7-set177');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event177');
  assertEvent(b, 177, 1, 'ending13-canvas:m41-event177');
  await tapAndDrain(41, 2, 'door', 'ending13-canvas:m41-event2-set179');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event179');
  assertEvent(b, 179, 1, 'ending13-canvas:m41-event179');
  await armType(51, 'ending13-canvas:m41-arm51');
  await tapAndDrain(41, 9, 'zone', 'ending13-canvas:m41-event9-use51-set180');
  b = bankNow(await readState(page), 'ending13-canvas:m41-event180');
  assertEvent(b, 180, 1, 'ending13-canvas:m41-event180');
  ctx.record({ ending13M41PreMinigame: { events: b.events, inventory: b.inventory, useData: b.useData } });
  await tapAndDrain(41, 2, 'door', 'ending13-canvas:m41-timing-minigame', []);
  b = bankNow(await readState(page), 'ending13-canvas:post-m41');
  assertEvent(b, 55, 1, 'ending13-canvas:post-m41');
  await assertMap(53, 'ending13-canvas:post-m41-53');
  await tapAndDrain(53, 5, 'zone', 'ending13-canvas:m53-event5');
  await tapAndDrain(53, 2, 'door', 'ending13-canvas:m53-door2-to46');
  await assertMap(46, 'ending13-canvas:at-m46');

  // =================== 3F front: 46 -> 47 -> 48 -> 49 ===================
  await tapAndDrain(46, 2, 'door', 'ending13-canvas:m46-event2-set184');
  await tapAndDrain(46, 2, 'door', 'ending13-canvas:m46-door2-to47');
  await assertMap(47, 'ending13-canvas:at-m47');

  for (const ev of [3, 4, 5, 6, 8, 9]) {
    await tapAndDrain(47, ev, 'zone', `ending13-canvas:m47-event${ev}-first`);
  }
  await panCameraRightByTap(47, [[273, 157], [297, 42], [330, 67]], 'ending13-canvas:m47-pan-right');
  for (const ev of [7, 10, 12]) {
    await tapAndDrain(47, ev, 'zone', `ending13-canvas:m47-event${ev}-first`);
  }
  await tapAndDrain(47, 5, 'zone', 'ending13-canvas:m47-event5-second-194');
  await tapAndDrain(47, 7, 'zone', 'ending13-canvas:m47-event7-second-item61');
  b = bankNow(await readState(page), 'ending13-canvas:m47-items');
  for (const ev of [187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197]) {
    assertEvent(b, ev, 1, 'ending13-canvas:m47-items');
  }
  for (const type of [55, 58, 61]) slotOfType(b, type, 'ending13-canvas:m47-items');
  await disasmQuickMenu(ctx, slotOfType(b, 55, 'ending13-canvas:m47-disasm55'), 'ending13-canvas:m47-disasm55');
  b = bankNow(await readState(page), 'ending13-canvas:m47-disasm55-done');
  for (const type of [56, 57]) slotOfType(b, type, 'ending13-canvas:m47-disasm55-done');
  await mixQuickMenu(ctx, slotOfType(b, 57, 'ending13-canvas:m47-craft59'), slotOfType(b, 58, 'ending13-canvas:m47-craft59'), 'ending13-canvas:m47-craft59');
  b = bankNow(await readState(page), 'ending13-canvas:m47-craft59-done');
  slotOfType(b, 59, 'ending13-canvas:m47-craft59-done');
  await mixQuickMenu(ctx, slotOfType(b, 59, 'ending13-canvas:m47-craft60'), slotOfType(b, 61, 'ending13-canvas:m47-craft60'), 'ending13-canvas:m47-craft60');
  b = bankNow(await readState(page), 'ending13-canvas:m47-craft60-done');
  slotOfType(b, 60, 'ending13-canvas:m47-craft60-done');
  await edgeAndDrain(46, 'ending13-canvas:m47-edge-down-to46');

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
      ctx.record({ ending13M46FootStep: { phase: label, step: cursorSteps, beforeY, afterY: Number(moved.cursor.cursorY) } });
      await page.waitForTimeout(260);
    }
    const footClear = await readRoP2WorldNav(ctx);
    assert.equal(Number(footClear.cursor.cursorX), 120, `${label}: cursor x ${footClear.cursor.cursorX} != 120`);
    assert.ok(Number(footClear.cursor.cursorY) < 101,
      `${label}: cursor y ${footClear.cursor.cursorY} is still inside open door2 (top 101)`);
    assert.ok(cursorSteps >= 1, `${label}: at least one ordinary UP step moved the world cursor`);
    ctx.record({ ending13M46FootClear: { phase: label, cursor: footClear.cursor, steps: cursorSteps } });
    stamp(label);
    return footClear;
  };
  await clearM46OpenDoorFoot('ending13-canvas:m46-clear-foot');

  await armType(56, 'ending13-canvas:m46-arm56');
  const roster1 = bankNow(await readState(page), 'ending13-canvas:m46-char1').roster ?? [];
  assert.ok(roster1.includes(1), `ending13-canvas:m46: actor 1 is in roster ${JSON.stringify(roster1)}`);
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending13-canvas:m46-char1'), 56, 'ending13-canvas:m46-char1'), 1, roster1, 'ending13-canvas:m46-char1');
  await waitIdle(ctx, 'ending13-canvas:m46-char1');
  await tapAndDrain(46, 6, 'zone', 'ending13-canvas:m46-event6-use56-char1');
  b = bankNow(await readState(page), 'ending13-canvas:m46-event198');
  assertEvent(b, 198, 1, 'ending13-canvas:m46-event198');
  await armType(60, 'ending13-canvas:m46-arm60');
  await tapAndDrain(46, 6, 'zone', 'ending13-canvas:m46-event6-use60');
  b = bankNow(await readState(page), 'ending13-canvas:m46-item52');
  slotOfType(b, 52, 'ending13-canvas:m46-item52');
  await tapAndDrain(46, 2, 'door', 'ending13-canvas:m46-door2-back47');
  await assertMap(47, 'ending13-canvas:m47-return');

  // Re-entering M47 from M46 restores the camera at camX=55, but M47's only
  // door is the world x=1..29 rect. Walk the native camera back left with an
  // ordinary tap at the left edge (y=20, no hotspot) before arming item52.
  await panCameraLeftByTap(47, [[29]], 'ending13-canvas:m47-pan-door2-left');
  await armType(52, 'ending13-canvas:m47-arm52');
  await tapAndDrain(47, 2, 'door', 'ending13-canvas:m47-door2-use52');
  b = bankNow(await readState(page), 'ending13-canvas:m47-event202');
  assertEvent(b, 202, 1, 'ending13-canvas:m47-event202');
  await tapAndDrain(47, 2, 'door', 'ending13-canvas:m47-door2-to48');
  await assertMap(48, 'ending13-canvas:at-m48');

  // scene 48: event17 x2 -> event207 -> item65; use65 on event8 -> event211;
  // event19 -> item67. This is the hidden-AC key unlock chain (item54 is
  // only clickable after scene-46 event5 uses item67 to set sprite action 1).
  await tapAndDrain(48, 17, 'zone', 'ending13-canvas:m48-event17-set207');
  b = bankNow(await readState(page), 'ending13-canvas:m48-event207');
  assertEvent(b, 207, 1, 'ending13-canvas:m48-event207');
  await tapAndDrain(48, 17, 'zone', 'ending13-canvas:m48-event17-item65');
  b = bankNow(await readState(page), 'ending13-canvas:m48-item65');
  slotOfType(b, 65, 'ending13-canvas:m48-item65');
  await armType(65, 'ending13-canvas:m48-arm65');
  await tapAndDrain(48, 8, 'zone', 'ending13-canvas:m48-event8-use65');
  b = bankNow(await readState(page), 'ending13-canvas:m48-event211');
  assertEvent(b, 211, 1, 'ending13-canvas:m48-event211');
  await tapAndDrain(48, 19, 'zone', 'ending13-canvas:m48-event19-item67');
  b = bankNow(await readState(page), 'ending13-canvas:m48-item67');
  slotOfType(b, 67, 'ending13-canvas:m48-item67');

  // return 48 -> 47 -> 46 and unlock the item54 sprite with item67
  await tapAndDrain(48, 4, 'door', 'ending13-canvas:m48-door4-to47');
  await assertMap(47, 'ending13-canvas:m47-item67-return');
  await edgeAndDrain(46, 'ending13-canvas:m47-item67-edge-down');
  // The second M47 DOWN edge restores the same M46 (120,110) open-door2 foot
  // point; clear it with the same ordinary held-UP sequence before item67.
  await clearM46OpenDoorFoot('ending13-canvas:m46-clear-foot-2');
  await armType(67, 'ending13-canvas:m46-arm67');
  await tapAndDrain(46, 5, 'zone', 'ending13-canvas:m46-event5-use67');
  b = bankNow(await readState(page), 'ending13-canvas:m46-event213');
  assertEvent(b, 213, 1, 'ending13-canvas:m46-event213');
  await clearCursor('ending13-canvas:m46-clear-after-67');
  await tapAndDrain(46, 14, 'zone', 'ending13-canvas:m46-event14-item54');
  b = bankNow(await readState(page), 'ending13-canvas:m46-item54');
  slotOfType(b, 54, 'ending13-canvas:m46-item54');

  // back to 48: 46 door2 -> 47, 47 door2 (event202) -> 48
  await tapAndDrain(46, 2, 'door', 'ending13-canvas:m46-door2-to47-item54');
  await assertMap(47, 'ending13-canvas:m47-item54-return');
  // M47 re-entry restores camX=55 again; the left door is off-window until
  // the ordinary left-edge camera walk (same as the first return).
  await panCameraLeftByTap(47, [[29]], 'ending13-canvas:m47-pan-door2-left-2');
  await tapAndDrain(47, 2, 'door', 'ending13-canvas:m47-door2-to48-item54');
  await assertMap(48, 'ending13-canvas:m48-item54');

  await armType(54, 'ending13-canvas:m48-arm54');
  await tapAndDrain(48, 3, 'door', 'ending13-canvas:m48-door3-use54');
  b = bankNow(await readState(page), 'ending13-canvas:m48-event214');
  assertEvent(b, 214, 1, 'ending13-canvas:m48-event214');
  await tapAndDrain(48, 3, 'door', 'ending13-canvas:m48-door3-to49');
  await assertMap(49, 'ending13-canvas:at-m49');

  await tapAndDrain(49, 5, 'zone', 'ending13-canvas:m49-event5-item68');
  await tapAndDrain(49, 9, 'zone', 'ending13-canvas:m49-event9-select', [0]);
  b = bankNow(await readState(page), 'ending13-canvas:m49-items');
  for (const type of [68, 69]) slotOfType(b, type, 'ending13-canvas:m49-items');
  await mixQuickMenu(ctx, slotOfType(b, 68, 'ending13-canvas:m49-craft70'), slotOfType(b, 69, 'ending13-canvas:m49-craft70'), 'ending13-canvas:m49-craft70');
  b = bankNow(await readState(page), 'ending13-canvas:m49-craft70-done');
  for (const type of [70, 71]) slotOfType(b, type, 'ending13-canvas:m49-craft70-done');
  await clearCursor('ending13-canvas:m49-craft70-clear');
  await tapAndDrain(49, 7, 'zone', 'ending13-canvas:m49-event7-set220');
  b = bankNow(await readState(page), 'ending13-canvas:m49-event220');
  assertEvent(b, 220, 1, 'ending13-canvas:m49-event220');
  await armType(70, 'ending13-canvas:m49-arm70');
  await tapAndDrain(49, 7, 'zone', 'ending13-canvas:m49-event7-use70-set221');
  b = bankNow(await readState(page), 'ending13-canvas:m49-event221');
  assertEvent(b, 221, 1, 'ending13-canvas:m49-event221');
  await tapAndDrain(49, 7, 'zone', 'ending13-canvas:m49-digi-minigame');
  b = bankNow(await readState(page), 'ending13-canvas:m49-post-minigame');
  assertEvent(b, 222, 1, 'ending13-canvas:m49-post-minigame');
  await tapAndDrain(49, 3, 'door', 'ending13-canvas:m49-door3-to50');
  await assertMap(50, 'ending13-canvas:at-m50');

  // =================== 3F rear: 50 <-> 51 ===================
  await tapAndDrain(50, 6, 'zone', 'ending13-canvas:m50-event6-item73');
  b = bankNow(await readState(page), 'ending13-canvas:m50-item73');
  slotOfType(b, 73, 'ending13-canvas:m50-item73');
  await tapAndDrain(50, 2, 'door', 'ending13-canvas:m50-event2-set224');
  await tapAndDrain(50, 2, 'door', 'ending13-canvas:m50-door2-to51');
  await assertMap(51, 'ending13-canvas:at-m51');

  await tapAndDrain(51, 7, 'zone', 'ending13-canvas:m51-event7-item72');
  b = bankNow(await readState(page), 'ending13-canvas:m51-item72');
  for (const type of [72, 44]) slotOfType(b, type, 'ending13-canvas:m51-item72');
  await armType(44, 'ending13-canvas:m51-arm44');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending13-canvas:m51-char6'), 44, 'ending13-canvas:m51-char6'), 6, bankNow(await readState(page), 'ending13-canvas:m51-char6').roster ?? [], 'ending13-canvas:m51-char6');
  await waitIdle(ctx, 'ending13-canvas:m51-char6');
  await tapAndDrain(51, 8, 'zone', 'ending13-canvas:m51-event8-use44-char6');
  b = bankNow(await readState(page), 'ending13-canvas:m51-event234');
  assertEvent(b, 234, 1, 'ending13-canvas:m51-event234');
  await armType(72, 'ending13-canvas:m51-arm72');
  await tapAndDrain(51, 8, 'zone', 'ending13-canvas:m51-event8-use72');
  b = bankNow(await readState(page), 'ending13-canvas:m51-event235');
  assertEvent(b, 235, 1, 'ending13-canvas:m51-event235');
  await edgeAndDrain(50, 'ending13-canvas:m51-edge-down-50');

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
      ctx.record({ ending13M50FootStep: { phase: label, step: steps, beforeY, afterY: Number(moved.cursor.cursorY) } });
      await page.waitForTimeout(260);
    }
    const footClear = await readRoP2WorldNav(ctx);
    assert.equal(Number(footClear.cursor.cursorX), 150,
      `${label}: cursor x ${footClear.cursor.cursorX} != 150`);
    assert.ok(Number(footClear.cursor.cursorY) < 88,
      `${label}: cursor y ${footClear.cursor.cursorY} is still inside M50 door2 (top 96, cursor body 16 px)`);
    assert.ok(steps >= 1, `${label}: at least one ordinary UP step moved the world cursor`);
    ctx.record({ ending13M50FootClear: { phase: label, cursor: footClear.cursor, steps } });
    stamp(label);
    return footClear;
  };
  await clearM50OpenDoorFoot('ending13-canvas:m50-clear-foot');

  await armType(72, 'ending13-canvas:m50-arm72');
  await charQuickMenuPass(ctx, slotOfType(bankNow(await readState(page), 'ending13-canvas:m50-char5'), 72, 'ending13-canvas:m50-char5'), 5, bankNow(await readState(page), 'ending13-canvas:m50-char5').roster ?? [], 'ending13-canvas:m50-char5');
  await waitIdle(ctx, 'ending13-canvas:m50-char5');
  await tapAndDrain(50, 3, 'zone', 'ending13-canvas:m50-event3-use72-char5');
  b = bankNow(await readState(page), 'ending13-canvas:m50-event237');
  assertEvent(b, 237, 1, 'ending13-canvas:m50-event237');
  await tapAndDrain(50, 2, 'door', 'ending13-canvas:m50-door2-back51');
  await assertMap(51, 'ending13-canvas:m51-236');

  await armType(73, 'ending13-canvas:m51-arm73');
  await tapAndDrain(51, 8, 'zone', 'ending13-canvas:m51-event8-use73');
  b = bankNow(await readState(page), 'ending13-canvas:m51-event236');
  assertEvent(b, 236, 1, 'ending13-canvas:m51-event236');
  await edgeAndDrain(50, 'ending13-canvas:m51-edge-down-50-2');
  await clearM50OpenDoorFoot('ending13-canvas:m50-clear-foot-2');

  await tapAndDrain(50, 3, 'zone', 'ending13-canvas:m50-clock-minigame');
  b = bankNow(await readState(page), 'ending13-canvas:m50-event388');
  assertEvent(b, 388, 1, 'ending13-canvas:m50-event388');
  await tapAndDrain(50, 2, 'door', 'ending13-canvas:m50-door2-to51-minigame1');
  await assertMap(51, 'ending13-canvas:m51-minigame1');
  await panCameraRightByTap(51, [[261, 46]], 'ending13-canvas:m51-pan-door2');
  await tapAndDrain(51, 2, 'door', 'ending13-canvas:m51-event2-set229');
  await tapAndDrain(51, 2, 'door', 'ending13-canvas:m51-ana-minigame');
  b = bankNow(await readState(page), 'ending13-canvas:m51-event238');
  assertEvent(b, 238, 1, 'ending13-canvas:m51-event238');
  await tapAndDrain(51, 2, 'door', 'ending13-canvas:m51-door2-to57');
  await assertMap(57, 'ending13-canvas:at-m57');

  // =================== scene 57 -> real 3F/4F/5F chapter ===================
  // Scene 57 C3/F3 sets 241 (the door-3 investigation), then the event-15
  // native select row 1 picks select 34 -> C21/F24 sets 240 (NOT the
  // ending-10 gameover row 0). C4/F6 with 240+241 -> scene 60 -> 54 -> 59.
  await tapAndDrain(57, 3, 'door', 'ending13-canvas:m57-door3-set241');
  b = bankNow(await readState(page), 'ending13-canvas:m57-event241');
  assertEvent(b, 241, 1, 'ending13-canvas:m57-event241');
  await tapAndDrain(57, 15, 'zone', 'ending13-canvas:m57-event15-select-row1', [1]);
  b = bankNow(await readState(page), 'ending13-canvas:m57-event240');
  assertEvent(b, 240, 1, 'ending13-canvas:m57-event240');
  assert.ok(Number(b.mapId) === 57, `ending13-canvas:m57-event240: still on scene 57 (got ${b.mapId})`);
  await tapAndDrain(57, 4, 'door', 'ending13-canvas:m57-door4-to60');
  await assertMap(59, 'ending13-canvas:at-m59-first');

  // Scene 59 event 15 sets 242; item 64 (scene-47 craft) on door 3 runs C3/F4
  // (event 204 + useItem 64) -> MAP_CHANGE[58].
  await tapAndDrain(59, 15, 'zone', 'ending13-canvas:m59-event15-set242');
  b = bankNow(await readState(page), 'ending13-canvas:m59-event242');
  assertEvent(b, 242, 1, 'ending13-canvas:m59-event242');
  // Object event 21 (C21/F27) sets 243; 59 door 2 with 242+243+238 then
  // returns to scene 51 (C2/F11), and 51 door 2 later returns here.
  await tapAndDrain(59, 21, 'zone', 'ending13-canvas:m59-object21-set243');
  b = bankNow(await readState(page), 'ending13-canvas:m59-event243');
  assertEvent(b, 243, 1, 'ending13-canvas:m59-event243');
  // 59 door 4 with 242+243 (event204 absent in this route) -> C4/F7 -> 61.
  // Scene-61 zone 5 gives item62 (F5/245), and the native '*' situ chunk
  // C11/F19 gives item63 (+247). 62+63 -> the item64 lighter, without the
  // scene-46 event201 chain.
  await tapAndDrain(59, 4, 'door', 'ending13-canvas:m59-door4-to61');
  await assertMap(61, 'ending13-canvas:at-m61');
  // Scene-61 zone 9 (C9/F10) sets event246 and arms the room-17 situ bit;
  // only then does '*' dispatch C11/F19 (item63). Zone 5 gives item62.
  await tapAndDrain(61, 9, 'zone', 'ending13-canvas:m61-zone9-arm-situ-246');
  b = bankNow(await readState(page), 'ending13-canvas:m61-event246');
  assertEvent(b, 246, 1, 'ending13-canvas:m61-event246');
  await tapAndDrain(61, 5, 'zone', 'ending13-canvas:m61-zone5-item62');
  b = bankNow(await readState(page), 'ending13-canvas:m61-item62');
  assertEvent(b, 245, 1, 'ending13-canvas:m61-item62');
  slotOfType(b, 62, 'ending13-canvas:m61-item62');
  await pressSituKey(ctx, 'ending13-canvas:m61-situ-item63');
  await drainNative(ctx, [], 'ending13-canvas:m61-situ-item63', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m61-item63');
  assertEvent(b, 247, 1, 'ending13-canvas:m61-item63');
  slotOfType(b, 63, 'ending13-canvas:m61-item63');
  await mixQuickMenu(ctx, slotOfType(b, 62, 'ending13-canvas:m61-craft64'), slotOfType(b, 63, 'ending13-canvas:m61-craft64'), 'ending13-canvas:m61-craft64');
  await waitIdle(ctx, 'ending13-canvas:m61-craft64');
  b = bankNow(await readState(page), 'ending13-canvas:m61-craft64-done');
  slotOfType(b, 64, 'ending13-canvas:m61-craft64-done');
  await tapAndDrain(61, 2, 'door', 'ending13-canvas:m61-door2-to59');
  await assertMap(59, 'ending13-canvas:back-m59-from61');
  // Without event204 the first item64 door-3 tap runs C3/F3 (sets 248 and
  // consumes 64); the second tap runs C3/F5 (248) -> MAP_CHANGE[58]. Event248
  // then keeps the door open for the later return.
  await armType(64, 'ending13-canvas:m59-arm64');
  await tapAndDrain(59, 3, 'door', 'ending13-canvas:m59-door3-use64-set248');
  b = bankNow(await readState(page), 'ending13-canvas:m59-event248');
  assertEvent(b, 248, 1, 'ending13-canvas:m59-event248');
  await tapAndDrain(59, 3, 'door', 'ending13-canvas:m59-door3-248-to58');
  await assertMap(58, 'ending13-canvas:at-m58-first');
  await clearCursor('ending13-canvas:m58-clear-after-64');

  // Scene-58 object 8 (C8/F18) gives item71, the scene-52 zone-10 event-256
  // key (the ending-10 scene-49 F15 consumed its 70/71 pair).
  await tapAndDrain(58, 8, 'zone', 'ending13-canvas:m58-object8-item71');
  b = bankNow(await readState(page), 'ending13-canvas:m58-item71');
  slotOfType(b, 71, 'ending13-canvas:m58-item71');

  // Scene 58 zone 4 twice: C4/F6 -> 251, C4/F7 -> 252. Then the native DOWN
  // edge (edgeMap[1]=1 -> C1/F2) returns to 59; 59 door 2 with 242+243+238
  // -> scene 51 (C2/F11).
  await tapAndDrain(58, 4, 'zone', 'ending13-canvas:m58-zone4-first');
  await tapAndDrain(58, 4, 'zone', 'ending13-canvas:m58-zone4-second');
  b = bankNow(await readState(page), 'ending13-canvas:m58-events251-252');
  assertEvent(b, 251, 1, 'ending13-canvas:m58-events251-252');
  assertEvent(b, 252, 1, 'ending13-canvas:m58-events251-252');
  await edgeAndDrain(59, 'ending13-canvas:m58-edge-down-59');
  await tapAndDrain(59, 2, 'door', 'ending13-canvas:m59-door2-to51');
  await assertMap(51, 'ending13-canvas:at-m51-253');
  b = bankNow(await readState(page), 'ending13-canvas:m51-event253');
  assertEvent(b, 253, 1, 'ending13-canvas:m51-event253');
  await tapAndDrain(51, 3, 'door', 'ending13-canvas:m51-door3-to52');
  await assertMap(52, 'ending13-canvas:at-m52');

  // Scene 52 (3F 골방): objects 3/4 give items 74/75 -> 76; zone 10 then
  // sets 254, consumes 76 -> 255, consumes 71 -> 256.
  await tapAndDrain(52, 3, 'zone', 'ending13-canvas:m52-object3-item74');
  b = bankNow(await readState(page), 'ending13-canvas:m52-item74');
  slotOfType(b, 74, 'ending13-canvas:m52-item74');
  await tapAndDrain(52, 4, 'zone', 'ending13-canvas:m52-object4-item75');
  b = bankNow(await readState(page), 'ending13-canvas:m52-item75');
  slotOfType(b, 75, 'ending13-canvas:m52-item75');
  await mixQuickMenu(ctx, slotOfType(b, 74, 'ending13-canvas:m52-craft76'), slotOfType(b, 75, 'ending13-canvas:m52-craft76'), 'ending13-canvas:m52-craft76');
  await waitIdle(ctx, 'ending13-canvas:m52-craft76');
  b = bankNow(await readState(page), 'ending13-canvas:m52-craft76-done');
  slotOfType(b, 76, 'ending13-canvas:m52-craft76-done');
  // The merge result arms the item cursor; clear it so the first zone-10 tap
  // takes C10/F9 (254) instead of the useItem76/F11 branch.
  await clearCursor('ending13-canvas:m52-clear-after-76');
  await tapAndDrain(52, 10, 'zone', 'ending13-canvas:m52-zone10-set254');
  await armType(76, 'ending13-canvas:m52-arm76');
  await tapAndDrain(52, 10, 'zone', 'ending13-canvas:m52-zone10-use76-set255');
  b = bankNow(await readState(page), 'ending13-canvas:m52-event255');
  assertEvent(b, 255, 1, 'ending13-canvas:m52-event255');
  await armType(71, 'ending13-canvas:m52-arm71');
  // The previous zone-10 tap already parked the world cursor on the zone.
  // A second pointer move to the same cell is a no-op for the native pointer
  // path, so dispatch the armed item71 with the ordinary OK key (the same
  // GameFrame OK a player uses when the cursor is already on the target).
  await page.keyboard.press('Enter', { delay: 140 });
  st = await drainNative(ctx, [], 'ending13-canvas:m52-zone10-use71-set256', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m52-event256');
  assertEvent(b, 256, 1, 'ending13-canvas:m52-event256');
  await edgeAndDrain(51, 'ending13-canvas:m52-edge-down-51');
  await tapAndDrain(51, 2, 'door', 'ending13-canvas:m51-door2-back59');
  await assertMap(59, 'ending13-canvas:at-m59-second');

  // Scene 59 object 18: C18/F21 -> item77 + event257; arm 77, tap again ->
  // C18/F23 consumes 77 and gives 78. Item 64 remains (F4 does not consume).
  await tapAndDrain(59, 18, 'zone', 'ending13-canvas:m59-object18-item77');
  b = bankNow(await readState(page), 'ending13-canvas:m59-item77');
  assertEvent(b, 257, 1, 'ending13-canvas:m59-item77');
  slotOfType(b, 77, 'ending13-canvas:m59-item77');
  await armType(77, 'ending13-canvas:m59-arm77');
  await tapAndDrain(59, 18, 'zone', 'ending13-canvas:m59-object18-item78');
  b = bankNow(await readState(page), 'ending13-canvas:m59-item78');
  slotOfType(b, 78, 'ending13-canvas:m59-item78');
  // Event248 already keeps scene-59 door 3 open; no second lighter needed.
  await tapAndDrain(59, 3, 'door', 'ending13-canvas:m59-door3-248-second-to58');
  await assertMap(58, 'ending13-canvas:at-m58-second');
  await clearCursor('ending13-canvas:m58-clear-after-64-second');

  // Scene 58 zone 6 with event218 (set by the M49 select row 0 -> C12/F23)
  // and item78: C6/F13 sets 258, consumes 77+78. Door 3 -> 62, whose entry
  // chain 62 -> 63 -> 62 -> 64 is native.
  await armType(78, 'ending13-canvas:m58-arm78');
  await tapAndDrain(58, 6, 'zone', 'ending13-canvas:m58-zone6-use78-set258');
  b = bankNow(await readState(page), 'ending13-canvas:m58-event258');
  assertEvent(b, 258, 1, 'ending13-canvas:m58-event258');
  await tapAndDrain(58, 3, 'door', 'ending13-canvas:m58-door3-to62');
  await assertMap(64, 'ending13-canvas:at-m64-after-62-chain');

  // =================== full native 4F room chapter (287/288/290..293) ===================
  // The direct scene-64 door-5 hop reaches scene 71 with the corpse sprite
  // still on its loader-default action 0 (an empty collision, so the corpse
  // is invisible and unclickable). The native chapter enters room 30 through
  // scene 83 -> 84 instead; scene 84 F0 runs `op33 [3,0,1,0]` and only then
  // loads 71, leaving SPR_NO_232 action 1 live for the event-9 hit test.
  //
  // Scene-64 C0 (entry) chooses that 82 -> 81 -> 77 -> 78 -> 83 -> 84 path
  // exactly when all six room-clear events 287/288/290/291/292/293 are set
  // and events 29/120 are clear (branch 2 of C0). The following chapter is
  // the same six-room production sequence used by the proven ending-11
  // driver, with the ending-11-only stairs select at the end replaced by the
  // ordinary scene-81 DOWN edge and the scene-78 event-7 zone.
  const situRoom = async (eventId, label) => {
    await pressSituKey(ctx, `${label}:situ`);
    await drainNative(ctx, [0, 1, 2], `${label}:picks`, seen);
    const bank = bankNow(await waitIdle(ctx, `${label}:settle`), label);
    assertEvent(bank, eventId, 1, label);
    ctx.record({ [`ending13Room${eventId}`]: { events: bank.events, situ: bank.situ, inventory: bank.inventory } });
    return bank;
  };

  // 67: situ -> 287, then zone 4 -> item85.
  await tapAndDrain(64, 3, 'door', 'ending13-canvas:m64-door3-67');
  await assertMap(67, 'ending13-canvas:at-m67');
  await situRoom(287, 'ending13-canvas:m67-room287');
  await tapAndDrain(67, 4, 'zone', 'ending13-canvas:m67-zone4-item85');
  b = bankNow(await readState(page), 'ending13-canvas:m67-item85');
  slotOfType(b, 85, 'ending13-canvas:m67-item85');
  await edgeAndDrain(64, 'ending13-canvas:m67-edge-down-64');

  // 65 zone 10 -> item79; door 2 use79 -> 260; door 2 -> 68.
  await tapAndDrain(64, 4, 'door', 'ending13-canvas:m64-door4-65');
  await assertMap(65, 'ending13-canvas:at-m65-first');
  await tapAndDrain(65, 10, 'zone', 'ending13-canvas:m65-zone10-item79');
  b = bankNow(await readState(page), 'ending13-canvas:m65-item79');
  slotOfType(b, 79, 'ending13-canvas:m65-item79');
  await armType(79, 'ending13-canvas:m65-arm79');
  await tapAndDrain(65, 2, 'door', 'ending13-canvas:m65-door2-use79-set260');
  b = bankNow(await readState(page), 'ending13-canvas:m65-event260');
  assertEvent(b, 260, 1, 'ending13-canvas:m65-event260');
  await clearCursor('ending13-canvas:m65-clear-after-79');
  await tapAndDrain(65, 2, 'door', 'ending13-canvas:m65-door2-to68');
  await assertMap(68, 'ending13-canvas:at-m68');
  await situRoom(288, 'ending13-canvas:m68-room288');
  // Scene-68 zone 5 -> scene 74; scene-74 zone 5 -> item86 + MAP_CHANGE[68].
  await tapAndDrain(68, 5, 'zone', 'ending13-canvas:m68-zone5-to74');
  await assertMap(74, 'ending13-canvas:at-m74');
  await tapAndDrain(74, 5, 'zone', 'ending13-canvas:m74-zone5-item86');
  b = bankNow(await readState(page), 'ending13-canvas:m74-item86');
  slotOfType(b, 86, 'ending13-canvas:m74-item86');
  await assertMap(68, 'ending13-canvas:back-m68-from74');
  await tapAndDrain(68, 2, 'door', 'ending13-canvas:m68-door2-to65');
  await assertMap(65, 'ending13-canvas:back-m65-from68');

  // 65 door 6 -> 72: situ -> 291; item85 on zone 8 -> item96 (+ event284).
  await tapAndDrain(65, 6, 'door', 'ending13-canvas:m65-door6-72');
  await assertMap(72, 'ending13-canvas:at-m72');
  await situRoom(291, 'ending13-canvas:m72-room291');
  await armType(85, 'ending13-canvas:m72-arm85');
  await tapAndDrain(72, 8, 'zone', 'ending13-canvas:m72-zone8-use85-item96');
  b = bankNow(await readState(page), 'ending13-canvas:m72-item96');
  slotOfType(b, 96, 'ending13-canvas:m72-item96');
  assertEvent(b, 284, 1, 'ending13-canvas:m72-item96');
  await tapAndDrain(72, 2, 'door', 'ending13-canvas:m72-door2-to65');
  await assertMap(65, 'ending13-canvas:back-m65-from72');

  // 65 DOWN edge -> 64; door 6 -> 70: zone5 twice -> item92 + 263; zone9 ->
  // item90.
  await edgeAndDrain(64, 'ending13-canvas:m65-edge-down-64');
  await tapAndDrain(64, 6, 'door', 'ending13-canvas:m64-door6-70');
  await assertMap(70, 'ending13-canvas:at-m70-first');
  await tapAndDrain(70, 5, 'zone', 'ending13-canvas:m70-zone5-set263');
  await tapAndDrain(70, 5, 'zone', 'ending13-canvas:m70-zone5-item92');
  b = bankNow(await readState(page), 'ending13-canvas:m70-item92');
  slotOfType(b, 92, 'ending13-canvas:m70-item92');
  await tapAndDrain(70, 9, 'zone', 'ending13-canvas:m70-zone9-item90');
  b = bankNow(await readState(page), 'ending13-canvas:m70-item90');
  slotOfType(b, 90, 'ending13-canvas:m70-item90');
  await edgeAndDrain(64, 'ending13-canvas:m70-edge-down-64');

  // 64 door 2 -> 66: object15 -> item80; zone10 -> 275; item80 as actor5 on
  // zone10 -> 268 (object17 action-1 collision); object17 -> item81; zone9
  // -> 261; item81 on zone9 -> item82; item90 as actor1 on object16 -> item84.
  await tapAndDrain(64, 2, 'door', 'ending13-canvas:m64-door2-66');
  await assertMap(66, 'ending13-canvas:at-m66');
  await tapAndDrain(66, 15, 'zone', 'ending13-canvas:m66-object15-item80');
  b = bankNow(await readState(page), 'ending13-canvas:m66-item80');
  slotOfType(b, 80, 'ending13-canvas:m66-item80');
  await tapAndDrain(66, 10, 'zone', 'ending13-canvas:m66-zone10-set275');
  b = bankNow(await readState(page), 'ending13-canvas:m66-event275');
  assertEvent(b, 275, 1, 'ending13-canvas:m66-event275');
  const armed80 = await armType(80, 'ending13-canvas:m66-arm80');
  const roster80 = armed80.bank.roster ?? [];
  assert.ok(roster80.includes(5), `ending13-canvas:m66: actor 5 is in roster ${JSON.stringify(roster80)}`);
  await charQuickMenuPass(ctx, armed80.slot, 5, roster80, 'ending13-canvas:m66-char5');
  await waitIdle(ctx, 'ending13-canvas:m66-char5');
  await tapAndDrain(66, 10, 'zone', 'ending13-canvas:m66-zone10-use80-reveal17');
  b = bankNow(await readState(page), 'ending13-canvas:m66-event268');
  assertEvent(b, 268, 1, 'ending13-canvas:m66-event268');
  await tapAndDrain(66, 17, 'zone', 'ending13-canvas:m66-object17-item81');
  b = bankNow(await readState(page), 'ending13-canvas:m66-item81');
  slotOfType(b, 81, 'ending13-canvas:m66-item81');
  await tapAndDrain(66, 9, 'zone', 'ending13-canvas:m66-zone9-set261');
  await armType(81, 'ending13-canvas:m66-arm81');
  await tapAndDrain(66, 9, 'zone', 'ending13-canvas:m66-zone9-use81-item82');
  b = bankNow(await readState(page), 'ending13-canvas:m66-item82');
  slotOfType(b, 82, 'ending13-canvas:m66-item82');
  assertEvent(b, 269, 1, 'ending13-canvas:m66-item82');
  const armed90 = await armType(90, 'ending13-canvas:m66-arm90');
  const roster90 = armed90.bank.roster ?? [];
  assert.ok(roster90.includes(1), `ending13-canvas:m66: actor 1 is in roster ${JSON.stringify(roster90)}`);
  await charQuickMenuPass(ctx, armed90.slot, 1, roster90, 'ending13-canvas:m66-char1');
  await waitIdle(ctx, 'ending13-canvas:m66-char1');
  await tapAndDrain(66, 16, 'zone', 'ending13-canvas:m66-object16-use90-item84');
  b = bankNow(await readState(page), 'ending13-canvas:m66-item84');
  slotOfType(b, 84, 'ending13-canvas:m66-item84');
  await edgeAndDrain(64, 'ending13-canvas:m66-edge-down-64');

  // 92 disassembles to 93; 84+93 -> 91.
  b = bankNow(await readState(page), 'ending13-canvas:m64-craft91-before');
  await disasmQuickMenu(ctx, slotOfType(b, 92, 'ending13-canvas:m64-disasm92'), 'ending13-canvas:m64-disasm92');
  b = bankNow(await readState(page), 'ending13-canvas:m64-disasm92-done');
  slotOfType(b, 93, 'ending13-canvas:m64-disasm92-done');
  await mixQuickMenu(ctx, slotOfType(b, 84, 'ending13-canvas:m64-craft91'), slotOfType(b, 93, 'ending13-canvas:m64-craft91'), 'ending13-canvas:m64-craft91');
  await waitIdle(ctx, 'ending13-canvas:m64-craft91');
  b = bankNow(await readState(page), 'ending13-canvas:m64-craft91-done');
  slotOfType(b, 91, 'ending13-canvas:m64-craft91-done');

  // 70 zone8 use91 -> 285 + item94.
  await tapAndDrain(64, 6, 'door', 'ending13-canvas:m64-door6-70-second');
  await assertMap(70, 'ending13-canvas:at-m70-second');
  await armType(91, 'ending13-canvas:m70-arm91');
  await tapAndDrain(70, 8, 'zone', 'ending13-canvas:m70-zone8-use91-set285');
  b = bankNow(await readState(page), 'ending13-canvas:m70-event285');
  assertEvent(b, 285, 1, 'ending13-canvas:m70-event285');
  await edgeAndDrain(64, 'ending13-canvas:m70-edge-down-64-second');

  // 71: door 5 needs item86 (event281); then situ -> 290; item82 on zone7 ->
  // item95.
  await armType(86, 'ending13-canvas:m64-arm86');
  await tapAndDrain(64, 5, 'door', 'ending13-canvas:m64-door5-use86-set281');
  b = bankNow(await readState(page), 'ending13-canvas:m64-event281');
  assertEvent(b, 281, 1, 'ending13-canvas:m64-event281');
  await clearCursor('ending13-canvas:m64-clear-after-86');
  await tapAndDrain(64, 5, 'door', 'ending13-canvas:m64-door5-to71');
  await assertMap(71, 'ending13-canvas:at-m71-first');
  await situRoom(290, 'ending13-canvas:m71-room290');
  await armType(82, 'ending13-canvas:m71-arm82');
  await tapAndDrain(71, 7, 'zone', 'ending13-canvas:m71-zone7-use82-item95');
  b = bankNow(await readState(page), 'ending13-canvas:m71-item95');
  slotOfType(b, 95, 'ending13-canvas:m71-item95');
  await tapAndDrain(71, 2, 'door', 'ending13-canvas:m71-door2-to64');
  await assertMap(64, 'ending13-canvas:back-m64-from71');

  // 65 door5 use95 (event284 set by scene72 F10) -> 283 -> 73.
  await tapAndDrain(64, 4, 'door', 'ending13-canvas:m64-door4-65-second');
  await armType(95, 'ending13-canvas:m65-arm95');
  await tapAndDrain(65, 5, 'door', 'ending13-canvas:m65-door5-use95-set283');
  b = bankNow(await readState(page), 'ending13-canvas:m65-event283');
  assertEvent(b, 283, 1, 'ending13-canvas:m65-event283');
  await tapAndDrain(65, 5, 'door', 'ending13-canvas:m65-door5-to73');
  await assertMap(73, 'ending13-canvas:at-m73');
  await situRoom(292, 'ending13-canvas:m73-room292');
  await armType(96, 'ending13-canvas:m73-arm96');
  await tapAndDrain(73, 8, 'zone', 'ending13-canvas:m73-zone8-use96-item98');
  b = bankNow(await readState(page), 'ending13-canvas:m73-item98');
  slotOfType(b, 98, 'ending13-canvas:m73-item98');
  await edgeAndDrain(65, 'ending13-canvas:m73-edge-down-65');
  await edgeAndDrain(64, 'ending13-canvas:m65-edge-down-64-second');

  // 70 zone8 use98 (285 set) -> 293.
  await tapAndDrain(64, 6, 'door', 'ending13-canvas:m64-door6-70-third');
  await assertMap(70, 'ending13-canvas:at-m70-third');
  await armType(98, 'ending13-canvas:m70-arm98');
  await tapAndDrain(70, 8, 'zone', 'ending13-canvas:m70-zone8-use98-set293');
  b = bankNow(await readState(page), 'ending13-canvas:m70-event293');
  assertEvent(b, 293, 1, 'ending13-canvas:m70-event293');
  for (const ev of [287, 288, 290, 291, 292, 293]) assertEvent(b, ev, 1, 'ending13-canvas:4f-room-events');
  assertEvent(b, 29, 0, 'ending13-canvas:4f-room-events:event29-clear');
  assertEvent(b, 120, 0, 'ending13-canvas:4f-room-events:event120-clear');

  // The final scene-70 DOWN edge re-enters 64. Scene-64 C0 now takes branch 2
  // (all six room events set, events 29/120 clear) -> scene 82 -> 81. Scene
  // 81's DOWN edge (event 1) then loads 77.
  const edge70 = await tapEdgeBandMouse(ctx, 'ending13-canvas:m70-edge-down-64-to82-to81');
  ctx.record({ nativeStep: 'ending13-canvas:m70-edge-down-64-to82-to81', edgeDir: 1, edge: 2, eventId: edge70.tap?.eventId, dispatch: edge70.nav?.dispatch });
  stamp('ending13-canvas:m70-edge-down-64-to82-to81');
  st = await drainNative(ctx, [], 'ending13-canvas:m70-edge-to-81', seen);
  for (let i = 0; i < 12 && Number(st.map) !== 81; i += 1) {
    if (st.state === 'idle') await page.waitForTimeout(140);
    st = await drainNative(ctx, [], `ending13-canvas:m70-edge-to-81:settle-${i}`, seen);
  }
  assert.equal(Number(st.map), 81, `ending13-canvas: 64 C0 -> 82 -> 81 landing (got ${st.map})`);
  if (!mapsSeen.includes(82)) mapsSeen.push(82);
  if (!mapsSeen.includes(81)) mapsSeen.push(81);
  await edgeAndDrain(77, 'ending13-canvas:m81-edge-down-77');

  // Scene-77's door-2 branch 2 needs events 296+297, while its door-4 branch
  // needs 294+295. The 3F room tasks arm them in the native order:
  //  77 sprite15 (action 2) -> C15/F16 -> 294
  //  77 sprite21 (action 1) -> C21/F22 -> 295
  //  77 door4 -> 76; 76 DOWN edge -> 75 (C1 auto-sets 296)
  //  75 zone4 with an armed item -> C4/F7 -> 297
  //  75 door2 -> 76; 76 door2 -> 77; 77 door2 -> 78.
  await tapRectMouse(ctx, 77, 'ani', { x: 142, y: 86, w: 20, h: 26 }, 15,
    'ending13-canvas:m77-event15-set294');
  await drainNative(ctx, [], 'ending13-canvas:m77-event15-set294', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m77-event294');
  assertEvent(b, 294, 1, 'ending13-canvas:m77-event294');
  await tapRectMouse(ctx, 77, 'ani', { x: 181, y: 111, w: 30, h: 40 }, 21,
    'ending13-canvas:m77-event21-set295');
  await drainNative(ctx, [], 'ending13-canvas:m77-event21-set295', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m77-event295');
  assertEvent(b, 295, 1, 'ending13-canvas:m77-event295');
  await tapAndDrain(77, 4, 'door', 'ending13-canvas:m77-door4-to76');
  await assertMap(76, 'ending13-canvas:at-m76');
  await edgeAndDrain(75, 'ending13-canvas:m76-edge-down-75');
  b = bankNow(await readState(page), 'ending13-canvas:m75-entry-296');
  assertEvent(b, 296, 1, 'ending13-canvas:m75-entry-296');
  // The 76 DOWN edge leaves the visual foot cursor on scene-75 door 2
  // (world 120,110; top 101). The native QuickMenu refuses while that
  // cursor is type 2, so hold ordinary UP until the cursor body clears the
  // door (the same native Cursor_moveAndCheck path as the M46/M50 helpers).
  for (let i = 0; i < 6; i += 1) {
    const before = await readRoP2WorldNav(ctx);
    if (Number(before.cursor.cursorY) < 93) break;
    await page.keyboard.down('ArrowUp');
    try {
      await poll(page, async () => {
        const nav = await readRoP2WorldNav(ctx);
        return Number(nav.cursor.cursorY) < Number(before.cursor.cursorY)
          ? { ok: true, value: nav } : { ok: false, detail: `y=${nav.cursor.cursorY}` };
      }, { timeoutMs: 2500, intervalMs: 25, describe: `ending13-canvas:m75-foot-up-${i + 1}` });
    } finally {
      await page.keyboard.up('ArrowUp');
    }
    await page.waitForTimeout(140);
  }
  const foot75 = await readRoP2WorldNav(ctx);
  assert.ok(Number(foot75.cursor.cursorY) < 96,
    `ending13-canvas:m75-foot-clear: cursor y ${foot75.cursor.cursorY} is still on door2`);
  ctx.record({ ending13M75FootClear: { cursor: foot75.cursor } });
  stamp('ending13-canvas:m75-foot-clear');
  await armType(94, 'ending13-canvas:m75-arm94');
  await tapRectMouse(ctx, 75, 'zone', { x: 68, y: 103, w: 23, h: 19 }, 4,
    'ending13-canvas:m75-zone4-set297');
  await drainNative(ctx, [], 'ending13-canvas:m75-zone4-set297', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m75-event297');
  assertEvent(b, 297, 1, 'ending13-canvas:m75-event297');
  await clearCursor('ending13-canvas:m75-clear-after-297');
  await tapAndDrain(75, 2, 'door', 'ending13-canvas:m75-door2-to76');
  await assertMap(76, 'ending13-canvas:back-m76');
  // Scene-76 door 2 sits at world x=1; the room-17 entry camera can still be
  // scrolled right (camX=55 from the 75 edge), leaving the door outside the
  // painted window. Walk the native left camera with an ordinary edge tap at
  // world y=8, away from the room-17 door/zone rectangles.
  const panWorldXIntoView = async (mapId, worldX, label) => {
    for (let i = 0; i < 8; i += 1) {
      const nav = await readRoP2WorldNav(ctx);
      assert.equal(nav.cursor.mapId, mapId, `${label}: live map ${nav.cursor.mapId} != ${mapId}`);
      const cam = roP2WorldCamera(nav);
      const view = nav.cursor;
      if (worldX >= cam.camX && worldX <= cam.camX + view.showW - 1) return nav;
      await roP2WaitOkIdle(ctx, label);
      await clickRoP2Logical(ctx, view.showX + 3, view.showY + 8, `${label}:pan-${i}`);
      await page.waitForTimeout(220);
    }
    throw new Error(`${label}: camera never exposed world x=${worldX}`);
  };
  await panWorldXIntoView(76, 1, 'ending13-canvas:m76-pan-door2');
  await tapAndDrain(76, 2, 'door', 'ending13-canvas:m76-door2-to77');
  await assertMap(77, 'ending13-canvas:back-m77');
  await panWorldXIntoView(77, 9, 'ending13-canvas:m77-pan-door2');
  await tapAndDrain(77, 2, 'door', 'ending13-canvas:m77-door2-to78');
  await assertMap(78, 'ending13-canvas:at-m78');

  // Scene-78 C0 registers the event-8 zone at world (159,163,31,25) (the
  // adjacent (77,171) rectangle is event 7, whose condition chunk is empty).
  // C8/F7 runs the 4F corridor cutscene and loads 83 -> 84 -> 71; scene-84 F0
  // arms SPR_NO_232 action 1 before the 71 load.
  const kind78 = await tapRectMouse(ctx, 78, 'zone', { x: 159, y: 163, w: 31, h: 25 }, 8, 'ending13-canvas:m78-zone8-to83');
  ctx.record({ nativeStep: 'ending13-canvas:m78-zone8-to83', hotspotKind: kind78, eventId: 8 });
  stamp('ending13-canvas:m78-zone8-to83');
  st = await drainNative(ctx, [], 'ending13-canvas:m78-zone8-to71', seen);
  for (let i = 0; i < 12 && Number(st.map) !== 71; i += 1) {
    if (st.state === 'idle') await page.waitForTimeout(140);
    st = await drainNative(ctx, [], `ending13-canvas:m78-zone8-to71:settle-${i}`, seen);
  }
  assert.equal(Number(st.map), 71, `ending13-canvas: 83 -> 84 -> 71 landing (got ${st.map})`);
  await assertMap(71, 'ending13-canvas:at-m71-after-84');
  b = bankNow(await readState(page), 'ending13-canvas:m71-after-84-bank');
  assertEvent(b, 290, 1, 'ending13-canvas:m71-after-84-bank');

  // Scene 71 (우3객실): scene 84 already set SPR_NO_232 action 1, so the
  // corpse's real collision is (placed 92,154) + (-30,-50,50,40) =
  // (62,104,50,40). Event 9 runs C9/F13, which sets event 298. Door 2 then
  // runs C2/F4: the op64 select accepts row 2, C14 selects F23 and the chunk
  // tail op15[13] mounts the native gameover.
  {
    const kind9 = await tapRectMouse(ctx, 71, 'ani', { x: 62, y: 104, w: 50, h: 40 }, 9,
      'ending13-canvas:m71-event9-body');
    ctx.record({ nativeStep: 'ending13-canvas:m71-event9-body', hotspotKind: kind9, eventId: 9 });
    stamp('ending13-canvas:m71-event9-body');
  }
  await drainNative(ctx, [], 'ending13-canvas:m71-event9-action1-drain', seen);
  b = bankNow(await readState(page), 'ending13-canvas:m71-event298');
  assertEvent(b, 298, 1, 'ending13-canvas:m71-event298');
  await tapAndDrain(71, 2, 'door', 'ending13-canvas:m71-door2-select-row2', [2]);
  st = await readState(page);
  if (st.state !== 'gameover') {
    st = await poll(page, async () => {
      const v = await readState(page);
      assertClean(v, 'ending13-canvas:m71-gameover');
      return v.state === 'gameover' ? { ok: true, value: v } : { ok: false, detail: `${v.state}/${v.select}` };
    }, { timeoutMs: 90_000, intervalMs: 40, describe: 'ending13-canvas: scene-71 select row2 gameover' });
  }

  const term = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending13-canvas:terminal');
    return v.state === 'gameover' && v.gameOverId === '13'
      ? { ok: true, value: v } : { ok: false, detail: `${v.state}/${v.gameOverId}` };
  }, { timeoutMs: 30_000, intervalMs: 40, describe: 'ending13-canvas: native gameover 13' });
  assert.equal(term.gameOver, 'active', 'native gameover surface is active (never acknowledged)');
  assert.ok(seen.lastDialogue && seen.lastDialogue.length > 0,
    `the last played dialogue is a non-empty terminal sighting (${JSON.stringify(seen.lastDialogue)})`);
  stamp(`ending${ENDING}-canvas-gameover-${ENDING}`);

  const persistedEnv = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending13-canvas:terminal-persist');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    return env && Array.isArray(env.endings)
      && env.endings[ENDING_BYTE] === ENDING_MASK
      && env.endings.every((byte, i) => i === ENDING_BYTE || byte === 0)
      ? { ok: true, value: env } : { ok: false, detail: v.storedRaw };
  }, { timeoutMs: 30_000, intervalMs: 40, describe: 'ending13-canvas: ending-13 bank persist' });

  const destination = term.gameOverDestination ?? null;
  ctx.record({ ending13Destination: destination });

  await page.evaluate((line) => {
    const root = document.querySelector('#inspector');
    if (!root) return;
    let pre = root.querySelector('pre[data-native-canvas-terminal]');
    if (!pre) {
      pre = document.createElement('pre');
      pre.setAttribute('data-native-canvas-terminal', '1');
      root.append(pre);
    }
    pre.textContent = `native-canvas-terminal\n${line}\nstatus: gameover 13`;
    root.hidden = false;
  }, seen.lastDialogue);

  await checkpointShot(ctx, 'rop2-ending13-canvas-terminal');

  const raw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const env = JSON.parse(raw ?? 'null');
  assert.ok(env && Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, PROFILE_FORMAT, 'pack-2 profile envelope');
  assert.equal(env.endings[ENDING_BYTE], ENDING_MASK, 'ending 13 bit (byte 1 mask 32) is newly set; other fresh bank bytes stay 0');
  assert.ok(env.endings[ENDING_BYTE] & ENDING_MASK, 'ending 13 bit present after terminal');

  const totalMs = Date.now() - t0;
  const profileBefore = before.storedRaw;
  const profileAfter = raw;
  ctx.record({
    case: 'fresh-chain-rop2-ending13-canvas',
    terminalKind: 'gameover',
    terminalId: ENDING,
    terminalLine: seen.lastDialogue,
    terminalDestination: destination,
    mapsSeen,
    inputLayer: 'canvas-input',
    nativeStart: true,
    profileBefore,
    profileAfter,
  });

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [ENDING],
      inputLayer: 'canvas-input',
      features: ['rop2', 'game2', 'ending-conversion', 'rop2-ending13', 'native-canvas', 'zero-loader'],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'gameover', line: seen.lastDialogue, gameoverId: ENDING, destination },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: ROUTE.steps.length + 100, totalMs },
    endingEvidence: [{
      ending: ENDING,
      newgame: {
        action: 'fresh game-2 production launch without inspect, real 새 게임 canvas taps, the public-scenario 2F/3F chapter through scene 64, the native 4F side trip 64 -> 65 -> 68 -> 74 for item 86, the ordinary scene-64 door-5 walk to scene 71, then scene-71 event 9 and door-2 select row 2 -> GAMEOVER[13]',
        trace,
      },
      terminal: { readback: seen.lastDialogue, boundary: 'gameover-ending13' },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: `endings.${ENDING_BYTE}`,
        bitMask: ENDING_MASK,
        after: env.endings[ENDING_BYTE],
      },
    }],
  };
}

