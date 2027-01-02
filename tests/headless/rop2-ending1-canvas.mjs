/** Fresh RoP2 ending-1 NATIVE CANVAS playthrough (SCENARIOS owner, browser-live).
 *
 *  CURRENT STATE: PASS at attempt-38. The scene-3 C11/F38 barrier is resolved
 *  from the corpus: C11 is the idle '*' situation event, gated on _isSituOn.
 *  The corrected route first examines the three other scene-3 objects
 *  (C2/F4, C3/F9, C5/F18), then the duct (C13/F32) sets event 26 + event 80 +
 *  situSwitch[4,1], and the ordinary '*' key dispatches C11/F38. See
 *  native-ending-01-barrier.md and the corrected route data (76 steps, zero
 *  loader enters).
 *
 *  This is the first Pack-2 ending driver that plays the frozen VERIFIED-MODEL
 *  route entirely through ordinary production inputs on the real canvas:
 *  - no `?inspect=1` (details.nativeStart=true),
 *  - no `#rop2-*` console gameplay verbs,
 *  - no loader-frame scene entry (the ending-1 route has ZERO `enter` steps),
 *  - no storage/VM/profile seeding, no fast plan, no clock acceleration.
 *
 *  Every world step is a real pointer tap on the production canvas resolved
 *  from the staged scenario (`roP2WorldScene` + `tapRoP2HotspotMouse`); item
 *  use / combine / disassemble / character transfer are real clicks through
 *  the native raster menu (`slotAt`/`popupRowAt`/`charRowAt` hit tests).
 *  The route is `.analysis/rop2/routes/ending-1.json` (76 model steps, zero
 *  loader enters, terminal scene 8 F15 op15[1]).
 *
 *  The runner's own before/after storage fingerprints and terminal DOM
 *  observation remain the acceptance evidence; this driver only publishes the
 *  native terminal sighting into the existing #inspector observation sink
 *  (the same text source the console driver uses, never a gameplay verb).
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot } from './helpers.mjs';
import {
  rop2Game2State, rop2TouchNewGame, rop2GotoNormalTitle,
} from './rop2-host-play.mjs';
import {
  clickRoP2Logical, openRoP2ItemMenuMouse,
  roP2ItemSlotPoint, roP2ItemPopupRowPoint, tapRoP2HotspotMouse,
} from './rop2-surface-menu.mjs';
import {
  roP2WorldScene, readRoP2WorldNav, roP2WorldCamera, roP2WorldTapPoint,
  roP2WaitOkIdle, roP2WaitOkDispatch, roP2LastOkSeq,
} from './rop2-world-tap.mjs';
import { charRowAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import { roP2SceneString } from './rop2-surface-menu.mjs';
import { ROP2_PROFILE_KEY } from './rop2-ending-driver.mjs';
import { ROP2_ENDING1_CANVAS_ROUTE } from './rop2-ending1-canvas-data.mjs';

const ROUTE = ROP2_ENDING1_CANVAS_ROUTE;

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
      select: d.rop2Select ?? null,
      selectSel: d.rop2SelectSel ?? null,
      selectOp: d.rop2SelectOp ?? null,
      menu: d.rop2Menu ?? null,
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
 *  The select surface is the production op65 box; ArrowUp/Down drive the same
 *  cursor the OK key does, Enter commits (EventMgr_checkTouchSelect). */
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

/** Advance the player-owned waits with real input, consuming the route's
 *  numeric picks FIFO on native selects and remembering the last dialogue
 *  line (the op15 terminal sighting is the last script text drawn). */
async function drainNative(ctx, picks, label, seen = {}) {
  const { page } = ctx;
  // The whole map-6 arrival conversation is a long chain of boxes (70+ on the
  // door-2 -> map-6 transition alone). Every ordinary OK while a box types is
  // a native 'reveal' swallow and the next OK pages/closes, so the drain must
  // keep feeding the drawn box; only a hard no-visible-progress guard stops a
  // genuinely stuck owner. The old 220-iteration cap (plus an 800 ms settle
  // skip for every incomplete box) exhausted the budget inside that one
  // conversation even though the box was still advancing.
  let stall = 0;
  let lastSig = '';
  for (let i = 0; i < 1500; i += 1) {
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
      // Visible progress only; the click label/softkey always changes, so it
      // must not mask a stuck box.
      const sig = `${st.state}|${st.map}|${st.dialogueText}|${st.dialogueRevealState}`;
      if (sig === lastSig) stall += 1;
      else { stall = 0; lastSig = sig; }
      if (stall > 80) {
        ctx.record({ dialogueStall: label, stall, reveal: st.dialogueRevealState, text: st.dialogueText });
        throw new Error(`${label}: dialogue made no visible progress for ${stall} OK taps (state=${st.state} reveal=${st.dialogueRevealState} text=${JSON.stringify(st.dialogueText)})`);
      }
      await clickRoP2Logical(ctx, 120, 200, `${label}:advance-${i}`);
      await page.waitForTimeout(140);
      continue;
    }
    if (st.state === 'wait:minigame') throw new Error(`${label}: unexpected minigame wait`);
    await page.waitForTimeout(140);
  }
  const last = await readState(page);
  throw new Error(`${label}: drain input budget exhausted (state=${last.state} reveal=${last.dialogueRevealState} text=${JSON.stringify(last.dialogueText)})`);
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
        // A placed event sprite whose action-0 collision is empty can become
        // hittable after a scripted motion; probe its placed anchor with the
        // native cursor rect reach (17x16 around the anchor) rather than
        // dropping the only sprite carrying this event id.
        out.push({
          kind,
          h: { ...h, x: h.x - 8, y: h.y - 8, w: 16, h: 16, probe: 'placed-anchor' },
        });
      }
    }
  }
  return out;
}

/** One real canvas tap on a hotspot rect, with the same published-tap and
 *  OK-dispatch assertions as the shared helper. The rect may be a synthetic
 *  placed-sprite probe (see hotspotCandidates). */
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
      // the EVENT id stays the same (scene 4 event 3: the switch sprite is
      // action 1 at the second visit, then F10 sets it back to action 0).
      // The event id is the authoritative dispatch target; the hotspot kind
      // is recorded from the app's verdict, not forced to the candidate list.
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
 *  The app's world pipeline resolves it to {type:'edge', dir 1, edge 2,
 *  event 1, trigger 255}; the OK motion then runs EventMgr_onMsgMoveEdge ->
 *  checkAndDoEvent(255, 1). This mirrors roP2TapEdgeBand without requiring a
 *  hasTouch browser context: the whole route stays on ordinary mouse input. */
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
 *  _isSituOn and dispatches the entry-trigger condition chunk 11
 *  (rop2IdleSituEvent -> checkAndDoEvent(-1, 11)). This is the host-side
 *  situation dispatch outside the script opcodes. */
async function pressSituKey(ctx, label) {
  const before = await readState(ctx.page);
  const beforeBank = JSON.parse(before.liveBank);
  // The native gate is the current map's _switchEachMapSitu bit. op77
  // 'situSwitch[id,1]' writes BOTH _switchSitu bit id and that per-map bit
  // (GameData_setSwitchSitu @0x41b8c tails GameData_setEachSituSwitch
  // @0x41adc), so the global situ bank must be non-empty before '*'. Scene 3
  // specifically arms id 4 (F32), the prerequisite the old frozen route
  // missed; other scenes use their own op77 id.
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

/** Close the native menu with the native CANCEL key (Escape -> -16). The
 *  committed helper's overview cancel-band tap is a no-op in the overview
 *  owner (`touchOverviewStrip` only routes strip tabs), so the key is the
 *  honest native exit from both leaf and overview states. */
async function closeMenuNative(ctx, label) {
  for (let i = 0; i < 5; i += 1) {
    const st = await readState(ctx.page);
    if (st.menu === 'closed') return st;
    await ctx.page.keyboard.press('Escape');
    await ctx.page.waitForTimeout(220);
  }
  const st = await readState(ctx.page);
  assert.equal(st.menu, 'closed', `${label}: native menu closed by CANCEL`);
  return st;
}

function parseQuickMenu(st) {
  try { return JSON.parse(st.quickMenu ?? 'null'); } catch { return null; }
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

/** Native QuickMenu item arm: idle key '3' (GameFrame_KeyProc 0x44fbc ->
 *  QuickMenu_OnMsgOpen @0x7090c), DOWN to the inventory leaf, LEFT/RIGHT to the
 *  bag slot, OK => QuickMenu_InvenKey changeItem (cursor type 1 + _useData). */
async function armQuickMenuSlot(ctx, slot, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  const opened = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const qm = parseQuickMenu(st);
    return qm?.open === true ? { ok: true, value: { st, qm } } : { ok: false, detail: `qm ${st.quickMenu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu open` });
  // The native open lands on the main command leaf (0) or the inventory leaf
  // (1) depending on the last quick-menu state; both are production states.
  if (opened.qm.state === 0) {
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const st = await readState(page);
      assertClean(st, label);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: { st, qm } } : { ok: false, detail: `qm ${st.quickMenu}` };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu inventory leaf` });
  } else {
    assert.equal(opened.qm.state, 1, `${label}: QuickMenu open state is main or inventory (got ${opened.qm.state})`);
  }
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 20) throw new Error(`${label}: QuickMenu cursor ${cursor} never reached slot ${slot}`);
    await page.keyboard.press(cursor < slot ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    assert.ok(qm?.open === true, `${label}: QuickMenu still open while moving`);
    cursor = Number(qm.cursor ?? 0);
  }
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

/** Native QuickMenu merge (`mix`): open key '3', UP to the command leaf,
 *  command 1 = 조합 (the default), OK -> merge state, LEFT/RIGHT the partner
 *  slot, OK -> processItemMerge, then OK the notified result/close. This is
 *  the model's own QuickMenu merge path, not the out-of-game ItemPop row. */
async function mixQuickMenu(ctx, slotA, slotB, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu inventory` });
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slotA) {
    if (guard++ > 20) throw new Error(`${label}: merge cursor ${cursor} never reached held slot ${slotA}`);
    await page.keyboard.press(cursor < slotA ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    cursor = Number(qm.cursor ?? 0);
  }
  await page.keyboard.press('ArrowUp'); // inventory -> main command leaf
  const main = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 0 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu command leaf` });
  // Command 1 is 조합; LEFT/RIGHT move cmdSel (2 entries without a roster).
  let sel = Number(main.cmdSel ?? 0);
  guard = 0;
  while (sel !== 1) {
    if (guard++ > 6) throw new Error(`${label}: command cursor ${sel} never reached 조합`);
    await page.keyboard.press(sel < 1 ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    sel = Number(parseQuickMenu(await readState(page))?.cmdSel ?? 0);
  }
  await page.keyboard.press('Enter');
  const merge = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 2 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 9_000, intervalMs: 80, describe: `${label}: QuickMenu merge leaf` });
  let partner = Number(merge.partner ?? 0);
  guard = 0;
  while (partner !== slotB) {
    if (guard++ > 20) throw new Error(`${label}: merge partner ${partner} never reached slot ${slotB}`);
    await page.keyboard.press(partner < slotB ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    partner = Number(parseQuickMenu(await readState(page))?.partner ?? 0);
  }
  const beforeBag = JSON.stringify(parseQuickMenu(await readState(page))?.bag ?? []);
  await page.keyboard.press('Enter');
  const merged = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    if (!q?.open) return { ok: false, detail: 'closed without result' };
    return JSON.stringify(q.bag) !== beforeBag ? { ok: true, value: q } : { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
  }, { timeoutMs: 10_000, intervalMs: 90, describe: `${label}: QuickMenu merge result` });
  // ItemPop_processItemMerge sets notifyItem(result0) and st.mixedItem=result1;
  // the first OK's EventMgr_checkGetItemList consumes mixedItem into a SECOND
  // notice and returns WITHOUT closing. Recipe 3 (13+19 -> 25,13) therefore
  // needs two OKs, while single-result recipes close on the first. Ack every
  // armed notice instead of assuming one.
  await ackQuickMenuNotices(ctx, label);
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu merge closed` });
  return readState(page);
}

/** Native QuickMenu PASS (`charMenu`): the in-game 이동 command picks the
 *  item slot + enabled character row and runs changeItem + setUseChar, the
 *  exact tail the model's charMenuSelect mirrors. */
async function charQuickMenuPass(ctx, slot, charId, roster, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu inventory` });
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 20) throw new Error(`${label}: pass cursor ${cursor} never reached item slot ${slot}`);
    await page.keyboard.press(cursor < slot ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    cursor = Number(qm.cursor ?? 0);
  }
  await page.keyboard.press('ArrowUp');
  const main = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 0 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu command leaf` });
  let sel = Number(main.cmdSel ?? 0);
  guard = 0;
  while (sel !== 2) {
    if (guard++ > 6) throw new Error(`${label}: command cursor ${sel} never reached 이동`);
    await page.keyboard.press(sel < 2 ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    sel = Number(parseQuickMenu(await readState(page))?.cmdSel ?? 0);
  }
  await page.keyboard.press('Enter');
  const pass = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 3 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 9_000, intervalMs: 80, describe: `${label}: QuickMenu pass leaf` });
  const row = roster.indexOf(charId);
  assert.ok(row >= 0, `${label}: char ${charId} is in the enabled roster [${roster.join(',')}]`);
  let charRow = Number(pass.partner ?? 0);
  guard = 0;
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

/** Native QuickMenu disassemble (`disasm`): open key '3', inventory cursor
 *  on the slot, UP to the command leaf, command 0 = 분해, OK, then OK the
 *  result notice/close. Mirrors QuickMenu_processItemDisAsm/mergeDisasmSuc. */
async function disasmQuickMenu(ctx, slot, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu inventory` });
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 20) throw new Error(`${label}: disasm cursor ${cursor} never reached slot ${slot}`);
    await page.keyboard.press(cursor < slot ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    cursor = Number(qm.cursor ?? 0);
  }
  await page.keyboard.press('ArrowUp');
  const main = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    return q?.open === true && q.state === 0 ? { ok: true, value: q } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu command leaf` });
  let sel = Number(main.cmdSel ?? 0);
  guard = 0;
  while (sel !== 0) {
    if (guard++ > 6) throw new Error(`${label}: command cursor ${sel} never reached 분해`);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(90);
    sel = Number(parseQuickMenu(await readState(page))?.cmdSel ?? 0);
  }
  const beforeBag = JSON.stringify(parseQuickMenu(await readState(page))?.bag ?? []);
  await page.keyboard.press('Enter');
  const done = await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    if (!q?.open) return { ok: false, detail: 'closed without result' };
    if (q.state === 5) return { ok: false, detail: 'QuickMenu disasm error state' };
    return JSON.stringify(q.bag) !== beforeBag ? { ok: true, value: q } : { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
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

/** Native ItemPop row tap helper: the first tap selects a non-default row
 *  (or confirms the default row 0); if the popup is still open, a second tap
 *  confirms. A blind two-tap would land the second tap on the world after a
 *  default-row confirm closed the menu, clearing the armed item cursor. */
async function tapItemPopupRow(ctx, row, label) {
  const p = roP2ItemPopupRowPoint(row);
  await clickRoP2Logical(ctx, p.x, p.y, `${label}:row-a`);
  await ctx.page.waitForTimeout(200);
  const closed = await poll(ctx.page, async () => {
    const v = await readState(ctx.page);
    return v.menu === 'closed' ? { ok: true, value: v } : { ok: false, detail: v.menu };
  }, { timeoutMs: 1500, intervalMs: 80, describe: `${label}: row ${row} one-tap close` }).catch(() => null);
  if (closed) return closed;
  // The first tap only moved the popup cursor onto a non-default row; the
  // second tap confirms (the ItemPop two-tap rule).
  await clickRoP2Logical(ctx, p.x, p.y, `${label}:row-b`);
  await ctx.page.waitForTimeout(260);
  return readState(ctx.page);
}

async function combineSlotsNative(ctx, slotA, slotB, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const a = roP2ItemSlotPoint(slotA);
  const b = roP2ItemSlotPoint(slotB);
  await clickRoP2Logical(ctx, a.x, a.y, `${label}:slotA-a`);
  await ctx.page.waitForTimeout(220);
  await clickRoP2Logical(ctx, a.x, a.y, `${label}:slotA-b`);
  await poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 70, describe: `${label}: ItemPop open` });
  await tapItemPopupRow(ctx, 1, `${label}:combine`);
  await clickRoP2Logical(ctx, b.x, b.y, `${label}:slotB-a`);
  await ctx.page.waitForTimeout(220);
  await clickRoP2Logical(ctx, b.x, b.y, `${label}:slotB-b`);
  await ctx.page.waitForTimeout(260);
  const st = await readState(ctx.page);
  assertClean(st, label);
  await closeMenuNative(ctx, label);
  return drainNative(ctx, [], `${label}:drain`);
}

async function disassembleSlotNative(ctx, slot, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const s = roP2ItemSlotPoint(slot);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-a`);
  await ctx.page.waitForTimeout(220);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-b`);
  await poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 70, describe: `${label}: ItemPop open` });
  await tapItemPopupRow(ctx, 2, `${label}:disasm`);
  const st = await readState(ctx.page);
  assertClean(st, label);
  await closeMenuNative(ctx, label);
  return drainNative(ctx, [], `${label}:drain`);
}

function parseMenuPaint(st) {
  try { return JSON.parse(st.menuPaint ?? 'null'); } catch { return null; }
}

/** Native transfer-to-character (ItemPop row 3 -> CharSelMenu picker). This
 *  is the production input that runs the same GameData_setUseChar tail the
 *  model's charMenuSelect verb mirrors; the ItemPop transfer path re-arms the
 *  use cursor before the pick, so the following world use sees the actor. */
async function transferCharNative(ctx, slot, charId, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const s = roP2ItemSlotPoint(slot);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-a`);
  await ctx.page.waitForTimeout(220);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-b`);
  await poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 70, describe: `${label}: ItemPop open` });
  await tapItemPopupRow(ctx, 3, `${label}:transfer`);
  // The picker is the native character list; its roster is published in the
  // menu paint snapshot (state.charRoster) once transferMode is active.
  const opened = await poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    const paint = parseMenuPaint(st);
    if (st.menu === 'open' && paint?.transferMode === true && Array.isArray(paint.charRoster)) {
      return { ok: true, value: { st, paint } };
    }
    return { ok: false, detail: `menu=${st.menu} transfer=${paint?.transferMode}` };
  }, { timeoutMs: 12_000, intervalMs: 100, describe: `${label}: native character transfer picker` });
  const roster = opened.paint.charRoster;
  const row = roster.indexOf(charId);
  assert.ok(row >= 0, `${label}: character ${charId} is in the live transfer roster [${roster.join(',')}]`);
  // Scan the committed charRowAt hit test for the target row (pills are at
  // 150 + 19i; the helper is the native hit test, not a baked coordinate).
  let point = null;
  const rows = Math.min(roster.length, 9);
  for (let y = 150; y <= 150 + 19 * (rows - 1) + 15 && point === null; y += 1) {
    for (let x = 40; x <= 200; x += 1) {
      if (charRowAt(x, y, rows, -1) === row) { point = { x, y }; break; }
    }
  }
  assert.ok(point, `${label}: transfer row ${row} is reachable through charRowAt`);
  await clickRoP2Logical(ctx, point.x, point.y, `${label}:row-a`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, point.x, point.y, `${label}:row-b`);
  await poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: transfer confirmed, menu closed` });
  return drainNative(ctx, [], `${label}:drain`);
}

/** Compare the live production bank mirror with the frozen per-step oracle.
 *  The bankView shape is the same one the console lane publishes (map/room,
 *  event/under/char/pass/listUp/keyword/select/situ banks, inventory, hero,
 *  useData actor + slot + type, roster, cursor type, clear count, profile). */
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
  if (a.mix !== undefined) return { kind: 'mix', value: a.mix };
  if (a.disasm !== undefined) return { kind: 'disasm', value: a.disasm };
  if (a.charMenu !== undefined) return { kind: 'char', value: a.charMenu };
  if (a.edge !== undefined) return { kind: 'edge', value: a.edge };
  if (a.opening === true) return { kind: 'opening' };
  if (a.enter !== undefined) return { kind: 'enter', value: a.enter };
  return { kind: 'unknown' };
}

export async function runFreshRoP2Ending1Canvas(ctx) {
  const { page } = ctx;
  const t0 = Date.now();
  const trace = [];
  const stamp = (step) => {
    const rec = { step, t: Date.now() };
    trace.push(rec);
    ctx.record({ traceStep: step, t: rec.t });
  };

  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  const before = await readState(page);
  // A fresh launch may persist the default zero bank during boot (the title
  // options save path); the proof requires the ending-1 bit to be UNSTARTED.
  if (before.storedRaw !== null) {
    const beforeEnv = JSON.parse(before.storedRaw);
    assert.ok(Array.isArray(beforeEnv.endings), `${ROP2_PROFILE_KEY} start snapshot has an endings bank`);
    assert.equal(beforeEnv.endings[0] & 2, 0, `ending 1 bit is clear at start (bank ${JSON.stringify(beforeEnv.endings)})`);
  }
  stamp('ending1-canvas-title-no-inspect');

  const played = await rop2TouchNewGame(ctx, {
    tap: (x, y, l) => clickRoP2Logical(ctx, x, y, l),
  });
  assert.equal(played.opening?.dialogues, 49, 'the production opening played 49 textboxes');
  assert.equal(played.opening?.selects, 1, 'the production opening answered its op65 select by canvas tap');
  assert.equal(played.opening?.popups, 3, 'the production opening dismissed 3 popups by canvas tap');
  assert.equal(played.map, '0', 'new game ends the played opening at scene 0');
  stamp('ending1-canvas-newgame-opened-map0');
  ctx.record({ case: 'fresh-chain-rop2-ending1-canvas', route: 'ending-1', steps: ROUTE.steps.length });

  const picks = [...(ROUTE.picks ?? [])];
  // The opening's single select was already answered by the played new game
  // (row 0); the frozen picks[0] belongs to it.
  if (picks[0] === 0) picks.shift();
  const mapsSeen = [0];
  const seen = { lastDialogue: '' };
  let st = await waitIdle(ctx, 'ending1-canvas:start');

  for (let i = 1; i < ROUTE.steps.length; i += 1) {
    const step = ROUTE.steps[i];
    const a = actionOf(step);
    const label = `ending1-canvas:step${step.n}:${a.kind}`;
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
      // The frozen model's dispatchEvent(2,1) for cond-13 map-edge events is
      // a native DOWN edge walk: setEdgeMap[1,1] + onMsgMoveEdge ->
      // checkAndDoEvent(255,1). A real tap in the down edge band is the
      // ordinary player action; moveEdge is 1-keyed (DOWN = 2).
      assert.equal(a.value, 2, `${label}: ending-1 edge is DOWN (moveEdge 2)`);
      const edge = await tapEdgeBandMouse(ctx, label);
      ctx.record({ nativeStep: label, edgeDir: 1, edge: a.value, eventId: edge.tap?.eventId, dispatch: edge.nav?.dispatch });
      stamp(`${label}:edge-down`);
    } else if (a.kind === 'use') {
      // The model's selectUseSlot is the native QuickMenu item confirm
      // (QuickMenu_InvenKey changeItem -> cursor type 1 + _useData), not the
      // out-of-game ItemPop "use" row. Real key '3' opens it from idle.
      await armQuickMenuSlot(ctx, a.value, label);
      stamp(`${label}:use-slot-${a.value}`);
    } else if (a.kind === 'mix') {
      const slots = Array.isArray(a.value) ? a.value : a.value.slots;
      assert.deepEqual(slots, [0, 1], `${label}: ending-1 native mix is the proven slot 0+1 pair`);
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
      // Scene/room come from the live bank mirror: normal play does not
      // publish dataset.rop2Room (that key is a route-console mirror).
      assertLiveBank(step, after.liveBank, label);
    }
    mapsSeen.push(step.bank.mapId);
    if (step.bank.wait === 'gameover' || st.state === 'gameover') {
      stamp(`${label}:gameover`);
      break;
    }
  }

  // Terminal: the production gameover mount must carry ending id 1 and the
  // last script line must be the scenario's own terminal text (string 48 of
  // scene 8: `{엔딩2& [무모한 탈출]` — the original text's own off-by-one).
  const term = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending1-canvas:terminal');
    return v.state === 'gameover' && v.gameOverId === '1'
      ? { ok: true, value: v } : { ok: false, detail: `${v.state}/${v.gameOverId}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: 'ending1-canvas: native gameover 1' });
  assert.equal(term.gameOver, 'active', 'native gameover surface is active (never acknowledged)');
  const expectedLine = roP2SceneString(8, 48);
  assert.ok(expectedLine && expectedLine.includes('무모한 탈출'), `scenario scene 8 string 48 names the ending (${expectedLine})`);
  assert.ok(seen.lastDialogue && seen.lastDialogue.includes('무모한 탈출'),
    `the last played dialogue is the terminal sighting (${JSON.stringify(seen.lastDialogue)})`);

  // QuikSave's state-3 presentation persists the ending bank a few native
  // frames AFTER the gameover surface mounts (SysMenu_ProcessSave @0x46560,
  // saveStep 2 -> 1). Reading localStorage on the mount frame is too early;
  // wait for the real write event, then keep the terminal assertion below.
  const persistedEnv = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending1-canvas:terminal-persist');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    return env && Array.isArray(env.endings) && (env.endings[0] & 2) === 2
      ? { ok: true, value: env } : { ok: false, detail: v.storedRaw };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending1-canvas: ending-1 bank persist' });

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
    pre.textContent = `native-canvas-terminal\n${line}\nstatus: gameover 1`;
    root.hidden = false;
  }, seen.lastDialogue);

  await checkpointShot(ctx, 'rop2-ending1-native-terminal');

  const raw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const env = JSON.parse(raw ?? 'null');
  assert.ok(env && Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, 'roomofprey2-profile-v1', 'pack-2 profile envelope');
  assert.equal(env.endings[0] & 2, 2, 'ending 1 bit (byte 0 mask 2) is newly set');
  assert.ok(env.endings[0] & 2, 'ending 1 bit present after terminal');

  const totalMs = Date.now() - t0;
  ctx.record({
    case: 'fresh-chain-rop2-ending1-canvas',
    terminalKind: 'gameover',
    terminalId: 1,
    terminalLine: seen.lastDialogue,
    mapsSeen,
    inputLayer: 'canvas-input',
    nativeStart: true,
  });

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [1],
      inputLayer: 'canvas-input',
      features: ['rop2', 'game2', 'ending-conversion', 'rop2-ending1', 'native-canvas'],
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'gameover', line: seen.lastDialogue, gameoverId: 1 },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: ROUTE.steps.length - 1, totalMs },
    endingEvidence: [{
      ending: 1,
      newgame: {
        action: 'fresh game-2 production launch without inspect, real 새 게임 canvas taps, then the frozen VERIFIED-MODEL ending-1 route played step-by-step through ordinary canvas pointer/keyboard input (world hotspots, native item use/combine/disassemble, native character transfer) to the native gameover',
        trace,
      },
      terminal: { readback: seen.lastDialogue, boundary: 'gameover-ending1' },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: 'endings.0',
        bitMask: 2,
        after: env.endings[0],
      },
    }],
  };
}
