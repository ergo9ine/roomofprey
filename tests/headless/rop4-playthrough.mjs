/** RoP4 (game pack 4) honest playthrough attempt: title screen -> ending 12.
 *
 *  STATUS: NOT REGISTERED and stale - written against the retired page surfaces (rop4Route / rop4ItemPopup datasets, legacy `dialogue:*`
 *  dispatch words, page-side QTE / battle / inventory verbs); it fails at its first stage on the native frames. Re-basing on the native frame presenter remains tracked separately.
 *
 *  Lane-owned isolated case module (RoP4 playthrough job). Load with:
 *    QA_HEADLESS_CASES=tests/headless/rop4-playthrough.mjs
 *
 *  Corpus rationale (see .analysis/rop4/spec-play/route-choice.md): ending 12
 *  (scene 51, chunk F6, op26 -> op111[12] adjacent death shape) is the single
 *  shortest REAL route — unconditional tap-verb arrival, 3 corpus steps with
 *  a vacuous gate, on the only multi-map corridor ever driven browser-live.
 *
 *  Drive discipline (the whole point of this module):
 *  - title shell buttons via real DOM clicks (a player taps them);
 *  - gameplay ONLY via real canvas pointer taps at logical 400x240 coords
 *    (page.mouse through the host pointerdown path) and real key events;
 *  - NO enterScene, NO dispatchEvent, NO runToIdle, NO respondSelect,
 *    NO respondRoute, NO resolveQte, NO resolveGameOver, NO seeded save,
 *    NO direct VM placement of any kind.
 *  - page.evaluate is used ONLY for read-only observation (dataset oracle,
 *    currentSceneId, session.mapId/wait, effect-type tallies, and a pure
 *    tapAt coordinate survey to find hotspot centres — tapAt mutates
 *    nothing; every drive tap goes through the real mouse path).
 *
 *  The case claims NO ending and carries NO endingEvidence entry: unless the
 *  ending SCREEN mounts with its unlock written through real input alone,
 *  there is nothing to claim. A walk that names where real input stops is
 *  the passing result here. [p4-H7] frontier (real input: DOM title clicks,
 *  walk-taps at logical 400x240, real keys — no enterScene/dispatchEvent/
 *  respondRoute/dismissItemPopup/resolveQte anywhere): past the boot room's
 *  held opening dialogue (tapped off through the product textbox branch),
 *  through the F25 exit and the walked 163 -> 176 -> 28 hops, the ANSWERED
 *  route park (real bar tap, dispatch 255:1), the map-1 itemPopup parks
 *  (op117 profile 10, op114 keyword 30 — each proven no-auto-dismiss by the
 *  off-bar miss probe, released by real dismiss-bar taps), the cond-11
 *  re-probe, and the QTE door cond 7: with guards {keyword12:0, useItem:-1,
 *  cursorType:0, sw40:0} the native C7 default arm F7 fires (keyword-29
 *  popup dismissed by a real bar tap, sw79 latched), draining to room idle.
 *  The walk then reached the map-1 room idle with no exit under H7's
 *  reading (surveyed cond taps, F30 -> 22 held by event 39, "item 4 with
 *  zero granters"). [p4-H8] RE-DERIVED THE WALL: it was the INVENTORY MENU.
 *  The native re-tap USE arm (Inventory::onReleasedComponent
 *  @0xa36dc-@0xa3758 -> ChangeItemOccurEvt @0xa11c4 -> Cursor::ChangeItem
 *  @0x5f4d8 -> GameData::ChangeUseItem @0x93790 + cursorType 1 @0x5f504)
 *  writes the useItemEq cells without any script token, and item 4 — the
 *  head of the item-3 chain — is granted by the MERGE recipe (SelectButton
 *  @0xa30f8 btn1 -> RunMerge @0xa2d20 -> Item::ProcessItemMerge @0xa4208;
 *  served recipe 0 = items 1+2 -> 4). With the port's op47/op15 deselect
 *  now mirroring the native cursor unlock (@0x9371c -> @0x5f0e4 -> @0x5f164,
 *  [p4-H8]), section (3e2) drives the whole chain with REAL menu + walk
 *  taps — C8 item 1, USE -> F43 QTE -> F41 (event 37), C9 item 136, USE ->
 *  F4 (event 38), C8 items 1+2, MERGE -> item 4, USE -> F49 QTE -> F47
 *  (item 3), USE -> C7/F9 -> keyword 12 -> F44 QTE -> F45 EVENT 39 — and
 *  the (3g) door walks out: op80 1 -> 22. Ending 12's host scene 51 still
 *  sits beyond scene 22 (the 46 leg is untried by real input); the walk
 *  claims NO ending and carries NO endingEvidence entry — every arm is
 *  observed read-only and recorded, never seeded.
 *
 *  Route-select extension (op41 affordance): when the walk parks on the
 *  route menu (wait 'route'), the native route frame (src/ui/rop4/routehost.js,
 *  the shipped EventMgr route screen) publishes its buttons as a dataset
 *  table (`canvas.dataset.rop4Route`, once the open flash ended; bar k =
 *  the OK button for the highlighted option, the arrows for the others).
 *  The walk reads that table (read-only observation) and answers the park
 *  with a REAL canvas tap on the OK button through the mouse path — the
 *  frame commits the answer after its fade out and the product dispatches
 *  respondRoute, never this module.
 *
 *  Rules honored: node assert + Playwright page API only; throw on failed
 *  assertions; no fabricated pass/skipped state; structured numbers only
 *  (no image is ever opened — screenshots are written as artifacts only).
 */

import assert from 'node:assert/strict';
import { tapFrontControl } from './rop4-front.mjs';

import { resolveRoP4SelectSlot } from '../../src/packs/rop4/presentation/render/dialogue.js';

import {
  checkpointShot,
  poll,
} from './helpers.mjs';

function rop4Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop4-shell');
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null,
      rop4State: d.rop4State ?? null,
      rop4Phase: d.rop4Phase ?? null,
      rop4Scene: d.rop4Scene ?? null,
      rop4Map: d.rop4Map ?? null,
      rop4Wait: d.rop4Wait ?? null,
      rop4Wall: d.rop4Wall ?? null,
      rop4Parked: d.rop4Parked ?? null,
      rop4Tap: d.rop4Tap ?? null,
      rop4TapDispatch: d.rop4TapDispatch ?? null,
      rop4TapError: d.rop4TapError ?? null,
      rop4Ending: d.rop4Ending ?? null,
      rop4Route: d.rop4Route ?? null,
      // [p4-H8] the menu/inventory frame latches the item-chain drive reads.
      rop4Menu: d.rop4Menu ?? null,
      rop4Inventory: d.rop4Inventory ?? null,
      rop4InventoryCursor: d.rop4InventoryCursor ?? null,
      rop4InventoryPhase: d.rop4InventoryPhase ?? null,
      rop4SceneError: d.rop4SceneError ?? null,
      shell: Boolean(shell && !shell.hidden),
      controls: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')]
          .filter((b) => !b.disabled).map((b) => b.getAttribute('data-rop4-control'))
        : [],
    };
  });
}

async function clickRoP4Control(ctx, label) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  await tapFrontControl(ctx.page, label, () => ctx.page.click(sel, { timeout: 3000 }));
  ctx.record({ rop4Control: label });
}

/** Real canvas tap at a logical 400x240 point (host scales to CSS rect). */
async function tapRoP4Canvas(ctx, lx, ly, tag) {
  const pt = await ctx.page.evaluate(([x, y]) => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    return {
      px: rect.left + ((x + 0.5) * rect.width) / 400,
      py: rect.top + ((y + 0.5) * rect.height) / 240,
    };
  }, [lx, ly]);
  await ctx.page.mouse.click(pt.px, pt.py);
  ctx.record({ rop4RealTap: { tag, lx, ly } });
}

/**
 * [p4-H7] World-tap WALK (finger drag, not a click): since [p4-H3] the world
 * cursor is NO-WARP on press (`pressCursor4` re-bases the anchor,
 * `MoveTouchXY @0x6030c` carries only the finger delta) and
 * `PressOkKey @0x5f178` confirms AT THE CURSOR CELL — a zero-delta click can
 * only ever re-confirm the cell the cursor rests on. A player reaching a far
 * hotspot DRAGS: press at the cursor's own cell, walk 1:1 to the target,
 * release there (cursor lands exactly on the target). Real mouse events
 * only; the cursor read is observation (`_rop4Host.cursor()`).
 */
async function walkRoP4Canvas(ctx, lx, ly, tag) {
  const { page } = ctx;
  const cur = await page.evaluate(() => {
    const h = document.getElementById('rop4-shell')._rop4Host;
    const c = h?.cursor?.() ?? null;
    return c ? { x: c.x, y: c.y } : null;
  });
  if (!cur) throw new Error(`${tag}: no stepped cursor session`);
  const pts = await page.evaluate(([[ax, ay], [bx, by]]) => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const W = Number(canvas.width) || 400;
    const H = Number(canvas.height) || 240;
    return {
      p: { x: rect.left + ((ax + 0.5) * rect.width) / W, y: rect.top + ((ay + 0.5) * rect.height) / H },
      r: { x: rect.left + ((bx + 0.5) * rect.width) / W, y: rect.top + ((by + 0.5) * rect.height) / H },
    };
  }, [[cur.x, cur.y], [lx, ly]]);
  await page.mouse.move(pts.p.x, pts.p.y);
  await page.mouse.down();
  await page.mouse.move(pts.r.x, pts.r.y, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(() => {
    const h = document.getElementById('rop4-shell')._rop4Host;
    const c = h?.cursor?.() ?? null;
    return c ? { x: c.x, y: c.y } : null;
  });
  ctx.record({ rop4RealWalk: { tag, from: cur, to: { x: lx, y: ly }, landed: after } });
}

/**
 * Advance dialogue parks with REAL confirm taps through the product
 * textbox branch (app.js `wait==='dialogue'` arm: KeyPressedInTextBox
 * @0x85874 two-phase — page turn `dialogue:page-*`, then advanceDialogue
 * `dialogue:advance`). A player tapping through the opening dialogue does
 * exactly this; no VM verb is ever called from here.
 */
async function advanceRoP4Dialogues(ctx, tag, maxPresses = 40) {
  const presses = [];
  for (let i = 0; i < maxPresses; i += 1) {
    const st = await rop4Observe(ctx.page);
    if (st.wait !== 'dialogue') return { presses, stopWait: st.wait };
    await tapRoP4Canvas(ctx, 200, 120, `${tag}-dlg-${i}`);
    const after = await poll(ctx.page, async () => {
      const o = await rop4Oracle(ctx.page);
      if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
      return o.rop4TapDispatch != null
        && (String(o.rop4TapDispatch).startsWith('dialogue:')
          || String(o.rop4TapDispatch).startsWith('skip:'))
        ? { ok: true, value: o }
        : { ok: false, detail: `dialogue tap unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} dialogue advance ${i}` });
    presses.push({ dispatch: after.rop4TapDispatch, tap: after.rop4Tap, error: after.rop4TapError ?? null });
    if (after.rop4TapError) return { presses, stopWait: after.rop4Wait, tapError: after.rop4TapError };
  }
  const fin = await rop4Observe(ctx.page);
  return { presses, stopWait: fin.wait, budgetExhausted: true };
}

/** Read-only observation of the live browser VM (never a drive verb). */function rop4Observe(page) {
  return page.evaluate(() => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    const types = {};
    for (const e of boot.session.effects ?? []) {
      types[e?.type ?? '?'] = (types[e?.type ?? '?'] ?? 0) + 1;
    }
    const route = boot.session.route ?? null;
    return {
      scene: boot.currentSceneId,
      mapId: boot.session.mapId,
      wait: boot.session.wait,
      endingEffect: (boot.session.effects ?? []).some((e) => e?.type === 'ending'),
      effectTypes: types,
      route: route ? { routeId: route.routeId, count: route.count, dsts: [...route.dsts] } : null,
      routeBars: (() => {
        try {
          const raw = document.getElementById('game')?.dataset?.rop4Route ?? null;
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (!parsed || !Array.isArray(parsed.bars)) return null;
          return { routeId: parsed.routeId, count: parsed.count, bars: parsed.bars };
        } catch {
          return null;
        }
      })(),
      itemPopupBar: (() => {
        try {
          const raw = document.getElementById('game')?.dataset?.rop4ItemPopup ?? null;
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (!parsed || !parsed.bar) return null;
          return { opcode: parsed.opcode, kind: parsed.kind, id: parsed.id, bar: parsed.bar };
        } catch {
          return null;
        }
      })(),
      popupEffect: (() => {
        const fx = [...(boot.session.effects ?? [])].reverse().find((e) =>
          e?.type === 'itemGet'
          || (e?.type === 'keywordSwitch' && e?.popupFired)
          || (e?.type === 'profileSwitch' && e?.popupFired));
        if (!fx) return null;
        return { type: fx.type, id: fx.type === 'itemGet' ? fx.item : fx.id };
      })(),
      transitions: (boot.session.effects ?? [])
        .filter((e) => e?.type === 'transition')
        .map((e) => ({ from: e.mapId, to: e.targetMapId, via: e.via })),
      profileEndings: boot.session.profile
        ? [...(boot.session.profile.endings ?? [])] : null,
      // QTE-door guards (read-only: keyword 12 = C24 arm0 direct; cursor
      // + use-item = C7 arm0 -> F9 needs cursorType==1 && useData==3;
      // switch 40 = C7 arm3 -> F10, sole writer F46 the LOSE arm;
      // switch 79 = C7 arm4 -> F8, writer F7 the default arm; switches
      // 39/25 = C11 arms) + the live QTE prompt + sampled verdict.
      guards: (() => {
        const g = boot.session.game ?? {};
        const bit1 = (bank, id) => (((bank?.[id >> 3] ?? 0) >>> (id & 7)) & 1);
        const kw2 = (bank, id) => (((bank?.[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3);
        return {
          cursorType: g.cursorType ?? null,
          useItem: Array.isArray(g.useData) ? g.useData[0] : null,
          itemSlots: Array.isArray(g.itemSlots) ? [...g.itemSlots] : null,
          keyword12: kw2(g.keywordBytes4, 12),
          sw25: bit1(g.eventBytes, 25),
          sw37: bit1(g.eventBytes, 37),
          sw38: bit1(g.eventBytes, 38),
          sw39: bit1(g.eventBytes, 39),
          sw40: bit1(g.eventBytes, 40),
          sw79: bit1(g.eventBytes, 79),
        };
      })(),
      qte: (() => {
        const q = boot.session.qte ?? null;
        if (!q) return null;
        let region = null;
        try {
          const raw = document.getElementById('game')?.dataset?.rop4Qte ?? null;
          if (raw) {
            const parsed = JSON.parse(raw);
            region = parsed?.region ?? null;
          }
        } catch {
          region = null;
        }
        return {
          xPct: q.xPct, yPct: q.yPct, kind: q.kind, aux: q.aux,
          winEvt: q.winEvt, loseEvt: q.loseEvt, flag: q.flag, active: q.active,
          region,
        };
      })(),
      // [p4-H8] the select park (the scene-22 interrogation bars) + the
      // live canvas dims the product tap lane feeds resolveRoP4SelectSlot.
      select: (() => {
        const s = boot.session.select ?? null;
        if (!s || !Number.isInteger(s.opcode)) return null;
        return { opcode: s.opcode, id: s.id, options: s.options?.length ?? null };
      })(),
      dims: (() => {
        const c = document.getElementById('game');
        return { w: Number(c?.width) || 800, h: Number(c?.height) || 480 };
      })(),
      qteVerdict: (() => {
        const fx = [...(boot.session.effects ?? [])].reverse()
          .find((e) => e?.type === 'qteVerdict');
        if (!fx) return null;
        return { win: fx.win, event: fx.event, trigger: fx.trigger, kind: fx.kind, map: fx.mapId };
      })(),
    };
  });
}

/**
 * Pure coordinate survey: which logical points hit a chunk-resolving
 * placement (the only taps the host path would dispatch). tapAt is a pure
 * query — it dispatches nothing. Every returned point is then tapped FOR
 * REAL through the mouse path below.
 */
function rop4SurveyHits(page) {
  return page.evaluate(() => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    const seen = new Map();
    for (let gx = 10; gx < 400; gx += 10) {
      for (let gy = 10; gy < 240; gy += 10) {
        let tap;
        try {
          tap = boot.tapAt(gx, gy);
        } catch {
          continue;
        }
        if (tap?.tap?.kind === 'hit' && tap?.resolution?.status === 'chunk') {
          const key = `${tap.resolution.condId}`;
          if (!seen.has(key)) {
            seen.set(key, {
              condId: tap.resolution.condId, gx, gy,
              hit: tap.tap.hit ? `${tap.tap.hit.kind}#${tap.tap.hit.index}` : null,
            });
          }
        }
      }
    }
    return [...seen.values()];
  });
}

/* ---------------- [p4-H8] map-1 item-chain drive helpers ----------------
 * The H8 finding (see .analysis/rop4/audit/H8-reach.md): the wall was the
 * inventory MENU verbs — the native re-tap USE arm (`Inventory::
 * onReleasedComponent @0xa36dc-@0xa3758` -> `ChangeItemOccurEvt @0xa11c4`
 * -> `Cursor::ChangeItem @0x5f4d8` -> `GameData::ChangeUseItem @0x93790`
 * + cursorType 1 @0x5f504) and the MERGE recipe (`SelectButton @0xa30f8`
 * btn1 -> `SetInvenState(2) @0xa26d4` -> `RunMerge @0xa2d20` ->
 * `Item::ProcessItemMerge @0xa4208`, recipe 0 = items 1+2 -> item 4).
 * Item 4 has no script op48 granter BECAUSE the menu grants it. The door
 * then opens: F44 WIN -> F45 arms event 39 -> C11/F30 -> op80 -> 22. Every
 * helper below is a REAL mouse path (menu spot 382,204 / comp-8 381,78 and
 * the frame's own published rects — geometry observed from the datasets the
 * host publishes, never hand-typed pixels); no VM verb is ever called.
 */

/** Menu -> comp 8 -> the inventory frame, by real taps. */
async function openRoP4Inventory(ctx, tag) {
  const { page } = ctx;
  const already = await rop4Oracle(page);
  if (already.rop4Inventory === 'open') return already;
  await tapRoP4Canvas(ctx, 382, 204, `${tag}-menu-spot`);
  const menuOpen = await poll(page, async () => {
    const o = await rop4Oracle(page);
    if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
    return o.rop4Menu === 'open'
      ? { ok: true, value: o } : { ok: false, detail: `menu=${o.rop4Menu} tap=${o.rop4Tap}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} menu opens` });
  assert.ok(!menuOpen.tapError, `${tag}: menu-spot tap errors nothing (got ${menuOpen.rop4TapError})`);
  await tapRoP4Canvas(ctx, 381, 78, `${tag}-c8`);
  const opened = await poll(page, async () => {
    const o = await rop4Oracle(page);
    if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
    return o.rop4Inventory === 'open'
      ? { ok: true, value: o } : { ok: false, detail: `inventory=${o.rop4Inventory} tap=${o.rop4Tap}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} inventory opens` });
  assert.ok(!opened.tapError, `${tag}: c8 tap errors nothing (got ${opened.rop4TapError})`);
  return opened;
}

/** Parse the frame's published geometry datasets (host-published, read-only). */
async function roP4InventoryGeometry(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game').dataset;
    const cells = JSON.parse(d.rop4InventoryCells ?? '[]');
    const verbs = JSON.parse(d.rop4InventoryVerbs ?? '[]');
    return {
      cells,
      verbs,
      phase: d.rop4InventoryPhase ?? 'idle',
      cursor: d.rop4InventoryCursor === undefined ? null : Number(d.rop4InventoryCursor),
    };
  });
}

// Integer rect centers — the same convention the committed controls lane
// asserts (cell-0 of (97,46,39,30) centers at (116,61) = x + (w>>1)).
const rectCenter = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];

// [p4-H8] The prompt point the release arm accepts: the published tap
// REGION centre when the art resolved it (`qteTapRegion` over the staged
// blits, the @0x97e24 approximation), else the pct anchor point. The pct
// anchor alone can sit outside the region (the region stays on the anchor
// words per [H9]) — a tap there is the honest `outside-region` reject and
// the window times out to the LOSE verdict.
function roP4QteTapPoint(qte) {
  if (qte.region && Number.isInteger(qte.region.x)) {
    return [qte.region.x + (qte.region.w >> 1), qte.region.y + (qte.region.h >> 1)];
  }
  return [qte.xPct * 4, qte.yPct * 2.4];
}

/**
 * Answer a select park on bar 0 with ONE real canvas tap: the product tap
 * lane resolves the point through `resolveRoP4SelectSlot` (the committed
 * parametric pitch bands, live canvas dims) and releases via commitSelect4/
 * releaseSelect4 — the same path the mobile lane takes. The scan is the pure
 * resolver in NODE; only the winning point goes through the mouse path.
 */
async function roP4AnswerSelectBar0(ctx, tag) {
  const { page } = ctx;
  const st = await rop4Observe(page);
  if (!st.select || !Number.isInteger(st.select.opcode)) return { skipped: 'no-select-state' };
  const { w, h } = st.dims;
  let point = null;
  for (let y = 4; y < 240 && point === null; y += 4) {
    for (let x = 4; x < 400; x += 4) {
      let slot = -1;
      try {
        slot = resolveRoP4SelectSlot(st.select.opcode, x, y, w, h);
      } catch {
        slot = -1;
      }
      if (slot === 0) {
        point = { x, y };
        break;
      }
    }
  }
  if (point === null) return { skipped: `no-bar0-point-op${st.select.opcode}` };
  await tapRoP4Canvas(ctx, point.x, point.y, `${tag}-bar0`);
  const answered = await poll(page, async () => {
    const o = await rop4Oracle(page);
    if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
    return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('select:')
      ? { ok: true, value: o } : { ok: false, detail: `select unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
  }, { timeoutMs: 30000, intervalMs: 50, describe: `${tag} select bar0` });
  return {
    dispatch: answered.rop4TapDispatch,
    tap: answered.rop4Tap,
    tapError: answered.rop4TapError ?? null,
  };
}

/**
 * One settle round: answer dialogue (real confirm taps), itemPopup parks (real
 * bar taps), and QTE parks (real prompt-point taps derived from the live qte
 * session, WIN is whatever the product verdict samples). Stops at the first
 * wait nothing here answers — the caller records it honestly.
 */
async function settleRoP4Parks(ctx, tag, maxRounds = 90) {
  const { page } = ctx;
  const log = { dialogues: 0, popups: 0, qtes: [], rounds: 0 };
  for (let round = 0; round < maxRounds; round += 1) {
    const st = await rop4Observe(page);
    log.rounds = round;
    if (st.wait === 'showTitle') { // [P4-C27] op81's card ends by itself in 20 native frames (~0.66 s): wait, never answer
      await new Promise((r) => { setTimeout(r, 60); });
      continue;
    }
    if (st.wait === 'dialogue') {
      const adv = await advanceRoP4Dialogues(ctx, `${tag}-${round}`);
      log.dialogues += adv.presses.length;
      if (adv.tapError) return { ...st, stop: `dialogue-error:${adv.tapError}`, log };
      continue;
    }
    if (st.wait === 'itemPopup') {
      let parked = st;
      if (!parked.itemPopupBar) {
        try {
          const ready = await poll(page, async () => {
            const o = await rop4Observe(page);
            if (o.wait !== 'itemPopup') return { ok: true, value: { left: true, obs: o } };
            return o.itemPopupBar ? { ok: true, value: { left: false, obs: o } }
              : { ok: false, detail: 'bar table not yet published' };
          }, { timeoutMs: 8000, intervalMs: 100, describe: `${tag} popup bar ${round}` });
          if (ready.left) continue;
          parked = ready.obs;
        } catch {
          return { ...st, stop: `itemPopup-no-bar:popup-${st.popupEffect?.type ?? '?'}:${st.popupEffect?.id ?? '?'}`, log };
        }
      }
      if (!parked.itemPopupBar) return { ...st, stop: 'itemPopup-no-bar', log };
      const bar = parked.itemPopupBar.bar;
      await tapRoP4Canvas(ctx, bar.x + bar.w / 2, bar.y + bar.h / 2, `${tag}-dismiss-${round}`);
      const answered = await poll(page, async () => {
        const o = await rop4Oracle(page);
        if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
        return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
          ? { ok: true, value: o } : { ok: false, detail: 'dismiss unsettled' };
      }, { timeoutMs: 30000, intervalMs: 50, describe: `${tag} popup dismiss ${round}` });
      log.popups += 1;
      if (answered.tapError) return { ...st, stop: `dismiss-error:${answered.rop4TapError}`, log };
      continue;
    }
    if (st.wait === 'qte' && st.qte) {
      // [p4-H8] Press inside the window with ONE loop: the paint surface
      // publishes the tap region once the QTE art has resolved (the async
      // stage can miss the first presses — an `assets-unavailable` or
      // `outside-region` reject simply re-reads and re-presses while the
      // wait holds); the flag latch then rides the product finish tail.
      const presses = [];
      let left = false;
      for (let p = 0; p < 24; p += 1) {
        const s2 = await rop4Observe(page);
        if (s2.wait !== 'qte') { left = true; break; }
        if (!s2.qte) { left = true; break; }
        if (s2.qte.flag === true) continue; // latched — wait for the finish
        let pt = roP4QteTapPoint(s2.qte);
        if (!s2.qte.region) {
          const rr = await page.evaluate(() => {
            try {
              return JSON.parse(document.getElementById('game').dataset.rop4QteRegion ?? 'null');
            } catch {
              return null;
            }
          });
          if (rr && Number.isInteger(rr.x)) pt = [rr.x + (rr.w >> 1), rr.y + (rr.h >> 1)];
        }
        await tapRoP4Canvas(ctx, pt[0], pt[1], `${tag}-qte-${round}-${p}`);
        const echo = await rop4Oracle(page);
        presses.push({ tap: echo.rop4Tap, dispatch: echo.rop4TapDispatch });
        if (echo.rop4TapError) break;
      }
      const obsAfter = await rop4Observe(page);
      log.qtes.push({ presses: presses.length, verdict: obsAfter.qteVerdict ?? null, last: presses[presses.length - 1] ?? null });
      if (!left) return { ...st, stop: `qte-window-unpressed:${JSON.stringify(presses.slice(-1))}`, log };
      continue;
    }
    if (st.wait === 'select') {
      const a = await roP4AnswerSelectBar0(ctx, `${tag}-sel`);
      log.selects = (log.selects ?? 0) + 1;
      if (a.skipped) return { ...st, stop: `select-${a.skipped}`, log };
      if (a.tapError) return { ...st, stop: `select-error:${a.tapError}`, log };
      continue;
    }
    if (st.wait === 'itemPopup' || st.wait === 'route' || st.wait === 'qte'
      || st.wait === 'dialogue') {
      return { ...st, stop: `park-unanswered:${st.wait}`, log };
    }
    return { ...st, stop: null, log };
  }
  const fin = await rop4Observe(page);
  return { ...fin, stop: `settle-budget:${fin.wait}`, log };
}

/** Walk to the cond's surveyed hotspot and tap it FOR REAL, then settle. */
async function tapRoP4Cond(ctx, tag, condId) {
  const { page } = ctx;
  const hits = await rop4SurveyHits(page);
  const hit = hits.find((h) => h.condId === condId) ?? null;
  if (hit === null) return { skipped: `no-cond-${condId}-hotspot` };
  await walkRoP4Canvas(ctx, hit.gx, hit.gy, `${tag}-cond-${condId}`);
  const settled = await poll(page, async () => {
    const o = await rop4Oracle(page);
    return o.rop4TapDispatch != null && o.rop4Wait != null
      ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} cond ${condId} tap` });
  const after = await settleRoP4Parks(ctx, `${tag}-after-${condId}`);
  return {
    dispatch: settled.rop4TapDispatch,
    tap: settled.rop4Tap,
    tapError: settled.rop4TapError ?? null,
    stopWait: after.wait,
    stop: after.stop,
    map: after.mapId,
    guards: after.guards,
    transitions: after.transitions,
  };
}

/** USE an held item: menu -> frame -> cell -> re-tap (the native arm), real taps. */
async function useRoP4Item(ctx, tag, itemId) {
  const { page } = ctx;
  const settleBefore = await settleRoP4Parks(ctx, `${tag}-pre`);
  if (settleBefore.wait !== 'idle' && settleBefore.wait !== null) {
    return { skipped: `pre-wait-${settleBefore.wait}` };
  }
  await openRoP4Inventory(ctx, tag);
  const held = (await rop4Observe(page)).guards.itemSlots ?? [];
  const slot = held.indexOf(itemId);
  if (slot < 0) {
    // Not held: shut the frame with the comp-25 close spot (the committed
    // blob-rect center (266,18) the controls lane asserts) and report the
    // miss honestly — the caller records it as the frontier.
    await tapRoP4Canvas(ctx, 266, 18, `${tag}-abandon-close25`);
    await poll(page, async () => {
      const o = await rop4Oracle(page);
      return (o.rop4Inventory ?? null) === null
        ? { ok: true, value: o } : { ok: false, detail: `frame still open tap=${o.rop4Tap}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} abandon closes` });
    return { skipped: `item-${itemId}-not-held`, slots: held };
  }
  const geo = await roP4InventoryGeometry(page);
  const cell = geo.cells.find((c) => c.cell === slot % 8);
  if (!cell) return { skipped: `no-cell-rect-${slot}` };
  const [cx, cy] = rectCenter(cell.rect);
  if (geo.cursor !== slot) {
    await tapRoP4Canvas(ctx, cx, cy, `${tag}-cell-${slot}`);
    await poll(page, async () => {
      const o = await rop4Oracle(page);
      return o.rop4InventoryCursor === String(slot)
        ? { ok: true, value: o } : { ok: false, detail: `cursor=${o.rop4InventoryCursor} tap=${o.rop4Tap}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} cell arms cursor` });
  }
  // runMerge4/ProcessItemDisassemble park the cursor on the result cell
  // (`ResetInvenItemCount @0xa2c90`) — with the selection already armed the
  // next tap on that cell IS the native re-tap USE arm (@0xa370c-@0xa3758).
  await tapRoP4Canvas(ctx, cx, cy, `${tag}-cell-${slot}-retap`);
  const used = await poll(page, async () => {
    const o = await rop4Oracle(page);
    return (o.rop4Inventory ?? null) === null
      ? { ok: true, value: o } : { ok: false, detail: `frame still open tap=${o.rop4Tap}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} re-tap closes the frame` });
  const obs = await rop4Observe(page);
  return {
    used: obs.guards.useItem === itemId && obs.guards.cursorType === 1,
    tap: used.rop4Tap,
    dispatch: used.rop4TapDispatch,
    useItem: obs.guards.useItem,
    cursorType: obs.guards.cursorType,
  };
}

/** MERGE two held items: cell A -> comp-1 merge btn -> cell B -> re-tap B. */
async function mergeRoP4Items(ctx, tag, idA, idB) {
  const { page } = ctx;
  const settleBefore = await settleRoP4Parks(ctx, `${tag}-pre`);
  if (settleBefore.wait !== 'idle' && settleBefore.wait !== null) {
    return { skipped: `pre-wait-${settleBefore.wait}` };
  }
  await openRoP4Inventory(ctx, tag);
  const readSlots = async () => (await rop4Observe(page)).guards.itemSlots ?? [];
  const slots = await readSlots();
  const slotA = slots.indexOf(idA);
  const slotB = slots.indexOf(idB);
  if (slotA < 0 || slotB < 0) return { skipped: `inputs-held-${slotA}/${slotB}` };
  const pick = async (slot, name) => {
    const geo = await roP4InventoryGeometry(page);
    const cell = geo.cells.find((c) => c.cell === slot % 8);
    const [cx, cy] = rectCenter(cell.rect);
    await tapRoP4Canvas(ctx, cx, cy, `${tag}-${name}-${slot}`);
    return poll(page, async () => {
      const o = await rop4Oracle(page);
      return String(o.rop4Tap ?? '').startsWith(`${cx},${cy}:`)
        ? { ok: true, value: o } : { ok: false, detail: `tap=${o.rop4Tap}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} ${name}` });
  };
  await pick(slotA, 'pick-a');
  const geo = await roP4InventoryGeometry(page);
  const btn = geo.verbs[1];
  if (!btn) return { skipped: 'no-merge-btn-rect' };
  const [bx, by] = rectCenter(btn);
  await tapRoP4Canvas(ctx, bx, by, `${tag}-merge-btn`);
  const armed = await poll(page, async () => {
    const o = await rop4Oracle(page);
    return o.rop4InventoryPhase === 'merge'
      ? { ok: true, value: o } : { ok: false, detail: `phase=${o.rop4InventoryPhase ?? '?'} tap=${o.rop4Tap}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${tag} merge phase armed` });
  const after = await pick(slotB, 'pick-b');
  const confirmed = await pick(slotB, 'confirm-b');
  const settled = await settleRoP4Parks(ctx, `${tag}-post`);
  const finalSlots = await readSlots();
  return {
    armed: armed.rop4TapDispatch,
    afterTap: after.rop4Tap,
    confirmTap: confirmed.rop4Tap,
    closed: (await rop4Oracle(page)).rop4Inventory ?? null,
    slots: finalSlots,
    stop: settled.stop,
  };
}

const rop4PlaythroughEnding12 = {
  id: 'rop4-playthrough-ending-12',
  title: 'Game pack 4 honest playthrough: title screen to ending 12 via real input only (taps + keys, no VM placement)',
  layer: 'browser-live',
  tags: ['playthrough', 'ending', 'rop4', 'game4'],
  timeoutMs: 360000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });

    // (0) Title-screen drive, the way a player starts: splash -> menu ->
    // GameStart -> new game -> slot 1. Real DOM clicks on shell buttons.
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 4 boot failed: ${st.status}`);
      }
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st }
        : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 playthrough title' });
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    await clickRoP4Control(ctx, '새 게임');
    await clickRoP4Control(ctx, '슬롯 1');

    // (1) New game must enter the boot room on its own (default F0 arm).
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) {
        throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
      }
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 playthrough enters boot room' });
    assert.equal(gamed.rop4Scene, '163', 'fresh title-screen boot lands scene 163 (default F0 arm)');
    // [p4-H7] Post-H1..H5 the boot room holds its opening dialogue park for
    // the player (runToIdle never eats a player-owned wait). The native
    // release is the textbox OK (KeyPressedInTextBox @0x85874) — advance it
    // with REAL taps through the product branch, then the room must rest at
    // idle for player input.
    const bootDlg = await advanceRoP4Dialogues(ctx, 'playthrough-boot');
    ctx.record({ rop4BootDialogue: bootDlg });
    // [P4-C27] the entry's tail (F28: four one-frame yields, then op81's 19-frame title card) runs on the pump: wait it out
    await poll(page, async () => {
      const o = await rop4Observe(page);
      return ['yield', 'delay', 'tone', 'screen', 'cutin', 'camera', 'cursor', 'showTitle'].includes(o.wait)
        ? { ok: false, detail: `frame-clock park ${o.wait}` } : { ok: true, value: o };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'playthrough-boot: the entry tail runs out' });
    const bootRest = await rop4Observe(page);
    assert.ok(bootRest.wait === 'idle' || bootRest.wait === null,
      `boot room rests at idle after tapping the opening dialogue (stop ${bootRest.wait})`);
    await checkpointShot(ctx, 'rop4-playthrough-boot-163');

    // (2) Survey chunk-resolving hotspots (pure query), then tap each FOR
    // REAL through the mouse path. Corpus boundary (B1, corrected): the boot
    // room holds exactly one op80 (scene-163 F25 tail -> 176) but the static
    // graph inventories zero edges from 163 — most taps should drain back to
    // idle on map 163. If any tap runs F25 to completion, the walk leaves
    // for map 176 and the run records the new frontier instead of failing
    // (a boundary that moves is progress, never a failure).
    const hits = await rop4SurveyHits(page);
    ctx.record({ rop4SurveyHits: hits });
    assert.ok(hits.length >= 1, `boot room offers at least one tappable placement (found ${hits.length})`);

    const legs = [];
    for (const h of hits.slice(0, 30)) {
      const before = await rop4Observe(page);
      await walkRoP4Canvas(ctx, h.gx, h.gy, `playthrough-tap-cond-${h.condId}`);
      const after = await poll(page, async () => {
        const st = await rop4Oracle(page);
        if (st.rop4TapError) return { ok: true, value: { ...st, tapError: true } };
        return st.rop4TapDispatch != null && st.rop4Wait != null
          ? { ok: true, value: st } : { ok: false, detail: `tap unsettled: ${st.rop4Tap}/${st.rop4TapDispatch}` };
      }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough tap cond ${h.condId}` });
      const obs = await rop4Observe(page);
      legs.push({
        condId: h.condId, hit: h.hit,
        dispatch: after.rop4TapDispatch,
        wait: after.rop4Wait, map: after.rop4Map,
        tapError: after.rop4TapError ?? null,
        obsMap: obs.mapId, obsWait: obs.wait,
        leftRoom: before.mapId !== obs.mapId,
      });
      if (obs.wait === 'dialogue') {
        const adv = await advanceRoP4Dialogues(ctx, `playthrough-leg-cond-${h.condId}`);
        ctx.record({ [`rop4BootLegDialogue_${h.condId}`]: adv });
      }
      if (obs.mapId !== 163) break; // left the boot room: keep driving below
    }
    ctx.record({ rop4PlaythroughLegs: legs });

    // (3) Real key events at the canvas (Enter/Space/arrows): [p4-H7] the
    // keyboard lane EXISTS since H3 (`no-keyboard-lane`: d-pad ->
    // MoveAndCheck @0x5feac steps, OK -> PressOkKey @0x5f178 at the cursor
    // cell), so the old 'keys drive nothing' expectation is superseded. The
    // probe now asserts the lane is error-free (the arrow-key RangeError fix
    // `keypad-dpad-throws`); any cursor/room movement it causes is recorded,
    // never forced.
    const keyBefore = await rop4Observe(page);
    for (const key of ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.press(key);
    }
    const keyOracle = await rop4Oracle(page);
    const keyAfter = await rop4Observe(page);
    const keysMove = keyBefore.mapId !== keyAfter.mapId || keyBefore.wait !== keyAfter.wait;
    ctx.record({
      rop4KeyProbe: { before: { map: keyBefore.mapId, wait: keyBefore.wait }, after: { map: keyAfter.mapId, wait: keyAfter.wait }, keysMove, softkey: keyOracle.rop4Tap ?? null, tapError: keyOracle.rop4TapError ?? null },
    });
    assert.equal(keyOracle.rop4TapError ?? null, null, `keyboard lane errors nothing (got ${keyOracle.rop4TapError})`);

    // (3b) Route-park answer with a REAL tap. If the tap walk above parked
    // on the op41 route menu (wait 'route'), the host has painted the route
    // chrome and published its bar table. Read the table (observation only)
    // and tap bar 0 through the real mouse path — the product tap handler
    // answers via respondRoute (the only release; this module never calls
    // it). Then survey + tap the arrival map with the same discipline.
    let routeAnswer = null;
    let legs2 = [];
    {
      let parked = await rop4Observe(page);
      if (parked.wait === 'route' && parked.route && !parked.routeBars) {
        // The route bar table is published on the parking tap's async
        // paint tail, so the walk may sample the live park before the
        // table lands (observed run-to-run with identical inputs). Wait
        // for the table (observation only, never a release); if the park
        // leaves on its own first, the state below handles what follows.
        try {
          const ready = await poll(page, async () => {
            const o = await rop4Observe(page);
            if (o.wait !== 'route') return { ok: true, value: { left: true, obs: o } };
            return o.routeBars
              ? { ok: true, value: { left: false, obs: o } }
              : { ok: false, detail: 'route bar table not yet published' };
          }, { timeoutMs: 8000, intervalMs: 100, describe: 'rop4 playthrough route bar wait' });
          ctx.record({ rop4RouteBarWait: { left: ready.left } });
          parked = ready.obs;
        } catch (error) {
          ctx.record({ rop4RouteBarWait: { timeout: String(error?.message ?? error).slice(0, 200) } });
          parked = await rop4Observe(page);
        }
      }
      if (parked.wait === 'route' && parked.route && parked.routeBars) {
        const bar = parked.routeBars.bars[0];
        assert.ok(bar, 'the route screen publishes at least one bar (the OK button of the highlighted option) once its open flash ended');
        const cx = bar.rect.x + bar.rect.w / 2;
        const cy = bar.rect.y + bar.rect.h / 2;
        ctx.record({ rop4RoutePark: parked.route, rop4RouteBars: parked.routeBars });
        await tapRoP4Canvas(ctx, cx, cy, `playthrough-route-bar${bar.index}`);
        const answered = await poll(page, async () => {
          const st = await rop4Oracle(page);
          if (st.rop4TapError) return { ok: true, value: { ...st, tapError: true } };
          return st.rop4Wait !== null && st.rop4Wait !== 'route'
            ? { ok: true, value: st } : { ok: false, detail: `route unsettled: wait=${st.rop4Wait}` };
        }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough route answer' });
        assert.ok(!answered.tapError, `route-bar tap answers without error (got ${answered.rop4TapError})`);
        assert.match(answered.rop4Tap ?? '', /event-release#\d+$/, 'the tap on the OK button is the native route frame\'s release (EventMgr::onReleasedComponent @0x86644)');
        // [p4-H7] The answered route chunk may park a player-owned dialogue
        // BEFORE its op80 runs (the drain holds dialogue since H3); advance
        // it with real taps so the arrival transition lands, then snapshot.
        if ((await rop4Observe(page)).wait === 'dialogue') {
          const adv = await advanceRoP4Dialogues(ctx, 'playthrough-route-answer');
          ctx.record({ rop4RouteAnswerDialogue: { presses: adv.presses.length, stopWait: adv.stopWait } });
        }
        const obsAfter = await rop4Observe(page);
        routeAnswer = {
          dispatch: answered.rop4TapDispatch,
          wait: answered.rop4Wait,
          map: answered.rop4Map,
          obsMap: obsAfter.mapId,
          obsWait: obsAfter.wait,
          transitions: obsAfter.transitions,
          routeNull: obsAfter.route === null,
        };
        ctx.record({ rop4RouteAnswer: routeAnswer });
        // Drive the arrival map with the same honest survey + real-tap loop.
        const hits2 = await rop4SurveyHits(page);
        ctx.record({ rop4SurveyHitsAfter: hits2 });
        for (const h of hits2.slice(0, 30)) {
          await walkRoP4Canvas(ctx, h.gx, h.gy, `playthrough-after-tap-cond-${h.condId}`);
          const stAfter = await poll(page, async () => {
            const st = await rop4Oracle(page);
            if (st.rop4TapError) return { ok: true, value: { ...st, tapError: true } };
            return st.rop4TapDispatch != null && st.rop4Wait != null
              ? { ok: true, value: st } : { ok: false, detail: 'tap unsettled' };
          }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough after-tap cond ${h.condId}` });
          const obs2 = await rop4Observe(page);
          if (obs2.wait === 'dialogue') {
            const adv = await advanceRoP4Dialogues(ctx, `playthrough-after-tap-cond-${h.condId}`);
            ctx.record({ [`rop4AfterTapDialogue_${h.condId}`]: { presses: adv.presses.length, stopWait: adv.stopWait } });
          }
          legs2.push({
            condId: h.condId,
            dispatch: stAfter.rop4TapDispatch,
            wait: stAfter.rop4Wait, map: stAfter.rop4Map,
            tapError: stAfter.rop4TapError ?? null,
            obsMap: obs2.mapId, obsWait: obs2.wait,
            leftRoom: obsAfter.mapId !== obs2.mapId,
          });
          if (obs2.mapId !== obsAfter.mapId || obs2.wait === 'route' || stAfter.tapError) break;
        }
        ctx.record({ rop4PlaythroughLegs2: legs2 });
      } else {
        ctx.record({ rop4RoutePark: null });
      }
    }

    // (3c) Item-popup answer with REAL taps. If the walk above parked on
    // the op48/op114/op117 collect popup (wait 'itemPopup'), the host has
    // painted the dismiss chrome and published its bar table. First probe
    // a MISS far off the bar (200,60: off the x60..340/y196..220 chrome
    // and off the x361+ skip/menu rects): the park MUST hold — a popup
    // that releases without its bar tap is auto-dismiss, which this walk
    // rejects. Then read the table (observation only) and tap the dismiss
    // bar through the real mouse path — the product tap handler dismisses
    // via dismissItemPopup (the only release; this module never calls
    // it). Up to 3 answers for stacked parks (each a real tap). Then
    // survey + tap the arrival map with the same discipline: this
    // re-tests the 'map 1 is a tap-sink' claim under live post-popup
    // state (it was measured through the blocking wait, which answers
    // for the wait, not the room) and whatever scene-1 F0/F1 does next
    // (the 'C0 arm 1 wins' claim, checked live rather than decoded).
    let popupMiss = null;
    const popupAnswers = [];
    let legs3 = [];
    {
      const parked = await rop4Observe(page);
      if (parked.wait === 'itemPopup' && parked.itemPopupBar) {
        ctx.record({ rop4ItemPopupPark: parked.itemPopupBar, rop4ItemPopupEffect: parked.popupEffect });
        await tapRoP4Canvas(ctx, 200, 60, 'playthrough-item-popup-miss');
        const missOracle = await poll(page, async () => {
          const st = await rop4Oracle(page);
          return st.rop4TapDispatch != null && st.rop4Wait != null
            ? { ok: true, value: st } : { ok: false, detail: 'miss tap unsettled' };
        }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough popup miss' });
        const missObs = await rop4Observe(page);
        popupMiss = {
          dispatch: missOracle.rop4TapDispatch,
          tap: missOracle.rop4Tap,
          tapError: missOracle.rop4TapError ?? null,
          wait: missOracle.rop4Wait,
          obsWait: missObs.wait,
          held: missObs.wait === 'itemPopup',
        };
        ctx.record({ rop4ItemPopupMiss: popupMiss });
        for (let round = 0; round < 3; round += 1) {
          const st = await rop4Observe(page);
          if (st.wait !== 'itemPopup' || !st.itemPopupBar) break;
          const bar = st.itemPopupBar.bar;
          const cx = bar.x + bar.w / 2;
          const cy = bar.y + bar.h / 2;
          await tapRoP4Canvas(ctx, cx, cy, `playthrough-item-popup-dismiss-${round}`);
          const answered = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
              ? { ok: true, value: o } : { ok: false, detail: `dismiss unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
          }, { timeoutMs: 30000, intervalMs: 50, describe: `rop4 playthrough popup dismiss ${round}` });
          assert.ok(!answered.tapError, `dismiss tap answers without error (got ${answered.rop4TapError})`);
          assert.match(answered.rop4Tap ?? '', /item-popup-dismiss/, 'dismiss tap records the chrome hit');
          const obsAfter = await rop4Observe(page);
          popupAnswers.push({
            round,
            opcode: st.itemPopupBar.opcode,
            kind: st.itemPopupBar.kind,
            id: st.itemPopupBar.id,
            dispatch: answered.rop4TapDispatch,
            wait: answered.rop4Wait,
            map: answered.rop4Map,
            obsMap: obsAfter.mapId,
            obsWait: obsAfter.wait,
            obsEffect: obsAfter.popupEffect,
            transitions: obsAfter.transitions,
            reparked: obsAfter.wait === 'itemPopup',
          });
          ctx.record({ [`rop4ItemPopupAnswer${round}`]: popupAnswers[popupAnswers.length - 1] });
          if (obsAfter.wait !== 'itemPopup') break;
        }
        ctx.record({ rop4ItemPopupAnswers: popupAnswers });
        // Drive the arrival map with the same honest survey + real-tap loop.
        const arrival = await rop4Observe(page);
        const hits3 = await rop4SurveyHits(page);
        ctx.record({ rop4SurveyHitsArrival: hits3 });
        for (const h of hits3.slice(0, 30)) {
          await walkRoP4Canvas(ctx, h.gx, h.gy, `playthrough-arrival-tap-cond-${h.condId}`);
          const stAfter = await poll(page, async () => {
            const st = await rop4Oracle(page);
            if (st.rop4TapError) return { ok: true, value: { ...st, tapError: true } };
            return st.rop4TapDispatch != null && st.rop4Wait != null
              ? { ok: true, value: st } : { ok: false, detail: 'tap unsettled' };
          }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough arrival-tap cond ${h.condId}` });
          const obs3 = await rop4Observe(page);
          legs3.push({
            condId: h.condId,
            dispatch: stAfter.rop4TapDispatch,
            tap: stAfter.rop4Tap,
            wait: stAfter.rop4Wait, map: stAfter.rop4Map,
            tapError: stAfter.rop4TapError ?? null,
            obsMap: obs3.mapId, obsWait: obs3.wait,
            leftRoom: arrival.mapId !== obs3.mapId,
          });
          if (obs3.mapId !== arrival.mapId || obs3.wait === 'route' || obs3.wait === 'itemPopup' || stAfter.tapError) break;
        }
        ctx.record({ rop4PlaythroughLegs3: legs3 });
      } else {
        ctx.record({ rop4ItemPopupPark: null });
      }
    }

    // (3d) Second-park answer + open-walk drive (the op114 door, already
    // open). If the arrival drive above re-parked on the collect popup
    // (predicted: scene-1 C7 else-arm F7 op114[1,29,1], TickMovie-114
    // `@0x871ec`), the SAME dismiss bar answers it — no new affordance.
    // Each park earns its own no-auto-dismiss evidence (miss probe first),
    // then real bar-tap dismissals. The walk then continues on foot with
    // the same survey + real-tap discipline, answering further
    // itemPopup/route parks with the existing surfaces as they appear.
    // The loop stops at the first wait no existing surface answers
    // (gameover/qte/select/dialogue/minigame/credits) or when a room's
    // survey hits are exhausted without an exit — either outcome is the
    // honestly named next blocker. Two open leads are chased explicitly:
    // the cond-11 doors#0 hit (tapped first whenever the survey offers it)
    // and any map-1 exit at all (every tap records leftRoom).
    let popupMiss2 = null;
    const popupAnswers2 = [];
    let routeAnswer2 = null;
    const legs4 = [];
    let driveStop = null;
    {
      const parked = await rop4Observe(page);
      if (parked.wait === 'itemPopup' && parked.itemPopupBar) {
        ctx.record({ rop4SecondPark: parked.itemPopupBar, rop4SecondParkEffect: parked.popupEffect });
        await tapRoP4Canvas(ctx, 200, 60, 'playthrough-second-park-miss');
        const missOracle = await poll(page, async () => {
          const st = await rop4Oracle(page);
          return st.rop4TapDispatch != null && st.rop4Wait != null
            ? { ok: true, value: st } : { ok: false, detail: 'miss tap unsettled' };
        }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough second-park miss' });
        const missObs = await rop4Observe(page);
        popupMiss2 = {
          dispatch: missOracle.rop4TapDispatch,
          tap: missOracle.rop4Tap,
          tapError: missOracle.rop4TapError ?? null,
          wait: missOracle.rop4Wait,
          obsWait: missObs.wait,
          held: missObs.wait === 'itemPopup',
        };
        ctx.record({ rop4SecondParkMiss: popupMiss2 });
      } else {
        ctx.record({ rop4SecondPark: null });
      }
      // Open-walk drive: at most 12 real taps. Answerable parks
      // (itemPopup up to 3 total, route up to 1) release through the
      // existing bars via the real mouse path; anything else stops the
      // walk with its wait named.
      const tapped = new Set();
      for (let step = 0; step < 12; step += 1) {
        const st = await rop4Observe(page);
        if (st.wait === 'itemPopup' && popupAnswers2.length < 3) {
          // The dismiss-bar table is published on the parking tap's async
          // paint tail, so the walk may sample the live wait before the
          // table lands (observed: wait itemPopup with no bar yet). Wait
          // for the table (observation only, never a release); if the
          // park leaves on its own first, re-loop and handle the new
          // state honestly instead.
          let parked = st;
          if (!parked.itemPopupBar) {
            let waited = null;
            try {
              waited = await poll(page, async () => {
                const o = await rop4Observe(page);
                if (o.wait !== 'itemPopup') return { ok: true, value: { left: true, obs: o } };
                return o.itemPopupBar
                  ? { ok: true, value: { left: false, obs: o } }
                  : { ok: false, detail: 'itemPopup bar table not yet published' };
              }, { timeoutMs: 8000, intervalMs: 100, describe: 'rop4 playthrough second-park bar wait' });
              ctx.record({ rop4SecondParkBarWait: { left: waited.left, effect: waited.obs.popupEffect ?? null } });
            } catch (error) {
              const still = await rop4Observe(page);
              ctx.record({ rop4SecondParkBarWait: { timeout: String(error?.message ?? error).slice(0, 200), wait: still.wait, effect: still.popupEffect ?? null } });
              driveStop = `itemPopup-park-with-no-bar:effect-${still.popupEffect?.type ?? '?'}:${still.popupEffect?.id ?? '?'}`;
              break;
            }
            if (waited.left) continue;
            parked = waited.obs;
          }
          const bar = parked.itemPopupBar.bar;
          await tapRoP4Canvas(ctx, bar.x + bar.w / 2, bar.y + bar.h / 2, `playthrough-second-park-dismiss-${popupAnswers2.length}`);
          const answered = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
              ? { ok: true, value: o } : { ok: false, detail: `dismiss unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
          }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough second-park dismiss' });
          const obsAfter = await rop4Observe(page);
          popupAnswers2.push({
            round: popupAnswers2.length,
            opcode: parked.itemPopupBar.opcode,
            kind: parked.itemPopupBar.kind,
            id: parked.itemPopupBar.id,
            dispatch: answered.rop4TapDispatch,
            tap: answered.rop4Tap,
            tapError: answered.rop4TapError ?? null,
            wait: answered.rop4Wait,
            map: answered.rop4Map,
            obsMap: obsAfter.mapId,
            obsWait: obsAfter.wait,
            obsEffect: obsAfter.popupEffect,
            transitions: obsAfter.transitions,
            reparked: obsAfter.wait === 'itemPopup',
          });
          ctx.record({ [`rop4SecondParkAnswer${popupAnswers2.length - 1}`]: popupAnswers2[popupAnswers2.length - 1] });
          if (answered.tapError) { driveStop = `dismiss-tap-error:${answered.rop4TapError}`; break; }
          continue;
        }
        if (st.wait === 'route' && routeAnswer2 === null) {
          // Same paint-tail race as the popup bar (run-to-run with
          // identical inputs): wait for the table before answering.
          let routed = st;
          if (!routed.route || !routed.routeBars) {
            try {
              const ready = await poll(page, async () => {
                const o = await rop4Observe(page);
                if (o.wait !== 'route') return { ok: true, value: { left: true, obs: o } };
                return o.route && o.routeBars
                  ? { ok: true, value: { left: false, obs: o } }
                  : { ok: false, detail: 'route bar table not yet published' };
              }, { timeoutMs: 8000, intervalMs: 100, describe: 'rop4 playthrough second route bar wait' });
              ctx.record({ rop4SecondRouteBarWait: { left: ready.left } });
              if (ready.left) continue;
              routed = ready.obs;
            } catch (error) {
              const still = await rop4Observe(page);
              ctx.record({ rop4SecondRouteBarWait: { timeout: String(error?.message ?? error).slice(0, 200), wait: still.wait, route: still.route ?? null } });
              driveStop = `route-park-with-no-bars:route-${still.route ? `${still.route.routeId}/${still.route.count}` : 'none'}`;
              break;
            }
          }
          if (!routed.route || !routed.routeBars) {
            driveStop = 'route-park-with-no-bars:table-gone';
            ctx.record({ rop4DriveStopUnanswered: { wait: routed.wait, map: routed.mapId } });
            break;
          }
          const bar = routed.routeBars.bars[0];
          if (!bar) { driveStop = 'route-park-with-no-bars'; break; }
          await tapRoP4Canvas(ctx, bar.rect.x + bar.rect.w / 2, bar.rect.y + bar.rect.h / 2, 'playthrough-second-route-bar0');
          const answered = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4Wait !== null && o.rop4Wait !== 'route'
              ? { ok: true, value: o } : { ok: false, detail: `route unsettled: wait=${o.rop4Wait}` };
          }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough second route answer' });
          const obsAfter = await rop4Observe(page);
          routeAnswer2 = {
            dispatch: answered.rop4TapDispatch,
            tap: answered.rop4Tap,
            tapError: answered.rop4TapError ?? null,
            wait: answered.rop4Wait,
            map: answered.rop4Map,
            obsMap: obsAfter.mapId,
            obsWait: obsAfter.wait,
            transitions: obsAfter.transitions,
            routeNull: obsAfter.route === null,
          };
          ctx.record({ rop4SecondRouteAnswer: routeAnswer2 });
          if (answered.tapError) { driveStop = `route-tap-error:${answered.rop4TapError}`; break; }
          continue;
        }
        if (st.wait === 'itemPopup' || st.wait === 'route') {
          driveStop = `park-budget-exhausted:${st.wait}`;
          ctx.record({ rop4DriveStopUnanswered: { wait: st.wait, map: st.mapId, effect: st.popupEffect ?? null } });
          break;
        }
        if (st.wait === 'dialogue') {
          const adv = await advanceRoP4Dialogues(ctx, `playthrough-drive-${step}`);
          ctx.record({ [`rop4DriveDialogue${step}`]: { presses: adv.presses.length, stopWait: adv.stopWait, tapError: adv.tapError ?? null } });
          if (adv.tapError) { driveStop = `dialogue-tap-error:${adv.tapError}`; break; }
          if (adv.budgetExhausted) { driveStop = 'dialogue-budget-exhausted'; break; }
          continue;
        }
        if (st.wait !== 'idle' && st.wait !== null) {
          driveStop = `new-blocker:${st.wait}`;
          ctx.record({ rop4DriveStop: { wait: st.wait, map: st.mapId } });
          break;
        }
        // Idle room: survey (pure query) and tap the first untapped hit —
        // cond 11 (doors#0) first whenever offered (open lead #1).
        const hits = await rop4SurveyHits(page);
        const fresh = hits.filter((h) => !tapped.has(`${st.mapId}:${h.condId}`));
        if (fresh.length === 0) {
          driveStop = `room-exhausted:map-${st.mapId}:${hits.length}-hits-all-tapped`;
          ctx.record({ rop4DriveStopRoom: { wait: st.wait, map: st.mapId, surveyHits: hits.length } });
          break;
        }
        fresh.sort((a, b) => (a.condId === 11 ? -1 : b.condId === 11 ? 1 : 0));
        const h = fresh[0];
        tapped.add(`${st.mapId}:${h.condId}`);
        const before = st.mapId;
        await walkRoP4Canvas(ctx, h.gx, h.gy, `playthrough-drive-tap-cond-${h.condId}`);
        const stAfter = await poll(page, async () => {
          const o = await rop4Oracle(page);
          if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
          return o.rop4TapDispatch != null && o.rop4Wait != null
            ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
        }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough drive-tap cond ${h.condId}` });
        const obs = await rop4Observe(page);
        legs4.push({
          condId: h.condId, hit: h.hit,
          dispatch: stAfter.rop4TapDispatch,
          tap: stAfter.rop4Tap,
          wait: stAfter.rop4Wait, map: stAfter.rop4Map,
          tapError: stAfter.rop4TapError ?? null,
          obsMap: obs.mapId, obsWait: obs.wait,
          cond11: h.condId === 11,
          leftRoom: before !== obs.mapId,
        });
        if (stAfter.tapError) { driveStop = `tap-error:cond-${h.condId}:${stAfter.rop4TapError}`; break; }
      }
      ctx.record({ rop4SecondParkAnswers: popupAnswers2, rop4PlaythroughLegs4: legs4, rop4DriveStop: driveStop });
    }

    // (3e) Cond-11 immediate re-probe (the F30 question). The drive above
    // tapped cond-11 (doors#0 at 290,10) once and dismissed its park as
    // op114 keyword id 30 — the C11 else-arm F28, not F30. F28's tail
    // carries op112[25,0,1], so a second tap should select F29 (event 25
    // now set, event 39 still clear) and drain with NO park and NO exit;
    // F30 needs event 39, whose sole corpus writer is F45 via cond 27
    // (placement-less on this map). One real tap at the proven coords,
    // then an IMMEDIATE sample (the parking tap's own poll + observe —
    // never a post-drain one). If it parks, the SAME dismiss bar answers
    // it (no new surface, no new release). Either outcome is recorded,
    // never forced.
    let cond11Reprobe = null;
    {
      let parked = await rop4Observe(page);
      // [p4-H7] A drive tap can leave the room parked on a player-owned
      // dialogue; the reprobe/door steps need the idle room, so advance the
      // held dialogue with real taps first (never a forced release).
      if (parked.mapId === 1 && parked.wait === 'dialogue') {
        const adv = await advanceRoP4Dialogues(ctx, 'playthrough-reprobe-settle');
        ctx.record({ rop4ReprobeSettleDialogue: { presses: adv.presses.length, stopWait: adv.stopWait } });
        parked = await rop4Observe(page);
      }
      if (parked.mapId === 1 && (parked.wait === 'idle' || parked.wait === null)) {
        await walkRoP4Canvas(ctx, 290, 10, 'playthrough-cond11-reprobe');
        const stAfter = await poll(page, async () => {
          const o = await rop4Oracle(page);
          if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
          return o.rop4TapDispatch != null && o.rop4Wait != null
            ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
        }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough cond-11 reprobe' });
        const obs = await rop4Observe(page);
        cond11Reprobe = {
          dispatch: stAfter.rop4TapDispatch,
          tap: stAfter.rop4Tap,
          tapError: stAfter.rop4TapError ?? null,
          wait: stAfter.rop4Wait, map: stAfter.rop4Map,
          obsMap: obs.mapId, obsWait: obs.wait,
          obsEffect: obs.popupEffect ?? null,
          bar: obs.itemPopupBar ?? null,
          transitions: obs.transitions,
          leftRoom: parked.mapId !== obs.mapId,
        };
        ctx.record({ rop4Cond11Reprobe: cond11Reprobe });
        if (obs.wait === 'itemPopup' && obs.itemPopupBar && !stAfter.tapError) {
          const bar = obs.itemPopupBar.bar;
          await tapRoP4Canvas(ctx, bar.x + bar.w / 2, bar.y + bar.h / 2, 'playthrough-cond11-reprobe-dismiss');
          const answered = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
              ? { ok: true, value: o } : { ok: false, detail: `dismiss unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
          }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough cond-11 reprobe dismiss' });
          const obsAfter = await rop4Observe(page);
          cond11Reprobe.dismiss = {
            opcode: obs.itemPopupBar.opcode, kind: obs.itemPopupBar.kind, id: obs.itemPopupBar.id,
            dispatch: answered.rop4TapDispatch, tap: answered.rop4Tap,
            tapError: answered.rop4TapError ?? null,
            wait: answered.rop4Wait, map: answered.rop4Map,
            obsMap: obsAfter.mapId, obsWait: obsAfter.wait,
            transitions: obsAfter.transitions,
            leftRoom: parked.mapId !== obsAfter.mapId,
          };
          ctx.record({ rop4Cond11ReprobeDismiss: cond11Reprobe.dismiss });
        }
      } else {
        ctx.record({ rop4Cond11Reprobe: { skipped: `map-${parked.mapId}:wait-${parked.wait}` } });
        cond11Reprobe = { skipped: true };
      }
    }

    // (3e2) [p4-H8] The map-1 item chain by REAL inventory verbs. H7 read
    // the map-1 stop as a one-way trip; the H8 re-derivation says the wall
    // was the MENU: the native USE arm (`Inventory::onReleasedComponent
    // @0xa36dc-@0xa3758` -> `ChangeItemOccurEvt @0xa11c4` -> `Cursor::
    // ChangeItem @0x5f4d8` -> `GameData::ChangeUseItem @0x93790` + cursor
    // type 1 @0x5f504) and the MERGE recipe (`SelectButton @0xa30f8` btn1 ->
    // `RunMerge @0xa2d20` -> `Item::ProcessItemMerge @0xa4208`; served
    // recipe 0 = items 1+2 -> item 4) write the very cells the `useItemEq`
    // guards read — item 4's "zero script granters" held only for script
    // tokens. The leg, taps + menu only (every QTE loss survivable: F42
    // mirrors F41; the F46/sw40 arm re-fires F44):
    //   C8->F12(item 1); USE 1 -> C10/F22 -> C20/F54 -> C25/F43 QTE -> C22/
    //   F41 (item 1 gone, event 37); C9->F18(item 136); USE 136 -> C6/F4
    //   (event 38); C8->F14(items 1+2); MERGE -> item 4; USE 4 -> C10 arm0
    //   -> F26 -> C31/F49 QTE -> C29/F47(item 3); USE 3 -> C7 arm0 -> F9 ->
    //   C24/F56(keyword 12) -> C26/F44 QTE -> C27/F45 -> EVENT 39 — the F30
    //   -> op80[22] gate. The door leg (3g) then walks out.
    let itemChain = null;
    {
      const start = await settleRoP4Parks(ctx, 'h8-start');
      if (start.mapId === 1 && (start.wait === 'idle' || start.wait === null)) {
        const steps = [];
        const guards = async () => (await rop4Observe(page)).guards ?? {};
        const note = (step, r) => {
          steps.push({ step, ...r });
          if (r.stop && !r.stop.startsWith?.('null')) itemChain.stopAt = itemChain.stopAt ?? step;
          if (r.tapError) itemChain.stopAt = itemChain.stopAt ?? `${step}:tap-error`;
          return r;
        };
        itemChain = { steps, stopAt: null };
        // (a) item 1 into the bag (C8: F12 on a fresh bank, F14 once ev23
        // is written and item 1 is unheld).
        if (!(await guards()).itemSlots?.includes(1)) {
          note('c8-item1', await tapRoP4Cond(ctx, 'h8-c8a', 8));
        }
        // (b) USE 1 -> C10 arm4 -> F22 -> C20/F54 (keyword 10) -> C25 ->
        //     F43 QTE -> C22/C23 (F41/F42): event 37 + item 1 gone.
        let g = await guards();
        if (g.itemSlots?.includes(1)) {
          note('use-1', await useRoP4Item(ctx, 'h8-use1', 1));
          g = await guards();
          if (g.useItem === 1 && g.cursorType === 1) {
            for (let t = 0; t < 3 && g.sw37 !== 1; t += 1) {
              note(`c10-use1-${t}`, await tapRoP4Cond(ctx, `h8-c10a${t}`, 10));
              g = await guards();
            }
          }
        }
        // (c) C9 arm2 (event 37) -> F18: item 136 into the bag.
        if (g.sw37 === 1) {
          note('c9-item136', await tapRoP4Cond(ctx, 'h8-c9', 9));
          g = await guards();
        }
        // (d) USE 136 -> C6 arm0 -> F4: 136 removed, event 38 latched.
        if (g.sw37 === 1 && g.itemSlots?.includes(136)) {
          note('use-136', await useRoP4Item(ctx, 'h8-use136', 136));
          g = await guards();
          if (g.useItem === 136 && g.cursorType === 1) {
            note('c6-use136', await tapRoP4Cond(ctx, 'h8-c6', 6));
            g = await guards();
          }
        }
        // (e) C8 arm8 (ev23 written, item 1 unheld) -> F14: items 1 AND 2.
        if (g.sw38 === 1 && !g.itemSlots?.includes(1) && !g.itemSlots?.includes(2)) {
          note('c8-items12', await tapRoP4Cond(ctx, 'h8-c8b', 8));
          g = await guards();
        }
        // (f) MERGE items 1+2 -> item 4 (the ProcessItemMerge @0xa4208 arm).
        if (g.sw38 === 1 && g.itemSlots?.includes(1) && g.itemSlots.includes(2)) {
          note('merge-item4', await mergeRoP4Items(ctx, 'h8-merge', 1, 2));
          g = await guards();
        }
        // (g) USE 4 -> C10 arm0 (ev38 && use 4) -> F26 -> C31 -> F49 QTE ->
        //     C29 -> F47: op47[4] + op48[3] — item 3 held, cursor unlocked
        //     (@0x5f164). A F49 loss keeps item 4 armed; the re-tap retries.
        if (g.itemSlots?.includes(4)) {
          note('use-4', await useRoP4Item(ctx, 'h8-use4', 4));
          g = await guards();
          if (g.useItem === 4 && g.cursorType === 1) {
            for (let t = 0; t < 4 && !g.itemSlots?.includes(3); t += 1) {
              note(`c10-use4-${t}`, await tapRoP4Cond(ctx, `h8-c10b${t}`, 10));
              g = await guards();
              if (!g.itemSlots?.includes(3) && g.itemSlots?.includes(4) && g.useItem !== 4) {
                note(`use-4-retry-${t}`, await useRoP4Item(ctx, `h8-use4r${t}`, 4));
                g = await guards();
              }
            }
          }
        }
        // (h) USE 3 -> C7 arm0 -> F9 -> C24/F56 (keyword 12) -> C26 -> F44
        //     QTE -> WIN: C27 -> F45 arms EVENT 39 (the F30 gate); LOSE arms
        //     sw40 and the C7 event-40 leg re-fires F44 (no item needed).
        g = await guards();
        if (g.itemSlots?.includes(3)) {
          note('use-3', await useRoP4Item(ctx, 'h8-use3', 3));
          g = await guards();
          if (g.useItem === 3 && g.cursorType === 1) {
            for (let t = 0; t < 6 && g.sw39 !== 1; t += 1) {
              note(`c7-use3-${t}`, await tapRoP4Cond(ctx, `h8-c7${t}`, 7));
              g = await guards();
            }
          }
        } else if (g.sw79 === 1 && g.sw39 !== 1 && (await rop4Observe(page)).wait !== 'qte') {
          // sw40 retry leg (a F44 LOSE): the event-40 arm re-fires F44.
          for (let t = 0; t < 4 && g.sw39 !== 1; t += 1) {
            if (g.sw40 !== 1) break;
            note(`c7-retry40-${t}`, await tapRoP4Cond(ctx, `h8-c7r${t}`, 7));
            g = await guards();
          }
        }
        itemChain.finalGuards = g;
        ctx.record({ rop4ItemChain: itemChain });
      } else {
        itemChain = { skipped: `map-${start.mapId}:wait-${start.wait}` };
        ctx.record({ rop4ItemChain: itemChain });
      }
    }

    // (3f) QTE-door drive (scene-1 F44, op38 [80,48,1,3,27,28] @pos
    // 2341). Guard snapshot first (read-only, never set): keyword 12
    // (C24 arm0 direct), use-item + cursor (C7 arm0 -> F9 needs
    // cursorType==1 && useData==3), switch 40 (C7 arm3 -> F10; sole
    // corpus writer F46, the LOSE arm), switch 79 (C7 arm4 -> F8;
    // writer F7, the default arm), switches 39/25 (C11 arms). Then the
    // cond-7 hotspot FOR REAL (survey coords through the rect-relative
    // mouse path — never hardcoded pixels). Whatever C7 arm fires is
    // recorded as-is: F7 parks its keyword-29 popup on the existing
    // dismiss bar and latches sw79; F8 drains as text; F9/F10 continue
    // inside the same drain to op35[24]/[26] -> C24/C26 -> F44, which
    // parks the qte wait. A qte park is answered by tapping the prompt
    // point derived from the live qte session's own xPct/yPct (percent
    // fields into logical 400x240) through the product QTE branch —
    // resolveQte stays product-side. WIN must sample qteVerdict event
    // 27 (audited WIN->da polarity, opposite the recon evtFail/evtSucc
    // labels); LOSE would sample 28 -> C28 -> F46 (switch 40: the
    // retry loop, survivable, never a dead end).
    let qteDoorTap = null;
    const qteDoorAnswers = [];
    let qteDoorStop = null;
    {
      let pre = await rop4Observe(page);
      if (pre.mapId === 1 && pre.wait === 'dialogue') {
        const adv = await advanceRoP4Dialogues(ctx, 'playthrough-qte-door-settle');
        ctx.record({ rop4QteDoorSettleDialogue: { presses: adv.presses.length, stopWait: adv.stopWait } });
        pre = await rop4Observe(page);
      }
      ctx.record({ rop4QteDoorGuards: { map: pre.mapId, wait: pre.wait, guards: pre.guards } });
      if (pre.mapId === 1 && (pre.wait === 'idle' || pre.wait === null)) {
        const survey = await rop4SurveyHits(page);
        const c7 = survey.filter((h) => h.condId === 7);
        ctx.record({ rop4QteDoorSurvey: { hits: survey.length, cond7: c7 } });
        if (c7.length === 0) {
          qteDoorStop = 'no-cond-7-hotspot';
          ctx.record({ rop4QteDoorStop: qteDoorStop });
        } else {
          const h = c7[0];
          await walkRoP4Canvas(ctx, h.gx, h.gy, 'playthrough-qte-door-cond-7');
          const stAfter = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && o.rop4Wait != null
              ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
          }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough qte-door cond-7' });
          const obs = await rop4Observe(page);
          qteDoorTap = {
            gx: h.gx, gy: h.gy,
            dispatch: stAfter.rop4TapDispatch,
            tap: stAfter.rop4Tap,
            tapError: stAfter.rop4TapError ?? null,
            wait: stAfter.rop4Wait, map: stAfter.rop4Map,
            obsMap: obs.mapId, obsScene: obs.scene, obsWait: obs.wait,
            guards: obs.guards,
            popupEffect: obs.popupEffect ?? null,
            bar: obs.itemPopupBar ?? null,
            qte: obs.qte ?? null,
            verdict: obs.qteVerdict ?? null,
            transitions: obs.transitions,
          };
          ctx.record({ rop4QteDoorTap: qteDoorTap });
          // Bounded park answers: itemPopup via the existing dismiss bar
          // (F7 keyword 29 / F56 keyword 12 mid-chain), qte via the
          // prompt tap through the product QTE branch. Anything else
          // stops the door with its wait named.
          for (let step = 0; step < 6; step += 1) {
            const st = await rop4Observe(page);
            const popups = qteDoorAnswers.filter((a) => a.kind === 'popup').length;
            if (st.wait === 'itemPopup' && !st.itemPopupBar && popups < 3) {
              // Same paint-tail race as the drive loop: the bar table lands
              // on the parking tap's async paint. Wait (observation only).
              let parked = st;
              try {
                const ready = await poll(page, async () => {
                  const o = await rop4Observe(page);
                  if (o.wait !== 'itemPopup') return { ok: true, value: { left: true, obs: o } };
                  return o.itemPopupBar ? { ok: true, value: { left: false, obs: o } }
                    : { ok: false, detail: 'itemPopup bar table not yet published' };
                }, { timeoutMs: 8000, intervalMs: 100, describe: 'rop4 playthrough qte-door bar wait' });
                ctx.record({ rop4QteDoorBarWait: { left: ready.left, effect: ready.obs.popupEffect ?? null } });
                if (ready.left) continue;
                parked = ready.obs;
              } catch (error) {
                const still = await rop4Observe(page);
                ctx.record({ rop4QteDoorBarWait: { timeout: String(error?.message ?? error).slice(0, 200), effect: still.popupEffect ?? null } });
                qteDoorStop = `itemPopup-park-with-no-bar:effect-${still.popupEffect?.type ?? '?'}:${still.popupEffect?.id ?? '?'}`;
                break;
              }
              st.itemPopupBar = parked.itemPopupBar;
            }
            if (st.wait === 'itemPopup' && st.itemPopupBar && popups < 3) {
              const bar = st.itemPopupBar.bar;
              await tapRoP4Canvas(ctx, bar.x + bar.w / 2, bar.y + bar.h / 2, `playthrough-qte-door-dismiss-${popups}`);
              const answered = await poll(page, async () => {
                const o = await rop4Oracle(page);
                if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
                return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
                  ? { ok: true, value: o } : { ok: false, detail: `dismiss unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
              }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough qte-door dismiss' });
              const obsAfter = await rop4Observe(page);
              qteDoorAnswers.push({
                kind: 'popup',
                opcode: st.itemPopupBar.opcode, id: st.itemPopupBar.id,
                dispatch: answered.rop4TapDispatch, tap: answered.rop4Tap,
                tapError: answered.rop4TapError ?? null,
                wait: answered.rop4Wait, map: answered.rop4Map,
                obsMap: obsAfter.mapId, obsWait: obsAfter.wait,
                guards: obsAfter.guards,
                qte: obsAfter.qte ?? null,
                verdict: obsAfter.qteVerdict ?? null,
                transitions: obsAfter.transitions,
              });
              ctx.record({ [`rop4QteDoorAnswer${qteDoorAnswers.length - 1}`]: qteDoorAnswers[qteDoorAnswers.length - 1] });
              if (answered.tapError) { qteDoorStop = `dismiss-tap-error:${answered.rop4TapError}`; break; }
              continue;
            }
            if (st.wait === 'qte' && st.qte) {
              if (st.qte.flag === true) {
                // [p4-H8] latch-only tail: the press already wrote [+0x6e]=1
                // (Touch_Proc @0xc5154); wait out the paint-tail finish
                // instead of re-pressing (the re-press is the rejected
                // already-latched arm and would time the poll out).
                try {
                  await poll(page, async () => {
                    const o = await rop4Oracle(page);
                    return o.rop4Wait !== 'qte' ? { ok: true, value: o }
                      : { ok: false, detail: 'qte finish pending' };
                  }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough qte-door finish' });
                } catch {
                  const stuck = await rop4Oracle(page);
                  qteDoorStop = `qte-stuck-latched:${stuck.rop4Tap}`;
                  break;
                }
                continue;
              }
              // The F44 pair proves F44 by real input (only scene-1 QTE
              // site whose pair covers 27: F43 is (22,23), F49 (29,30)).
              ctx.record({
                rop4QtePrompt: {
                  xPct: st.qte.xPct, yPct: st.qte.yPct, kind: st.qte.kind, aux: st.qte.aux,
                  winEvt: st.qte.winEvt, loseEvt: st.qte.loseEvt,
                  lx: st.qte.xPct * 4, ly: st.qte.yPct * 2.4,
                },
              });
              const lx = st.qte.xPct * 4;
              const ly = st.qte.yPct * 2.4;
              // [p4-H8] the region centre is the accepted point (see
              // roP4QteTapPoint); the pct anchor can fall outside the art.
              const [qlx, qly] = roP4QteTapPoint(st.qte);
              await tapRoP4Canvas(ctx, qlx, qly, 'playthrough-qte-prompt-tap');
              const verdict = await poll(page, async () => {
                const o = await rop4Oracle(page);
                if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
                return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('qte:')
                  ? { ok: true, value: o } : { ok: false, detail: `qte unsettled: ${o.rop4Tap}/${o.rop4TapDispatch}` };
              }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough qte prompt tap' });
              const obsAfter = await rop4Observe(page);
              qteDoorAnswers.push({
                kind: 'qte',
                prompt: { ...st.qte },
                dispatch: verdict.rop4TapDispatch, tap: verdict.rop4Tap,
                tapError: verdict.rop4TapError ?? null,
                wait: verdict.rop4Wait, map: verdict.rop4Map,
                obsMap: obsAfter.mapId, obsWait: obsAfter.wait,
                guards: obsAfter.guards,
                verdictBody: obsAfter.qteVerdict ?? null,
                transitions: obsAfter.transitions,
              });
              ctx.record({ [`rop4QteDoorAnswer${qteDoorAnswers.length - 1}`]: qteDoorAnswers[qteDoorAnswers.length - 1] });
              if (verdict.tapError) { qteDoorStop = `qte-tap-error:${verdict.rop4TapError}`; break; }
              continue;
            }
            if (st.wait === 'dialogue') {
              const adv = await advanceRoP4Dialogues(ctx, `playthrough-qte-door-${step}`);
              ctx.record({ [`rop4QteDoorDialogue${step}`]: { presses: adv.presses.length, stopWait: adv.stopWait, tapError: adv.tapError ?? null } });
              if (adv.tapError) { qteDoorStop = `dialogue-tap-error:${adv.tapError}`; break; }
              continue;
            }
            qteDoorStop = `wait-${st.wait}`;
            ctx.record({ rop4QteDoorStop: { stop: qteDoorStop, map: st.mapId, guards: st.guards, verdict: st.qteVerdict ?? null } });
            break;
          }
          ctx.record({ rop4QteDoorAnswers: qteDoorAnswers });
        }
      } else {
        qteDoorStop = `skipped:map-${pre.mapId}:wait-${pre.wait}`;
        ctx.record({ rop4QteDoorStop: qteDoorStop });
      }
    }

    // (3g) Map-1 door (C11/F30 -> op80 -> scene 22) + first look. After
    // the WIN tail F45 arms switch 39, the cond-11 hotspot FOR REAL
    // (survey coords) must select F30 (the switch-39 arm) and run its
    // op80[22] to scene 22 — the first genuinely new region in the
    // entire walk. The arrival is described, not just recorded: entry
    // effects, survey hits, waits, and onward leads (F2->2 and
    // F12->34 statically). Answerable parks (itemPopup/route) reuse
    // the existing bars; any other park stops the walk with its wait
    // named (a new surface is described, never guessed).
    let doorTap = null;
    let scene22 = null;
    {
      let pre = await rop4Observe(page);
      if (pre.mapId === 1 && pre.wait === 'dialogue') {
        const adv = await advanceRoP4Dialogues(ctx, 'playthrough-door-settle');
        ctx.record({ rop4DoorSettleDialogue: { presses: adv.presses.length, stopWait: adv.stopWait } });
        pre = await rop4Observe(page);
      }
      if (pre.mapId === 1 && (pre.wait === 'idle' || pre.wait === null) && pre.guards?.sw39 === 1) {
        const survey = await rop4SurveyHits(page);
        const c11 = survey.filter((h) => h.condId === 11);
        ctx.record({ rop4DoorSurvey: { hits: survey.length, cond11: c11 } });
        if (c11.length > 0) {
          const h = c11[0];
          await walkRoP4Canvas(ctx, h.gx, h.gy, 'playthrough-door-cond-11');
          const stAfter = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && o.rop4Wait != null
              ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
          }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough door cond-11' });
          const obs = await rop4Observe(page);
          doorTap = {
            gx: h.gx, gy: h.gy,
            dispatch: stAfter.rop4TapDispatch, tap: stAfter.rop4Tap,
            tapError: stAfter.rop4TapError ?? null,
            wait: stAfter.rop4Wait, map: stAfter.rop4Map,
            obsMap: obs.mapId, obsScene: obs.scene, obsWait: obs.wait,
            guards: obs.guards, transitions: obs.transitions,
          };
          ctx.record({ rop4DoorTap: doorTap });
          // [p4-H8] F30 ends with op80[22,0]@162 but its body is a ~160-op
          // spine (dialogue pages, faces, the keyword-31 popup, tone holds):
          // the sample above catches the FIRST park, not the exit. Drain the
          // spine with real taps (the settle loop answers dialogue/popup/
          // route/qte; tone/delay ride the pump) and re-observe before the
          // door verdict — the transitions/stand below read post-drain.
          if ((await rop4Observe(page)).mapId === 1) {
            const drained = await settleRoP4Parks(ctx, 'playthrough-door-drain');
            doorTap.drainStop = drained.stop;
            doorTap.postWait = drained.wait;
            const post = await rop4Observe(page);
            doorTap.postMap = post.mapId;
            doorTap.postScene = post.scene;
            doorTap.transitions = post.transitions;
            doorTap.postGuards = post.guards;
            ctx.record({ rop4DoorDrain: { stop: drained.stop, map: post.mapId, log: drained.log } });
          } else {
            const post = await rop4Observe(page);
            doorTap.postMap = post.mapId;
            doorTap.postScene = post.scene;
            doorTap.transitions = post.transitions;
            doorTap.postGuards = post.guards;
          }
          ctx.record({ rop4DoorTapPost: doorTap });
        } else {
          ctx.record({ rop4DoorTap: { skipped: 'no-cond-11-hotspot' } });
        }
      } else {
        ctx.record({ rop4DoorTap: { skipped: `map-${pre.mapId}:wait-${pre.wait}:sw39-${pre.guards?.sw39}` } });
      }
      // First look at scene 22 (whenever the walk stands on it): entry
      // state, survey, then at most 6 real taps answering only
      // itemPopup/route with the existing bars.
      const stood = await rop4Observe(page);
      if (stood.mapId === 22) {
        const entry = {
          map: stood.mapId, scene: stood.scene, wait: stood.wait,
          guards: stood.guards, route: stood.route ?? null,
          popupEffect: stood.popupEffect ?? null, bar: stood.itemPopupBar ?? null,
          qte: stood.qte ?? null, verdict: stood.qteVerdict ?? null,
          transitions: stood.transitions, effectTypes: stood.effectTypes,
        };
        const survey22 = await rop4SurveyHits(page);
        const legs22 = [];
        const answers22 = [];
        let stop22 = null;
        const tapped22 = new Set();
        for (let step = 0; step < 6; step += 1) {
          const st = await rop4Observe(page);
          if (st.wait === 'itemPopup' && st.itemPopupBar && answers22.filter((a) => a.kind === 'popup').length < 2) {
            const bar = st.itemPopupBar.bar;
            await tapRoP4Canvas(ctx, bar.x + bar.w / 2, bar.y + bar.h / 2, `playthrough-scene22-dismiss-${answers22.length}`);
            const answered = await poll(page, async () => {
              const o = await rop4Oracle(page);
              if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
              return o.rop4TapDispatch != null && String(o.rop4TapDispatch).startsWith('dismiss-item-popup')
                ? { ok: true, value: o } : { ok: false, detail: 'dismiss unsettled' };
            }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough scene22 dismiss' });
            const obsAfter = await rop4Observe(page);
            answers22.push({
              kind: 'popup', opcode: st.itemPopupBar.opcode, id: st.itemPopupBar.id,
              dispatch: answered.rop4TapDispatch, wait: answered.rop4Wait, map: answered.rop4Map,
              obsMap: obsAfter.mapId, obsWait: obsAfter.wait, transitions: obsAfter.transitions,
            });
            if (answered.tapError) { stop22 = `dismiss-tap-error:${answered.rop4TapError}`; break; }
            continue;
          }
          if (st.wait === 'route' && st.route && st.routeBars && !answers22.some((a) => a.kind === 'route')) {
            const bar = st.routeBars.bars[0];
            await tapRoP4Canvas(ctx, bar.rect.x + bar.rect.w / 2, bar.rect.y + bar.rect.h / 2, 'playthrough-scene22-route-bar0');
            const answered = await poll(page, async () => {
              const o = await rop4Oracle(page);
              if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
              return o.rop4Wait !== null && o.rop4Wait !== 'route'
                ? { ok: true, value: o } : { ok: false, detail: 'route unsettled' };
            }, { timeoutMs: 30000, intervalMs: 50, describe: 'rop4 playthrough scene22 route' });
            const obsAfter = await rop4Observe(page);
            answers22.push({
              kind: 'route', dispatch: answered.rop4TapDispatch, wait: answered.rop4Wait, map: answered.rop4Map,
              obsMap: obsAfter.mapId, obsWait: obsAfter.wait, transitions: obsAfter.transitions,
            });
            if (answered.tapError) { stop22 = `route-tap-error:${answered.rop4TapError}`; break; }
            continue;
          }
          if (st.wait === 'dialogue') {
            const adv = await advanceRoP4Dialogues(ctx, `playthrough-scene22-${step}`);
            ctx.record({ [`rop4Scene22Dialogue${step}`]: { presses: adv.presses.length, stopWait: adv.stopWait } });
            continue;
          }
          if (st.wait === 'select') {
            const a = await roP4AnswerSelectBar0(ctx, `playthrough-scene22-${step}`);
            answers22.push({ kind: 'select', ...a });
            if (a.tapError) { stop22 = `select-error:${a.tapError}`; break; }
            if (a.skipped) { stop22 = `select-${a.skipped}`; break; }
            continue;
          }
          if (st.wait !== 'idle' && st.wait !== null) {
            stop22 = `new-blocker:${st.wait}`;
            break;
          }
          const hits = await rop4SurveyHits(page);
          const fresh = hits.filter((h) => !tapped22.has(`${st.mapId}:${h.condId}`));
          if (fresh.length === 0) {
            stop22 = `room-exhausted:map-${st.mapId}:${hits.length}-hits-all-tapped`;
            break;
          }
          const h = fresh[0];
          tapped22.add(`${st.mapId}:${h.condId}`);
          await walkRoP4Canvas(ctx, h.gx, h.gy, `playthrough-scene22-tap-cond-${h.condId}`);
          const stAfter = await poll(page, async () => {
            const o = await rop4Oracle(page);
            if (o.rop4TapError) return { ok: true, value: { ...o, tapError: true } };
            return o.rop4TapDispatch != null && o.rop4Wait != null
              ? { ok: true, value: o } : { ok: false, detail: 'tap unsettled' };
          }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough scene22 tap cond ${h.condId}` });
          const obs = await rop4Observe(page);
          legs22.push({
            condId: h.condId, hit: h.hit,
            dispatch: stAfter.rop4TapDispatch, tap: stAfter.rop4Tap,
            wait: stAfter.rop4Wait, map: stAfter.rop4Map,
            tapError: stAfter.rop4TapError ?? null,
            obsMap: obs.mapId, obsWait: obs.wait,
            leftRoom: st.mapId !== obs.mapId,
          });
          if (stAfter.tapError) { stop22 = `tap-error:cond-${h.condId}:${stAfter.rop4TapError}`; break; }
        }
        scene22 = { entry, surveyHits: survey22, legs: legs22, answers: answers22, stop: stop22 };
        if (scene22.stop === null) scene22.stop = 'step-budget-exhausted';
        ctx.record({ rop4Scene22: scene22 });
      } else {
        ctx.record({ rop4Scene22: { skipped: `map-${stood.mapId}:wait-${stood.wait}` } });
      }
    }

    // (4) The honest assertions: where did real input get us?
    const finalObs = await rop4Observe(page);
    const finalOracle = await rop4Oracle(page);
    const moved = legs.some((l) => l.leftRoom) || finalObs.mapId !== 163;
    const moved2 = legs2.some((l) => l.leftRoom);
    const moved3 = legs3.some((l) => l.leftRoom);
    const moved4 = legs4.some((l) => l.leftRoom);
    const cond11Legs4 = legs4.filter((l) => l.cond11);
    const movedReprobe = Boolean(cond11Reprobe?.leftRoom) || Boolean(cond11Reprobe?.dismiss?.leftRoom);
    const endingMounted = finalOracle.rop4Ending != null || finalObs.endingEffect;
    const visited = [...new Set(
      ['163', ...legs.map((l) => l.map), routeAnswer?.map, ...legs2.map((l) => l.map),
        ...popupAnswers.map((a) => a.map), ...legs3.map((l) => l.map),
        ...popupAnswers2.map((a) => a.map), routeAnswer2?.map, ...legs4.map((l) => l.map),
        qteDoorTap?.map, ...qteDoorAnswers.map((a) => a.map),
        doorTap?.map, scene22?.entry?.map, ...(scene22?.legs ?? []).map((l) => l.map),
        ...((routeAnswer?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((routeAnswer2?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((cond11Reprobe?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((cond11Reprobe?.dismiss?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((qteDoorTap?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...qteDoorAnswers.flatMap((a) => (a.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((doorTap?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((scene22?.entry?.transitions ?? []).flatMap((t) => [t.from, t.to])),
        ...((scene22?.legs ?? []).flatMap((l) => [l.map, l.obsMap])),
        ...((finalObs.transitions ?? []).flatMap((t) => [t.from, t.to]))]
        .filter((m) => m !== null && m !== undefined && Number(m) !== 0).map((m) => String(m)),
    )];
    // Arrival-room verdict inputs (recorded, never forced): did the
    // post-popup room accept real taps, or did every tap error?
    const arrivalSank = legs3.length > 0 && legs3.every((l) => l.tapError);
    const arrivalWaits = [...new Set(legs3.map((l) => l.obsWait))];
    ctx.record({
      rop4PlaythroughEnd: {
        map: finalObs.mapId, wait: finalObs.wait,
        route: finalObs.route, transitions: finalObs.transitions,
        endingDataset: finalOracle.rop4Ending,
        endingEffect: finalObs.endingEffect,
        effectTypes: finalObs.effectTypes,
        profileEndings: finalObs.profileEndings,
        taps: legs.length, moved, endingMounted, keysMove,
        routeAnswer, taps2: legs2.length, moved2, visited,
        popupMiss, popupAnswers, taps3: legs3.length, moved3,
        arrivalSank, arrivalWaits,
        popupMiss2, popupAnswers2, routeAnswer2,
        taps4: legs4.length, moved4, cond11Legs4, driveStop, cond11Reprobe, movedReprobe,
        itemChain,
        qteDoorTap, qteDoorAnswers, qteDoorStop, doorTap, scene22,
        reachedScene22: scene22 !== null && scene22.entry !== undefined,
        statusLine: finalOracle.status ?? null,
        blockedAt: finalObs.wait !== null && finalObs.wait !== 'idle' ? finalObs.wait : null,
      },
    });
    await checkpointShot(ctx, 'rop4-playthrough-end');

    // B1 expectation, recorded not forced: if the boot room cannot be left
    // by real input, that is the documented boundary (zero graph edges from
    // 163). If a tap DID leave, the frontier moved — record it and pass so
    // the next round can route from the new room toward scene 51.
    if (!moved) {
      assert.equal(endingMounted, false, 'no ending screen mounts from the boot room walk');
    } else {
      assert.equal(endingMounted, false, 'leaving the boot room still mounted no ending screen');
    }
    // [p4-H7] superseded: the H3 keyboard lane makes real keys meaningful
    // (d-pad steps the cursor, OK confirms at the cursor cell) — movement
    // is recorded above, never forced.

    // Route-answer expectations, when the walk parked (conditional: the walk
    // passes unparked exactly as before). The answer is a real tap through
    // the product handler — the one-shot release stays respondRoute alone.
    if (routeAnswer !== null) {
      assert.equal(routeAnswer.routeNull, true, 'answering nulls the one-shot route (a second answer throws)');
      assert.match(routeAnswer.dispatch ?? '', /^255:/, 'the route answer dispatches the dynamic trigger');
      assert.ok(
        (routeAnswer.transitions ?? []).some((t) => t.from === 28 && t.to === 1),
        `map 28 moves past the answer (transitions ${JSON.stringify(routeAnswer.transitions)})`,
      );
    }

    // Item-popup answer expectations, when the walk parked (conditional:
    // the walk passes unparked exactly as before). The miss probe must
    // hold the park (no auto-dismiss); each answer is a real bar tap
    // through the product handler — the one-shot release stays
    // dismissItemPopup alone.
    if (popupMiss !== null) {
      assert.equal(popupMiss.tapError, null, `off-bar tap errors nothing (got ${popupMiss.tapError})`);
      assert.equal(popupMiss.held, true, 'off-bar tap holds the popup park (no auto-dismiss)');
      assert.match(popupMiss.dispatch ?? '', /^(parked|drop):itemPopup/, 'off-bar tap records the honest park (press-drop is the [p4-H3] consumed no-op form)');
    }
    if (popupAnswers.length > 0) {
      for (const a of popupAnswers) {
        assert.match(a.dispatch ?? '', /^dismiss-item-popup:(48|114|117):\d+$/, 'the dismiss releases through dismissItemPopup with its opcode and served id');
      }
    }

    // Second-park answer expectations (same surfaces, same honesty: the
    // miss probe must hold the park; each answer is a real bar tap through
    // the product handler — dismissItemPopup stays product-side only).
    if (popupMiss2 !== null) {
      assert.equal(popupMiss2.tapError, null, `second-park off-bar tap errors nothing (got ${popupMiss2.tapError})`);
      assert.equal(popupMiss2.held, true, 'second-park off-bar tap holds the popup park (no auto-dismiss)');
      assert.match(popupMiss2.dispatch ?? '', /^(parked|drop):itemPopup/, 'second-park off-bar tap records the honest park (press-drop is the [p4-H3] consumed no-op form)');
    }
    if (popupAnswers2.length > 0) {
      for (const a of popupAnswers2) {
        assert.match(a.dispatch ?? '', /^dismiss-item-popup:(48|114|117):\d+$/, 'the second-park dismiss releases through dismissItemPopup with its opcode and served id');
      }
    }
    if (routeAnswer2 !== null) {
      assert.equal(routeAnswer2.routeNull, true, 'second route answer nulls the one-shot route (a second answer throws)');
      assert.match(routeAnswer2.dispatch ?? '', /^255:/, 'the second route answer dispatches the dynamic trigger');
    }

    // Cond-11 re-probe honesty (same surfaces, same releases: a park is
    // answered only by the real dismiss-bar tap through the product
    // handler — dismissItemPopup stays product-side only; a drain is
    // recorded as-is, never forced into a park).
    if (cond11Reprobe !== null && !cond11Reprobe.skipped) {
      assert.equal(cond11Reprobe.tapError, null, `cond-11 reprobe errors nothing (got ${cond11Reprobe.tapError})`);
      assert.match(cond11Reprobe.dispatch ?? '', /^2:11$/, 'the reprobe dispatches the cond-11 room tap');
      if (cond11Reprobe.dismiss) {
        assert.match(cond11Reprobe.dismiss.dispatch ?? '', /^dismiss-item-popup:(48|114|117):\d+$/, 'the reprobe dismiss releases through dismissItemPopup with its opcode and served id');
      }
    }

    // QTE-door honesty (same surfaces, same releases: parks are answered
    // only by real taps through the product handlers — dismissItemPopup
    // and resolveQte stay product-side only; a text drain or a guard-held
    // arm is recorded as-is, never forced into a park).
    if (qteDoorTap !== null) {
      assert.equal(qteDoorTap.tapError, null, `qte-door cond-7 tap errors nothing (got ${qteDoorTap.tapError})`);
      assert.match(qteDoorTap.dispatch ?? '', /^2:7$/, 'the door tap dispatches the cond-7 room tap');
    }
    const qteTap = qteDoorAnswers.find((a) => a.kind === 'qte');
    if (qteTap !== undefined) {
      // The prompt pair must be F44's (27,28): the only scene-1 QTE site
      // whose pair covers 27 (F43 is (22,23), F49 is (29,30)) — reaching
      // the qte wait through cond-7 with this pair IS reaching F44.
      assert.equal(qteTap.prompt.winEvt, 27, 'qte prompt win event is 27 (F44 da)');
      assert.equal(qteTap.prompt.loseEvt, 28, 'qte prompt lose event is 28 (F44 db)');
      assert.equal(qteTap.tapError, null, `qte prompt tap errors nothing (got ${qteTap.tapError})`);
      // Audited polarity, live: WIN -> da = 27 (the recon evtFail/evtSucc
      // labels say the opposite; op34 d8-WIN/d9-LOSE agrees).
      // [p4-H8] product word: the accepted press publishes the latch echo
      // `qte:flag:+0x6e=1` (Touch_Proc @0xc5154); the VERDICT rides the
      // qteVerdict effect the commit + getProcEvtNum @0xc49d0 dispatch emits.
      assert.match(qteTap.dispatch ?? '', /^qte:/, 'the prompt tap lands the [+0x6e] latch arm');
      assert.equal(qteTap.verdictBody?.win, true, 'the sampled qteVerdict is a WIN');
      assert.equal(qteTap.verdictBody?.event, 27, 'the sampled qteVerdict names cond-bank row 27');
    }
    for (const a of qteDoorAnswers.filter((a) => a.kind === 'popup')) {
      assert.match(a.dispatch ?? '', /^dismiss-item-popup:(48|114|117):\d+$/, 'the door dismiss releases through dismissItemPopup with its opcode and served id');
    }
    // Map-1 door honesty: the cond-11 tap dispatches 2:11; arriving on
    // map 22 with a to-22 transition is the C11/F30 arm proof (switch 39
    // from the F45 tail) running op80 to scene 22.
    if (doorTap !== null && !doorTap.skipped) {
      assert.equal(doorTap.tapError, null, `door cond-11 tap errors nothing (got ${doorTap.tapError})`);
      assert.match(doorTap.dispatch ?? '', /^2:11$/, 'the door tap dispatches the cond-11 room tap');
      assert.ok(
        (doorTap.transitions ?? []).some((t) => t.to === 22),
        `the door runs op80 to scene 22 (transitions ${JSON.stringify(doorTap.transitions)}, drain ${doorTap.drainStop ?? 'n/a'})`,
      );
      assert.equal(
        doorTap.postMap ?? doorTap.obsMap, 22,
        'the door (after F30 drains its dialogue spine) stands the walk on scene 22',
      );
    }

    // Deliberately: no coverage.endings claim, no endingEvidence entry.
    // A walk that names where real input stops is the passing result.
    const qteWon = qteDoorAnswers.some((a) => a.kind === 'qte');
    const arrived22 = scene22 !== null && scene22.entry !== undefined;
    // [p4-H8] When the item chain arms event 39 (F44 WIN -> F45), the door
    // leg MUST face the cond-11 tap and the walk must leave map 1 (F30
    // op80[22] @162): map 1 is not a one-way trip.
    const chainArmed = itemChain?.finalGuards?.sw39 === 1;
    if (chainArmed) {
      assert.ok(
        arrived22 || (doorTap !== null && !doorTap.skipped),
        `event 39 armed by the real-input item chain but the door leg never faced the cond-11 tap (doorTap ${JSON.stringify(doorTap)})`,
      );
    }
    return {
      coverage: { maps: visited.map((m) => Number(m)), endings: [], features: ['rop4-playthrough-attempt', ...(routeAnswer !== null ? ['rop4-route-answered'] : []), ...(popupAnswers.length > 0 ? ['rop4-item-popup-dismissed'] : []), ...(popupAnswers2.length > 0 ? ['rop4-second-park-dismissed'] : []), ...(routeAnswer2 !== null ? ['rop4-second-route-answered'] : []), ...(qteWon ? ['rop4-qte-answered'] : []), ...(itemChain && !itemChain.skipped && itemChain.steps?.length > 0 ? ['rop4-inventory-verbs-driven'] : []), ...(chainArmed ? ['rop4-map1-item-chain'] : []), ...(arrived22 ? ['rop4-scene-22-reached'] : [])] },
      scene: String(finalObs.mapId ?? '163'),
    };
  },
};

export const cases = [rop4PlaythroughEnding12];
export { rop4PlaythroughEnding12 };
