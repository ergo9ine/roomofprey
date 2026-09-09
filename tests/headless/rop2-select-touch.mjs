/** Game pack 2 select answered BY TOUCH on the full phone profile (SCENARIOS owner).
 *
 * The matrix's BUILT-UNTESTED cell: the bars are laid out in
 * `src/render/rop2/select.js` and the tap branch `handlePointer` exists in
 * `src/ui/rop2/host/select.js` — nothing is missing, so this is a TEST, not a
 * build. It mirrors the desktop-only `rop2-select-choice` sentinel (same real
 * scene-driven op65 site: SCR_M_85 func 1, corpus op65[0,39,40,41,38,39]) but
 * every product input is a genuine touchscreen tap (`page.touchscreen.tap`
 * ONLY — never `page.mouse`, `page.click`, or keyboard):
 *
 *  - title start + loader enter ride real tappable controls via tapSelector
 *    (touchscreen); the scene-number fill is harness setup (diagnostic
 *    loader field, same as the desktop sentinel — not product input).
 *  - the MISS probe taps logical (120,300): a point the LIVE paint proves no
 *    row covers (verdict `select:none`, cursor unmoved — the gate bites).
 *  - MOVE taps the live-rendered NON-current bar center (rect-relative point
 *    derived from the `select-frame`/row `rect` entries the PORT actually
 *    painted in `dataset.rop2SelectPaint` — never a baked coordinate) and
 *    asserts the cursor followed (`rop2SelectSel` 0 -> 1).
 *  - CONFIRM taps the live-rendered current-row bar center again (native
 *    two-tap rule, EventMgr_checkTouchSelect 0x39ab8-0x39ae0) and asserts the
 *    box closed with the VM out of `wait:select` and no select seam error
 *    (the occurrence-guarded `selectConfirm(row, live id)` path — the same
 *    `beginSelectConfirm` callee the OK key and the timeout use, which writes
 *    `setSelectSwitch(selectIds[row], 1)` @0x406f8).
 *
 * Expected oracle (decoded from the corpus at author time, pinned live by
 * tests/rop2-select-touch.test.js): op65[0,39,40,41,38,39] — untimed (0),
 * body 39, labels [40,41], trailing select-switch ids [38,39]. Answering row 1
 * therefore commits select switch 39, exactly like the native key-5 commit
 * (`mvn #4 @0x39ad4` -> `setSelectSwitch`).
 *
 * Rules honored: browser-live via real canvas taps; ?inspect=1 dataset stays
 * read-only observation; no VM mutation, flags, mocks, cheats, or auto-wins.
 */
import assert from 'node:assert/strict';
import { checkpointShot, poll } from './helpers.mjs';
import { tapCanvasLogical, tapSelector } from './mobile-touch.mjs';
import {
  assertNoRoP2HostErrors,
  rop2Game2State,
} from './rop2-host-play.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';
import { roP2SceneString } from './rop2-surface-menu.mjs';

/** Full phone profile — byte-identical to the registry MOBILE_CONTEXT_OPTIONS. */
export const ROP2_SELECT_TOUCH_PROFILE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** Corpus oracle for the scene-driven site (85/F1 op65[0,39,40,41,38,39]). */
export const ROP2_SELECT_TOUCH_EXPECT = Object.freeze({
  scene: 85,
  op: 65,
  operands: Object.freeze([0, 39, 40, 41, 38, 39]),
  timerSec: 0,
  bodyTextId: 39,
  labelTextIds: Object.freeze([40, 41]),
  selectIds: Object.freeze([38, 39]),
  answerRow: 1,
  answerSwitchId: 39,
  // Miss probe: a logical point inside the 240x400 frame but inside NO bar.
  missPoint: Object.freeze({ x: 120, y: 300 }),
});

/** Read the game-2 select dataset (read-only oracle, never a driver). */
function readSelectState(page) {
  return page.evaluate(() => {
    const g = document.getElementById('game')?.dataset ?? {};
    return {
      select: g.rop2Select ?? null,
      sel: g.rop2SelectSel ?? null,
      op: g.rop2SelectOp ?? null,
      paintJson: g.rop2SelectPaint ?? null,
      tap: g.rop2SelectTap ?? null,
      softkeyTap: g.rop2SoftkeyTap ?? null,
      err: g.rop2SelectError ?? null,
      state: g.rop2State ?? null,
    };
  });
}

/** Parse the live select paint into its audit entries (null when absent).
 *  Exported for rop2-opening-play.mjs (the opening's untimed op65 select). */
export function parseSelectPaint(paintJson) {
  let paint = null;
  try { paint = JSON.parse(String(paintJson ?? '')); } catch { return null; }
  if (!paint || !Array.isArray(paint.audit)) return null;
  return {
    sel: paint.sel ?? null,
    frames: paint.audit.filter((e) => e && e.kind === 'select-frame'),
    rects: paint.audit.filter((e) => e && e.kind === 'rect'),
    texts: paint.audit.filter((e) => e && e.kind === 'text'),
    cells: paint.audit.filter((e) => e && e.kind === 'strip-cell'),
  };
}

/** Inclusive point-in-rect (native MainFrame_isPointInZone 0x5ba4c shape). */
function insideInclusive(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/** Derive the row zones the PORT actually rendered (never baked geometry):
 *  the selected row from its `select-frame`, every other row from its
 *  unselected body `rect` (x+4, y, w-8, h — drawSelectBar 0x3a674/0x3a698).
 *  Returns zones sorted top-to-bottom with `selected` flags.
 *  Exported for rop2-opening-play.mjs (the opening's untimed op65 select). */
export function deriveRowZones(parsed) {
  assert.ok(parsed && parsed.frames.length === 1,
    `live select paint carries exactly one selected-row frame (got ${parsed ? parsed.frames.length : 'no paint'})`);
  const frame = parsed.frames[0];
  const zones = [{ x: frame.x, y: frame.y, w: frame.w, h: frame.h, selected: true }];
  for (const r of parsed.rects) {
    if (r.x === frame.x + 4 && r.w === frame.w - 8 && r.h > 0) {
      zones.push({ x: r.x - 4, y: r.y, w: r.w + 8, h: r.h, selected: false });
    }
  }
  zones.sort((a, b) => a.y - b.y);
  return { frame, zones };
}

/** Layout-only re-centering (DOM scroll only, never VM state). */
async function showCanvas(ctx, tag) {
  await ctx.page.evaluate(() => {
    document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
  }).catch(() => {});
  await ctx.page.waitForTimeout(120);
  ctx.record({ walkTag: tag, canvasShown: true });
}

export const rop2SelectTouch = {
  id: 'rop2-select-touch',
  title: 'Game pack 2 select/choice box at a real op65 site answers a non-default row by genuine touchscreen tap (miss bites, cursor follows, commit closes)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'select', 'choice'],
  // the opening now PLAYS through the pump (1-3 min) before the loader jump
  timeoutMs: 300_000,
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const exp = ROP2_SELECT_TOUCH_EXPECT;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });

    // (1) Boot to the game-2 title, then start by TOUCH (real control, real
    // touchscreen tap — never mouse/keyboard).
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      assertNoRoP2HostErrors(st, 'rop2-select-touch-boot');
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 2 boot failed: ${st.status}`);
      }
      return st.game === '2' && st.state === 'title' && st.startBtn
        ? { ok: true, value: st }
        : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await tapSelector(ctx, '#rop2-start', 'rop2-select-touch-start');
    // 1bfaa24: the opening PLAYS through the pump — answer it by genuine
    // touchscreen taps (rop2PlayOpeningToMap0; the drain poll is gone), then
    // the loader jumps to the real op65 site.
    await rop2PlayOpeningToMap0(ctx);

    // (2) Harness setup (NOT product input): jump to the scene-driven op65
    // site through the diagnostic loader, entered by TOUCH.
    await page.fill('#rop2-loader-scene', String(exp.scene));
    await tapSelector(ctx, '#rop2-loader-enter', 'rop2-select-touch-loader-enter');
    const label0 = roP2SceneString(exp.scene, exp.labelTextIds[0]);
    const label1 = roP2SceneString(exp.scene, exp.labelTextIds[1]);
    const open = await poll(page, async () => {
      const v = await readSelectState(page);
      assert.ok(!v.err, `select paint error: ${v.err}`);
      if (v.select !== 'open' || v.op !== String(exp.op)) {
        return { ok: false, detail: JSON.stringify({ select: v.select, op: v.op }) };
      }
      const parsed = parseSelectPaint(v.paintJson);
      const texts = (parsed?.texts ?? []).map((x) => x.text);
      return (parsed && texts.length >= 2)
        ? { ok: true, value: { ...v, parsed, texts } }
        : { ok: false, detail: `select paint without 2 labels yet: ${JSON.stringify(texts)}` };
    }, { timeoutMs: 20000, intervalMs: 80, describe: 'native select box mounts at the op65 site with painted labels' });
    for (const [what, want] of [['option 0', label0], ['option 1', label1]]) {
      assert.ok(want && open.texts.includes(want),
        `select paints the staged ${what} '${want}' (${JSON.stringify(open.texts)})`);
    }
    assert.equal(open.sel, '0', 'the native select cursor starts on row 0');
    // Untimed site: the paint must carry NO timer strip cells (timed selects
    // draw i/IMG_STIMER cells; untimed never do — 0x3da90). A timed site
    // would race our taps against the countdown commit, so fail loudly.
    assert.equal(open.parsed.cells.length, 0,
      `scene ${exp.scene} op65 is untimed (timer operand ${exp.timerSec}): no strip cells painted`);
    ctx.record({ case: 'rop2-select-touch-open', op: open.op, labels: [label0, label1] });

    // (3) Derive the rendered row zones (top-to-bottom) from the LIVE paint.
    const { zones } = deriveRowZones(open.parsed);
    assert.equal(zones.length, 2, `op65 renders 2 row zones (got ${zones.length})`);
    for (const t of open.parsed.texts) {
      const covering = zones.filter((z) => insideInclusive(t.x, t.y, z));
      assert.equal(covering.length, 1, `painted label '${t.text}' sits inside exactly one rendered row zone`);
    }
    const current = zones.find((z) => z.selected);
    const target = zones.find((z) => !z.selected);
    assert.ok(current && target, 'live paint names the current row and the non-current row');
    assert.ok(target.y !== current.y, 'the answer row differs from the cursor row (non-default answer)');
    const tapPoint = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
    assert.ok(insideInclusive(tapPoint.x, tapPoint.y, target),
      `tap point (${tapPoint.x},${tapPoint.y}) lies inside the rendered target bar`);
    assert.ok(!insideInclusive(tapPoint.x, tapPoint.y, current),
      `tap point (${tapPoint.x},${tapPoint.y}) lies outside the current-row bar (a genuine move tap)`);
    ctx.record({
      renderedZones: zones.map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h, selected: z.selected })),
      tapPoint,
    });

    // (4) MISS probe — the gate bites: tap a logical point the live paint
    // proves NO row covers, and assert the select ignores it (verdict none,
    // cursor unmoved, box still open). A verdict-hungry tap branch that
    // confirms on any touch would fail here.
    const miss = exp.missPoint;
    assert.ok(zones.every((z) => !insideInclusive(miss.x, miss.y, z)),
      `miss point (${miss.x},${miss.y}) is covered by no rendered row — probe setup`);
    await showCanvas(ctx, 'rop2-select-touch-miss');
    await tapCanvasLogical(ctx, miss.x, miss.y, 'rop2-select-touch-miss');
    const missed = await poll(page, async () => {
      const v = await readSelectState(page);
      assert.ok(!v.err, `select tap error: ${v.err}`);
      return String(v.tap ?? '').endsWith(':none') && String(v.softkeyTap ?? '').includes('select:none')
        ? { ok: true, value: v }
        : { ok: false, detail: `tap=${v.tap} softkey=${v.softkeyTap}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'miss tap lands the native select:none verdict by touch' });
    assert.equal(missed.sel, '0', 'the miss tap moves no cursor (still row 0)');
    assert.equal(missed.select, 'open', 'the miss tap leaves the select open');
    ctx.record({ missProbe: { point: { ...miss }, tap: missed.tap, sel: missed.sel } });

    // (5) MOVE by touch: one tap inside the rendered non-current bar moves
    // the cursor onto the tapped row (native first-tap rule 0x39ab8).
    await showCanvas(ctx, 'rop2-select-touch-move');
    await tapCanvasLogical(ctx, tapPoint.x, tapPoint.y, 'rop2-select-touch-move');
    const moved = await poll(page, async () => {
      const v = await readSelectState(page);
      assert.ok(!v.err, `select tap error: ${v.err}`);
      return String(v.tap ?? '').endsWith(':move') && v.sel === String(exp.answerRow)
        ? { ok: true, value: v }
        : { ok: false, detail: `tap=${v.tap} sel=${v.sel}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'touch tap on the non-current bar moves the cursor to the tapped row' });
    const movedPaint = parseSelectPaint(moved.paintJson);
    const { zones: movedZones } = deriveRowZones(movedPaint);
    const movedFrame = movedZones.find((z) => z.selected);
    assert.ok(movedFrame, 'a selected-row frame is repainted after the move tap');
    assert.equal(movedFrame.y, target.y,
      'the repainted frame follows the tapped row (cursor proof in the paint, not only the dataset)');
    ctx.record({ moveTap: { point: tapPoint, tap: moved.tap, sel: moved.sel } });

    // (6) CONFIRM by touch: re-read the LIVE paint (cursor is on our row
    // now) and tap the current-row bar center — the native second-tap rule
    // posts key -5 (0x39ad4) through the occurrence-guarded seam.
    const confirmParsed = movedPaint ?? parseSelectPaint((await readSelectState(page)).paintJson);
    const { zones: confirmZones } = deriveRowZones(confirmParsed);
    const confirmZone = confirmZones.find((z) => z.selected);
    assert.ok(confirmZone, 'a selected-row frame is painted after the move');
    assert.equal(confirmZone.y, target.y, 'the cursor sits on the tapped row before the confirm tap');
    const confirmPoint = { x: confirmZone.x + confirmZone.w / 2, y: confirmZone.y + confirmZone.h / 2 };
    await showCanvas(ctx, 'rop2-select-touch-confirm');
    await tapCanvasLogical(ctx, confirmPoint.x, confirmPoint.y, 'rop2-select-touch-confirm');
    const confirmed = await poll(page, async () => {
      const v = await readSelectState(page);
      assert.ok(!v.err, `select confirm error: ${v.err}`);
      return String(v.tap ?? '').endsWith(':confirm')
        ? { ok: true, value: v }
        : { ok: false, detail: `tap=${v.tap}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'touch tap on the current bar confirms (native key -5)' });

    // (7) The commit lands: the box closes and the VM leaves the select wait
    // (same close the desktop sentinel pins), with no seam error — the
    // guarded selectConfirm(row 1, live id) ran beginSelectConfirm, which
    // writes setSelectSwitch(selectIds[1] = 39, 1) @0x406f8, the same callee
    // the OK key and the timeout commit through.
    const closed = await poll(page, async () => {
      const v = await readSelectState(page);
      assert.ok(!v.err, `select close error: ${v.err}`);
      return (v.select === 'closed' && v.state !== 'wait:select' && v.state !== 'idle')
        ? { ok: true, value: v }
        : { ok: false, detail: JSON.stringify({ select: v.select, state: v.state }) };
    }, { timeoutMs: 12000, intervalMs: 80, describe: 'touch-confirmed row commits: the box closes and the VM leaves the select wait' });
    await checkpointShot(ctx, 'rop2-select-touch');
    ctx.record({
      case: 'rop2-select-touch',
      op: String(exp.op),
      labels: [label0, label1],
      answerRow: exp.answerRow,
      answerSwitchId: exp.answerSwitchId,
      confirmTap: confirmed.tap,
      resolvedState: closed.state,
    });
    return {
      coverage: { maps: [exp.scene], endings: [], features: ['rop2', 'select-box', 'select-touch'] },
      answerRow: exp.answerRow,
      answerSwitchId: exp.answerSwitchId,
      resolvedState: closed.state,
    };
  },
};
