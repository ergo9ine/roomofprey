/** RoP2 NATIVE-MENU disassemble driver (SURFACE job).
 *
 *  Replays the proven model G5/G7 hub walk (tests/rop2-nav.test.js) through
 *  the pack's OWN route-console verbs (`#rop2-door-go` = inspect/OK-key,
 *  `#rop2-use-go` = selectUseSlot, `#rop2-char-go` = charMenuSelect,
 *  `#rop2-dispatch-run` = raw dispatchEvent zone tap, `#rop2-mix-go` =
 *  combineSlots): scene-0 sweep + coin-arm gumball + owner box + copper merge
 *  + scene-1 walk + pipe-room chain. Then hands the run to the NATIVE raster
 *  item menu for the disassemble gesture.
 *
 *  The disassemble gesture itself is REAL mouse input only through the
 *  committed UI hit tests (`slotAt` / `popupRowAt` from src/ui/rop2/menu.js);
 *  the observable is the VM run bank (route `rop2BankJson` + the read-only QA
 *  checkpoint envelope): item 10 consumed, item 11 in the bag, cursor armed.
 */
import assert from 'node:assert/strict';
import { poll } from './helpers.mjs';
import { rop2Game2State } from './rop2-host-play.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import {
  closeRoP2NativeMenuMouse,
  drainRoP2ToIdleMouse,
  openRoP2ItemMenuMouse,
  readRoP2RunBank,
  roP2ItemPopupRowPoint,
  roP2ItemSlotPoint,
  tapMenuWaitConsumed,
  waitMenuFrame,
} from './rop2-surface-menu.mjs';

function routeState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      seq: d.rop2RouteSeq ?? null,
      error: d.rop2RouteError ?? null,
      bankJson: d.rop2BankJson ?? null,
      effects: d.rop2RouteEffects ?? null,
      map: d.rop2Map ?? null,
    };
  });
}

function bankOf(st, label) {
  assert.ok(st.bankJson, `${label}: no route bank published`);
  return JSON.parse(st.bankJson);
}

async function waitStep(ctx, beforeSeq, describe) {
  return poll(ctx.page, async () => {
    const st = await routeState(ctx.page);
    if (st.error) return { ok: false, detail: `route step failed: ${st.error}` };
    // 1bfaa24: the opening no longer publishes a synthetic seq, so the first
    // real verb's step starts from a NULL seq — a null `before` must wait for
    // the first REAL publish, never compare against 'null'.
    const want = beforeSeq === null ? null : String(beforeSeq);
    if (st.seq !== null && st.seq !== want) return { ok: true, value: st };
    return { ok: false, detail: `seq ${st.seq} != ${want ?? 'the first real step'}` };
  }, { timeoutMs: 60000, intervalMs: 80, describe });
}

async function typeNumber(ctx, fieldSel, value) {
  await ctx.page.click(fieldSel);
  await ctx.page.fill(fieldSel, '');
  await ctx.page.keyboard.type(String(value));
}

async function doorHit(ctx, eventId) {
  const before = (await routeState(ctx.page)).seq;
  await typeNumber(ctx, '#rop2-door-event', eventId);
  await ctx.page.click('#rop2-door-go');
  return waitStep(ctx, before, `door ${eventId}`);
}

async function useSlot(ctx, slot) {
  const before = (await routeState(ctx.page)).seq;
  await typeNumber(ctx, '#rop2-use-slot', slot);
  await ctx.page.click('#rop2-use-go');
  return waitStep(ctx, before, `use ${slot}`);
}

async function mixSlots(ctx, a, b) {
  const before = (await routeState(ctx.page)).seq;
  await typeNumber(ctx, '#rop2-mix-a', a);
  await typeNumber(ctx, '#rop2-mix-b', b);
  await ctx.page.click('#rop2-mix-go');
  return waitStep(ctx, before, `mix ${a}+${b}`);
}

async function charMenu(ctx, charId) {
  const before = (await routeState(ctx.page)).seq;
  await typeNumber(ctx, '#rop2-char-id', charId);
  await ctx.page.click('#rop2-char-go');
  return waitStep(ctx, before, `char ${charId}`);
}

async function dispatchTap(ctx, trigger, eventId) {
  const before = (await routeState(ctx.page)).seq;
  await typeNumber(ctx, '#rop2-dispatch-trigger', trigger);
  await typeNumber(ctx, '#rop2-dispatch-event', eventId);
  await ctx.page.click('#rop2-dispatch-run');
  return waitStep(ctx, before, `dispatch ${trigger}:${eventId}`);
}

/** The maze walk to the item-10 grant: the proven model G5/G7 hub walk
 *  (tests/rop2-nav.test.js `G5/G7 hub door opens IN-ENGINE`), scene-1 entries
 *  onward, verb-for-verb (`door` = inspect/OK-key trigger 2, `disp` = raw
 *  dispatchEvent(2,·) zone tap, `use` = selectUseSlot, `char` =
 *  charMenuSelect). Stops before the console `disasm` — the disassemble
 *  itself is the NATIVE menu gesture under test, never the console verb —
 *  and before the post-disassemble hub-door tail (char 2, doors 8/2). */
const PREFIX = [
  ['door', 9], ['use', 0], ['char', 1], ['door', 3], ['door', 3], ['door', 4],
  ['disp', [2, 11]], ['use', 0], ['char', 1], ['door', 4], ['door', 4], ['disp', [2, 11]],
  ['use', 0], ['door', 2], ['door', 6], ['use', 0], ['door', 5], ['disp', [2, 11]],
  ['char', 1], ['disp', [2, 13]], ['disp', [2, 13]], ['use', 0], ['door', 5],
  ['use', 0], ['door', 7],
];

/** Boot inspect game 2 and replay the prefix; resolves the bag slot holding
 *  item 10 (小さな box → disAsm 0 → item 11). */
export async function replayRoP2DisasmPrefix(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
  await poll(page, async () => {
    const st = await rop2Game2State(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
    return st.game === '2' && st.state === 'title' && st.startBtn
      ? { ok: true, value: st } : { ok: false, detail: `title: ${st.state}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
  await page.click('#rop2-start');
  // 1bfaa24: the opening PLAYS through the pump (49 textboxes / 1 select /
  // 3 popups) and is answered by input; it no longer publishes a synthetic
  // route seq (R-2 family — same rewire as the fast/nav/hub drivers). The
  // route console's numbering starts at the first real verb (door) below.
  const played = await rop2PlayOpeningToMap0(ctx, {
    tap: async (x, y, l) => {
      const box = await page.locator('#game').boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, `${l}: canvas rect unreadable`);
      await page.mouse.click(box.x + (x * box.width) / 240, box.y + (y * box.height) / 400);
      ctx.record({ click: l, logical: { x, y } });
    },
  });
  assert.equal(played.dialogues, 49, `the opening played 49 distinct textboxes (${played.dialogues})`);
  assert.equal(played.selects, 1, 'the opening answered the op65 select once');
  assert.equal(played.popups, 3, 'the opening dismissed the three popups');
  assert.equal(played.state.map, '0', 'new game ends the played opening at scene 0');
  // The route console publishes no bank until its first real verb (R-2 /
  // 1bfaa24 removed the synthetic `opening` step) — the first door below
  // publishes the scene-0 bank and the walk asserts from there.
  await poll(page, async () => {
    const st = await routeState(page);
    return st.seq === null && st.error === null ? { ok: true, value: st } : { ok: false, detail: `seq=${st.seq} error=${st.error}` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: 'route console mounted, no synthetic opening step' });
  let st = null;

  // PROLOGUE (model G1 `G1 new-game door walk`, tests/rop2-nav.test.js):
  // doors 2,1,3..19 gather the coin (0, F2 op31[0]) + small key (1, F3
  // op31[1]). Picks: opening [2,3]->0, door-1 [4,5]->1 (F28, the model
  // answer), door-19 [2,3]->0 spare.
  await page.fill('#rop2-route-picks', '0,1,0,0,0,0,0,0,0,0,0,0');
  await page.click('#rop2-picks-set');
  const trace = [];
  const note = (what, b) => trace.push({
    step: what, map: b.mapId, inv: [...(b.inventory ?? [])],
    bit6: ((b.events?.[0] ?? 0) >> 6) & 1, bit7: ((b.events?.[0] ?? 0) >> 7) & 1,
    select: [...(b.select ?? [])], keywords: [...(b.keywords ?? [])],
  });
  // The synthetic `opening` route step is gone (R-2 / 1bfaa24): the console
  // publishes no bank until the first real verb, so record the PLAYED opening
  // from its own result instead of a route step that no longer exists.
  note('opening', { mapId: Number(played.state.map), inventory: [], events: [], select: [], keywords: [] });
  for (const ev of [2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) {
    const done = await doorHit(ctx, ev);
    note(`door:${ev}`, bankOf(done, `door${ev}`));
  }
  ctx.record({ prologueTrace: trace });
  let pre = bankOf(await routeState(page), 'prologue-sweep');
  ctx.record({ prologueSweepBank: { inventory: pre.inventory, map: pre.mapId } });
  // Gumball + owner (model G1, same file as above — NOT a special case: this
  // is the script's own chain). A door-only sweep can never grant item 2:
  // chunk 14's F21 arm needs event bit 1 set AND no cursor (branch 1
  // cursorTypeEq(1) would steal to F23, branch 2 defaultSwTriple(1) needs the
  // bit), and chunk 17 is not hotspot-bound — it only runs via F21's op21
  // park-and-dispatch. So: arm the coin (item 0) through the console use verb,
  // event 13 item-0-use runs F19 (useItemEq(0): consumes the coin via op30,
  // disarms the cursor, latches event bit 1), then event 14 runs F21 whose
  // op65 select [6,7] auto-dispatches chunk 17 -> F29/F30 op31[2]: the box.
  assert.ok(pre.inventory.includes(0) && pre.inventory.includes(1),
    `sweep holds coin 0 + small key 1 (${JSON.stringify(pre.inventory)})`);
  st = await useSlot(ctx, pre.inventory.indexOf(0));
  note('use:coin', bankOf(st, 'use-coin'));
  st = await doorHit(ctx, 13);
  note('door:13', bankOf(st, 'door13'));
  await page.fill('#rop2-route-picks', '1,1,1');
  await page.click('#rop2-picks-set');
  st = await doorHit(ctx, 14);
  note('door:14', bankOf(st, 'door14'));
  pre = bankOf(st, 'prologue');
  ctx.record({ prologueBank: { inventory: pre.inventory, map: pre.mapId } });
  // No item asserts here: the CASE owns the gate (items 1+2 land at HEAD via
  // the gumball/owner steps above). This helper only replays + reports; the
  // rest of the G5 walk (merge 1+2, door 4 x2 -> scene 1, PREFIX verbs to
  // the item-10 grant) is staged below. If the box is still missing the
  // helper returns the honest prologue bank and the case fails precisely.
  if (!pre.inventory.includes(2) || !pre.inventory.includes(1)) {
    return { bank: pre, slot10: -1 };
  }
  const merged = await mixSlots(ctx, pre.inventory.indexOf(1), pre.inventory.indexOf(2));
  assert.equal(bankOf(merged, 'merge').cursorType, 1, 'merge armed the item cursor (Cursor_setItemCursor mode byte 1)');
  assert.equal(bankOf(merged, 'merge').useData[0], 3, 'merge result type is the copper key 3 (useData[0], not cursorType)');
  await doorHit(ctx, 4);
  st = await doorHit(ctx, 4);
  assert.equal(bankOf(st, 'scene1').mapId, 1, 'prologue door walked into scene 1');

  // PREFIX: the model maze's selects (all answered 1, the model picks) then
  // the verb chain to the item-10 grant.
  await page.fill('#rop2-route-picks', '1,1,1,1,1');
  await page.click('#rop2-picks-set');
  for (const [kind, arg] of PREFIX) {
    if (kind === 'door') st = await doorHit(ctx, arg);
    else if (kind === 'use') st = await useSlot(ctx, arg);
    else if (kind === 'char') st = await charMenu(ctx, arg);
    else if (kind === 'disp') st = await dispatchTap(ctx, arg[0], arg[1]);
    else throw new Error(`bad prefix verb ${kind}`);
  }
  const held = bankOf(st, 'prefix-end');
  // The item-10 slot is resolved by the CASE (not asserted here): this helper
  // returns the honest bank and lets the case fail precisely if the box is
  // still missing.
  const slot = held.inventory.indexOf(10);
  ctx.record({ disasmPrefix: { map: held.mapId, inventory: held.inventory, slot10: slot, trace } });
  return { bank: held, slot10: slot };
}

/** Poll until the ItemPop cursor sits on `want` (`popupSel === want` in the
 *  published menu paint). `leafMeta` does not mirror `popupSel` on every
 *  build, so when no such field is published the already-consumed row tap
 *  plus one menu frame is the fallback proof the move was painted. */
async function waitPopupSel(ctx, want, label) {
  const start = Date.now();
  return poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      let paint = null;
      try { paint = d.rop2MenuPaint ? JSON.parse(d.rop2MenuPaint) : null; } catch { paint = null; }
      return {
        popupSel: paint?.meta?.popupSel ?? paint?.popupSel ?? paint?.leaf?.meta?.popupSel ?? null,
        popup: d.rop2MenuPopup ?? '',
      };
    });
    if (v.popupSel === want) return { ok: true, value: v };
    if (v.popupSel === null && v.popup === 'open' && Date.now() - start > 180) {
      return { ok: true, value: v };
    }
    return { ok: false, detail: `popupSel ${v.popupSel} popup ${v.popup}` };
  }, { timeoutMs: 8000, intervalMs: 60, describe: `${label}: ItemPop cursor on row ${want} (popupSel ${want})` });
}

/** REAL disassemble through the native item menu: open by softkey, item leaf,
 *  tap the item-10 slot twice (ItemPop), tap row 2 (분해) twice, close.
 *  Returns the post-gesture banks. */
export async function disassembleRoP2ViaNativeMenuMouse(ctx, slotIndex, label) {
  await openRoP2ItemMenuMouse(ctx, label);
  const s = roP2ItemSlotPoint(slotIndex);
  const row2 = roP2ItemPopupRowPoint(2);
  await tapMenuWaitConsumed(ctx, s.x, s.y, `${label}:slot-a`);
  // slotIndex 0 is already selected on Item leaf open, so slot-a may open
  // ItemPop at once; only send slot-b when it merely moved the cursor.
  const afterFirst = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
  if (afterFirst !== 'open') {
    await tapMenuWaitConsumed(ctx, s.x, s.y, `${label}:slot-b`);
  }
  await poll(ctx.page, async () => {
    const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return v === 'open' ? { ok: true, value: v } : { ok: false, detail: v };
  }, { timeoutMs: 8000, intervalMs: 60, describe: `${label}: ItemPop open` });
  // S22-07: pass a rendered menu frame that consumes the slot tap's _tPoint
  // before row2-a, or row2-a drops as menu:touch-dropped.
  await waitMenuFrame(ctx, `${label}:row2-frame`);
  // First row-2 tap selects 분해 (popupSel 0 -> 2), the second confirms the
  // native intent (ItemPop_processItemDisAsm 0x57e4c path). Pace the confirm
  // on the selection actually landing (popupSel === 2), never a blind burst.
  await tapMenuWaitConsumed(ctx, row2.x, row2.y, `${label}:row2-a`);
  await waitPopupSel(ctx, 2, `${label}:row2-selected`);
  await tapMenuWaitConsumed(ctx, row2.x, row2.y, `${label}:row2-b`);
  await ctx.page.waitForTimeout(280);
  const st = await rop2Game2State(ctx.page);
  assert.ok(!st.menuError, `${label}: the native disassemble gesture errored: ${st.menuError}`);
  await closeRoP2NativeMenuMouse(ctx, label);
  await drainRoP2ToIdleMouse(ctx, { label: `${label}:post` });
  return readRoP2RunBank(ctx, `${label}:bank`);
}
