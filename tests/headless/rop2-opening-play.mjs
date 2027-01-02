/** Pack-2 opening playthrough (the app.js opening fix's browser proof).
 * Plays D88-D117, the untimed op65 select (cursor seeds row 0 = 본다, the
 * drain's answer), D119-D137, and 3 popups to first-room idle — by input
 * only. Counts come from tests/rop2-opening-cinematic.test.js (full walk);
 * the 49 raw texts are pairwise distinct, so distinct-text counting is exact.
 * Effect/auto waits (yield/screenFx/delay/title) are NEVER tapped: the 50ms
 * pump owns them (a tap would only double-tick one fade frame).
 *
 * Import direction (leaf placement, the opening job's DIFF): this module
 * imports only helpers, mobile-touch and rop2-select-touch; rop2-host-play
 * imports THIS module (rop2TouchNewGame replaces its old drain-poll block).
 * `rop2Game2State` is deliberately NOT imported — its own module imports this
 * one and a reader import back would close the cycle through a value read.
 *
 * Integration adjustments on the DIFF (measured against the current tree):
 *  - `tapError` reads dataset.rop2SoftkeyError (the DIFF line
 *    `d.rop2SoftkeyTap ?? null && d.rop2SoftkeyError` is a `??`/`&&`
 *    SyntaxError; rop2Game2State's key pair is the correct shape).
 *  - every frame tap goes through the `tap` override (default
 *    tapCanvasLogical — mobile contexts stay touch-only; desktop re-points
 *    pass the mouse mapper). tapDialogueAdvance is exactly
 *    tapCanvasLogical(ctx, 120, 200) and tapPopupControl's pack-2 arm is the
 *    same frame tap (the RoP1 #acquire-layer never mounts under game 2:
 *    src/ui/rop2/host/acquisition.js paints to the canvas and dismisses on
 *    ANY tap outside the left softkey zone), so both collapse onto tapAt
 *    without changing what a phone player sends.
 *  - the dialogue park is SAMPLED, not assumed: dataset.rop2State flips to
 *    'wait:dialogue' in the pump's sync BEFORE the awaited repaint publishes
 *    the fresh rop2DialogueText, so a naive read can observe the PREVIOUS
 *    park's held text. rop2DialogueState === 'held' is published in the same
 *    synchronous block as the text (src/app.js rop2RepaintAfterTap), so the
 *    gate polls held-with-text before recording/tapping; one merged
 *    verdict-or-turn poll replaces the DIFF's consumed-poll, whose
 *    `st.tap !== tapBefore` condition cannot fire for two consecutive
 *    single-page textboxes (identical '120,200:advance' verdict string).
 *  - the select waits its live paint to appear before parsing geometry.
 *  - the state log: every rop2State value the pump publishes (in-page
 *    MutationObserver on the dataset — read-only) so cases can prove the
 *    screenFx frames ran without tapping them (no effect-paint audit key is
 *    published on the dataset — reported as a src DIFF by the opening case).
 */
import assert from 'node:assert/strict';
import { poll } from './helpers.mjs';
import { tapCanvasLogical } from './mobile-touch.mjs';
import { deriveRowZones, parseSelectPaint } from './rop2-select-touch.mjs';

/** Opening observation surface (a superset read, kept local so this module
 *  stays import-light against rop2-host-play). */
export function rop2OpeningState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    let bandOwner = null;
    try { bandOwner = JSON.parse(d.rop2Band || 'null')?.owner ?? null; } catch { bandOwner = null; }
    return {
      bandOwner,
      status: document.getElementById('status')?.textContent ?? null,
      state: d.rop2State ?? null, map: d.rop2Map ?? null,
      markers: d.rop2Markers ?? null,
      dialogueText: d.rop2DialogueText ?? null,
      dialoguePage: d.rop2DialoguePage ?? null,
      dialogueState: d.rop2DialogueState ?? null,
      selectPaint: d.rop2SelectPaint ?? null,
      selectTap: d.rop2SelectTap ?? null,
      selectError: d.rop2SelectError ?? null,
      acqState: d.rop2Acq ?? null,
      acqType: d.rop2AcqType ?? null,
      acqPaint: d.rop2AcqPaint ?? null,
      tap: d.rop2SoftkeyTap ?? null,
      tapSeq: d.rop2TapSeq ?? null,
      tapError: d.rop2SoftkeyError ?? null,
      hostError: d.rop2HostError ?? null,
    };
  });
}

/** Install the read-only rop2State publication log (idempotent per page).
 *  A MutationObserver on the #game dataset records every published state
 *  value; nothing here writes to the page beyond the observer itself. */
export function rop2OpenStateLog(page) {
  return page.evaluate(() => {
    const g = document.getElementById('game');
    if (!g) throw new Error('rop2-opening: no #game canvas to observe');
    if (!window.__rop2OpeningStateLog) {
      window.__rop2OpeningStateLog = [];
      new MutationObserver(() => {
        const v = g.dataset.rop2State ?? null;
        const log = window.__rop2OpeningStateLog;
        if (v !== null && (log.length === 0 || log[log.length - 1] !== v)) log.push(v);
      }).observe(g, { attributes: true, attributeFilter: ['data-rop2-state'] });
    }
    window.__rop2OpeningStateLog.length = 0;
    return true;
  });
}

export function rop2OpeningStateLogRead(page) {
  return page.evaluate(() => [...(window.__rop2OpeningStateLog ?? [])]);
}

function assertNoErr(st, label) {
  assert.ok(!st.tapError, `${label}: canvas input error: ${st.tapError}`);
  assert.ok(!st.hostError, `${label}: host seam routing error: ${st.hostError}`);
  assert.ok(!st.selectError, `${label}: select error: ${st.selectError}`);
  if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`${label}: boot failed: ${st.status}`);
}

/** The CURRENT acquisition popup's painted identity (type + its text draws —
 *  src/ui/rop2/host/acquisition.js publishes the paint audit; the blink-
 *  gated arrow entries are excluded, the texts are the popup's content).
 *  Consecutive popup parks can share one published `wait:popup` edge, so the
 *  IDENTITY (never the wait leaving popup) is what turns between two
 *  adjacent popups — and it is how popups are counted: by distinct
 *  observation, never by dismiss taps. */
function openingPopupIdentity(st) {
  if (st.acqState !== 'open' || !st.acqType) return null;
  let audit = null;
  try { audit = JSON.parse(String(st.acqPaint ?? '')); } catch { return null; }
  // Shape-tolerant: the painter publishes either the bare audit ARRAY or a
  // {kind,type,audit:[...]} envelope (the acquisition lane reshapes this
  // mirror freely) — the text entries are the identity either way.
  if (audit && !Array.isArray(audit) && Array.isArray(audit.audit)) audit = audit.audit;
  if (!Array.isArray(audit)) return null;
  const parts = audit.filter((e) => e && e.kind === 'text').map((e) => e.text);
  return parts.length > 0 ? `${st.acqType}:${parts.join('§')}` : null;
}

/**
 * Play the whole pack-2 opening to first-room idle by input only.
 * Returns { state, dialogues, selects, popups, taps }: `state` is the final
 * rop2OpeningState read (superset of what the old drain poll returned), the
 * counters are the opening-cinematic oracle's shape — 49 textboxes counted by
 * DISTINCT raw dataset texts, 1 select, 3 popups. Throws on a terminal
 * blocked/gameover/credits park mid-opening and on budget exhaustion.
 */
export async function rop2PlayOpeningToMap0(ctx, { tap = null } = {}) {
  const { page } = ctx;
  const tapAt = tap ?? ((x, y, l) => tapCanvasLogical(ctx, x, y, l));
  const dialogueTexts = [];
  const popupTexts = [];
  let selects = 0, taps = 0;
  const popups = () => popupTexts.length;
  const start = Date.now();
  for (;;) {
    if (Date.now() - start > 300000) throw new Error(`rop2-opening: 300s budget exceeded (${taps} taps, ${dialogueTexts.length} textboxes)`);
    let st = await rop2OpeningState(page);
    assertNoErr(st, 'rop2-opening');
    if (st.state === 'idle' && st.bandOwner === 'idle') {
      assert.equal(st.map, '0', 'the opening ends in map 0');
      ctx.record({ opening: 'played', dialogues: dialogueTexts.length, selects, popups: popups(), taps });
      return { state: st, dialogues: dialogueTexts.length, selects, popups: popups(), taps };
    }
    if (st.state === 'blocked' || st.state === 'gameover' || st.state === 'credits') {
      throw new Error(`rop2-opening: terminal ${st.state} mid-opening`);
    }
    if (st.state === 'wait:dialogue') {
      // Gate on the consistent park (see the module header), then count by
      // distinct raw text — the READER decides, never the tap count.
      st = await poll(page, async () => {
        const v = await rop2OpeningState(page);
        assertNoErr(v, 'rop2-opening-park');
        if (v.state !== 'wait:dialogue') return { ok: true, value: v }; // pump already moved
        return (v.dialogueState === 'held' && typeof v.dialogueText === 'string' && v.dialogueText.length > 0)
          ? { ok: true, value: v } : { ok: false, detail: `park repaint pending (${v.dialogueState})` };
      }, { timeoutMs: 15000, intervalMs: 40, describe: 'opening dialogue park paints its text' });
      if (st.state !== 'wait:dialogue') continue;
      if (st.dialogueText && !dialogueTexts.includes(st.dialogueText)) dialogueTexts.push(st.dialogueText);
      const before = `${st.dialogueText}§${st.dialoguePage}`;
      const tapBefore = st.tap;
      // A swallowed OK (dwell lock / pause release / typing completion,
      // EventMgr_keyPressedInTextBox @0x3d214-0x3d270) repeats its verdict
      // string: the host's tap sequence proves the tap was taken.
      const seqBefore = st.tapSeq;
      // A pointerdown that lands while the host's previous tap is still in
      // flight is dropped WHOLESALE by the shared serialization gate
      // (app.js runRoP2SoftkeyTap: `if (rop2SoftkeyTapBusy ...) return` —
      // nothing stored, no verdict, no tapSeq), the same as a native press
      // MainFrame_setTouchPoint @0x5be18 drops. A TAKEN tap always publishes
      // (verdict + tapSeq, synchronously at the end of the handler), so an
      // unacknowledged tap is re-sent, exactly like the popup branch below —
      // never while an acknowledgement is visible, so no page is skipped.
      const turnBy = Date.now() + 25000;
      for (;;) {
        await tapAt(120, 200, 'rop2-opening-dialogue-advance'); taps += 1;
        const turned = await poll(page, async () => {
          const v = await rop2OpeningState(page); assertNoErr(v, 'rop2-opening-turn');
          const moved = v.state !== 'wait:dialogue' || `${v.dialogueText}§${v.dialoguePage}` !== before;
          return (v.tap !== tapBefore || v.tapSeq !== seqBefore || moved)
            ? { ok: true, value: true } : { ok: false, detail: `park holding ${before}` };
        }, { timeoutMs: turnBy - Date.now() > 4000 ? 4000 : 250, intervalMs: 80, describe: 'opening park turns (verdict republished / page/state/text moved)' }).catch(() => false);
        if (turned) break;
        if (Date.now() > turnBy) throw new Error(`timeout waiting for opening park turns (verdict republished / page/state/text moved): park holding ${before}`);
        ctx.record({ dialogueRetap: 'rop2-opening', reason: 'no verdict/tapSeq within 4s (busy-dropped tap)', park: before.slice(0, 40) });
      }
      continue;
    }
    if (st.state === 'wait:select') {
      const parsed = await poll(page, async () => {
        const v = await rop2OpeningState(page); assertNoErr(v, 'rop2-opening-select');
        if (v.state !== 'wait:select') return { ok: true, value: null }; // already answered
        const p = parseSelectPaint(v.selectPaint);
        return p ? { ok: true, value: p } : { ok: false, detail: 'select paint not published yet' };
      }, { timeoutMs: 15000, intervalMs: 80, describe: 'opening select publishes its live paint' });
      if (parsed === null) continue;
      assert.equal(parsed.cells.length, 0, 'opening select is untimed (no strip cells)');
      const { zones } = deriveRowZones(parsed);
      assert.equal(zones.length, 2, 'opening select renders 2 rows');
      const current = zones.find((z) => z.selected);
      assert.ok(current && current.y === zones[0].y, 'cursor seeds row 0 (본다, the drain-matching answer)');
      // The confirm press can be dropped without effect: a dialogue-advance
      // press still PENDING in the touch latch when the last page closed is
      // consumed by the select's first frame instead (verdict `select:none`
      // at the dialogue point), and MainFrame_setTouchPoint @0x5be18 drops a
      // press while that point stands (`event:touch-dropped`) — or the host's
      // serialization gate drops it whole while a tap is in flight. The
      // press is on the CURSOR row (row 0), which the select confirms on
      // tap, so re-sending it until the select closes is idempotent: it can
      // only confirm row 0, never pick another.
      const selBy = Date.now() + 15000;
      for (;;) {
        await tapAt(current.x + current.w / 2, current.y + current.h / 2, 'rop2-opening-select-confirm');
        taps += 1;
        const closed = await poll(page, async () => ((await rop2OpeningState(page)).state !== 'wait:select'
          ? { ok: true, value: true } : { ok: false, detail: 'select still open' }),
        { timeoutMs: selBy - Date.now() > 3000 ? 3000 : 250, intervalMs: 80, describe: 'opening select confirm' }).catch(() => false);
        if (closed) break;
        if (Date.now() > selBy) break;
        const v = await rop2OpeningState(page);
        ctx.record({ selectRetap: 'rop2-opening', lastVerdict: v.tap });
      }
      selects += 1;
      await poll(page, async () => ((await rop2OpeningState(page)).state !== 'wait:select'
        ? { ok: true, value: true } : { ok: false, detail: 'select still open' }),
      { timeoutMs: 15000, intervalMs: 80, describe: 'opening select confirms row 0' });
      continue;
    }
    if (st.state === 'wait:popup') {
      // Gate on the painted identity first (same repaint-atomics argument as
      // the dialogue gate), then dismiss by the frame tap the pack-2
      // acquisition owner routes (src/ui/rop2/host/acquisition.js
      // handlePointer dismisses on ANY tap outside the left softkey zone —
      // tapPopupControl's pack-2 arm is exactly this frame tap: no RoP1
      // #acquire-layer mounts under game 2). The park-turn condition is the
      // IDENTITY turning, not only the wait ending: adjacent popups can keep
      // `wait:popup` published across both parks.
      const pid = await poll(page, async () => {
        const v = await rop2OpeningState(page); assertNoErr(v, 'rop2-opening-popup-park');
        if (v.state !== 'wait:popup') return { ok: true, value: null }; // already gone
        const id = openingPopupIdentity(v);
        return id ? { ok: true, value: id } : { ok: false, detail: 'popup paint not published yet' };
      }, { timeoutMs: 15000, intervalMs: 60, describe: 'opening popup parks with its painted identity' });
      if (pid === null) continue;
      if (!popupTexts.includes(pid)) popupTexts.push(pid);
      // Re-tap until THIS popup's identity turns (a tap can be busy-dropped
      // by an in-flight pump repaint, exactly like native play). Never tap
      // once the wait is gone: the caller loop owns the next park.
      const turnBy = Date.now() + 25000;
      for (;;) {
        await tapAt(120, 200, 'rop2-opening-popup-dismiss'); taps += 1;
        ctx.record({ popupAck: 'rop2-opening', via: 'frame-tap', popup: pid });
        const turned = await poll(page, async () => {
          const v = await rop2OpeningState(page); assertNoErr(v, 'rop2-opening-popup-turn');
          const next = openingPopupIdentity(v);
          return (v.state !== 'wait:popup' || (next !== null && next !== pid))
            ? { ok: true, value: true } : { ok: false, detail: `popup ${pid} still painted` };
        }, { timeoutMs: turnBy - Date.now() > 4000 ? 4000 : 250, intervalMs: 80, describe: `opening popup ${pid} dismisses` }).catch(() => false);
        if (turned) break;
        if (Date.now() > turnBy) throw new Error(`opening popup ${pid} never turned`);
      }
      continue;
    }
    // Effect/auto waits (yield/screenFx/delay/title): the pump owns them —
    // wait for it to reach the next park, NEVER tap here.
    await poll(page, async () => {
      const v = await rop2OpeningState(page); assertNoErr(v, 'rop2-opening-auto');
      return ((v.state === 'idle' && v.bandOwner === 'idle') || v.state === 'wait:dialogue' || v.state === 'wait:select' || v.state === 'wait:popup'
        || v.state === 'blocked' || v.state === 'gameover' || v.state === 'credits')
        ? { ok: true, value: v } : { ok: false, detail: `pump working (${v.state})` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'pump reaches the next park' });
  }
}

/** True once a dialogue park is consistent enough to act on: the pump has
 *  moved past the dialogue, the skip already started, or the held text has
 *  repainted (the module header's repaint-atomics argument). */
function isCutsceneDialogueReady(v) {
  if (v.state !== 'wait:dialogue') return true;
  if (v.dialogueState === 'skipping') return true;
  return v.dialogueState === 'held' && typeof v.dialogueText === 'string' && v.dialogueText.length > 0;
}

/**
 * Advance one cutscene dialogue park by arming the native '#' skip: the
 * tap lands in ROP2_HUD_EVENT_ZONES.right, where the host's movie-skip arm
 * posts the skip key instead of paging the textbox.
 * @param {any} page
 * @param {(x: number, y: number, label: string) => Promise<any>} tapAt
 * @param {string} label
 * @returns {Promise<void>}
 */
async function advanceCutsceneDialogueSkip(page, tapAt, label) {
  const v = await poll(page, async () => {
    const s = await rop2OpeningState(page);
    assertNoErr(s, label);
    return isCutsceneDialogueReady(s)
      ? { ok: true, value: s }
      : { ok: false, detail: `cutscene dialogue park pending (${s.dialogueState})` };
  }, { timeoutMs: 8000, intervalMs: 40, describe: `${label} cutscene dialogue park` });
  if (v.state !== 'wait:dialogue' || v.dialogueState === 'skipping') {
    await page.waitForTimeout(80);
    return;
  }
  const beforeText = v.dialogueText;
  await tapAt(218, 390, `${label}-skip`);
  await poll(page, async () => {
    const next = await rop2OpeningState(page);
    assertNoErr(next, label);
    const turned = next.state !== 'wait:dialogue'
      || next.dialogueState === 'skipping'
      || next.dialogueText !== beforeText;
    return turned
      ? { ok: true, value: true }
      : { ok: false, detail: 'cutscene dialogue still parked' };
  }, { timeoutMs: 3000, intervalMs: 60, describe: `${label} cutscene skip lands` }).catch(() => false);
}

/**
 * Confirm row 0 of the cutscene's timed op65 select: scene 92 F31 paints
 * the select ("스위치를 눌렀다"); confirming row 0 latches select-switch
 * 26, staged cond-13 routes F28, and F28 runs into op15[15]. The cursor
 * row is re-tapped until the select closes because a press can be
 * busy-dropped while a tap is still in flight.
 * @param {any} page
 * @param {(x: number, y: number, label: string) => Promise<any>} tapAt
 * @param {string} label
 * @returns {Promise<void>}
 */
async function confirmCutsceneSelectRow0(page, tapAt, label) {
  const parsed = await poll(page, async () => {
    const v = await rop2OpeningState(page);
    assertNoErr(v, label);
    if (v.state !== 'wait:select') return { ok: true, value: null };
    const p = parseSelectPaint(v.selectPaint);
    return p ? { ok: true, value: p } : { ok: false, detail: 'cutscene select paint not published yet' };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label} cutscene select paint` });
  if (parsed === null) return;
  const { zones } = deriveRowZones(parsed);
  assert.ok(zones.length >= 1, `${label}: cutscene select paints at least one row`);
  const row0 = zones[0];
  const cx = row0.x + row0.w / 2;
  const cy = row0.y + row0.h / 2;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    await tapAt(cx, cy, `${label}-select`);
    const closed = await poll(page, async () => {
      const v = await rop2OpeningState(page);
      assertNoErr(v, label);
      return v.state !== 'wait:select'
        ? { ok: true, value: true }
        : { ok: false, detail: 'cutscene select still open' };
    }, { timeoutMs: 2000, intervalMs: 80, describe: `${label} cutscene select confirm` }).catch(() => false);
    if (closed) return;
  }
}

/**
 * Play a pack-2 cutscene re-entry to its authored gameover by genuine
 * player input only: dialogue parks are skipped with the native right
 * softkey ('#' movie skip), the timed op65 select is confirmed on row 0,
 * and popups (src/packs/rop2/adapters/ui/acquisition.js) are dismissed with a
 * frame tap. Effect/auto waits are never tapped. Returns the first
 * rop2OpeningState read that reports `gameover`; throws on a blocked or
 * credits terminal, on a cutscene that falls back to idle, and on budget
 * exhaustion.
 * @param {any} ctx
 * @param {{ tap?: ((x: number, y: number, label: string) => Promise<any>) | null, label?: string, timeoutMs?: number }} [options]
 * @returns {Promise<any>}
 */
export async function rop2PlayCutsceneToGameOver(ctx, { tap = null, label = 'rop2-cutscene', timeoutMs = 90000 } = {}) {
  const { page } = ctx;
  const tapAt = tap ?? ((x, y, l) => tapCanvasLogical(ctx, x, y, l));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const st = await rop2OpeningState(page);
    assertNoErr(st, label);
    if (st.state === 'gameover') return st;
    if (st.state === 'blocked' || st.state === 'credits') {
      throw new Error(`${label}: unexpected terminal ${st.state}`);
    }
    if (st.state === 'idle') {
      await page.waitForTimeout(200);
      const again = await rop2OpeningState(page);
      assertNoErr(again, label);
      if (again.state === 'idle') throw new Error(`${label}: cutscene returned to idle without gameover`);
      continue;
    }
    if (st.state === 'wait:dialogue') {
      await advanceCutsceneDialogueSkip(page, tapAt, label);
      continue;
    }
    if (st.state === 'wait:select') {
      await confirmCutsceneSelectRow0(page, tapAt, label);
      continue;
    }
    if (st.state === 'wait:popup') {
      await tapAt(120, 200, `${label}-popup`);
      await page.waitForTimeout(120);
      continue;
    }
    await page.waitForTimeout(80);
  }
  const last = await rop2OpeningState(page);
  throw new Error(`${label}: timed out after ${timeoutMs}ms waiting for gameover: ${JSON.stringify({ state: last.state, map: last.map, dialogueState: last.dialogueState, tap: last.tap })}`);
}
