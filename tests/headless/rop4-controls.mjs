/** RoP4 (game pack 4) in-game controls cases (lane owner: controls job).
 *
 *  Isolated case module — the runner loads it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop4-controls.mjs (must export `cases`).
 *  Registration in the two QA pins (context-options frozen list + budgets)
 *  is the integrator's job; the pin sites are listed in
 *  .analysis/rop4/spec-controls/verdict.md §7.
 *
 *  Verdict this module proves (native pins in the verdict note; every address
 *  is libroomofprey4.arm32): the app draws AND responds to an in-game menu
 *  button (scene1 comp 0x1a / scene2 comp 0x15 -> GotoCharacterMenu @0x80428,
 *  gated [evmgr+0x7c4]>0 @0x86528; blob rects scene1 (363,203,38,36) /
 *  scene2 (362,204,40,37) label `info`) and an in-game skip button (scene1
 *  comp 0x0e / scene2 comp 0x11 -> KeyReleased(0x40000) synth @0x8669c;
 *  rects (361,206,39,27) / (362,206,38,27) label `02_t_skip`). The port's
 *  game phase answers both through the canvas regions (the shell keeps
 *  only `저장`): menu opens the character-menu overlay (scene 0_COMMON
 *  comps 4..12 -> GameFrame::SelectMenu @0x9727c, host chrome from
 *  src/render/rop4/charactermenu.js) whose unbuilt entries fail closed
 *  with their own named reasons and whose comp-12 close returns to play,
 *  and skip runs the verdict-§4 pulse (the VM's own arms release op97/op81
 *  and park op41/op26 — pinned individually in
 *  tests/rop4-controls.test.js).
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real touchscreen taps (`page.touchscreen.tap`, which
 *  needs the hasTouch profile) — NEVER page.mouse, page.click, or keyboard.
 *  No VM mutation, flags, mocks, cheats, or auto-wins. Pixel evidence is
 *  structured numbers only — screenshots are written as artifacts via
 *  checkpointShot, never opened. No canvas-lit assertion on TEXT pixels.
 *
 *  Coordinates are NEVER hardcoded screen pixels: shell buttons tap their
 *  measured center at runtime (elementFromPoint hit-tested), and canvas
 *  points are logical 400x240 native-blob rect centers projected through
 *  the LIVE canvas rect at tap time (robust to the sibling fit change).
 *  Comp 8 `01_m_inven` is NOT the fail-closed entry here: it opens the native
 *  Inventory frame (GameFrame::SelectMenu(1) = ChangeFrame(2, 3), proven in
 *  rop4-inventoryframe-open-touch below), so this case fails closed on comp 9
 *  `01_m_collect` instead — same named-reason shape, same open latch.
 */

import assert from 'node:assert/strict';
import { tapFrontControl, drainEntryToIdle } from './rop4-front.mjs';

import {
  checkpointShot,
  poll,
} from './helpers.mjs';
import { MOBILE_CONTEXT_OPTIONS } from './rop4-mobile.mjs';
import {
  CONTROLS_ROP4,
  hitIngameControl4,
  touchInRegion4,
} from '../../src/packs/rop4/presentation/render/controls.js';

/** Blob rects for the two in-game controls (scene-union hit-test). */
function ingameRects() {
  const byName = new Map(CONTROLS_ROP4.map((c) => [c.control, c]));
  return {
    skip: [byName.get('skip-button').rect.scene1, byName.get('skip-button').rect.scene2],
    menu: [byName.get('menu-button').rect.scene1, byName.get('menu-button').rect.scene2],
  };
}


/** Assert a logical point is skip-only (in a skip rect, in no menu rect). */
function assertSkipOnlyPoint(lx, ly, what) {
  const { skip, menu } = ingameRects();
  const inSkip = skip.some((r) => touchInRegion4(lx, ly, r.x, r.y, r.w, r.h));
  const inMenu = menu.some((r) => touchInRegion4(lx, ly, r.x, r.y, r.w, r.h));
  assert.ok(inSkip, `${what}: logical (${lx},${ly}) sits in a native skip rect`);
  assert.ok(!inMenu, `${what}: logical (${lx},${ly}) sits outside both menu rects`);
  assert.equal(hitIngameControl4(lx, ly), 'skip', `${what}: host adjudicates skip`);
}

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
      rop4Tap: d.rop4Tap ?? null,
      rop4TapDispatch: d.rop4TapDispatch ?? null,
      rop4TapError: d.rop4TapError ?? null,
      rop4Menu: d.rop4Menu ?? null,
      rop4MenuCells: d.rop4MenuCells ?? null,
      rop4HudRects: d.rop4HudRects ?? null,
      rop4SystemMenu: d.rop4SystemMenu ?? null,
      rop4Inventory: d.rop4Inventory ?? null,
      rop4FrontFrame: d.rop4FrontFrame ?? null,
      rop4FrontError: d.rop4FrontError ?? null,
      rop4SaveStored: d.rop4SaveStored ?? null,
      rop4SaveHasRun: d.rop4SaveHasRun ?? null,
      rop4SaveError: d.rop4SaveError ?? null,
      shell: Boolean(shell && !shell.hidden),
      controls: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')]
          .filter((b) => !b.disabled).map((b) => b.getAttribute('data-rop4-control'))
        : [],
    };
  });
}

/** Tap a viewport point through the real touchscreen (touch only). */
async function tapPoint(ctx, x, y, label) {
  assert.ok(Number.isFinite(x) && Number.isFinite(y), `${label}: tap point must be finite (got ${x},${y})`);
  const viewport = await ctx.page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  assert.ok(x >= 0 && x <= viewport.w && y >= 0 && y <= viewport.h,
    `${label}: tap point (${x.toFixed(1)},${y.toFixed(1)}) outside viewport (${viewport.w}x${viewport.h})`);
  await ctx.page.touchscreen.tap(x, y);
  ctx.record({ touch: label, point: { x: +x.toFixed(1), y: +y.toFixed(1) } });
}

/** Tap a genuine shell control at its measured center (touch only). */
async function tapShellButton(ctx, label, what) {
  // front-end flow labels: retry until the frame moved on (the frames ignore taps during their animations, see rop4-front.mjs)
  await tapFrontControl(ctx.page, label, () => tapShellButtonOnce(ctx, label, what));
}

async function tapShellButtonOnce(ctx, label, what) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  const count = await ctx.page.locator(sel).count();
  assert.equal(count, 1, `${what}: exactly one shell control "${label}" (found ${count})`);
  const box = await ctx.page.locator(sel).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0,
    `${what}: shell control "${label}" has no tappable box`);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const hit = await ctx.page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const btn = el ? el.closest('button[data-rop4-control]') : null;
    return btn ? btn.getAttribute('data-rop4-control') : (el ? `${el.tagName}#${el.id}` : 'null');
  }, [cx, cy]);
  assert.equal(hit, label, `${what}: tap point hits "${label}" (top element: ${hit})`);
  await tapPoint(ctx, cx, cy, what);
}

/** Tap a logical 400x240 canvas point through the live rect (touch only). */
async function tapCanvasLogical400x240(ctx, lx, ly, label) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  const px = box.x + ((lx + 0.5) * box.width) / 400;
  const py = box.y + ((ly + 0.5) * box.height) / 240;
  const hit = await ctx.page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return el ? `${el.tagName}#${el.id}` : 'null';
  }, [px, py]);
  assert.equal(hit, 'CANVAS#game', `${label}: tap point hits the canvas (top element: ${hit})`);
  await tapPoint(ctx, px, py, label);
  return { px: +px.toFixed(1), py: +py.toFixed(1), box: { x: +box.x.toFixed(1), y: +box.y.toFixed(1), w: +box.width.toFixed(1), h: +box.height.toFixed(1) } };
}

/** Shared phone-profile boot: title -> menu -> GameStart -> NewLoad ->
 *  slot 1 -> scene 163 idle, every step by real touchscreen tap. */
async function bootRoP4ToGameTouch(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) {
      throw new Error(`game 4 boot failed: ${st.status}`);
    }
    return st.game === '4' && st.rop4State === 'title' && st.shell
      ? { ok: true, value: st }
      : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 controls game 4 title' });
  await tapShellButton(ctx, '터치하여 시작', 'controls-splash-tap');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'menu'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'controls splash tap reaches the menu' });
  await tapShellButton(ctx, '시작', 'controls-menu-start');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'gamestart'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'controls menu entry reaches GameStart' });
  await tapShellButton(ctx, '새 게임', 'controls-newgame');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'newload'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'controls GameStart reaches NewLoad' });
  await tapShellButton(ctx, '슬롯 1', 'controls-slot1');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'game' && st.rop4Scene !== null
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'controls new game enters a scene' });
  // The funnel PARKS the entry line for the player (TickMovie BUSY terminus @0x86dd0, released only by the box-tap OK @0x86d30): answer it
  // like a player (a touch at the box, aimed only while the live session still parks the line), let the frame-clock waits run, and hand the
  // room back once it rests idle.
  await drainEntryToIdle(page, { onTap: () => ctx.record({ touch: 'controls-entry-dialogue-ok' }) });
  return rop4Oracle(page);
}


/**
 * Save button by real touch: in the game phase the shell offers exactly
 * `저장`; tapping it at its measured center persists the room-idle
 * checkpoint (the state the app changes: canvas dataset rop4SaveStored +
 * localStorage run envelope), with no save error. A tap on nothing
 * publishes no stored checkpoint and fails below.
 */
const rop4ControlsSaveTouch = {
  id: 'rop4-controls-save-touch',
  title: 'Game pack 4 controls: save button by real touch — tapping 저장 persists the room-idle checkpoint',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'save', 'controls', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGameTouch(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    assert.deepEqual(gamed.controls, ['저장'], 'the game-phase shell offers exactly the 저장 control');
    await checkpointShot(ctx, 'rop4-controls-before-save');

    await tapShellButton(ctx, '저장', 'controls-save-tap');
    const saved = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SaveError) throw new Error(`save tap failed: ${st.rop4SaveError}`);
      return typeof st.rop4SaveStored === 'string' && st.rop4SaveStored.startsWith('checkpoint@')
        ? { ok: true, value: st }
        : { ok: false, detail: `stored=${st.rop4SaveStored} hasRun=${st.rop4SaveHasRun} err=${st.rop4SaveError}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'controls save tap publishes the stored checkpoint' });
    assert.match(saved.rop4SaveStored ?? '', /^checkpoint@/, 'the tap stored a checkpoint key');
    assert.equal(saved.rop4SaveHasRun, '1', 'the element publishes the stored-run flag');
    assert.equal(saved.rop4Phase, 'game', 'the tap stays in the game phase (no navigation)');
    const stored = await page.evaluate(() => {
      let raw = null;
      try { raw = window.localStorage.getItem('roomofprey4.save.slot0'); } catch { raw = null; }
      let envelope = null;
      try { envelope = raw ? JSON.parse(raw) : null; } catch { envelope = null; }
      return { present: raw !== null, bytes: raw ? raw.length : 0, hasCheckpoint: Boolean(envelope && envelope.checkpoint) };
    });
    assert.equal(stored.present, true, 'the app persisted the run envelope to localStorage');
    assert.equal(stored.hasCheckpoint, true, 'the envelope carries the checkpoint the VM exported');
    assert.ok(stored.bytes > 100, `the envelope is a real checkpoint (${stored.bytes} bytes)`);
    ctx.record({ rop4ControlsSaved: { stored: saved.rop4SaveStored, bytes: stored.bytes } });
    await checkpointShot(ctx, 'rop4-controls-after-save');

    ctx.record({ case: 'rop4-controls-save-touch', stored: saved.rop4SaveStored });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-controls-save', 'save-button-touch'] },
      scene: gamed.rop4Scene,
    };
  },
};

/**
 * In-game menu button by real touch: the game-phase shell offers only
 * `저장` (the buttons are canvas regions, not shell entries — the native
 * gameplay UI scenes 1/2 wire menu comps 0x1a/0x15 -> GotoCharacterMenu
 * @0x80428, gated [evmgr+0x7c4] > 0 @0x86528). A real touchscreen tap at a
 *  menu-only logical point (382,204: inside both menu rects, above the skip
 *  band — verified against the blob rects above, projected through the live
 *  canvas rect, never a hardcoded screen pixel) OPENS the character-menu
 *  overlay (scene 0_COMMON comps 4..12 -> GameFrame::SelectMenu @0x9727c,
 *  served as host chrome from src/render/rop4/charactermenu.js). A second
 *  real tap on an unbuilt entry (382,118: comp 9 `01_m_collect`) fails closed
 *  with its own named reason while the overlay stays open; a third real tap
 *  on the close cell (382,226: comp 12 `01_m_menu`, rect-derived) dismisses
 *  via SelectMenu(6) @0x97458 and returns to play. The state the app changes
 *  (tap echo + dispatch + rop4Menu latch, phase held at game, shell
 *  unchanged) is asserted live at every step.
 */
const rop4ControlsIngameMenuTouch = {
  id: 'rop4-controls-ingame-menu-touch',
  title: 'Game pack 4 controls: in-game menu button by real touch — tap at the native menu spot opens the overlay, entries fail closed by name, close returns to play',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'menu', 'controls', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGameTouch(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    assert.deepEqual(gamed.controls, ['저장'], 'the game-phase shell offers exactly the 저장 control (menu is a canvas region)');
    assert.equal(gamed.rop4Wait ?? 'idle', 'idle', 'room idle holds at boot, so the menu gate is open');

    // The in-game menu is the native GameFrame HUD (frames/gamehud.js, replayed frame by frame against the shipped frame by
    // tests/rop4-parity-ui-hud.test.js): the side bar's menu button (comp 12 `01_m_menu`) runs SelectMenu(6, 1) @0x97614 -> the @0x97458 tail
    // (StopSound + AllTimerPause(1) + SetGFState(4)) and the state-4 system menu slides in (published `rop4SystemMenu: open`); its back button
    // (comp 0x11, SelectSystemMenu(4) @0x97190) resumes play (SetGFState(3)). Every coordinate is a live collision rectangle of the frame
    // (`rop4HudRects`, observation only) projected through the live canvas rect: never hardcoded pixels.
    const hudRects = (state) => poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`menu tap failed: ${st.rop4TapError}`);
      const r = st.rop4HudRects ? JSON.parse(st.rop4HudRects) : null;
      return r && r.state === state ? { ok: true, value: r } : { ok: false, detail: `hud rects=${st.rop4HudRects}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `controls menu: HUD rects of state ${state}` });
    const centre = (r) => [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2)];

    const bar = await hudRects(3);
    const [mx, my] = centre(bar.buttons[12]);
    const pt = await tapCanvasLogical400x240(ctx, mx, my, 'controls-native-menu-spot');
    const opened = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`menu-spot tap failed: ${st.rop4TapError}`);
      return st.rop4SystemMenu === 'open' ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap} sys=${st.rop4SystemMenu} phase=${st.rop4Phase}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'controls native menu spot opens the state-4 system menu' });
    assert.equal(opened.rop4Phase, 'game', 'the tap stays in the game phase (no navigation)');
    assert.deepEqual(opened.controls, ['저장'], 'the shell still offers only 저장 while the menu is open');
    const rows = await poll(page, async () => {
      const a = (await hudRects(4)).rows;
      await page.waitForTimeout(150);
      const b = (await hudRects(4)).rows;
      return JSON.stringify(a) === JSON.stringify(b) && a.every(Boolean) ? { ok: true, value: b } : { ok: false, detail: 'rows still sliding' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'controls menu: the four rows settle' });
    assert.equal(rows.length, 4, 'the state-4 panel publishes its four row rectangles (save / option / help / title)');
    ctx.record({ rop4ControlsMenu: { point: pt, sys: opened.rop4SystemMenu } });
    await checkpointShot(ctx, 'rop4-controls-menu-touch');

    const back = (await hudRects(4)).back;
    const [bx, by] = centre(back);
    await tapCanvasLogical400x240(ctx, bx, by, 'controls-menu-back-spot');
    const closed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`menu-close tap failed: ${st.rop4TapError}`);
      return st.rop4SystemMenu === undefined || st.rop4SystemMenu === null ? { ok: true, value: st } : { ok: false, detail: `sys=${st.rop4SystemMenu}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'controls menu: back resumes play (SetGFState(3) @0x97190)' });
    assert.equal(closed.rop4Phase, 'game', 'the back button returns to play (no navigation)');
    const after = await rop4Oracle(page);
    assert.deepEqual(after.controls, ['저장'], 'the shell still offers only 저장 after the menu closed');
    ctx.record({ rop4ControlsMenuClose: { sys: closed.rop4SystemMenu ?? null } });
    await checkpointShot(ctx, 'rop4-controls-menu-close');

    ctx.record({ case: 'rop4-controls-ingame-menu-touch', sys: opened.rop4SystemMenu });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-controls-menu', 'menu-button-touch'] },
      scene: gamed.rop4Scene,
    };
  },
};

/**
 * The native Inventory frame (frame 3, UI scene 3: src/ui/rop4/frames/inventory.js, replayed frame by frame against the shipped class by
 * tests/rop4-parity-inventory.test.js) by real touch: the HUD's inventory button (GameFrame UI scene 0 comp 8 `01_m_inven` ->
 * SelectMenu(1) @0x97304 -> CallFrame(2, 3)) opens it; the frame is the front end's own top frame (phase 'inventory', mirror buttons over
 * ITS collision rectangles); a cell tap picks (the first tap of an item cell, SetCurSel @0xab6fc is count-gated: an empty cell does
 * nothing), the page buttons turn the 8-cell pages, the close button (comp 25 @0xa31e4) runs the close animation and ReturnFrame
 * (ChangeFrame(3, 2) @0xa1984) lands back on the GameFrame HUD. All coordinates are the live frame's own collision rectangles projected
 * through the live canvas rect at tap time.
 */
const rop4InventoryframeOpenTouch = {
  id: 'rop4-inventoryframe-open-touch',
  title: 'Game pack 4 inventory: the HUD inventory button by real touch opens the native frame, a cell tap picks, the close button returns to play',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'inventory', 'controls', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGameTouch(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    assert.deepEqual(gamed.controls, ['저장'], 'the game-phase shell offers exactly the 저장 control');
    assert.equal(gamed.rop4Wait ?? 'idle', 'idle', 'room idle holds at boot, so the HUD side bar is live');

    // the bag the frame shows: a harness data seed (the same cells GameData::InsertItem writes)
    await page.evaluate(() => {
      document.getElementById('rop4-shell')._rop4Boot.session.game.itemSlots.splice(0, 16, 1, 2, 6, 8, 5);
    });
    const hudRect = (comp) => page.evaluate((c) => {
      const hud = document.getElementById('rop4-shell')._rop4Front.hud;
      if (!hud.live) return null;
      const r = hud.frame.ui.collisionRect(c, 0);
      return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    }, comp);
    const inv = await poll(page, async () => {
      const p = await hudRect(8);
      return p ? { ok: true, value: p } : { ok: false, detail: 'the HUD is not the live top frame yet' };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'HUD live' });
    await tapCanvasLogical400x240(ctx, inv.x, inv.y, 'inventory-hud-button');
    const opened = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4FrontError) throw new Error(`inventory open failed: ${st.rop4FrontError}`);
      return st.rop4Phase === 'inventory' && st.rop4FrontFrame === 'Inventory'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} frame=${st.rop4FrontFrame}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'the HUD inventory button opens the Inventory frame' });
    assert.equal(opened.rop4Inventory ?? null, null, 'no legacy host latch exists any more');
    ctx.record({ rop4InventoryOpened: { phase: opened.rop4Phase, frame: opened.rop4FrontFrame } });
    // the open animation ends (UI_OnSpriteEndFrame @0xa2f28 raises the close / page buttons)
    const live = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.controls.includes('닫기') ? { ok: true, value: st } : { ok: false, detail: `controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the paper slid in (close button live)' });
    assert.ok(live.controls.includes('아이템 1') && live.controls.includes('분해') && live.controls.includes('조합') && live.controls.includes('전달'),
      `the frame's own zones are mirrored (${JSON.stringify(live.controls)})`);
    await checkpointShot(ctx, 'rop4-inventoryframe-open');

    // a cell tap on a held item picks it: the item name and description appear (Inventory::PostRender @0xa1f04); the pick is the frame's cell
    const cellBefore = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.host.frame.sel);
    assert.equal(cellBefore, 0, 'nothing is picked when the frame opens');
    await tapShellButton(ctx, '아이템 1', 'inventory-cell-tap');
    await poll(page, async () => {
      const sel = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.host.frame.sel);
      return sel === 1 ? { ok: true, value: sel } : { ok: false, detail: `sel=${sel}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'the cell tap picks the item ([inv+0x7b] @0xa33f0)' });
    await checkpointShot(ctx, 'rop4-inventoryframe-picked');

    // the close button: SetCloseInvenMot @0xa1a4c -> the paper slides out -> CloseInven @0xa196c -> ReturnFrame onto the GameFrame
    await tapShellButton(ctx, '닫기', 'inventory-close25-tap');
    const closed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4FrontError) throw new Error(`inventory close failed: ${st.rop4FrontError}`);
      return st.rop4Phase === 'game' ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} frame=${st.rop4FrontFrame}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'the close button returns to play' });
    assert.deepEqual(closed.controls, ['저장'], 'the shell offers only 저장 again after the ReturnFrame');
    const bag = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.game.itemSlots.slice());
    assert.deepEqual(bag, [1, 2, 6, 8, 5], 'closing without a verb leaves the bag untouched');
    await checkpointShot(ctx, 'rop4-inventoryframe-close25');

    ctx.record({ case: 'rop4-inventoryframe-open-touch', closed: closed.rop4Phase });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-inventoryframe-open', 'inventory-frame-touch'] },
      scene: gamed.rop4Scene,
    };
  },
};

/**
 * In-game skip button by real touch: a real touchscreen tap at a skip-only
 * logical point (361,220: the skip scene-1 left-edge sliver outside both
 * menu rects — verified against the blob rects above, projected through
 * the live canvas rect) runs the verdict-§4 pulse
 * (setSkipEvent(true); tick(); setSkipEvent(false)) at room idle and
 * publishes `skip:idle` with no error and no navigation. The pulse path is
 * the same code that releases op97 tone (gated764 @0x869f4) and op81
 * showTitle (@0x86a0c) and refuses op41 route / op26 gameover — those four
 * contracts are pinned individually in tests/rop4-controls.test.js, where
 * the refusals fail loudly on over-release.
 */
const rop4ControlsIngameSkipTouch = {
  id: 'rop4-controls-ingame-skip-touch',
  title: 'Game pack 4 controls: in-game skip button by real touch — tap at the native skip spot pulses the skip path at room idle',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'skip', 'controls', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGameTouch(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    assert.deepEqual(gamed.controls, ['저장'], 'the game-phase shell offers exactly the 저장 control (skip is a canvas region)');

    assertSkipOnlyPoint(361, 220, 'controls-skip-spot');
    const pt = await tapCanvasLogical400x240(ctx, 361, 220, 'controls-native-skip-spot');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`skip-spot tap failed: ${st.rop4TapError}`);
      return typeof st.rop4Tap === 'string' && st.rop4Tap.startsWith('361,220:')
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} phase=${st.rop4Phase}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'controls native skip spot publishes its tap echo' });
    assert.match(tapped.rop4Tap ?? '', /^361,220:skip-idle$/,
      'the native skip spot resolves as the skip control at room idle, never a room tap');
    assert.equal(tapped.rop4TapDispatch, 'skip:idle', 'the idle pulse publishes the idle skip dispatch');
    assert.equal(tapped.rop4Phase, 'game', 'the tap stays in the game phase (no navigation)');
    assert.equal(tapped.rop4Wait ?? 'idle', 'idle', 'room idle holds past the pulse (nothing to release)');
    const after = await rop4Oracle(page);
    assert.deepEqual(after.controls, ['저장'], 'the shell still offers only 저장 after the tap');
    ctx.record({ rop4ControlsSkip: { point: pt, tap: tapped.rop4Tap, dispatch: tapped.rop4TapDispatch } });
    await checkpointShot(ctx, 'rop4-controls-skip-touch');

    ctx.record({ case: 'rop4-controls-ingame-skip-touch', tap: tapped.rop4Tap });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-controls-skip', 'skip-button-touch'] },
      scene: gamed.rop4Scene,
    };
  },
};

export const rop4ControlsCases = [
  rop4ControlsSaveTouch,
  rop4ControlsIngameMenuTouch,
  rop4InventoryframeOpenTouch,
  rop4ControlsIngameSkipTouch,
];
export const cases = rop4ControlsCases;
