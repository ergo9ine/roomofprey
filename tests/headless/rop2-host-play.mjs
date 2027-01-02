/** RoP2 host-surface play drivers (SCENARIOS owner, wiring job).

 * Shared routines for the browser cases that prove the MOUNTED host adapters
 * are playable: the native title chain (title -> main menu -> start menu ->
 * confirm) driven by canvas taps alone, the GAMEOVER surface (QuikSave modal
 * + destination return), the saves/continue loop and the mounted MINIGAME
 * (contract.js create ctx + routed touch/keyboard input + resolveMinigame).
 *
 * Rules unchanged: real touch (`page.touchscreen.tap` through
 * tapCanvasLogical) / real keyboard only; ?inspect=1 dataset stays read-only
 * observation; never a VM mutation, flag, mock, cheat or auto-win. The
 * minigame verdicts come from the game's OWN state machine reacting to the
 * keys/taps this file sends — reading the published command state is exactly
 * the observation the pre-wiring auto-play harness had, minus the shortcut.
 */
import assert from 'node:assert/strict';
import { poll } from './helpers.mjs';
import { tapCanvasLogical, tapPoint } from './mobile-touch.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import { ROP2_CONFIRM_POPUP, ROP2_START_MENU } from '../../src/packs/rop2/presentation/render/title.js';
import { MINIGAME_ORIGIN, KEY, POPUP } from '../../src/packs/rop2/domain/minigames/contract.js';
import { applyPointer } from '../../src/packs/rop2/application/minigames/index.js';

/** dataset reader for the game-2 host surface + adapter publish keys. */
export function rop2Game2State(page) {
  return page.evaluate(() => {
    const g = document.getElementById('game');
    const d = g ? g.dataset : {};
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null,
      state: d.rop2State ?? null,
      map: d.rop2Map ?? null,
      markers: d.rop2Markers ?? null,
      titlePhase: d.rop2TitlePhase ?? null,
      titleTarget: d.rop2TitleTarget ?? null,
      titleEvent: d.rop2TitleEvent ?? null,
      titleArt: d.rop2TitleArt ?? null,
      titlePaint: d.rop2TitlePaint ?? null,
      tap: d.rop2SoftkeyTap ?? null,
      tapError: d.rop2SoftkeyError ?? null,
      hostError: d.rop2HostError ?? null,
      audioBgm: d.rop2AudioBgm ?? null,
      audioIntents: d.rop2AudioIntents ?? null,
      audioState: d.rop2AudioState ?? null,
      audioBlocked: d.rop2AudioBlocked ?? null,
      saveHasRun: d.rop2SaveHasRun ?? null,
      saveStored: d.rop2SaveStored ?? null,
      saveLoaded: d.rop2SaveLoaded ?? null,
      saveBank: d.rop2SaveBank ?? null,
      runRestored: d.rop2RunRestored ?? null,
      saveError: d.rop2SaveError ?? null,
      gameOver: d.rop2GameOver ?? null,
      gameOverId: d.rop2GameOverId ?? null,
      gameOverSaveStep: d.rop2GameOverSaveStep ?? null,
      gameOverEvent: d.rop2GameOverEvent ?? null,
      gameOverKey: d.rop2GameOverKey ?? null,
      gameOverDestination: d.rop2GameOverDestination ?? null,
      gameOverApplied: d.rop2GameOverApplied ?? null,
      gameOverError: d.rop2GameOverError ?? null,
      menu: d.rop2Menu ?? null,
      menuTab: d.rop2MenuTab ?? null,
      menuSel: d.rop2MenuSel ?? null,
      menuPaint: d.rop2MenuPaint ?? null,
      startBtn: !!document.querySelector('#rop2-start'),
    };
  });
}

/** Throw on the error-publishing dataset keys the wiring uses (fail loud). */
export function assertNoRoP2HostErrors(st, label) {
  assert.ok(!st.tapError, `${label}: canvas input error: ${st.tapError}`);
  assert.ok(!st.hostError, `${label}: host seam routing error: ${st.hostError}`);
}

/** Boot game 2 (NO ?inspect flag unless given) and wait for the native title. */
export async function rop2GotoNormalTitle(ctx, { inspect = false } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const url = `${base}/?game=2${inspect ? '&inspect=1' : ''}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'rop2Goto', url });
  const title = await poll(page, async () => {
    const st = await rop2Game2State(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) {
      throw new Error(`game 2 boot failed: ${st.status}`);
    }
    // The host publishes dataset.rop2State='title' synchronously right after
    // the boot fetch (src/app.js startRoP2) but the title ADAPTER only
    // publishes dataset.rop2TitlePhase='title' at rop2Host.title.mount(),
    // after paintTitle() + host-art loads. Under load that gap widens, so a
    // state-only poll returns with titlePhase still null. Wait for the phase.
    return st.game === '2' && st.state === 'title' && st.titlePhase === 'title'
      ? { ok: true, value: st }
      : { ok: false, detail: `title: ${JSON.stringify({ game: st.game, state: st.state, phase: st.titlePhase })}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 native title (host adapter mounted, phase title)' });
  return { page, title };
}

/** Tap the title canvas until the target phase shows (title.js adapter:
 *  intro -> idle -> exit -> menu, two-tap row rule downstream). `xy` is the
 *  tap point; poll tolerates a leading move-tap. */
export async function rop2TouchToPhase(ctx, { xy, target, maxTaps = 10, label, tap = null }) {
  const { page } = ctx;
  const tapAt = tap ?? ((x, y, l) => tapCanvasLogical(ctx, x, y, l));
  // The app-start rating notice + publisher logo (GameInfo 71 frames, EA 42)
  // install MainFrame_NullKey for keys AND touch: a tap there is swallowed
  // and the splash advances on its own clock only — wait it out, never tap.
  await poll(page, async () => {
    const st = await rop2Game2State(page);
    return st.titlePhase !== 'gameinfo' && st.titlePhase !== 'logo'
      ? { ok: true, value: st } : { ok: false, detail: `phase ${st.titlePhase}` };
  }, { timeoutMs: 20_000, intervalMs: 100, describe: `${label}: boot splash (rating + logo) ran out on its own clock` });
  for (let i = 0; i < maxTaps; i += 1) {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, label);
    if (st.titlePhase === target) return st;
    await tapAt(xy[0], xy[1], `${label}-${i}`);
    await page.waitForTimeout(220);
  }
  const last = await rop2Game2State(page);
  throw new Error(`${label}: title phase never reached ${target} in ${maxTaps} taps (last: ${JSON.stringify({ phase: last.titlePhase, tap: last.tap })})`);
}

/* ---- confirm popup: the native CURSOR model (commit 7d77cce) ----------
 *
 * NewGame_checkTouchPoint 0x73ce8 -> MenuFrame_SelectTouchMenuList 0x61bfc:
 * a tap on a row that is NOT under the cursor only MOVES the cursor and
 * publishes `confirm-move:<row>`; a tap on the row that IS under the cursor
 * is the native -5 and resolves. The cursor is seeded per kind
 * (ROP2_CONFIRM_POPUP.defaultCursor: newGame 1, continue 0, restart 1), so
 * YES on a new game is TWO taps on row 0 (move, then activate) — exactly as
 * on the device. The driver never assumes the seed: the adapter's own paint
 * mirror (rop2TitlePaint) carries the cursor as the selected row rect
 * (describeRoP2ConfirmDraw draws 예/아니오 via drawMenuSelRect at
 * rows.entry0x/entry1x, y rows.y..rows.y+rows.h; the cursor row is the one
 * published with selected:true), so every tap is driven by read-back state.
 */

const CONFIRM_ROWS = ROP2_CONFIRM_POPUP.rows;
/** Row tap centres: entry0 x 45..111 / entry1 x 129..195 at y 275..291. */
const CONFIRM_ROW_X = Object.freeze({
  0: CONFIRM_ROWS.entry0x + (CONFIRM_ROWS.w >> 1),
  1: CONFIRM_ROWS.entry1x + (CONFIRM_ROWS.w >> 1),
});
const CONFIRM_ROW_Y = CONFIRM_ROWS.y + (CONFIRM_ROWS.h >> 1);
const CONFIRM_NOTICE_X = CONFIRM_ROWS.deleteNotice.x + (CONFIRM_ROWS.deleteNotice.w >> 1);
/** start-menu target published by the adapter <-> confirm kind. */
const CONFIRM_TARGET = Object.freeze({ newGame: 'new-game', continue: 'continue', restart: 'restart' });

/** Parse the adapter's published paint mirror into the confirm cursor.
 *  Returns {confirm, sel:0|1|null, deleteNotice}. A malformed/truncated or
 *  not-yet-confirm paint is `confirm:false` (the caller polls again). */
export function parseRoP2ConfirmPaint(paintJson) {
  let paint = null;
  try { paint = JSON.parse(String(paintJson ?? '')); } catch { return { confirm: false, sel: null, deleteNotice: false }; }
  if (!paint || paint.kind !== 'rop2-confirm' || !Array.isArray(paint.audit)) return { confirm: false, sel: null, deleteNotice: false };
  const rects = paint.audit.filter((a) => a && a.kind === 'sel-rect' && a.y === CONFIRM_ROWS.y && a.h === CONFIRM_ROWS.h);
  const notice = rects.length === 1 && rects[0].x === CONFIRM_ROWS.deleteNotice.x;
  const selected = rects.find((r) => r.selected);
  let sel = null;
  if (selected && selected.x === CONFIRM_ROWS.entry0x) sel = 0;
  else if (selected && selected.x === CONFIRM_ROWS.entry1x) sel = 1;
  return { confirm: true, sel, deleteNotice: notice };
}

/** Resolve ONE confirm-popup row under the cursor model, for any kind:
 *  read the published cursor, MOVE onto `row` if the cursor is elsewhere
 *  (one tap, proven by the mirror re-publishing the cursor on that row),
 *  then ACTIVATE (one tap) and await `confirm-<kind>-<yes|no>` at the seam.
 *  The delete notice (native NewGame MX_sdRemove path) is acknowledged by
 *  one tap in its own OK zone and resolves as YES — requesting NO while the
 *  notice is up throws instead of mis-acknowledging. */
export async function rop2TouchConfirm(ctx, { kind, row, label, tap = null, timeoutMs = 12000 } = {}) {
  const { page } = ctx;
  assert.ok(Object.prototype.hasOwnProperty.call(CONFIRM_TARGET, kind), `${label}: unknown confirm kind ${kind}`);
  assert.ok(row === 0 || row === 1, `${label}: confirm row must be 0 (예) or 1 (아니오)`);
  const tapAt = tap ?? ((x, y, l) => tapCanvasLogical(ctx, x, y, l));
  const target = CONFIRM_TARGET[kind];
  const wanted = `confirm-${kind}-${row === 0 ? 'yes' : 'no'}`;
  const readCursor = async () => {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, label);
    assert.equal(st.titleTarget, target, `${label}: confirm kind mismatch (titleTarget ${st.titleTarget})`);
    const cs = parseRoP2ConfirmPaint(st.titlePaint);
    return { st, ...cs };
  };
  const first = await poll(page, async () => {
    const { st, confirm, sel, deleteNotice } = await readCursor();
    if (st.titlePhase !== 'confirm') return { ok: false, detail: `phase ${st.titlePhase}` };
    if (deleteNotice) return { ok: true, value: { st, deleteNotice } };
    if (!confirm || sel === null) {
      return { ok: false, detail: `cursor not published (art ${st.titleArt}, paint ${String(st.titlePaint).slice(0, 160)})` };
    }
    return { ok: true, value: { st, sel, deleteNotice } };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: confirm cursor published by the native paint mirror` });

  if (first.deleteNotice) {
    assert.equal(row, 0, `${label}: the delete notice only offers its OK zone (native 0x754a8 gate) — NO cannot be answered while it is up`);
    await tapAt(CONFIRM_NOTICE_X, CONFIRM_ROW_Y, `${label}-notice-ok`);
  } else {
    if (first.sel !== row) {
      // Tap 1: the row is NOT under the cursor -> this is only a MOVE.
      await tapAt(CONFIRM_ROW_X[row], CONFIRM_ROW_Y, `${label}-move`);
      const moved = await poll(page, async () => {
        const cur = await readCursor();
        if (cur.st.titlePhase !== 'confirm') {
          throw new Error(`${label}: confirm popup left phase 'confirm' after a MOVE tap (phase ${cur.st.titlePhase}, event ${cur.st.titleEvent})`);
        }
        return (cur.confirm && cur.sel === row)
          ? { ok: true, value: cur }
          : { ok: false, detail: `cursor ${cur.sel} != ${row} (event ${cur.st.titleEvent})` };
      }, { timeoutMs, intervalMs: 80, describe: `${label}: cursor moved onto row ${row}` });
      void moved;
    }
    // Tap 2 (or the only tap when the cursor already sat on the row): the
    // row IS under the cursor -> native -5 resolves it.
    await tapAt(CONFIRM_ROW_X[row], CONFIRM_ROW_Y, `${label}-resolve`);
    if (kind === 'newGame' && row === 0) {
      // 예 over a save removes it first and raises the '삭제되었습니다.'
      // notice (NewGame_selectNewGame @0x75400/@0x7543c); only the notice's
      // OK (-5, @0x755e4) starts the run — acknowledge it like the player.
      await poll(page, async () => {
        const cur = await readCursor();
        return cur.deleteNotice
          ? { ok: true, value: cur }
          : { ok: false, detail: `notice not up (event ${cur.st.titleEvent}, phase ${cur.st.titlePhase})` };
      }, { timeoutMs, intervalMs: 80, describe: `${label}: delete notice raised by 예` });
      await tapAt(CONFIRM_NOTICE_X, CONFIRM_ROW_Y, `${label}-notice-ok`);
    }
  }
  const answered = await poll(page, async () => {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, `${label}-resolve`);
    return st.titleEvent === wanted
      ? { ok: true, value: st }
      : { ok: false, detail: `event: ${JSON.stringify({ ev: st.titleEvent, phase: st.titlePhase })}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label}: confirm ${row === 0 ? 'YES' : 'NO'} reaches the host seam` });
  return answered;
}

/** Parse the adapter's published paint mirror into the START-menu cursor:
 *  describeRoP2StartMenuDraw draws one sel-rect per row at
 *  ROP2_START_MENU.rowYs (h 16, anchor 0x11 — the cursor row carries the
 *  wSelected rect with selected:true). Returns {start, sel}. */
export function parseRoP2StartPaint(paintJson) {
  let paint = null;
  try { paint = JSON.parse(String(paintJson ?? '')); } catch { return { start: false, sel: null }; }
  if (!paint || paint.kind !== 'rop2-start-menu' || !Array.isArray(paint.audit)) return { start: false, sel: null };
  const rects = paint.audit.filter((a) => a && a.kind === 'sel-rect' && a.h === ROP2_START_MENU.rect.h && a.selected);
  let sel = null;
  for (const r of rects) {
    const i = ROP2_START_MENU.rowYs.indexOf(r.y);
    if (i >= 0) sel = i;
  }
  return { start: true, sel };
}

/** Activate ONE start-menu row under the native two-tap cursor model
 *  (startMenuRowAt zones: selected row x 48..192, unselected 54..186, row i
 *  at y rowYs[i]..+16 — tap point (120, rowYs[i]+8)). The cursor comes from
 *  the published mirror, never from an assumed seed (0 fresh, 1 with a save
 *  — 0x75194). `expectCursor` (optional) PROVES the adapter seed itself:
 *  the save-continue wiring asserts the save default before touching.
 *  Resolves once `rop2TitleTarget` names the row's target. */
export async function rop2TouchStartRow(ctx, { row, label, expectCursor = null, tap = null, timeoutMs = 12000 } = {}) {
  const { page } = ctx;
  const target = ROP2_START_MENU.targets[row];
  assert.ok(target, `${label}: no start-menu target at row ${row}`);
  const tapAt = tap ?? ((x, y, l) => tapCanvasLogical(ctx, x, y, l));
  const xy = [120, ROP2_START_MENU.rowYs[row] + (ROP2_START_MENU.rect.h >> 1)];
  const readCursor = async () => {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, label);
    return { st, ...parseRoP2StartPaint(st.titlePaint) };
  };
  const first = await poll(page, async () => {
    const { st, start, sel } = await readCursor();
    if (st.titlePhase !== 'start') return { ok: false, detail: `phase ${st.titlePhase}` };
    return (start && sel !== null)
      ? { ok: true, value: { st, sel } }
      : { ok: false, detail: `start cursor not published (art ${st.titleArt})` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: start-menu cursor published by the native paint mirror` });
  if (expectCursor !== null) {
    assert.equal(first.sel, expectCursor,
      `${label}: start cursor must default to row ${expectCursor} (${target}) before any input (mirror read row ${first.sel})`);
  }
  if (first.sel !== row) {
    // Tap 1: not under the cursor -> a MOVE only (raises start-move:<row>).
    await tapAt(xy[0], xy[1], `${label}-move`);
    await poll(page, async () => {
      const cur = await readCursor();
      if (cur.st.titlePhase !== 'start') {
        throw new Error(`${label}: start menu left phase 'start' after a MOVE tap (phase ${cur.st.titlePhase}, target ${cur.st.titleTarget})`);
      }
      return (cur.start && cur.sel === row)
        ? { ok: true }
        : { ok: false, detail: `cursor ${cur.sel} != ${row} (event ${cur.st.titleEvent})` };
    }, { timeoutMs, intervalMs: 80, describe: `${label}: cursor moved onto start row ${row}` });
  }
  // Tap 2 (or the only tap): the row IS under the cursor -> startActivate.
  await tapAt(xy[0], xy[1], `${label}-activate`);
  const activated = await poll(page, async () => {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, `${label}-activate`);
    if (st.titleTarget === target) return { ok: true, value: st };
    if (ROP2_START_MENU.targets.includes(st.titleTarget)) {
      throw new Error(`${label}: activated the WRONG start row — target ${st.titleTarget}, expected ${target}`);
    }
    return { ok: false, detail: `target ${st.titleTarget}/${st.titlePhase}` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: start row ${row} activates as '${target}'` });
  return activated;
}

/** Full native new-game chain by CANVAS INPUT ONLY: title -> menu -> start
 *  (row 처음부터) -> confirm YES -> the opening PLAYS through the pump to
 *  first-room idle (rop2PlayOpeningToMap0: 49 textboxes, the untimed op65
 *  select, 3 popups — taps only, never an effect/auto wait). Returns the
 *  terminal dataset state plus the additive `opening` play record. */
export async function rop2TouchNewGame(ctx, { tap = null } = {}) {
  await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', label: 'rop2-title-tap', tap });
  // Main menu row 0 target 'start' (MenuFrame_selectMainMenu 0x638bc row 0).
  await rop2TouchToPhase(ctx, { xy: [121, 143], target: 'start', label: 'rop2-menu-start', tap });
  // Start menu row 0 처음부터 under the cursor model (the cursor seeds 0
  // without a save and 1 with one — the mirror decides the tap count).
  await rop2TouchStartRow(ctx, { row: 0, label: 'rop2-start-newgame', tap });
  // F5 (sweep-title-mobile §5): the native confirm OnMsgOpens skip the popup
  // when no save exists (_isFileExist==0 -> straight to
  // LoadFrame_setLoadWhat(3)). The src flip and this driver land in the SAME
  // turn, so the branch is behaviour-driven, never version-guessed: poll what
  // the live host actually does after the row activates — the confirm popup
  // opened (resolve YES under the cursor model) or the run started directly
  // (title event names the skip / the published state left 'title'). A
  // with-save context always opens the confirm and rides the first arm.
  const { page } = ctx;
  const decided = await poll(page, async () => {
    const st = await rop2Game2State(page);
    assertNoRoP2HostErrors(st, 'rop2-newgame-decide');
    if (st.titlePhase === 'confirm') return { ok: true, value: 'confirm' };
    if (String(st.titleEvent ?? '').includes('skip-no-save') || st.state !== 'title') {
      return { ok: true, value: 'skip-no-save' };
    }
    return { ok: false, detail: `phase ${st.titlePhase} state ${st.state}` };
  }, { timeoutMs: 12000, intervalMs: 80, describe: 'new game opens the confirm or (native F5) starts without it' });
  if (decided === 'confirm') {
    // Confirm YES under the cursor model: newGame seeds the cursor on row 1
    // (ROP2_CONFIRM_POPUP.defaultCursor), so row 0 needs move-then-activate
    // unless the published mirror already shows the cursor there.
    const answered = await rop2TouchConfirm(ctx, { kind: 'newGame', row: 0, label: 'rop2-confirm-yes', tap });
    void answered;
  } else {
    ctx.record({ newGameConfirm: 'skipped-no-save (native F5: _isFileExist==0 -> setLoadWhat(3) direct)' });
  }
  const played = await rop2PlayOpeningToMap0(ctx, { tap });
  return { ...played.state, opening: played };
}

/** Tap a logical 240x400 frame point with the canvas guaranteed ON SCREEN.
 *
 * Same mapper as tapCanvasLogical (CURRENT #game bounding box), plus two
 * guards the minigame pad needs: a layout-only scrollIntoView first (the
 * inspect harness controls sit beside/below the canvas and a control tap can
 * scroll the frame's upper half ABOVE the viewport — a pad cell then maps to
 * a negative client y and the real touch would miss), and an inside-canvas
 * assertion on the computed point so a wrong coordinate space fails loudly
 * at the tap instead of silently grazing a neighbour. */
export async function tapRoP2CanvasVisible(ctx, lx, ly, label) {
  const { page } = ctx;
  assert.ok(Number.isFinite(lx) && lx >= 0 && lx <= 240
    && Number.isFinite(ly) && ly >= 0 && ly <= 400,
  `${label}: logical frame point must lie in 240x400 (got ${lx},${ly})`);
  await page.evaluate(() => {
    document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
  });
  const box = await page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  const vp = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.w && box.y + box.height <= vp.h,
    `${label}: canvas not fully inside the viewport (box ${JSON.stringify({ x: +box.x.toFixed(1), y: +box.y.toFixed(1), w: +box.width.toFixed(1), h: +box.height.toFixed(1) })} viewport ${vp.w}x${vp.h}) — the point cannot be reached by touch`);
  const px = box.x + (lx * box.width) / 240;
  const py = box.y + (ly * box.height) / 400;
  const tol = 0.5;
  assert.ok(px >= box.x - tol && px <= box.x + box.width + tol && py >= box.y - tol && py <= box.y + box.height + tol,
    `${label}: logical (${lx},${ly}) -> client (${px.toFixed(1)},${py.toFixed(1)}) outside canvas rect (x ${box.x.toFixed(1)}..${(box.x + box.width).toFixed(1)}, y ${box.y.toFixed(1)}..${(box.y + box.height).toFixed(1)})`);
  await tapPoint(ctx, px, py, label);
  return { client: { x: px, y: py } };
}

/** Drive the mounted Timing slot-8 minigame with TAPS (applyPointer zones).
 *  MiniGame_checkTouchPoint @0x64458 zones are stated MINIGAME-LOCAL: 12
 *  zones 29w x 27h on a 31x29 pitch from (−0x2d, −0x43) relative to the
 *  surface origin (ox, oy) = MINIGAME_ORIGIN @0xa0d08 s16[+0x48]/[+0x4a]
 *  = the constant (120, 200) for every slot (the imb (33,97) top-left falls
 *  out of the centre-anchored blit, not a per-slot origin). LOCAL is NOT a
 *  screen coordinate: logical = (ox + x, oy + y), and only then the shared
 *  logical->client canvas mapping. idx 0..8 -> '1'..'9', 9 -> '*', 10 ->
 *  '0', 11 -> '#'. */
export const ROP2_TIMING_PAD = Object.freeze({
  x: -0x2d, y: -0x43, w: 29, h: 27, pitchX: 31, pitchY: 29,
});

/** Cell centre, MINIGAME-LOCAL (origin-relative). */
export function timingCellForValue(v) {
  const idx = timingZoneIndexForValue(v);
  const col = idx % 3; const row = Math.floor(idx / 3);
  return {
    x: ROP2_TIMING_PAD.x + ROP2_TIMING_PAD.pitchX * col + (ROP2_TIMING_PAD.w >> 1),
    y: ROP2_TIMING_PAD.y + ROP2_TIMING_PAD.pitchY * row + (ROP2_TIMING_PAD.h >> 1),
  };
}

export function timingZoneIndexForValue(v) {
  const idx = v === 10 ? 9 : v === 0 ? 10 : v === 11 ? 11 : v - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx > 11) throw new Error(`bad timing value ${v}`);
  return idx;
}

/** Value -> {local, logical, key}: local cell centre, its LOGICAL (240x400)
 *  conversion through MINIGAME_ORIGIN, and the key the product's OWN
 *  MiniGame_checkTouchPoint walk (applyPointer) reads at that logical point.
 *  Throws when the point leaves the screen or the walk lands on a different
 *  zone than intended — the coordinate contract verified on every tap. */
export function timingLogicalForValue(v) {
  const local = timingCellForValue(v);
  const logical = { x: MINIGAME_ORIGIN.ox + local.x, y: MINIGAME_ORIGIN.oy + local.y };
  assert.ok(logical.x >= 0 && logical.x <= 240 && logical.y >= 0 && logical.y <= 400,
    `timing value ${v}: local (${local.x},${local.y}) + origin (${MINIGAME_ORIGIN.ox},${MINIGAME_ORIGIN.oy}) = logical (${logical.x},${logical.y}) outside 240x400`);
  const idx = timingZoneIndexForValue(v);
  const expected = idx <= 8 ? KEY.D1 + idx : idx === 9 ? KEY.STAR : idx === 10 ? KEY.D0 : KEY.HASH;
  const walked = applyPointer({ done: false, family: 'Timing', popup: POPUP.PLAY }, logical.x, logical.y);
  assert.equal(walked.key, expected,
    `timing value ${v}: logical (${logical.x},${logical.y}) does not stand on its zone (applyPointer read ${String(walked.key)}, expected ${String(expected)})`);
  return { local, logical, key: walked.key };
}

export function timingKeyForValue(v) {
  if (v === 10) return '*';
  if (v === 11) return '#';
  return String(v);
}

/** Read + parse the mounted minigame state mirror. */
export async function readRoP2Mini(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset || {};
    let state = null;
    try { state = d.rop2MiniState ? JSON.parse(d.rop2MiniState) : null; } catch { state = null; }
    return {
      state,
      slot: d.rop2MiniSlot ?? '', family: d.rop2MiniFamily ?? '',
      outcome: d.rop2MiniOutcome ?? '', done: d.rop2MiniDone ?? '',
      switchSet: d.rop2MiniSwitchSet ?? '', switchId: d.rop2MiniSwitch ?? '',
      err: d.rop2MiniError ?? '', mountState: d.rop2State ?? '',
      art: d.rop2MiniArt ?? '',
    };
  });
}

/**
 * Play slot 8 (Timing, 8 rounds x 5 glyphs, 40 s — MiniGame_Initialize's
 * long arm 0x67bd8; slot 4 is the short 5 x 3 / 25 s one) to a REAL verdict.
 * input('tap' | 'key'): 'tap' presses the exposed command glyph through the
 * native zone walk; 'key' presses the same glyph as a real keypad keypress.
 * Never types a fabricated answer: the glyph comes from the module's own
 * command the moment the round is live (observation-only dataset mirror).
 */
export async function playRoP2Timing(ctx, { input = 'key' } = {}) {
  const { page } = ctx;
  // Drop DOM focus: the inspect trigger button was the last click target and
  // a focused <button> would natively re-fire on every Enter/keypress.
  await page.evaluate(() => { try { document.activeElement?.blur?.(); } catch { /* focus */ } });
  const pressed = [];
  let resolved = null;
  for (let i = 0; i < 260; i += 1) {
    const s = await readRoP2Mini(page);
    assert.ok(!s.err, `minigame error: ${s.err}`);
    if (s.outcome === 'success' || s.outcome === 'failure') { resolved = s; break; }
    const st = s.state;
    if (st && (st.popup === 'intro' || st.popup === 'success' || st.popup === 'failure')) {
      // Popup gate: ANY touch resolves -5 (0x64550); tap the screen centre.
      if (input === 'tap') await tapRoP2CanvasVisible(ctx, 120, 200, `rop2-mg-card-${i}`);
      else await page.keyboard.press('Enter', { delay: 120 }); // held across a frame (MiniGame_KeyReleased @0x64104 empties the latch)
      pressed.push(`${st.popup}>ok`);
    } else if (st && st.popup === 'play' && Array.isArray(st.command)
      && Number.isInteger(st.pos) && st.pos < st.command.length
      && Array.isArray(st.flags) && st.flags[st.pos] === 1) {
      const v = st.command[st.pos];
      if (input === 'tap') {
        // MINIGAME-LOCAL cell -> logical (240x400) via MINIGAME_ORIGIN ->
        // client via the shared canvas mapper, guarded inside the canvas.
        const { logical } = timingLogicalForValue(v);
        await tapRoP2CanvasVisible(ctx, logical.x, logical.y, `rop2-mg-tap-${i}`);
      } else {
        await page.keyboard.press(timingKeyForValue(v), { delay: 120 }); // held across a frame (key-up empties the latch)
      }
      pressed.push(`pos${st.pos}:${v}`);
    }
    await page.waitForTimeout(90);
  }
  if (!resolved) {
    const last = await readRoP2Mini(page);
    throw new Error(`minigame never reached a verdict (last state ${JSON.stringify(last.state)}, presses ${JSON.stringify(pressed.slice(-8))})`);
  }
  return { resolved, pressed };
}
