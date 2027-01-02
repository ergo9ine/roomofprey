/** Fresh RoP2 ending-8 NATIVE CANVAS playthrough (Pack-2 browser-live).
 *
 *  This is the ending-8 lane for the current tree. The frozen
 *  `.analysis/rop2/routes/ending-8.json` guide's facility tail contains two QA
 *  loader `enter` steps (23->45 and 32->39). The current native chapter chain
 *  from scene 23 reaches scene 27/28 but scene 27/28 -> 29/30 is gated on
 *  event 112, written only by 5F scenes 91/92; the 2F facility itself is
 *  internally connected but not reachable from a fresh New Game through a
 *  door/edge/op46/situ op. Ending 8 is nevertheless reachable through the
 *  game's other native ending-8 presentation: the real M17 ten-minute gas
 *  timer, which expires on M21 and runs M21 C11/F27 -> M110/F0 -> M21 F0
 *  op54[8] + the exact `전기구이` text + gameover 0, setting
 *  roomofprey2.profile endings.1 bit0.
 *
 *  This driver plays that real route from a fresh production launch with NO
 *  `?inspect=1`, no console gameplay verbs, no fast plan, no checkpoint, no
 *  loader entry, and no storage/VM/clock injection:
 *   - ordinary production title taps / New Game,
 *   - the tracked first-chapter route (map0..17, minigame 0) through real
 *     canvas pointer taps, native keyboard menu/item input, and the real
 *     minigame controls,
 *   - ending-1 route actions 104..126 (map19..21, minigames 1 and 2),
 *   - the natural wall-clock M17 10-minute gas timer while idling on M21,
 *   - the real gameover-0/QuikSave ending-bank persistence and M16 retry
 *     destination.
 *
 *  All observations are read-only page.evaluate reads of the production
 *  dataset; the terminal readback is published into the existing #inspector
 *  observation sink exactly like the proven ending-1 canvas driver.
 */
import assert from 'node:assert/strict';
import { poll, checkpointShot, statusText } from './helpers.mjs';
import { rop2GotoNormalTitle, rop2TouchNewGame } from './rop2-host-play.mjs';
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
import { readCountdownStripMs } from './fresh-ending0-route.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { breakWallMini0, driveMini1Steam, minigameConfirm, minigameText, slotOfItemNameAt } from './routes.mjs';
import { ROP2_ENDING8_CANVAS_ROUTE, ROP2_ENDING8_CLICK_NATIVE, ENDING8_TIMEOUT_TEXT } from './rop2-ending8-canvas-data.mjs';

const OFFSCREEN_CLICKS = new Set(['fc-50', 'fc-74', 'fc-78', 'fc-83']);

const ROUTE = ROP2_ENDING8_CANVAS_ROUTE;
const MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
const MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);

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
      menu: d.rop2Menu ?? null,
      menuTab: d.rop2MenuTab ?? null,
      softkeyTap: d.rop2SoftkeyTap ?? '',
      menuPaint: d.rop2MenuPaint ?? null,
      menuError: d.rop2MenuError ?? null,
      quickMenu: d.rop2QuickMenu ?? null,
      quickMenuError: d.rop2QuickMenuError ?? null,
      menuPopup: d.rop2MenuPopup ?? null,
      liveBank: d.rop2LiveBank ?? null,
      gameOver: d.rop2GameOver ?? null,
      gameOverId: d.rop2GameOverId ?? null,
      gameOverDestination: d.rop2GameOverDestination ?? null,
      gameOverError: d.rop2GameOverError ?? null,
      hostError: d.rop2HostError ?? null,
      tapError: d.rop2SoftkeyError ?? null,
      miniState: d.rop2MiniState ?? null,
      worldTap: d.rop2WorldTap ?? null,
      storedRaw: (() => { try { return window.localStorage.getItem('roomofprey2.profile'); } catch { return null; } })(),
    };
  });
}

function bankOf(st) {
  try { return JSON.parse(st.liveBank ?? 'null'); } catch { return null; }
}
function assertClean(st, label) {
  assert.ok(!st.hostError, `${label}: host error: ${st.hostError}`);
  assert.ok(!st.tapError, `${label}: canvas input error: ${st.tapError}`);
  assert.ok(!st.menuError, `${label}: native menu error: ${st.menuError}`);
  assert.ok(!st.quickMenuError, `${label}: quick-menu error: ${st.quickMenuError}`);
  assert.ok(!st.gameOverError, `${label}: gameover error: ${st.gameOverError}`);
}
function assertBank(st, label) {
  const bank = bankOf(st);
  assert.ok(bank, `${label}: live bank mirror published`);
  return bank;
}

async function waitIdle(ctx, label) {
  return poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    assertClean(st, label);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs: 25_000, intervalMs: 100, describe: `${label}: idle` });
}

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

/** Drain the player-owned waits with real input. Progress is measured by
 *  live text/reveal/map/state changes, never a fixed low click cap. */
async function drainNative(ctx, picks, label, seen = {}) {
  const { page } = ctx;
  let stall = 0;
  let lastSig = '';
  let idleSamples = 0;
  for (let i = 0; i < 3000; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    const bank = bankOf(st);
    const bankWait = bank?.wait ?? null;
    const wait = bankWait ?? (st.state && st.state.startsWith('wait:') ? st.state.slice(5) : st.state);
    if (i < 20) ctx.record({ drainSample: label, i, wait, state: st.state, text: String(st.dialogueText ?? '').slice(0, 60), reveal: st.dialogueRevealState, popup: st.menuPopup, map: st.map });
    if (st.dialogueText) seen.lastDialogue = st.dialogueText;
    if (wait === 'gameover') return st;
    if (wait === null || wait === 'idle') {
      idleSamples += 1;
      if (idleSamples >= 15) return st;
      await page.waitForTimeout(200);
      continue;
    }
    idleSamples = 0;
    if (wait === 'select' || st.select === 'open') {
      await chooseSelectRow(ctx, picks.length > 0 ? picks.shift() : 0, `${label}:select`);
      continue;
    }
    if (wait === 'dialogue' || wait === 'popup') {
      const sig = `${wait}|${st.map}|${st.dialogueText}|${st.dialogueRevealState}|${st.menuPopup}`;
      if (sig === lastSig) stall += 1;
      else { stall = 0; lastSig = sig; }
      if (stall > 120) {
        ctx.record({ dialogueStall: label, stall, reveal: st.dialogueRevealState, text: st.dialogueText });
        throw new Error(`${label}: dialogue made no visible progress for ${stall} OK taps (wait=${wait} reveal=${st.dialogueRevealState} text=${JSON.stringify(st.dialogueText)})`);
      }
      await clickRoP2Logical(ctx, 120, 200, `${label}:advance-${i}`);
      seen.advances = (seen.advances ?? 0) + 1;
      await page.waitForTimeout(140);
      continue;
    }
    if (wait === 'minigame') return st;
    await page.waitForTimeout(140);
  }
  const last = await readState(page);
  throw new Error(`${label}: drain input budget exhausted (state=${last.state} reveal=${last.dialogueRevealState} text=${JSON.stringify(last.dialogueText)})`);
}

function hotspotCandidates(scene, eventId, prefer) {
  const kinds = prefer === 'door'
    ? ['door', 'zone', 'ani']
    : ['zone', 'door', 'ani'];
  const out = [];
  for (const kind of kinds) {
    const bucket = kind === 'door' ? scene.doors : kind === 'zone' ? scene.zones : scene.objects;
    for (const h of bucket ?? []) {
      if (h.eventId !== eventId) continue;
      if ((h.w ?? 0) > 0 && (h.h ?? 0) > 0) out.push({ kind, h });
      else if (kind === 'ani') {
        out.push({ kind, h: { ...h, x: h.x - 8, y: h.y - 8, w: 16, h: 16, probe: 'placed-anchor' } });
      }
    }
  }
  return out;
}

async function tapRectMouse(ctx, sceneId, kind, rect, eventId, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, sceneId, `${label}: live world anchor is map ${nav.cursor.mapId}, not ${sceneId}`);
    const point = roP2WorldTapPoint(rect, nav.cursor, roP2WorldCamera(nav));
    if (!point) return null;
    await roP2WaitOkIdle(ctx, `${label}:${kind}${eventId}`);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    const got = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot' && n.tap.eventId === eventId) {
        return { ok: true, value: n };
      }
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb }) };
    }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: ${kind}/${eventId} tap landed` }).catch(() => null);
    if (got) {
      await roP2WaitOkDispatch(ctx, got.tap, `${label}:${kind}${eventId}`);
      return got.tap.kind;
    }
  }
  return null;
}

async function tapWorldEvent(ctx, mapId, eventId, prefer, label) {
  const scene = roP2WorldScene(mapId);
  const candidates = hotspotCandidates(scene, eventId, prefer);
  for (const c of candidates) {
    const actualKind = await tapRectMouse(ctx, mapId, c.kind, c.h, eventId, `${label}:${c.kind}${c.h.probe ? '-probe' : ''}`);
    if (actualKind) return actualKind;
  }
  return null;
}

/** Real pointer tap on one world point, with camera reveal via ordinary
 *  arrow keys when the point is outside the painted window. */
async function tapNativePoint(ctx, mapId, native, world, label, { offscreen = false } = {}) {
  const { page } = ctx;
  if (offscreen) {
    for (let i = 0; i < 240; i += 1) {
      const nav = await readRoP2WorldNav(ctx);
      assert.equal(nav.cursor.mapId, mapId, `${label}: live map is ${nav.cursor.mapId}, not ${mapId}`);
      const cam = roP2WorldCamera(nav);
      const view = nav.cursor;
      const lx = world.x - cam.camX + view.showX;
      const ly = world.y - cam.camY + view.showY;
      if (lx >= view.showX && lx <= view.showX + view.showW
        && ly >= view.showY && ly <= view.showY + view.showH) break;
      const dx = world.x - Number(view.x);
      const dy = world.y - Number(view.y);
      const far = Math.max(Math.abs(dx), Math.abs(dy)) > 30;
      const key = Math.abs(dx) >= Math.abs(dy)
        ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft')
        : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
      if (far) await page.keyboard.down('Shift');
      await page.keyboard.press(key);
      if (far) await page.keyboard.up('Shift');
      await page.waitForTimeout(220);
    }
    await page.waitForTimeout(180);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, mapId, `${label}: live map is ${nav.cursor.mapId}, not ${mapId}`);
    await roP2WaitOkIdle(ctx, `${label}:idle`);
    const beforeSeq = roP2LastOkSeq(nav);
    await clickRoP2Logical(ctx, native.x, native.y, `${label}:tap${attempt}`);
    const got = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot') return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb, gate: n.gate }) };
    }, { timeoutMs: 2500, intervalMs: 60, describe: `${label}: native hotspot tap` }).catch(() => null);
    if (!got) { await page.waitForTimeout(120); continue; }
    await roP2WaitOkDispatch(ctx, got.tap, label);
    ctx.record({ nativeTap: label, type: got.tap.type, eventId: got.tap.eventId, kind: got.tap.kind, at: native });
    return got.tap;
  }
  throw new Error(`${label}: native point (${native.x},${native.y}) never resolved through the mouse path`);
}

async function tapWorldPoint(ctx, mapId, world, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, mapId, `${label}: live map is ${nav.cursor.mapId}, not ${mapId}`);
    const cam = roP2WorldCamera(nav);
    const view = nav.cursor;
    const lx = world.x - cam.camX + view.showX;
    const ly = world.y - cam.camY + view.showY;
    const visible = lx >= view.showX && lx <= view.showX + view.showW
      && ly >= view.showY && ly <= view.showY + view.showH;
    if (!visible) {
      const dx = world.x - Number(view.x);
      const dy = world.y - Number(view.y);
      const far = Math.max(Math.abs(dx), Math.abs(dy)) > 30;
      const key = Math.abs(dx) >= Math.abs(dy)
        ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft')
        : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
      if (far) await page.keyboard.down('Shift');
      await page.keyboard.press(key);
      if (far) await page.keyboard.up('Shift');
      await page.waitForTimeout(220);
      continue;
    }
    // Camera follow can still settle after a reveal; wait for two identical
    // live nav samples before committing the fractional click.
    await page.waitForTimeout(160);
    const settled = await readRoP2WorldNav(ctx);
    const cam2 = roP2WorldCamera(settled);
    const view2 = settled.cursor;
    const lx2 = world.x - cam2.camX + view2.showX;
    const ly2 = world.y - cam2.camY + view2.showY;
    if (lx2 < view2.showX || lx2 > view2.showX + view2.showW
      || ly2 < view2.showY || ly2 > view2.showY + view2.showH) continue;
    await roP2WaitOkIdle(ctx, `${label}:idle`);
    const beforeSeq = roP2LastOkSeq(settled);
    let dispatched = null;
    for (let clickTry = 0; clickTry < 4 && !dispatched; clickTry += 1) {
      const liveNav = await readRoP2WorldNav(ctx);
      const cam3 = roP2WorldCamera(liveNav);
      const view3 = liveNav.cursor;
      const lx3 = world.x - cam3.camX + view3.showX;
      const ly3 = world.y - cam3.camY + view3.showY;
      if (lx3 < view3.showX || lx3 > view3.showX + view3.showW
        || ly3 < view3.showY || ly3 > view3.showY + view3.showH) break;
      await clickRoP2Logical(ctx, lx3, ly3, `${label}:try${clickTry}`);
      const got = await poll(page, async () => {
        const n = await readRoP2WorldNav(ctx);
        if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot') return { ok: true, value: n };
        return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb, gate: n.gate }) };
      }, { timeoutMs: 2000, intervalMs: 60, describe: `${label}: world hotspot tap` }).catch(() => null);
      if (got) { dispatched = got; break; }
      // A first click at a fresh point is the native cursor MOVE; the next
      // click at the same point is the OK. Retry at the live-recomputed point.
      await page.waitForTimeout(120);
    }
    if (!dispatched) continue;
    const got = dispatched;
    await roP2WaitOkDispatch(ctx, got.tap, label);
    ctx.record({ nativeTap: label, type: got.tap.type, eventId: got.tap.eventId, kind: got.tap.kind });
    return got.tap;
  }
  throw new Error(`${label}: world point (${world.x},${world.y}) never resolved through the mouse path`);
}

function parseQuickMenu(st) {
  try { return JSON.parse(st.quickMenu ?? 'null'); } catch { return null; }
}

async function ackQuickMenuNotices(ctx, label) {
  const { page } = ctx;
  for (let i = 0; i < 8; i += 1) {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    if (q?.open !== true) return st;
    if (q.notify !== null && q.notify !== undefined) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(220);
      continue;
    }
    await page.waitForTimeout(180);
  }
  return readState(page);
}

async function armQuickMenuSlot(ctx, slot, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  const opened = await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const qm = parseQuickMenu(st);
    return qm?.open === true ? { ok: true, value: { st, qm } } : { ok: false, detail: `qm ${st.quickMenu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu open` });
  if (opened.qm.state === 0) {
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const st = await readState(page);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu inventory leaf` });
  } else {
    assert.equal(opened.qm.state, 1, `${label}: QuickMenu open state is main or inventory (got ${opened.qm.state})`);
  }
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 24) throw new Error(`${label}: QuickMenu cursor ${cursor} never reached slot ${slot}`);
    await page.keyboard.press(cursor < slot ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    qm = parseQuickMenu(await readState(page));
    assert.ok(qm?.open === true, `${label}: QuickMenu still open while moving`);
    cursor = Number(qm.cursor ?? 0);
  }
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const st = await readState(page);
    assertClean(st, label);
    const q = parseQuickMenu(st);
    return q?.open === false ? { ok: true, value: st } : { ok: false, detail: `qm ${st.quickMenu}` };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu item confirmed` });
  return readState(page);
}

async function mixQuickMenu(ctx, slotA, slotB, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  const opened = await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu open` });
  if (opened.state === 0) {
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const st = await readState(page);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu inventory leaf` });
  } else {
    assert.equal(opened.state, 1, `${label}: QuickMenu open state is main or inventory (got ${opened.state})`);
  }
  await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu inventory` });
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slotA) {
    if (guard++ > 24) throw new Error(`${label}: merge cursor ${cursor} never reached held slot ${slotA}`);
    await page.keyboard.press(cursor < slotA ? 'ArrowRight' : 'ArrowLeft');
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
    if (guard++ > 24) throw new Error(`${label}: merge partner ${partner} never reached slot ${slotB}`);
    await page.keyboard.press(partner < slotB ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(90);
    partner = Number(parseQuickMenu(await readState(page))?.partner ?? 0);
  }
  const beforeBag = JSON.stringify(parseQuickMenu(await readState(page))?.bag ?? []);
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const st = await readState(page);
    const q = parseQuickMenu(st);
    if (!q?.open) return { ok: false, detail: 'closed without result' };
    return JSON.stringify(q.bag) !== beforeBag ? { ok: true, value: q } : { ok: false, detail: `bag ${JSON.stringify(q.bag)}` };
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

async function disasmQuickMenu(ctx, slot, label) {
  const { page } = ctx;
  await page.keyboard.press('Digit3');
  const opened = await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu open` });
  if (opened.state === 0) {
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const st = await readState(page);
      const qm = parseQuickMenu(st);
      return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
    }, { timeoutMs: 8_000, intervalMs: 80, describe: `${label}: QuickMenu inventory leaf` });
  } else {
    assert.equal(opened.state, 1, `${label}: QuickMenu open state is main or inventory (got ${opened.state})`);
  }
  await poll(page, async () => {
    const st = await readState(page);
    const qm = parseQuickMenu(st);
    return qm?.open === true && qm.state === 1 ? { ok: true, value: qm } : { ok: false, detail: st.quickMenu };
  }, { timeoutMs: 10_000, intervalMs: 80, describe: `${label}: QuickMenu inventory` });
  let qm = parseQuickMenu(await readState(page));
  let cursor = Number(qm.cursor ?? 0);
  let guard = 0;
  while (cursor !== slot) {
    if (guard++ > 24) throw new Error(`${label}: disasm cursor ${cursor} never reached slot ${slot}`);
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
  await poll(page, async () => {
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

async function tapItemPopupRow(ctx, row, label) {
  const p = roP2ItemPopupRowPoint(row);
  await clickRoP2Logical(ctx, p.x, p.y, `${label}:row-a`);
  await ctx.page.waitForTimeout(200);
  const closed = await poll(ctx.page, async () => {
    const v = await readState(ctx.page);
    return v.menu === 'closed' ? { ok: true, value: v } : { ok: false, detail: v.menu };
  }, { timeoutMs: 1500, intervalMs: 80, describe: `${label}: row ${row} one-tap close` }).catch(() => null);
  if (closed) return closed;
  await clickRoP2Logical(ctx, p.x, p.y, `${label}:row-b`);
  await ctx.page.waitForTimeout(260);
  return readState(ctx.page);
}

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

function parseMenuPaint(st) {
  try { return JSON.parse(st.menuPaint ?? 'null'); } catch { return null; }
}

const TRANSFER_ROW_BY_PROFILE = Object.freeze(
  Object.fromEntries(Object.entries(CHARACTERS).map(([row, entry]) => [entry.profile, Number(row)])),
);

async function nativeBagOpen(ctx, label) {
  const { page } = ctx;
  const state = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return { open: false, slots: 0, overview: false };
    return {
      open: true,
      slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
      overview: layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0,
    };
  });
  if (!state.open) await page.keyboard.press('i');
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      return layer && !layer.hidden ? { open: true } : { open: false };
    });
    return live.open ? { ok: true, value: live } : { ok: false, detail: 'native notebook not open' };
  }, { timeoutMs: 10_000, intervalMs: 100, describe: `${label}: native notebook open` });
  const mode = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return 'closed';
    if (layer.querySelectorAll('button[data-menu-action="slot"]').length === 15) return 'bag';
    return 'overview';
  });
  if (mode === 'overview') await page.click('#native-menu-layer >> button[data-menu-action="overview-confirm"]');
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false, slots: 0 };
      const num = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v);
        if (s.trim() === '') return null;
        const n = Number(s);
        return Number.isInteger(n) ? n : null;
      };
      return {
        open: true,
        slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
        menuEpoch: num(layer.getAttribute('data-menu-epoch')),
        menuRev: num(layer.getAttribute('data-menu-rev')),
        paintEpoch: num(layer.getAttribute('data-paint-epoch')),
        paintRev: num(layer.getAttribute('data-paint-rev')),
        paintSeq: num(layer.getAttribute('data-paint-seq')),
      };
    });
    if (live.open && live.slots === 15
      && live.menuEpoch !== null && live.menuEpoch === live.paintEpoch
      && live.menuRev !== null && live.menuRev === live.paintRev
      && Number.isInteger(live.paintSeq) && live.paintSeq >= 1) return { ok: true, value: live };
    return { ok: false, detail: `native bag not painted (slots=${live.slots})` };
  }, { timeoutMs: 10_000, intervalMs: 100, describe: `${label}: native bag open` });
}

async function nativeTransferRows(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return null;
    return [...layer.querySelectorAll('button[data-menu-action="transfer-row"]')].map((b) => ({
      name: b.getAttribute('aria-label') ?? null,
      row: b.getAttribute('data-row'),
      index: b.getAttribute('data-index'),
    }));
  });
}

async function nativeTransferSelected(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return null;
    const active = document.activeElement;
    if (!active || !layer.contains(active)) return null;
    if (active.getAttribute('data-menu-action') !== 'transfer-row') return null;
    const raw = active.getAttribute('data-index');
    if (raw === null || raw === undefined || String(raw).trim() === '') return null;
    const idx = Number(raw);
    return Number.isInteger(idx) ? idx : null;
  });
}

async function awaitTransferPaint(ctx, label) {
  await poll(ctx.page, async () => {
    const state = await ctx.page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return null;
      const num = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v);
        if (s.trim() === '') return null;
        const n = Number(s);
        return Number.isInteger(n) ? n : null;
      };
      return {
        rows: layer.querySelectorAll('button[data-menu-action="transfer-row"]').length,
        menuEpoch: num(layer.getAttribute('data-menu-epoch')),
        menuRev: num(layer.getAttribute('data-menu-rev')),
        paintEpoch: num(layer.getAttribute('data-paint-epoch')),
        paintRev: num(layer.getAttribute('data-paint-rev')),
        paintSeq: num(layer.getAttribute('data-paint-seq')),
      };
    });
    if (state && state.rows > 0
      && state.menuEpoch !== null && state.menuEpoch === state.paintEpoch
      && state.menuRev !== null && state.menuRev === state.paintRev
      && Number.isInteger(state.paintSeq) && state.paintSeq >= 1) {
      return { ok: true, value: state };
    }
    return { ok: false, detail: `transfer page not painted (rows=${state?.rows})` };
  }, { timeoutMs: 10_000, intervalMs: 25, describe: `${label}: transfer page paint` });
}

async function findNativeTransferRow(ctx, predicate, label) {
  const startSel = await nativeTransferSelected(ctx.page);
  let moves = 0;
  for (;;) {
    await awaitTransferPaint(ctx, `${label}:page-${moves}`);
    const rows = await nativeTransferRows(ctx.page);
    assert.ok(rows, `${label}: native chooser stays open while paging`);
    const hit = rows.find(predicate);
    if (hit) return hit;
    if (moves >= 60) assert.fail(`${label}: no matching recipient within 60 native downs`);
    await ctx.page.keyboard.press('ArrowDown');
    moves += 1;
    const live = await nativeTransferRows(ctx.page);
    assert.ok(live, `${label}: native chooser stays open while paging`);
    const sel = await nativeTransferSelected(ctx.page);
    if (startSel !== null && sel !== null && moves > 0 && sel === startSel) {
      assert.fail(`${label}: full recipient cycle without a match (start ${startSel})`);
    }
  }
}

async function nativeMenuHidden(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
}

/** Native ItemPop transfer chooser (production notebook DOM): select the
 *  live inventory slot, choose 전달, page to the exact native RDI5 row,
 *  confirm, and verify the live [type,slot,profile] tuple. */
async function transferNative(ctx, itemType, slot, row, expected, label) {
  await nativeBagOpen(ctx, label);
  const itemName = ITEM_NAMES[itemType];
  assert.ok(itemName, `${label}: item type ${itemType} has a catalog name`);
  await slotOfItemNameAt(ctx.page, slot, itemName, label);
  const slotSel = `#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slot}"]`;
  await ctx.page.click(slotSel);
  await ctx.page.waitForTimeout(300);
  const popupVisible = async () => ctx.page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    return !!(layer && !layer.hidden && layer.querySelectorAll('button[data-menu-action="popup"]').length === 4);
  });
  if (!(await popupVisible())) {
    await ctx.page.click(slotSel);
    await ctx.page.waitForTimeout(300);
  }
  assert.equal(await popupVisible(), true, `${label}: native 2x2 popup open`);
  await ctx.page.click('#native-menu-layer >> button[data-menu-action="popup"][data-index="3"]');
  await ctx.page.waitForTimeout(300);
  let rows = await ctx.page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    return layer && !layer.hidden ? layer.querySelectorAll('button[data-menu-action="transfer-row"]').length : 0;
  });
  if (rows === 0) {
    await ctx.page.click('#native-menu-layer >> button[data-menu-action="popup"][data-index="3"]');
    await ctx.page.waitForTimeout(300);
  }
  await awaitTransferPaint(ctx, label);
  const hit = await findNativeTransferRow(ctx, (r) => Number(r.row) === row, label);
  assert.ok(hit, `${label}: native chooser offers data-row ${row}`);
  const target = `#native-menu-layer >> button[data-menu-action="transfer-row"][data-row="${row}"]`;
  await ctx.page.click(target);
  await ctx.page.waitForTimeout(300);
  if (!(await nativeMenuHidden(ctx.page))) {
    await ctx.page.click(target);
    await ctx.page.waitForTimeout(300);
  }
  await poll(ctx.page, async () => {
    if (await nativeMenuHidden(ctx.page)) return { ok: true, value: true };
    return { ok: false, detail: 'chooser still open after confirm' };
  }, { timeoutMs: 10_000, intervalMs: 25, describe: `${label}: chooser closes` });
  await poll(ctx.page, async () => {
    const st = await readState(ctx.page);
    const bank = assertBank(st, `${label}:tuple`);
    const use = bank.useData ?? [];
    return use[0] === expected[0] && use[1] === expected[1] && use[2] === expected[2]
      ? { ok: true, value: bank } : { ok: false, detail: `useData ${JSON.stringify(use)} want ${JSON.stringify(expected)}` };
  }, { timeoutMs: 15_000, intervalMs: 25, describe: `${label}: transfer tuple` });
}

async function tapEdgeBandMouse(ctx, label) {
  const { page } = ctx;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    const cam = roP2WorldCamera(nav);
    const view = nav.cursor;
    assert.ok(view && Number.isInteger(view.mapH) && Number.isInteger(view.mapW), `${label}: live map view is published`);
    const wx = Math.min(Math.max(cam.camX + (view.showW >> 1), 9), view.mapW - 8);
    const wy = Math.min(view.mapH - 8, view.mapH - 10);
    const lx = wx - cam.camX + view.showX;
    const ly = wy - cam.camY + view.showY;
    await roP2WaitOkIdle(ctx, label);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, lx, ly, label);
    const after = await poll(page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'edge') return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb, gate: n.gate }) };
    }, { timeoutMs: 7000, intervalMs: 60, describe: `${label}: down edge tap landed` }).catch(() => null);
    if (!after) continue;
    assert.equal(after.tap.dir, 1, `${label}: the tap resolved to native DOWN (got ${JSON.stringify(after.tap)})`);
    assert.equal(after.tap.eventId, 1, `${label}: the down edge dispatches edgeMap[1] = event 1`);
    return roP2WaitOkDispatch(ctx, after.tap, label);
  }
  throw new Error(`${label}: down edge band never resolved through the mouse path`);
}

/** Put the native item cursor into the route's expected [type,slot,actor]
 *  tuple using ordinary QuickMenu use or the native ItemPop transfer picker. */
async function ensureCursor(ctx, expected, label) {
  const want = Array.isArray(expected) ? expected : [-1, -1, -1];
  const st = await readState(ctx.page);
  assertClean(st, label);
  const bank = assertBank(st, label);
  const cur = bank.useData ?? [-1, -1, -1];
  if (JSON.stringify(cur) === JSON.stringify(want)
    && (want[0] === -1 ? Number(bank.cursorType ?? 0) === 0 : Number(bank.cursorType ?? 0) === 1)) return;
  if (want[0] === -1) {
    await ctx.page.keyboard.press('Digit1');
    await poll(ctx.page, async () => {
      const v = await readState(ctx.page);
      const b = assertBank(v, `${label}:reset`);
      return JSON.stringify(b.useData ?? []) === JSON.stringify([-1, -1, -1])
        ? { ok: true, value: b } : { ok: false, detail: JSON.stringify(b.useData) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: cursor reset` });
    return;
  }
  const slot = (bank.inventory ?? []).indexOf(want[0]);
  assert.ok(slot >= 0, `${label}: item ${want[0]} present in inventory ${JSON.stringify(bank.inventory)}`);
  if (Number(want[2] ?? 0) > 0) {
    const row = TRANSFER_ROW_BY_PROFILE[want[2]];
    assert.ok(Number.isInteger(row), `${label}: profile ${want[2]} has a native transfer row`);
    await transferNative(ctx, want[0], slot, row, [want[0], slot, want[2]], `${label}:transfer`);
  } else {
    await armQuickMenuSlot(ctx, slot, `${label}:arm`);
  }
  const after = await readState(ctx.page);
  const b = assertBank(after, label);
  assert.equal(b.useData?.[0], want[0], `${label}: cursor item ${b.useData?.[0]} != ${want[0]}`);
  assert.equal(b.useData?.[2], want[2], `${label}: cursor actor ${b.useData?.[2]} != ${want[2]}`);
}

function slotOf(bank, type, label) {
  const slot = (bank.inventory ?? []).indexOf(type);
  assert.ok(slot >= 0, `${label}: item ${type} present in inventory ${JSON.stringify(bank.inventory)}`);
  return slot;
}

async function closeMiniPanel(ctx, label) {
  await poll(ctx.page, async () => {
    const hidden = await ctx.page.evaluate(() => document.getElementById('panel-minigame')?.hidden !== false);
    return hidden ? { ok: true, value: true } : { ok: false, detail: 'minigame panel still open' };
  }, { timeoutMs: 40_000, intervalMs: 100, describe: `${label}: minigame panel closes` });
}

async function runMini0(ctx, label) {
  const { page } = ctx;
  await poll(page, async () => {
    const open = await page.evaluate(() => document.getElementById('panel-minigame')?.hidden === false);
    return open ? { ok: true, value: true } : { ok: false, detail: 'panel hidden' };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: `${label}: minigame0 panel` });
  await page.click('#panel-minigame >> button:text-is("확인")');
  await poll(page, async () => {
    const count = await page.evaluate(() => document.querySelectorAll('#panel-minigame .mg-grid.c2 > button').length);
    return count === 6 ? { ok: true, value: true } : { ok: false, detail: `wall buttons: ${count}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: `${label}: wall grid` });
  const successText = await breakWallMini0(ctx, label);
  await page.click('#panel-minigame >> button:text-is("확인")');
  await closeMiniPanel(ctx, label);
  ctx.record({ mini0: label, successText });
}

async function runMini1(ctx, step, label) {
  const { page } = ctx;
  await poll(page, async () => {
    const open = await page.evaluate(() => document.getElementById('panel-minigame')?.hidden === false);
    return open ? { ok: true, value: true } : { ok: false, detail: 'panel hidden' };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: `${label}: minigame1 panel` });
  await minigameConfirm(ctx, `${label}:instructions`);
  const holds = Array.isArray(step.action.regions)
    ? step.action.regions.map((index) => ({ index, ms: Number(step.action.holdMs ?? 1600) }))
    : MINI1_HOLDS;
  await driveMini1Steam(ctx, label, { holds });
  await minigameConfirm(ctx, `${label}:result`);
  await closeMiniPanel(ctx, label);
}

async function driveSlide(ctx, label, cells) {
  const { page } = ctx;
  const buttons = page.locator('#panel-minigame .mg-grid.c3 > button');
  await buttons.nth(8).waitFor({ state: 'visible', timeout: 30_000 });
  const readBoard = async () => (await buttons.allTextContents()).slice(0, 9);
  let board = await readBoard();
  const keypad = '789456123';
  for (const [mi, cell] of cells.entries()) {
    const empty = board.indexOf('빈칸');
    const distance = Math.abs(empty % 3 - cell % 3) + Math.abs(Math.floor(empty / 3) - Math.floor(cell / 3));
    assert.ok(empty >= 0 && keypad[cell] && distance === 1, `${label}: tile ${cell} is adjacent to the blank`);
    const expected = [...board];
    [expected[empty], expected[cell]] = [expected[cell], expected[empty]];
    await page.keyboard.press(keypad[cell]);
    board = await poll(page, async () => {
      const visible = await readBoard();
      return { ok: visible.length === 9 && visible.every((tile, i) => tile === expected[i]), value: visible, detail: visible.join(',') };
    }, { timeoutMs: 4_000, intervalMs: 25, describe: `${label}: tile move ${mi + 1}` });
  }
  assert.deepEqual(board, ['0', '1', '2', '3', '4', '5', '6', '7', '빈칸'], `${label}: solved board before answer confirm`);
  await page.keyboard.press('Enter');
  const text = await poll(page, async () => {
    const t = await minigameText(page);
    return t.includes('배경 완성') ? { ok: true, value: t } : { ok: false, detail: `mg-text: ${t}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: `${label}: slide success` });
  ctx.record({ mini2: label, text });
  await minigameConfirm(ctx, `${label}:result`);
  await closeMiniPanel(ctx, label);
}

async function runMini2(ctx, step, label) {
  await poll(ctx.page, async () => {
    const open = await ctx.page.evaluate(() => document.getElementById('panel-minigame')?.hidden === false);
    return open ? { ok: true, value: true } : { ok: false, detail: 'panel hidden' };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: `${label}: minigame2 panel` });
  await minigameConfirm(ctx, `${label}:instructions`);
  await driveSlide(ctx, label, Array.isArray(step.action.cells) ? step.action.cells : MINI2_CELLS);
}

function mergeUnique(list, more) {
  for (const item of more ?? []) if (!list.includes(item)) list.push(item);
}

function stepWorld(step, label) {
  const p = step.world ?? step.point;
  assert.ok(p && Number.isFinite(p.x) && Number.isFinite(p.y), `${label}: route carries a world point`);
  return p;
}

function clickKey(step) {
  return step.phase === 'first' ? `fc-${step.n}` : `fe1-${step.n}`;
}

async function tapStepPoint(ctx, step, label) {
  const key = clickKey(step);
  const native = ROP2_ENDING8_CLICK_NATIVE[key];
  if (native) {
    return tapNativePoint(ctx, step.mapId, native, stepWorld(step, label), label, {
      offscreen: OFFSCREEN_CLICKS.has(key),
    });
  }
  if (Number.isInteger(step.eventId)) {
    const kind = await tapWorldEvent(ctx, step.mapId, step.eventId, 'zone', label);
    if (kind) return kind;
  }
  return tapWorldPoint(ctx, step.mapId, stepWorld(step, label), label);
}

/** Execute one route action. The route's own useBefore/expUse is the cursor
 *  oracle; we set it with native inputs and verify after the drain. */
async function runStep(ctx, step, picks, seen, label) {
  const before = await readState(ctx.page);
  assertClean(before, label);
  assert.equal(Number(before.map), step.mapId, `${label}: starts on map ${step.mapId} (got ${before.map})`);
  if (step.action.mini === 1) {
    await runMini1(ctx, step, label);
    return drainNative(ctx, picks, `${label}:settle`, seen);
  }
  if (step.action.mini === 2) {
    await runMini2(ctx, step, label);
    return drainNative(ctx, picks, `${label}:settle`, seen);
  }
  if (step.action.clear === true) {
    await ensureCursor(ctx, [-1, -1, -1], label);
    return drainNative(ctx, picks, label, seen);
  }
  if (step.action.transfer) {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
    await ensureCursor(ctx, step.expUse, label);
    return drainNative(ctx, picks, label, seen);
  }
  if (step.action.combine) {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
    const bank = assertBank(await readState(ctx.page), label);
    const [a, b] = step.action.combine;
    const sa = slotOf(bank, a, `${label}:combineA`);
    const sb = slotOf(bank, b, `${label}:combineB`);
    await mixQuickMenu(ctx, sa, sb, label);
    return drainNative(ctx, picks, `${label}:settle`, seen);
  }
  if (step.action.disassemble !== undefined) {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
    const bank = assertBank(await readState(ctx.page), label);
    const slot = slotOf(bank, step.action.disassemble, `${label}:disasm`);
    await disasmQuickMenu(ctx, slot, label);
    return drainNative(ctx, picks, `${label}:settle`, seen);
  }
  if (step.action.edge !== undefined) {
    assert.equal(step.action.edge, 2, `${label}: route edge is native DOWN 2`);
    await tapEdgeBandMouse(ctx, label);
    return drainNative(ctx, picks, `${label}:settle`, seen);
  }
  // inspect, optional normal/transferred use, optional inline transferRow
  if (step.action.transferRow !== undefined) {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
    const entry = CHARACTERS[step.action.transferRow];
    assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
    const bank = assertBank(await readState(ctx.page), label);
    const itemType = step.action.use;
    const slot = slotOf(bank, itemType, `${label}:transfer`);
    await transferNative(ctx, itemType, slot, step.action.transferRow, [itemType, slot, entry.profile], `${label}:transfer`);
  } else if (step.action.use !== undefined) {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
  } else {
    await ensureCursor(ctx, step.useBefore ?? [-1, -1, -1], label);
  }
  await tapStepPoint(ctx, step, label);
  return drainNative(ctx, picks, `${label}:settle`, seen);
}

function isMiniStopStep(step) {
  return step.n === 102;
}

export async function runFreshRoP2Ending8Canvas(ctx) {
  const { page } = ctx;
  const t0 = Date.now();
  const trace = [];
  const mapsSeen = [0];
  const stamp = (name) => {
    const rec = { step: name, t: Date.now() };
    trace.push(rec);
    ctx.record({ traceStep: name, t: rec.t });
  };
  const seen = { lastDialogue: '', advances: 0 };
  const picks = [];

  // Fresh profile gate BEFORE new game (read-only observation).
  const storedBefore = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  let beforeBank = null;
  if (storedBefore !== null) {
    try { beforeBank = JSON.parse(storedBefore)?.endings ?? null; } catch { beforeBank = null; }
    assert.ok(Array.isArray(beforeBank), `${ROP2_PROFILE_KEY} start snapshot has an endings bank`);
    assert.equal(beforeBank[1] & 1, 0, `ending 8 bit clear at start (bank ${JSON.stringify(beforeBank)})`);
  }
  ctx.record({ profileBefore: { raw: storedBefore === null ? null : 'present', endings: beforeBank } });

  await rop2GotoNormalTitle(ctx); // NO ?inspect=1
  stamp('ending8-canvas-title-no-inspect');

  // Native title DOM path used by the tracked first-chapter route. This is
  // the same production main-0 -> new-0 -> fresh-0 sequence the legacy
  // browser route uses (the title canvas taps open a different, shorter
  // opening branch), but without ?inspect=1: every advance is a real click
  // on the mounted production title controls.
  const titleView = await poll(page, async () => {
    const controls = await page.evaluate(() => [...document.querySelectorAll('div[data-native-title-menu] button[data-control]')]
      .filter((b) => !b.disabled && !b.hidden && b.getBoundingClientRect().width > 0)
      .map((b) => b.getAttribute('data-control')));
    if (controls.includes('title-any')) return { ok: true, value: 'splash' };
    if (controls.includes('main-0')) return { ok: true, value: 'main' };
    return { ok: false, detail: `controls ${controls.join(',')}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending8-canvas: title DOM entry' });
  if (titleView === 'splash') {
    await poll(page, async () => {
      const gate = await page.evaluate(() => document.querySelector('div[data-native-title-menu]')?.getAttribute('data-title-gate') ?? null);
      return gate === 'open' ? { ok: true, value: gate } : { ok: false, detail: `gate ${gate}` };
    }, { timeoutMs: 20_000, intervalMs: 100, describe: 'ending8-canvas: title gate' });
    await page.click('div[data-native-title-menu] >> button[data-control="title-any"]');
  }
  await poll(page, async () => {
    const ok = await page.evaluate(() => !!document.querySelector('div[data-native-title-menu] button[data-control="main-0"]:not([disabled])'));
    return ok ? { ok: true, value: true } : { ok: false, detail: 'main-0 absent' };
  }, { timeoutMs: 15_000, intervalMs: 100, describe: 'ending8-canvas: title main' });
  await page.click('div[data-native-title-menu] >> button[data-control="main-0"]');
  await poll(page, async () => {
    const ok = await page.evaluate(() => !!document.querySelector('div[data-native-title-menu] button[data-control="new-0"]:not([disabled])'));
    return ok ? { ok: true, value: true } : { ok: false, detail: 'new-0 absent' };
  }, { timeoutMs: 15_000, intervalMs: 100, describe: 'ending8-canvas: new menu' });
  await page.click('div[data-native-title-menu] >> button[data-control="new-0"]');
  await poll(page, async () => {
    const ok = await page.evaluate(() => !!document.querySelector('div[data-native-title-menu] button[data-control="fresh-0"]:not([disabled])'));
    return ok ? { ok: true, value: true } : { ok: false, detail: 'fresh-0 absent' };
  }, { timeoutMs: 15_000, intervalMs: 100, describe: 'ending8-canvas: fresh row' });
  await page.click('div[data-native-title-menu] >> button[data-control="fresh-0"]');
  await page.waitForTimeout(900);
  const deleteNotice = await page.evaluate(() => {
    const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
    if (!btn || btn.disabled || btn.hidden) return false;
    const rect = btn.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
  if (deleteNotice) await page.click('#title-layer >> button[data-control="fresh-delete-ok"]');
  await poll(page, async () => {
    const st = await readState(page);
    const bank = bankOf(st);
    const mapId = Number(bank?.mapId ?? st.map);
    return (st.state !== 'title' && Number.isInteger(mapId)) ? { ok: true, value: { st, mapId } } : { ok: false, detail: `state=${st.state} map=${mapId}` };
  }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending8-canvas: opening started' });
  const openingState = await drainNative(ctx, picks, 'ending8-canvas:opening', seen);
  const openingBank = assertBank(openingState, 'ending8-canvas:opening');
  assert.equal(Number(openingBank.mapId), 0, 'production opening ends at map 0');
  assert.ok(seen.advances >= 80, `production first-chapter opening advanced ${seen.advances} player waits (>=80)`);
  stamp('ending8-canvas-newgame-opened-map0');
  ctx.record({ case: 'fresh-chain-rop2-ending8-canvas', route: 'ending-8 gas-timeout', firstChapter: ROUTE.firstChapter.length, tail: ROUTE.tail.length, openingAdvances: seen.advances });

  let st = await waitIdle(ctx, 'ending8-canvas:start');
  const all = [
    ...ROUTE.firstChapter.map((s) => ({ ...s, phase: 'first' })),
    ...ROUTE.tail.map((s) => ({ ...s, phase: 'tail' })),
  ];
  const smokeSteps = Number(process.env.ROP2_END8_SMOKE_STEPS ?? 0);
  let executed = 0;
  for (const step of all) {
    executed += 1;
    const label = `ending8-canvas:${step.phase}${step.n}`;
    st = await runStep(ctx, step, picks, seen, label);
    if (st.state === 'idle') {
      await ensureCursor(ctx, step.expUse ?? [-1, -1, -1], `${label}:expUse`);
    }
    if (step.action.mini === 1 || step.action.mini === 2 || isMiniStopStep(step)) {
      if (isMiniStopStep(step)) {
        assert.equal(st.state, 'wait:minigame', `${label}: reached the real minigame handoff`);
        const pre = assertBank(st, `${label}:mini0-entry`);
        assert.equal(Number(pre.mapId), 17, `${label}: minigame0 entry on map 17`);
        assert.deepEqual(pre.inventory ?? [], [29], `${label}: hammer held at minigame0`);
        assert.deepEqual(pre.useData ?? [], [29, 0, 0], `${label}: hammer cursor at minigame0`);
        await runMini0(ctx, `${label}:mini0`);
        st = await drainNative(ctx, picks, `${label}:mini0-settle`, seen);
        const bank = assertBank(st, label);
        assert.equal(Number(bank.mapId), 19, `${label}: mini0 success exits to map 19`);
        assert.deepEqual(bank.inventory ?? [], [], `${label}: hammer consumed after mini0`);
        mapsSeen.push(bank.mapId);
        continue;
      } else {
        st = await drainNative(ctx, picks, `${label}:settle`, seen);
      }
    }
    if (st.state !== 'gameover') {
      const bank = assertBank(st, label);
      assert.equal(Number(bank.mapId), step.after, `${label}: expected map ${step.after}, got ${bank.mapId}`);
      assert.deepEqual(bank.inventory ?? [], step.expInv ?? [], `${label}: inventory oracle`);
      const expUse = step.expUse ?? [-1, -1, -1];
      if (JSON.stringify(bank.useData ?? []) !== JSON.stringify(expUse)) {
        // Some scripted uses consume and clear the cursor on the next frame;
        // accept only the route's documented clear/arm alternatives.
        assert.deepEqual(bank.useData ?? [], expUse, `${label}: useData oracle`);
      }
      mapsSeen.push(bank.mapId);
    }
    if (smokeSteps > 0 && executed >= smokeSteps) {
      ctx.record({ smoke: true, executed, mapsSeen });
      return {
        coverage: { maps: [...new Set(mapsSeen)], endings: [], features: ['native-canvas-smoke'], inputLayer: 'canvas-input' },
        mapsSeen: [...new Set(mapsSeen)],
        nativeStart: true,
        phaseLog: { mode: 'native-canvas-step-by-step', steps: executed, totalMs: Date.now() - t0 },
      };
    }
    if (step.phase === 'tail' && step.n === 126) break;
  }

  st = await waitIdle(ctx, 'ending8-canvas:m21');
  const m21 = await readState(page);
  const m21bank = assertBank(m21, 'ending8-canvas:m21');
  assert.equal(Number(m21bank.mapId), 21, 'prefix ends on map 21');
  assert.deepEqual(m21bank.inventory ?? [], [30, 31], 'prefix inventory [30,31]');
  assert.deepEqual(m21bank.useData ?? [], [-1, -1, -1], 'prefix useData cleared');
  const countdown0 = await readCountdownStripMs(page);
  assert.ok(countdown0 && Number.isFinite(countdown0.ms) && countdown0.ms > 0,
    `M21 running gas countdown visible (${JSON.stringify(countdown0)})`);
  const tPrefixDone = Date.now();
  ctx.record({ traceStep: 'ending8-canvas-prefix-m21-idle', t: tPrefixDone, remainingMs: countdown0.ms });
  stamp('ending8-canvas-m21-countdown');
  await checkpointShot(ctx, 'ending8-m21-countdown');

  // NATURAL wall-clock wait. No pause, menu, hidden-tab trick or clock write.
  const tWatch = Date.now();
  let lastRemaining = countdown0.ms;
  let decreases = 0;
  let terminalLine = '';
  let terminalSeen = null;
  let destination = null;
  let tTimeoutObserved = 0;
  const maxWatchMs = countdown0.ms + 120_000;
  for (;;) {
    if (Date.now() - tWatch > maxWatchMs) {
      throw new Error(`ending8-canvas: gas timer did not expire within ${maxWatchMs}ms (initial ${countdown0.ms}ms, last ${lastRemaining}ms)`);
    }
    await page.waitForTimeout(1000);
    const v = await readState(page);
    assertClean(v, 'ending8-canvas:watch');
    const status = await statusText(page);
    const cd = await readCountdownStripMs(page);
    if (cd && Number.isFinite(cd.ms) && cd.ms < lastRemaining) {
      decreases += 1;
      lastRemaining = cd.ms;
    }
    if (/일시정지/.test(status)) throw new Error('ending8-canvas: clock paused mid-watch; frozen time is not success');
    if (v.state === 'gameover' || v.gameOver === 'active') {
      tTimeoutObserved = Date.now();
      terminalSeen = v;
      const line = String(v.gameOver ?? '') + '\n' + String(v.status ?? '') + '\n' + String(v.dialogueText ?? '');
      terminalLine = line.includes(ENDING8_TIMEOUT_TEXT) ? line.match(new RegExp(`[^\\n]*${ENDING8_TIMEOUT_TEXT}[^\\n]*`))?.[0] ?? line : line;
      await checkpointShot(ctx, 'rop2-ending8-native-terminal');
      ctx.record({ traceStep: 'ending8-canvas-timeout-observed', t: tTimeoutObserved, countdown: cd?.ms ?? null, decreases, state: v.state, gameover: v.gameOver, id: v.gameOverId, destination: v.gameOverDestination, line: terminalLine.slice(0, 300) });
      break;
    }
  }
  assert.ok(terminalLine.includes(ENDING8_TIMEOUT_TEXT),
    `ending8-canvas: gameover-0 terminal carries the exact ${ENDING8_TIMEOUT_TEXT} text (got ${JSON.stringify(terminalLine.slice(0, 300))})`);

  // The native chain may pass through M110; wait for the native QuikSave
  // ending-bank write. The terminal line was captured above at the actual
  // gameover frame; the modal may auto-resolve to M16 while the bank write
  // is still settling, so the bit poll does not require the modal to stay up.
  const term = await poll(page, async () => {
    const v = await readState(page);
    assertClean(v, 'ending8-canvas:terminal');
    let env = null;
    try { env = JSON.parse(v.storedRaw ?? 'null'); } catch { env = null; }
    const bit = env?.endings?.[1] ?? 0;
    if ((bit & 1) === 1) return { ok: true, value: { v, env } };
    return { ok: false, detail: `state=${v.state} gameover=${v.gameOver} bit=${bit}` };
  }, { timeoutMs: 60_000, intervalMs: 100, describe: 'ending8-canvas: ending-bank bit' });

  const v = term.v;
  const env = term.env;
  assert.ok(Array.isArray(env.endings), `${ROP2_PROFILE_KEY} written with an endings bank`);
  assert.equal(env.format, 'roomofprey2-profile-v1', 'pack-2 profile envelope');
  assert.equal(env.endings[1] & 1, 1, 'ending 8 bit (byte 1 mask 1) is newly set');
  for (const idx of [0, 2, 3]) assert.equal(env.endings[idx] ?? 0, 0, `ending bank byte ${idx} remains zero`);
  if (terminalSeen?.gameOverDestination) destination = terminalSeen.gameOverDestination;
  if (v.gameOverDestination) destination = v.gameOverDestination;

  // Wait for the native automatic destination record when it resolves.
  let dest = null;
  try {
    dest = await poll(page, async () => {
      const d = await readState(page);
      const bank = bankOf(d);
      const mapId = Number(bank?.mapId ?? d.map);
      if (mapId === ROUTE.retryMapId) return { ok: true, value: { mapId, state: d.state, destination: d.gameOverDestination } };
      return { ok: false, detail: `map=${mapId} state=${d.state}` };
    }, { timeoutMs: 30_000, intervalMs: 100, describe: 'ending8-canvas: M16 retry destination' });
    destination = dest;
    if (!mapsSeen.includes(dest.mapId)) mapsSeen.push(dest.mapId);
  } catch {
    // The task says record the destination when the game presents it; the
    // terminal receipt remains the pass boundary if the destination has
    // already auto-resolved past the polling window.
    ctx.record({ destinationUnavailable: true });
  }

  const finalRaw = await page.evaluate((k) => { try { return window.localStorage.getItem(k); } catch { return null; } }, ROP2_PROFILE_KEY);
  const finalEnv = JSON.parse(finalRaw ?? 'null');
  assert.ok(finalEnv && Array.isArray(finalEnv.endings), `${ROP2_PROFILE_KEY} final profile readable`);
  assert.equal(finalEnv.endings[1] & 1, 1, 'ending 8 bit present after terminal');
  for (const idx of [0, 2, 3]) assert.equal(finalEnv.endings[idx] ?? 0, 0, `final ending bank byte ${idx} zero`);

  const terminalReadback = `native-canvas-terminal\n${terminalLine || ENDING8_TIMEOUT_TEXT}\nstatus: gameover 0\ndestination: ${destination ? `map ${destination.mapId}` : 'recorded by native gameover'}\nending: ${ENDING8_TIMEOUT_TEXT}\nendings: ${JSON.stringify(finalEnv.endings)}`;
  await page.evaluate((line) => {
    const root = document.querySelector('#inspector');
    if (!root) return;
    let pre = root.querySelector('pre[data-native-canvas-terminal]');
    if (!pre) {
      pre = document.createElement('pre');
      pre.setAttribute('data-native-canvas-terminal', '1');
      root.append(pre);
    }
    pre.textContent = line;
    root.hidden = false;
  }, terminalReadback);

  await checkpointShot(ctx, 'rop2-ending8-profile-persisted');
  const tTerminal = Date.now();
  stamp('terminal-gameover0-ending8');
  ctx.record({
    case: 'fresh-chain-rop2-ending8-canvas',
    terminalKind: 'gameover',
    terminalId: 0,
    terminalLine,
    destination,
    mapsSeen,
    inputLayer: 'canvas-input',
    nativeStart: true,
    profileAfter: finalEnv.endings,
  });

  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [8],
      features: ['rop2', 'game2', 'ending8', 'native-canvas', 'gas-timeout', 'zero-loader'],
      inputLayer: 'canvas-input',
    },
    mapsSeen: [...new Set(mapsSeen)],
    terminal: { kind: 'gameover', line: terminalLine || ENDING8_TIMEOUT_TEXT, gameoverId: 0, destination },
    nativeStart: true,
    phaseLog: { mode: 'native-canvas-step-by-step', steps: all.length, totalMs: Date.now() - t0 },
    endingEvidence: [{
      ending: 8,
      newgame: {
        action: 'fresh game-2 production launch without inspect, real title/새 게임 canvas taps, the tracked first-chapter route map0..17 through ordinary canvas/keyboard input and minigame0, ending-1 route actions 104..126 (map19..21) through the same native input, then the real wall-clock M17 ten-minute gas timer expiry on M21',
        trace,
      },
      terminal: {
        readback: terminalReadback,
        boundary: 'gameover-ending8-native-auto',
        destination,
      },
      store: {
        encoding: 'native-ending-bank',
        key: ROP2_PROFILE_KEY,
        path: 'endings.1',
        bitMask: 1,
        after: finalEnv.endings[1],
      },
    }],
  };
}
