/** RoP2 native-MENU / item-flow browser drivers (SCENARIOS owner, RoP2 P2 job).
 *
 *  REAL mouse input only (logical 240x400 points mapped through the CURRENT
 *  canvas box). The mouse path is used deliberately: the committed world-tap
 *  helper's exact `lx,ly` softkey match is off-by-one when the canvas box is
 *  fractional (the inspect route console makes it so) — a tap that lands is
 *  read back from `dataset.rop2WorldTap` instead of trusting a coordinate echo.
 *
 *  Every point is DERIVED from the committed surface modules, never guessed:
 *   - hotspot rectangles come from the staged scenario (`roP2WorldScene`) and
 *     are projected with the frozen `roP2WorldTapPoint` / `roP2WorldCamera`;
 *   - item grid cells and ItemPop rows are found by scanning the exported
 *     native hit tests `slotAt` / `popupRowAt` / `stripTabAt`;
 *   - the softkey/MENU door band is the cited idle right zone (216,390)
 *     (`GameFrame_checkTouchPoint`, same point the committed cases tap).
 *
 *  Observable outputs are the host's own dataset mirrors: `rop2WorldTap`,
 *  `rop2Menu*`, `rop2QsEnvelope` (the QA checkpoint envelope is a READ-ONLY
 *  observation of the live run — it writes localStorage only, never the VM).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { poll } from './helpers.mjs';
import { rop2Game2State } from './rop2-host-play.mjs';
import {
  readRoP2WorldNav, roP2WorldCamera, roP2WorldScene, roP2WorldTapPoint,
  roP2WaitOkDispatch, roP2WaitOkIdle, roP2LastOkSeq,
} from './rop2-world-tap.mjs';
import { popupRowAt, slotAt, stripTabAt, topTabAt } from '../../src/packs/rop2/ui/menu.js';
import { loadRoP2Content } from '../../src/packs/rop2/resources/catalogs.js';
import { loadRoP2Scenario } from '../../src/packs/rop2/core/scenario.js';

const root = new URL('../..', import.meta.url);
let contentCache = null;
let scenarioCache = null;

/** The staged scenario (scene-keyed strings/functions), loaded once. */
export function roP2ScenarioModel() {
  if (scenarioCache) return scenarioCache;
  scenarioCache = loadRoP2Scenario(JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets2/maps.json', root)), 'utf8')));
  return scenarioCache;
}

/** Resolve one staged scene string id (real dialogue/select label text). */
export function roP2SceneString(sceneId, textId) {
  const scene = roP2ScenarioModel().byScene.get(sceneId);
  const entry = (scene?.strings?.entries ?? []).find((e) => e.id === textId);
  return entry ? String(entry.text ?? '') : null;
}

/** The staged content.json index (real item/keyword/text-bank strings), loaded
 *  once. Browser cases compare the published paint text against THIS, never a
 *  hardcoded literal. */
export function roP2ContentModel() {
  if (contentCache) return contentCache;
  const raw = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets2/content.json', root)), 'utf8'));
  contentCache = loadRoP2Content(raw);
  return contentCache;
}

/** One real mouse click at a logical 240x400 frame point (current box). */
export async function clickRoP2Logical(ctx, lx, ly, label) {
  assert.ok(lx >= 0 && lx <= 240 && ly >= 0 && ly <= 400, `${label}: logical point (${lx},${ly}) outside 240x400`);
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable`);
  await ctx.page.mouse.click(box.x + (lx * box.width) / 240, box.y + (ly * box.height) / 400);
  ctx.record({ click: label, logical: { x: lx, y: ly } });
}

/** Derive the first logical point whose committed hit test returns `want`. */
function pointWhere(scan, want, label) {
  for (let y = scan.y0; y <= scan.y1; y += 1) {
    for (let x = scan.x0; x <= scan.x1; x += 1) {
      if (scan.hit(x, y) === want) return { x, y };
    }
  }
  throw new Error(`${label}: no reachable point for ${want} in the committed geometry`);
}

export function roP2ItemSlotPoint(idx) {
  return pointWhere({ x0: 30, x1: 209, y0: 100, y1: 199, hit: slotAt }, idx, `item slot ${idx}`);
}
export function roP2ItemPopupRowPoint(row) {
  return pointWhere({ x0: 60, x1: 179, y0: 200, y1: 340, hit: popupRowAt }, row, `ItemPop row ${row}`);
}
export function roP2MenuStripTabPoint(tab) {
  return pointWhere({ x0: 0, x1: 239, y0: 189, y1: 209, hit: stripTabAt }, tab, `strip tab ${tab}`);
}
/** Top tab row (native `zones.topTabs`, y 0..24) point for tab 0..5. */
export function roP2MenuTopTabPoint(tab) {
  return pointWhere({ x0: 0, x1: 239, y0: 0, y1: 24, hit: topTabAt }, tab, `top tab ${tab}`);
}

/** Tap a scenario hotspot through the real mouse path and assert the published
 *  verdict names exactly (kind, eventId). Re-derives camera each attempt. */
export async function tapRoP2HotspotMouse(ctx, scene, kind, eventId, { label = 'menu-surface' } = {}) {
  const candidates = [...scene.doors, ...scene.objects, ...scene.zones]
    .filter((h) => h.kind === kind && h.eventId === eventId && (h.w ?? 0) > 0 && (h.h ?? 0) > 0);
  assert.ok(candidates.length > 0, `${label}: scene ${scene.sceneId} has no ${kind}/${eventId} hotspot`);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, scene.sceneId, `${label}: live world anchor is map ${nav.cursor.mapId}, not ${scene.sceneId}`);
    let point = null;
    for (const rect of candidates) {
      point = roP2WorldTapPoint(rect, nav.cursor, roP2WorldCamera(nav));
      if (point) break;
    }
    assert.ok(point, `${label}: ${kind}/${eventId} unreachable from the painted window`);
    await roP2WaitOkIdle(ctx, `${label}:${kind}${eventId}`); // a touch during the OK motion is swallowed (@0x3162c)
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await clickRoP2Logical(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    const got = await poll(ctx.page, async () => {
      const n = await readRoP2WorldNav(ctx);
      if ((n.tap?.okSeq ?? 0) > beforeSeq && n.tap?.type === 'hotspot' && n.tap.kind === kind && n.tap.eventId === eventId) return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ tap: n.tap, verb: n.verb }) };
    }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: ${kind}/${eventId} tap landed` }).catch(() => null);
    // the latched verb dispatches when the OK motion ends (Cursor_doingOkKey)
    if (got) return roP2WaitOkDispatch(ctx, got.tap, `${label}:${kind}${eventId}`);
  }
  throw new Error(`${label}: hotspot ${kind}/${eventId} never resolved through the mouse path`);
}

/** Advance player-owned waits with real input until the room is idle:
 *  dialogue/popup -> one centre click; select -> one native OK key (the
 *  select adapter confirms the cursor row). Pump-owned waits just settle. */
export async function drainRoP2ToIdleMouse(ctx, { label = 'menu-drain', maxSteps = 60 } = {}) {
  const page = ctx.page;
  for (let i = 0; i < maxSteps; i += 1) {
    const st = await rop2Game2State(page);
    if (st.state === 'idle') { await page.waitForTimeout(160); const again = await rop2Game2State(page); if (again.state === 'idle') return again; }
    if (st.state === 'wait:select') {
      await page.keyboard.press('Enter');
      // one confirm only: the close fade keeps wait:select for ~16 frames, and a
      // second confirm throws 'choice already confirmed' (native gate).
      await poll(page, async () => {
        const v = await rop2Game2State(page);
        return v.state !== 'wait:select' ? { ok: true, value: v.state } : { ok: false, detail: v.state };
      }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: select resolved` });
      continue;
    }
    if (st.state === 'wait:dialogue' || st.state === 'wait:popup') {
      await clickRoP2Logical(ctx, 120, 200, `${label}:${st.state}-${i}`);
      await page.waitForTimeout(150);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: room never returned to idle`);
}

/** Open the NATIVE raster menu (idle MENU softkey zone) on its item leaf.
 *  cf12436 renumbered the six leaves to [item,char,keyword,map,opt,sys]
 *  with the overview OUTSIDE (state.overview): GameMenu_checkTouchPoint
 *  0x4723c zone i selects elem i-1 (`sub r3,r5,#1` 0x472b4), so the ITEM
 *  leaf sits at strip ZONE 1 (elem 0 -> ItemMenu_OnMsgOpen 0x58b4c, tail
 *  0x47488). The old pin tapped zone 2 and polled menuTab '1' believing
 *  that still named 'item' — post-renumber it lands on the char leaf, so
 *  the leaf is verified by the PAINT'S tabKey, never by the tab number. */
export async function openRoP2ItemMenuMouse(ctx, label) {
  await clickRoP2Logical(ctx, 216, 390, `${label}:menu-open`);
  await poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: st.menu };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: MENU softkey opened the native menu` });
  const tab = roP2MenuStripTabPoint(0);
  await clickRoP2Logical(ctx, tab.x, tab.y, `${label}:strip-tab-item`);
  await poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    let tabKey = null;
    try { tabKey = JSON.parse(st.menuPaint ?? 'null')?.tabKey ?? null; } catch { tabKey = null; }
    return st.menuTab === '0' && tabKey === 'item'
      ? { ok: true, value: st } : { ok: false, detail: `tab ${st.menuTab} key ${tabKey}` };
  }, { timeoutMs: 10000, intervalMs: 60, describe: `${label}: item leaf` });
}

async function waitItemPopOpen(ctx, label) {
  await poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 60, describe: `${label}: ItemPop open by the second slot tap` });
}

/** Ack a result notice and walk leaf -> overview -> closed (mouse only). */
export async function closeRoP2NativeMenuMouse(ctx, label) {
  await clickRoP2Logical(ctx, 120, 200, `${label}:notice-ack`);
  await ctx.page.waitForTimeout(220);
  await clickRoP2Logical(ctx, 120, 395, `${label}:cancel-leaf`);
  await ctx.page.waitForTimeout(260);
  await clickRoP2Logical(ctx, 120, 395, `${label}:cancel-overview`);
  await poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: native menu closed` });
}

/** ARM inventory slot `slotIndex` (ItemPop row 0 = use -> selectUseSlot ->
 *  Cursor_setItemCursor). The menu closes itself on the intent. */
export async function armRoP2UseViaNativeMenuMouse(ctx, slotIndex, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const s = roP2ItemSlotPoint(slotIndex);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-a`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, s.x, s.y, `${label}:slot-b`);
  await waitItemPopOpen(ctx, label);
  const use = roP2ItemPopupRowPoint(0);
  await clickRoP2Logical(ctx, use.x, use.y, `${label}:row-use`);
  await poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: use confirmed, menu closed` });
  await drainRoP2ToIdleMouse(ctx, { label: `${label}:drain` });
}

/** REAL combine through the native item menu: slot 0 twice (ItemPop) ->
 *  row 1 (조합) twice (arm held) -> slot 1 twice (partner -> combineSlots) ->
 *  close. No facade, no VM write by the driver. */
export async function combineRoP2ViaNativeMenuMouse(ctx, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const a = roP2ItemSlotPoint(0);
  const b = roP2ItemSlotPoint(1);
  const row1 = roP2ItemPopupRowPoint(1);
  await clickRoP2Logical(ctx, a.x, a.y, `${label}:slot-0a`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, a.x, a.y, `${label}:slot-0b`);
  await waitItemPopOpen(ctx, label);
  await clickRoP2Logical(ctx, row1.x, row1.y, `${label}:row1-a`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, row1.x, row1.y, `${label}:row1-b`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, b.x, b.y, `${label}:slot-1a`);
  await ctx.page.waitForTimeout(240);
  await clickRoP2Logical(ctx, b.x, b.y, `${label}:slot-1b`);
  await ctx.page.waitForTimeout(280);
  const st = await rop2Game2State(ctx.page);
  assert.ok(!st.menuError, `${label}: the native combine gesture errored: ${st.menuError}`);
  await closeRoP2NativeMenuMouse(ctx, label);
  await drainRoP2ToIdleMouse(ctx, { label: `${label}:post` });
}

/** Read-only run bank observation: the QA checkpoint envelope publishes the
 *  live `bankView` (inventory, cursorType, useData, select bytes...). Requires
 *  room idle (exportCheckpoint's stable-idle gate). */
export async function readRoP2RunBank(ctx, label) {
  await poll(ctx.page, async () => {
    const st = await rop2Game2State(ctx.page);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
  }, { timeoutMs: 12000, intervalMs: 80, describe: `${label}: idle before QA save` });
  await ctx.page.click('#rop2-qs-save');
  return poll(ctx.page, async () => {
    const raw = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2QsEnvelope ?? '');
    let bank = null;
    try { bank = JSON.parse(raw).bank; } catch { bank = null; }
    return bank && Array.isArray(bank.inventory) ? { ok: true, value: bank } : { ok: false, detail: raw.slice(0, 120) };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: QA envelope bank` });
}