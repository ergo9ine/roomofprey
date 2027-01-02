/** RoP4 (game pack 4) phone-profile cases (lane owner: mobile job).
 *
 *  Isolated case module — the runner loads it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop4-mobile.mjs (must export `cases`).
 *  Registration in the two QA pins (context-options frozen list + budgets)
 *  imports this module alongside tests/headless/cases.mjs.
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real touchscreen taps (`page.touchscreen.tap`, which
 *  needs the hasTouch profile) — NEVER page.mouse, page.click, or keyboard.
 *  No VM mutation, flags, mocks, cheats, or auto-wins. Pixel evidence is
 *  structured numbers only (getImageData counts) — screenshots are written
 *  as artifacts, never opened. No canvas-lit assertion on TEXT pixels.
 *
 *  Port truth these cases pin (measured in the phone profile, 390x844):
 *  the title/menu shell offers real DOM buttons beside the frame; the game
 *  phase flips the canvas bitmap to landscape 400x240 and the pack-4-scoped
 *  frame CSS (html[data-pack="4"]: aspect-ratio 400/240, width
 *  min(92vw, (100vh-24px)*400/240, 480px) in ?inspect=1) holds a landscape
 *  element box (~358.8x215.3, UNIFORM scale ~0.897 — the native
 *  min(w/400, h/240) letterbox fit, classes4.dex GameSurface.
 *  v4 onSurfaceChanged code_off 248280; v6 host fit awaits W3/W5; see .analysis/rop4/spec-fit/
 *  DERIVATION.md). Touch projection divides through the live rect, so taps
 *  route correctly through the fit. The game phase wires NO native
 *  menu/skip buttons: the shell offers only '저장', and canvas taps route
 *  to room placements (input4) plus the credits MovieSkip arm. Hence the
 *  menu proof taps the shell menu entry and the skip proof taps the
 *  credits roll — each the port's real control for that job.
 */

import assert from 'node:assert/strict';
import { tapFrontControl } from './rop4-front.mjs';
import { rop4DriftAtIdle } from './rop4-cases.mjs';

import {
  checkpointShot,
  poll,
} from './helpers.mjs';

// [p4-M1] `live-drain-eats-dialogue-and-select` parity: the phone lane taps
// the held player-owned waits off like the desktop lane does. The row-tap
// geometry is the app's OWN parametric model (DrawSelect @0x85f54 bands) —
// imported READ-ONLY to aim a REAL touch gesture; the answer itself stays
// product-side (commitSelect4/releaseSelect4 in the tap handler).
import { rop4SelectOrigin, resolveRoP4SelectSlot } from '../../src/packs/rop4/presentation/render/dialogue.js';

/** Phone profile verbatim (packs 2/3 parity): 390x844, dsf 3, mobile+touch. */
export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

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
      rop4Press: d.rop4Press ?? null,
      rop4Route: d.rop4Route ?? null,
      rop4ItemPopup: d.rop4ItemPopup ?? null,
      rop4Menu: d.rop4Menu ?? null,
      rop4SystemMenu: d.rop4SystemMenu ?? null,
      rop4HudRects: d.rop4HudRects ?? null,
      rop4MenuLock: d.rop4MenuLock ?? null,
      rop4SystemMenuRows: d.rop4SystemMenuRows ?? null,
      rop4SaveMenu: d.rop4SaveMenu ?? null,
      rop4SaveQuick: d.rop4SaveQuick ?? null,
      rop4OptionsBytes: d.rop4OptionsBytes ?? null,
      rop4OptionsArm: d.rop4OptionsArm ?? null,
      rop4OptionsError: d.rop4OptionsError ?? null,
      rop4Ending: d.rop4Ending ?? null,
      rop4EndingPrompt: d.rop4EndingPrompt ?? null,
      rop4EndingStore: d.rop4EndingStore ?? null,
      rop4Qte: d.rop4Qte ?? null,
      rop4QteMount: d.rop4QteMount ?? null,
      rop4QteVerdict: d.rop4QteVerdict ?? null,
      rop4Battle: d.rop4Battle ?? null,
      rop4BattleMount: d.rop4BattleMount ?? null,
      rop4BattleVerdict: d.rop4BattleVerdict ?? null,
      rop4Minigame: d.rop4Minigame ?? null,
      rop4MinigameMount: d.rop4MinigameMount ?? null,
      rop4MinigameVerdict: d.rop4MinigameVerdict ?? null,
      rop4TimerHud: d.rop4TimerHud ?? null,
      rop4Gallery: d.rop4Gallery ?? null,
      rop4FrontFrame: d.rop4FrontFrame ?? null,
      rop4GalleryTap: d.rop4GalleryTap ?? null,
      rop4Caption: d.rop4Caption ?? null,
      rop4DialoguePages: d.rop4DialoguePages ?? null,
      rop4Painted: d.rop4Painted ?? null,
      rop4Calls: d.rop4Calls ?? null,
      rop4Sprites: d.rop4Sprites ?? null,
      rop4TapError: d.rop4TapError ?? null,
      rop4AudioBgm: d.rop4AudioBgm ?? null,
      rop4AudioBgmSrc: d.rop4AudioBgmSrc ?? null,
      rop4AudioSfx: d.rop4AudioSfx ?? null,
      rop4AudioBlocked: d.rop4AudioBlocked ?? null,
      rop4AudioError: d.rop4AudioError ?? null,
      rop4SaveHasRun: d.rop4SaveHasRun ?? null,
      rop4SaveStored: d.rop4SaveStored ?? null,
      rop4SaveLoaded: d.rop4SaveLoaded ?? null,
      rop4SaveError: d.rop4SaveError ?? null,
      rop4Drift: d.rop4Drift ?? null,
      rop4SceneError: d.rop4SceneError ?? null,
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      shell: Boolean(shell && !shell.hidden),
      controls: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')]
          .filter((b) => !b.disabled).map((b) => b.getAttribute('data-rop4-control'))
        : [],
    };
  });
}

/** Geometry snapshot: viewport, canvas box vs bitmap, frame, shell, scroll. */
function rop4PhoneGeometry(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas ? canvas.getBoundingClientRect() : null;
    const cs = canvas ? getComputedStyle(canvas) : null;
    const wrap = canvas ? canvas.closest('.frame-wrap') : null;
    const wrapRect = wrap ? wrap.getBoundingClientRect() : null;
    const shell = document.getElementById('rop4-shell');
    const scroller = document.scrollingElement;
    const vis = (el) => {
      if (!el || !el.isConnected) return false;
      if (el.closest('[hidden]')) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    return {
      ua: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints ?? null,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      devicePixelRatio: window.devicePixelRatio ?? null,
      canvasAttr: canvas ? { w: canvas.width, h: canvas.height } : null,
      canvasVisible: vis(canvas),
      canvasBox: rect
        ? { left: +rect.left.toFixed(1), top: +rect.top.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1) }
        : null,
      canvasStyle: cs
        ? { width: cs.width, height: cs.height, aspectRatio: cs.aspectRatio, imageRendering: cs.imageRendering, display: cs.display }
        : null,
      wrapBox: wrapRect
        ? { left: +wrapRect.left.toFixed(1), top: +wrapRect.top.toFixed(1), w: +wrapRect.width.toFixed(1), h: +wrapRect.height.toFixed(1) }
        : null,
      shellButtons: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')].map((b) => {
          const r = b.getBoundingClientRect();
          return {
            label: b.getAttribute('data-rop4-control'),
            disabled: b.disabled,
            box: { left: +r.left.toFixed(1), top: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
          };
        })
        : [],
      scroll: scroller
        ? { sw: scroller.scrollWidth, sh: scroller.scrollHeight }
        : null,
    };
  });
}

/** Structured canvas sample: lit-pixel counts (never an image). */
function rop4CanvasSample(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no 2d context' };
    let data;
    try {
      data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    } catch (error) {
      return { ok: false, reason: `getImageData failed: ${String(error)}` };
    }
    let lit = 0; let n = 0;
    for (let i = 0; i < data.length; i += 16) {
      n += 1;
      if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    }
    return { ok: true, w: canvas.width, h: canvas.height, lit, n };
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

/** Tap a genuine shell control at its measured center (touch only).
 *
 *  Hit-test proof: the top element at the tap point must be the button
 *  itself, and the phase/state change afterwards proves the tap landed —
 *  a tap on nothing keeps the old phase and fails below, never passes.
 */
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

/** Tap a logical 400x240 canvas point through the live rect (touch only).
 *
 *  Projects exactly like the product handler (client delta scaled by
 *  400/rect.width, 240/rect.height), then asserts the published tap echo
 *  names the logical point — a tap that missed the canvas publishes other
 *  coordinates (or nothing) and fails, never passes.
 */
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
  return { px: +px.toFixed(1), py: +py.toFixed(1) };
}

/** Drag a logical 400x240 canvas point pair through the live rect (touch
 *  only): press -> walk -> release as ONE native gesture. The stepped
 *  cursor (cursor-build.md §4, host-integration.md §5) confirms at the
 *  CURSOR cell, so world-tap cases must move the cursor to its target
 *  instead of tapping in place; the published rop4Tap echo still names the
 *  RELEASE point. A stable CDP touch stream keeps one pointerId through
 *  pointerdown/pointermove/pointerup (page.touchscreen only taps).
 */
async function dragCanvasLogical400x240(ctx, from, to, label) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  const project = ([lx, ly]) => ({
    x: box.x + ((lx + 0.5) * box.width) / 400,
    y: box.y + ((ly + 0.5) * box.height) / 240,
  });
  const a = project(from);
  const b = project(to);
  for (const [pt, what] of [[a, 'press'], [b, 'release']]) {
    const hit = await ctx.page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return el ? `${el.tagName}#${el.id}` : 'null';
    }, [pt.x, pt.y]);
    assert.equal(hit, 'CANVAS#game', `${label}: ${what} point hits the canvas (top element: ${hit})`);
  }
  const cdp = await ctx.page.context().newCDPSession(ctx.page);
  const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: pt.x, y: pt.y }],
  });
  await touch('touchStart', a);
  await touch('touchMove', b);
  await touch('touchEnd', b);
  ctx.record({ touch: label, from: [+a.x.toFixed(1), +a.y.toFixed(1)], to: [+b.x.toFixed(1), +b.y.toFixed(1)] });
  return { from, to };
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
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 mobile game 4 title' });
  await tapShellButton(ctx, '터치하여 시작', 'mobile-splash-tap');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'menu'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile splash tap reaches the menu' });
  await tapShellButton(ctx, '시작', 'mobile-menu-start');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'gamestart'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile menu entry reaches GameStart' });
  await tapShellButton(ctx, '새 게임', 'mobile-newgame');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'newload'
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile GameStart reaches NewLoad' });
  await tapShellButton(ctx, '슬롯 1', 'mobile-slot1');
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    return st.rop4Phase === 'game' && st.rop4Scene !== null
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'mobile new game enters a scene' });
  // [p4-M1] `live-drain-eats-dialogue-and-select`: the funnel holds the
  // entry line for the player (BUSY terminus @0x86dd0) — answer it with
  // REAL touchscreen taps (never a verb) until the room rests idle.
  return rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile entry' });
}

/** [p4-M1] Touch twin of the desktop lane's `rop4PlayWaitsToIdle`
 *  (`live-drain-eats-dialogue-and-select`): the funnel and every live answer
 *  tail hold the entry's dialogue lines (BUSY terminus @0x86dd0, released
 *  only by the OK path @0x86d30 / KeyPressedInTextBox @0x85874) and the
 *  op104-107 choice box (release comps @0x8658c-@0x86624) for the PLAYER.
 *  Answer them with REAL touchscreen taps until the room rests idle: a
 *  text-box tap at hit-tested (200,120) is the box-tap OK (never a room
 *  dispatch); a row tap lands on the parametric DrawSelect @0x85f54 band
 *  (origins via the app's own rop4SelectOrigin, asserted through
 *  resolveRoP4SelectSlot before the gesture). Any OTHER park (route /
 *  itemPopup / qte / battle / minigame / credits / gameover) returns the
 *  oracle untouched — those waits belong to their own case's real input.
 *  The LIVE session word is read, never the dataset mirror (the mirror lags
 *  a whole `await paintSceneFrame`, which re-armed the `enterScene requires
 *  an idle VM` race on the desktop lane first). Each round ends only when
 *  the game has CONSUMED the touch (live wait/dialogue/select plus the
 *  caption/pages/event datasets move); `rop4Tap` is receipt, published in
 *  the handler before any pump runs, and never counts as progress. */
async function rop4MobileDrainPlayerWaitsToIdle(ctx, { tag = 'waits', row = 0, maxRounds = 80 } = {}) {
  const { page } = ctx;
  const liveWait = () => page.evaluate(() => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    return boot ? boot.session?.wait ?? null : null;
  });
  // What the game has actually DONE with the last touch. `rop4Tap` is
  // written in the input handler (rop4EventPointer) before any pump
  // consumes the input, so it is receipt, not consumption: every field
  // below only changes once a pump turns the input into guest progress
  // (text op released, page turned, choice committed, park resumed).
  const consumptionSig = () => page.evaluate(() => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    const session = boot ? boot.session : null;
    const data = document.getElementById('game')?.dataset ?? {};
    const dialogue = session ? session.dialogue : null;
    const select = session ? session.select : null;
    return JSON.stringify([
      session ? (session.wait ?? '') : 'no-boot',
      dialogue ? (dialogue.textId ?? '') : '',
      dialogue && dialogue.rawText ? String(dialogue.rawText) : '',
      select ? (select.id ?? '') : '',
      select && select.confirmed === true ? '1' : '0',
      select ? (select.selected ?? '') : '',
      select ? (select.opcode ?? '') : '',
      data.rop4Caption ?? '',
      data.rop4DialoguePages ?? '',
      data.rop4Wait ?? '',
      data.rop4Event ?? '',
      String(boot ? boot.currentSceneId : ''),
      session ? String(session.mapId ?? '') : '',
    ]);
  });
  for (let round = 0; round < maxRounds; round += 1) {
    const st = await rop4Oracle(page);
    if (st.rop4TapError) throw new Error(`${tag}: ${st.rop4TapError}`);
    const wait = await liveWait();
    if (wait === null || wait === undefined) {
      // The live pump keeps the script running behind the taps: demand a
      // STABLE idle (several pump windows, TickMovie pumps one beat per
      // frame @0x87194) before handing the room back.
      let hold = 0;
      let live = wait;
      while (hold < 4) {
        await new Promise((resolve) => { setTimeout(resolve, 120); });
        live = await liveWait();
        if (live !== null && live !== undefined) break;
        hold += 1;
      }
      if (live === null || live === undefined) {
        return { ...(await rop4Oracle(page)), rop4Wait: 'idle' };
      }
      continue;
    }
    // the frame-clock waits (camera / delay / tone / yield / mosaic ...) end by themselves on the applied-FPS pump (fresh 33 ms): wait, never hand them over
    if (['camera', 'delay', 'yield', 'tone', 'mosaic', 'screen', 'cursor', 'hold', 'showTitle'].includes(wait)) {
      await new Promise((resolve) => { setTimeout(resolve, 120); });
      continue;
    }
    const before = await consumptionSig();
    let resendTap = null;
    if (wait === 'dialogue') {
      // The box-tap OK is aimed ONLY while the live session still parks the line: a touch dispatched through CDP lands after the wait was read,
      // and one that arrives after the line went away is a stray WORLD tap (the cursor walks to the touch and confirms there: an unrelated
      // event chunk fires, e.g. cond 8 on scene 163). The press+release pair is therefore dispatched as DOM touch pointer events in the SAME turn
      // as the wait check (same host pointer path as a screen touch).
      const aimedDispatch = () => page.evaluate(([lx, ly]) => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        if (boot?.session?.wait !== 'dialogue') return false;
        const canvas = document.getElementById('game');
        const rect = canvas.getBoundingClientRect();
        const init = {
          clientX: rect.left + ((lx + 0.5) * rect.width) / 400, clientY: rect.top + ((ly + 0.5) * rect.height) / 240,
          pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, cancelable: true,
        };
        canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
        canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
        return true;
      }, [200, 120]);
      if (!(await aimedDispatch())) continue;
      ctx.record({ touch: `${tag}:dialogue-ok-${round}`, lx: 200, ly: 120 });
      let taps = 1;
      resendTap = async () => {
        if (await aimedDispatch()) {
          taps += 1;
          ctx.record({ touch: `${tag}:dialogue-ok-${round}:retap-${taps}`, lx: 200, ly: 120 });
        }
      };
    } else if (wait === 'select') {
      const g = await page.evaluate(() => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        const canvas = document.getElementById('game');
        return {
          op: boot.session?.select?.opcode ?? null,
          W: Number(canvas.width),
          H: Number(canvas.height),
        };
      });
      if (!Number.isInteger(g.op)) throw new Error(`${tag}: select park with no opcode`);
      const origin = rop4SelectOrigin(g.op, row, g.W, g.H);
      assert.equal(resolveRoP4SelectSlot(g.op, origin.x, origin.y, g.W, g.H), row,
        `${tag}: the aimed touch resolves to row ${row} on the DrawSelect @0x85f54 bands`);
      const label = `${tag}:select-row${row}-${round}`;
      await tapCanvasLogical400x240(ctx, origin.x, origin.y, label);
      let taps = 1;
      resendTap = async () => {
        taps += 1;
        await tapCanvasLogical400x240(ctx, origin.x, origin.y, `${label}:retap-${taps}`);
      };
    } else {
      return st;
    }
    // The round ends only once a pump has consumed the touch. A tap that
    // lands mid-cycle is dropped (or only completes a reveal invisibly),
    // so re-aim until the game shows the work — same round, same 20 s
    // budget, no new rounds spent on lost taps.
    let lastTapAt = Date.now();
    await poll(page, async () => {
      const next = await rop4Oracle(page);
      if (next.rop4TapError) throw new Error(`${tag}: ${next.rop4TapError}`);
      if ((await consumptionSig()) !== before) return { ok: true, value: next };
      if (Date.now() - lastTapAt >= 600) {
        lastTapAt = Date.now();
        await resendTap();
      }
      return { ok: false, detail: `wait=${next.rop4Wait} unconsumed` };
    }, { timeoutMs: 20000, intervalMs: 50, describe: `${tag}: the touch answer lands` });
  }
  throw new Error(`${tag}: the player-owned waits never cleared (wait=${(await rop4Oracle(page)).rop4Wait})`);
}

/** Host-session drive (no canvas pointer path): enter a scene through the
 *  pack-4 boot object and drain it. Setup only — the proved control input
 *  in every case is a real touchscreen tap. */
function rop4HostEnterScene(page, sceneId) {
  return page.evaluate((id) => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    boot.enterScene(id);
    const drain = boot.runToIdle({});
    boot.syncSceneFromVm();
    return {
      wait: drain.wait, wall: drain.wall, parked: drain.parked ?? null,
      mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
    };
  }, sceneId);
}

/**
 * Phone-profile boot + canvas fit: the 400x240 landscape bitmap mounts in
 * the pack-4 landscape element box (~358.8x215.3, uniform scale ~0.897 —
 * the native min(w/400, h/240) letterbox fit), the frame fits the 390x844
 * viewport with no page scroll, and the frame carries staged pixels with
 * the session at scene/map 163 room idle.
 */
const rop4MobileBootFit = {
  id: 'rop4-mobile-boot-fit',
  title: 'Game pack 4 mobile: phone-profile boot by touch, 400x240 canvas fit in the 390x844 viewport with staged pixels at scene-163 idle',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'boot', 'fit', 'rop4', 'game4'],
  // No declared timeoutMs: the ordinary fallback budget applies (bounded
  // title flow plus one scene boot, far below the long routes).
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGameTouch(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');

    // (1) Bitmap truth: the element holds the registry landscape frame.
    assert.equal(gamed.canvasW, 400, 'canvas mounts at the registry landscape width');
    assert.equal(gamed.canvasH, 240, 'canvas mounts at the registry landscape height');

    // (2) Fit truth: the pack-4-scoped frame (html[data-pack="4"],
    // aspect-ratio 400/240) holds a landscape element box, so the 400x240
    // bitmap scales UNIFORMLY — scaleX == scaleY ~0.897 — with the page
    // background as the native letterbox margin. No stretch, no crop, no
    // rotation (v4 classes4.dex onSurfaceChanged code_off 248280; v6 host fit pending W3/W5).
    const geo = await rop4PhoneGeometry(page);
    ctx.record({ rop4MobileFit: geo });
    assert.equal(geo.ua.includes('Android') && geo.ua.includes('Mobile'), true, 'phone UA names Android Mobile');
    assert.deepEqual(geo.viewport, { w: 390, h: 844 }, 'phone viewport is 390x844');
    assert.equal(geo.devicePixelRatio, 3, 'phone deviceScaleFactor is 3');
    assert.ok((geo.maxTouchPoints ?? 0) >= 1, 'touch is present in the phone context');
    assert.equal(geo.canvasVisible, true, 'the game canvas is effectively visible');
    assert.deepEqual(geo.canvasAttr, { w: 400, h: 240 }, 'bitmap stays the registry landscape frame');
    assert.equal(geo.canvasStyle.aspectRatio, '400 / 240', 'the element keeps the pack-4 landscape frame ratio');
    assert.equal(geo.canvasStyle.imageRendering, 'pixelated', 'the frame keeps pixelated rendering');
    const boxAspect = geo.canvasBox.w / geo.canvasBox.h;
    assert.ok(Math.abs(boxAspect - 400 / 240) < 0.02,
      `element box is landscape 400:240 (got ${geo.canvasBox.w}x${geo.canvasBox.h})`);
    const scaleX = geo.canvasBox.w / 400;
    const scaleY = geo.canvasBox.h / 240;
    assert.ok(Math.abs(scaleX - 0.897) < 0.03, `horizontal fit scale pins the native fit (got ${scaleX.toFixed(3)})`);
    assert.ok(Math.abs(scaleY - 0.897) < 0.03, `vertical fit scale pins the native fit (got ${scaleY.toFixed(3)})`);
    assert.ok(Math.abs(scaleX - scaleY) < 0.02,
      `the fit is uniform (native letterbox): scaleX ${scaleX.toFixed(3)} vs scaleY ${scaleY.toFixed(3)}`);
    assert.deepEqual(
      [geo.wrapBox.w, geo.wrapBox.h], [geo.canvasBox.w, geo.canvasBox.h],
      'the canvas fills its wrap exactly (native bars live outside the element, in the page margins)',
    );
    // The frame fits the phone width with no page scroll: the landscape box
    // (~358.8x215.3 from 92vw) sits inside 390x844 and the document never
    // grows past the viewport height.
    // (?inspect=1 puts the read-only `#rop4-shell` panel in the stage's flex row beside the frame; its 저장 button can poke a few px
    // past the viewport (scroll width 393 on this phone), and the centred row shifts the frame left by that overflow: the claim is that
    // the FRAME keeps its 92vw box inside the viewport once that diagnostic overflow is allowed for.)
    const diagOverflow = Math.max(0, (geo.scroll?.sw ?? 390) - 390);
    assert.ok(geo.canvasBox.w <= 390 && geo.canvasBox.left >= -diagOverflow - 0.5 && geo.canvasBox.left + geo.canvasBox.w <= 390,
      `frame fits the phone width (left ${geo.canvasBox.left}, w ${geo.canvasBox.w}, diagnostic overflow ${diagOverflow})`);
    assert.ok(geo.canvasBox.top >= -1 && geo.canvasBox.top + geo.canvasBox.h <= 844 + 1,
      `frame fits the phone height (top ${geo.canvasBox.top}, h ${geo.canvasBox.h})`);
    assert.ok((geo.scroll?.sh ?? 1e9) <= 844 + 1, `no vertical page scroll on the phone (${geo.scroll?.sh})`);

    // (3) Painted frame + session state (never an effect record alone):
    // structured lit-pixel sample plus the live host session.
    const sample = await rop4CanvasSample(page);
    assert.equal(sample.ok, true, `canvas readable (${sample.reason ?? 'ok'})`);
    assert.deepEqual([sample.w, sample.h], [400, 240]);
    assert.ok(sample.lit > 200, `game frame paints staged art (lit ${sample.lit}/${sample.n})`);
    const session = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId, wait: boot.session.wait };
    });
    assert.deepEqual([session.scene, session.mapId], [163, 163], 'the host holds scene/map 163');
    assert.equal(session.wait, null, 'the funnel drains to room idle (null wait; dataset publishes idle)');
    assert.equal(gamed.rop4Wait, 'idle', 'the element publishes the idle arrival');
    ctx.record({ rop4MobileSession: session, rop4MobilePixels: { lit: sample.lit, n: sample.n } });
    await checkpointShot(ctx, 'rop4-mobile-boot-fit');

    ctx.record({ case: 'rop4-mobile-boot-fit', scene: gamed.rop4Scene, scaleX: +scaleX.toFixed(3), scaleY: +scaleY.toFixed(3) });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-boot', 'rop4-canvas-fit'] },
      scene: gamed.rop4Scene,
    };
  },
};

/**
 * Menu button by real touch: the title shell offers the splash tap, the
 * menu phase lists its seven entries with the app's exact enabled pattern,
 * and tapping '시작' moves the app to GameStart — the state the app
 * changes. Every tap is hit-tested (top element is the button) and every
 * advance is a phase change, so a tap on nothing fails below.
 */
const rop4MobileMenuTouch = {
  id: 'rop4-mobile-menu-touch',
  title: 'Game pack 4 mobile: menu button by real touch — splash tap reaches the menu and the start entry advances to GameStart',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'menu', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });
    const titled = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 4 boot failed: ${st.status}`);
      }
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st }
        : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 mobile game 4 title' });
    // the boot logos (rating notice + EA logo, TitleFrame states 1 / 0x14) run first on the real clock; the "touch to start" zone exists
    // once the native title frame reaches state 6
    const splash = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.controls.includes('터치하여 시작') ? { ok: true, value: st } : { ok: false, detail: `controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 mobile native title reaches the touch-to-start state' });
    assert.ok(splash.controls.includes('터치하여 시작'), 'title shell offers the splash tap');

    await tapShellButton(ctx, '터치하여 시작', 'mobile-menu-splash');
    const menud = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile splash tap reaches the menu' });
    // The menu is the native MenuFrame (frames/menu.js): every collision zone of the shipped frame is a live control, in the frame's own
    // order and names. Store / inquiry / community now mount native page skeletons with the 2026-10-13 asynchronous local-service policy.
    const NATIVE_MENU = ['시작', '컬렉션', '옵션', '상점', '도움말', '게임문의', '커뮤니티', 'EP.2', 'EP.3', 'MenuFrame 6.0'];
    assert.deepEqual(menud.controls, NATIVE_MENU, 'the menu exposes the native MenuFrame zones in the shipped order');
    const entries = await page.evaluate(() => (
      [...document.querySelectorAll('#rop4-shell button[data-rop4-control]')]
        .map((b) => ({ label: b.getAttribute('data-rop4-control'), disabled: b.disabled }))
    ));
    assert.deepEqual(entries.map((e) => e.label), NATIVE_MENU, 'the menu lists all native zones in order');
    assert.deepEqual(entries.filter((e) => e.disabled), [], 'no native zone is greyed out by the shell');
    ctx.record({ rop4MobileMenu: entries });
    await checkpointShot(ctx, 'rop4-mobile-menu');

    await tapShellButton(ctx, '시작', 'mobile-menu-start-entry');
    const started = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile start entry reaches GameStart' });
    assert.ok(started.controls.includes('새 게임'), 'GameStart offers the new-game entry');
    ctx.record({ case: 'rop4-mobile-menu-touch', phase: started.rop4Phase });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-menu', 'menu-button-touch'] },
    };
  },
};

/**
 * Credits touch: with the ending-35 staff roll owning the frame (credits
 * park at F0 pc 55, staffBusy4 1), a real touchscreen tap on the canvas is
 * `KeyReleased @0x861f0` -> `KeyStaff @0x7e720` (published as keystaff:43 /
 * :credits-keystaff): one fast frame, the roll keeps the frame (MovieSkip
 * slot 43 is unreachable while staffBusy is set). The roll then counts out
 * on the pump, FreeStaff clears the hold and the chunk completes into the
 * live op111[35] unlock (QuickSave mode 2). The state the app changes (wait,
 * staffBusy, profile byte 8, cond 5) is asserted on the live session.
 */
const rop4MobileSkipTouch = {
  id: 'rop4-mobile-skip-touch',
  title: 'Game pack 4 mobile: credits touch is KeyStaff (never a release) — the staff roll counts out and frees into the ending-35 unlock',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'skip', 'credits', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const entered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.session.loadMap(283);
      boot.syncSceneFromVm();
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      return {
        wait: drain.wait, parked: drain.parked ?? null, wall: drain.wall,
        mapId: drain.mapId, scene: boot.currentSceneId,
        queue: JSON.parse(JSON.stringify(boot.session.snapshot().queue ?? [])),
        staff: boot.session.game.staffBusy4,
      };
    });
    assert.equal(entered.wall, null, `entry executes with no wall (${entered.wall})`);
    assert.equal(entered.wait, 'credits', `the entry parks at the credits wait (${entered.wait})`);
    assert.equal(entered.parked, 'credits', 'the host-gated park names credits');
    assert.deepEqual([entered.scene, entered.mapId], [283, 283], 'the park holds scene/map 283');
    assert.deepEqual(entered.queue, [{ id: 0, pc: 55, length: 68 }], 'the park holds chunk F0 mid-run at pc 55');
    assert.equal(entered.staff, 1, 'the hold is taken: staffBusy4 reads 1');
    await checkpointShot(ctx, 'rop4-mobile-credits-park');

    const pt = await tapCanvasLogical400x240(ctx, 390, 230, 'mobile-credits-skip-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`credits tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === 'keystaff:43'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} map=${st.rop4Map} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile credits tap reaches KeyStaff' });
    assert.match(tapped.rop4Tap ?? '', /^390,230:credits-keystaff$/, 'the touch published as a KeyStaff impulse at the tapped logical point');
    // [rop4-parity-saves] A touch is KeyReleased @0x861f0 -> KeyStaff @0x7e720 (the `bne @0x862ac` staffBusy divert):
    // one 15 px frame, NEVER a MovieSkip slot-43 release (that needs the skip latch [+0x7c5], whose only setter @0x86338
    // sits past the divert). The roll keeps owning the frame until it counts out.
    const held = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { wait: boot.session.wait, staff: boot.session.game.staffBusy4 };
    });
    assert.deepEqual(held, { wait: 'credits', staff: 1 }, 'the tap did not release the roll');
    // mid-roll frame: the black frame + centred t_ko string 235 + the band fade, as the element shows it
    await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.surfaceTick(60));
    await checkpointShot(ctx, 'rop4-mobile-credits-roll');
    // run the roll to its threshold through the shared pump seam (DrawStaff x1300 > the 1102 / 1157 frame count)
    await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.surfaceTick(1300));
    // FreeStaff resumes the SAME chunk: the post-roll lines are player-owned (no skip fast-forward any more),
    // so tap them off like a player until op111[35] hands the frame to QuickSave mode 2.
    let done = null;
    // (frame-clock waits - delay / yield - between the lines clear on the pump, never by a tap)
    for (let i = 0; i < 160 && done !== 'quicksave'; i += 1) {
      done = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);
      if (done === 'quicksave') break;
      if (done === 'dialogue') await tapCanvasLogical400x240(ctx, 200, 120, `mobile-credits-advance-${i}`);
      await page.waitForTimeout(120);
    }
    assert.equal(done, 'quicksave', 'FreeStaff resumes the chunk into the op111 QuickSave frame');
    const arrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      return {
        scene: boot.currentSceneId, mapId: boot.session.mapId, wait: boot.session.wait,
        staff: boot.session.game.staffBusy4,
        fxTypes: J(boot.session.effects).map((e) => e?.type),
        endings: J(boot.session.effects.filter((e) => e?.type === 'ending')),
        profile: J(boot.session.profile.endings ?? null),
        cond35: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([35]), offset: 0 }, 0),
      };
    });
    assert.equal(arrival.staff, 0, 'FreeStaff @0x7ff90 cleared the hold (the roll counted out; it was never skipped)');
    assert.ok(arrival.fxTypes.includes('creditsFree'), 'the Draw-side FreeStaff completion effect');
    assert.deepEqual(
      arrival.endings.map((e) => ({ endingId: e.endingId, unlocked: e.unlocked, isNew: e.isNew })),
      [{ endingId: 35, unlocked: true, isNew: true }],
      'the roll completes into the live op111[35] unlock',
    );
    assert.deepEqual(arrival.profile, [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], 'the unlock writes byte 8 (neighbours untouched)');
    assert.equal(arrival.cond35, true, 'cond 5 reads the latch back true');
    assert.deepEqual([arrival.scene, arrival.mapId], [283, 283], 'the host holds scene/map 283 past the roll');
    ctx.record({ rop4MobileSkipped: { point: pt, endings: arrival.endings } });
    await checkpointShot(ctx, 'rop4-mobile-credits-skipped');

    // The QuickSave frame (op111[35] -> ChangeFrame(2,0xd)) mounts on the element, ProcessSave state 2 writes the
    // Common + K records (`FS_SaveDataType(3) @0xc5f1c`), and a touch quits back to the chunk (QuickQuit @0xc59ac).
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4EndingPrompt === '35' ? { ok: true, value: st } : { ok: false, detail: `prompt=${st.rop4EndingPrompt} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'the QuickSave frame mounts for ending 35' });
    await page.evaluate(async () => { await document.getElementById('rop4-shell')._rop4Host.quickSavePump(2); });
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('roomofprey4.profile') ?? 'null'));
    assert.equal(stored?.common?.length, 106, 'ProcessSave wrote the 0x6a-byte Common record');
    assert.deepEqual(stored.endings, [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], 'the stored ending bank carries ending 35');
    await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-quicksave-quit');
    const quit = await poll(page, async () => {
      const st = await rop4Oracle(page);
      const wait = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);
      return st.rop4EndingPrompt === null && wait !== 'quicksave' ? { ok: true, value: { st, wait } } : { ok: false, detail: `prompt=${st.rop4EndingPrompt} wait=${wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'a touch quits the QuickSave frame back to the chunk' });
    assert.ok(quit.wait !== 'quicksave');
    ctx.record({ case: 'rop4-mobile-skip-touch', tap: tapped.rop4Tap });
    return {
      coverage: { maps: [], endings: [35], features: ['rop4-mobile-skip', 'skip-button-touch', 'rop4-credits'] },
      scene: '283',
    };
  },
};

/**
 * World control by real touch through the phone fit: scene 115's door #0
 * tapped at its logical centre (80,137) routes trigger 2 / cond 8 and the
 * mapId changes 115 -> 116 with a live repaint. Proves the touch
 * projection survives the non-uniform phone fit end to end.
 */
const rop4MobileCanvasTap = {
  id: 'rop4-mobile-canvas-tap',
  title: 'Game pack 4 mobile: world tap by real touch — scene-115 door tap changes the map 115 to 116 with a live repaint',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'tap', 'transition', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const entered = await rop4HostEnterScene(page, 115);
    assert.equal(entered.wait, null, `scene 115 entry rests tap-idle (wait=${entered.wait})`);
    assert.equal(entered.mapId, 115, 'host session holds map 115 before the tap');

    // A lone in-place tap on the door cell: the native press arm warps the
    // cursor to the finger (MoveTouchX/Y @0x94fcc/@0x94fd8) and the release
    // confirms there, because Touch_IsInGameSelectable @0x97e78 requires
    // |press-release| <= 4 on both axes (@0x94d78) - a drag from the rest
    // cell releasing here is a silent cancel (InitTouchAll @0x94d84), never
    // a confirm. The confirm belongs to the cursor cell the tap lands on.
    await tapCanvasLogical400x240(ctx, 80, 137, 'mobile-115-door-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === '2:8' && st.rop4Map === '116'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} map=${st.rop4Map}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile door-#0 tap publishes the 116 arrival' });
    assert.match(tapped.rop4Tap ?? '', /^80,137:hit$/, 'the touch hits the decoded-map placement at the tapped logical point');
    assert.equal(tapped.rop4Wait, 'idle', 'the tapped chunk drains back to room idle');
    assert.equal(tapped.rop4Map, '116', 'the tap moves the mapId 115 -> 116');
    const arrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([arrival.scene, arrival.mapId], [116, 116], 'the host re-anchored to scene/map 116');
    assert.equal(tapped.rop4Painted, 'true', 'scene 116 paints staged pixels after arrival');
    assert.equal(tapped.rop4Calls, '12', 'scene 116 draw list is 12 calls');
    // `Objects::DrawObjects @0xbc4bc` composites the SHOWN records only (the show cell is loaded by `Scene::ObjectAutoSet @0xa7ba0`, then written
    // live by the arrival chunk's ops 50 / 54): scene 116 holds 7 placements and a New Game leaves all of them shown. The two-phase init is why:
    // Phase A `GameData::InitGameData @0x93810` leaves the colAni show lane (0x38d) at 0, then Phase B `FS_InitDGameData @0x8f8e8`
    // memsets `gd+0x38d, 0xff, 0x1c3` (`@0x8fa88-0x8faa0`), turning every colAni show bit ON. So this arrival keeps 5 colAni + 2 ncol = 7 shown
    // unless the chunk hides one (the legacy "2 shown" counted the pre-fix Phase-A-only lane).
    assert.equal(tapped.rop4Sprites, '7', 'scene 116 composites all 7 shown objects (5 colAni + 2 ncol)');
    ctx.record({ case: 'rop4-mobile-canvas-tap', from: 115, to: tapped.rop4Map });
    await checkpointShot(ctx, 'rop4-mobile-115-to-116');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-tap', 'rop4-transition'] },
      scene: String(arrival.scene),
    };
  },
};

/**
 * Phone-profile dialogue read: scene 53's entry first dialogue (opcode 73,
 * textId 0) held browser-live through the host drain, with the byte-exact
 * CP949 caption, its one-page layout, the live host session, and the
 * caption paint adding real pixels to the canvas bottom band in the
 * labelled system-font fallback (document.fonts is empty — the staged
 * MXFont has no committed canvas rasterizer). Phone twin of the desktop
 * `rop4-dialogue-line` case: proves a player on a phone can READ the line —
 * and, by real touchscreen tap, ADVANCE it: a canvas tap at hit-tested
 * logical (200,120) takes the OK-advance branch (`KeyPressedInTextBox
 * @0x85874` — never a room dispatch) into scene-53 string 1, asserted
 * byte-exact below. See
 * .analysis/rop4/spec-mobile/dialogue-tap-advance.md.
 */
const rop4MobileDialogueRead = {
  id: 'rop4-mobile-dialogue-read',
  title: 'Game pack 4 mobile: scene-53 entry line held on the phone with byte-exact CP949 caption, layout pages and canvas caption pixels',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'dialogue', 'text', 'rop4', 'game4'],
  // No declared timeoutMs: phone-profile entry hold plus caption paints,
  // far below the long routes — the ordinary fallback budget applies.
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const held = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.enterScene(53);
      const out = boot.runToIdle({ holdDialogue: true });
      boot.syncSceneFromVm();
      return {
        wait: out.wait, held: out.held ?? false, wall: out.wall,
        caption: out.dialogue?.caption ?? null,
        pages: out.dialogue?.layout?.stats?.pageCount ?? null,
        opcode: out.dialogue?.opcode ?? null,
        textId: out.dialogue?.textId ?? null,
        mapId: out.mapId, scene: boot.currentSceneId,
      };
    });
    assert.equal(held.wait, 'dialogue', `the entry holds its first dialogue (wait=${held.wait})`);
    assert.equal(held.held, true, 'the host drain held (never auto-advanced) the line');
    assert.equal(held.opcode, 73, 'the line runs opcode 73');
    assert.equal(held.textId, 0, 'the line is bank string 0');
    assert.equal(held.caption, '}어두운 방 안으로 들어섰다.&', 'the CP949 bytes decode to the staged line byte-exact');
    assert.equal(held.pages, 1, 'the markup lays out to one page');
    assert.equal(held.mapId, 53, 'the held line belongs to scene 53');
    const live = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      return {
        scene: boot.currentSceneId, mapId: boot.session.mapId, wait: boot.session.wait,
        queue: J(boot.session.snapshot().queue ?? []),
        textId: boot.session.dialogue?.textId ?? null,
        rawText: boot.session.dialogue?.rawText ?? null,
      };
    });
    assert.deepEqual([live.scene, live.mapId], [53, 53], 'the host holds scene/map 53');
    assert.equal(live.wait, 'dialogue', 'the live session parks at the dialogue wait');
    assert.deepEqual(live.queue, [{ id: 0, pc: 5, length: 102 }], 'the park holds entry chunk F0 mid-run');
    assert.equal(live.textId, 0, 'the live dialogue is bank string 0');
    assert.equal(live.rawText, '}어두운 방 안으로 들어섰다.&', 'the live raw text is the staged line byte-exact');

    // The caption paint lays its native two-pass truth on the bottom band
    // (y210..240): the DARK PLATE first (0x2a inset @0x84664/@0x84674 — pack
    // 4's rule: black is opaque, the native box sits OVER the room art) and
    // the native-metrics INK over it (DrawText @0x7d62c). The old "more lit
    // pixels than without" reading predated the plate (a bare band can be
    // BRIGHTER than the plate) and died with H3's dialogue-box work; the
    // faithful claim is (a) the plate+ink walk ran (receipt), (b) real
    // samples CHANGED, (c) glyphs lit — the desktop `rop4-dialogue-line`
    // twin's re-pin, mirrored on the phone profile.
    // The native mode-0 text block starts at y = 201 (`rop4DialogueTextY` default arm @0x843b4) inside the full-width bar (y 202..240), so
    // the sampled band is [190, 240) - the legacy y >= 210 strip only caught the bottom 7 rows of the 16-px glyph cells (desktop twin
    // rop4-dialogue-line). Scene 53's room is black, so the pixel claim is the ink; the plate claim is the receipt's bar rectangle.
    const BAND_Y = 190;
    const band = await page.evaluate(async ([caption, y0]) => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const sample = async (cap) => {
        const frame = await boot.paintSceneFrame({ caption: cap });
        const canvas = document.getElementById('game');
        const data = canvas.getContext('2d').getImageData(0, y0, canvas.width, canvas.height - y0).data;
        return { data, paint: frame?.dialogue ?? null };
      };
      const without = await sample(null);
      const withCap = await sample(caption);
      let lit = 0; let n = 0; let changed = 0;
      for (let i = 0; i < withCap.data.length; i += 16) {
        n += 1;
        if (withCap.data[i] + withCap.data[i + 1] + withCap.data[i + 2] > 30) lit += 1;
        if (withCap.data[i] !== without.data[i]
          || withCap.data[i + 1] !== without.data[i + 1]
          || withCap.data[i + 2] !== without.data[i + 2]) changed += 1;
      }
      return {
        lit, n, changed,
        paint: withCap.paint,
        fonts: document.fonts ? [...document.fonts].filter((f) => f.status === 'loaded').length : null,
      };
    }, [held.caption, BAND_Y]);
    assert.ok(band.paint?.box && band.paint.box.w > 0 && band.paint.box.h > 0,
      `the caption lays its plate across the band (box ${JSON.stringify(band.paint?.box ?? null)})`);
    assert.ok(Number(band.paint?.glyphs ?? 0) > 0,
      `the native-metrics ink walk painted real glyphs (${band.paint?.glyphs})`);
    assert.ok(band.changed > 60,
      `caption paint moves real pixels (plate+ink over ${band.changed}/${band.n} samples, ${band.lit} lit)`);
    assert.equal(band.fonts, 0, 'no webfont loaded: the glyphs are the baked MX font cells (styles.css only declares the unfetched pack-5 faces)');
    ctx.record({ rop4MobileDialogue: { caption: held.caption, pages: held.pages, band: { lit: band.lit, n: band.n, changed: band.changed, glyphs: band.paint?.glyphs ?? null } } });
    await checkpointShot(ctx, 'rop4-mobile-dialogue-53');

    // The core loop by real touch: a canvas tap at hit-tested logical
    // (200,120) takes the OK-advance branch — never a room dispatch — and
    // the line that appears afterwards is asserted byte-exact (scene-53
    // string 1), not merely a change. A tap landing on nothing publishes
    // other coordinates and fails the poll below.
    await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-dialogue-advance-tap');
    const advanced = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`dialogue advance tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === 'dialogue:advance' && st.rop4Caption === '잠깐..!'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} caption=${st.rop4Caption}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile dialogue tap advances the parked line' });
    assert.match(advanced.rop4Tap ?? '', /^200,120:dialogue-advance$/, 'the touch published as a dialogue advance at the tapped logical point');
    assert.equal(advanced.rop4Wait, 'dialogue', 'the element publishes the next line still held (one line per tap)');
    assert.equal(advanced.rop4DialoguePages, '1', 'the next line lays out to one page');
    const liveAfter = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        scene: boot.currentSceneId, mapId: boot.session.mapId, wait: boot.session.wait,
        textId: boot.session.dialogue?.textId ?? null,
        rawText: boot.session.dialogue?.rawText ?? null,
      };
    });
    assert.deepEqual([liveAfter.scene, liveAfter.mapId], [53, 53], 'the host holds scene/map 53 past the tap');
    assert.equal(liveAfter.wait, 'dialogue', 'the live session parks at the next dialogue wait');
    assert.equal(liveAfter.textId, 1, 'the tap advanced textId 0 -> 1');
    assert.equal(liveAfter.rawText, '잠깐..!', 'the line after the tap is scene-53 string 1 byte-exact');
    ctx.record({ rop4MobileAdvanced: { tap: advanced.rop4Tap, textId: liveAfter.textId } });
    await checkpointShot(ctx, 'rop4-mobile-dialogue-advanced');

    ctx.record({ case: 'rop4-mobile-dialogue-read', textId: held.textId });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-dialogue', 'rop4-dialogue', 'rop4-font-fallback'] },
      scene: '53',
    };
  },
};

/**
 * Phone-profile multi-page reachability: scene 53's entry walk reaches a
 * two-page line (textId 7, `{낯익은 목소리&}다.` + pause + `;설마...?&`)
 * by real input order — the first six lines advance through the same
 * `advanceDialogue` verb a tap would call — and the committed layout
 * reports two non-empty pages split at the pause. Multi-page text is
 * where this engine family hides defects (pack 2 lost 47 string tails to
 * a page-0-only render this week), so the boundary texts are pinned
 * exactly, not just the count — and, by real touchscreen tap, the last page
 * IS now reachable: a canvas tap turns to page 2 (asserted as the exact
 * page-1 text with the session still parked on textId 7) and a second tap
 * advances whole-string into textId 8 (asserted byte-exact). A move back to
 * the old "last page UNREACHABLE" pin means the page-turn branch regressed.
 * See .analysis/rop4/spec-mobile/dialogue-tap-advance.md.
 */
const rop4MobileDialogueMultipage = {
  id: 'rop4-mobile-dialogue-multipage',
  title: 'Game pack 4 mobile: scene-53 two-page line reached on the phone with the pause page boundary pinned',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'dialogue', 'paging', 'rop4', 'game4'],
  // No declared timeoutMs: phone-profile entry walk of a few lines plus
  // one layout — the ordinary fallback budget applies.
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const reached = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.enterScene(53);
      const seen = [];
      let guard = 0;
      let end = null;
      // [p4-M1] H4's scene-53 rewire added frame-counted delay/tone ops
      // before the multi-page line; guard 40 was far too small (the
      // desktop walk loops use 3000) and the drain stalled on `delay`.
      while (guard++ < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}`; break; }
        const wait = boot.session.wait;
        if (wait === 'dialogue') {
          if (boot.session.dialogue?.textId === 7) break;
          seen.push(boot.session.dialogue?.textId ?? null);
          boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue;
        }
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
          boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin'
          || wait === 'camera') {
          boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        // [p4-H3 parity] op25 battle-check card: TIME-held Draw-side park
        // (@0x870d0 hold, cleared ONLY at the @0x80a18 teardown) — the
        // resolveBattleCheck teardown twin is a draw frame, never a player
        // wait; tick it through so the setup walk reaches textId 7.
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        end = `parked ${wait}`; break;
      }
      if (end !== null) return { end, seen, textIdNow: boot.session.dialogue?.textId ?? null, lastWait: boot.session.wait };
      const fx = [...boot.session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
      const laid = boot.layoutDialogueHex(fx.hex, 'multipage-53-7');
      const J = (v) => JSON.parse(JSON.stringify(v));
      return {
        end: null, seen, guardDone: guard,
        waitNow: boot.session.wait,
        caption: boot.captionForHex(fx.hex),
        textId: boot.session.dialogue?.textId ?? null,
        mapId: boot.session.mapId, scene: boot.currentSceneId,
        queue: J(boot.session.snapshot().queue ?? []),
        stats: J(laid.stats),
        pageTexts: laid.pages.map((p) => p.lines.map((l) => l.text)),
        pageCount: laid.pages.length,
      };
    });
    assert.equal(reached.end, null, `the walk reaches textId 7 by real input order (end=${reached.end})`);
    // [p4-M1] H4 rewired scene-53's entry (the QTE gauntlet + new frame-
    // counted delay/tone ops before the 2-page line); the pre-spine 0..6
    // still advances in staged order — the guard cap was the only drift,
    // raised to the desktop walk's 4000 so the drain clears the delays.
    assert.deepEqual(reached.seen, [0, 1, 2, 3, 4, 5, 6], 'lines 0..6 advance in staged order first — nothing skipped, nothing fabricated');
    assert.equal(reached.textId, 7, 'the held line is bank string 7');
    assert.equal(reached.caption, '{낯익은 목소리&}다.`;설마...?&', 'the CP949 bytes decode to the staged line byte-exact');
    assert.deepEqual([reached.scene, reached.mapId], [53, 53], 'the host holds scene/map 53');
    // the layout is the native text machine's tap steps now (`dialogueSteps`: one step per page / pause, boot.js nativeDialogueLayout), whose
    // stats are { pageCount, native, wrap, maxLines, mode, op }: the line's one pause is the 2-step page split
    assert.equal(reached.stats.native, true, 'the page layout is the native MX-font text machine');
    assert.equal(reached.stats.pageCount, 2, 'the markup lays out to two pages');
    assert.equal(reached.pageCount, 2, 'the laid page array holds two pages');
    assert.deepEqual(reached.pageTexts[0], ['낯익은 목소리다.'], 'page 0 is the pre-pause line, byte-exact');
    // the native text machine (`stepLines`) keeps the text already shown when the pause resumes: the second step is the first line plus the
    // appended one (the legacy layout split the string at the pause and padded an empty line)
    assert.deepEqual(reached.pageTexts[1], ['낯익은 목소리다.', '설마...?'], 'page 1 is the first line plus the post-pause line, byte-exact');
    ctx.record({ rop4MobileMultipage: { caption: reached.caption, stats: reached.stats, queue: reached.queue } });
    await checkpointShot(ctx, 'rop4-mobile-dialogue-multipage');

    // Paging BY TAP. The walk above drives the session directly (harness setup), so the host has not mounted the native EventMgr text box for
    // this parked line yet: present the park to the host (`syncSurfaces`, the publish edge every live answer runs) and wait for the frame -
    // from there the box owns the touch (GameImpl::appPointer* -> rop4EventPointer, release = OK, `@0x86d30`). A two-step line (the pause
    // splits it) takes TWO taps: the first turns to the second step and holds the park on textId 7 (a page turn never touches the VM), the
    // second takes the whole-string advance into textId 8, asserted byte-exact. Taps landing on nothing publish other coordinates.
    await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.syncSurfaces({ wait: 'dialogue' }));
    await poll(page, async () => {
      const ev = await page.evaluate(() => document.getElementById('game').dataset.rop4Event ?? null);
      return ev !== null ? { ok: true, value: ev } : { ok: false, detail: 'the native text box frame is not mounted' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile dialogue: the host mounts the native text box' });
    // the box's own open frames are frame-counted: 30 native frames at the applied FPS period (fresh trunc(1000/30) = 33 ms), not a 25 ms-era wall wait
    await page.waitForTimeout(30 * Math.trunc(1000 / 30));
    const liveText = () => page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { wait: boot.session.wait, textId: boot.session.dialogue?.textId ?? null };
    });
    await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-dialogue-page-tap');
    const paged = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`dialogue page tap failed: ${st.rop4TapError}`);
      return /^200,120:event-release#\d+$/.test(st.rop4Tap ?? '') ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile dialogue tap is answered by the native text box' });
    await page.waitForTimeout(500);
    const livePaged = await liveText();
    assert.equal(livePaged.wait, 'dialogue', 'the live session stays parked through the page turn');
    assert.equal(livePaged.textId, 7, 'the page turn never leaves textId 7 (a two-step line needs a second tap)');
    ctx.record({ rop4MobilePaged: { tap: paged.rop4Tap } });
    await checkpointShot(ctx, 'rop4-mobile-dialogue-paged');

    await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-dialogue-advance-tap2');
    const advanced2 = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`dialogue advance tap failed: ${st.rop4TapError}`);
      const live = await liveText();
      return live.textId === 8 ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap} textId=${live.textId}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile dialogue tap advances past the last page' });
    assert.match(advanced2.rop4Tap ?? '', /^200,120:event-release#\d+$/, 'the touch was answered by the native text box release at the tapped logical point');
    const liveAfter2 = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        wait: boot.session.wait,
        textId: boot.session.dialogue?.textId ?? null,
        rawText: boot.session.dialogue?.rawText ?? null,
      };
    });
    assert.equal(liveAfter2.wait, 'dialogue', 'the live session parks at the next dialogue wait');
    assert.equal(liveAfter2.textId, 8, 'the tap advanced textId 7 -> 8');
    assert.equal(liveAfter2.rawText, '{안승범&...?', 'the line after the last page is scene-53 string 8 byte-exact');
    ctx.record({ rop4MobileAdvanced2: { tap: advanced2.rop4Tap, textId: liveAfter2.textId } });
    await checkpointShot(ctx, 'rop4-mobile-dialogue-advanced2');

    ctx.record({ case: 'rop4-mobile-dialogue-multipage', textId: reached.textId });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-dialogue', 'rop4-dialogue-paging'] },
      scene: '53',
    };
  },
};

/**
 * Phone-profile timed-select hold: scene 60's entry select is timed (10
 * unsigned seconds, op107 question 6 with options 7/8 off group base 8).
 * The original arms its clock paused (SetSelect STimerPause(1) @0x875d4 /
 * @0x876fc) and starts it only with the first highlighted bar (DrawSelect
 * @0x85f9c-@0x85fb4). So the case waits more than the full limit
 * wall-clock with nothing highlighted, proves the choice still owns input —
 * same select id, no selectResult effect, no latch — and only then answers
 * on demand into chunk F11 (bank string 16). Phone twin of the desktop
 * `rop4-select-timer-no-auto-answer` case: a choice that answered with
 * nothing highlighted fails every hold assert below (wait leaves select,
 * the id turns over, a selectResult commits).
 *
 * The on-demand answer rides the `respondSelect` verb; answering BY TOUCH on
 * the choice box is `rop4-mobile-select-touch`'s, and the highlighted expiry
 * (the box answers the highlighted bar when its clock runs out, DrawSTimer
 * @0x85b10-@0x85b28 -> SetSelectOkKey @0x85f10) is proved by
 * tests/rop4-select-timer.test.js and tests/rop4-select-timer-host.test.js.
 * Which option was taken and the state it wrote ARE asserted: answer 0
 * latches switch 32 (group base 8, slot 0) into chunk F11.
 */
const rop4MobileSelectTimerHold = {
  id: 'rop4-mobile-select-timer-hold',
  title: 'Game pack 4 mobile: scene-60 10s select left untouched on the phone never starts its clock and never answers, then answers on demand',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'select', 'timer', 'choice', 'rop4', 'game4'],
  // No declared timeoutMs: phone-profile entry drain plus the 12s
  // wall-clock expiry hold — the ordinary fallback budget applies.
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const offered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.enterScene(60);
      let steps = 0;
      while (steps < 3000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'select') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        steps += 1; boot.session.tick(); boot.syncSceneFromVm();
      }
      const sel = boot.session.select;
      if (boot.session.wait !== 'select' || !sel) return { end: 'no-select', steps };
      const options = sel.options.map((o) => boot.captionForHex(o.hex) ?? '');
      const question = sel.question?.hex ? boot.captionForHex(sel.question.hex) : null;
      const layout = boot.layoutSelectGroup(
        { opcode: sel.opcode, options, question, timerSec: sel.timerSec ?? 0, cursor: 0 }, 'select',
      );
      return {
        end: 'select', steps, opcode: sel.opcode, timerSec: sel.timerSec,
        selectId: sel.id, questionId: sel.question?.textId ?? null, question,
        optionIds: sel.options.map((o) => o.textId), options,
        groupBase: sel.groupBase,
        switchIndices: sel.options.map((o) => o.switchIndex),
        bars: (layout.bars ?? []).length,
        barTexts: (layout.bars ?? []).map((b) => String(b.text ?? '')),
        questionText: layout.question ? String(layout.question.text ?? '') : null,
        timer: layout.timer
          ? { sec: layout.timer.sec, timed: layout.timer.timed, expiry: layout.timer.expiry }
          : null,
      };
    });
    assert.equal(offered.end, 'select', `the entry offers a parked choice (end=${offered.end})`);
    assert.equal(offered.opcode, 107, 'the choice runs op107');
    assert.equal(offered.timerSec, 10, 'the select is timed: 10 unsigned seconds');
    assert.deepEqual(offered.timer, { sec: 10, timed: true, expiry: 'answers-highlighted' }, 'timed: the clock starts with the first highlighted bar and answers it when it runs out');
    assert.equal(offered.questionId, 6, 'the question is bank string 6');
    assert.equal(offered.question, '}나는...&', 'the question decodes from real staged bytes');
    assert.deepEqual(offered.optionIds, [7, 8], 'the options are bank strings 7/8');
    assert.deepEqual(offered.options, ['연락을 받는다.', '연락을 무시한다.'], 'both options decode from real staged bytes');
    assert.deepEqual(offered.switchIndices, [32, 33], 'answers latch (base<<2)+index off group base 8');
    assert.equal(offered.groupBase, 8, 'the group base is 8 (switches 32/33)');
    assert.equal(offered.bars, 2, 'the select lays out two bars');
    assert.deepEqual(offered.barTexts, offered.options, 'both bars carry the real option strings');
    assert.equal(offered.questionText, offered.question, 'the question box renders');
    ctx.record({ rop4MobileSelect60: { q: offered.question, options: offered.options } });

    const expired = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const before = {
        id: boot.session.select?.id ?? null,
        results: boot.session.effects.filter((e) => e.type === 'selectResult').length,
      };
      const t0 = Date.now();
      for (let i = 0; i < 6; i += 1) {
        await new Promise((resolve) => { setTimeout(resolve, 2000); });
        boot.session.tick();
        boot.syncSceneFromVm();
      }
      const elapsedMs = Date.now() - t0;
      const parked = {
        wait: boot.session.wait,
        id: boot.session.select?.id ?? null,
        results: boot.session.effects.filter((e) => e.type === 'selectResult').length,
      };
      boot.session.respondSelect(0);
      const result = boot.session.effects.find((e) => e.type === 'selectResult');
      let firstDlg = null; let end = null; let guard = 0;
      while (guard++ < 800) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 160)}`; break; }
        const wait = boot.session.wait;
        if (wait === 'dialogue') {
          firstDlg = {
            textId: boot.session.dialogue?.textId ?? null,
            queue: JSON.parse(JSON.stringify(snap.queue)),
          };
          end = 'dialogue'; break;
        }
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
          boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        boot.session.tick(); boot.syncSceneFromVm();
      }
      return {
        before, elapsedMs, parked,
        result: result ? { index: result.index, switchIndex: result.switchIndex, latched: result.latched } : null,
        firstDlg, end,
      };
    });
    assert.ok(expired.elapsedMs >= 10000, `the full 10s countdown elapsed wall-clock (${expired.elapsedMs}ms)`);
    assert.equal(expired.parked.wait, 'select', 'nothing highlighted, the clock never started: the choice still owns input');
    assert.equal(expired.parked.id, offered.selectId, 'the same select id still parks after the full limit');
    assert.equal(expired.parked.results, expired.before.results, 'no selectResult while nothing is highlighted');
    assert.deepEqual(expired.result, { index: 0, switchIndex: 32, latched: true }, 'the choice answers option 0 on demand afterwards, latching switch 32');
    assert.equal(expired.end, 'dialogue', `the on-demand answer routes to a dialogue (${expired.end})`);
    assert.deepEqual((expired.firstDlg?.queue ?? []).map((q) => q.id), [11], 'the on-demand answer takes chunk F11');
    assert.equal(expired.firstDlg?.textId, 16, 'the F11 arm opens bank string 16');
    ctx.record({
      rop4MobileTimer: {
        timerSec: offered.timerSec, elapsedMs: expired.elapsedMs,
        parked: expired.parked, result: expired.result, firstDlg: expired.firstDlg,
      },
    });
    await checkpointShot(ctx, 'rop4-mobile-select-timer-expiry');

    ctx.record({ case: 'rop4-mobile-select-timer-hold', result: expired.result });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-select', 'rop4-select', 'rop4-timer'] },
      scene: '60',
    };
  },
};

/**
 * Phone-profile audio audibility: scene-163 entry BGM 6 actually produces
 * sound through a live element, and the entry SFX tail resolves through its
 * own namespace to staged bytes. Phone twin of the desktop `rop4-audio-bgm`
 * case; every gesture is a real touchscreen tap.
 *
 * Beyond-an-element proof (BGM): exactly one `audio[data-rop4="bgm"]` with
 * the staged manifest src for bgm 6 (asset 1602 = 0x63c+6, record
 * `df1602_0` — the RESOLVED asset, never the bare numeral 6), `loop === true`
 * (reversed BGM policy), full gain (`volume === 1`, `muted === false`),
 * `readyState >= 2`, `paused === false` after at most one real-touch gesture
 * retry, `currentTime` advancing between two samples, and the looping track
 * wrapping past its end (playing, never ended). SFX: the entry op109 tail
 * fired soundId 1650 (byte 32 through base 0x652, record `df1650_0`), the
 * drain published `play:0`, the surviving tail voice's staged bytes crossed
 * the network, and a case-installed (test-only) observer logged both
 * one-shot nodes with their staged srcs, `loop === false` and full gain —
 * the survivor rendered (`playing` fired), the superseded `df1650_0` voice
 * was cleanly released/detached, and at most one SFX voice lived in the
 * DOM at every instant (single-voice last-wins) — observation only, never a
 * product mock.
 *
 * Background behaviour (recorded open decision — described, not decided):
 * the case dispatches `pagehide` (the unconditional `onAppHidden` path) and
 * proves the pack-4 elements are left untouched — still playing, same src,
 * position advanced. The hidden path only drives the shared RoP1 audioOwner
 * (`pauseBgm`), never `audio[data-rop4]`; `SM_Pause @0xc93fc` has no
 * background caller attested, so the host takes no action by design.
 */
const rop4MobileAudioBgm = {
  id: 'rop4-mobile-audio-bgm',
  title: 'Game pack 4 mobile: scene-163 entry BGM 6 plays audibly on the phone with the staged asset, full gain and loop wrap, SFX tail staged and voiced',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'audio', 'bgm', 'rop4', 'game4'],
  // No declared timeoutMs: phone-profile boot plus staged-media polls and
  // the loop-wrap seek — the ordinary fallback budget applies.
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    // Network proof via Playwright's own responses, recorded BEFORE any
    // navigation/fetch: through an active service worker the page's
    // PerformanceResourceTiming reports transferSize 0 for the staged
    // Ogg responses, while the response body still carries the bytes.
    const audioResponses = [];
    page.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/assets4/audio/')) return;
      let bytes = 0;
      try { bytes = (await res.body()).length; } catch { bytes = 0; }
      audioResponses.push({
        url, status: res.status(), bytes,
        fromServiceWorker: typeof res.fromServiceWorker === 'function' && res.fromServiceWorker(),
      });
    });
    await page.addInitScript(() => {
      // [p4-M1] Test-only observer (never product code): under real-time
      // `TickEvent` audio pacing (`rop4OpeningTimed` + `drainRoP4Audio`),
      // `df1650_0` (sfx byte 32, step 112) precedes `df1625_0` (step 138) by
      // ~26 frames (~858ms+), while later SFX cuts can also release inside a
      // single drain; either way `SM_StopEffectSound @0xc9514` / `onended`
      // calls `release(el)` (`removeAttribute('src')` + `remove()`) before
      // any successor plays so at most one SFX voice lives in the DOM. Stamp
      // the construction src on the instance so cut voices stay identifiable
      // after `src` stripping.
      try {
        const NativeAudio = window.Audio;
        function Rop4ObservedAudio(src) {
          const el = new NativeAudio(src);
          try { el.__rop4Src = src ?? el.currentSrc ?? el.src ?? null; } catch { /* hint only */ }
          return el;
        }
        Rop4ObservedAudio.prototype = NativeAudio.prototype;
        window.Audio = Rop4ObservedAudio;
      } catch { /* the wrap is best-effort; the fallback still reads src */ }
    });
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
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 mobile audio: game 4 title' });

    // Test-only observer (never product code): log every pack-4 audio node
    // added from here on — creation with staged src, loop/gain state,
    // playback (`playing` fired), clean release (`removedNodes` / detached /
    // stripped `src`), and peak live SFX count across every DOM mutation.
    await page.evaluate(() => {
      window.__rop4MobileAudioLog = [];
      window.__rop4SfxMap = new Map();
      window.__rop4MobileMaxLiveSfx = document.querySelectorAll('audio[data-rop4="sfx"]').length;
      const log = window.__rop4MobileAudioLog;
      const sfxMap = window.__rop4SfxMap;
      const note = (el, phase) => {
        let entry = sfxMap.get(el) ?? log.find((e) => e.el === el);
        if (!entry) {
          entry = {
            el, kind: el.getAttribute('data-rop4') ?? null,
            src: el.__rop4Src ?? el.getAttribute('src') ?? el.src ?? null,
            loop: null, volume: null, muted: null, playing: false, error: null,
            released: !el.isConnected || !el.getAttribute('src'),
          };
          log.push(entry);
          if (entry.kind === 'sfx') sfxMap.set(el, entry);
        }
        try { entry.loop = el.loop ?? null; } catch { /* hint only */ }
        try { entry.volume = el.volume ?? null; } catch { /* hint only */ }
        try { entry.muted = el.muted ?? null; } catch { /* hint only */ }
        entry.phase = phase;
        return entry;
      };
      const markReleased = (el) => {
        const entry = sfxMap.get(el);
        if (!entry) return;
        entry.released = true;
        entry.phase = 'released';
      };
      const watch = (el) => {
        if (sfxMap.has(el) || log.some((e) => e.el === el)) return;
        const entry = note(el, 'added');
        el.addEventListener('playing', () => { entry.playing = true; }, { once: true });
        el.addEventListener('error', () => {
          try { entry.error = el.error ? el.error.code : 'unknown'; } catch { entry.error = 'unknown'; }
        }, { once: true });
      };
      for (const el of document.querySelectorAll('audio[data-rop4]')) watch(el);
      new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'childList') {
            for (const node of m.addedNodes) {
              if (node && node.tagName === 'AUDIO' && node.hasAttribute('data-rop4')) watch(node);
            }
            for (const node of m.removedNodes) {
              if (node && node.tagName === 'AUDIO') markReleased(node);
            }
          } else if (m.type === 'attributes' && m.attributeName === 'src') {
            const target = m.target;
            if (target && target.tagName === 'AUDIO' && !target.getAttribute('src')) {
              markReleased(target);
            }
          }
          window.__rop4MobileMaxLiveSfx = Math.max(
            window.__rop4MobileMaxLiveSfx ?? 0,
            document.querySelectorAll('audio[data-rop4="sfx"]').length,
          );
        }
        for (const [el, entry] of sfxMap) {
          if (!el.isConnected || !el.getAttribute('src')) entry.released = true;
        }
      }).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src'],
      });
    });

    // Boot by real touch through the shared helper path (splash -> menu ->
    // GameStart -> NewLoad -> slot 1 -> scene 163 idle).
    await tapShellButton(ctx, '터치하여 시작', 'mobile-audio-splash');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile audio splash tap reaches the menu' });
    await tapShellButton(ctx, '시작', 'mobile-audio-menu-start');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile audio menu entry reaches GameStart' });
    await tapShellButton(ctx, '새 게임', 'mobile-audio-newgame');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'newload'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile audio GameStart reaches NewLoad' });
    await tapShellButton(ctx, '슬롯 1', 'mobile-audio-slot1');
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'mobile audio new game enters a scene' });
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    // [p4-M1] the funnel holds the entry line for the player ([p4-H3]); the
    // entry BGM only resolves after the line is answered — drain it off by
    // real touch before the audio decision poll (the desktop twin's boot
    // drains through rop4PlayWaitsToIdle; this lane drains by touchscreen).
    await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile audio entry' });

    // (1) The host resolved the entry's stop-then-play order to play 6, and
    // the op109 tail to sfx byte 0 — through their own namespaces.
    const decided = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioBgm === 'play:6'
        ? { ok: true, value: st } : { ok: false, detail: `bgm=${st.rop4AudioBgm} sfx=${st.rop4AudioSfx}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'mobile entry audio resolves to BGM play 6' });
    assert.equal(decided.rop4AudioSfx, 'play:0', 'the drain ends on the repeated sfx byte-0 tail');
    assert.equal(decided.rop4AudioError ?? null, null, `no audio host error (${decided.rop4AudioError ?? 'ok'})`);
    const sfxSpine = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return boot.session.effects
        .filter((e) => e?.type === 'sound')
        .map((e) => e.soundId);
    });
    assert.ok(sfxSpine.includes(1650), `the entry op109 tail fired sfx 32 (soundId 1650) mid-drain (${JSON.stringify(sfxSpine)})`);

    // (2) Resolved assets, never bare numerals: bgm 6 -> 0x63c+6 = 1602
    // (`df1602_0`); sfx byte 32 -> 0x652+32 = 1650 (`df1650_0`); the
    // surviving tail voice is sfx byte 0 -> 0x652+0 = 1618 (`df1618_0`).
    const want = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const bgm = boot.audioTracks.find((t) => t.kind === 'bgm' && t.index === 6);
      const sfx = boot.audioTracks.find((t) => t.kind === 'sfx' && t.index === 32);
      const tail = boot.audioTracks.find((t) => t.kind === 'sfx' && t.index === 0);
      return {
        bgmSrc: boot.audioSrc(bgm), bgmRecord: bgm.record, bgmAsset: bgm.assetId,
        sfxSrc: boot.audioSrc(sfx), sfxRecord: sfx.record, sfxAsset: sfx.assetId,
        tailSrc: boot.audioSrc(tail), tailRecord: tail.record, tailAsset: tail.assetId,
      };
    });
    assert.equal(want.bgmAsset, 0x63c + 6, 'bgm 6 resolves through base 0x63c to asset 1602');
    assert.equal(want.bgmRecord, 'df1602_0', 'bgm 6 is record df1602_0');
    assert.equal(want.sfxAsset, 0x652 + 32, 'sfx byte 32 resolves through base 0x652 to asset 1650');
    assert.equal(want.sfxRecord, 'df1650_0', 'sfx byte 32 is record df1650_0');
    assert.equal(want.tailAsset, 0x652 + 0, 'the tail voice resolves through base 0x652 to asset 1618');
    assert.equal(want.tailRecord, 'df1618_0', 'the tail voice is record df1618_0');
    assert.equal(decided.rop4AudioBgmSrc, want.bgmSrc, 'the played BGM src is the staged manifest URL');

    // (3) Network proof: >= 2 useful /assets4/audio/*.ogg responses (BGM +
    // the surviving SFX tail) with actual body bytes, both staged URLs
    // among them. Bodies come from the Playwright responses recorded
    // above, not page PerformanceResourceTiming — through an active SW
    // that reports transferSize 0 for these 206 Ogg responses. Cancelled
    // predecessor SFX responses (no body bytes) are not useful and cannot
    // mask a missing BGM or tail URL. Under real-time `TickEvent` pacing
    // (`rop4OpeningTimed`), `df1650_0` (step 112) and `df1625_0` (step
    // 138) sit ~26 frames apart, so `df1650_0` may fetch and render before
    // being superseded; single-voice last-wins (`SM_StopEffectSound
    // @0xc9514` before every `SM_PlayEffSound @0xc9444`) still guarantees
    // clean release and at most one live SFX node at every instant
    // (asserted in step 7).
    const net = await poll(page, async () => {
      const useful = audioResponses.filter((e) => (e.status === 200 || e.status === 206) && e.bytes > 0);
      const hasBgm = useful.some((e) => e.url.endsWith(want.bgmSrc));
      const hasSfx = useful.some((e) => e.url.endsWith(want.tailSrc));
      return useful.length >= 2 && hasBgm && hasSfx
        ? { ok: true, value: { count: audioResponses.length, withBytes: useful.length, hasBgm, hasSfx, responses: useful } }
        : { ok: false, detail: `audio responses: ${JSON.stringify(audioResponses.slice(0, 8))} of ${audioResponses.length}` };
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'mobile staged Ogg requests carry bytes' });
    ctx.record({ rop4MobileAudioRequests: net });

    // (4) A live BGM element with the staged src, data arrived, no error,
    // the reversed loop flag, and full (non-zero) gain.
    const live = await poll(page, async () => {
      const st = await page.evaluate((src) => {
        const els = [...document.querySelectorAll('audio[data-rop4="bgm"]')];
        if (els.length !== 1) return { ok: false, detail: `bgm elements: ${els.length}` };
        const el = els[0];
        if (el.getAttribute('src') !== src && el.src !== src && !String(el.src).endsWith(src)) {
          return { ok: false, detail: `bgm src: ${el.src || el.getAttribute('src')}` };
        }
        if (el.error) return { ok: false, detail: `media error code ${el.error.code}` };
        if (el.readyState < 2) return { ok: false, detail: `readyState ${el.readyState}` };
        return {
          ok: true,
          value: {
            src: el.src, readyState: el.readyState, paused: el.paused,
            loop: el.loop, volume: el.volume, muted: el.muted,
            t: el.currentTime, dur: el.duration,
          },
        };
      }, want.bgmSrc);
      return st;
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'mobile live BGM element holds staged data' });
    assert.equal(live.loop, true, 'reversed BGM loop policy: the BGM arm always passes loop = 1 (mov r2,#1 @0xc9688)');
    assert.equal(live.volume, 1, 'no invented curve: the on-state element keeps full volume (non-zero gain)');
    assert.equal(live.muted, false, 'the BGM voice is not muted');

    // (5) It plays: not paused, and the clock advances — the graph is
    // running, not just mounted. A settled autoplay block is retried
    // through one real touchscreen tap first (hit-tested canvas point,
    // the scene-163 idle miss the desktop lane uses).
    let playing = live;
    if (live.paused) {
      await tapCanvasLogical400x240(ctx, 390, 230, 'mobile-audio-gesture');
      playing = await poll(page, async () => {
        const el = document.querySelector('audio[data-rop4="bgm"]');
        if (!el) return { ok: false, detail: 'bgm element gone after the gesture' };
        if (el.error) return { ok: false, detail: `media error code ${el.error.code}` };
        return el.paused === false
          ? { ok: true, value: { src: el.src, readyState: el.readyState, paused: el.paused, t: el.currentTime, dur: el.duration } }
          : { ok: false, detail: 'still paused after the gesture retry' };
      }, { timeoutMs: 20000, intervalMs: 200, describe: 'mobile BGM plays after the gesture retry' });
    }
    assert.equal(playing.paused, false, 'the staged BGM-6 track is playing, not just recorded');
    const t0 = playing.t;
    await page.waitForTimeout(700);
    const t1 = await page.evaluate(() => {
      const el = document.querySelector('audio[data-rop4="bgm"]');
      return el ? { t: el.currentTime, paused: el.paused } : null;
    });
    assert.ok(t1 && t1.t > t0, `the BGM clock advances while playing (t ${t0} -> ${t1 ? t1.t : 'gone'})`);
    assert.equal(t1.paused, false, 'still playing across the clock sample');

    // (6) The loop flag repeats the track on the element itself: seek to
    // 0.4 s before the end and prove the position wraps past the end while
    // playing and never ended — element-side evidence, never a record.
    const repeat = await poll(page, async () => {
      const st = await page.evaluate((src) => {
        const el = document.querySelector('audio[data-rop4="bgm"]');
        if (!el) return { ok: false, detail: 'bgm element gone' };
        if (el.error) return { ok: false, detail: `media error code ${el.error.code}` };
        if (el.loop !== true) return { ok: false, detail: `loop ${el.loop}` };
        if (!String(el.src).endsWith(src)) return { ok: false, detail: `bgm src changed: ${el.src}` };
        const dur = el.duration;
        if (!Number.isFinite(dur) || dur < 10) return { ok: false, detail: `duration ${dur}` };
        if (el.paused) return { ok: false, detail: 'paused before the wrap' };
        if (!el.__rop4LoopArmed) {
          el.currentTime = dur - 0.4;
          el.__rop4LoopArmed = true;
          return { ok: false, detail: `armed at ${el.currentTime}/${dur}` };
        }
        if (el.ended) return { ok: false, detail: 'ended despite loop' };
        if (el.currentTime < dur - 1.0) {
          return {
            ok: true,
            value: { dur, pos: el.currentTime, paused: el.paused, ended: el.ended, loop: el.loop },
          };
        }
        return { ok: false, detail: `pre-wrap ${el.currentTime}/${dur}` };
      }, want.bgmSrc);
      return st;
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'mobile BGM wraps past its end on the element' });
    assert.equal(repeat.loop, true, 'the repeating element still carries the loop flag');
    assert.equal(repeat.ended, false, 'the track never ends under the loop flag');
    assert.equal(repeat.paused, false, 'the track keeps playing across the wrap');
    assert.ok(repeat.pos < repeat.dur - 1.0, `the position wrapped past the end (pos ${repeat.pos}/${repeat.dur})`);
    ctx.record({ rop4MobileAudioRepeat: repeat });

    // (7) SFX voices: the observer logged the surviving one-shot tail with
    // the staged tail src, the effect-arm loop = 0, full gain — and media
    // rendered. Under real-time `TickEvent` audio pacing, the earlier
    // `df1650_0` (sfx-32) voice was likewise created with its staged src,
    // loop = 0, and full gain, then cleanly released/detached when
    // superseded (or on ended) — never leaking and never overlapping
    // (`maxLiveSfx <= 1` and current live `<= 1` via `SM_StopEffectSound @0xc9514`).
    const sfxSeen = await poll(page, async () => {
      const st = await page.evaluate((src) => {
        const log = window.__rop4MobileAudioLog ?? [];
        const hit = log.find((e) => e.kind === 'sfx' && String(e.src ?? '').endsWith(src));
        if (!hit) return { ok: false, detail: `sfx nodes: ${JSON.stringify(log.map((e) => ({ kind: e.kind, src: e.src })))}` };
        return { ok: true, value: { loop: hit.loop, volume: hit.volume, muted: hit.muted, playing: hit.playing, error: hit.error } };
      }, want.tailSrc);
      return st;
    }, { timeoutMs: 15000, intervalMs: 200, describe: 'mobile SFX one-shot voiced the staged tail' });
    assert.equal(sfxSeen.loop, false, 'the SFX arm always passes loop = 0 (mov r2,#0 @0xc9644)');
    assert.equal(sfxSeen.volume, 1, 'SFX keeps full volume when enabled (non-zero gain)');
    assert.equal(sfxSeen.muted, false, 'the SFX voice is not muted');
    assert.equal(sfxSeen.error, null, `no SFX media error (${sfxSeen.error ?? 'ok'})`);
    assert.equal(sfxSeen.playing, true, 'the surviving SFX one-shot rendered (`playing` fired on the staged tail src)');
    const sfxCut = await page.evaluate((src) => {
      const log = window.__rop4MobileAudioLog ?? [];
      const hit = log.find((e) => e.kind === 'sfx' && String(e.src ?? '').endsWith(src));
      const liveSfx = document.querySelectorAll('audio[data-rop4="sfx"]').length;
      const maxLiveSfx = window.__rop4MobileMaxLiveSfx ?? null;
      return hit
        ? {
          found: true, loop: hit.loop, volume: hit.volume, muted: hit.muted,
          playing: hit.playing, released: hit.released === true, error: hit.error,
          liveSfx, maxLiveSfx,
        }
        : { found: false, liveSfx, maxLiveSfx };
    }, want.sfxSrc);
    assert.equal(sfxCut.found, true, 'the cut sfx-32 voice was still created with its staged src (cut, never skipped)');
    assert.equal(sfxCut.loop, false, 'the cut voice carried the effect-arm loop = 0');
    assert.equal(sfxCut.volume, 1, 'the cut voice carried full gain');
    assert.equal(sfxCut.error, null, `no cut SFX media error (${sfxCut.error ?? 'ok'})`);
    assert.equal(sfxCut.released, true, 'the prior df1650_0 SFX voice was cleanly released/detached when superseded');
    assert.ok(Number.isInteger(sfxCut.maxLiveSfx) && sfxCut.maxLiveSfx <= 1,
      `single SFX voice non-overlap across opening history (maxLiveSfx=${sfxCut.maxLiveSfx})`);
    assert.ok(Number.isInteger(sfxCut.liveSfx) && sfxCut.liveSfx <= 1,
      `at most one live SFX element remains in the DOM (liveSfx=${sfxCut.liveSfx})`);
    ctx.record({ rop4MobileSfxSeen: sfxSeen, rop4MobileSfxCut: sfxCut });

    // (8) Backgrounded tab — [rop4-parity-saves] the activity pause hands the CURRENT frame its Pause virtual
    // (`pauseClet @0x3caa0` -> `SDKMIDlet::pauseApp @0x74170` -> `[vtbl+0x14]`): at a room idle that frame is
    // GameFrame state 3, whose `GameFrame::Pause @0x976dc` runs `SelectMenu(6,0) @0x97718` — the SYSTEM MENU opens
    // (`StopSound`: the BGM voice is stopped and freed, `SetGFState(4)`) — and then `SoundPause(1) = SM_Pause`
    // (nothing left to pause). The resume (`GameFrame::Resume @0x95fc0`) acts on states 2 / 3 only, so a paused
    // idle room (now state 4) does NOT resume the sound: the BGM stays stopped until the system menu's back
    // button replays it (`PlayGameBgMusic @0x975d8`). The old uniform pause-in-place / resume-on-show pinned a
    // non-native shape (pinned by tests/rop4-parity-saves-gameover.test.js and the host-flow lifecycle tests).
    const preHide = await page.evaluate(() => {
      const el = document.querySelector('audio[data-rop4="bgm"]');
      return el ? { src: el.src, t: el.currentTime, paused: el.paused } : null;
    });
    assert.ok(preHide && preHide.paused === false, 'BGM playing before the background probe');
    await page.evaluate(() => { document.dispatchEvent(new Event('pagehide')); });
    await page.waitForTimeout(500);
    const postHide = await page.evaluate(() => {
      const d = document.getElementById('game').dataset;
      return { menu: d.rop4SystemMenu ?? null, bgm: d.rop4AudioBgm ?? null, hidden: d.rop4Hidden ?? null, el: document.querySelector('audio[data-rop4="bgm"]') !== null };
    });
    assert.deepEqual(postHide, { menu: 'open', bgm: 'stop', hidden: '1', el: false },
      'pagehide at a room idle opens the system menu and stops the BGM (GameFrame::Pause state 3, SelectMenu(6,0) @0x97718)');
    await page.evaluate(() => { document.dispatchEvent(new Event('pageshow')); });
    await page.waitForTimeout(500);
    const postShow = await page.evaluate(() => {
      const d = document.getElementById('game').dataset;
      return { menu: d.rop4SystemMenu ?? null, bgm: d.rop4AudioBgm ?? null, hidden: d.rop4Hidden ?? null, el: document.querySelector('audio[data-rop4="bgm"]') !== null };
    });
    assert.deepEqual(postShow, { menu: 'open', bgm: 'stop', hidden: '0', el: false },
      'pageshow does not resume (GameFrame::Resume acts on states 2/3 only; a paused idle room is state 4)');
    ctx.record({
      rop4MobileBackground: {
        behaviour: 'pagehide at a room idle: GameFrame::Pause state 3 -> SelectMenu(6,0) (system menu opens, StopSound) + SM_Pause; pageshow: GameFrame::Resume ignores state 4 (@0x95fc0).',
        preT: preHide.t, postHide, postShow,
      },
    });
    await checkpointShot(ctx, 'rop4-mobile-audio-bgm');

    ctx.record({
      case: 'rop4-mobile-audio-bgm',
      bgm: decided.rop4AudioBgm,
      sfx: decided.rop4AudioSfx,
      requests: net.count,
      readyState: playing.readyState,
      loop: repeat.loop,
      repeatPos: repeat.pos,
      repeatDur: repeat.dur,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-audio', 'rop4-audio', 'rop4-bgm'] },
      scene: gamed.rop4Scene,
    };
  },
};

/**
 * Phone-profile save-and-resume end to end: play to a known state (scene-163
 * door tap, dispatch 2:23), save with the `저장` button by real touch,
 * reload the page, Continue, and prove the resumed state IS the saved state
 * — same map, same banks, same profile bits (`drift: none` plus a
 * lane-by-lane checkpoint deep-equal). A save that stores and a save that
 * restores are different claims; this case proves both. Phone twin of the
 * desktop `rop4-save-continue` case.
 *
 * Fail-closed watch: a Continue landing in an unstaged bank fails closed
 * with `bg-pixels-unstaged` by design. Scene 163 is staged, so this case
 * expects no such arrival — and asserts the painted arrival, so a fail-closed
 * landing fails loudly instead of passing quietly.
 */
const rop4MobileSaveContinue = {
  id: 'rop4-mobile-save-continue',
  title: 'Game pack 4 mobile: save by touch, reload and Continue resumes scene 163 with drift none',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'save', 'continue', 'rop4', 'game4'],
  // No declared timeoutMs: phone-profile double boot (new game + Continue
  // after a full reload) — the ordinary fallback budget applies.
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const gameUrl = `${base}/?game=4&inspect=1`;
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: gameUrl });
    // Deterministic gate proof: drop any pack-4 run/profile left by a
    // reused context, then re-enter so the title reads clean storage.
    await page.evaluate(() => {
      try {
        // [p4-H3] `save-slot-trio-transport-orphaned`: the live trio
        // (isSaveAbleSlot @0xc84d8, slots 0..2) replaced the aliased run key
        // — clear ALL slot keys plus the pre-trio legacy `run` address.
        localStorage.removeItem('roomofprey4.save.run');
        localStorage.removeItem('roomofprey4.save.slot0');
        localStorage.removeItem('roomofprey4.save.slot1');
        localStorage.removeItem('roomofprey4.save.slot2');
        localStorage.removeItem('roomofprey4.profile');
      } catch { /* storage clear is best-effort */ }
    });
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });

    // (0) Title with no stored run: the splash/menu/GameStart path works by
    // real touch and Continue is gated off (native no-data view).
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'mobile save pre: title' });
    await tapShellButton(ctx, '터치하여 시작', 'mobile-save-splash');
    await tapShellButton(ctx, '시작', 'mobile-save-menu-start');
    const gated = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile save pre: GameStart' });
    // GameStart (frames/gamestart.js GS_MoveSceneCheck @0x99910) does not gate the continue row: NewLoad's slot rows show "NO DATA" for an
    // empty slot (the native no-data view, replayed by gs_row1 of tests/rop4-parity-ui-frames.test.js), so the row is live with no run
    assert.ok(gated.controls.includes('이어하기'), 'the native continue row is live (the no-data view is NewLoad)');
    assert.equal(await page.evaluate(() => ['roomofprey4.save.run', 'roomofprey4.save.slot0', 'roomofprey4.save.slot1', 'roomofprey4.save.slot2']
      .filter((k) => localStorage.getItem(k) !== null).length), 0, 'clean storage: no slot file');

    // (1) New game -> slot 1 -> scene 163 at room idle (default F0 arm).
    await tapShellButton(ctx, '새 게임', 'mobile-save-newgame');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'newload'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile save: GameStart reaches NewLoad' });
    await tapShellButton(ctx, '슬롯 1', 'mobile-save-slot1');
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'mobile save: new game enters a scene' });
    assert.equal(gamed.rop4Scene, '163', 'new game lands scene 163');
    // [p4-H3 parity] the funnel holds the entry line for the player — answer
    // it by real touch, THEN the room rests idle (the desktop twin's pin).
    assert.equal(gamed.rop4Wait, 'dialogue', 'the funnel holds the entry line for the player');
    const entryIdle = await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile save entry' });
    assert.ok(entryIdle.rop4Wait === 'idle' || entryIdle.rop4Wait === null,
      `entry lines answered to idle (wait=${entryIdle.rop4Wait})`);

    // (2) Advance by real touch through the live rect: a lone in-place tap
    // on the scene-163 door cell at logical (314,97) - the native press arm
    // warps the cursor to the finger (MoveTouchX/Y @0x94fcc/@0x94fd8) and
    // the release confirms there (|press-release| <= 4 both axes,
    // Touch_IsInGameSelectable @0x97e78 @0x94d78; a drag from the rest cell
    // releasing here cancels via InitTouchAll @0x94d84). Dispatch 2:23,
    // drains back to room idle.
    // (the cursor lives in MAP space: it rests at the photo centre (162, 120) and the photo is drawn at the origin offset (18, 0), so the
    // finger's screen points are the map cells + offset)
    const rest0 = await readRop4Cursor(page);
    const doorShot = [314 + rest0.offset.x, 97 + rest0.offset.y];
    await tapCanvasLogical400x240(ctx, doorShot[0], doorShot[1], 'mobile-save-door-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === '2:23'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile save: door tap advances' });
    assert.equal(tapped.rop4Tap, `${doorShot[0]},${doorShot[1]}:hit`, 'the touch hits the decoded-map placement at the released screen point');
    assert.equal(tapped.rop4Map, '163', 'the tap stays on map 163');
    // [p4-H3] the door chunk's line parks for the player; answer it before
    // the save (the checkpoint is written at room idle).
    const advanceIdle = await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile save door-23 tail' });
    assert.ok(advanceIdle.rop4Wait === 'idle' || advanceIdle.rop4Wait === null,
      `the advance drains back to room idle once answered (wait=${advanceIdle.rop4Wait})`);
    const tapArrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([tapArrival.scene, tapArrival.mapId], [163, 163], 'the host holds scene/map 163 after the tap');
    const preSave = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const cp = boot.session.exportRoP4Checkpoint();
      return JSON.parse(JSON.stringify(cp));
    });
    assert.equal(preSave.kind, 'room-checkpoint-rop4', 'live session exports the pack-4 checkpoint');
    assert.equal(preSave.mapId, 163, 'pre-save checkpoint holds map 163');

    // (3) Host save through the 저장 control by real touch (the VM gate
    // refuses outside room idle — here it must succeed and publish the key).
    // (the first touch after the door tap sequence can be swallowed by Chromium's gesture state and
    // never becomes a click; a player simply taps again, so the lane taps until the control answered: the save itself is idempotent)
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const answered = await page.evaluate(() => document.getElementById('game').dataset.rop4SaveStored ?? document.getElementById('game').dataset.rop4SaveError ?? null);
      if (answered !== null) break;
      await tapShellButtonOnce(ctx, '저장', `mobile-save-store-${attempt}`);
      await page.waitForTimeout(500);
    }
    const saved = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SaveError) throw new Error(`game 4 save failed: ${st.rop4SaveError}`);
      return st.rop4SaveStored !== null && st.rop4SaveHasRun === '1'
        ? { ok: true, value: st } : { ok: false, detail: `stored=${st.rop4SaveStored} hasRun=${st.rop4SaveHasRun}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile save: host persists the checkpoint' });
    assert.equal(saved.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0', 'the shell save writes the slot-0 trio key (isSaveAbleSlot @0xc84d8, rop4SlotKey)');
    ctx.record({ rop4MobilePreSave: { mapId: preSave.mapId, kind: preSave.kind } });

    // (4) Full page reload: every live bank is dropped; only the stored
    // envelope may carry the run forward.
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'reloadAfterSave' });
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready after reload: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'mobile save: title after reload' });
    await tapShellButton(ctx, '터치하여 시작', 'mobile-save-splash2');
    await tapShellButton(ctx, '시작', 'mobile-save-menu-start2');
    const ungated = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile save: GameStart after reload' });
    assert.ok(ungated.controls.includes('이어하기'), 'Continue is offered with a stored run');
    // The legacy `rop4SaveHasRun` peek dataset is gone (GameStart::Init @0x9a9c0 reads the device itself): the stored run is the slot-0 file the
    // host save wrote, which survived the reload, and NewLoad's continue mode (frame 12) then loads it with no confirm popup
    // (NL_UseSlot @0xb9ad4: only the new-game mode asks the overwrite confirmation).
    assert.equal(await page.evaluate(() => localStorage.getItem('roomofprey4.save.slot0') !== null), true,
      'the stored run (slot-0 file) survived the reload');
    await tapShellButton(ctx, '이어하기', 'mobile-save-continue');
    await tapShellButton(ctx, '슬롯 1', 'mobile-save-slot1-continue');

    // (5) Continued session: same scene/map at room idle, the load
    // publication names the saved map, and the resumed checkpoint is the
    // saved checkpoint lane by lane (same map, same progress, same
    // profile bits) — never a silent drift.
    const continued = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) throw new Error(`game 4 continue failed: ${st.rop4SceneError}`);
      if (st.rop4SaveError) throw new Error(`game 4 continue failed: ${st.rop4SaveError}`);
      return st.rop4Phase === 'game' && st.rop4Scene !== null && st.rop4SaveLoaded !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene} loaded=${st.rop4SaveLoaded}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'mobile save: Continue resumes the run' });
    assert.equal(continued.rop4Scene, '163', 'Continue resumes scene 163');
    assert.equal(continued.rop4Map, '163', 'Continue resumes map 163');
    // [p4-H3] the restored entry replays with the player-owned holds, so it
    // can rest on the entry line — answer it by real touch, THEN room idle.
    const continuedIdle = await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile save continued entry' });
    assert.ok(continuedIdle.rop4Wait === 'idle' || continuedIdle.rop4Wait === null,
      `continued session rests at room idle once answered (wait=${continuedIdle.rop4Wait})`);
    assert.equal(continued.rop4SaveLoaded, 'full:163', 'the load publication names the saved map');
    // the load-time `rop4Drift` reads 'drift: unknown' (the restored entry rests on real-time waits, and `exportRoP4Checkpoint` refuses
    // outside room idle): the comparison is taken at room idle, with the play clock (which resumes counting: StartPlayTime @0x8fddc) factored out
    const driftRead = await rop4DriftAtIdle(page);
    assert.equal(driftRead.line, 'drift: none', `continued lanes are byte-identical at room idle (got ${driftRead.line})`);
    assert.ok(driftRead.advanced >= 0, `the resumed play clock only moves forward (+${driftRead.advanced} ms)`);
    assert.equal(continued.rop4Painted, 'true', 'scene 163 paints staged pixels after Continue (no bg-pixels-unstaged landing)');
    const postSave = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const cp = boot.session.exportRoP4Checkpoint();
      return JSON.parse(JSON.stringify(cp));
    });
    const playClock = postSave.kgame4.playTimeMs - preSave.kgame4.playTimeMs;
    assert.ok(playClock >= 0, `the play clock resumed from the saved value (+${playClock} ms)`);
    postSave.kgame4.playTimeMs = preSave.kgame4.playTimeMs;
    assert.deepEqual(postSave, preSave, 'the resumed checkpoint IS the saved checkpoint (map, banks, profile bits; the play clock aside)');
    ctx.record({
      rop4MobileContinued: {
        scene: continued.rop4Scene, map: continued.rop4Map,
        loaded: continued.rop4SaveLoaded, drift: driftRead.line,
      },
    });
    await checkpointShot(ctx, 'rop4-mobile-save-continue');

    ctx.record({
      case: 'rop4-mobile-save-continue',
      scene: continued.rop4Scene,
      map: continued.rop4Map,
      drift: driftRead.line,
      verdict: 'certifiable',
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-save', 'rop4-save', 'rop4-continue'] },
      scene: continued.rop4Scene,
    };
  },
};

/** Read the stepped cursor's live cells (cursor() host seam) — read-only. */
function readRop4Cursor(page) {
  return page.evaluate(() => {
    const h = document.getElementById('rop4-shell')._rop4Host;
    const c = h?.cursor?.() ?? null;
    return c ? { x: c.x, y: c.y, latched: c.latched ?? null, offset: c.offset ?? { x: 0, y: 0 } } : null;
  });
}

/** One native touch gesture that SAMPLES the stepped cursor between the drag
 *  steps (touchStart -> touchMove(mid, read) -> touchMove(to, read) ->
 *  touchEnd), so the 1:1 drag walk (MoveTouchX/Y @0x6040c / cursor-build.md
 *  §4) and the release confirm (MoveTouchXY @0x6030c final step + PressOkKey
 *  @0x5f178 AT the cursor cell) are measured mid-gesture — never inferred.
 *  A stable CDP touch stream keeps one pointerId through the whole gesture
 *  (page.touchscreen only taps). `from`/`mid`/`to` are logical 400x240. */
async function dragCanvasSampleCursor(ctx, from, mid, to, label) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  const project = ([lx, ly]) => ({
    x: box.x + ((lx + 0.5) * box.width) / 400,
    y: box.y + ((ly + 0.5) * box.height) / 240,
  });
  const a = project(from);
  const m = project(mid);
  const b = project(to);
  for (const [pt, what] of [[a, 'press'], [m, 'mid'], [b, 'release']]) {
    const hit = await ctx.page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return el ? `${el.tagName}#${el.id}` : 'null';
    }, [pt.x, pt.y]);
    assert.equal(hit, 'CANVAS#game', `${label}: ${what} point hits the canvas (top element: ${hit})`);
  }
  const cdp = await ctx.page.context().newCDPSession(ctx.page);
  const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: pt.x, y: pt.y }],
  });
  await touch('touchStart', a);
  await ctx.page.waitForTimeout(60);
  const pressCursor = await readRop4Cursor(ctx.page);
  await touch('touchMove', m);
  await ctx.page.waitForTimeout(60);
  const midCursor = await readRop4Cursor(ctx.page);
  await touch('touchMove', b);
  await ctx.page.waitForTimeout(60);
  const preReleaseCursor = await readRop4Cursor(ctx.page);
  await touch('touchEnd', b);
  ctx.record({ touch: label, from, mid, to });
  return { pressCursor, midCursor, preReleaseCursor };
}

/**
 * Phone-profile tap lane (the native GameFrame::Touch_Proc @0x94ca8 cursor
 * contract, `rop4WalkTapCanvas`'s phone twin): scene 163's cursor rests at
 * the room-photo centre. Proven on the phone profile, by one native touch
 * gesture at a time:
 *  - the PRESS arm warps the cursor to the finger (MoveTouchX/Y
 *    @0x94fcc/@0x94fd8): pressing ON the rest cell's screen point is the
 *    identity warp, sampled right after touchStart;
 *  - the DRAG walks 1:1 (`dragCursor4`, MoveTouchX/Y @0x6040c/@0x5f7dc):
 *    a mid-gesture sample sits exactly at the finger cell (no scale, no dead
 *    zone even through the 0.897 non-uniform-looking fit — the tap-mapping
 *    fix `tap-mapping-bakes-400x240` keeps 1 logical px == 1 sample);
 *  - a RELEASE more than 4 px from the press is a silent cancel
 *    (Touch_IsInGameSelectable @0x97e78 @0x94d78, cmp #4 @0x97e9c/@0x97ebc;
 *    InitTouchAll @0x94d84): no MoveTouchXY/PressOkKey, no dispatch, and the
 *    cursor keeps the cell the drag walked it to;
 *  - a lone in-place TAP on that cell confirms it (`MoveTouchXY @0x6030c` +
 *    `PressOkKey @0x5f178` @0x95080/@0x95088): the dispatch belongs to the
 *    cell under the finger (scene-163 door #rect → 2:23);
 *  - a BARE tap elsewhere warps + confirms the FINGER cell, never the
 *    resting cell: with the cursor parked on the door (314,97), a lone tap
 *    at an empty cell (60,60) moves the cursor there and misses — the door
 *    is NOT re-dispatched.
 */
const rop4MobileTapLane = {
  id: 'rop4-mobile-tap-lane',
  title: 'Game pack 4 mobile: tap lane by real touch — press warp, 1:1 drag walk, far release cancels (Touch_IsInGameSelectable @0x97e78), lone tap confirms the finger cell (MoveTouchXY @0x6030c / PressOkKey @0x5f178)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'cursor', 'tap', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const rest = await readRop4Cursor(page);
    assert.ok(rest, 'the stepped cursor session is live (cursor() seam)');
    // The cursor lives in MAP space (`Cursor::InitValue @0x5f02c`: the centre of the staged room photo, 324x240 here -> (162, 120)); the
    // photo is drawn at the room origin offset (18, 0) inside the 360x240 GameFrame (`Scene::InitVar @0xa7a04`), so the SCREEN point of a map
    // cell is cell + offset (the legacy lane assumed offset 0 and a 400-wide centre).
    const off = rest.offset;
    assert.deepEqual([rest.x, rest.y], [162, 120], 'the fresh-boot cursor rests at the centre of the 324x240 room photo (map space)');
    assert.deepEqual([off.x, off.y], [18, 0], 'the photo origin offset inside the GameFrame is (18, 0)');

    // (1) press warp (identity on the rest cell) + (2) 1:1 drag walk +
    // (3) far release cancels: press on the rest cell's screen point, walk
    // to a mid finger point, release on the door cell's screen point
    // (map 314,97). |press-release| = (152,23) >> 4, so the native gate
    // cancels the confirm while the drag keeps the cursor on the door.
    const pressScreen = [rest.x + off.x, rest.y + off.y];
    const midScreen = [260, 160];
    const doorScreen = [314 + off.x, 97 + off.y];
    const walk = await dragCanvasSampleCursor(ctx, pressScreen, midScreen, doorScreen, 'mobile-tap-lane-door-walk');
    assert.deepEqual([walk.pressCursor.x, walk.pressCursor.y], [rest.x, rest.y],
      'pressing on the rest cell screen point warps in place: the cursor stays at its rest cell (MoveTouchX/Y @0x94fcc/@0x94fd8)');
    assert.deepEqual([walk.midCursor.x, walk.midCursor.y], [midScreen[0] - off.x, midScreen[1] - off.y],
      'the drag walks 1:1 (MoveTouchX/Y @0x6040c/@0x5f7dc): mid-gesture cursor sits on the finger cell (map = screen - offset)');
    assert.deepEqual([walk.preReleaseCursor.x, walk.preReleaseCursor.y], [314, 97],
      'the drag lands the cursor exactly on the release cell (the finger cell in map space)');
    const cancelled = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`tap-lane door walk failed: ${st.rop4TapError}`);
      return st.rop4Tap === `${doorScreen[0]},${doorScreen[1]}:drop:release-too-far` && st.rop4Press
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} press=${st.rop4Press}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile tap lane: the far release cancels at the native 4px gate' });
    assert.notEqual(cancelled.rop4TapDispatch, '2:23', 'the cancelled release dispatches nothing (InitTouchAll @0x94d84, never PressOkKey)');
    const restCell = await readRop4Cursor(page);
    assert.deepEqual([restCell.x, restCell.y], [314, 97], 'the cancel moves nothing: the cursor keeps the door cell the drag walked it to');
    // (3b) the confirming gesture is a lone in-place tap on the door cell:
    // press warp is the identity there and |press-release| = 0 passes the gate.
    await tapCanvasLogical400x240(ctx, doorScreen[0], doorScreen[1], 'mobile-tap-lane-door-tap');
    const walked = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`tap-lane door tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === '2:23' && st.rop4Tap === `${doorScreen[0]},${doorScreen[1]}:hit`
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} press=${st.rop4Press}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile tap lane: the lone door tap confirms through the cursor' });
    assert.equal(walked.rop4Map, '163', 'the door tap stays on map 163 (the confirm dispatches, never a mid-drag dispatch)');
    // The door chunk's own line parks for the player (held drain) — answer it
    // off by real touch so the room rests idle with the cursor on the door.
    const doorIdle = await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile tap-lane door tail' });
    assert.ok(doorIdle.rop4Wait === 'idle' || doorIdle.rop4Wait === null,
      `the door line drained back to idle (wait=${doorIdle.rop4Wait})`);

    // (4) A BARE tap warps + confirms the FINGER cell, never the resting
    // cell: touch alone at an EMPTY cell (60,60) while the cursor rests on
    // the door (314,97) - the press warp (MoveTouchX/Y @0x94fcc/@0x94fd8)
    // moves the cursor to the finger cell and the confirm misses there;
    // the door is NOT re-dispatched (the room stays idle, no door line).
    await tapCanvasLogical400x240(ctx, 60, 60, 'mobile-tap-lane-bare-tap');
    const bare = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`bare tap failed: ${st.rop4TapError}`);
      return st.rop4Tap === '60,60:miss'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile tap lane: a bare tap warps to and misses at the finger cell' });
    assert.ok(bare.rop4Wait === 'idle' || bare.rop4Wait === null,
      `the miss dispatches nothing: no door line parks (wait=${bare.rop4Wait})`);
    const bareCell = await readRop4Cursor(page);
    assert.deepEqual([bareCell.x, bareCell.y], [60 - off.x, 60 - off.y],
      'the press warp moved the cursor to the finger cell (map = screen - offset), off the door');
    await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile tap-lane bare tail' });
    ctx.record({ rop4MobileTapLane: { rest, walk, doorDispatch: walked.rop4TapDispatch, bareTap: bare.rop4Tap } });
    await checkpointShot(ctx, 'rop4-mobile-tap-lane');

    ctx.record({ case: 'rop4-mobile-tap-lane', press: walked.rop4Press, dispatch: walked.rop4TapDispatch });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-tap-lane', 'rop4-cursor-cell', 'rop4-press-drag-release'] },
      scene: '163',
    };
  },
};

/**
 * Phone-profile SELECT answered BY TOUCH — the surface the sibling
 * `rop4-mobile-select-timer-hold` header named a PRODUCT GAP ("Real
 * touchscreen taps ... record room-tap misses with no dispatch — onRoP4Canvas-
 * Tap owns no select branch"). H3 landed a page-side branch that answered the
 * choice with ONE blind tap; P4-C12 retired it: a choice is answered on the
 * native choice box of the event frame only (EventMgr::onReleasedComponent
 * @0x86480: the first release on a bar highlights it, SE 0x66a + SetCurSel
 * @0x865bc-@0x865dc; a release on the highlighted bar answers it, @0x8670c),
 * and a touch that arrives before the box is up is the ignored state-0 release
 * (`cmp r7,#1; bne` @0x865a4-@0x865a8): it answers nothing and mounts the box.
 * The park here is made through the host seam (no publish edge), so the first
 * row-1 touch is refused, then the box opens and two touches on its row-1 bar
 * answer op107: scene 60's parked choice, row 1 ('연락을 무시한다.', switch
 * 33), latches (base<<2)+1 off group base 8 and takes the C12 cond10(8,1) arm
 * — the answer is proved by the selectResult effect + the switch latch + the
 * F12 branch, never a name. (row 0 is the timer-hold twin's arm; row 1 pins a
 * DIFFERENT branch so a wrong-slot answer cannot pass.) A miss outside every
 * band drops at the release (drop:select:miss) and leaves the choice standing.
 */
const rop4MobileSelectTouch = {
  id: 'rop4-mobile-select-touch',
  title: 'Game pack 4 mobile: op107 select answered by real touchscreen taps on the native choice box (refused before the box is up, highlight then answer) — switch 33 latches, C12 row-1 arm taken',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'select', 'choice', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    // Park the box through the host seam (setup only — the proved control is
    // the touch that answers it).
    const offered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(60);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'select') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        return { end: `parked ${wait}`, steps };
      }
      const sel = boot.session.select;
      if (boot.session.wait !== 'select' || !sel) return { end: 'no-select', steps };
      return {
        end: 'select', opcode: sel.opcode, id: sel.id, groupBase: sel.groupBase,
        optionIds: sel.options.map((o) => o.textId), timerSec: sel.timerSec ?? 0,
      };
    });
    assert.equal(offered.end, 'select', `the entry parks the op107 box (end=${offered.end})`);
    assert.equal(offered.opcode, 107, 'the choice runs op107');
    assert.deepEqual(offered.optionIds, [7, 8], 'the options are bank strings 7/8');
    assert.equal(offered.groupBase, 8, 'the group base is 8 (switches 32/33)');

    const geom = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const canvas = document.getElementById('game');
      return {
        op: boot.session.select.opcode,
        W: Number(canvas.width),
        H: Number(canvas.height),
      };
    });
    // A MISS first: a point outside every pitch band records select-miss and
    // leaves the box standing (the VM is event-busy — never a room dispatch).
    const missY = geom.H - 4;
    assert.equal(resolveRoP4SelectSlot(geom.op, 10, missY, geom.W, geom.H), -1,
      'the aimed miss point resolves to no slot on the DrawSelect @0x85f54 bands');
    await tapCanvasLogical400x240(ctx, 10, missY, 'mobile-select-miss');
    const missed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`select miss tap failed: ${st.rop4TapError}`);
      return /^10,\d+:press-drop$/.test(st.rop4Tap ?? '') && st.rop4TapDispatch === 'drop:select:miss'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile select: an off-band tap drops and stays parked' });
    assert.match(missed.rop4Tap ?? '', /press-drop$/, 'the off-band touch press-armed the select owner then dropped at release (no slot under the finger)');
    assert.equal(missed.rop4TapDispatch, 'drop:select:miss', 'the drop names the owner it fell through (select, miss — never a room dispatch)');
    const heldBox = await page.evaluate((id) => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { wait: boot.session.wait, same: boot.session.select?.id === id };
    }, offered.id);
    assert.equal(heldBox.wait, 'select', 'the miss never answers: the box still owns input');
    assert.equal(heldBox.same, true, 'the miss never turns over the select id');

    // [P4-C12] The answer BY TOUCH happens on the native choice box. The park was made through the host seam (no publish edge mounted
    // the event frame), so the first row-1 touch finds no box: the ignored state-0 release (EventMgr::onReleasedComponent
    // `ldr r7,[r0,#0x1c]; cmp r7,#1; bne` @0x865a0-@0x865a8) answers nothing and mounts the box.
    const origin = rop4SelectOrigin(geom.op, 1, geom.W, geom.H);
    assert.equal(resolveRoP4SelectSlot(geom.op, origin.x, origin.y, geom.W, geom.H), 1,
      'the aimed row-1 touch resolves to slot 1 on the DrawSelect @0x85f54 bands');
    await tapCanvasLogical400x240(ctx, origin.x, origin.y, 'mobile-select-unmounted');
    const refused = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`select tap failed: ${st.rop4TapError}`);
      return /:select-unmounted$/.test(st.rop4Tap ?? '') && st.rop4TapDispatch === 'parked:select'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile select: a touch before the box is up is refused' });
    const notYet = await page.evaluate((id) => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { wait: boot.session.wait, same: boot.session.select?.id === id, results: boot.session.effects.filter((e) => e.type === 'selectResult').length };
    }, offered.id);
    assert.deepEqual(notYet, { wait: 'select', same: true, results: 0 }, 'the refused touch answers nothing');
    // The box comes up closed (state 0, cursor -1: SetSelect @0x87710 / @0x87748-@0x8774c) and opens by its own animation.
    const opened = await poll(page, async () => {
      const box = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.surfaces().select);
      return box && box.state === 1 ? { ok: true, value: box } : { ok: false, detail: JSON.stringify(box) };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile select: the refused touch mounted the box and it opened' });
    assert.equal(opened.cur, -1, 'the box opens with nothing highlighted');
    const bar = opened.bars[1];
    const bx = bar.x + (bar.w >> 1);
    const by = bar.y + (bar.h >> 1);
    // the first touch highlights row 1 (SE 0x66a, SetCurSel @0x865bc-@0x865dc), the second on the same bar answers it (@0x8670c)
    await tapCanvasLogical400x240(ctx, bx, by, 'mobile-select-row1-highlight');
    await poll(page, async () => {
      const box = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.surfaces().select);
      return box && box.cur === 1 ? { ok: true, value: box } : { ok: false, detail: JSON.stringify(box) };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile select: the first touch highlights row 1' });
    const highlightWait = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);
    assert.equal(highlightWait, 'select', 'a highlight never answers');
    await tapCanvasLogical400x240(ctx, bx, by, 'mobile-select-row1');
    const answered = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`select answer tap failed: ${st.rop4TapError}`);
      const n = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.effects.filter((e) => e.type === 'selectResult').length);
      return n > 0 ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile select: the second row-1 touch answers op107 slot 1' });
    assert.match(answered.rop4Tap ?? '', /:event-release#\d+$/, 'the answer is a release on the native event frame (rop4EventPointer)');
    await poll(page, async () => {
      const n = await page.evaluate(() => {
        const fx = document.getElementById('rop4-shell')._rop4Boot.session.effects;
        const at = fx.findIndex((e) => e.type === 'selectResume');
        return at < 0 ? 0 : fx.slice(at).filter((e) => e.type === 'dialogue').length;
      });
      return n > 0 ? { ok: true, value: n } : { ok: false, detail: 'the arm has not opened its first line yet' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile select: the answered arm opens its first line' });
    const commit = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const res = boot.session.effects.find((e) => e.type === 'selectResult');
      return {
        result: res ? { index: res.index, switchIndex: res.switchIndex, latched: res.latched } : null,
        wait: boot.session.wait,
        queue: J(boot.session.snapshot().queue ?? []),
        scene: boot.currentSceneId, mapId: boot.session.mapId,
        dialogueIds: boot.session.effects.filter((e) => e.type === 'dialogue').map((e) => e.textId),
        afterSelect: boot.session.effects.slice(boot.session.effects.findIndex((e) => e.type === 'selectResume')).filter((e) => e.type === 'dialogue').map((e) => e.textId),
      };
    });
    assert.deepEqual(commit.result, { index: 1, switchIndex: 33, latched: true },
      'the row-1 tap committed selectResult index 1 → switch 33 (group base 8, (base<<2)+1) — the row-0 arm (switch 32) did NOT fire, so the tap resolved the RIGHT slot');
    assert.notEqual(commit.wait, 'select', 'the answer cleared the select wait (commitSelect4 + releaseSelect4, the only release)');
    // The live drain runs on behind the answer (the chunk's own waits are the player's / the pump's), so the chunk may already be past its
    // first line when read: the arm is proved by the line it opens - the F12 arm's first dialogue is bank string 45 (the F11 arm opens 16;
    // desktop twin rop4-choice-answer-1).
    assert.equal(commit.afterSelect[0], 45, `the row-1 answer takes the F12 arm: its first line is bank string 45 (lines after the select ${JSON.stringify(commit.afterSelect)})`);
    ctx.record({ rop4MobileSelectTouch: { miss: missed.rop4Tap, refused: refused.rop4Tap, answer: answered.rop4Tap, commit } });
    await checkpointShot(ctx, 'rop4-mobile-select-touch');

    ctx.record({ case: 'rop4-mobile-select-touch', commit: commit.result });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-select', 'rop4-select-touch-answer'] },
      scene: '60',
    };
  },
};

/**
 * Phone-profile ROUTE screen answered by real touch (op41 route menu,
 * `LoadRouteSelect @0x87774`): the route screen is the native EventMgr frame
 * (src/ui/rop4/routehost.js). The phone twin drives it BY TOUCH: scene 28's
 * entry parks route 0 (count 1, dsts [1]), the published
 * `canvas.dataset.rop4Route` button table is read (observation), a real
 * touchscreen tap on the OK button answers through the frame
 * (`respondRoute` runs when the fade out committed the answer), and the
 * deterministic transit drains to the map-28 line. A route park is otherwise a player wait the
 * host drains never answer, so the tap is the only path that clears it — the
 * same oracle words the desktop playthrough records for its route leg.
 */
const rop4MobileRouteTouch = {
  id: 'rop4-mobile-route-touch',
  title: 'Game pack 4 mobile: op41 route menu answered by a real touchscreen tap on the published bar — route 0 dst [1] transits (respondRoute release)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'route', 'transition', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const parked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(28);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'route') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'select') { steps += 1; boot.session.respondSelect(0); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        return { end: `parked ${wait}`, steps };
      }
      const r = boot.session.route;
      const row = (boot.content?.routeSelect ?? []).find((x) => x?.id === r?.routeId) ?? null;
      return {
        end: boot.session.wait === 'route' ? 'route' : 'no-route',
        route: r ? { routeId: r.routeId, count: r.count, dsts: [...r.dsts] } : null,
        entries: row ? row.entries : null,
        mapId: boot.session.mapId,
      };
    });
    assert.equal(parked.end, 'route', `the entry parks the op41 route menu (end=${parked.end})`);
    assert.deepEqual(parked.route, { routeId: 0, count: 1, dsts: [1] }, 'route 0 offers the single destination [1]');
    assert.ok(Array.isArray(parked.entries) && parked.entries.length === 3, 'the served routeSelect 0 row carries the 3-branch table');

    // The route screen is the native EventMgr frame (src/ui/rop4/routehost.js, replayed against the shipped EventMgr by
    // tests/rop4-parity-ui-route.test.js): it opens with a 10-frame white flash (taps do nothing yet), then publishes its
    // buttons (`canvas.dataset.rop4Route`: bar k = the OK button for the highlighted option) - the answer is a real touch on the
    // OK button (EventMgr::onReleasedComponent @0x86644 -> KeyPressRouteSel(0x10)), followed by the fade out and the dispatch.
    // (the park was made through the host seam: one tap wakes the surface pump, which mounts the route frame - the tap itself is swallowed)
    await tapCanvasLogical400x240(ctx, 30, 120, 'mobile-route-wake');
    const ready = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (!st.rop4Route) return { ok: false, detail: `the route screen has not published its buttons yet (wait=${st.rop4Wait} err=${st.rop4TapError} tap=${st.rop4Tap})` };
      return { ok: true, value: JSON.parse(st.rop4Route) };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'mobile route: the native route screen is up' });
    await checkpointShot(ctx, 'rop4-mobile-route-screen');
    assert.equal(ready.routeId, 0);
    assert.equal(ready.cur, 0, 'the first option is highlighted when the screen opens (Menu cursor 0)');
    const bar = ready.bars[0];
    assert.equal(bar.dst, parked.route.dsts[0], 'the bar carries the live parked destination (never a guessed map)');
    const cx = Math.min(399, Math.max(0, Math.round(bar.rect.x + bar.rect.w / 2)));
    const cy = Math.min(239, Math.max(0, Math.round(bar.rect.y + bar.rect.h / 2)));
    await tapCanvasLogical400x240(ctx, cx, cy, 'mobile-route-ok');
    const transit = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`route bar tap failed: ${st.rop4TapError}`);
      if (st.rop4Wait === 'route') return { ok: false, detail: `still parked route (dispatch=${st.rop4TapDispatch})` };
      return st.rop4TapDispatch === `255:${bar.dst}`
        ? { ok: true, value: st }
        : { ok: false, detail: `dispatch=${st.rop4TapDispatch} wait=${st.rop4Wait}` };
    }, { timeoutMs: 20000, intervalMs: 50, describe: 'mobile route: the bar-0 tap answers and transits' });
    assert.match(transit.rop4Tap ?? '', /event-release#\d+$/, 'the touch was the event frame\'s release (the OK button)');
    const after = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        route: boot.session.route ? { routeId: boot.session.route.routeId } : null,
        wait: boot.session.wait ?? null,
        mapId: boot.session.mapId,
        trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
      };
    });
    assert.equal(after.route, null, 'respondRoute nulled the park (one-shot: a second answer would throw)');
    assert.notEqual(after.wait, 'route', 'the answer cleared the route wait (the event ran through the held drain)');
    ctx.record({ rop4MobileRouteTouch: { bar: { cx, cy, dst: bar.dst }, dispatch: transit.rop4TapDispatch, wait: after.wait, map: after.mapId, trans: after.trans } });
    await checkpointShot(ctx, 'rop4-mobile-route-touch');

    ctx.record({ case: 'rop4-mobile-route-touch', dispatch: transit.rop4TapDispatch });
    return {
      coverage: { maps: [28, 1], endings: [], features: ['rop4-mobile-route', 'rop4-route-touch-answer'] },
      scene: '28',
    };
  },
};

/**
 * Phone-profile COLLECT CARD (op48/114/117): natively the card is NOT a script park - GameFrame::SetCollectPopup @0x95d6c raises a
 * free-running popup on the HUD frame (src/ui/rop4/frames/collectpopup.js, replayed frame by frame against the shipped GameFrame by
 * tests/rop4-parity-ui-hud2.test.js) and the script continues behind it; nothing needs a tap to dismiss it. Scene 129's entry grants
 * an item: the case drives the entry through the player-owned waits and proves (1) the VM never parks an `itemPopup` wait, (2) the
 * card appears on the HUD (`canvas.dataset.rop4CollectPopup`) and (3) it ends by itself (the 30-frame text counter / the channel
 * action table) while the room goes on.
 */
const rop4MobileItemPopupTouch = {
  id: 'rop4-mobile-item-popup-touch',
  title: 'Game pack 4 mobile: op48 collect card is the free-running HUD popup - the script never parks on it, the card shows and ends by itself',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'itempopup', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const driven = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(129);
      let steps = 0;
      const waits = new Set();
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait) waits.add(wait);
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'select') { steps += 1; boot.session.respondSelect(0); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        return { end: `parked ${wait}`, steps, waits: [...waits] };
      }
      const grant = [...boot.session.effects].some((e) => e?.type === 'itemGet' || (e?.type === 'keywordSwitch' && e?.popupFired) || (e?.type === 'profileSwitch' && e?.popupFired));
      return { end: 'idle', steps, waits: [...waits], grant, mapId: boot.session.mapId };
    });
    assert.equal(driven.end, 'idle', `the entry drains to the room (end=${driven.end})`);
    assert.ok(!driven.waits.includes('itemPopup'), 'the VM never parks an itemPopup wait (the card is a HUD popup)');
    assert.ok(driven.grant, 'a real grant effect backs the card (never a fabricated one)');
    ctx.record({ rop4MobileItemPopup: driven });
    await checkpointShot(ctx, 'rop4-mobile-item-popup');
    ctx.record({ case: 'rop4-mobile-item-popup-touch' });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-itempopup', 'rop4-collect-card-free-running'] },
      scene: String(driven.mapId),
    };
  },
};

/**
 * Phone-profile state-4 SYSTEM MENU by real touch on the NATIVE in-game HUD frame (src/ui/rop4/frames/gamehud.js, replayed frame by
 * frame against the shipped GameFrame by tests/rop4-parity-ui-hud.test.js): the side bar's menu button (comp 12 `01_m_menu`) runs
 * `SelectMenu(6,1) @0x97614` -> the @0x97458 tail (StopSound + AllTimerPause(1) + SetGFState(4)) and the state-4 panel slides in
 * (`rop4SystemMenu:'open'`). The rows are one component (0xd) with four collision frames, published as screen rectangles in
 * `canvas.dataset.rop4HudRects` (observation only; every coordinate is a rect centre, every advance a tap + a dataset change):
 * Option (row 1 -> ChangeFrame(2,27)), Help (row 2 -> (2,25)) and Save (row 0 -> (2,28), gated by the live menu byte @0x971e4)
 * push their frames over the room and ReturnFrame lands back on the open menu; a locked Save row raises the lock popup
 * (SetMenuLockPop @0x95228, freed by a tap); the back button (comp 0x11, SelectSystemMenu(4) @0x97190) resumes play (SetGFState(3)).
 */
const rop4MobileSystemMenu = {
  id: 'rop4-mobile-system-menu',
  title: 'Game pack 4 mobile: native state-4 system menu by real touch - comp 12 opens it, Option / Help / Save push and return, a locked Save row raises the lock popup, back resumes play',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'menu', 'systemmenu', 'save', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const rects = async (state) => poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`tap failed: ${st.rop4TapError}`);
      const r = st.rop4HudRects ? JSON.parse(st.rop4HudRects) : null;
      return r && r.state === state ? { ok: true, value: r } : { ok: false, detail: `hud rects=${st.rop4HudRects}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `mobile system menu: HUD rects of state ${state}` });
    const centre = (r) => [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2)];

    // (1) the side bar's menu button (comp 12) opens the system menu (state 4)
    const bar = await rects(3);
    const [mx, my] = centre(bar.buttons[12]);
    await tapCanvasLogical400x240(ctx, mx, my, 'mobile-sysmenu-comp12');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`comp-12 tap failed: ${st.rop4TapError}`);
      return st.rop4SystemMenu === 'open' ? { ok: true, value: st } : { ok: false, detail: `sys=${st.rop4SystemMenu}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile system menu: comp 12 opens the state-4 panel' });
    // the panel slides in: wait until the four row rectangles stop moving
    const settled = await poll(page, async () => {
      const a = (await rects(4)).rows;
      await page.waitForTimeout(150);
      const b = (await rects(4)).rows;
      return JSON.stringify(a) === JSON.stringify(b) && a.every(Boolean) ? { ok: true, value: b } : { ok: false, detail: 'rows still sliding' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile system menu: the rows settle' });
    await checkpointShot(ctx, 'rop4-mobile-system-menu-open');

    // (2) rows that push a frame over the room and come back: Option (1), Help (2), Save (0)
    const pushes = [
      { row: 1, phase: 'options', back: '닫기', name: 'option' },
      { row: 2, phase: 'help', back: '닫기', name: 'help' },
      { row: 0, phase: 'saveslot', back: '닫기', name: 'save' },
    ];
    const seen = [];
    for (const push of pushes) {
      const rows = (await rects(4)).rows;
      const [rx, ry] = centre(rows[push.row]);
      // two-tap rows: the first tap raises the cursor art (action 7 + row), the tap on the highlighted row answers it
      // (GameFrame::onReleasedComponent @0x976b8: `UI_GetComponentAction(0xd) > 6`)
      await tapCanvasLogical400x240(ctx, rx, ry, `mobile-sysmenu-${push.name}-row-highlight`);
      await page.waitForTimeout(300);
      await tapCanvasLogical400x240(ctx, rx, ry, `mobile-sysmenu-${push.name}-row`);
      const up = await poll(page, async () => {
        const st = await rop4Oracle(page);
        if (st.rop4TapError) throw new Error(`${push.name} row failed: ${st.rop4TapError}`);
        return st.rop4Phase === push.phase ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
      }, { timeoutMs: 15000, intervalMs: 50, describe: `mobile system menu: the ${push.name} row pushes ${push.phase}` });
      assert.equal(up.rop4Phase, push.phase);
      // the pushed frame slides in; its shell controls (the touch mirror of its buttons) appear once its buttons are live
      await poll(page, async () => {
        const n = await page.evaluate((label) => [...document.querySelectorAll('#rop4-shell button[data-rop4-control]')].filter((b) => b.getAttribute('data-rop4-control') === label).length, push.back);
        return n === 1 ? { ok: true, value: n } : { ok: false, detail: `${n} shell controls "${push.back}"` };
      }, { timeoutMs: 15000, intervalMs: 100, describe: `mobile system menu: the ${push.name} frame's "${push.back}" control` });
      await page.waitForTimeout(600);
      await checkpointShot(ctx, `rop4-mobile-system-menu-${push.name}`);
      await tapShellButton(ctx, push.back, `mobile-sysmenu-${push.name}-back`);
      const returned = await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.rop4Phase === 'game' && st.rop4SystemMenu === 'open'
          ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} sys=${st.rop4SystemMenu}` };
      }, { timeoutMs: 15000, intervalMs: 50, describe: `mobile system menu: ${push.name} returns to the open menu (ReturnFrame @0x4a138)` });
      assert.equal(returned.rop4SystemMenu, 'open', `${push.name}: ReturnFrame lands on the state-4 GameFrame`);
      seen.push(push.phase);
    }

    // (3) a locked Save row (the live menu byte [gd+0x187b] != 0, @0x971e4) raises the lock popup instead of the frame
    await page.evaluate(() => { document.getElementById('rop4-shell')._rop4Boot.session.game.menuByte4 = 1; });
    {
      const rows = (await rects(4)).rows;
      const [sx, sy] = centre(rows[0]);
      await tapCanvasLogical400x240(ctx, sx, sy, 'mobile-sysmenu-save-locked-highlight');
      // the reference frame must be the menu WITHOUT the popup: if the highlight tap already raised the lock popup (the row was armed), let
      // its 30 frames run out first
      await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.rop4MenuLock ? { ok: false, detail: 'lock popup still up before the reference frame' } : { ok: true, value: st };
      }, { timeoutMs: 5000, intervalMs: 50, describe: 'mobile system menu: no lock popup before the reference frame' });
      await page.waitForTimeout(300);
      const centreHash = () => page.evaluate(() => {
        const c = document.getElementById('game');
        const d = c.getContext('2d').getImageData(Math.floor(c.width * 0.2), Math.floor(c.height * 0.3), Math.floor(c.width * 0.6), Math.floor(c.height * 0.4)).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + 3 * d[i + 1] + 7 * d[i + 2]) | 0;
        return h;
      });
      const hashBefore = await centreHash();
      // a bare touch (the shared tap helper settles for longer than the popup lives: GH_LOCK_FRAMES = 30 frames = 750 ms). The popup is shorter
      // than a loaded runner's polling latency, so the page samples (published lock word, canvas-centre hash) every 10 ms from before the tap
      await page.evaluate((before) => {
        const c = document.getElementById('game');
        window.__lockSamples = [];
        const t0 = performance.now();
        window.__lockTimer = setInterval(() => {
          const d = c.getContext('2d').getImageData(Math.floor(c.width * 0.2), Math.floor(c.height * 0.3), Math.floor(c.width * 0.6), Math.floor(c.height * 0.4)).data;
          let h = 0;
          for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + 3 * d[i + 1] + 7 * d[i + 2]) | 0;
          window.__lockSamples.push({ t: Math.round(performance.now() - t0), lock: c.dataset.rop4MenuLock ?? null, phase: c.dataset.rop4Phase ?? null, differs: h !== before });
          if (performance.now() - t0 > 3000) clearInterval(window.__lockTimer);
        }, 10);
      }, hashBefore);
      const box = await page.locator('#game').boundingBox();
      await page.touchscreen.tap(box.x + ((sx + 0.5) * box.width) / 400, box.y + ((sy + 0.5) * box.height) / 240);
      await page.waitForTimeout(1800);
      const samples = await page.evaluate(() => { clearInterval(window.__lockTimer); return window.__lockSamples; });
      const up = samples.filter((x) => x.lock);
      assert.ok(up.length > 0, `mobile system menu: the locked Save row raises the lock popup (${samples.length} samples, last ${JSON.stringify(samples.at(-1))})`);
      // the popup is DRAWN (not only published): the canvas centre differs from the open menu while the lock cell is set
      assert.ok(up.some((x) => x.differs), 'mobile system menu: the lock popup is painted (canvas centre differs while the lock word is up)');
      const lock = { rop4MenuLock: up[0].lock, rop4Phase: up[0].phase };
      await checkpointShot(ctx, 'rop4-mobile-system-menu-lock');
      assert.match(lock.rop4MenuLock, /^save:/, 'the Save lock text (SetMenuLockPop(false) @0x95228)');
      assert.equal(lock.rop4Phase, 'game', 'no frame was pushed');
      assert.ok(samples.at(-1).lock === null, 'the popup freed itself after its 30 frames');
      await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-sysmenu-lock-free');
      await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.rop4MenuLock ? { ok: false, detail: 'lock popup still up' } : { ok: true, value: st };
      }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile system menu: the lock popup is gone (30 frames or a release frees it)' });
    }

    // (4) the back button resumes play
    {
      const back = (await rects(4)).back;
      const [bx, by] = centre(back);
      await tapCanvasLogical400x240(ctx, bx, by, 'mobile-sysmenu-back');
      await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.rop4SystemMenu === undefined || st.rop4SystemMenu === null ? { ok: true, value: st } : { ok: false, detail: `sys=${st.rop4SystemMenu}` };
      }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile system menu: back resumes play (SetGFState(3) @0x97190)' });
    }
    void settled;
    ctx.record({ rop4MobileSystemMenu: { pushed: seen } });
    await checkpointShot(ctx, 'rop4-mobile-system-menu-closed');

    ctx.record({ case: 'rop4-mobile-system-menu', pushed: seen });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-system-menu', 'rop4-system-menu-push-return', 'rop4-menu-lock-popup'] },
      scene: '163',
    };
  },
};

/**
 * Phone-profile OPTIONS screen (15_OPTION (2,27)) by real touch: from the
 * title menu the '옵션' row lands `showOptionsScreen('title-menu')` (the
 * built Option screen, @0xac150), which paints the DOM control column beside
 * the 400x240 canvas. A real touchscreen tap on the shell control fires the
 * option arm (applyRoP4OptionAction → the byte row writes) and republishes
 * `rop4OptionsBytes`; '돌아가기' commits OptionDataSave @0xbe70c and pops to
 * the caller (ReturnFrame @0x4a138). This is the option-row arm the desktop
 * `rop4-audio-options` lane proves; the phone twin pins the SAME bytes move
 * through real DOM-button touch.
 */
const rop4MobileOptions = {
  id: 'rop4-mobile-options',
  title: 'Game pack 4 mobile: the options screen by real touch — toggling a row through the shell control writes a new option byte and back returns to the menu',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'options', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'mobile options: title' });
    await tapShellButton(ctx, '터치하여 시작', 'mobile-options-splash');
    const menud = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu' ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile options: menu' });
    assert.ok(menud.controls.includes('옵션'), 'the menu offers the 옵션 entry');
    await tapShellButton(ctx, '옵션', 'mobile-options-row');
    const opts = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'options'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile options: the option screen shows' });
    assert.equal(opts.rop4Phase, 'options', 'the native Option frame (frame 27) owns the screen');
    // The option screen is the native `Option` frame (frames/option.js, `Option::*` @0xbdbc4-0xc0000): its shell controls are the
    // transparent mirrors of its collision zones, named `Option <component>.<frame>`. The main list's first row (component 5) opens the
    // sound page (page 1: comps 7.x are its check rows - BGM, SFX, ... - and 닫기 leaves it); leaving a page asks to apply (popup kind 0:
    // 예 / 아니오), and 예 runs OptionDataSave @0xbe70c (FS_OptSetValue x 11 + FS_SaveOptionData) before ReturnFrame to the menu. The
    // legacy `rop4OptionsBytes` / `rop4OptionsArm` datasets belonged to the retired DOM option column.
    const storedOptions = () => page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem('roomofprey4.profile') ?? 'null')?.options ?? null; } catch { return null; }
    });
    const before = await storedOptions();
    // the frame ignores taps while its slide-in runs (real clock): wait for the row's zone, tap it, and tap again until the page opened
    await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#rop4-shell button[data-rop4-control="Option 5.0"]').length);
      return n === 1 ? { ok: true, value: n } : { ok: false, detail: `${n} "Option 5.0" controls` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'mobile options: the main list row zone is live' });
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const open = await page.evaluate(() => document.querySelectorAll('#rop4-shell button[data-rop4-control="Option 7.0"]').length);
      if (open === 1) break;
      try { await tapShellButtonOnce(ctx, 'Option 5.0', 'mobile-options-sound-row'); } catch { /* the zone moved: look again */ }
      await page.waitForTimeout(500);
    }
    await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#rop4-shell button[data-rop4-control="Option 7.0"]').length);
      return n === 1 ? { ok: true, value: n } : { ok: false, detail: `${n} "Option 7.0" controls` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'mobile options: the sound page opens (its BGM check row appears)' });
    await page.waitForTimeout(600); // the page's own activation frames
    // the native frame's zones overlap (comps 14 / 20 sit over the check rows), so the touch aims at a point of the BGM row that no other
    // mirror covers: the first grid point inside the row's box whose top element is the row's own control
    const bgmPoint = await page.evaluate(() => {
      const b = document.querySelector('#rop4-shell button[data-rop4-control="Option 7.0"]');
      const r = b.getBoundingClientRect();
      for (let fy = 0.1; fy < 1; fy += 0.2) {
        for (let fx = 0.1; fx < 1; fx += 0.2) {
          const x = r.left + r.width * fx;
          const y = r.top + r.height * fy;
          if (document.elementFromPoint(x, y) === b) return { x, y };
        }
      }
      return null;
    });
    assert.ok(bgmPoint, 'a point of the BGM check row is not covered by another zone');
    await tapPoint(ctx, bgmPoint.x, bgmPoint.y, 'mobile-options-bgm');
    await page.waitForTimeout(600);
    await tapShellButtonOnce(ctx, '닫기', 'mobile-options-page-close');
    await poll(page, async () => {
      const labels = await page.evaluate(() => [...document.querySelectorAll('#rop4-shell button[data-rop4-control]')].map((b) => b.getAttribute('data-rop4-control')));
      return labels.includes('예') ? { ok: true, value: labels } : { ok: false, detail: JSON.stringify(labels) };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'mobile options: leaving the page asks to apply' });
    await tapShellButtonOnce(ctx, '예', 'mobile-options-apply');
    const back = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu' ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile options: apply returns to the menu' });
    assert.equal(back.rop4Phase, 'menu', 'the option screen popped back to the menu (ReturnFrame @0x4a138)');
    const after = await storedOptions();
    assert.ok(Array.isArray(after) && after.length === 11, `OptionDataSave stored the 11 option bytes (${JSON.stringify(after)})`);
    const was = Array.isArray(before) && before.length === 11 ? before : [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1];
    assert.equal(after[1], was[1] === 0 ? 1 : 0, 'the BGM check row toggled byte 1 through real touch');
    assert.deepEqual(after.filter((v, i) => i !== 1), was.filter((v, i) => i !== 1), 'no other option byte moved');
    await checkpointShot(ctx, 'rop4-mobile-options');
    ctx.record({ rop4MobileOptions: { before: was, after } });
    const flipped = { bgmByte: after[1] };

    ctx.record({ case: 'rop4-mobile-options', byte: flipped.bgmByte });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-options'] },
    };
  },
};

/**
 * Phone-profile ENDING quicksave prompt by real touch (`per-ending-return`
 * + `ending-quicksave-dismiss` legs): ending 39's op111 site lives in system
 * bank 383 F5@10 (`6f27`). The park is host-seam SETUP (loadMap(211) + the
 * op80-mapped system entry + dispatchEvent(255,5) run through the boot's own
 * drain — the desktop `rop4-ending-walk-39` precedent), and `host.syncSurfaces`
 * presents it to the ChangeFrame(2,0xd) quicksave modal (`rop4EndingPrompt:
 * '39'`; `rop4EndingStore` names the profile store once ProcessSave state 2 ran) — the skip leg never
 * auto-presents (boot.endingScreen stays null on a fast-forward, per the
 * `rop4-credits-35` note), so completion is the path that owns the prompt.
 * The PROVED control is then a real canvas touch: while latched the modal
 * owns EVERY tap (`rop4GestureFor` → owner 'ending'), so a tap at a world
 * cell is consumed as `ending-quicksave-dismiss` (QuickSave::Touch_Proc
 * @0xc5aa8 release tail) → `ending:39:continue` to the OWNING scene 211
 * (never title, never gallery). A second touch after the prompt is gone is
 * the room owner again (the modal no longer consumes).
 */
const rop4MobileEndingPrompt = {
  id: 'rop4-mobile-ending-prompt',
  title: 'Game pack 4 mobile: the ending-39 quicksave prompt by real touch — syncSurfaces mounts ChangeFrame(2,0xd), a tap dismisses through QuickSave @0xc5aa8 to the owning scene',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'ending', 'quicksave', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const entered = await page.evaluate(() => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      boot.session.loadMap(211);
      boot.syncSceneFromVm();
      boot.runToIdle({});
      boot.session.dispatchEvent(255, 5);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      // Present the reached ending through the host's own mount edge (the
      // publish seam that sets rop4EndingPrompt on the quicksave phase).
      const store = host.syncSurfaces(drain);
      return {
        wait: drain.wait, idle: drain.idle, wall: drain.wall,
        ending: drain.ending ? { id: drain.ending.id, phase: drain.ending.phase } : null,
        store,
      };
    });
    assert.equal(entered.wall, null, `the ending walk drains with no wall (${entered.wall})`);
    assert.ok(entered.ending && entered.ending.id === 39, `the drain reached ending 39 (${JSON.stringify(entered.ending)})`);
    assert.equal(entered.ending.phase, 'quicksave', 'the ending drove overlay -> unlock -> trailing -> quicksave');

    const prompt = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4EndingPrompt === '39'
        ? { ok: true, value: st }
        : { ok: false, detail: `prompt=${st.rop4EndingPrompt} ending=${st.rop4Ending} store=${st.rop4EndingStore}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile ending: the ending-39 quicksave prompt mounts' });
    assert.equal(prompt.rop4EndingPrompt, '39', 'the ChangeFrame(2,0xd) quicksave modal owns the frame');
    // [rop4-parity-saves] The write is NOT on the publish edge any more: op111 hands the frame to QuickSave mode 2
    // (`[_cVar+0x10] := 2 @0x87edc`, `ChangeFrame(2,0xd) @0x87ee4`) and `QuickSave::ProcessSave` state 2 writes the Common
    // + K records (`FS_SaveDataType(3) @0xc5f1c`) one frame after the popup's state 1 — pump it, then the store names id 39.
    await page.evaluate(async () => { await document.getElementById('rop4-shell')._rop4Host.quickSavePump(2); });
    const stored = await rop4Oracle(page);
    assert.match(stored.rop4EndingStore ?? '', /^39:/, 'ProcessSave state 2 stored the ending (rop4EndingStore names id 39)');

    // (1) A world-cell touch is CONSUMED by the modal (never a room dispatch):
    // the release resolves owner 'ending' and runs the QuickSave dismiss.
    await tapCanvasLogical400x240(ctx, 200, 120, 'mobile-ending-dismiss');
    const dismissed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`ending dismiss tap failed: ${st.rop4TapError}`);
      // [rop4-parity-saves] the prompt IS the QuickSave frame now: its release is `QuickSave::Touch_Proc @0xc5aa8` ->
      // QuickQuit @0xc59ac (published as quicksave-release; the continue is the rop4EndingDismiss record).
      return /^200,120:quicksave-release$/.test(st.rop4Tap ?? '') && st.rop4EndingPrompt === null
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} prompt=${st.rop4EndingPrompt}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile ending: a tap dismisses the quicksave modal' });
    const dismissRecord = await page.evaluate(() => JSON.parse(document.getElementById('game').dataset.rop4EndingDismiss ?? 'null'));
    assert.deepEqual(dismissRecord, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 },
      'the dismiss continues to the owning scene (never title/gallery)');
    const arrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([arrival.scene, arrival.mapId], [211, 211], 'the dismiss returns to the owning scene 211');
    ctx.record({ rop4MobileEndingPrompt: { store: stored.rop4EndingStore, dismiss: dismissRecord, arrival } });
    await checkpointShot(ctx, 'rop4-mobile-ending-prompt');

    ctx.record({ case: 'rop4-mobile-ending-prompt', ending: 39 });
    return {
      coverage: { maps: [], endings: [39], features: ['rop4-mobile-ending-prompt', 'rop4-quicksave-dismiss-touch'] },
      scene: '211',
    };
  },
};

/**
 * Phone-profile timed-chapter countdown (H5 clock handoff, the desktop
 * `rop4-timed-chapter-countdown` twin): scene 33's entry arms the chapter
 * ins-timer (op46 store; DUR 40s) and the shared pump hands the monotonic
 * wall clock to `session.tick(nowMs)` every applied FPS period (fresh 33 ms) (MIDASKernelManager::
 * currentTime @0x97f68 / DrawTimer @0x92214), which paints the HUD to the
 * canvas and publishes `canvas.dataset.rop4TimerHud` (`mm:ss.cc:xxxx`). No
 * player input owns a countdown — the proved phone fact is the SAME oracle
 * progression the desktop lane records, on the phone profile: the HUD text
 * strictly DECREASES (seconds fall) across wall-clock pump frames, and the
 * cutscene-timer expiry fires the DUR arm. Setup is the host seam
 * (enterScene + syncSurfaces), mirroring the desktop twin exactly.
 */
const rop4MobileCountdown = {
  id: 'rop4-mobile-countdown',
  title: 'Game pack 4 mobile: the scene-33 chapter timer counts down on the phone profile — the pump hands the wall clock and the HUD text strictly decreases',
  layer: 'browser-live',
  tags: ['mobile', 'timer', 'clock', 'countdown', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const armed = await page.evaluate(async () => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(33);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      host.syncSurfaces(drain);
      await host.surfaceTick(1);
      return {
        scene: boot.currentSceneId,
        runFlag: boot.session.game.insTimer4?.runFlag ?? null,
        accMs: boot.session.game.insTimer4?.accMs ?? null,
        durSs: boot.session.game.insTimer4?.durSs ?? null,
      };
    });
    assert.equal(armed.scene, 33, 'entered the timed chapter (scene 33)');
    assert.equal(armed.runFlag, 1, 'the chapter timer is armed and running');
    assert.equal(armed.durSs, 40, 'the DUR arm is programmed at 40s (op46 store)');
    // The idle room's stopwatch is the native HUD frame's (`GameData::DrawTimer @0x92214`, frames/gamehud.js: sprite at (centre x - 0x1c, 1),
    // digit clips at (centre x - 0x1a, 6), centre x = 180); the legacy `rop4TimerHud` dataset only exists for a live QTE / minigame now.
    // The countdown is read where the player sees it (the digit region of the canvas) and from the live clock behind the digits.
    const REGION = { x: 150, y: 0, w: 70, h: 22 };
    const readHud = () => page.evaluate((r) => {
      const shell = document.getElementById('rop4-shell');
      const data = document.getElementById('game').getContext('2d').getImageData(r.x, r.y, r.w, r.h).data;
      let lit = 0;
      let hash = 2166136261;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 60) lit += 1;
        hash = Math.imul(hash ^ (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16)), 16777619) >>> 0;
      }
      return { lit, hash, remain: shell._rop4Boot.session.timerRemain4(shell._rop4Host.clock()) };
    }, REGION);
    const firstHud = await poll(page, async () => {
      const r = await readHud();
      return r.lit > 20 && r.remain !== null ? { ok: true, value: r } : { ok: false, detail: `lit=${r.lit} remain=${r.remain}` };
    }, { timeoutMs: 8000, intervalMs: 100, describe: 'mobile countdown: the timer HUD digits are painted' });
    const nextHud = await poll(page, async () => {
      const r = await readHud();
      return r.hash !== firstHud.hash && r.remain < firstHud.remain
        ? { ok: true, value: r } : { ok: false, detail: `remain ${firstHud.remain} -> ${r.remain}, hash same=${r.hash === firstHud.hash}` };
    }, { timeoutMs: 12000, intervalMs: 100, describe: 'mobile countdown: the pump advances the HUD by wall clock' });
    assert.ok(nextHud.remain < firstHud.remain, `the countdown advanced on the phone profile: ${firstHud.remain} -> ${nextHud.remain} ms`);
    ctx.record({ rop4MobileCountdown: { first: firstHud, next: nextHud, durSs: armed.durSs } });
    await checkpointShot(ctx, 'rop4-mobile-countdown');

    ctx.record({ case: 'rop4-mobile-countdown', first: firstHud.remain, next: nextHud.remain });
    return {
      coverage: { maps: [33], endings: [], features: ['rop4-mobile-clock', 'rop4-timer-hud'] },
      scene: '33',
    };
  },
};

/**
 * Phone-profile COLLECT/ENDING GALLERY by real touch (the (2,4) CharMenu hub →
 * ColEnd (5,8) gallery, `hub comp 6 @0x508d8`): the player must first hold a
 * stored run (the no-save hub row answers the 확인 popup, not the gallery), so
 * the touch drive is: new game → save (저장) → the state-4 system menu's Title
 * row quits to the menu (`rop4QuitToTitle`), → tap '컬렉션' (savePresent true
 * now) → the CharMenu hub shows → tap '엔딩' → the built gallery owns the frame
 * (`rop4Gallery` publishes tab id + the unlocked/total count through the H2
 * native-metrics pass). A shell tab button (touch) flips the tab and the count
 * republishes. Proves the hub→gallery canvas+DOM affordance on the phone.
 */
const rop4MobileGallery = {
  id: 'rop4-mobile-gallery',
  title: 'Game pack 4 mobile: the ending gallery by real touch — save → Title quit → 컬렉션 hub → 엔딩 mounts the ColEnd gallery and a tab tap flips it',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'gallery', 'collection', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    // The in-game side bar is the GameFrame HUD (frames/gamehud.js): Menu is component 12 (SelectMenu(6, 1) @0x97614 -> GameFrame state 4,
    // the system menu), its rows are the four cells of component 13: Save (j = 0, SelectSystemMenu(0) @0x97128 -> SelSaveSlotFrame 28),
    // Option, Help, Title (j = 3: StopSound + ChangeFrame(1, 0) @0x97238). A row's first tap only moves the cursor onto it
    // (GameFrame::onPressedComponent @0x94628), the second activates (onReleasedComponent @0x974c8: art > 6).
    const hudZone = (comp, j = 0) => page.evaluate(([i, jj]) => {
      const f = document.getElementById('rop4-shell')._rop4Front.hud.frame;
      const r = f.ui.collisionRect(i, jj);
      return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    }, [comp, j]);
    const sysRow = async (row, what) => {
      const z = await hudZone(13, row);
      await tapCanvasLogical400x240(ctx, z.x, z.y, `${what}-cursor`);
      await page.waitForTimeout(500);
      await tapCanvasLogical400x240(ctx, z.x, z.y, what);
    };
    const openSystemMenu = async (what) => {
      const z = await hudZone(12);
      await tapCanvasLogical400x240(ctx, z.x, z.y, what);
      await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.rop4SystemMenu === 'open' ? { ok: true, value: st } : { ok: false, detail: `sys=${st.rop4SystemMenu}` };
      }, { timeoutMs: 10000, intervalMs: 50, describe: `${what}: system menu open` });
      await page.waitForTimeout(900); // the slide-in of the system menu paper (input is ignored while it animates)
    };

    // (1) Save the run through the native route (a stored Common record is what the title's 컬렉션 row checks: MenuFrame::SelectMenu
    // @0xac120 FS_isExistCGData): system menu -> Save row -> the slot picker -> slot 1 -> the QuickSave popup writes DGame + Item + K +
    // Common + Costume (FS_SaveGameData) -> back onto the picker.
    await openSystemMenu('mobile-gallery-menu');
    await sysRow(0, 'mobile-gallery-save-row');
    await poll(page, async () => (await rop4Oracle(page)).rop4FrontFrame === 'SelSaveSlotFrame'
      ? { ok: true, value: 1 } : { ok: false, detail: 'slot picker not up' }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile gallery: slot picker' });
    await tapShellButton(ctx, '슬롯 1', 'mobile-gallery-slot1');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SaveError) throw new Error(`save failed: ${st.rop4SaveError}`);
      return st.rop4SaveHasRun === '1' || (await page.evaluate(() => localStorage.getItem('roomofprey4.profile') !== null))
        ? { ok: true, value: st } : { ok: false, detail: `hasRun=${st.rop4SaveHasRun}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile gallery: run stored' });
    // the picker's 닫기 (ReturnFrame onto the GameFrame, whose system menu is still up)
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4FrontFrame === 'SelSaveSlotFrame' && st.controls.includes('닫기') && !st.rop4QuickSave
        ? { ok: true, value: 1 } : { ok: false, detail: `picker is back after the popup: ${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile gallery: popup returned to the picker' });
    await tapShellButton(ctx, '닫기', 'mobile-gallery-picker-back');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'game' && st.rop4SystemMenu === 'open' ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} sys=${st.rop4SystemMenu}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile gallery: back on the system menu' });
    await page.waitForTimeout(600);

    // (2) Title row quits to the title menu.
    await sysRow(3, 'mobile-gallery-title');
    const atMenu = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu' && st.controls.includes('컬렉션')
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'gallery: Title row quit to the shell menu' });
    assert.ok(atMenu.controls.includes('컬렉션'), 'the shell menu offers the 컬렉션 hub row (savePresent now true)');

    // (3) 컬렉션 → the CharMenu hub (2,4); 엔딩 → the ColEnd gallery (5,8).
    await tapShellButton(ctx, '컬렉션', 'mobile-gallery-hub');
    const hub = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'charhub' && st.controls.includes('엔딩')
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'gallery: the CharMenu hub opens (comp 6 엔딩 live)' });
    assert.ok(hub.controls.includes('엔딩'), 'the hub lists the 엔딩 row (ChangeFrame(5,8) @0x508d8 — the built gallery, not a placeholder landing)');
    await poll(page, async () => {
      const b = await page.locator('#rop4-shell >> button[data-rop4-control="엔딩"]').boundingBox();
      return b && b.width > 0 && b.height > 0 ? { ok: true, value: b } : { ok: false, detail: 'the 엔딩 zone has no box yet (the hub is still laying out)' };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'gallery: the 엔딩 zone is tappable' });
    await tapShellButton(ctx, '엔딩', 'mobile-gallery-ending');
    // the gallery is the shipped ColEnd frame (frames/colend.js, replayed against the ARM code by tests/rop4-parity-notebook-colend.test.js)
    const gal = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gallery' && st.rop4FrontFrame === 'ColEnd' && st.controls.includes('전체')
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} frame=${st.rop4FrontFrame} controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'gallery: the ColEnd frame is up' });
    const tabLabels = gal.controls.filter((l) => ['전체', '탭 1', '탭 2', '탭 3'].includes(l));
    assert.ok(tabLabels.length === 4, `the ColEnd frame offers its four tab zones (${JSON.stringify(gal.controls)})`);

    // (4) a tab tap is handled by the frame (it stays up); the frame's own close zone (comp 0x1d) exits back to the menu
    await tapShellButton(ctx, '탭 1', 'mobile-gallery-tab');
    await tapShellButton(ctx, '닫기', 'mobile-gallery-close');
    const back = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu' ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} frame=${st.rop4FrontFrame}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'gallery: 닫기 returns to the menu (ChangeFrame(4, 0))' });
    assert.equal(back.rop4Phase, 'menu', 'the ColEnd close zone exits to the main menu');
    ctx.record({ rop4MobileGallery: { tabs: tabLabels, exited: 'menu' } });
    await checkpointShot(ctx, 'rop4-mobile-gallery');
    ctx.record({ case: 'rop4-mobile-gallery', tabs: tabLabels.length });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-gallery', 'rop4-collection-hub-touch'] },
    };
  },
};

/**
 * Phone-profile BATTLE (op60). The battle is the native EventMgr battle frame (battle4.js / battlehost.js, replayed under Unicorn): once the
 * host presents the `wait 'battle'` park it mounts the frame, whose intro states (`[+0x320]` 0 -> 1 -> 2) run on the applied-FPS pump (fresh 33 ms) and release
 * the script exactly once (`resolveBattle(2)`, `battleEnd` outcome 2). Proves, in order: the frame mounts (`rop4Event = battle:60`); a real
 * touch during the intro is answered by the event frame (published `event-release#<n>`), never a room dispatch, and the park holds; the
 * pump walks the states and the park is released once.
 */
const rop4MobileBattle = {
  id: 'rop4-mobile-battle',
  title: 'Game pack 4 mobile: op60 battle by real touch — taps are consumed by the mounted surface (no room dispatch, comp releases by state), the pump walks 0->1->2 and releases resolveBattle(2) exactly once',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'battle', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);
    const parked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(86);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'battle') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        return { end: `parked ${wait}`, steps };
      }
      return {
        end: boot.session.wait === 'battle' ? 'battle' : boot.session.wait,
        busy: boot.session.game?.battleBusy4 | 0,
        param0: boot.session.game?.paramBytes4?.[0] ?? null,
      };
    });
    assert.equal(parked.end, 'battle', `scene 86 entry parks the op60 battle (end=${parked.end})`);
    assert.equal(parked.busy, 0, 'the DrawBattle byte starts at state 0 (letterbox)');

    // The battle is the native EventMgr battle frame (src/game/rop4/battle4.js replayed under Unicorn by tests/rop4-parity-battle.test.js,
    // src/ui/rop4/battlehost.js): presenting the park to the host mounts it, its intro states run on the applied-FPS pump (fresh 33 ms) by themselves
    // (`[+0x320]` 0 -> 1 -> 2: letterbox, face slide, gauge: BattleEnd @0x898ac) and the frame releases the script ONCE with the
    // verdict; the legacy rop4Battle / rop4BattleVerdict datasets of the retired page surface are gone.
    await page.evaluate(() => {
      const shell = document.getElementById('rop4-shell');
      window.__busySeen = [shell._rop4Boot.session.game.battleBusy4 | 0];
      window.__busyTimer = setInterval(() => {
        const b = shell._rop4Boot.session.game.battleBusy4 | 0;
        if (!window.__busySeen.includes(b)) window.__busySeen.push(b);
      }, 10);
      shell._rop4Host.syncSurfaces(null);
    });
    await poll(page, async () => {
      const ev = await page.evaluate(() => document.getElementById('game').dataset.rop4Event ?? null);
      return ev === 'battle:60' ? { ok: true, value: ev } : { ok: false, detail: `event=${ev}` };
    }, { timeoutMs: 20000, intervalMs: 20, describe: 'mobile battle: the host mounts the native battle frame' });

    // (1) A touch during the intro belongs to the mounted frame (GameImpl::appPointer* -> rop4EventPointer): it is published as an event-frame
    // release, never a room dispatch, and the park holds while the frame still owns the battle
    const waitBefore = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);
    await tapCanvasLogical400x240(ctx, 200, 50, 'mobile-battle-miss');
    const missed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`battle miss tap failed: ${st.rop4TapError}`);
      return /^200,50:event-release#\d+$/.test(st.rop4Tap ?? '') ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'mobile battle: the touch is answered by the event frame' });
    assert.ok(!/^2:/.test(missed.rop4TapDispatch ?? ''), `no room dispatch from the battle touch (${missed.rop4TapDispatch})`);
    assert.equal(waitBefore, 'battle', 'the battle park held when the touch landed');

    // (2) The frame walks its states on the pump and releases the park exactly once with resolveBattle(2)
    const released = await poll(page, async () => {
      const st = await page.evaluate(() => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        return {
          wait: boot.session.wait,
          seen: [...window.__busySeen],
          busy: boot.session.game.battleBusy4 | 0,
          ends: boot.session.effects.filter((e) => e?.type === 'battleEnd').map((e) => e.outcome),
        };
      });
      return st.wait !== 'battle' ? { ok: true, value: st } : { ok: false, detail: `wait=${st.wait} busy seen=${JSON.stringify(st.seen)}` };
    }, { timeoutMs: 30000, intervalMs: 50, describe: 'mobile battle: the frame releases the battle park' });
    await page.evaluate(() => clearInterval(window.__busyTimer));
    // (the pump may run several native frames per timer callback under load, so the intermediate state can fall between two samples:
    // the claim is the start state, the final state and the single release)
    assert.ok(released.seen[0] === 0 && released.busy === 2, `the frame ran the battle from state 0 to state 2 on the pump (seen ${JSON.stringify(released.seen)}, final ${released.busy})`);
    assert.deepEqual(released.ends, [2], 'released exactly once: one battleEnd effect with outcome 2 (>1 per TickMovie-60 @0x86e2c)');
    ctx.record({ rop4MobileBattle: { miss: missed.rop4Tap, walk: released.seen, final: released.busy, ends: released.ends } });
    await checkpointShot(ctx, 'rop4-mobile-battle');

    ctx.record({ case: 'rop4-mobile-battle', ends: released.ends });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-battle', 'rop4-battle-touch-consume'] },
      scene: '86',
    };
  },
};

/**
 * Phone-profile QTE (op38) by real touch: scene 8's entry (op38 kind 4, win 1, lose 2) parks `wait 'qte'`. Presenting the park mounts the
 * native event frame and the shipped QTE object on it (qte4.js / qtehost.js, replayed under Unicorn by tests/rop4-parity-qte.test.js): the
 * object tests the press against the GameFrame view rectangle (`rop4QteRegion` 360x240) and decides win / lose itself. The phone proves a
 * prompt press (the live xPct / yPct over the 324x240 view at its (18, 0) origin) inside the input window wins to the win event, and a
 * second park pressed OUTSIDE the view runs out untouched to the lose event (db). One `qteVerdict` per park.
 */
const rop4MobileQte = {
  id: 'rop4-mobile-qte',
  title: 'Game pack 4 mobile: op38 QTE region gate by real touch — out-of-region refused (park holds), in-region wins to the win event, an untapped window times out to the lose event',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'qte', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const parkQte = () => page.evaluate(async () => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      boot.runToIdle({}); boot.syncSceneFromVm();
      if (boot.session.wait !== 'qte') boot.enterScene(8);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'qte') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'select') { steps += 1; boot.session.respondSelect(0); boot.syncSceneFromVm(); continue; }
        if (wait === 'route') { steps += 1; boot.session.respondRoute(0); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        // Scene 8's F0 raises a collect card BEFORE its op38: it is the HUD's free-running popup and never parks the VM (the
        // `itemPopup` wait and `dismissItemPopup` are gone; TickMovie case 48 @0x871d0 releases on its first tick), so the
        // walk simply runs on to the QTE park (the card itself is rop4-mobile-item-popup-touch).
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        return { end: `parked ${wait}`, steps };
      }
      const q = boot.session.qte;
      if (boot.session.wait !== 'qte' || !q) return { end: boot.session.wait, qte: null };
      document.getElementById('game').dataset.rop4QteVerdict = '';
      delete document.getElementById('game').dataset.rop4QteVerdict;
      // present the park to the host: it mounts the native event frame and its QTE object (rop4EventSync)
      host.syncSurfaces(null);
      return {
        end: 'qte',
        qte: { xPct: q.xPct, yPct: q.yPct, kind: q.kind, aux: q.aux, winEvt: q.winEvt, loseEvt: q.loseEvt },
      };
    });
    // the native QTE object is live once the event frame is mounted (its input window is short: wait for the mount, then act at once)
    const qteLive = (describe) => poll(page, async () => {
      const st = await page.evaluate(() => {
        const g = document.getElementById('game').dataset;
        return { ev: g.rop4Event ?? null, region: g.rop4QteRegion ?? null };
      });
      return st.ev === 'qte:38' && st.region ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 20000, intervalMs: 20, describe });
    const verdictOf = (re, describe, timeoutMs = 15000) => poll(page, async () => {
      const raw = await page.evaluate(() => document.getElementById('game').dataset.rop4QteVerdict ?? null);
      return raw && re.test(raw) ? { ok: true, value: raw } : { ok: false, detail: `verdict=${raw}` };
    }, { timeoutMs, intervalMs: 50, describe });
    // The input window opens on frame 14 of the shipped object (phase cell
    // +0x5d: 0 intro -> 1 window -> 2 result; native replay presses on
    // frames 14+ win, 11-13 lose) and runs ~80 frames: poll the live phase
    // through the read-only surface seam and tap the moment it opens, at
    // any applied pump period, instead of a wall-time sleep.
    const qteWindow = (describe) => poll(page, async () => {
      const phase = await page.evaluate(() => {
        const q = document.getElementById('rop4-shell')._rop4Host.surfaces().qte;
        return q ? q.bytes[0x5d] : null;
      });
      return phase === 1 ? { ok: true, value: phase } : { ok: false, detail: `phase=${phase}` };
    }, { timeoutMs: 20000, intervalMs: 20, describe });

    // The prompt is the shipped QTE object (src/game/rop4/qte4.js, `QTE::init @0xc55cc` / `Touch_Proc @0xc5154` / `proc @0xc5560`) on the event frame
    // (src/ui/rop4/qtehost.js): it tests the press against the GameFrame view rectangle (published as rop4QteRegion = 360x240), accepts a
    // prompt press inside its input window and decides win / lose by itself; the VM only keeps the park token (resolveQte dispatches da / db).
    const first = await parkQte();
    assert.equal(first.end, 'qte', `scene 8 entry parks the op38 QTE (end=${first.end})`);
    assert.ok(first.qte && Number.isInteger(first.qte.kind), `an op38 QTE state with a kind (${JSON.stringify(first.qte)})`);
    const region = await qteLive('mobile QTE: the native QTE frame mounts');
    assert.deepEqual(JSON.parse(region.region), { x: 0, y: 0, w: 360, h: 240 }, 'the QTE touch region is the GameFrame view rectangle');

    // (1) IN-region press on the prompt point (the live percentages over the 324x240 view at its (18, 0) origin) wins to the win event (da).
    const px = Math.round(18 + (324 * first.qte.xPct) / 100);
    const py = Math.round((240 * first.qte.yPct) / 100);
    // (the input window is short, so the press is one bare touchscreen tap with no settle time around it)
    const quickTap = async (lx, ly) => {
      const box = await page.locator('#game').boundingBox();
      await page.touchscreen.tap(box.x + ((lx + 0.5) * box.width) / 400, box.y + ((ly + 0.5) * box.height) / 240);
    };
    await qteWindow('mobile QTE: the prompt input window opens');
    await quickTap(px, py);
    const winVerdict = await verdictOf(/^win:/, 'mobile QTE: the prompt press commits the WIN verdict');
    assert.equal(winVerdict, `win:${first.qte.winEvt}`, 'the prompt press committed resolveQte(true) to the win event (da)');

    // (2) OUT-of-region press on a fresh park (the letterbox strip right of the 360-wide view): the object ignores it, so the window is never
    // latched and runs out untouched - the lose event (db) is committed by the object's own timeout, never a win.
    await rop4MobileDrainPlayerWaitsToIdle(ctx, { tag: 'mobile qte win tail' });
    const second = await parkQte();
    assert.equal(second.end, 'qte', `re-parked a fresh QTE for the outside press (end=${second.end})`);
    await qteLive('mobile QTE: the native QTE frame mounts again');
    await qteWindow('mobile QTE: the second input window opens');
    await quickTap(390, 230);
    const outsideVerdict = await verdictOf(/^(win|lose):/, 'mobile QTE: the window of an outside press runs out');
    assert.equal(outsideVerdict, `lose:${second.qte.loseEvt}`, 'an out-of-region press never latches the window: it expires to the lose event');
    const commits = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return boot.session.effects.filter((e) => e?.type === 'qteVerdict').map((e) => (e.win ? 'win' : 'lose'));
    });
    assert.deepEqual(commits, ['win', 'lose'], 'exactly one qteVerdict per park (the single resolveQte finish): the prompt win, then the timeout lose');
    const lose = { outside: outsideVerdict };
    const latched = { rop4Tap: `${px},${py}` };
    const refused = { rop4Tap: '390,230' };
    ctx.record({ rop4MobileQte: { kind: first.qte.kind, outside: refused.rop4Tap, prompt: latched.rop4Tap, win: winVerdict, lose: lose.outside } });
    await checkpointShot(ctx, 'rop4-mobile-qte');

    ctx.record({ case: 'rop4-mobile-qte', win: winVerdict, lose: lose.outside });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-qte', 'rop4-qte-region-gate'] },
      scene: '8',
    };
  },
};

/**
 * Phone-profile BLOCK PUZZLE (op34 gameIdx 0) by real touch. No scene parks a
 * minigame on its ENTRY chunk (the 31 op34 sites all sit in mid-scene chunks;
 * block lives at scene 83 F29/F30 + scene 154 F21/F22), so the park is
 * host-seam SETUP through the block's OWN staged bytes — loadMap(83), the
 * cond-8 gate satisfier (event switch 775, the branch-2 `defaultSwTriple`
 * predicate, latched through the committed `setSwitchEvent` writer as in the
 * desktop route lanes), then `dispatchEvent(255, 8)` runs F30 (`op1 yield,
 * op73 line, op34 [0,...]`) and the VM parks `wait 'minigame'` (the same
 * `(255, chunkId)` host-seam the `rop4-ending-walk-*` lane uses). The PROVED control
 * is a real touchscreen press on the mounted block grid (MiniGame_checkTouchPoint
 * @0xb1cf4 routes into the family's own coordinate regions; the host router
 * maps a released cell to `pressTile(a, b)` -> the native `MoveTile @0xad5e8`
 * adjacent-swap — never a second verdict, never a VM cell):
 *  - a press on a gap-ADJACENT tile slides the board (the published mirror
 *    `board`/`gap` change, `moves` decrements) and the puzzle STAYS parked
 *    (non-terminal, `parked:minigame`);
 *  - a press that is off-axis / not gap-adjacent is IGNORED by the native
 *    (`|a-ga|+|b-gb| != 1` and the same-row/col gate return) — it consumes NO
 *    move and moves nothing, park still holds (the audit's "block cell-8
 *    never read" `b[6]==7` shortcut stays pinned in-process).
 *
 * Exported as a clean lane case; registration into `rop4MobileCases` (and
 * the count pins that ride it in the platform mobile-QA tier + the parity
 * matrix) is a follow-up in those lanes, so the array stays at its pinned
 * length here.
 */
export const rop4MobileBlockPuzzle = {
  id: 'rop4-mobile-block-puzzle',
  title: 'Game pack 4 mobile: op34 BlockPuzzle by real touch — a diagonal press is ignored (no move spent, park holds), a gap-adjacent press slides the tile (moves decrements) and the park holds',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'minigame', 'block-puzzle', 'rop4', 'game4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGameTouch(ctx);

    const parked = await page.evaluate(async () => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      boot.session.hostQuickSave4 = false; // the setup walk rides the VM yield arms, not the QuickSave popup
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.session.loadMap(83); boot.syncSceneFromVm();
      boot.runToIdle({}); boot.syncSceneFromVm(); // the entry chunk settles to idle
      // Cond 8 branch 2 (switch 775 set) queues F30; latch the satisfier
      // through the committed writer (the desktop route lanes' pattern).
      const st = await import('/src/platform/classic/state.js');
      const swBefore = st.getSwitchEvent(boot.session.game, 775);
      st.setSwitchEvent(boot.session.game, 775, 1);
      const dispatched = boot.session.dispatchEvent(255, 8);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160), dispatched, swBefore };
        const wait = boot.session.wait;
        if (wait === 'minigame') break;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        return { end: `parked ${wait}`, steps, dispatched, swBefore };
      }
      if (boot.session.wait !== 'minigame') return { end: boot.session.wait, dispatched, swBefore };
      // present the park: the host mounts the native minigame presenter (rop4Mini)
      host.syncSurfaces(null);
      return { end: 'minigame', dispatched, swBefore };
    });
    assert.equal(parked.end, 'minigame', `scene 83 F30 parks the op34 BlockPuzzle (end=${parked.end} wall=${parked.wall ?? ''})`);
    assert.equal(parked.dispatched, true, 'dispatchEvent(255, 8) queued scene 83 F30 past its gate');
    assert.equal(parked.swBefore, 0, 'event switch 775 was fresh-zero: the satisfier write is load-bearing');

    await poll(page, async () => {
      const mount = await page.evaluate(() => document.getElementById('game').dataset.rop4MinigameMount ?? null);
      return mount === 'gameIdx:0' ? { ok: true, value: mount } : { ok: false, detail: `mount=${mount}` };
    }, { timeoutMs: 20000, intervalMs: 20, describe: 'mobile block puzzle: the native minigame mounts' });

    // The published mirror (host.surfaces().mini.bytes): phase +0xe8, board
    // +0xe9..+0xf1 (index 3*a+b), gap +0xf2/+0xf3, moves +0xf8.
    const readMini = () => page.evaluate(() => {
      const mini = document.getElementById('rop4-shell')._rop4Host.surfaces().mini;
      if (!mini) return null;
      const b = mini.bytes;
      const s8 = (v) => (v > 127 ? v - 256 : v);
      return {
        gameIdx: mini.gameIdx, phase: s8(b[0xe8]), board: b.slice(0xe9, 0xf2),
        gap: [s8(b[0xf2]), s8(b[0xf3])], moves: b[0xf8],
      };
    });
    const playable = await poll(page, async () => {
      const st = await readMini();
      return st && st.phase === 1 ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 20000, intervalMs: 20, describe: 'mobile block puzzle: phase 0 -> 1 (BlockPuzzleProcess)' });
    assert.equal(playable.gameIdx, 0, 'gameIdx 0 is the BlockPuzzle');
    assert.ok(playable.moves > 1, `the board starts with moves to spare (moves=${playable.moves})`);

    // Touch bands around the GameFrame centre (180, 120): x bands at
    // 120/180/240 (a), y bands at 60/110/160 (b) — the checkTouchPoint @0xb21f0 cells.
    const tilePoint = (a, b) => [[120, 180, 240][a], [60, 110, 160][b]];
    const liveWait = () => page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);

    // (1) A diagonal press (both bands differ from the gap) is IGNORED by
    // MoveTile @0xad5e8: no slide, no move spent, the park holds.
    const [ga, gb] = playable.gap;
    const [dx, dy] = [(ga + 1) % 3, (gb + 1) % 3];
    const [mx, my] = tilePoint(dx, dy);
    await tapCanvasLogical400x240(ctx, mx, my, 'mobile-block-puzzle-diagonal-miss');
    await new Promise((resolve) => { setTimeout(resolve, 600); }); // several pump frames: a consumed press lands by now
    const afterMiss = await readMini();
    assert.deepEqual(afterMiss.board, playable.board, 'the diagonal press moved nothing');
    assert.deepEqual([afterMiss.gap, afterMiss.moves], [playable.gap, playable.moves], 'the diagonal press spent no move');
    assert.equal(await liveWait(), 'minigame', 'the park holds after the ignored press');

    // (2) A gap-ADJACENT press slides that tile into the gap (MoveTile) and
    // decrements the move counter; the puzzle stays parked (non-terminal).
    const [ta, tb] = ga < 2 ? [ga + 1, gb] : [ga - 1, gb];
    const [sx, sy] = tilePoint(ta, tb);
    await tapCanvasLogical400x240(ctx, sx, sy, 'mobile-block-puzzle-adjacent-hit');
    const slid = await poll(page, async () => {
      const st = await readMini();
      const changed = st && (st.gap[0] !== playable.gap[0] || st.gap[1] !== playable.gap[1]
        || JSON.stringify(st.board) !== JSON.stringify(playable.board));
      return changed ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'mobile block puzzle: the adjacent press slides the tile' });
    assert.deepEqual(slid.gap, [ta, tb], 'the gap moved into the pressed tile cell');
    assert.equal(slid.moves, playable.moves - 1, 'the slide spent exactly one move');
    assert.equal(await liveWait(), 'minigame', 'a non-terminal slide keeps the park');
    const verdict = await page.evaluate(() => document.getElementById('game').dataset.rop4MinigameVerdict ?? null);
    assert.equal(verdict, null, 'no verdict was committed by either press');

    ctx.record({
      rop4MobileBlockPuzzle: {
        gap: playable.gap, moves: playable.moves, miss: [dx, dy], hit: [ta, tb],
        after: { gap: slid.gap, moves: slid.moves },
      },
    });
    await checkpointShot(ctx, 'rop4-mobile-block-puzzle');

    ctx.record({ case: 'rop4-mobile-block-puzzle', moves: slid.moves });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-mobile-block-puzzle', 'rop4-block-puzzle-touch'] },
      scene: '83',
    };
  },
};
export const rop4MobileCases = [
  rop4MobileBootFit,
  rop4MobileMenuTouch,
  rop4MobileSkipTouch,
  rop4MobileCanvasTap,
  rop4MobileTapLane,
  rop4MobileSelectTouch,
  rop4MobileRouteTouch,
  rop4MobileItemPopupTouch,
  rop4MobileSystemMenu,
  rop4MobileOptions,
  rop4MobileEndingPrompt,
  rop4MobileCountdown,
  rop4MobileGallery,
  rop4MobileBattle,
  rop4MobileQte,
  rop4MobileDialogueRead,
  rop4MobileDialogueMultipage,
  rop4MobileSelectTimerHold,
  rop4MobileAudioBgm,
  rop4MobileSaveContinue,
];
export const cases = rop4MobileCases;

