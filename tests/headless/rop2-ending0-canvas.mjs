/** Fresh RoP2 ending-0 NATIVE CANVAS playthrough (browser-live).
 *
 *  Current tree, production canvas only:
 *  - no `?inspect=1` (details.nativeStart=true, runner nativeStartVerified),
 *  - no `#rop2-*` console gameplay verbs,
 *  - no loader-frame scene entry (the frozen guide's `enter:5` is replaced by
 *    the in-engine map6 door3 conditional chain),
 *  - no storage/VM/profile seeding, no fast plan, no clock acceleration.
 *
 *  Route: `.analysis/rop2/routes/ending-0.json` is the guide. The frozen early
 *  steps 0..37 are played as ordinary canvas input; the tail is corrected with
 *  the real in-engine branches:
 *
 *  1. Map 3: the four gadget events 2/3/5/13 arm the situation gate through
 *     C13/F32, then the ordinary '*' dispatches C11/F38. The select's row 0
 *     runs C15/F36, setting event 27 + item 12 and transitioning to map 14
 *     through op46[14] (no edge/loader invention).
 *  2. Map 14: item 12 + char 2 at door event 4 runs C4/F15 (event 30); the
 *     next door event 4 runs C4/F16 op46[4] to map 4.
 *  3. Map 4: the native item/character chain 15/17/16/18 -> event34/35/36/37
 *     -> C2/F8 op46[6] to map 6.
 *  4. Map 6: door event 2 with event 27 runs C2/F6 (event 39); the optional
 *     chain 19 -> 20 -> situ 41 -> 19+20 merge -> 22 -> event 43 is played
 *     entirely by native QuickMenu + world taps, then door event 3 runs
 *     C3/F9 op46[5] to map 5. This replaces the frozen guide's loader enter.
 *  5. Map 5: the entry F0 sets event 70, zone event 8 starts the native Digi
 *     slot-2 door-lock minigame (static answer [9,6,1]); success writes event
 *     53 and the origin-room reload runs C0/F3 op15[0] -> native gameover 0.
 *
 *  Every world step is a real pointer tap on the production canvas resolved
 *  from the staged scenario (`roP2WorldScene` + tapRoP2HotspotMouse); item
 *  use / merge / character switch are real QuickMenu keyboard input on the
 *  live page. Dialogue drains on observed progress, never a fixed low cap.
 *  The runner's own before/after storage fingerprints and terminal DOM
 *  observation remain the acceptance evidence; this driver only publishes the
 *  native terminal sighting into the existing #inspector observation sink.
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import { rop2GotoNormalTitle, rop2TouchNewGame, readRoP2Mini } from './rop2-host-play.mjs';
import {
  clickRoP2Logical, roP2SceneString, openRoP2ItemMenuMouse,
  roP2ItemSlotPoint,
} from './rop2-surface-menu.mjs';
import { popupRowAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import {
  roP2WorldScene, readRoP2WorldNav, roP2WorldCamera, roP2WorldTapPoint,
  roP2WaitOkIdle, roP2WaitOkDispatch, roP2LastOkSeq,
} from './rop2-world-tap.mjs';
import { playRoP2DigiDigits } from './rop2-surface-minigame.mjs';
import { DIGI_STATIC } from '../../src/packs/rop2/application/minigames/index.js';
import { ROP2_PROFILE_KEY } from './rop2-ending-driver.mjs';
import { ROP2_ENDING0_CANVAS_ROUTE } from './rop2-ending0-canvas-data.mjs';

const ROUTE = ROP2_ENDING0_CANVAS_ROUTE;
const ENDING = 0;
const ENDING_BYTE = ENDING >> 3;
const ENDING_MASK = 1 << (ENDING & 7); // 1
const ENDING_TITLE = '위험한 선구안';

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
    if (st.state === 'wait:select') {
      const want = picks.length > 0 ? picks.shift() : 0;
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
    if (st.state === 'wait:minigame') {
      // Only the map-5 door-lock Digi slot 2 is on this route. Play it with
      // real keypad input and the module's own static answer; the host's
      // resolveMinigame then writes event 53 and reloads the origin room.
      // The VM enters wait:minigame before the surface publishes its dataset
      // slot mirror, so wait for the mounted slot id first.
      const mini = await poll(page, async () => {
        const m = await readRoP2Mini(page);
        assert.ok(!m.err, `${label}: minigame error: ${m.err}`);
        return m.slot === '2'
          ? { ok: true, value: m } : { ok: false, detail: `slot ${JSON.stringify(m.slot)}` };
      }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: Digi slot 2 mounted` });
      ctx.record({ minigameMount: { slot: mini.slot, family: mini.family, mountState: mini.mountState } });
      await playRoP2DigiDigits(ctx, DIGI_STATIC, `${label}:digi2`);
      await page.waitForTimeout(250);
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

function parseLiveBank(st, label) {
  assert.ok(st.liveBank, `${label}: no live bank mirror published`);
  try { return JSON.parse(st.liveBank); } catch (error) {
    throw new Error(`${label}: live bank mirror is not JSON (${error.message})`);
  }
}

function eventSet(bank, eventId) {
  const byte = bank.events?.[eventId >> 3] ?? 0;
  return (byte & (1 << (eventId & 7))) !== 0;
}

function situBit(bank, id) {
  const byte = bank.situ?.[id >> 3] ?? 0;
  return (byte & (1 << (id & 7))) !== 0;
}

function slotOf(bank, type) {
  return (bank.inventory ?? []).indexOf(type);
}

async function liveBankOf(ctx, label) {
  const st = await readState(ctx.page);
  assertClean(st, label);
  return parseLiveBank(st, label);
}

async function waitLiveBank(ctx, predicate, label, { timeoutMs = 12_000, intervalMs = 100 } = {}) {
  return poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    let bank = null;
    try { bank = st.liveBank ? JSON.parse(st.liveBank) : null; } catch { bank = null; }
    if (bank && predicate(bank, st)) return { ok: true, value: { bank, st } };
    return { ok: false, detail: `bank ${st.liveBank?.slice(0, 240) ?? 'null'} state ${st.state}` };
  }, { timeoutMs, intervalMs, describe: label });
}

async function waitMap(ctx, mapId, label) {
  return waitLiveBank(ctx, (bank) => Number(bank.mapId) === Number(mapId), label);
}

async function waitEvent(ctx, mapId, eventId, label) {
  return waitLiveBank(ctx, (bank) => Number(bank.mapId) === Number(mapId) && eventSet(bank, eventId), label);
}

async function waitInventoryHas(ctx, mapId, type, label) {
  return waitLiveBank(ctx, (bank) => Number(bank.mapId) === Number(mapId) && slotOf(bank, type) >= 0, label);
}

function inventoryTypes(bank) {
  return [...(bank.inventory ?? [])];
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

async function tapDrain(ctx, picks, mapId, eventId, prefer, label, seen) {
  const kind = await tapWorldEvent(ctx, mapId, eventId, prefer, label);
  ctx.record({ nativeStep: label, hotspotKind: kind, eventId, mapId });
  const st = await drainNative(ctx, picks, `${label}:drain`, seen);
  return { kind, st };
}

async function situDrain(ctx, picks, label, seen) {
  await pressSituKey(ctx, label);
  return drainNative(ctx, picks, `${label}:drain`, seen);
}

/** Map 3: arm the per-map situation bit with the four ordinary gadget events
 *  (C2/F4 event23, C3/F9 event24, C5/F18 event25, C13/F32 event26+80+situ),
 *  then dispatch C11/F38 with '*'. The select's row 0 runs C15/F36, which sets
 *  event 27 + item 12 and transitions to map 14 through op46[14]. */
async function playMap3GadgetChain(ctx, picks, seen, stamp, mapsSeen) {
  await waitMap(ctx, 3, 'e0:m3-entry');
  await tapDrain(ctx, picks, 3, 2, 'door', 'e0:m3-gadget-door2', seen);
  await waitEvent(ctx, 3, 23, 'e0:m3-event23');
  await tapDrain(ctx, picks, 3, 3, 'zone', 'e0:m3-gadget-zone3', seen);
  await waitEvent(ctx, 3, 24, 'e0:m3-event24');
  await tapDrain(ctx, picks, 3, 5, 'zone', 'e0:m3-gadget-zone5', seen);
  await waitEvent(ctx, 3, 25, 'e0:m3-event25');
  await tapDrain(ctx, picks, 3, 13, 'zone', 'e0:m3-gadget-object13', seen);
  const armed = await waitLiveBank(ctx, (b) => eventSet(b, 26) && situBit(b, 4), 'e0:m3-event26-situ4');
  ctx.record({ map3Armed: { events: armed.bank.events, situ: armed.bank.situ } });
  stamp('e0:m3-gadgets-armed');
  const st = await situDrain(ctx, picks, 'e0:m3-situ-select0', seen);
  await waitMap(ctx, 14, 'e0:m3-to-map14');
  const bank = await liveBankOf(ctx, 'e0:m3-map14-bank');
  assert.ok(eventSet(bank, 27), `m3->m14: event27 must be set (events ${JSON.stringify(bank.events)})`);
  const slot12 = slotOf(bank, 12);
  assert.ok(slot12 >= 0, `m3->m14: item12 must be held (inventory ${JSON.stringify(bank.inventory)})`);
  assert.ok(!eventSet(bank, 43), 'm3->m14: event43 is not set yet');
  mapsSeen.push(14);
  stamp('e0:m3-to-map14');
  return { st, bank };
}

/** Map 14: item 12 + char 2 at door event 4 runs C4/F15 (event 30); the next
 *  door event 4 runs C4/F16 op46[4] to map 4. This is the game's own item-12
 *  arm (C4 arm0), not a substituted item. */
async function playMap14Item12(ctx, picks, seen, stamp, mapsSeen) {
  let bank = await liveBankOf(ctx, 'e0:m14-entry-bank');
  assert.equal(Number(bank.mapId), 14, 'e0:m14: entry map');
  const slot12 = slotOf(bank, 12);
  assert.ok(slot12 >= 0, `e0:m14: item12 is held (inventory ${JSON.stringify(bank.inventory)})`);
  await charQuickMenuPass(ctx, slot12, 2, bank.roster, 'e0:m14-pass12-char2');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 12 && b.useDataChar === 2,
    'e0:m14-armed-12-char2');
  await tapDrain(ctx, picks, 14, 4, 'zone', 'e0:m14-door4-event30', seen);
  await waitEvent(ctx, 14, 30, 'e0:m14-event30');
  const afterUse = await liveBankOf(ctx, 'e0:m14-after-item12');
  assert.ok(slotOf(afterUse, 12) < 0, `e0:m14: item12 is consumed by F15 (inventory ${JSON.stringify(afterUse.inventory)})`);
  await tapDrain(ctx, picks, 14, 4, 'zone', 'e0:m14-door4-map4', seen);
  await waitMap(ctx, 4, 'e0:m14-to-map4');
  mapsSeen.push(4);
  stamp('e0:m14-to-map4');
}

/** Map 4: the native item/character chain from the frozen guide (15/17/16/18,
 *  events 34/35/36/37) then C2/F8 op46[6] to map 6. Slots are resolved from
 *  the live bag, never baked. */
async function playMap4Chain(ctx, picks, seen, stamp, mapsSeen) {
  await waitMap(ctx, 4, 'e0:m4-entry');
  // C3/F9 (door event 3, no item armed) is the game's own "examine the door"
  // beat: it sets event 33 AND flips the placed sprite index 0 (event 15) to
  // action 1, whose 12x6 collision is the only tappable frame. Without this
  // ordinary examine first, the event-15 sprite stays action 0 (colX -1) and
  // cannot be latched by any pointer tap.
  await tapDrain(ctx, picks, 4, 3, 'zone', 'e0:m4-door3-examine', seen);
  await waitEvent(ctx, 4, 33, 'e0:m4-event33');
  await tapDrain(ctx, picks, 4, 4, 'zone', 'e0:m4-door4', seen);
  await tapDrain(ctx, picks, 4, 12, 'zone', 'e0:m4-door12-item15', seen);
  await waitInventoryHas(ctx, 4, 15, 'e0:m4-item15');
  await tapDrain(ctx, picks, 4, 13, 'zone', 'e0:m4-event13-item17', seen);
  await waitInventoryHas(ctx, 4, 17, 'e0:m4-item17');
  await tapDrain(ctx, picks, 4, 15, 'door', 'e0:m4-door15-item16', seen);
  await waitInventoryHas(ctx, 4, 16, 'e0:m4-item16');
  let bank = await liveBankOf(ctx, 'e0:m4-before-mix');
  const s15 = slotOf(bank, 15);
  const s17 = slotOf(bank, 17);
  assert.ok(s15 >= 0 && s17 >= 0, `e0:m4: 15+17 held (inventory ${JSON.stringify(bank.inventory)})`);
  await mixQuickMenu(ctx, s15, s17, 'e0:m4-mix15+17');
  await waitLiveBank(ctx, (b) => slotOf(b, 18) >= 0 && slotOf(b, 15) < 0 && slotOf(b, 17) < 0,
    'e0:m4-mixed18');
  bank = await liveBankOf(ctx, 'e0:m4-before-pass18');
  const s18 = slotOf(bank, 18);
  assert.ok(s18 >= 0, `e0:m4: item18 held (inventory ${JSON.stringify(bank.inventory)})`);
  await charQuickMenuPass(ctx, s18, 2, bank.roster, 'e0:m4-pass18-char2');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 18 && b.useDataChar === 2,
    'e0:m4-armed-18-char2');
  await tapDrain(ctx, picks, 4, 8, 'zone', 'e0:m4-door8-event34', seen);
  await waitEvent(ctx, 4, 34, 'e0:m4-event34');
  const after8 = await liveBankOf(ctx, 'e0:m4-after-door8');
  assert.ok(slotOf(after8, 18) < 0, `e0:m4: item18 consumed by C8/F23 (inventory ${JSON.stringify(after8.inventory)})`);
  const s16 = slotOf(after8, 16);
  assert.ok(s16 >= 0, `e0:m4: item16 held after door8 (inventory ${JSON.stringify(after8.inventory)})`);
  await charQuickMenuPass(ctx, s16, 1, after8.roster, 'e0:m4-pass16-char1');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 16 && b.useDataChar === 1,
    'e0:m4-armed-16-char1');
  await tapDrain(ctx, picks, 4, 3, 'zone', 'e0:m4-door3-event35', seen);
  await waitEvent(ctx, 4, 35, 'e0:m4-event35');
  await tapDrain(ctx, picks, 4, 2, 'door', 'e0:m4-door2-event36', seen);
  await waitEvent(ctx, 4, 36, 'e0:m4-event36');
  await tapDrain(ctx, picks, 4, 15, 'door', 'e0:m4-door15-event37', seen);
  await waitEvent(ctx, 4, 37, 'e0:m4-event37');
  await waitInventoryHas(ctx, 4, 16, 'e0:m4-item16-again');
  await tapDrain(ctx, picks, 4, 2, 'door', 'e0:m4-door2-map6', seen);
  await waitMap(ctx, 6, 'e0:m4-to-map6');
  mapsSeen.push(6);
  stamp('e0:m4-to-map6');
}

/** Map 6: the frozen route's loader enter:5 is replaced by the game's own
 *  door-3 conditional chain. All items/slots and the '*' gate are native. */
async function playMap6NoLoader(ctx, picks, seen, stamp, mapsSeen) {
  await waitEvent(ctx, 6, 38, 'e0:m6-entry-event38');
  await tapDrain(ctx, picks, 6, 2, 'door', 'e0:m6-door2-event39', seen);
  await waitEvent(ctx, 6, 39, 'e0:m6-event39');
  await tapDrain(ctx, picks, 6, 6, 'zone', 'e0:m6-event6-item19', seen);
  await waitInventoryHas(ctx, 6, 19, 'e0:m6-item19');
  let bank = await liveBankOf(ctx, 'e0:m6-before-pass19');
  let slot19 = slotOf(bank, 19);
  assert.ok(slot19 >= 0, `e0:m6: item19 held (inventory ${JSON.stringify(bank.inventory)})`);
  await charQuickMenuPass(ctx, slot19, 5, bank.roster, 'e0:m6-pass19-char5');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 19 && b.useDataChar === 5,
    'e0:m6-armed-19-char5');
  await tapDrain(ctx, picks, 6, 7, 'zone', 'e0:m6-event7-event40', seen);
  await waitEvent(ctx, 6, 40, 'e0:m6-event40');
  await tapDrain(ctx, picks, 6, 10, 'zone', 'e0:m6-event10-item20', seen);
  await waitInventoryHas(ctx, 6, 20, 'e0:m6-item20');
  bank = await liveBankOf(ctx, 'e0:m6-before-arm20');
  let slot20 = slotOf(bank, 20);
  assert.ok(slot20 >= 0, `e0:m6: item20 held (inventory ${JSON.stringify(bank.inventory)})`);
  await armQuickMenuSlot(ctx, slot20, 'e0:m6-arm20');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 20, 'e0:m6-armed-20');
  await tapDrain(ctx, picks, 6, 8, 'zone', 'e0:m6-event8-situ5', seen);
  await waitLiveBank(ctx, (b) => situBit(b, 5), 'e0:m6-situ5');
  await situDrain(ctx, picks, 'e0:m6-situ-key', seen);
  await waitEvent(ctx, 6, 41, 'e0:m6-event41');
  bank = await liveBankOf(ctx, 'e0:m6-before-pass20');
  slot20 = slotOf(bank, 20);
  assert.ok(slot20 >= 0, `e0:m6: item20 still held (inventory ${JSON.stringify(bank.inventory)})`);
  await charQuickMenuPass(ctx, slot20, 5, bank.roster, 'e0:m6-pass20-char5');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 20 && b.useDataChar === 5,
    'e0:m6-armed-20-char5');
  await tapDrain(ctx, picks, 6, 7, 'zone', 'e0:m6-event7-item19', seen);
  await waitInventoryHas(ctx, 6, 19, 'e0:m6-item19-again');
  bank = await liveBankOf(ctx, 'e0:m6-before-mix19+20');
  slot19 = slotOf(bank, 19);
  slot20 = slotOf(bank, 20);
  assert.ok(slot19 >= 0 && slot20 >= 0, `e0:m6: 19+20 held (inventory ${JSON.stringify(bank.inventory)})`);
  await mixQuickMenu(ctx, slot19, slot20, 'e0:m6-mix19+20');
  await waitLiveBank(ctx, (b) => slotOf(b, 21) >= 0 && slotOf(b, 19) < 0 && slotOf(b, 20) < 0,
    'e0:m6-mixed21');
  bank = await liveBankOf(ctx, 'e0:m6-before-pass21');
  const slot21 = slotOf(bank, 21);
  assert.ok(slot21 >= 0, `e0:m6: item21 held (inventory ${JSON.stringify(bank.inventory)})`);
  await charQuickMenuPass(ctx, slot21, 7, bank.roster, 'e0:m6-pass21-char7');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 21 && b.useDataChar === 7,
    'e0:m6-armed-21-char7');
  await tapDrain(ctx, picks, 6, 8, 'zone', 'e0:m6-event8-item22', seen);
  await waitInventoryHas(ctx, 6, 22, 'e0:m6-item22');
  bank = await liveBankOf(ctx, 'e0:m6-before-arm22');
  const slot22 = slotOf(bank, 22);
  assert.ok(slot22 >= 0, `e0:m6: item22 held (inventory ${JSON.stringify(bank.inventory)})`);
  await armQuickMenuSlot(ctx, slot22, 'e0:m6-arm22');
  await waitLiveBank(ctx, (b) => b.cursorType === 1 && b.useData?.[0] === 22, 'e0:m6-armed-22');
  await tapDrain(ctx, picks, 6, 3, 'door', 'e0:m6-door3-event43', seen);
  await waitEvent(ctx, 6, 43, 'e0:m6-event43');
  const afterF10 = await liveBankOf(ctx, 'e0:m6-after-f10');
  assert.ok(slotOf(afterF10, 22) < 0, `e0:m6: item22 consumed by C3/F10 (inventory ${JSON.stringify(afterF10.inventory)})`);
  await tapDrain(ctx, picks, 6, 3, 'door', 'e0:m6-door3-map5', seen);
  await waitMap(ctx, 5, 'e0:m6-to-map5');
  mapsSeen.push(5);
  stamp('e0:m6-to-map5');
}

/** Map 5: the entry F0 sets event 70; zone event 8 starts the native Digi
 *  slot-2 door-lock minigame. drainNative plays the module's static answer
 *  [9,6,1] with real keypad input; success writes event 53 and the origin
 *  reload runs C0 arm3 (event70+53) -> F3 op15[0] -> native gameover 0. */
async function playMap5DoorLock(ctx, picks, seen, stamp, mapsSeen) {
  await waitMap(ctx, 5, 'e0:m5-entry');
  await waitEvent(ctx, 5, 70, 'e0:m5-event70');
  await tapDrain(ctx, picks, 5, 8, 'zone', 'e0:m5-zone8-doorlock', seen);
  const term = await poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, 'e0:m5-gameover');
    return st.state === 'gameover' && st.gameOverId === '0'
      ? { ok: true, value: st } : { ok: false, detail: `${st.state}/${st.gameOverId}` };
  }, { timeoutMs: 40_000, intervalMs: 100, describe: 'e0:m5 native gameover 0' });
  stamp('e0:m5-gameover-0');
  return term;
}

export async function runFreshRoP2Ending0Canvas(ctx) {
  const { page } = ctx;
  const t0 = Date.now();
  const trace = [];
  const stamp = (step) => {
    const rec = { step, t: Date.now() };
    trace.push(rec);
    ctx.record({ traceStep: step, t: rec.t });
  };

  const loaders = ROUTE.steps.filter((s) => actionOf(s).kind === 'enter');
  assert.equal(loaders.length, 0, `ending-0 canvas route must have zero loader enters (got ${loaders.length})`);
  ctx.record({ ending0Route: { guide: ROUTE.sourceGuide, earlySteps: ROUTE.steps.length, loaders: 0 } });

  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  const before = await readState(page);
  let beforeEnv = null;
  if (before.storedRaw !== null) {
    beforeEnv = JSON.parse(before.storedRaw);
    assert.ok(Array.isArray(beforeEnv.endings), `${ROP2_PROFILE_KEY} start snapshot has an endings bank`);
    assert.equal(beforeEnv.endings[ENDING_BYTE] & ENDING_MASK, 0,
      `ending 0 bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
    // A fresh start bank must be all-zero, never a preloaded unlock.
    beforeEnv.endings.forEach((b, i) => {
      assert.equal(b, 0, `fresh start bank byte ${i} is zero (bank ${JSON.stringify(beforeEnv.endings)})`);
    });
  }
  ctx.record({ ending0ProfileBefore: before.storedRaw });
  stamp(`ending${ENDING}-canvas-title-no-inspect`);

  const played = await rop2TouchNewGame(ctx, {
    tap: (x, y, l) => clickRoP2Logical(ctx, x, y, l),
  });
  assert.equal(played.opening?.dialogues, 49, 'the production opening played 49 textboxes');
  assert.equal(played.opening?.selects, 1, 'the production opening answered its op65 select by canvas tap');
  assert.equal(played.opening?.popups, 3, 'the production opening dismissed 3 popups by canvas tap');
  assert.equal(played.map, '0', 'new game ends the played opening at scene 0');
  stamp(`ending${ENDING}-canvas-newgame-opened-map0`);
  ctx.record({ case: 'fresh-chain-rop2-ending0-canvas', route: 'ending-0', steps: ROUTE.steps.length });

  const picks = [...(ROUTE.picks ?? [])];
  // The opening's single select was already answered by the played new game
  // (row 0); the frozen picks[0] belongs to it.
  if (picks[0] === 0) picks.shift();
  const mapsSeen = [0];
  const seen = { lastDialogue: '' };
  let st = await waitIdle(ctx, 'ending0-canvas:start');

  for (let i = 1; i < ROUTE.steps.length; i += 1) {
    const step = ROUTE.steps[i];
    const a = actionOf(step);
    const label = `ending0-canvas:step${step.n}:${a.kind}`;
    const cur = await readState(page);
    assertClean(cur, label);
    assert.equal(Number(cur.map), step.beforeMap, `${label}: starts in scene ${step.beforeMap} (got ${cur.map})`);

    if (a.kind === 'door' || a.kind === 'dispatch') {
      const scene = roP2WorldScene(step.beforeMap);
      const candidates = hotspotCandidates(scene, a.value, a.kind === 'door' ? 'door' : 'zone');
      if (candidates.length === 0 && a.kind === 'dispatch' && a.value === 11) {
        // C11 is the native SITUATION event (idle '*' / badge), not a world
        // hotspot: the host dispatches it outside the script opcodes.
        await pressSituKey(ctx, label);
        ctx.record({ nativeStep: label, situEvent: 11 });
        stamp(`${label}:situ-key-11`);
      } else {
        const kind = await tapWorldEvent(ctx, step.beforeMap, a.value, a.kind === 'door' ? 'door' : 'zone', label);
        ctx.record({ nativeStep: label, hotspotKind: kind, eventId: a.value, trigger: a.trigger ?? 2 });
        stamp(`${label}:tap-${kind}-${a.value}`);
      }
    } else if (a.kind === 'edge') {
      assert.equal(a.value, 2, `${label}: ending-0 edge is DOWN (moveEdge 2)`);
      const edge = await tapEdgeBandMouse(ctx, label);
      ctx.record({ nativeStep: label, edgeDir: 1, edge: a.value, eventId: edge.tap?.eventId, dispatch: edge.nav?.dispatch });
      stamp(`${label}:edge-down`);
    } else if (a.kind === 'use') {
      // The model's selectUseSlot is the native QuickMenu item confirm
      // (QuickMenu_InvenKey changeItem -> cursor type 1 + _useData).
      await armQuickMenuSlot(ctx, a.value, label);
      stamp(`${label}:use-slot-${a.value}`);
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
      // The model's charMenuSelect tail is the native QuickMenu PASS (이동):
      // pick the currently-armed item slot + the requested enabled character,
      // which runs changeItem + GameData_setUseChar and closes.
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
      assertLiveBank(step, after.liveBank, label);
    }
    mapsSeen.push(step.bank.mapId);
    if (step.bank.wait === 'gameover' || st.state === 'gameover') {
      stamp(`${label}:gameover`);
      break;
    }
  }

  // ---- native corrections after the frozen early steps (all in-engine) ----
  await playMap3GadgetChain(ctx, picks, seen, stamp, mapsSeen);
  await playMap14Item12(ctx, picks, seen, stamp, mapsSeen);
  await playMap4Chain(ctx, picks, seen, stamp, mapsSeen);
  await playMap6NoLoader(ctx, picks, seen, stamp, mapsSeen);
  const term = await playMap5DoorLock(ctx, picks, seen, stamp, mapsSeen);

  assert.equal(term.gameOver, 'active', 'native gameover surface is active (never acknowledged)');
  const expectedLine = roP2SceneString(5, 45);
  assert.ok(expectedLine && expectedLine.includes('피보라'),
    `scenario scene 5 string 45 is the terminal sighting (${JSON.stringify(expectedLine)})`);
  assert.ok(seen.lastDialogue && (seen.lastDialogue.includes('피보라') || seen.lastDialogue.includes(ENDING_TITLE)
    || seen.lastDialogue.includes('혼란스러운')),
  `the last played dialogue is the terminal sighting (${JSON.stringify(seen.lastDialogue)})`);
  stamp(`ending${ENDING}-canvas-terminal-0`);

  // QuikSave's state-3 presentation persists the ending bank a few native
  // frames AFTER the gameover surface mounts. Poll for the exact fresh byte;
  // the other three bank bytes must remain zero from the fresh start.
  const persistedEnv = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending0-canvas:terminal-persist');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    return env && Array.isArray(env.endings)
      && env.endings[ENDING_BYTE] === ENDING_MASK
      && env.endings.every((b, i) => i === ENDING_BYTE || b === 0)
      ? { ok: true, value: env } : { ok: false, detail: v.storedRaw };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending0-canvas: ending-0 fresh bank persist' });
  ctx.record({ ending0PersistedBank: persistedEnv.endings });

  // Publish the observed terminal line into the existing #inspector sink so
  // the runner's DOM observation contains the native readback. This is an
  // observation mirror only; no game state or input is touched.
  await page.evaluate((line) => {
    const root = document.querySelector('#inspector');
    if (!root) return;
    let pre = root.querySelector('pre[data-native-canvas-terminal]');
    if (!pre) {
      pre = document.createElement('pre');
      pre.setAttribute('data-native-canvas-terminal', '1');
      root.append(pre);
    }
    pre.textContent = `native-canvas-terminal\n${line}\nstatus: gameover 0`;
    root.hidden = false;
  }, seen.lastDialogue);

  await checkpointShot(ctx, 'rop2-ending0-native-terminal');

  const raw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const env = JSON.parse(raw ?? 'null');
  assert.ok(env && Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, 'roomofprey2-profile-v1', 'pack-2 profile envelope');
  assert.equal(env.endings[ENDING_BYTE], ENDING_MASK,
    'ending 0 bit (byte 0 mask 1) is newly set; other fresh bank bytes stay 0');
  assert.ok(env.endings[ENDING_BYTE] & ENDING_MASK, 'ending 0 bit present after terminal');

  const totalMs = Date.now() - t0;
  const profileBefore = before.storedRaw;
  const profileAfter = raw;
  ctx.record({
    case: 'fresh-chain-rop2-ending0-canvas',
    terminalKind: 'gameover',
    terminalId: ENDING,
    terminalLine: seen.lastDialogue,
    terminalDestination: term.gameOverDestination,
    mapsSeen,
    inputLayer: 'canvas-input',
    nativeStart: true,
    profileBefore,
    profileAfter,
    ending0Route: 'native corrections: map3 gadget/situ->map14, map4 item chain, map6 door3 conditional chain, map5 Digi slot2 door-lock; zero loader enters',
  });

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [ENDING],
      inputLayer: 'canvas-input',
      features: ['rop2', 'game2', 'ending-conversion', 'rop2-ending0', 'native-canvas'],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'gameover', line: seen.lastDialogue, gameoverId: ENDING, destination: term.gameOverDestination },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: ROUTE.steps.length - 1, totalMs },
    endingEvidence: [{
      ending: ENDING,
      newgame: {
        action: 'fresh game-2 production launch without inspect, real 새 게임 canvas taps, then the ending-0 guide played through ordinary canvas pointer/keyboard input: early steps, map3 gadget situation select, map14 item12/char2 door, map4 native item/char chain, map6 door3 conditional chain (item19/20/21/22 + situation key, no loader), and the map5 Digi slot-2 door-lock minigame to native gameover 0',
        trace,
      },
      terminal: { readback: seen.lastDialogue, boundary: 'gameover-ending0' },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: `endings.${ENDING_BYTE}`,
        bitMask: ENDING_MASK,
        // `before` is intentionally omitted: the runner's storageBefore snapshot
        // is the start-byte authority and a fresh launch may have no profile key
        // before boot. The driver still asserts the fresh start bank is zero.
        after: env.endings[ENDING_BYTE],
      },
    }],
  };
}
