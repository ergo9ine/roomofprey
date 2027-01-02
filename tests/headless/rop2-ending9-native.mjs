/** Fresh RoP2 ending-9 NATIVE CANVAS playthrough (browser-live).
 *
 *  Current tree, production canvas only:
 *  - no `?inspect=1` (details.nativeStart=true, runner nativeStartVerified),
 *  - no `#rop2-*` console gameplay verbs,
 *  - no loader-frame scene entry (the route has ZERO `enter` steps),
 *  - no storage/VM/profile seeding, no fast plan, no clock acceleration.
 *
 *  Ending 9 is the real scene-41/42 timing minigame failure chain:
 *  `scene 41 function 12 / scene 42 function 14 minigame[4,255]` ->
 *  FAIL[4] = event 56 -> origin reload -> scene C0 branch 56 ->
 *  `GAMEOVER[9]` -> `endings.1` bit 1. This driver first replays the PROVEN
 *  ending-7 native canvas prefix through scene 38 (M38), then branches with
 *  ordinary in-game input only:
 *
 *  1. M38 event 2 (C2/F3 sets event131); M38 event 6 sprite (C6/F9) gives
 *     item 36; the native DOWN edge returns M38 -> M37 -> M35.
 *  2. M35 door 2 -> M33; M33 door 2 -> M31; run the proven ending-8 battery
 *     chain (M33 item38, M35 item37/35, merges 39/40, M31 item27, event133,
 *     battery40 actor 7 -> event135 + situSwitch[12,1], C11 -> event134) and
 *     M31 door 3 -> M39.
 *  3. M39: item27 on event5 -> event140; door8 -> item44; item44 on event5 ->
 *     event141; event6 -> item43; native QuickMenu merge 36+43 -> 45+36;
 *     doors 9/10/12 -> card keys 46/47/48; item45 on event4 -> event147;
 *     event4 again -> scene 44.
 *  4. Scene 44: card keys 48/47/46 into zones 5/6/7 -> switches 149/152/155;
 *     item44 on zone8 -> switch158; return to 39/40 -> 31/32 -> 35/36, whose
 *     entry sets switch168; door 4 -> scene 41 or 42.
 *  5. Scene 41/42: event10 -> item51; event7 -> 169/172; event8 -> item49;
 *     QuickMenu merge 44+49 -> 50; item50 on event7 -> switch171; event9 ->
 *     switch178; item36 on event2 -> switch176; item36 + actor7 on event2 ->
 *     switch177 (item36 consumed); event2 -> switch179; item51 on event9 ->
 *     switch180; event2 -> the native Timing minigame slot 4. The driver
 *     dismisses the intro and lets the real 25 s timer expire (no fabricated
 *     verdict); the host's own FAIL[4] event56 reloads the scene and C0
 *     dispatches GAMEOVER[9].
 *
 *  Every world step is a real pointer tap on the production canvas resolved
 *  from the staged scenario (`roP2WorldScene` + `tapRoP2HotspotMouse`); item
 *  use / merge / character switch are real QuickMenu keyboard input on the
 *  live page (Digit3 / arrows / Enter). Dialogue drains on observed progress,
 *  never a fixed low cap.
 *
 *  The runner's own before/after storage fingerprints and terminal DOM
 *  observation remain the acceptance evidence; this driver only publishes the
 *  native terminal sighting into the existing #inspector observation sink
 *  (the same text source the console driver uses, never a gameplay verb).
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import { rop2GotoNormalTitle, rop2TouchNewGame } from './rop2-host-play.mjs';
import {
  clickRoP2Logical, roP2SceneString, openRoP2ItemMenuMouse,
  roP2ItemSlotPoint,
} from './rop2-surface-menu.mjs';
import { popupRowAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import {
  roP2WorldScene, readRoP2WorldNav, roP2WorldCamera, roP2WorldTapPoint,
  roP2WaitOkIdle, roP2WaitOkDispatch, roP2LastOkSeq,
} from './rop2-world-tap.mjs';
import { ROP2_PROFILE_KEY } from './rop2-ending-driver.mjs';
import { ROP2_ENDING7_CANVAS_ROUTE } from './rop2-ending7-canvas-data.mjs';
import { ROP2_ENDING9_NATIVE } from './rop2-ending9-native-data.mjs';

const ROUTE = ROP2_ENDING7_CANVAS_ROUTE;
const ENDING = 9;
const ENDING_BYTE = ENDING >> 3; // 1
const ENDING_MASK = 1 << (ENDING & 7); // 2
const ENDING_TITLE = '기나긴 추락';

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
    if (Number(st.miniSlot) !== 6) return { ok: false, detail: `mini slot ${st.miniSlot}` };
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

/** Let the native Timing minigame (slot 4) expire on its REAL 25 s clock.
 *
 *  `Timing_Initialize` (0x67c40) sets TimerSet 0x61A8 = 25000 ms; the intro
 *  card accepts OK/CLR only, then the PLAY phase's only automatic verdict is
 *  the timeout (`Timing_drawTimer` tests integer seconds == 0). The driver
 *  closes the intro with the production OK key and then feeds NO gameplay
 *  keys, so the host's own clock produces FAIL[4] = event 56. It never calls
 *  resolveMinigame and never fabricates an outcome. */
async function failTimingMiniGame(ctx, label) {
  const { page } = ctx;
  const t0 = Date.now();
  const mounted = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    if (Number(st.miniSlot) !== 4) return { ok: false, detail: `mini slot ${st.miniSlot}` };
    let mini = null;
    try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
    return mini?.popup ? { ok: true, value: { st, mini } } : { ok: false, detail: `miniState ${st.miniState}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: native Timing minigame mounted` });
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

  // Do not press gameplay keys during PLAY: the 25 s PLAY timer is the native
  // failure path. Once the module raises its failure result card, the native
  // MiniGame_KeyProc accepts OK/CLR only, so one ordinary OK dismisses it and
  // lets the host's resolveMinigame run. The gameover surface itself is never
  // acknowledged.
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
  }, { timeoutMs: 45_000, intervalMs: 250, describe: `${label}: real 25 s Timing timeout verdict` });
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
  assert.ok(st.miniSwitch === '56' || st.miniSwitch === 'fail:56',
    `${label}: FAIL[4] is event 56 (published ${JSON.stringify(st.miniSwitch)})`);
  return st;
}

/** Fresh minigame slot, or null while the mount is still publishing. The
 *  host publishes wait:minigame BEFORE the new slot/state overwrite the
 *  previous minigame's dataset, so a stale slot (e.g. Balance 6) must never
 *  dispatch against the newly mounted surface (e.g. Timing 4). Require a
 *  nonempty miniSlot matching miniState.slot, not done, intro/play popup. */
function freshMiniSlot(st) {
  const slotText = String(st.miniSlot ?? '').trim();
  if (!slotText) return null;
  let mini = null;
  try { mini = JSON.parse(st.miniState ?? 'null'); } catch { mini = null; }
  const slot = Number(slotText);
  if (!mini || Number(mini.slot) !== slot || mini.done === true) return null;
  if (mini.popup !== 'intro' && mini.popup !== 'play') return null;
  return slot;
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
      await page.waitForTimeout(140);
      const again = await readState(page);
      assertClean(again, label);
      if (again.state === 'idle') return again;
      continue;
    }
    if (st.state === 'wait:minigame') {
      const slot = freshMiniSlot(st);
      if (slot === 4) {
        await failTimingMiniGame(ctx, `${label}:timing4`);
      } else if (slot === 6) {
        await succeedBalanceMiniGame(ctx, `${label}:balance`);
      } else {
        // Stale/unknown identity: the mount publishes rop2State before the
        // new slot/state overwrite the previous minigame; wait one frame
        // and re-read instead of choosing the wrong family.
        await page.waitForTimeout(120);
      }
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

/** The ending-8 lane stops the proven ending-7 prefix at M38 (step 147), then
 *  uses only ordinary in-game selects, DOWN edges, doors, item uses, QuickMenu
 *  merges, the native situation key and the scene-39 switch. */
export async function runFreshRoP2Ending9Native(ctx) {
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
  assert.equal(loaders.length, 0, `ending-8 prefix must have zero loader enters (got ${loaders.length})`);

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

  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  const before = await readState(page);
  let beforeEnv = null;
  if (before.storedRaw !== null) {
    beforeEnv = JSON.parse(before.storedRaw);
    assert.ok(Array.isArray(beforeEnv.endings), `${ROP2_PROFILE_KEY} start snapshot has an endings bank`);
    assert.equal(beforeEnv.endings[ENDING_BYTE] & ENDING_MASK, 0,
      `ending 8 bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
  }
  ctx.record({ ending9ProfileBefore: before.storedRaw });
  stamp('ending9-native-title-no-inspect');

  const played = await rop2TouchNewGame(ctx, {
    tap: (x, y, l) => clickRoP2Logical(ctx, x, y, l),
  });
  assert.equal(played.opening?.dialogues, 49, 'the production opening played 49 textboxes');
  assert.equal(played.opening?.selects, 1, 'the production opening answered its op65 select by canvas tap');
  assert.equal(played.opening?.popups, 3, 'the production opening dismissed 3 popups by canvas tap');
  assert.equal(played.map, '0', 'new game ends the played opening at scene 0');
  stamp('ending9-native-newgame-opened-map0');
  ctx.record({ case: 'fresh-chain-rop2-ending9-canvas', route: 'ending-9-native-timing', prefix: ROP2_ENDING9_NATIVE.prefix.route, branch: ROP2_ENDING9_NATIVE.branch });

  const picks = [...(ROUTE.picks ?? [])];
  if (picks[0] === 0) picks.shift();
  let st = await waitIdle(ctx, 'ending9-native:start');

  // ---- proven ending-7 prefix through M38 (step 147) ----
  for (let i = 1; i < ROUTE.steps.length; i += 1) {
    const step = ROUTE.steps[i];
    if (step.n > ROP2_ENDING9_NATIVE.prefix.lastStep) break;
    const a = actionOf(step);
    const label = `ending9-native:prefix${step.n}:${a.kind}`;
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
      assert.equal(a.value, 2, `${label}: ending-8 prefix edge is DOWN (moveEdge 2)`);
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
  st = await assertMap(38, 'ending9-native:prefix-m38');
  const m38 = bankNow(st, 'ending9-native:m38');
  assertEvent(m38, 131, 0, 'ending9-native:m38');
  ctx.record({ ending9M38: { events: m38.events, situ: m38.situ, inventory: m38.inventory } });
  stamp('ending9-native-m38-reached');

  // ---- M38: event2 sets event131 (M31 C9/F18 needs it); event6 gives
  //      item36; the native DOWN edge returns M38 -> M37 -> M35 ----
  await tapAndDrain(38, 2, 'door', 'ending9-native:m38-ev2-set131');
  const m38a = bankNow(await readState(page), 'ending9-native:m38-after-ev2');
  assertEvent(m38a, 131, 1, 'ending9-native:m38-after-ev2');
  ctx.record({ ending9M38AfterEv2: { events: m38a.events, situ: m38a.situ } });
  stamp('ending9-native-m38-event131');

  await tapAndDrain(38, ROP2_ENDING9_NATIVE.branch.item36Event, 'zone', 'ending9-native:m38-ev6-item36');
  let b = bankNow(await readState(page), 'ending9-native:m38-item36');
  slotOfType(b, 36, 'ending9-native:m38-item36');
  ctx.record({ ending9Item36: b.inventory });
  stamp('ending9-native-item36');

  await edgeAndDrain(37, 'ending9-native:m38-edge-down');
  await edgeAndDrain(35, 'ending9-native:m37-edge-down');
  await tapAndDrain(35, 2, 'door', 'ending9-native:m35-door2-to-33');
  await assertMap(33, 'ending9-native:back-m33');
  await tapAndDrain(33, 2, 'door', 'ending9-native:m33-door2-to-31');
  await assertMap(31, 'ending9-native:back-m31');
  b = bankNow(await readState(page), 'ending9-native:back-m31');
  slotOfType(b, 36, 'ending9-native:back-m31');
  ctx.record({ ending9BackM31: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending9-native-back-at-m31');

  // ---- proven ending-8 battery chain (does not touch item36) ----
  await tapAndDrain(31, 2, 'door', 'ending9-native:m31-door2-to-33');
  await assertMap(33, 'ending9-native:item-m33');
  await tapAndDrain(33, 16, 'zone', 'ending9-native:m33-event16-item38');
  b = bankNow(await readState(page), 'ending9-native:m33-item38');
  slotOfType(b, 38, 'ending9-native:m33-item38');
  ctx.record({ ending9Item38: b.inventory });
  stamp('ending9-native-item38');
  await tapAndDrain(33, 3, 'door', 'ending9-native:m33-door3-to-35');
  await assertMap(35, 'ending9-native:item-m35');
  await tapAndDrain(35, 12, 'zone', 'ending9-native:m35-event12-item37');
  b = bankNow(await readState(page), 'ending9-native:m35-item37');
  slotOfType(b, 37, 'ending9-native:m35-item37');
  ctx.record({ ending9Item37: b.inventory });
  stamp('ending9-native-item37');
  await armType(37, 'ending9-native:m35-arm37');
  await tapAndDrain(35, 19, 'zone', 'ending9-native:m35-event19-use37');
  b = bankNow(await readState(page), 'ending9-native:m35-item35');
  slotOfType(b, 35, 'ending9-native:m35-item35');
  ctx.record({ ending9Item35: b.inventory });
  stamp('ending9-native-item35');

  b = bankNow(await readState(page), 'ending9-native:craft39-before');
  await mixQuickMenu(ctx, slotOfType(b, 37, 'ending9-native:craft39'), slotOfType(b, 38, 'ending9-native:craft39'), 'ending9-native:craft39');
  await waitIdle(ctx, 'ending9-native:craft39');
  b = bankNow(await readState(page), 'ending9-native:craft39-after');
  slotOfType(b, 39, 'ending9-native:craft39-after');
  assert.ok(!(b.inventory ?? []).includes(37) && !(b.inventory ?? []).includes(38), `ending9-native:craft39-after: 37/38 consumed (bag ${JSON.stringify(b.inventory)})`);
  slotOfType(b, 36, 'ending9-native:craft39-after');
  ctx.record({ ending9Craft39: b.inventory });
  stamp('ending9-native-craft39');

  await mixQuickMenu(ctx, slotOfType(b, 35, 'ending9-native:craft40'), slotOfType(b, 39, 'ending9-native:craft40'), 'ending9-native:craft40');
  await waitIdle(ctx, 'ending9-native:craft40');
  b = bankNow(await readState(page), 'ending9-native:craft40-after');
  slotOfType(b, 40, 'ending9-native:craft40-after');
  assert.ok(!(b.inventory ?? []).includes(35) && !(b.inventory ?? []).includes(39), `ending9-native:craft40-after: 35/39 consumed (bag ${JSON.stringify(b.inventory)})`);
  slotOfType(b, 36, 'ending9-native:craft40-after');
  ctx.record({ ending9Craft40: b.inventory });
  stamp('ending9-native-craft40');

  // ---- back to M31, take item27, set event133, battery40 as actor 7 ----
  await tapAndDrain(35, 2, 'door', 'ending9-native:return-m35-door2');
  await assertMap(33, 'ending9-native:return-m33');
  await tapAndDrain(33, 2, 'door', 'ending9-native:return-m33-door2');
  await assertMap(31, 'ending9-native:return-m31');
  await tapAndDrain(31, 16, 'zone', 'ending9-native:m31-event16-item27');
  b = bankNow(await readState(page), 'ending9-native:m31-item27');
  slotOfType(b, 27, 'ending9-native:m31-item27');
  ctx.record({ ending9Item27: b.inventory });
  stamp('ending9-native-item27');

  await tapAndDrain(31, 9, 'zone', 'ending9-native:m31-event9-set133');
  b = bankNow(await readState(page), 'ending9-native:m31-event133');
  assertEvent(b, 131, 1, 'ending9-native:m31-event133');
  assertEvent(b, 133, 1, 'ending9-native:m31-event133');
  ctx.record({ ending9M31Event133: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-event133');

  const armed40 = await armType(40, 'ending9-native:m31-arm40');
  const roster = armed40.bank.roster ?? [];
  const batteryActor = ROP2_ENDING9_NATIVE.branch.batteryActor;
  assert.ok(roster.includes(batteryActor), `ending9-native:m31: actor ${batteryActor} is in roster ${JSON.stringify(roster)}`);
  await charQuickMenuPass(ctx, armed40.slot, batteryActor, roster, 'ending9-native:m31-battery-actor7');
  await waitIdle(ctx, 'ending9-native:m31-battery-armed');
  b = bankNow(await readState(page), 'ending9-native:m31-battery-armed');
  assert.equal(b.useData?.[0], 40, `ending9-native:m31-battery-armed: battery 40 armed (useData ${JSON.stringify(b.useData)})`);
  assert.equal(Number(b.useDataChar), batteryActor, `ending9-native:m31-battery-armed: actor ${batteryActor} (useDataChar ${b.useDataChar})`);
  ctx.record({ ending9BatteryArmed: { useData: b.useData, useDataChar: b.useDataChar, roster } });
  stamp('ending9-native-battery-actor7');

  await tapAndDrain(31, 9, 'zone', 'ending9-native:m31-event9-use40');
  b = bankNow(await readState(page), 'ending9-native:m31-battery-use');
  assertEvent(b, 135, 1, 'ending9-native:m31-battery-use');
  assertSitu(b, ROP2_ENDING9_NATIVE.branch.situId, 1, 'ending9-native:m31-battery-use');
  assert.ok(!(b.inventory ?? []).includes(40), `ending9-native:m31-battery-use: battery 40 consumed (bag ${JSON.stringify(b.inventory)})`);
  ctx.record({ ending9BatteryUse: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending9-native-situswitch12');

  const beforeC11 = await readState(page);
  if (!(Number(beforeC11.liveBank && JSON.parse(beforeC11.liveBank).cursorType) === 0)) {
    const cur = bankNow(beforeC11, 'ending9-native:m31-c11-pre');
    const type = cur.useData?.[0];
    const slot = (cur.inventory ?? []).indexOf(type);
    assert.ok(type >= 0 && slot >= 0, `ending9-native:m31-c11-pre: armed type ${type} is in the bag ${JSON.stringify(cur.inventory)}`);
    await clearUseNative(ctx, slot, 'ending9-native:m31-c11-clear');
  }
  await pressSituKey(ctx, 'ending9-native:m31-c11');
  stamp('ending9-native-c11-situ-key');
  st = await drainNative(ctx, [], 'ending9-native:m31-c11-settle', seen);
  assert.equal(Number(st.map), 31, `ending9-native:m31-c11-settle: stays on M31 (got ${st.map})`);
  b = bankNow(await readState(page), 'ending9-native:m31-c11-settle');
  assertEvent(b, 134, 1, 'ending9-native:m31-c11-settle');
  ctx.record({ ending9AfterC11: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending9-native-event134');

  // ---- M31 door3 -> M39 ----
  await tapAndDrain(31, ROP2_ENDING9_NATIVE.branch.m31Door, 'door', 'ending9-native:m31-door3-unlocked');
  st = await assertMap(39, 'ending9-native:at-m39');
  b = bankNow(st, 'ending9-native:at-m39');
  slotOfType(b, 27, 'ending9-native:at-m39');
  slotOfType(b, 36, 'ending9-native:at-m39');
  ctx.record({ ending9AtM39: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-m39-reached');

  // ---- M39: item27 -> event140; door8 -> item44; item44 -> event141;
  //      event6 -> item43; merge 36+43 -> 45+36; card keys 46/47/48 ----
  await armType(27, 'ending9-native:m39-arm27');
  await tapAndDrain(39, 5, 'zone', 'ending9-native:m39-event5-use27');
  b = bankNow(await readState(page), 'ending9-native:m39-event140');
  assertEvent(b, 140, 1, 'ending9-native:m39-event140');
  assert.ok(!(b.inventory ?? []).includes(27), `ending9-native:m39-event140: steel ruler consumed (bag ${JSON.stringify(b.inventory)})`);
  ctx.record({ ending9M39Event140: { events: b.events, situ: b.situ, inventory: b.inventory } });
  stamp('ending9-native-event140');

  await tapAndDrain(39, 8, 'zone', 'ending9-native:m39-door8-item44');
  b = bankNow(await readState(page), 'ending9-native:m39-item44');
  slotOfType(b, 44, 'ending9-native:m39-item44');
  ctx.record({ ending9Item44: b.inventory });
  stamp('ending9-native-item44');

  await armType(44, 'ending9-native:m39-arm44');
  await tapAndDrain(39, 5, 'zone', 'ending9-native:m39-event5-use44');
  b = bankNow(await readState(page), 'ending9-native:m39-event141');
  assertEvent(b, 141, 1, 'ending9-native:m39-event141');
  ctx.record({ ending9M39Event141: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-event141');
  const clearM39 = async (label) => {
    const s = await readState(page);
    const bank = JSON.parse(s.liveBank ?? 'null');
    if (bank && (bank.cursorType !== 0 || Number(bank.useData?.[0] ?? -1) >= 0)) {
      const type = bank.useData?.[0];
      const slot = (bank.inventory ?? []).indexOf(type);
      if (type >= 0 && slot >= 0) await clearUseNative(ctx, slot, label);
    }
  };
  await clearM39('ending9-native:m39-clear-after-44');

  await tapAndDrain(39, 6, 'zone', 'ending9-native:m39-event6-item43');
  b = bankNow(await readState(page), 'ending9-native:m39-item43');
  slotOfType(b, 43, 'ending9-native:m39-item43');
  slotOfType(b, 36, 'ending9-native:m39-item43');
  ctx.record({ ending9Item43: b.inventory });
  stamp('ending9-native-item43');

  await mixQuickMenu(ctx, slotOfType(b, 36, 'ending9-native:craft45'), slotOfType(b, 43, 'ending9-native:craft45'), 'ending9-native:craft45');
  await waitIdle(ctx, 'ending9-native:craft45');
  b = bankNow(await readState(page), 'ending9-native:craft45-after');
  slotOfType(b, 45, 'ending9-native:craft45-after');
  slotOfType(b, 36, 'ending9-native:craft45-after');
  assert.ok(!(b.inventory ?? []).includes(43), `ending9-native:craft45-after: item43 consumed (bag ${JSON.stringify(b.inventory)})`);
  ctx.record({ ending9Craft45: b.inventory });
  stamp('ending9-native-craft45');
  await clearM39('ending9-native:m39-clear-after-merge');

  await tapAndDrain(39, 9, 'zone', 'ending9-native:m39-door9-item46');
  await tapAndDrain(39, 10, 'zone', 'ending9-native:m39-door10-item47');
  await tapAndDrain(39, 12, 'zone', 'ending9-native:m39-door12-item48');
  b = bankNow(await readState(page), 'ending9-native:m39-cardkeys');
  for (const type of [45, 36, 44, 46, 47, 48]) slotOfType(b, type, 'ending9-native:m39-cardkeys');
  ctx.record({ ending9M39CardKeys: b.inventory });
  stamp('ending9-native-m39-cardkeys');

  await armType(45, 'ending9-native:m39-arm45');
  await tapAndDrain(39, 4, 'zone', 'ending9-native:m39-event4-use45');
  b = bankNow(await readState(page), 'ending9-native:m39-event147');
  assertEvent(b, 147, 1, 'ending9-native:m39-event147');
  ctx.record({ ending9M39Event147: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-event147');
  await tapAndDrain(39, 4, 'zone', 'ending9-native:m39-event4-again');
  await assertMap(44, 'ending9-native:at-m44');
  stamp('ending9-native-m44-reached');

  // ---- M44: card keys 48->zone5(149), 47->zone6(152), 46->zone7(155),
  //      item44 on zone8 -> switch158; the native map change returns 39/40 ----
  await armType(48, 'ending9-native:m44-arm48');
  await tapAndDrain(44, 5, 'zone', 'ending9-native:m44-ev5-use48');
  b = bankNow(await readState(page), 'ending9-native:m44-event149');
  assertEvent(b, 149, 1, 'ending9-native:m44-event149');
  stamp('ending9-native-event149');

  await armType(47, 'ending9-native:m44-arm47');
  await tapAndDrain(44, 6, 'zone', 'ending9-native:m44-ev6-use47');
  b = bankNow(await readState(page), 'ending9-native:m44-event152');
  assertEvent(b, 152, 1, 'ending9-native:m44-event152');
  stamp('ending9-native-event152');

  await armType(46, 'ending9-native:m44-arm46');
  await tapAndDrain(44, 7, 'zone', 'ending9-native:m44-ev7-use46');
  b = bankNow(await readState(page), 'ending9-native:m44-event155');
  assertEvent(b, 155, 1, 'ending9-native:m44-event155');
  stamp('ending9-native-event155');

  await armType(44, 'ending9-native:m44-arm44');
  await tapAndDrain(44, 8, 'zone', 'ending9-native:m44-ev8-use44');
  b = bankNow(await readState(page), 'ending9-native:m44-event158');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.switch158, 1, 'ending9-native:m44-event158');
  ctx.record({ ending9Switch158: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-switch158');
  await clearM39('ending9-native:m44-arrival-clear');

  // ---- Return to 31/32 -> 35/36 (entry sets switch168) -> scene 41/42 ----
  st = await waitIdle(ctx, 'ending9-native:after-m44');
  let map = Number(st.map);
  ctx.record({ ending9AfterM44Map: map });
  if (map === 39 || map === 40) {
    await tapAndDrain(map, 2, 'door', `ending9-native:m${map}-door2`);
    st = await waitIdle(ctx, 'ending9-native:after-m39-door2');
    map = Number(st.map);
    ctx.record({ ending9AfterM39Door2Map: map });
  }
  if (map === 31) {
    await tapAndDrain(31, 2, 'door', 'ending9-native:return31-door2');
    await assertMap(33, 'ending9-native:return31-m33');
    await tapAndDrain(33, 3, 'door', 'ending9-native:return33-door3');
    await assertMap(35, 'ending9-native:return35-158');
  } else if (map === 32) {
    await tapAndDrain(32, 2, 'door', 'ending9-native:return32-door2');
    await assertMap(34, 'ending9-native:return32-m34');
    await tapAndDrain(34, 3, 'door', 'ending9-native:return34-door3');
    await assertMap(36, 'ending9-native:return36-158');
  } else if (map !== 35 && map !== 36) {
    throw new Error(`ending9-native: unexpected return map ${map}`);
  }
  st = await waitIdle(ctx, 'ending9-native:return-lander');
  map = Number(st.map);
  b = bankNow(st, 'ending9-native:return-lander');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.switch168, 1, 'ending9-native:return-lander');
  ctx.record({ ending9Switch168: { map, events: b.events, inventory: b.inventory } });
  stamp('ending9-native-switch168');
  await tapAndDrain(map, 4, 'door', 'ending9-native:finale-door4');
  st = await waitIdle(ctx, 'ending9-native:at-finale');
  map = Number(st.map);
  assert.ok(map === 41 || map === 42, `ending9-native: finale scene is 41/42 (got ${map})`);
  ctx.record({ ending9FinaleScene: map });
  stamp('ending9-native-finale-scene');

  // ---- Scene 41/42: 171/178/176/177/179/180 then Timing slot 4 ----
  await tapAndDrain(map, 10, 'zone', 'ending9-native:finale-ev10-item51');
  b = bankNow(await readState(page), 'ending9-native:finale-item51');
  slotOfType(b, 51, 'ending9-native:finale-item51');
  stamp('ending9-native-finale-item51');

  await tapAndDrain(map, 7, 'zone', 'ending9-native:finale-ev7-169-172');
  b = bankNow(await readState(page), 'ending9-native:finale-169-172');
  assertEvent(b, 169, 1, 'ending9-native:finale-169-172');
  assertEvent(b, 172, 1, 'ending9-native:finale-169-172');
  stamp('ending9-native-finale-169-172');

  await tapAndDrain(map, 8, 'zone', 'ending9-native:finale-ev8-item49');
  b = bankNow(await readState(page), 'ending9-native:finale-item49');
  slotOfType(b, 49, 'ending9-native:finale-item49');
  slotOfType(b, 44, 'ending9-native:finale-item49');
  stamp('ending9-native-finale-item49');

  await mixQuickMenu(ctx, slotOfType(b, 44, 'ending9-native:finale-craft50'), slotOfType(b, 49, 'ending9-native:finale-craft50'), 'ending9-native:finale-craft50');
  await waitIdle(ctx, 'ending9-native:finale-craft50');
  b = bankNow(await readState(page), 'ending9-native:finale-craft50-after');
  slotOfType(b, 50, 'ending9-native:finale-craft50-after');
  stamp('ending9-native-finale-craft50');

  await armType(50, 'ending9-native:finale-arm50');
  await tapAndDrain(map, 7, 'zone', 'ending9-native:finale-ev7-use50');
  b = bankNow(await readState(page), 'ending9-native:finale-171');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.finale.switch171, 1, 'ending9-native:finale-171');
  ctx.record({ ending9Finale171: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-finale-171');

  await tapAndDrain(map, 9, 'zone', 'ending9-native:finale-ev9-178');
  b = bankNow(await readState(page), 'ending9-native:finale-178');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.finale.switch178, 1, 'ending9-native:finale-178');
  stamp('ending9-native-finale-178');

  const armed36 = await armType(36, 'ending9-native:finale-arm36');
  await tapAndDrain(map, 2, 'door', 'ending9-native:finale-ev2-use36-176');
  b = bankNow(await readState(page), 'ending9-native:finale-176');
  assertEvent(b, 176, 1, 'ending9-native:finale-176');
  assert.equal(b.useData?.[0], 36, `ending9-native:finale-176: item36 stays armed for the actor tap (useData ${JSON.stringify(b.useData)})`);
  stamp('ending9-native-finale-176');

  const finaleRoster = b.roster ?? [];
  assert.ok(finaleRoster.includes(batteryActor), `ending9-native:finale: actor ${batteryActor} is in roster ${JSON.stringify(finaleRoster)}`);
  await charQuickMenuPass(ctx, armed36.slot, batteryActor, finaleRoster, 'ending9-native:finale-actor7');
  await waitIdle(ctx, 'ending9-native:finale-actor7-armed');
  b = bankNow(await readState(page), 'ending9-native:finale-actor7-armed');
  assert.equal(b.useData?.[0], 36, `ending9-native:finale-actor7: item36 still armed (useData ${JSON.stringify(b.useData)})`);
  assert.equal(Number(b.useDataChar), batteryActor, `ending9-native:finale-actor7: actor ${batteryActor} (useDataChar ${b.useDataChar})`);
  await tapAndDrain(map, 2, 'door', 'ending9-native:finale-ev2-use36-char7-177');
  b = bankNow(await readState(page), 'ending9-native:finale-177');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.finale.switch177, 1, 'ending9-native:finale-177');
  assert.ok(!(b.inventory ?? []).includes(36), `ending9-native:finale-177: item36 consumed (bag ${JSON.stringify(b.inventory)})`);
  ctx.record({ ending9Finale177: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-finale-177');

  await tapAndDrain(map, 2, 'door', 'ending9-native:finale-ev2-179');
  b = bankNow(await readState(page), 'ending9-native:finale-179');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.finale.switch179, 1, 'ending9-native:finale-179');
  stamp('ending9-native-finale-179');

  await armType(51, 'ending9-native:finale-arm51');
  await tapAndDrain(map, 9, 'zone', 'ending9-native:finale-ev9-use51-180');
  b = bankNow(await readState(page), 'ending9-native:finale-180');
  assertEvent(b, ROP2_ENDING9_NATIVE.branch.finale.switch180, 1, 'ending9-native:finale-180');
  assert.ok(!(b.inventory ?? []).includes(51), `ending9-native:finale-180: item51 consumed (bag ${JSON.stringify(b.inventory)})`);
  ctx.record({ ending9Finale180: { events: b.events, inventory: b.inventory } });
  stamp('ending9-native-finale-180');

  await tapAndDrain(map, 2, 'door', 'ending9-native:finale-ev2-minigame4');
  stamp('ending9-native-finale-minigame4');
  st = await drainNative(ctx, [], 'ending9-native:finale-settle', seen);
  ctx.record({ ending9FinaleSettle: { state: st.state, map: st.map, gameOverId: st.gameOverId } });

  // Terminal: the production gameover mount must carry ending id 9.
  const term = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending9-native:terminal');
    return v.state === 'gameover' && v.gameOverId === '9'
      ? { ok: true, value: v } : { ok: false, detail: `${v.state}/${v.gameOverId}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending9-native: native gameover 9' });
  assert.equal(term.gameOver, 'active', 'native gameover surface is active (never acknowledged)');
  const caption = roP2SceneString(ROP2_ENDING9_NATIVE.terminal.captionSceneId, ROP2_ENDING9_NATIVE.terminal.captionStringId);
  assert.ok(caption && caption.includes(ENDING_TITLE), `scenario scene ${ROP2_ENDING9_NATIVE.terminal.captionSceneId} string ${ROP2_ENDING9_NATIVE.terminal.captionStringId} names the ending (${caption})`);
  const terminalLine = (seen.lastDialogue && seen.lastDialogue.trim().length >= 8)
    ? seen.lastDialogue
    : `native GAMEOVER[${ENDING}] ${ENDING_TITLE}`;
  stamp(`ending${ENDING}-native-gameover-${ENDING}`);

  const persistedEnv = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending9-native:terminal-persist');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    return env && Array.isArray(env.endings)
      && env.endings[ENDING_BYTE] === ENDING_MASK
      && env.endings.every((byte, i) => i === ENDING_BYTE || byte === 0)
      ? { ok: true, value: env } : { ok: false, detail: v.storedRaw };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending9-native: ending-9 bank persist' });

  // The gameover surface is left active, so the native time-reset destination
  // is not naturally presented; no destination is claimed.
  const destination = term.gameOverDestination ?? null;
  ctx.record({ ending9DestinationPresented: Boolean(destination), ending9Destination: destination });

  await page.evaluate((line) => {
    const root = document.querySelector('#inspector');
    if (!root) return;
    let pre = root.querySelector('pre[data-native-canvas-terminal]');
    if (!pre) {
      pre = document.createElement('pre');
      pre.setAttribute('data-native-canvas-terminal', '1');
      root.append(pre);
    }
    pre.textContent = `native-canvas-terminal\n${line}\nstatus: gameover 9`;
    root.hidden = false;
  }, terminalLine);

  await checkpointShot(ctx, 'rop2-ending9-native-terminal');

  const raw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const env = JSON.parse(raw ?? 'null');
  assert.ok(env && Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, ROP2_ENDING9_NATIVE.profile.format, 'pack-2 profile envelope');
  assert.equal(env.endings[ENDING_BYTE], ENDING_MASK, 'ending 9 bit (byte 1 mask 2) is newly set; other fresh bank bytes stay 0');
  assert.ok(env.endings[ENDING_BYTE] & ENDING_MASK, 'ending 9 bit present after terminal');

  const totalMs = Date.now() - t0;
  const profileBefore = before.storedRaw;
  const profileAfter = raw;
  ctx.record({
    case: 'fresh-chain-rop2-ending9-canvas',
    terminalKind: 'gameover',
    terminalId: ENDING,
    terminalLine,
    terminalCaption: caption,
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
      features: ['rop2', 'game2', 'ending-conversion', 'rop2-ending9', 'native-canvas', 'zero-loader'],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'gameover', line: terminalLine, gameoverId: ENDING, destination },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: ROUTE.steps.length - 1 + 50, totalMs },
    endingEvidence: [{
      ending: ENDING,
      newgame: {
        action: 'fresh game-2 production launch without inspect, real 새 게임 canvas taps, the proven ending-7 native-canvas prefix through scene 38 played step-by-step through ordinary canvas pointer/keyboard input, then scene-38 event2 C2/F3 (event131), scene-38 event6 C6/F9 -> item36, the native DOWN edge M38 -> M37 -> M35, M35 door2 -> M33 door2 -> M31, the proven ending-8 battery chain (M33 item38, M35 item37/35, QuickMenu 37+38 -> 39 and 35+39 -> 40, M31 item27, event133, battery40 actor7 -> event135 + situSwitch[12,1], C11 -> event134, M31 door3 -> M39), M39 item27 -> event140, door8 item44, item44 -> event141, event6 item43, QuickMenu 36+43 -> 45+36, doors 9/10/12 card keys, item45 -> event147, event4 -> scene44, scene44 48/47/46 -> switches 149/152/155, item44 -> switch158, return 39/40 -> 31/32 -> 35/36 (switch168) -> scene 41/42, event10 item51, event7 -> 169/172, event8 item49, QuickMenu 44+49 -> 50, item50 -> switch171, event9 -> switch178, item36 -> switch176, item36 as actor7 -> switch177, event2 -> switch179, item51 -> switch180, event2 -> native Timing slot4, real 25 s timeout -> FAIL[4] event56 -> C0 GAMEOVER[9]',
        trace,
      },
      terminal: { readback: terminalLine, boundary: ROP2_ENDING9_NATIVE.terminal.boundary },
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