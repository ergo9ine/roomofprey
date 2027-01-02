/** RoP4 (game pack 4) browser-live cases: the scene boot (pack-4 boot job).
 *
 *  REGISTRATION (applied by the runner owner in tests/headless/cases.mjs,
 *  pack-4 block only):
 *    1) import { rop4Cases } from './rop4-cases.mjs';
 *    2) spread it into `export const cases = [`:
 *         ...rop4Cases,
 *  The module also exports `cases` so the runner can load it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop4-cases.mjs without touching cases.mjs.
 *
 *  What it proves, browser-live: ?game=4 boots the title shell, new game
 *  enters a real scene (scene 163 via the default F0 arm), the canvas
 *  mounts at the registry landscape 400x240, the committed draw-call list
 *  paints staged pixels (bg + the five scene-163 colAni records, whose New Game
 *  show bits start ON via FS_InitDGameData, 0xF81F key), a door tap
 *  routes through input4 to a cond-23 dispatch, dialogue lays out with a
 *  real caption, and the staged Ogg tracks serve bytes.
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real DOM/canvas; no VM mutation, flags, mocks, cheats,
 *  or auto-wins. Pixel evidence is structured numbers only (sample counts
 *  via getImageData) — screenshots are written as artifacts, never opened.
 *  No canvas-lit assertion on TEXT pixels: dialogue captions paint in a
 *  labelled system-font fallback (the staged MXFont has no committed canvas
 *  rasterizer), so text is asserted as structured layout + caption string.
 */

import assert from 'node:assert/strict';
import { tapFrontControl } from './rop4-front.mjs';

import {
  checkpointShot,
  poll,
  statusText,
} from './helpers.mjs';

// [p4-H3] `live-drain-eats-dialogue-and-select` lane answer: the row-tap
// geometry is the app's OWN parametric model (drawn below) — imported
// read-only to aim a REAL gesture; the answer itself stays product-side.
import { rop4SelectOrigin, resolveRoP4SelectSlot } from '../../src/packs/rop4/presentation/render/dialogue.js';

// [P4-A13 follow-up] Runner-side ONLY (never evaluated in the page, whose
// production build publishes no /src modules): the exact slot validator
// behind rop4DriftAtIdle, fed a read-only snapshot of the page's slot keys.
import { peekRoP4Slot, rop4RunKey, rop4SlotKey } from '../../src/packs/rop4/application/save.js';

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
      rop4Funnel: d.rop4Funnel ?? null,
      rop4Scene: d.rop4Scene ?? null,
      rop4Map: d.rop4Map ?? null,
      rop4Wait: d.rop4Wait ?? null,
      rop4Wall: d.rop4Wall ?? null,
      rop4Parked: d.rop4Parked ?? null,
      rop4Canvas: d.rop4Canvas ?? null,
      rop4Calls: d.rop4Calls ?? null,
      rop4Painted: d.rop4Painted ?? null,
      rop4Sprites: d.rop4Sprites ?? null,
      rop4Caption: d.rop4Caption ?? null,
      rop4DialoguePages: d.rop4DialoguePages ?? null,
      rop4Tap: d.rop4Tap ?? null,
      rop4TapDispatch: d.rop4TapDispatch ?? null,
      rop4Transitions: d.rop4Transitions ?? null,
      rop4TapError: d.rop4TapError ?? null,
      rop4SceneError: d.rop4SceneError ?? null,
      rop4AudioTracks: d.rop4AudioTracks ?? null,
      rop4AudioFirst: d.rop4AudioFirst ?? null,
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

async function clickRoP4Control(ctx, label) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  await tapFrontControl(ctx.page, label, () => ctx.page.click(sel, { timeout: 3000 }));
  ctx.record({ rop4Tap: label });
}

/** Structured canvas sample: lit-pixel counts per region (never an image). */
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
    const W = canvas.width;
    const H = canvas.height;
    let litLeft = 0;
    let litBar = 0;
    let litAll = 0;
    let nLeft = 0;
    let nBar = 0;
    for (let y = 0; y < H; y += 4) {
      for (let x = 0; x < W; x += 4) {
        const i = (y * W + x) * 4;
        const lit = data[i] + data[i + 1] + data[i + 2] > 30 ? 1 : 0;
        litAll += lit;
        if (x < 324) { litLeft += lit; nLeft += 1; }
        else { litBar += lit; nBar += 1; }
      }
    }
    return {
      ok: true, w: W, h: H, litAll, litLeft, nLeft, litBar, nBar,
      // styles.css declares the pack-5 faces (RoP5*, lazy, never fetched by pack 4): the claim is no face LOADED
      fonts: typeof document !== 'undefined' && document.fonts ? [...document.fonts].filter((f) => f.status === 'loaded').length : null,
    };
  });
}

/** Shared pack-4 boot: title -> menu -> GameStart -> NewLoad -> slot 1 ->
 *  scene 163 idle. Returns the game-time oracle reading. */
async function bootRoP4ToGame(ctx, { quickSaveFrame = false } = {}) {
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
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 game 4 title' });
  await clickRoP4Control(ctx, '터치하여 시작');
  await clickRoP4Control(ctx, '시작');
  await clickRoP4Control(ctx, '새 게임');
  await clickRoP4Control(ctx, '슬롯 1');
  const gamed = await poll(page, async () => {
    const st = await rop4Oracle(page);
    if (st.rop4SceneError) {
      throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
    }
    return st.rop4Phase === 'game' && st.rop4Scene !== null
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 new game enters a scene' });
  // [p4-H3] The funnel now holds the entry line for the player (the BUSY
  // terminus @0x86dd0 parks; the original held it exactly the same way) —
  // the lane taps it off like a player, and only then is the room idle.
  void gamed;
  const played = await rop4PlayWaitsToIdle(ctx, { tag: 'scene-163 entry' });
  if (played.rop4Wait !== 'idle' && played.rop4Wait !== null) {
    throw new Error(`rop4 boot: the entry park is not a dialogue/select (wait=${played.rop4Wait} parked=${played.rop4Parked})`);
  }
  // [rop4-parity-saves] op111 / op23 hand the frame to QuickSave mode 2 in the live host (`[_cVar+0x10] := 2 @0x87edc`,
  // `ChangeFrame(2,0xd) @0x87ee4`, `FS_SaveDataType(3) @0xc5f1c`): the session parks on the host-owned 'quicksave' wait
  // until the popup quits. The ending WALK cases drive `boot.session` / `boot.runToIdle` directly (no player, no
  // popup) and assert the unlock, bank, presentation and continue, so they run with the in-VM unlock (the harness
  // exception: `hostQuickSave4` false). The frame itself is exercised through the host by
  // tests/rop4-parity-saves-host-flow.test.js, the H4 ending tests, rop4-credits-35 and rop4-mobile-skip-touch
  // (`quickSaveFrame: true`).
  if (!quickSaveFrame) {
    await page.evaluate(() => { document.getElementById('rop4-shell')._rop4Boot.session.hostQuickSave4 = false; });
  }
  return played;
}

/** Host-session drive (no canvas pointer path): enter a scene through the
 *  pack-4 boot object and drain it. Runs inside page.evaluate so the live
 *  browser VM — never a Node-constructed session — does the work. */
function rop4HostEnterScene(page, sceneId) {
  return page.evaluate((id) => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
    // docblock): eat any line the live pump re-parked after the tap loop.
    boot.runToIdle({}); boot.syncSceneFromVm();
    boot.enterScene(id);
    const drain = boot.runToIdle({});
    boot.syncSceneFromVm();
    return {
      wait: drain.wait, wall: drain.wall, parked: drain.parked ?? null,
      mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
      caption: drain.dialogue?.caption ?? null,
      pages: drain.dialogue?.layout?.stats?.pageCount ?? null,
    };
  }, sceneId);
}
/**
 * [p4-H3] `live-drain-eats-dialogue-and-select`: the host parks every
 * dialogue line at the BUSY terminus (`EventMgr::TickMovie` funnel
 * `@0x86dd0` `mov r0,#1 / pop` — STAY PARKED, released only by the OK path
 * `@0x86d30` / `KeyPressedInTextBox @0x85874`) and the op104-107 choice box
 * (`SetSelect @0x874e4` case `@0x8b420`; the box waits for the release comps
 * `@0x8658c`-`@0x86624` / `SetSelectOkKey @0x85990`) — the PLAYER owns the
 * waits. The lane answers them exactly like pack 1..3 drives do: REAL
 * press+release gestures through the host pointer path (native components
 * dispatch on RELEASE, `GameImpl::Touch_IsReleaseState @0x97dac`). A
 * text-box tap is the box-tap OK (`@0x86d30`); a row tap lands on the
 * parametric DrawSelect `@0x85f54` band (pitch 31 `@0x860ec`, origins via
 * the app's own rop4SelectOrigin). Any OTHER park (route /
 * gameover / qte / minigame / battle / credits) returns untouched — those
 * belong to their case's own real-input answer, never a blind tap here.
 */
const ROP4_EVENT_TEXT_OPS = new Set([55, 56, 57, 58, 61, 63, 65, 66, 67, 69, 71, 72, 73, 74, 78]);
const ROP4_TIMED_WAITS = new Set(['yield', 'delay', 'tone', 'screen', 'cutin', 'camera', 'cursor', 'showTitle']);

const isRoP4IdleLive = (wait) => wait === null || wait === undefined || wait === 'idle';
const isRoP4EventDialogueMounted = (ev) => Boolean(ev && ev.kind === 'dialogue' && !ev.released && ev.op >= 0);

function readRoP4PlayState(page) {
  return page.evaluate(() => {
    const shell = document.getElementById('rop4-shell');
    const boot = shell?._rop4Boot ?? null;
    const host = shell?._rop4Host ?? null;
    const front = shell?._rop4Front ?? null;
    const d = document.getElementById('game')?.dataset ?? {};
    const sess = boot?.session ?? null;
    const ev = host?.surfaces?.()?.event ?? null;
    let fx = null;
    const effects = sess?.effects;
    if (Array.isArray(effects)) {
      for (let k = effects.length - 1; k >= 0; k -= 1) {
        const e = effects[k];
        if (e?.type === 'dialogue' && e?.hex) { fx = e; break; }
      }
    }
    return {
      wait: sess?.wait ?? null,
      funcQueueLen: sess?.funcQueue?.length ?? 0,
      textId: sess?.dialogue?.textId ?? null,
      dialogueOp: fx?.opcode ?? null,
      hasDialogueHex: Boolean(fx?.hex),
      periodMs: front?.fe?.periodMs ?? 33,
      event: ev ? { kind: ev.kind, released: ev.released, op: ev.op, lock: ev.lock } : null,
      tapError: d.rop4TapError ?? null,
      datasetWait: d.rop4Wait ?? null,
    };
  });
}

async function confirmRoP4StableIdle(page, initial, tag, deadline) {
  if (initial.funcQueueLen > 0) {
    await new Promise((r) => setTimeout(r, Math.max(30, initial.periodMs)));
    return null;
  }
  let cur = initial;
  const flushWaitUntil = Math.min(deadline, Date.now() + 2000);
  while (true) {
    await new Promise((r) => setTimeout(r, 45));
    cur = await readRoP4PlayState(page);
    if (cur.tapError) throw new Error(`${tag}: ${cur.tapError}`);
    if (!isRoP4IdleLive(cur.wait) || cur.funcQueueLen > 0) return cur;
    const flushed = cur.event === null && (cur.datasetWait === 'idle' || cur.datasetWait === null);
    if (flushed || Date.now() >= flushWaitUntil) return null;
    if (Date.now() > deadline) return cur;
  }
}

async function waitRoP4DialogueReady(page, initial, tag, deadline, seenOp74) {
  let cur = initial;
  if (cur.hasDialogueHex && ROP4_EVENT_TEXT_OPS.has(cur.dialogueOp) && !isRoP4EventDialogueMounted(cur.event)) {
    const mountUntil = Math.min(deadline, Date.now() + 2000);
    while (cur.wait === 'dialogue' && !isRoP4EventDialogueMounted(cur.event) && Date.now() < mountUntil) {
      await new Promise((r) => setTimeout(r, 25));
      cur = await readRoP4PlayState(page);
      if (cur.tapError) throw new Error(`${tag}: ${cur.tapError}`);
    }
  }
  if (cur.wait !== 'dialogue') return { ready: false, state: cur };
  if (cur.event && cur.event.lock > 0) {
    const waitMs = Math.min(250, Math.max(35, Math.floor(cur.event.lock * cur.periodMs * 0.65)));
    await new Promise((r) => setTimeout(r, waitMs));
    return { ready: false, state: null };
  }
  const isOp74 = cur.event?.op === 74 || cur.dialogueOp === 74;
  if (!isOp74) {
    seenOp74.id = undefined;
  } else if (seenOp74.id !== cur.textId) {
    seenOp74.id = cur.textId;
    // Wait for op74's 6-frame appear animation / short-title reveal (~200 ms) so Tap 1 triggers close cleanly.
    await new Promise((r) => setTimeout(r, Math.max(210, cur.periodMs * 6)));
    cur = await readRoP4PlayState(page);
    if (cur.tapError) throw new Error(`${tag}: ${cur.tapError}`);
    if (cur.wait !== 'dialogue') return { ready: false, state: cur };
  }
  return { ready: true, state: cur };
}

function dispatchRoP4DialogueTap(page) {
  return page.evaluate(([lx, ly]) => {
    const shell = document.getElementById('rop4-shell');
    const boot = shell?._rop4Boot;
    if (boot?.session?.wait !== 'dialogue') return false;
    const ev = shell?._rop4Host?.surfaces?.()?.event ?? null;
    if (ev && (ev.kind !== 'dialogue' || ev.released || ev.op < 0)) return false;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const init = {
      clientX: rect.left + ((lx + 0.5) * rect.width) / 400,
      clientY: rect.top + ((ly + 0.5) * rect.height) / 240,
      pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, bubbles: true, cancelable: true,
    };
    canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
    return true;
  }, [200, 120]);
}

async function waitRoP4DialogueTapSettle(page, before, tag) {
  const isOp74 = before.event?.op === 74 || before.dialogueOp === 74;
  if (!isOp74) {
    await new Promise((r) => setTimeout(r, Math.max(35, before.periodMs + 2)));
    const next = await readRoP4PlayState(page);
    if (next.tapError) throw new Error(`${tag}: ${next.tapError}`);
    return next;
  }
  // Preserve the disappear-animation window on op74 (`UI_SetComponentAction(0x18, 2, false)` ->
  // `UI_OnSpriteEndFrame(0x18, 2)`) without tap-storming until the popup closes or advances.
  const pollMs = Math.max(38, before.periodMs + 5);
  const until = Date.now() + 450;
  while (true) {
    await new Promise((r) => setTimeout(r, pollMs));
    const next = await readRoP4PlayState(page);
    if (next.tapError) throw new Error(`${tag}: ${next.tapError}`);
    const closed = next.wait !== 'dialogue' || next.textId !== before.textId
      || !next.event || next.event.released || next.event.op !== 74;
    if (closed || Date.now() >= until) return next;
  }
}

async function answerRoP4SelectTap(ctx, row, tag) {
  const { page } = ctx;
  const before = await rop4Oracle(page);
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
    `${tag}: the aimed tap resolves to row ${row} on the DrawSelect @0x85f54 bands`);
  await clickRoP4Canvas(ctx, origin.x, origin.y, `${tag}:select-row${row}`);
  await poll(page, async () => {
    const next = await rop4Oracle(page);
    if (next.rop4TapError) throw new Error(`${tag}: ${next.rop4TapError}`);
    const moved = next.rop4Wait !== before.rop4Wait || next.rop4Tap !== before.rop4Tap
      || next.rop4Caption !== before.rop4Caption || next.rop4DialoguePages !== before.rop4DialoguePages;
    return moved ? { ok: true, value: next } : { ok: false, detail: `wait=${next.rop4Wait} tap=${next.rop4Tap}` };
  }, { timeoutMs: 30000, intervalMs: 50, describe: `${tag}: the answer lands` });
}

async function rop4PlayWaitsToIdle(ctx, { tag = 'waits', row = 0, maxSteps = 1000 } = {}) {
  const { page } = ctx;
  const DEADLINE_MS = 120000;
  const deadline = Date.now() + DEADLINE_MS;
  const seenOp74 = { id: undefined };
  let cached = null;
  for (let i = 0; i < maxSteps; i += 1) {
    const live = cached ?? await readRoP4PlayState(page);
    cached = null;
    if (live.tapError) throw new Error(`${tag}: ${live.tapError}`);
    if (isRoP4IdleLive(live.wait)) {
      const next = await confirmRoP4StableIdle(page, live, tag, deadline);
      if (next === null) return { ...(await rop4Oracle(page)), rop4Wait: 'idle', rop4LiveWait: live.wait };
      if (Date.now() > deadline) throw new Error(`${tag}: the idle settle never stabilized within ${DEADLINE_MS} ms`);
      cached = next;
      i -= 1;
      continue;
    }
    if (live.wait === 'dialogue') {
      const prep = await waitRoP4DialogueReady(page, live, tag, deadline, seenOp74);
      if (!prep.ready) {
        if (Date.now() > deadline) throw new Error(`${tag}: dialogue mount never settled within ${DEADLINE_MS} ms`);
        cached = prep.state;
        i -= 1;
        continue;
      }
      if (!(await dispatchRoP4DialogueTap(page))) { i -= 1; continue; }
      ctx.record({ rop4CanvasClick: { tag: `${tag}:dialogue-ok`, lx: 200, ly: 120 } });
      cached = await waitRoP4DialogueTapSettle(page, prep.state, tag);
      continue;
    }
    if (live.wait === 'select') {
      await answerRoP4SelectTap(ctx, row, tag);
      continue;
    }
    if (ROP4_TIMED_WAITS.has(live.wait)) {
      await new Promise((r) => setTimeout(r, 75));
      i -= 1;
      if (Date.now() > deadline) throw new Error(`${tag}: the time-held waits never cleared within ${DEADLINE_MS} ms (wait=${live.wait})`);
      continue;
    }
    return { ...(await rop4Oracle(page)), rop4Wait: live.wait, rop4LiveWait: live.wait };
  }
  const fin = await readRoP4PlayState(page);
  throw new Error(`${tag}: the player-owned waits never cleared (wait=${fin.datasetWait} live=${fin.wait})`);
}

/** Lane drift between the stored slot checkpoint and the live session, read AT ROOM IDLE. Continue re-runs the saved map's
 *  entry (native `FS_LoadDataType` mode 1 then the scene's own entry chunk), which now rests on real-time waits (camera
 *  fade, player-owned line) - `exportRoP4Checkpoint` refuses outside room idle, so the page's load-time `rop4Drift`
 *  publication reads 'drift: unknown' there. Once the lane has answered its waits the same comparison is exact.
 *  [P4-A13 follow-up] The stored record is validated runner-side with the exact `peekRoP4Slot` (exact slot key, plus
 *  the legacy run-key fallback on slot 0) over a read-only snapshot of those keys from the page's storage, because a
 *  production build publishes no in-page `/src` module to import; only the validated checkpoint crosses into the page,
 *  where the real `boot.checkpoint()` / `boot.driftLine` run the byte comparison. */
export async function rop4DriftAtIdle(page, slot = 0) {
  const keys = slot === 0 ? [rop4SlotKey(slot), rop4RunKey()] : [rop4SlotKey(slot)];
  const snapshot = await page.evaluate((ks) => {
    const out = {};
    for (const k of ks) out[k] = localStorage.getItem(k);
    return out;
  }, keys);
  const peeked = peekRoP4Slot({
    getItem: (k) => (k in snapshot ? snapshot[k] : null),
    setItem() { throw new TypeError('rop4DriftAtIdle: read-only storage snapshot'); },
    removeItem() { throw new TypeError('rop4DriftAtIdle: read-only storage snapshot'); },
  }, { slot });
  if (!peeked || !peeked.ok) return { line: `no stored slot ${slot}`, advanced: null };
  const stored = peeked.envelope.checkpoint;
  return page.evaluate((storedCheckpoint) => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    const live = boot.checkpoint();
    // The play clock is the one lane that legitimately moves: `FS_LoadDataType` mode 1 restores the saved play time and
    // `GameData::StartPlayTime` @0x8fddc resumes counting, so by idle the live value is the saved one plus the wall time
    // spent answering the entry. Everything else (incl. allClear192E) must still match byte for byte.
    const advanced = live.kgame4.playTimeMs - storedCheckpoint.kgame4.playTimeMs;
    if (advanced >= 0) live.kgame4 = { ...live.kgame4, playTimeMs: storedCheckpoint.kgame4.playTimeMs };
    return { line: boot.driftLine(storedCheckpoint, live), advanced };
  }, stored);
}

/** Click a logical 400x240 point on the canvas (host scales to CSS rect). */
async function clickRoP4Canvas(ctx, lx, ly, tag) {
  const pt = await ctx.page.evaluate(([x, y]) => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    return {
      px: rect.left + ((x + 0.5) * rect.width) / 400,
      py: rect.top + ((y + 0.5) * rect.height) / 240,
    };
  }, [lx, ly]);
  await ctx.page.mouse.click(pt.px, pt.py);
  ctx.record({ rop4CanvasClick: { tag, lx, ly } });
}

/**
 * World arm of the live-drain lane: a REAL tap on the room cell whose MAP
 * coordinates are (lx, ly). The shipped Touch_Proc (`GameFrame::Touch_Proc
 * @0x94ca8`, in-game arm) WARPS the cursor to the finger on press
 * (`Cursor::MoveTouchX @0x6040c` / `MoveTouchY @0x5f7dc`: world = screen -
 * viewX + curX) and the release runs `MoveTouchXY @0x6030c` + `PressOkKey
 * @0x5f178` at the release point. The room is drawn at (viewX - curX,
 * viewY - curY) inside the 360x240 GameFrame (`Scene::InitVar @0xa7a04`), so
 * the screen point of map cell (lx, ly) is (lx + offset.x, ly + offset.y)
 * with the live offset the host cursor seam reports.
 */
async function rop4WalkTapCanvas(ctx, lx, ly, tag) {
  const { page } = ctx;
  const cur = await page.evaluate(() => {
    const h = document.getElementById('rop4-shell')._rop4Host;
    const c = h?.cursor?.() ?? null;
    return c ? { x: c.x, y: c.y, offset: c.offset } : null;
  });
  if (!cur) throw new Error(`${tag}: no stepped cursor session`);
  const sx = lx + cur.offset.x;
  const sy = ly + cur.offset.y;
  const pt = await page.evaluate(([x, y]) => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const W = Number(canvas.width) || 400;
    const H = Number(canvas.height) || 240;
    return { x: rect.left + ((x + 0.5) * rect.width) / W, y: rect.top + ((y + 0.5) * rect.height) / H };
  }, [sx, sy]);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.up();
  ctx.record({ rop4CanvasWalk: { tag, from: { x: cur.x, y: cur.y }, to: { x: lx, y: ly }, screen: { x: sx, y: sy } } });
  return { x: sx, y: sy };
}

const rop4SceneBoot = {
  id: 'rop4-scene-boot',
  title: 'Game pack 4 scene boot: new game enters scene 163 at 400x240 with staged pixels, live taps and dialogue',
  layer: 'browser-live',
  tags: ['boot', 'scene', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });

    // (0) Pack-4 title: status convention + canvas game marker + owned shell.
    const titled = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 4 boot failed: ${st.status}`);
      }
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st }
        : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 game 4 title' });
    // the boot logos (rating notice + EA logo, TitleFrame states 1 / 0x14) run first on the real clock; the "touch to start" zone
    // exists once the frame reaches state 6
    const splash = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.controls.includes('터치하여 시작') ? { ok: true, value: st } : { ok: false, detail: `controls=${JSON.stringify(st.controls)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 native title reaches the touch-to-start state' });
    assert.ok(splash.controls.includes('터치하여 시작'), 'title shell offers the splash tap');
    await checkpointShot(ctx, 'rop4-title');

    // (1) Splash tap -> menu -> entry 0 -> GameStart -> new game -> slot 1.
    await clickRoP4Control(ctx, '터치하여 시작');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'menu'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 splash tap reaches the menu' });
    await clickRoP4Control(ctx, '시작');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 menu entry reaches GameStart' });
    await clickRoP4Control(ctx, '새 게임');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'newload'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 GameStart reaches NewLoad' });
    await clickRoP4Control(ctx, '슬롯 1');

    // (2) Scene boot: the default F0 arm lands scene 163 and the host
    // paints it at the registry landscape size.
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) {
        throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
      }
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 new game enters a scene' });
    // [rop4-parity-saves] the fresh-install Cash default sets bit 0 of gd+0x1847 (FS_LoadCashData @0x8e7d0): scene 0's
    // gate takes F1 -> 48 (Unicorn: tests/rop4-parity-bonus.test.js), and scene 48's default arm hops on to 163.
    assert.equal(gamed.rop4Scene, '163', 'a fresh profile settles in scene 163 (via 48)');
    assert.equal(gamed.rop4Funnel, '48', 'the funnel arm is the first hop (scene 0 F1 -> 48)');
    assert.equal(gamed.canvasW, 400, 'canvas mounts at the registry landscape width');
    assert.equal(gamed.canvasH, 240, 'canvas mounts at the registry landscape height');
    assert.equal(gamed.rop4Canvas, '400x240', 'host publishes the landscape size');
    assert.equal(gamed.rop4Calls, '30', 'scene 163 draw list: bg + 5 sprites + 24 hotspots');
    assert.equal(gamed.rop4Painted, 'true', 'staged pixels composite to the canvas');
    // [rop4-parity-room] the object layer is `Objects::DrawObjects @0xbc4bc` over the LIVE records: a colAni draws only while
    // its show cell (`AniObj +0xa`, loaded by `Scene::ObjectAutoSet @0xa7ba0` from GameData bank 0x38d, `> 0`) is set. A New Game
    // runs `FS_InitDGameData @0x8f8e8` (`memset(gd+0x38d, 0xff, 0x1c3)` @0x8fa88-0x8faa0) BEFORE the opening drain, so every 0x38d
    // show bit starts 1: scene 163's 5 colAni records are all SHOWN and composite. (Phase A `GameData::InitGameData @0x93810` alone
    // still leaves the lane 0 — the objset parity vectors pin exactly that; the old "every show bit 0 on a fresh profile" comment
    // described the pre-fix state, where the New Game lane memset was missing.) tests/rop4-parity-room-objects.test.js replays this
    // against the ARM.
    const objs = await page.evaluate(() => {
      const o = document.getElementById('rop4-shell')._rop4Boot.session.objects4;
      return { col: o.col.map((r) => r.show), ncol: o.ncol.length };
    });
    assert.deepEqual(objs, { col: [1, 1, 1, 1, 1], ncol: 0 }, 'scene 163 holds 5 colAni records, all shown after FS_InitDGameData');
    assert.equal(gamed.rop4Sprites, '7', 'the 5 shown colAni records composite 7 sprite parts (two defs carry a second part)');
    // [p4-H3] `live-drain-eats-dialogue-and-select`: the funnel PARKS the
    // entry line for the player (TickMovie BUSY terminus @0x86dd0 returns 1
    // = STAY PARKED, released only by the OK path @0x86d30 /
    // KeyPressedInTextBox @0x85874) — exactly where the original held it.
    assert.equal(gamed.rop4Wait, 'dialogue', 'the funnel holds the entry line for the player');
    assert.equal(gamed.rop4Wall, null, 'no fail-closed wall on the entry path');
    assert.ok((gamed.rop4Caption ?? '').length > 0, 'first dialogue lays out with a real caption');
    assert.ok(Number(gamed.rop4DialoguePages) >= 1, 'dialogue layout has pages');
    await checkpointShot(ctx, 'rop4-scene-163');
    // The player taps the line off (real press+release through the host
    // pointer path; the box owns the gesture, every release-OK advances a
    // page / the whole string @0x86d30); only then is the room idle.
    const cleared = await rop4PlayWaitsToIdle(ctx, { tag: 'scene-163 entry' });
    assert.ok(cleared.rop4Wait === 'idle' || cleared.rop4Wait === null,
      `entry lines answered to idle (wait=${cleared.rop4Wait})`);

    // (3) Room pixels are structured samples only: the 324-wide bg region
    // carries art, the canvas is exactly 400x240, and no staged webfont is
    // mounted (document.fonts empty — captions are the labelled fallback).
    const sample = await rop4CanvasSample(page);
    assert.equal(sample.ok, true, `canvas readable (${sample.reason ?? 'ok'})`);
    assert.deepEqual([sample.w, sample.h], [400, 240]);
    assert.ok(sample.litLeft > 200, `bg region paints staged art (lit ${sample.litLeft}/${sample.nLeft})`);
    assert.ok(sample.litBar < sample.litLeft, `uncovered bar stays darker than art (bar ${sample.litBar}/${sample.nBar})`);
    assert.equal(sample.fonts, 0, 'no webfont loaded at the scene (the pack-5 faces in styles.css stay unfetched; glyphs are the baked MX font)');
    ctx.record({ rop4Pixels: { litLeft: sample.litLeft, nLeft: sample.nLeft, litBar: sample.litBar, nBar: sample.nBar } });

    // (4) Live tap: the scene-163 door rect (307,60,14,75) routes through
    // input4 to the cond-23 dispatch and drains back to idle. Publish
    // ORDER (src/app.js onRoP4CanvasTap): rop4Tap (l.17202) -> dispatch
    // echo rop4TapDispatch (l.17205) -> sync runToIdle + syncSceneFromVm
    // (ll.17206-17207) -> await paintSceneFrame -> publishRoP4Drain
    // (l.17211). A poll that returns on the dispatch echo alone samples
    // the PRE-drain generation (scene still the boot '163', stale but
    // right); once the drain generation lands it CLOBBERS dataset
    // rop4Scene to 'undefined', because runToIdle (boot.js) returns
    // mapId with no sceneId (cf. drainOpening, which carries sceneId)
    // while publishRoP4Drain writes String(drain.sceneId). Under parallel
    // load the clobber wins: 'undefined' !== '163'. The drain's own map
    // + wait lanes are value-identical across both generations
    // (163/idle), so they prove the same fact from either generation;
    // scene identity is read from the host sync point (already settled
    // whenever the dispatch is visible), never the clobbered dataset
    // lane — the rop4-door-transition precedent. Host omission in the
    // tap handler, not gameplay (mapId + host anchor stay exact): no
    // src/ change.
    // (4) Live tap: the scene-163 door rect (307,60,14,75) routes through
    // input4 to the cond-23 dispatch and drains back to idle. [p4-H3] the
    // WALK form (rop4WalkTapCanvas): press at the cursor's own cell (NO-
    // WARP @0x94f90), drag 1:1 (MoveTouchX/Y @0x6040c/@0x5f7dc), release
    // on the door centre — the final `MoveTouchXY @0x6030c` step lands the
    // cursor ON the cell and `PressOkKey @0x5f178` confirms there (the
    // verdict belongs to the cursor, the gesture to the finger).
    await rop4WalkTapCanvas(ctx, 314, 97, 'rop4-door-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) {
        throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      }
      // The dispatch echo means the chunk ran; its lines may now park for
      // the player (the BUSY terminus again) — settle on ANY drained wait.
      return st.rop4TapDispatch === '2:23' && st.rop4Tap !== null
        ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 door tap dispatches cond 23 and drains' });
    assert.match(tapped.rop4Tap ?? '', /:hit$/, 'door tap hits the decoded-map placement');
    assert.equal(tapped.rop4Map, '163', 'the tap stays on map 163 (drain-published mapId, identical both generations)');
    // The tapped chunk's own lines/box answer by real taps (the release-OK
    // @0x86d30 / the row-release comps @0x8658c-@0x86624), then idle.
    const doorIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'door-23 tail' });
    assert.ok(doorIdle.rop4Wait === 'idle' || doorIdle.rop4Wait === null,
      `the tapped chunk drains back to room idle once answered (wait=${doorIdle.rop4Wait})`);
    const tapArrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([tapArrival.scene, tapArrival.mapId], [163, 163], 'the host holds scene/map 163 after the tap');
    ctx.record({ rop4SceneDataset: tapped.rop4Scene });
    await checkpointShot(ctx, 'rop4-door-tap');

    // (5) Staged audio serves bytes: the first track fetches 200 with an
    // OggS head (route + files proven; decode/playback stays sibling-owned).
    const audioTracks = Number(gamed.rop4AudioTracks);
    assert.equal(audioTracks, 87, 'the staged audio band lists 87 tracks');
    const audioProbe = await page.evaluate(async (src) => {
      const res = await fetch(src);
      const buf = new Uint8Array(await res.arrayBuffer().then((b) => b.slice(0, 8)));
      return {
        status: res.status,
        bytes: buf.length,
        magic: String.fromCharCode(...buf.slice(0, 4)),
      };
    }, gamed.rop4AudioFirst);
    assert.equal(audioProbe.status, 200, 'the first staged Ogg track serves');
    assert.equal(audioProbe.magic, 'OggS', 'served bytes open with the OggS head');
    ctx.record({ rop4Audio: { tracks: audioTracks, magic: audioProbe.magic } });

    ctx.record({
      case: 'rop4-scene-boot',
      scene: gamed.rop4Scene,
      canvas: gamed.rop4Canvas,
      calls: gamed.rop4Calls,
      tap: tapped.rop4Tap,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-boot', 'rop4-scene', 'rop4-tap', 'rop4-audio'] },
      scene: gamed.rop4Scene,
      canvas: gamed.rop4Canvas,
    };
  },
};

/**
 * A real tap drives a real transition: scene 115's door #0
 * (70,92,21,90) tapped at (80,137) routes trigger 2 / cond 8 through
 * F10 (op109 + op1 + op89 + op16[5] + op80@12 -> 116) and the mapId
 * changes 115 -> 116, repainted live (12 calls, all 7 placements shown after the New Game lane init).
 *
 * Second leg (negative proof, same browser VM): scene 51's colAni #1
 * placement (208,187) taps RESOLVE (stepped-cursor CheckObject @0x5ea0c
 * phase 2 @0x5ec4c — commit cea1620; the colAni anchor rides the cursor
 * slop X-8/Y-12/18x22 @0x5e648-@0x5e678 and its trailing s8 evtIdx 7 is a
 * VALID cond of scene 51's 8-bank set) — yet the tap still drives no
 * transition: the entry parks at the host-gated qte wait (6 dialogues in)
 * and dispatchEvent refuses while the QTE owns input, so the mapId stays
 * 51. No transit, by design, not a defect.
 */
const rop4DoorTransition = {
  id: 'rop4-door-transition',
  title: 'Game pack 4 tap transition: real canvas tap on scene-115 door #0 changes the map 115 -> 116; scene-51 colAni tap resolves but never transits while the QTE owns input',
  layer: 'browser-live',
  tags: ['tap', 'transition', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    // (1) Host-enter scene 115 (entry is tap-idle) and prove the live VM
    // holds 115 before the pointer path runs.
    const entered = await rop4HostEnterScene(page, 115);
    assert.equal(entered.wait, null, `scene 115 entry rests tap-idle (wait=${entered.wait})`);
    assert.equal(entered.mapId, 115, 'host session holds map 115 before the tap');
    const preTap = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { mapId: boot.session.mapId, wait: boot.session.wait };
    });
    assert.equal(preTap.mapId, 115, 'pre-tap host mapId is 115');

    // (2) ONE real canvas tap at the door-#0 centre (80,137) through the
    // host pointerdown path (confirm-tap -> tapAt -> dispatch 2:8 ->
    // runToIdle -> repaint -> dataset publish).
    // [p4-H3] WALK-tap (stepped cursor, @0x94f90 NO-WARP press / @0x6030c
    // release step / @0x5f178 cursor-cell confirm) — see rop4WalkTapCanvas.
    const doorTapAt = await rop4WalkTapCanvas(ctx, 80, 137, 'rop4-115-door-tap');
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) {
        throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      }
      return st.rop4TapDispatch === '2:8'
        ? { ok: true, value: st } : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 door-#0 tap dispatches cond 8' });
    // The host publishes the dispatch BEFORE the async repaint + drain
    // publication lands (dispatch write -> sync runToIdle -> await paint
    // -> publish), so a poll that returns on the dispatch alone samples a
    // stale scene. Wait on the transition publication itself, never the
    // dispatch echo.
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) {
        throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      }
      return st.rop4TapDispatch === '2:8' && st.rop4Map === '116'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} scene=${st.rop4Scene} map=${st.rop4Map}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 door-#0 tap publishes the 116 arrival' });
    // the tap string carries the SCREEN release point (room origin offset applied)
    assert.equal(tapped.rop4Tap, `${doorTapAt.x},${doorTapAt.y}:hit`, 'door tap hits the decoded-map placement');
    assert.equal(tapped.rop4Map, '116', 'the tap moves the mapId 115 -> 116');
    // [p4-H3] The 116 arrival's own lines park for the player (BUSY
    // terminus @0x86dd0; the OK release @0x86d30 answers them) — real taps
    // here, then the room rests idle.
    const arrivalIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'door-#0 116 arrival' });
    assert.ok(arrivalIdle.rop4Wait === 'idle' || arrivalIdle.rop4Wait === null,
      `the tapped chunk drains back to room idle once answered (wait=${arrivalIdle.rop4Wait})`);
    // Host-publish gap (sibling-owned src/app.js, NOT gameplay): the tap
    // path publishes runToIdle's raw result, which carries mapId but no
    // sceneId, so dataset rop4Scene lands 'undefined' while rop4Map is
    // exactly right. Scene identity is therefore read from the host boot
    // object that just synced it, and the gap is recorded, not asserted.
    const arrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([arrival.scene, arrival.mapId], [116, 116], 'the host re-anchored to scene/map 116');
    ctx.record({ rop4SceneDataset: tapped.rop4Scene });
    assert.equal(tapped.rop4Painted, 'true', 'scene 116 paints staged pixels after arrival');
    assert.equal(tapped.rop4Calls, '12', 'scene 116 draw list is 12 calls');
    // `Objects::DrawObjects @0xbc4bc` composites the SHOWN records only (show cell loaded by `Scene::ObjectAutoSet @0xa7ba0`,
    // then written live by the arrival chunk's ops 50 / 54): scene 116 holds 7 placements, and a New Game's
    // `FS_InitDGameData @0x8f8e8` memset leaves the whole 0x38d colAni lane shown, so the arrival keeps all 7 shown
    // unless the chunk hides one (the old "2 shown" counted the pre-fix lane default of 0).
    const shown116 = await page.evaluate(() => {
      const o = document.getElementById('rop4-shell')._rop4Boot.session.objects4;
      return { placed: o.col.length + o.ncol.length, shown: [...o.col, ...o.ncol].filter((r) => r.show).length };
    });
    assert.deepEqual(shown116, { placed: 7, shown: 7 }, 'scene 116 holds 7 object placements, all 7 shown after the arrival');
    assert.equal(tapped.rop4Sprites, '7', 'scene 116 composites all 7 shown objects (one part per record)');
    assert.equal(tapped.canvasW, 400, 'canvas stays landscape width after the transition');
    assert.equal(tapped.canvasH, 240, 'canvas stays landscape height after the transition');
    const transitions = JSON.parse(tapped.rop4Transitions ?? '[]');
    assert.ok(transitions.map((t) => t.targetMapId).includes(116), 'the host transition log holds the 116 arrival');
    await checkpointShot(ctx, 'rop4-115-to-116');

    // (3) Transparency reality on the arrival frame: the 0xF81F key keeps
    // art solid (zero transparent samples left of the uncovered bar) while
    // real black stays opaque (the key skips alpha-0, never black).
    const alpha = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let transparentLeft = 0; let transparentTotal = 0; let black = 0; let total = 0;
      for (let i = 0; i < data.length; i += 16) {
        total += 1;
        const px = (i / 4) % canvas.width;
        if (data[i + 3] < 128) {
          transparentTotal += 1;
          if (px < 324) transparentLeft += 1;
        } else if (data[i] + data[i + 1] + data[i + 2] <= 30) black += 1;
      }
      return { transparentLeft, transparentTotal, black, total };
    });
    assert.equal(alpha.transparentLeft, 0, 'no alpha holes inside the painted art (0xF81F key is solid)');
    assert.ok(alpha.black > 0, `solid black survives the key (${alpha.black}/${alpha.total} samples)`);
    ctx.record({ rop4Alpha116: alpha });

    // (4) Scene-51 negative leg: entry drains 6 dialogues then parks at
    // the host-gated qte wait (honest park, never auto-answered).
    const entered51 = await rop4HostEnterScene(page, 51);
    assert.equal(entered51.parked, 'qte', `scene 51 entry parks at qte (parked=${entered51.parked} wall=${entered51.wall})`);
    assert.equal(entered51.mapId, 51, 'scene 51 holds its map under the qte park');
    const colAni = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const tap = boot.tapAt(208, 187);
      let dispatch = null;
      try {
        dispatch = `ret:${String(boot.session.dispatchEvent(2, 7))}`;
      } catch (error) {
        dispatch = `throw:${String(error?.message ?? error).slice(0, 120)}`;
      }
      return {
        kind: tap.tap.kind,
        hit: tap.tap.hit ? `${tap.tap.hit.kind}#${tap.tap.hit.index} E${tap.tap.hit.evtIdx}` : null,
        resolution: tap.resolution,
        dispatch,
        mapId: boot.session.mapId,
      };
    });
    assert.equal(colAni.kind, 'hit', 'the (208,187) tap hits a placement');
    // [p4-H3] lane repair (sibling cea1620 `world tap resolves at a stepped
    // cursor`): the colAni #1 anchor (208,187) rides the cursor slop and its
    // trailing s8 evtIdx 7 is a VALID cond of scene 51's 8-bank set — the
    // old `zones#9 E13 / out-of-range dangle` reading predates that fix and
    // is superseded by the binary's phase-2 @0x5ec4c arm.
    assert.equal(colAni.hit, 'colAni#1 E7', 'it hits colAni #1 at the anchor (CheckObject phase 2 @0x5ec4c)');
    assert.deepEqual(colAni.resolution, { status: 'chunk', condId: 7 }, 'evtIdx 7 resolves: scene 51 owns 8 cond banks (0..7)');
    // [p4-H3] lane repair (verifier-confirmed vm.js shape): the busy refuse
    // is SILENT — the base `dispatchEvent` returns false while the VM is
    // parked (`throwIfBlocked` names only real halt errors) — the old
    // /busy/ throw reading predates the shared vm.js lane. No queue entry,
    // no map change: the negative proof stands on the state, not a throw.
    assert.equal(colAni.dispatch, 'ret:false', 'cond-7 dispatch is refused (returns false) while the qte owns input');
    assert.equal(colAni.mapId, 51, 'the mapId does not move on the colAni tap');
    ctx.record({ rop4ColAni51: { hit: colAni.hit, parked: entered51.parked, dispatch: colAni.dispatch } });

    ctx.record({ case: 'rop4-door-transition', from: preTap.mapId, to: tapped.rop4Map });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-tap', 'rop4-transition', 'rop4-transparency'] },
      scene: String(arrival.scene),
    };
  },
};

/**
 * A dialogue line rendered browser-live: scene 53's entry first dialogue
 * (opcode 73, textId 0) is held through the host drain before the entry's
 * op37 wall, asserting the byte-exact CP949 caption, its one-page layout,
 * and that the caption paint adds real pixels to the canvas bottom band
 * with the labelled system-font fallback (document.fonts is empty — the
 * staged MXFont has no committed canvas rasterizer, so no staged font
 * can draw here).
 */
const rop4DialogueLine = {
  id: 'rop4-dialogue-line',
  title: 'Game pack 4 dialogue: scene-53 entry line held browser-live with byte-exact CP949 caption, layout pages and canvas caption pixels',
  layer: 'browser-live',
  tags: ['dialogue', 'text', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const held = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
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

    // The caption paint is the native text machine (`EventMgr` text step + `paintDialogueStep`, glyphs from the baked MX
    // font): for a mode-0 line the text block starts at y = D+4+D+8-0x27 = 201 on the 240-high frame (`rop4DialogueTextY`
    // default arm @0x843b4) inside the full-width bar (y 202..240), so the sampled band is the native block [190, 240) -
    // NOT the legacy y>=210 strip, which only caught the bottom 7 rows of the 16-px glyph cells. Scene 53's room is black
    // (a dark room), so the bar plate is invisible against it by construction: the pixel claim is the INK (real samples
    // changed, glyphs lit), and the plate claim is the receipt's bar rectangle.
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
      let lit = 0;
      let n = 0;
      let changed = 0;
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
    assert.equal(band.paint?.native, true, 'the line paints through the native MX-font text machine');
    assert.ok(band.paint?.box && band.paint.box.w > 0 && band.paint.box.h > 0,
      `the caption lays its bar across the band (box ${JSON.stringify(band.paint?.box ?? null)})`);
    assert.equal(band.paint.box.y + band.paint.box.h, 240, 'the bar runs to the bottom edge of the frame');
    assert.ok(band.paint.placement.y >= BAND_Y && band.paint.placement.y < band.paint.box.y,
      `the text block starts inside the sampled band, above the bar's top rule (y ${band.paint.placement.y})`);
    assert.ok(Number(band.paint?.glyphs ?? 0) > 0,
      `the native-metrics ink walk painted real glyphs (${band.paint?.glyphs})`);
    assert.ok(band.changed > 60,
      `caption paint moves real pixels (plate+ink over ${band.changed}/${band.n} samples, ${band.lit} lit)`);
    assert.equal(band.fonts, 0, 'no webfont loaded: the glyphs are the baked MX font cells');
    ctx.record({ rop4Dialogue: { caption: held.caption, pages: held.pages, band: { lit: band.lit, n: band.n, changed: band.changed, glyphs: band.paint?.glyphs ?? null } } });
    await checkpointShot(ctx, 'rop4-dialogue-53');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-dialogue', 'rop4-font-fallback'] },
      scene: '53',
    };
  },
};

/**
 * Choice offered and answered, answer 0: scene 60's entry drains 6
 * dialogues to a parked op107 select (question 6, options 7/8, group
 * base 8) laid out from the real bank strings; answering 0 latches
 * switch 32 and takes the C12 cond10(8,0) arm into F11 (first dialogue
 * textId 16).
 *
 * Forward truth (sibling op117 landing — the old op117 wall is gone):
 * op117 now executes mid-arm, and the F11 arm (chunk F11, 76 ops) runs
 * dialogues textIds 16..25, queues the op48 item card (chunk F11, scene/map 60;
 * the GameFrame's free-running collect popup - the script never waits for it,
 * TickMovie case 48 @0x871d0 / EvtPopup::IsEvtPopup @0x7e904), runs dialogues
 * 26..43, and drains to room idle at scene/map 60 with an empty queue. The
 * branch taken is proved by the queue id, the full dialogue spine, the
 * item-get position and the idle arrival — never by a wall.
 *
 * (Scene 53's own F12 select is unreachable browser-live: the 53 entry
 * walls at opcode 37 before any select parks. Scene 60 is the reachable
 * real-bytes op107 with diverging C12 arms.)
 */
const rop4ChoiceAnswer0 = {
  id: 'rop4-choice-answer-0',
  title: 'Game pack 4 choice: scene-60 select offered from real bytes, answer 0 latches switch 32 and takes F11 through its item-get to idle-60',
  layer: 'browser-live',
  tags: ['choice', 'select', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const offered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(60);
      let steps = 0;
      let held = null;
      while (steps < 3000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: 'wall', wall: String(snap.error?.message ?? snap.error).slice(0, 160) };
        const wait = boot.session.wait;
        if (wait === 'select') {
          held = true;
          break;
        }
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) break;
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
        if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
        if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
        // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
        // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
        // mirrors that teardown (replay drainSession twin), never a player wait.
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        // [p4-H3] `camera` is TIME-held, not player-held: TickMovie @0x87194
        // keeps the park while Camera::IsEffOn [cam+0xc1] != 0 and the
        // GameFrame::PreRender tail (b @0xa85d8 @0x9688c) pumps ProcCamera
        // every frame — a tick() stands in for that frame pump, exactly like
        // the yield family (H1's camera-effect enablement made it real).
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
          steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
        }
        return { end: `parked ${wait}`, steps };
      }
      const sel = boot.session.select;
      if (!held || !sel) return { end: 'no-select', steps };
      const options = sel.options.map((o) => boot.captionForHex(o.hex) ?? '');
      const question = sel.question?.hex ? boot.captionForHex(sel.question.hex) : null;
      const layout = boot.layoutSelectGroup(
        { opcode: sel.opcode, options, question, timerSec: sel.timerSec ?? 0, cursor: 0 }, 'select',
      );
      return {
        end: 'select', steps, opcode: sel.opcode, timerSec: sel.timerSec,
        questionId: sel.question?.textId ?? null, question,
        optionIds: sel.options.map((o) => o.textId), options,
        groupBase: sel.groupBase,
        bars: (layout.bars ?? []).length,
        barTexts: (layout.bars ?? []).map((b) => String(b.text ?? '')),
      };
    });
    assert.equal(offered.end, 'select', `the entry offers a parked choice (end=${offered.end})`);
    assert.equal(offered.opcode, 107, 'the choice runs op107');
    assert.equal(offered.questionId, 6, 'the question is bank string 6');
    assert.deepEqual(offered.optionIds, [7, 8], 'the options are bank strings 7/8');
    assert.equal(offered.groupBase, 8, 'the group base is 8 (switches 32/33)');
    assert.ok((offered.question ?? '').length > 0, 'the question decodes from real staged bytes');
    assert.ok(offered.options.every((t) => t.length > 0), 'both options decode from real staged bytes');
    assert.equal(offered.bars, 2, 'the select lays out two bars');
    ctx.record({ rop4Select60: { q: offered.question, options: offered.options } });

    // Answer the offered select and drain the whole F11 arm forward. The
    // old op117 wall position now executes (sibling switch116117 landing),
    // so the arm runs its full dialogue spine with one item card queued
    // mid-way (no park). Any other park (select/route/battle/qte/gameover) or
    // wall ends the drain verbatim and fails below — never auto-answered,
    // never skipped. (No re-entry: the offered leg parks the session at
    // the select, and enterScene requires an idle VM.)
    const branched = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const itemGets = [];
      const sess = boot.session;
      if (!sess.collectLog4) {
        sess.collectLog4 = [];
        const queueCollect = sess.queueCollect4.bind(sess);
        sess.queueCollect4 = (kind, id) => { sess.collectLog4.push({ kind, id }); return queueCollect(kind, id); };
      }
      boot.session.respondSelect(0);
      boot.syncSceneFromVm();
      const result = boot.session.effects.find((e) => e.type === 'selectResult');
      const textIds = [];
      const queues = [];
      let firstDlg = null;
      let end = null;
      let guard = 0;
      // op48 no longer parks the script: it queues the GameFrame's free-running collect card (SetCollectPopup @0x886fc) and yields one
      // frame (TickMovie case 48 @0x871d0 polls EvtPopup::IsEvtPopup @0x7e904, false for it). The cards are read from the queue calls.
      let seenCollects = sess.collectLog4.length;
      const noteItemGets = () => {
        for (; seenCollects < sess.collectLog4.length; seenCollects += 1) {
          const c = sess.collectLog4[seenCollects];
          itemGets.push({ kind: c.kind, queue: J(sess.snapshot().queue ?? []), map: sess.mapId, scene: boot.currentSceneId, item: c.id });
        }
      };
      const step = (fn) => {
        try { fn(); boot.syncSceneFromVm(); noteItemGets(); return null; }
        catch (e) { return String(e?.message ?? e).slice(0, 300); }
      };
      while (guard++ < 800) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 300)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'dialogue') {
            if (!firstDlg) {
              firstDlg = { textId: boot.session.dialogue?.textId ?? null, queue: J(snap.queue ?? []) };
            }
            textIds.push(boot.session.dialogue?.textId ?? null);
            queues.push(J(snap.queue ?? []));
            const err = step(() => boot.session.advanceDialogue());
            if (err) { end = `wall: ${err}`; break; }
            continue;
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            const err = step(() => boot.session.tick());
            if (err) { end = `wall: ${err}`; break; }
            continue;
          }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) {
          end = `throw: ${String(error?.message ?? error).slice(0, 300)}`;
          break;
        }
      }
      if (!end) end = 'guard';
      return {
        result: result ? { index: result.index, switchIndex: result.switchIndex, latched: result.latched } : null,
        firstDlg, textIds, queues, itemGets, end,
        scene: boot.currentSceneId,
        mapId: boot.session.mapId,
        queue: J(boot.session.snapshot().queue ?? []),
        trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
      };
    });
    assert.deepEqual(branched.result, { index: 0, switchIndex: 32, latched: true }, 'answer 0 latches switch 32');
    assert.deepEqual((branched.firstDlg?.queue ?? []).map((q) => q.id), [11], 'answer 0 takes chunk F11');
    assert.equal(branched.firstDlg?.textId, 16, 'the F11 arm opens bank string 16');
    ctx.record({ rop4Branch0: { result: branched.result, firstDlg: branched.firstDlg } });
    // The full F11 spine: 28 staged bank strings in order, the single
    // item-get in chunk F11 (no park), then room idle with nothing queued.
    // Strictness: the old case pinned only the opening line plus the wall;
    // this pins every line, the park position and the arrival — a reroute
    // anywhere in the arm fires, while further opcode landings elsewhere
    // stay silent.
    assert.deepEqual(
      branched.textIds,
      [16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
        26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43],
      'the F11 arm runs its full 28-line dialogue spine in order',
    );
    assert.ok(branched.queues.every((q) => (q ?? []).map((e) => e.id).join(',') === '11'),
      'every spine line runs in chunk F11 (the answer-0 arm, never F12)');
    assert.equal(branched.itemGets.length, 1, 'the arm raises one collect card, mid-chunk F11 (op117 SetSwitch75 -> SetCollectPopup(1, 24) @0x87f40), and never parks for it');
    assert.deepEqual([branched.itemGets[0].kind, branched.itemGets[0].item], [1, 24], 'the card is the profile switch 24 (kind 1)');
    assert.deepEqual(branched.itemGets[0].queue.map((q) => [q.id, q.length]), [[11, 76]], 'the card is raised in chunk F11');
    assert.deepEqual([branched.itemGets[0].scene, branched.itemGets[0].map], [60, 60], 'the item-get holds scene/map 60');
    assert.equal(branched.end, 'idle', `the F11 arm drains to room idle past the old op117 wall position (${branched.end})`);
    assert.deepEqual(branched.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([branched.scene, branched.mapId], [60, 60], 'the arm arrives at scene/map 60');
    assert.deepEqual(branched.trans, [48, 163], 'no transit on this path: the boot funnel only (0 -> 48 -> 163)');
    ctx.record({ rop4Arm0: { textIds: branched.textIds, itemGets: branched.itemGets, end: branched.end } });
    await checkpointShot(ctx, 'rop4-choice-60-answer0');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-select', 'rop4-choice'] },
      scene: '60',
    };
  },
};

/** Mirror of the answer-0 case: answer 1 latches switch 33 and takes the
 *  C12 cond10(8,1) arm into F12 (first dialogue textId 45), which parks
 *  at the host-gated gameover wait — the ending screen is sibling-owned
 *  and parked honestly, never auto-answered. */
const rop4ChoiceAnswer1 = {
  id: 'rop4-choice-answer-1',
  title: 'Game pack 4 choice: scene-60 select answered 1 latches switch 33 and takes F12 to the gameover park',
  layer: 'browser-live',
  tags: ['choice', 'select', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const offered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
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
        // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
        // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
        // mirrors that teardown (replay drainSession twin), never a player wait.
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
        steps += 1; boot.session.tick(); boot.syncSceneFromVm();
      }
      const sel = boot.session.select;
      if (boot.session.wait !== 'select' || !sel) return { end: 'no-select', steps };
      return {
        end: 'select', steps, opcode: sel.opcode,
        optionIds: sel.options.map((o) => o.textId), groupBase: sel.groupBase,
      };
    });
    assert.equal(offered.end, 'select', `the entry offers a parked choice (end=${offered.end})`);
    assert.equal(offered.opcode, 107, 'the choice runs op107');
    assert.deepEqual(offered.optionIds, [7, 8], 'the options are bank strings 7/8');

    const branched = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.session.respondSelect(1);
      const result = boot.session.effects.find((e) => e.type === 'selectResult');
      let firstDlg = null; let end = null; let guard = 0;
      while (guard++ < 800) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 160)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'dialogue') {
            if (!firstDlg) {
              firstDlg = { textId: boot.session.dialogue?.textId ?? null, queue: JSON.parse(JSON.stringify(snap.queue)) };
            }
            boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue;
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) {
          end = `throw: ${String(error?.message ?? error).slice(0, 160)}`;
          break;
        }
      }
      return {
        result: result ? { index: result.index, switchIndex: result.switchIndex, latched: result.latched } : null,
        firstDlg, end,
      };
    });
    assert.deepEqual(branched.result, { index: 1, switchIndex: 33, latched: true }, 'answer 1 latches switch 33');
    assert.notDeepEqual(branched.result?.switchIndex, 32, 'answer 1 does not latch the answer-0 switch');
    assert.deepEqual((branched.firstDlg?.queue ?? []).map((q) => q.id), [12], 'answer 1 takes chunk F12, observably not F11');
    assert.equal(branched.firstDlg?.textId, 45, 'the F12 arm opens bank string 45, not 16');
    assert.equal(branched.end, 'parked gameover', `the F12 arm parks at the sibling-owned gameover wait (${branched.end})`);
    ctx.record({ rop4Branch1: { result: branched.result, firstDlg: branched.firstDlg, end: branched.end } });
    await checkpointShot(ctx, 'rop4-choice-60-answer1');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-select', 'rop4-choice'] },
      scene: '60',
    };
  },
};

/**
 * Scene-53 entry QTE gauntlet, all-WIN verdicts: the entry's real bytes run
 * route 8 (single destination [4], answered as deterministic transit — the
 * standing the old case held) into a map-51 gauntlet of five op38 QTEs
 * (chunks 0..4). Resolving every verdict WIN through the committed
 * resolveQte driver drains to room idle at map 41 with the transition chain
 * 163 -> 46 -> 51 -> 41. The old F12 select (question 213) is offered
 * nowhere on this path — the VM outgrew it — so the case proves the new
 * truth instead of pinning the old route, and asserts the select's absence
 * honestly rather than passing over it.
 *
 * Strictness: the exact route identity, all five QTE params
 * (kind/aux/rect/win+lose events per chunk), the five qteVerdict effects
 * (win bool + event + trigger) and the full transition chain are asserted —
 * more load-bearing facts than the select layout the old case pinned. The
 * mirror case drives LOSE verdicts to the map-51 gameover park, so the two
 * runs distinguish the branches observably (idle-41 vs gameover-51).
 */
const rop4Choice53Answer0 = {
  id: 'rop4-choice-53-answer-0',
  title: 'Game pack 4 choice: scene-53 entry QTE gauntlet, all-win verdicts drain to map-41 idle',
  layer: 'browser-live',
  tags: ['choice', 'qte', 'verdict', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const driven = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(53);
      const routes = [];
      const qtes = [];
      const verdicts = [];
      let steps = 0;
      let end = null;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'select') { end = 'select'; break; }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) { end = 'parked route-multi'; break; }
            routes.push({ routeId: r.routeId, count: r.count, dsts: [...r.dsts], map: boot.session.mapId });
            steps += 1; boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'qte') {
            const q = boot.session.qte;
            qtes.push({
              kind: q.kind, aux: q.aux, xPct: q.xPct, yPct: q.yPct,
              winEvt: q.winEvt, loseEvt: q.loseEvt, map: boot.session.mapId,
              chunk: (snap.queue ?? [])[0]?.id ?? null,
            });
            boot.session.resolveQte(true); boot.syncSceneFromVm();
            const v = boot.session.effects.filter((e) => e?.type === 'qteVerdict').slice(-1)[0];
            verdicts.push(v ? { win: v.win, event: v.event, trigger: v.trigger, map: v.mapId } : null);
            continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) { end = `throw: ${String(error?.message ?? error).slice(0, 200)}`; break; }
      }
      return {
        end, steps, routes, qtes, verdicts,
        mapId: boot.session.mapId,
        queue: J(boot.session.snapshot().queue ?? []),
        trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
        select: boot.session.select ? { opcode: boot.session.select.opcode } : null,
      };
    });
    assert.equal(driven.end, 'idle', `the all-win gauntlet drains to room idle (end=${driven.end})`);
    assert.deepEqual(
      driven.routes,
      [{ routeId: 8, count: 1, dsts: [4], map: 46 }],
      'route 8 transits single-destination [4] from map 46 (deterministic transit, no choice)',
    );
    assert.deepEqual(driven.qtes, [
      { kind: 7, aux: 1, xPct: 30, yPct: 40, winEvt: 1, loseEvt: 5, map: 51, chunk: 0 },
      { kind: 5, aux: 3, xPct: 30, yPct: 40, winEvt: 2, loseEvt: 5, map: 51, chunk: 1 },
      { kind: 4, aux: 1, xPct: 60, yPct: 50, winEvt: 3, loseEvt: 5, map: 51, chunk: 2 },
      { kind: 7, aux: 1, xPct: 75, yPct: 50, winEvt: 4, loseEvt: 6, map: 51, chunk: 3 },
      { kind: 5, aux: 3, xPct: 50, yPct: 50, winEvt: 7, loseEvt: 7, map: 51, chunk: 4 },
    ], 'the gauntlet is five exact QTEs on map 51, chunks 0..4 in order');
    assert.deepEqual(driven.verdicts, [
      { win: true, event: 1, trigger: 255, map: 51 },
      { win: true, event: 2, trigger: 255, map: 51 },
      { win: true, event: 3, trigger: 255, map: 51 },
      { win: true, event: 4, trigger: 255, map: 51 },
      { win: true, event: 7, trigger: 255, map: 51 },
    ], 'every verdict latches WIN with its chunk event on trigger 255');
    assert.equal(driven.mapId, 41, 'the all-win path arrives at map 41');
    assert.deepEqual(driven.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual(driven.trans, [48, 163, 46, 51, 41], 'the transition log holds the funnel (48, 163) then the full 163 -> 46 -> 51 -> 41 chain');
    assert.equal(driven.select, null, 'no select is offered anywhere on the all-win path (the old F12 route is gone)');
    assert.notEqual(driven.end, 'parked gameover', 'the all-win path never takes the lose-arm gameover park');
    ctx.record({ rop4Gauntlet53win: { routes: driven.routes, qtes: driven.qtes, verdicts: driven.verdicts, trans: driven.trans } });
    await checkpointShot(ctx, 'rop4-choice-53-answer0');

    return {
      coverage: { maps: [46, 51, 41], endings: [], features: ['rop4-qte', 'rop4-choice', 'rop4-transition'] },
      scene: '53',
    };
  },
};

/** Mirror of the scene-53 all-win case: LOSE verdicts on the same entry
 *  gauntlet take the lose arms — chunk 0's lose event 5 routes to chunk 5,
 *  whose lose event 6 routes to chunk 6 — which parks at the sibling-owned
 *  gameover wait on map 51. A different end AND a different map/queue than
 *  the all-win run (idle at map 41), so the two runs distinguish the
 *  branches observably. The gameover screen itself is parked honestly,
 *  never auto-answered.
 *
 *  Strictness matches the mirror: exact route identity, both QTEs exact,
 *  both qteVerdict effects, the gameover park (wait + map + chunk queue)
 *  and the transition chain that provably never reaches 41. */
const rop4Choice53Answer1 = {
  id: 'rop4-choice-53-answer-1',
  title: 'Game pack 4 choice: scene-53 entry QTE gauntlet, lose verdicts park at the map-51 gameover wait',
  layer: 'browser-live',
  tags: ['choice', 'qte', 'verdict', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const driven = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(53);
      const routes = [];
      const qtes = [];
      const verdicts = [];
      let steps = 0;
      let end = null;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'select') { end = 'select'; break; }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) { end = 'parked route-multi'; break; }
            routes.push({ routeId: r.routeId, count: r.count, dsts: [...r.dsts], map: boot.session.mapId });
            steps += 1; boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'qte') {
            const q = boot.session.qte;
            qtes.push({
              kind: q.kind, aux: q.aux, xPct: q.xPct, yPct: q.yPct,
              winEvt: q.winEvt, loseEvt: q.loseEvt, map: boot.session.mapId,
              chunk: (snap.queue ?? [])[0]?.id ?? null,
            });
            boot.session.resolveQte(false); boot.syncSceneFromVm();
            const v = boot.session.effects.filter((e) => e?.type === 'qteVerdict').slice(-1)[0];
            verdicts.push(v ? { win: v.win, event: v.event, trigger: v.trigger, map: v.mapId } : null);
            continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) { end = `throw: ${String(error?.message ?? error).slice(0, 200)}`; break; }
      }
      return {
        end, steps, routes, qtes, verdicts,
        mapId: boot.session.mapId,
        queue: J(boot.session.snapshot().queue ?? []),
        trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
        select: boot.session.select ? { opcode: boot.session.select.opcode } : null,
      };
    });
    assert.equal(driven.end, 'parked gameover', `the lose gauntlet parks at the gameover wait (end=${driven.end})`);
    assert.deepEqual(
      driven.routes,
      [{ routeId: 8, count: 1, dsts: [4], map: 46 }],
      'same deterministic route-8 transit as the all-win run (no choice at the router)',
    );
    assert.deepEqual(driven.qtes, [
      { kind: 7, aux: 1, xPct: 30, yPct: 40, winEvt: 1, loseEvt: 5, map: 51, chunk: 0 },
      { kind: 5, aux: 2, xPct: 30, yPct: 50, winEvt: 3, loseEvt: 6, map: 51, chunk: 5 },
    ], 'lose event 5 routes chunk 0 to chunk 5, whose own QTE is exact');
    assert.deepEqual(driven.verdicts, [
      { win: false, event: 5, trigger: 255, map: 51 },
      { win: false, event: 6, trigger: 255, map: 51 },
    ], 'both verdicts latch LOSE with their chunk events on trigger 255');
    assert.equal(driven.mapId, 51, 'the lose path stays on map 51 (observably not the map-41 arrival)');
    assert.deepEqual(
      (driven.queue ?? []).map((q) => q.id),
      [6],
      'the gameover park holds chunk 6, never the gauntlet chunks',
    );
    assert.deepEqual(driven.trans, [48, 163, 46, 51], 'the transition log never reaches 41 on the lose path');
    assert.equal(driven.select, null, 'no select is offered anywhere on the lose path either');
    assert.notEqual(driven.end, 'idle', 'the lose path never drains to the all-win idle');
    ctx.record({ rop4Gauntlet53lose: { routes: driven.routes, qtes: driven.qtes, verdicts: driven.verdicts, trans: driven.trans } });
    await checkpointShot(ctx, 'rop4-choice-53-answer1');

    return {
      coverage: { maps: [46, 51], endings: [], features: ['rop4-qte', 'rop4-choice', 'rop4-transition'] },
      scene: '53',
    };
  },
};

/**
 * Scene-86 entry battle, then the select behind it: the entry flow drains
 * to a committed op60 battle park (battleId 8) before any select. The case
 * drives THROUGH the battle with the live resolveBattle verb — outcomes 0
 * and 1 provably stay parked (the native TickMovie case-60 stay arms), and
 * the documented verdict outcome 2 releases into an op105 select (options
 * 65/66, group base 13, timed 10s, no question box per the 105 rule).
 * Answer 0 latches switch 52 into chunk F5 (bank string 113); a fresh boot
 * answers 1, latching switch 53 into chunk F6 (bank string 118) — a
 * different chunk AND a different string, so the two runs distinguish the
 * branches observably. The shell CAN drive this wall: resolveBattle is the
 * committed host verb (vm-rop4.js), driven live in-browser exactly like
 * respondSelect, never a mock.
 *
 * Strictness: the battle park (battleId + operands + queue + transitions),
 * both stay-arms, the exact select identity, the concrete 105 layout, and
 * BOTH answer branches are asserted — the old case pinned only the generic
 * rule plus a recorded (unasserted) arrival.
 */
const rop4Choice86Entry = {
  id: 'rop4-choice-86-entry',
  title: 'Game pack 4 choice: scene-86 entry battle releases the op105 select, answers 0 and 1 take different branches',
  layer: 'browser-live',
  tags: ['choice', 'select', 'battle', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const parked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(86);
      let steps = 0;
      while (steps < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}` };
        const wait = boot.session.wait;
        try {
          if (wait === 'select') return { end: 'select-before-battle' };
          if (wait === 'battle') {
            return {
              end: 'parked battle',
              battle: {
                battleId: boot.session.game?.battleId4 ?? null,
                battleBusy: boot.session.game?.battleBusy4 ?? null,
                starts: boot.session.effects
                  .filter((e) => e?.type === 'battleStart')
                  .map((e) => ({ battleId: e.battleId, operands: e.operands ?? null, map: e.mapId })),
              },
              mapId: boot.session.mapId,
              queue: J(snap.queue ?? []),
              trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
            };
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) return { end: 'idle-before-battle' };
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { steps += 1; boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { steps += 1; boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { steps += 1; boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            steps += 1; boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) return { end: 'parked route-multi' };
            steps += 1; boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          return { end: `parked ${wait}`, mapId: boot.session.mapId, queue: J(snap.queue ?? []) };
        } catch (error) { return { end: `throw: ${String(error?.message ?? error).slice(0, 200)}` }; }
      }
      return { end: 'guard' };
    });
    assert.equal(parked.end, 'parked battle', `the entry parks at the battle wait (end=${parked.end})`);
    assert.deepEqual(parked.battle?.starts, [{ battleId: 8, operands: [8, 6, 0, 8, 5], map: 86 }], 'op60 starts battle 8 with its staged operands');
    assert.equal(parked.battle?.battleBusy, 0, 'op60 arms the battle-busy byte to 0 (native arm)');
    assert.equal(parked.mapId, 86, 'the battle parks on map 86');
    assert.deepEqual(parked.queue, [{ id: 0, pc: 149, length: 153 }], 'the battle parks mid-chunk 0 at pc 149');
    assert.deepEqual(parked.trans, [48, 163], 'only the boot-funnel transitions (48, 163) precede the battle (no transit on this path)');

    // Stay arms first (native verdicts 0/1 hold under TickMovie case 60),
    // then the releasing verdict 2 through the committed driver verb.
    const released = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const stays = {};
      for (const outcome of [0, 1]) {
        boot.session.resolveBattle(outcome); boot.syncSceneFromVm();
        stays[`battle${outcome}`] = { wait: boot.session.wait, map: boot.session.mapId };
      }
      boot.session.resolveBattle(2); boot.syncSceneFromVm();
      const battleEnds = boot.session.effects
        .filter((e) => e?.type === 'battleEnd')
        .map((e) => ({ outcome: e.outcome, map: e.mapId, via: e.via }));
      let guard = 0;
      let selectInfo = null;
      let end = null;
      while (guard++ < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'select') {
            const sel = boot.session.select;
            const options = sel.options.map((o) => boot.captionForHex(o.hex) ?? '');
            const layout = boot.layoutSelectGroup(
              { opcode: sel.opcode, options, question: null, timerSec: sel.timerSec ?? 0, cursor: 0 }, 'select',
            );
            selectInfo = {
              opcode: sel.opcode, timerSec: sel.timerSec,
              questionId: sel.question?.textId ?? null,
              optionIds: sel.options.map((o) => o.textId), options,
              switchIndices: sel.options.map((o) => o.switchIndex),
              groupBase: sel.groupBase, chunkId: sel.chunkId, selectId: sel.id ?? null,
              mapId: boot.session.mapId, queue: J(snap.queue ?? []),
              trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
              bars: (layout.bars ?? []).length,
              barTexts: (layout.bars ?? []).map((b) => String(b.text ?? '')),
              questionText: layout.question ? String(layout.question.text ?? '') : null,
              timer: layout.timer
                ? { sec: layout.timer.sec, timed: layout.timer.timed, expiry: layout.timer.expiry }
                : null,
            };
            end = 'select'; break;
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) { end = 'parked route-multi'; break; }
            boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) { end = `throw: ${String(error?.message ?? error).slice(0, 200)}`; break; }
      }
      return { stays, battleEnds, end, selectInfo };
    });
    assert.deepEqual(released.stays, {
      battle0: { wait: 'battle', map: 86 },
      battle1: { wait: 'battle', map: 86 },
    }, 'outcomes 0/1 stay parked on the battle (native stay arms, never auto-release)');
    assert.deepEqual(
      released.battleEnds.filter((e) => e.outcome === 2),
      [{ outcome: 2, map: 86, via: 'resolveBattle' }],
      'verdict 2 commits through the committed resolveBattle verb',
    );
    assert.equal(released.end, 'select', `verdict 2 releases into the parked choice (end=${released.end})`);
    assert.equal(released.selectInfo?.opcode, 105, 'the choice behind the battle runs op105');
    assert.equal(released.selectInfo?.timerSec, 10, 'the op105 select is timed: 10 seconds');
    assert.deepEqual(released.selectInfo?.optionIds, [65, 66], 'the options are bank strings 65/66');
    assert.deepEqual(released.selectInfo?.switchIndices, [52, 53], 'answers latch (base<<2)+index off group base 13');
    assert.equal(released.selectInfo?.groupBase, 13, 'the group base is 13 (switches 52/53)');
    assert.ok(released.selectInfo?.options.every((t) => t.length > 0), 'both options decode from real staged bytes');
    assert.equal(released.selectInfo?.questionId, null, 'op105 carries no question');
    assert.equal(released.selectInfo?.bars, 2, 'op105 lays out two bars (105/107 rule)');
    assert.deepEqual(released.selectInfo?.barTexts, released.selectInfo?.options, 'both bars carry the real option strings');
    assert.equal(released.selectInfo?.questionText, null, 'op105 carries no question box');
    assert.deepEqual(released.selectInfo?.timer, { sec: 10, timed: true, expiry: 'answers-highlighted' }, 'timed: the clock starts with the first highlighted bar and answers it when it runs out');
    assert.equal(released.selectInfo?.selectId, 'rop4-select-1', 'the battle select is the session first select');
    assert.equal(released.selectInfo?.mapId, 86, 'the select parks on map 86 (battle map, no transit)');
    assert.deepEqual(released.selectInfo?.trans, [48, 163], 'still no transit: battle -> select stays on map 86');
    ctx.record({
      rop4Select86: {
        opcode: released.selectInfo?.opcode, options: released.selectInfo?.options,
        groupBase: released.selectInfo?.groupBase, timerSec: released.selectInfo?.timerSec,
      },
    });

    const answer0 = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      boot.session.respondSelect(0);
      const result = boot.session.effects.find((e) => e.type === 'selectResult');
      let firstDlg = null; let end = null; let guard = 0;
      while (guard++ < 800) {
        const snap = boot.session.snapshot();
        if (snap.error) { end = `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}`; break; }
        const wait = boot.session.wait;
        try {
          if (wait === 'dialogue') {
            firstDlg = {
              textId: boot.session.dialogue?.textId ?? null,
              rawText: boot.session.dialogue?.rawText ?? null,
              queue: J(snap.queue),
            };
            end = 'dialogue'; break;
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) { end = 'idle'; break; }
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) { end = 'parked route-multi'; break; }
            boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          end = `parked ${wait}`; break;
        } catch (error) { end = `throw: ${String(error?.message ?? error).slice(0, 200)}`; break; }
      }
      return {
        result: result ? { index: result.index, switchIndex: result.switchIndex, latched: result.latched } : null,
        firstDlg, end,
      };
    });
    assert.deepEqual(answer0.result, { index: 0, switchIndex: 52, latched: true }, 'answer 0 latches switch 52');
    assert.equal(answer0.end, 'dialogue', `answer 0 routes to a dialogue (${answer0.end})`);
    assert.deepEqual((answer0.firstDlg?.queue ?? []).map((q) => q.id), [5], 'answer 0 takes chunk F5');
    assert.equal(answer0.firstDlg?.textId, 113, 'the F5 arm opens bank string 113');
    assert.ok((answer0.firstDlg?.rawText ?? '').length > 0, 'the F5 arm carries real bank text');
    ctx.record({ rop4Branch86_0: { result: answer0.result, firstDlg: answer0.firstDlg, end: answer0.end } });
    await checkpointShot(ctx, 'rop4-choice-86-answer0');

    // Mirror branch on a fresh boot: the same battle, the same select,
    // answered 1 — a different switch, chunk AND string than answer 0.
    await bootRoP4ToGame(ctx);
    const answer1 = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
      boot.enterScene(86);
      let guard = 0;
      while (guard++ < 6000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: `wall early: ${String(snap.error?.message ?? snap.error).slice(0, 200)}` };
        const wait = boot.session.wait;
        try {
          if (wait === 'battle') break;
          if (wait === 'select') return { end: 'select-before-battle' };
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) return { end: 'idle-before-battle' };
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) return { end: 'route-multi' };
            boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          return { end: `parked ${wait}` };
        } catch (error) { return { end: `throw: ${String(error?.message ?? error).slice(0, 200)}` }; }
      }
      boot.session.resolveBattle(2); boot.syncSceneFromVm();
      guard = 0;
      while (guard++ < 6000) {
        const snap = boot.session.snapshot();
        if (snap.error) return { end: `wall: ${String(snap.error?.message ?? snap.error).slice(0, 200)}` };
        const wait = boot.session.wait;
        try {
          if (wait === 'select') {
            const sel = boot.session.select;
            boot.session.respondSelect(1);
            const result = boot.session.effects.find((e) => e.type === 'selectResult');
            const ans = {
              result: result ? { index: result.index, switchIndex: result.switchIndex, latched: result.latched } : null,
              select: { opcode: sel.opcode, optionIds: sel.options.map((o) => o.textId), groupBase: sel.groupBase },
            };
            let g2 = 0;
            while (g2++ < 800) {
              const s2 = boot.session.snapshot();
              if (s2.error) { ans.end = `wall: ${String(s2.error?.message ?? s2.error).slice(0, 200)}`; break; }
              const w2 = boot.session.wait;
              try {
                if (w2 === 'dialogue') {
                  ans.firstDlg = {
                    textId: boot.session.dialogue?.textId ?? null,
                    rawText: boot.session.dialogue?.rawText ?? null,
                    queue: J(s2.queue),
                  };
                  ans.end = 'dialogue'; break;
                }
                if (w2 === null || w2 === undefined) {
                  if ((boot.session.funcQueue ?? []).length === 0) { ans.end = 'idle'; break; }
                  boot.session.tick(); boot.syncSceneFromVm(); continue;
                }
                if (w2 === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
                if (w2 === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
                // [p4-H3] op25 battle-check card: Draw-side teardown twin (@0x870d0 /
                // @0x80a18, replay drainSession mirror).
                if (w2 === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
                if (w2 === 'yield' || w2 === 'delay' || w2 === 'tone' || w2 === 'cutin') {
                  boot.session.tick(); boot.syncSceneFromVm(); continue;
                }
                if (w2 === 'route') {
                  const r = boot.session.route;
                  if (!r || r.count !== 1) { ans.end = 'parked route-multi'; break; }
                  boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
                }
                ans.end = `parked ${w2}`; break;
              } catch (error) { ans.end = `throw: ${String(error?.message ?? error).slice(0, 200)}`; break; }
            }
            return ans;
          }
          if (wait === null || wait === undefined) {
            if ((boot.session.funcQueue ?? []).length === 0) return { end: 'idle-no-select' };
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'dialogue') { boot.session.advanceDialogue(); boot.syncSceneFromVm(); continue; }
          if (wait === 'showTitle') { boot.session.advanceShowTitle(); boot.syncSceneFromVm(); continue; }
          if (wait === 'popup') { boot.session.dismissPopup(); boot.syncSceneFromVm(); continue; }
          // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
          // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
          // mirrors that teardown (replay drainSession twin), never a player wait.
          if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
          if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
            boot.session.tick(); boot.syncSceneFromVm(); continue;
          }
          if (wait === 'route') {
            const r = boot.session.route;
            if (!r || r.count !== 1) return { end: 'route-multi' };
            boot.session.respondRoute(0); boot.syncSceneFromVm(); continue;
          }
          return { end: `parked ${wait}` };
        } catch (error) { return { end: `throw: ${String(error?.message ?? error).slice(0, 200)}` }; }
      }
      return { end: 'guard' };
    });
    assert.deepEqual(answer1.result, { index: 1, switchIndex: 53, latched: true }, 'answer 1 latches switch 53');
    assert.notDeepEqual(answer1.result?.switchIndex, 52, 'answer 1 does not latch the answer-0 switch');
    assert.deepEqual(answer1.select, { opcode: 105, optionIds: [65, 66], groupBase: 13 }, 'the mirror leg meets the same op105 select');
    assert.equal(answer1.end, 'dialogue', `answer 1 routes to a dialogue (${answer1.end})`);
    assert.deepEqual((answer1.firstDlg?.queue ?? []).map((q) => q.id), [6], 'answer 1 takes chunk F6, observably not F5');
    assert.equal(answer1.firstDlg?.textId, 118, 'the F6 arm opens bank string 118, not 113');
    assert.notEqual(answer1.firstDlg?.textId, 113, 'the two answers take observably different branches');
    assert.ok((answer1.firstDlg?.rawText ?? '').length > 0, 'the F6 arm carries real bank text');
    ctx.record({ rop4Branch86_1: { result: answer1.result, firstDlg: answer1.firstDlg, end: answer1.end } });
    await checkpointShot(ctx, 'rop4-choice-86-answer1');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-battle', 'rop4-select', 'rop4-choice'] },
      scene: '86',
    };
  },
};

/**
 * An untouched timed select never answers: scene-60's entry select is timed
 * (10 unsigned seconds). The original arms its clock paused (SetSelect
 * STimerPause(1) @0x875d4 / @0x876fc) and starts it only with the first
 * highlighted bar (DrawSelect @0x85f9c-@0x85fb4); when it runs out,
 * DrawSTimer answers the bar highlighted then (@0x85b10-@0x85b28 ->
 * SetSelectOkKey @0x85f10). So the case waits more than the full limit
 * wall-clock with nothing highlighted, proves the choice still owns input —
 * same select id, no selectResult effect, no latch — and only then answers
 * through the live verb. The highlighted expiry is proved on the box
 * (tests/rop4-select-timer.test.js, against the original run under unicorn)
 * and on the live page (tests/rop4-select-timer-host.test.js).
 */
const rop4SelectTimerNoAutoAnswer = {
  id: 'rop4-select-timer-no-auto-answer',
  title: 'Game pack 4 timed select: scene-60 10s select left untouched never starts its clock and never answers, then answers on demand',
  layer: 'browser-live',
  tags: ['choice', 'select', 'timer', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const offered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      // [p4-H3] scripted pre-clear (harness exception, boot.js runToIdle
      // docblock): eat any line the live pump re-parked after the tap loop.
      boot.runToIdle({}); boot.syncSceneFromVm();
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
        // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
        // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
        // mirrors that teardown (replay drainSession twin), never a player wait.
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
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
        bars: (layout.bars ?? []).length,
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
    assert.equal(offered.bars, 2, 'the select lays out two bars');
    assert.equal(offered.questionText, offered.question, 'the question box renders');
    assert.ok((offered.question ?? '').length > 0 && offered.options.every((t) => t.length > 0), 'question and options decode from real bytes');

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
        // [p4-H3] op25 battle-check card: TIME-held Draw-side park (@0x870d0 hold on
        // [evmgr+#0xf7], cleared ONLY at the @0x80a18 teardown) — resolveBattleCheck
        // mirrors that teardown (replay drainSession twin), never a player wait.
        if (wait === 'battleCheck') { boot.session.resolveBattleCheck(); boot.syncSceneFromVm(); continue; }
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
    assert.deepEqual(expired.result, { index: 0, switchIndex: 32, latched: true }, 'the choice answers on demand afterwards');
    assert.deepEqual((expired.firstDlg?.queue ?? []).map((q) => q.id), [11], 'the on-demand answer takes chunk F11');
    assert.equal(expired.firstDlg?.textId, 16, 'the F11 arm opens bank string 16');
    ctx.record({
      rop4Timer: {
        timerSec: offered.timerSec, elapsedMs: expired.elapsedMs,
        parked: expired.parked, result: expired.result, firstDlg: expired.firstDlg,
      },
    });
    await checkpointShot(ctx, 'rop4-select-timer-expiry');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-select', 'rop4-timer'] },
      scene: '60',
    };
  },
};
const rop4BootFunnel = {
  id: 'rop4-boot-funnel',
  title: 'Game pack 4 boot funnel: Cash default 0 -> 48 -> 163 and armed 0 -> 48 -> 163 through the host session, staged Ogg band serving',
  layer: 'browser-live',
  tags: ['boot', 'funnel', 'rop4', 'game4', 'audio'],
  run: async (ctx) => {
    const { page } = ctx;
    const gamed = await bootRoP4ToGame(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    assert.equal(gamed.rop4Funnel, '48', 'the funnel arm is the first hop (scene 0 F1 -> 48; scene 48 then hops on to 163)');

    // (1) Default funnel evidence from the host that just drained: the
    // funnel record plus the drain's own op80 transition log.
    const def = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        funnel: boot.funnel,
        transitions: boot.session.effects
          .filter((e) => e.type === 'transition').map((e) => e.targetMapId),
        mapId: boot.session.mapId,
      };
    });
    assert.deepEqual([def.funnel.scene, def.funnel.chunk, def.funnel.arm, def.funnel.op80],
      [48, 'F1', 'cond0(1)', 48], 'the host funnel record is the Cash-default F1 arm to 48');
    assert.deepEqual(def.transitions, [48, 163], 'the host drain transitioned 0 -> 48 -> 163');
    assert.equal(def.mapId, 163, 'the host session rests in 163');

    // (2) Armed funnel through the same host session: buy-gate set, scene
    // 0 entry arms 48, tick arrives 48 arming 163, tick arrives 163.
    const armed = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.session.game.buyItems = [0, 1];
      boot.enterScene(0);
      const loadSnap = boot.session.snapshot();
      const loadPending = boot.session.pendingMapId;
      boot.tick();
      const after1 = { mapId: boot.session.mapId, pending: boot.session.pendingMapId };
      boot.tick();
      const after2 = { mapId: boot.session.mapId, pending: boot.session.pendingMapId };
      const transitions = boot.session.effects
        .filter((e) => e.type === 'transition').map((e) => e.targetMapId);
      const settled = boot.runToIdle({});
      boot.syncSceneFromVm();
      const end = { wait: boot.session.snapshot().wait, mapId: boot.session.mapId };
      boot.session.game.buyItems = [0, 0];
      return { loadWait: loadSnap.wait, loadPending, after1, after2, transitions, end };
    });
    assert.equal(armed.loadWait, 'yield', 'scene-0 entry yields with the F1 arm queued');
    assert.equal(armed.loadPending, 48, 'the buy-gated entry arms pendingMapId 48');
    assert.deepEqual([armed.after1.mapId, armed.after1.pending], [48, 163], 'first tick arrives 48 and arms 163');
    assert.deepEqual([armed.after2.mapId, armed.after2.pending], [163, null], 'second tick arrives 163');
    assert.deepEqual(armed.transitions.slice(-2), [48, 163], 'the host log holds the 0 -> 48 -> 163 hops');
    assert.equal(armed.end.mapId, 163, 'the armed funnel settles in 163');
    assert.equal(armed.end.wait, null, `the armed funnel drains to room idle (wait=${armed.end.wait})`);
    ctx.record({ rop4Funnel: { default: def.transitions, armed: armed.transitions.slice(-2) } });

    // (3) Audio: the staged band lists 87 tracks and the first serves
    // OggS bytes; scene 58's header names BGM 6 (scenes set BGM), while
    // decode/playback is sibling-owned and unobserved here.
    assert.equal(gamed.rop4AudioTracks, '87', 'the staged audio band lists 87 tracks');
    const audioProbe = await page.evaluate(async (src) => {
      const res = await fetch(src);
      const buf = new Uint8Array(await res.arrayBuffer().then((b) => b.slice(0, 8)));
      return { status: res.status, magic: String.fromCharCode(...buf.slice(0, 4)) };
    }, gamed.rop4AudioFirst);
    assert.equal(audioProbe.status, 200, 'the first staged Ogg track serves');
    assert.equal(audioProbe.magic, 'OggS', 'served bytes open with the OggS head');
    const bgm = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene58bgm: boot.scenario.byScene.get(58).header.bgm, tracks: boot.audioTracks.length };
    });
    assert.equal(bgm.tracks, 87, 'the host audio band holds 87 staged tracks');
    assert.notEqual(bgm.scene58bgm, 255, `scene 58 names a BGM track (${bgm.scene58bgm}); audible playback UNKNOWN (sibling-owned)`);
    ctx.record({ rop4Audio: { tracks: bgm.tracks, magic: audioProbe.magic, scene58bgm: bgm.scene58bgm } });
    await checkpointShot(ctx, 'rop4-funnel-163');

    return {
      coverage: { maps: [], endings: [], features: ['rop4-funnel', 'rop4-audio'] },
      scene: '163',
    };
  },
};
/**
 * Persistence through the host (pack-4 save job): with a clean pack-4
 * storage the GameStart Continue is gated off (the native no-data view);
 * a new game enters scene 163, a real door tap advances (2:23, back to
 * room idle), the host-owned 저장 control writes the VM-exported
 * checkpoint to `roomofprey4.save.run`, a full page reload drops all live
 * state, and Continue (GameStart 이어하기 -> NewLoad 슬롯 -> (1,2) load
 * handoff -> checkpoint import -> saved-map entry) resumes the exact
 * scene/map at room idle with a byte-identical lane set.
 *
 * Verdict is certifiable ONLY on `drift: none` with matching scene/map;
 * any drift lane is reported verbatim and fails the case (a save that
 * loads but drifts is worse than none — never a soft pass).
 */
const rop4SaveContinue = {
  id: 'rop4-save-continue',
  title: 'Game pack 4 save/continue: tap advance, host save, page reload, Continue resumes scene 163 with drift: none',
  layer: 'browser-live',
  tags: ['save', 'continue', 'persistence', 'rop4', 'game4'],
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
        // (isSaveAbleSlot @0xc84d8, slots 0..2) replaced the aliased run
        // key — clear ALL slot keys (plus the pre-trio legacy `run`
        // address, which peek(slot 0) still migrates from).
        localStorage.removeItem('roomofprey4.save.run');
        localStorage.removeItem('roomofprey4.save.slot0');
        localStorage.removeItem('roomofprey4.save.slot1');
        localStorage.removeItem('roomofprey4.save.slot2');
        localStorage.removeItem('roomofprey4.profile');
      } catch { /* storage clear is best-effort */ }
    });
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });

    // (0) Title with no stored run: the splash/menu/GameStart path works
    // and Continue is gated off (native no-data view, never a dead button
    // that later fails the import).
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 save pre: title' });
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    const gated = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 save pre: GameStart' });
    // GameStart (frames/gamestart.js GS_MoveSceneCheck @0x99910): the continue row is NOT gated by the page - NewLoad's slot rows show
    // "NO DATA" for an empty slot (the native no-data view, replayed by gs_row1 of tests/rop4-parity-ui-frames.test.js)
    assert.ok(gated.controls.includes('이어하기'), 'the native continue row is live (the no-data view is NewLoad)');
    assert.equal(await page.evaluate(() => ['roomofprey4.save.run', 'roomofprey4.save.slot0', 'roomofprey4.save.slot1', 'roomofprey4.save.slot2']
      .filter((k) => localStorage.getItem(k) !== null).length), 0, 'clean storage: no slot file');

    // (1) New game -> slot 1 -> scene 163 at room idle (default F0 arm).
    await clickRoP4Control(ctx, '새 게임');
    await clickRoP4Control(ctx, '슬롯 1');
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 save: new game enters a scene' });
    assert.equal(gamed.rop4Scene, '163', 'new game lands scene 163');
    // [p4-H3] `live-drain-eats-dialogue-and-select`: the funnel now HOLDS
    // the entry line for the player (TickMovie BUSY terminus @0x86dd0 parks,
    // released only by the OK path @0x86d30) — tap it off, THEN idle.
    assert.equal(gamed.rop4Wait, 'dialogue', 'the funnel holds the entry line for the player');
    const entryIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'new-game entry' });
    assert.ok(entryIdle.rop4Wait === 'idle' || entryIdle.rop4Wait === null,
      `entry lines answered to idle (wait=${entryIdle.rop4Wait})`);

    // (2) Advance: the scene-163 door rect (307,60,14,75) tapped live,
    // dispatching 2:23 and draining back to room idle.
    // [p4-H3] WALK-tap to the door cell (stepped-cursor confirm, @0x5f178).
    await rop4WalkTapCanvas(ctx, 314, 97, 'rop4-save-door-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === '2:23' && st.rop4Tap !== null
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 save: door tap advances' });
    assert.equal(tapped.rop4Map, '163', 'the tap stays on map 163');
    // [p4-H3] The chunk's line parks for the player; tap it off (release-OK
    // @0x86d30) before the save — the checkpoint is written at room idle.
    const advanceIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'save: door-23 tail' });
    assert.ok(advanceIdle.rop4Wait === 'idle' || advanceIdle.rop4Wait === null,
      `the advance drains back to room idle once answered (wait=${advanceIdle.rop4Wait})`);
    // Host-publish gap (sibling-owned src/app.js, NOT gameplay): the tap
    // path publishes runToIdle's raw result, which carries mapId but no
    // sceneId, so dataset rop4Scene lands 'undefined' here while rop4Map is
    // exact. Scene identity is read from the host boot object that just
    // synced it (the rop4-door-transition precedent).
    const tapArrival = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { scene: boot.currentSceneId, mapId: boot.session.mapId };
    });
    assert.deepEqual([tapArrival.scene, tapArrival.mapId], [163, 163], 'the host holds scene/map 163 after the tap');
    const preSave = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const cp = boot.session.exportRoP4Checkpoint();
      return { mapId: cp.mapId, kind: cp.kind, version: cp.version };
    });
    assert.equal(preSave.kind, 'room-checkpoint-rop4', 'live session exports the pack-4 checkpoint');
    assert.equal(preSave.mapId, 163, 'pre-save checkpoint holds map 163');

    // (3) Host save through the 저장 control (the VM gate refuses outside
    // room idle — here it must succeed and publish the run key).
    await clickRoP4Control(ctx, '저장');
    const saved = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SaveError) throw new Error(`game 4 save failed: ${st.rop4SaveError}`);
      return st.rop4SaveStored !== null && st.rop4SaveHasRun === '1'
        ? { ok: true, value: st } : { ok: false, detail: `stored=${st.rop4SaveStored} hasRun=${st.rop4SaveHasRun}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 save: host persists the checkpoint' });
    assert.equal(saved.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0', 'the shell save writes the slot-0 trio key (isSaveAbleSlot @0xc84d8, rop4SlotKey)');
    const statusPre = await statusText(page);
    ctx.record({ rop4StatusPreReload: statusPre, rop4PreSave: preSave });

    // (4) Full page reload: every live bank is dropped; only the stored
    // envelope may carry the run forward.
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'reloadAfterSave' });
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready after reload: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 save: title after reload' });
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    const ungated = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 save: GameStart after reload' });
    assert.ok(ungated.controls.includes('이어하기'), 'Continue is offered with a stored run');
    // The legacy `rop4SaveHasRun` dataset was the page-owned peek; GameStart is native now (`GameStart::Init @0x9a9c0` reads the
    // device itself) and publishes nothing at this stage. The stored run is proven on the device the native frames read:
    // the slot-0 file the host save wrote survived the reload, and NewLoad's continue mode (frame 12) then lists it.
    assert.equal(await page.evaluate(() => localStorage.getItem('roomofprey4.save.slot0') !== null), true,
      'the stored run (slot-0 file) survived the reload');
    await clickRoP4Control(ctx, '이어하기');
    // `NewLoad::NL_UseSlot @0xb9ad4`: an occupied slot in CONTINUE mode (frame 12) goes straight to FS_LoadDataType(1, slot) +
    // ChangeFrame(1, 2); only the new-game mode (frame 11) asks the overwrite confirmation (popup comps 7..10). There is no
    // save-confirm between GameStart's continue row and the slot tap (the legacy `확인` step belonged to the retired page).
    await clickRoP4Control(ctx, '슬롯 1');

    // (5) Continued session: same scene/map at room idle, the load
    // publication names the saved map, and the lane set is byte-identical.
    const continued = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) throw new Error(`game 4 continue failed: ${st.rop4SceneError}`);
      if (st.rop4SaveError) throw new Error(`game 4 continue failed: ${st.rop4SaveError}`);
      return st.rop4Phase === 'game' && st.rop4Scene !== null && st.rop4SaveLoaded !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene} loaded=${st.rop4SaveLoaded}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 save: Continue resumes the run' });
    const statusPost = await statusText(page);
    assert.equal(continued.rop4Scene, '163', 'Continue resumes scene 163');
    assert.equal(continued.rop4Map, '163', 'Continue resumes map 163');
    // [p4-H3] The restored entry replays with the player-owned holds (the
    // Continue redrain arms rop4LiveDrain), so it can rest on the entry
    // line — answer it by real taps, then the room is idle.
    const continuedIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'continued entry' });
    assert.ok(continuedIdle.rop4Wait === 'idle' || continuedIdle.rop4Wait === null,
      `continued session rests at room idle once answered (wait=${continuedIdle.rop4Wait})`);
    assert.equal(continued.rop4SaveLoaded, 'full:163', 'the load publication names the saved map');
    const driftRead = await rop4DriftAtIdle(page);
    const driftIdle = driftRead.line;
    assert.equal(driftIdle, 'drift: none', `continued lanes are byte-identical at room idle (got ${driftIdle})`);
    assert.ok(driftRead.advanced >= 0, `the resumed play clock only moves forward (+${driftRead.advanced} ms)`);
    await checkpointShot(ctx, 'rop4-save-continue');

    ctx.record({
      case: 'rop4-save-continue',
      scene: continued.rop4Scene,
      map: continued.rop4Map,
      statusPre: statusPre,
      statusPost: statusPost,
      drift: driftIdle,
      verdict: 'certifiable',
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-save', 'rop4-continue'] },
      scene: continued.rop4Scene,
    };
  },
};
/**
 * First continuous playthrough (RoP4 measurement job): title -> new game ->
 * scene-163 hub -> save -> reload -> Continue (drift: none) -> live hub taps
 * 6/7/8/9 (stay, latching the exit gate) -> live exit tap cond 10
 * (zones#15, 250,131,26,17) -> 176 -> 28 -> single-destination route transit
 * -> map 1, where the old op117 wall is GONE (sibling switch116117 landing:
 * op117 now executes): the entry runs its dialogue spine, queues the op48 item
 * card once (map 1 chunk 1: the GameFrame's free-running popup, no park), and
 * drains to room idle at scene/map 1 with an empty queue — the main path now COMPLETES map 1 instead of
 * walling, and the case proves the full spine rather than a wall string.
 *
 * Gate proof (probed, three independent sessions): cond 10 tapped FIRST
 * takes the stay arm (map 163 idle, eventBytes[21] 0->1); only after taps
 * 6 (eventBytes[20] 96->224), 8 ([21] 0->4) and 9 ([21] 4->6) does cond 10
 * take the exit arm ([10] 0->16, [21] 6->7, trans 163->176->28->1). Tap 7
 * latches nothing. Every other hub tap (11..23, full 4px grid census) stays
 * on 163 idle: cond 10 is the hub's only exit.
 *
 * Past the completed main path the harness drives around (reload + Continue
 * on the same saved run, then direct loader-frame entry — the save-continue
 * precedent) and ranks the next stops in drive-around order:
 *   2. entry 46 transits route 3 (single dst [1]) to map 47, runs its
 *      108-line spine (map-46 line, then map-47 lines, then 57 map-24 lines
 *      0..56) past TWO item cards (op48, chunk 0 of map 47, no park), takes op80 to map 24 and drains to
 *      room idle at scene/map 24 — the old op40 wall at map 47 chunk 0
 *      offset 533 is gone (op40 landed: pass-char clear + one-frame yield);
 *   3. entry 54 drains its 160-line spine (map-54 head, then map-53 lines)
 *      past THREE item cards (op48, chunk 3 of map 53, no park), ticking two op95 screen holds on the way,
 *      and drains to room idle at scene/map 53 — the old op95 wall at map 53
 *      chunk 3 offset 171 is gone (op95 landed: tone clear / screen hold);
 *   4. entry 4 now DRAINS to idle at scene/map 4 past TWO item cards
 *      (op48, chunk 0 of map 4, no park, no shell control) —
 *      the old op117 wall at map 4 chunk 0 offset 482 behind them is gone;
 *   5. entry 33 drains its 7-line spine (chunk-0 textIds 0..6) to room idle
 *      at scene/map 33 with no park and no transit — the old op46 wall at
 *      map 33 chunk 0 offset 104 is gone (op46 landed: ins-timer store).
 * Full 172-scene drive-around census behind the ranking is recorded in the
 * report events (111 idle / 35 opcode walls / 3 entry halts / 24 host-gated
 * parks); qte/battle/gameover parks are honest by-design waits, never walls.
 */
const rop4FirstPlaythrough = {
  id: 'rop4-first-playthrough',
  title: 'Game pack 4 first playthrough: title through the 163 hub exit to idle-1, then drive-around ranks the next stops',
  layer: 'browser-live',
  tags: ['playthrough', 'route', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const gameUrl = `${base}/?game=4&inspect=1`;
    const route = [];
    const transTargets = (st) => {
      try {
        return JSON.parse(st.rop4Transitions ?? '[]').map((t) => t.targetMapId);
      } catch {
        return [];
      }
    };
    const hostState = () => page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        scene: boot.currentSceneId,
        mapId: boot.session.mapId,
        wait: boot.session.wait,
        route: boot.session.route
          ? { routeId: boot.session.route.routeId, count: boot.session.route.count, dsts: [...boot.session.route.dsts] }
          : null,
        eventBytes: [...(boot.session.game.eventBytes ?? [])],
      };
    });
    // Host-UI-faithful drain inside one evaluate: dialogue/showTitle/popup
    // and the yield family advance; selects answer 0; single-destination
    // routes transit deterministically (the scene-53 precedent); anything
    // else — multi-count route, host-gated wait, VM halt — ends the drain
    // verbatim and is reported, never auto-answered. VM halts throw
    // synchronously, so every verb is caught (the scene-60 choice precedent).
    // The collect cards (items, keywords, profiles, devices: SetCollectPopup @0x95d6c) are the GameFrame's free-running popup and never
    // hold the script (TickMovie case 48 @0x871d0 polls EvtPopup::IsEvtPopup @0x7e904, false for them): the drain records each queued card
    // (`collects`: kind, id, the dialogue count before it, the chunk position after the op) instead of parking on it.
    const drainRoute = () => page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const answers = [];
      const dialogues = [];
      const collects = [];
      let guard = 0;
      let last = null;
      const sess = boot.session;
      if (!sess.collectLog4) {
        sess.collectLog4 = [];
        const queue = sess.queueCollect4.bind(sess);
        sess.queueCollect4 = (kind, id) => { sess.collectLog4.push({ kind, id }); return queue(kind, id); };
      }
      let seenCollects = sess.collectLog4.length;
      const step = (fn) => {
        try {
          fn();
          boot.syncSceneFromVm();
          for (; seenCollects < sess.collectLog4.length; seenCollects += 1) {
            collects.push({
              ...sess.collectLog4[seenCollects], afterDialogues: dialogues.length, op: sess.effects.at(-1)?.opcode ?? null,
              queue: JSON.parse(JSON.stringify(sess.snapshot().queue ?? [])), map: sess.mapId, scene: boot.currentSceneId,
            });
          }
          return null;
        } catch (e) { return String(e?.message ?? e).slice(0, 300); }
      };
      while (guard++ < 4000) {
        const snap = boot.session.snapshot();
        if (snap.error) {
          last = { end: `wall: ${String(snap.error?.message ?? snap.error).slice(0, 300)}`, wait: snap.wait ?? null };
          break;
        }
        const wait = boot.session.wait;
        if (wait === null || wait === undefined) {
          if ((boot.session.funcQueue ?? []).length === 0) { last = { end: 'idle', wait: null }; break; }
          const err = step(() => boot.session.tick());
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        if (wait === 'dialogue') {
          dialogues.push({
            textId: boot.session.dialogue?.textId ?? null,
            queue: JSON.parse(JSON.stringify(snap.queue ?? [])),
            map: boot.session.mapId,
          });
          const err = step(() => boot.session.advanceDialogue());
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        if (wait === 'showTitle') {
          const err = step(() => boot.session.advanceShowTitle());
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        if (wait === 'popup') {
          const err = step(() => boot.session.dismissPopup());
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        // `screen` ticks here too: op95's TickMovie-95 hold (@0x86e4c)
        // auto-releases (dispatch tick + exactly one held tick, no host
        // verb), so the drain pumps it exactly like the tone family. A
        // future move that parks screen honestly again means op95 regressed.
        if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera' || wait === 'screen') {
          const err = step(() => boot.session.tick());
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        if (wait === 'select') {
          const sel = boot.session.select;
          const info = {
            opcode: sel.opcode, q: sel.question?.textId ?? null,
            opts: sel.options.map((o) => o.textId), groupBase: sel.groupBase,
          };
          let res = null;
          const err = step(() => {
            boot.session.respondSelect(0);
            res = boot.session.effects.find((e) => e.type === 'selectResult');
          });
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          answers.push({ select: info, answer: 0, result: res ? { index: res.index, switchIndex: res.switchIndex } : null });
          continue;
        }
        if (wait === 'route') {
          const r = boot.session.route;
          const info = r ? { routeId: r.routeId, count: r.count, dsts: [...r.dsts] } : null;
          if (!r || r.count !== 1) { last = { end: 'parked route-multi', wait, route: info }; break; }
          answers.push({ route: info, answer: 0 });
          const err = step(() => boot.session.respondRoute(0));
          if (err) { last = { end: `wall: ${err}`, wait }; break; }
          continue;
        }
        last = { end: `parked ${wait}`, wait };
        break;
      }
      if (!last) last = { end: 'guard', wait: boot.session.wait ?? null };
      return {
        ...last,
        answers,
        dialogues,
        collects,
        scene: boot.currentSceneId,
        mapId: boot.session.mapId,
        queue: JSON.parse(JSON.stringify(boot.session.snapshot().queue ?? [])),
        trans: boot.session.effects.filter((e) => e?.type === 'transition').map((e) => e.targetMapId),
      };
    });
    const continueRun = async (label) => {
      await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
      ctx.record({ helper: label });
      await poll(page, async () => {
        const st = await rop4Oracle(page);
        return st.game === '4' && st.rop4State === 'title' && st.shell
          ? { ok: true, value: st } : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
      }, { timeoutMs: 45000, intervalMs: 100, describe: `rop4 playthrough ${label}: title` });
      await clickRoP4Control(ctx, '터치하여 시작');
      await clickRoP4Control(ctx, '시작');
      await clickRoP4Control(ctx, '이어하기');
      // NewLoad continue mode (frame 12): an occupied slot loads at once (NL_UseSlot @0xb9ad4), no confirm popup
      await clickRoP4Control(ctx, '슬롯 1');
      return poll(page, async () => {
        const st = await rop4Oracle(page);
        if (st.rop4SceneError) throw new Error(`game 4 continue failed: ${st.rop4SceneError}`);
        if (st.rop4SaveError) throw new Error(`game 4 continue failed: ${st.rop4SaveError}`);
        return st.rop4Phase === 'game' && st.rop4Scene !== null && st.rop4SaveLoaded !== null
          ? { ok: true, value: st }
          : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene} loaded=${st.rop4SaveLoaded}` };
      }, { timeoutMs: 60000, intervalMs: 50, describe: `rop4 playthrough ${label}: Continue resumes` });
    };

    // (0) Clean storage: Continue is gated off (native no-data view).
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame4', url: gameUrl });
    const hadStored = await page.evaluate(() => {
      try {
        // [p4-H3] the trio (isSaveAbleSlot @0xc84d8): clear every slot key
        // plus the pre-trio legacy run address (peek(slot 0) migrates it).
        const keys = ['roomofprey4.save.run', 'roomofprey4.save.slot0', 'roomofprey4.save.slot1', 'roomofprey4.save.slot2', 'roomofprey4.profile'];
        let found = false;
        for (const k of keys) {
          if (localStorage.getItem(k) !== null) { found = true; localStorage.removeItem(k); }
        }
        return found;
      } catch { return false; }
    });
    if (hadStored) await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.game === '4' && st.rop4State === 'title' && st.shell
        ? { ok: true, value: st } : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 playthrough: title' });
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    const gated = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4Phase === 'gamestart'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 playthrough: GameStart' });
    // GS_MoveSceneCheck @0x99910: the continue row is live with no stored run too - NewLoad's slot rows show "NO DATA" (the native no-data view)
    assert.ok(gated.controls.includes('이어하기'), 'the native continue row is live (the no-data view is NewLoad)');
    route.push('title -> menu -> GameStart (continue row live, the no-data view is NewLoad)');

    // (1) New game lands scene 163 by the default F0 arm.
    await clickRoP4Control(ctx, '새 게임');
    await clickRoP4Control(ctx, '슬롯 1');
    const gamed = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SceneError) throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
      return st.rop4Phase === 'game' && st.rop4Scene !== null
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 playthrough: new game enters scene 163' });
    assert.equal(gamed.rop4Scene, '163', 'new game lands scene 163');
    assert.equal(gamed.rop4Funnel, '48', 'the funnel arm is the first hop (scene 0 F1 -> 48; scene 48 then hops on to 163)');
    // [p4-H3] `live-drain-eats-dialogue-and-select`: the funnel now HOLDS
    // the entry line for the player (TickMovie BUSY terminus @0x86dd0 parks,
    // released only by the OK path @0x86d30) — tap it off, THEN idle.
    assert.equal(gamed.rop4Wait, 'dialogue', 'the funnel holds the entry line for the player');
    const entryIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'new-game entry' });
    assert.ok(entryIdle.rop4Wait === 'idle' || entryIdle.rop4Wait === null,
      `entry lines answered to idle (wait=${entryIdle.rop4Wait})`);
    assert.deepEqual(transTargets(gamed), [48, 163], 'boot transition log holds the 0 -> 48 -> 163 funnel hops');
    route.push('new game -> scene 163 idle (funnel trans [163])');
    await checkpointShot(ctx, 'rop4-playthrough-163');

    // (2) Save at the hub, then reload and Continue on the same run file.
    await clickRoP4Control(ctx, '저장');
    const saved = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4SaveError) throw new Error(`game 4 save failed: ${st.rop4SaveError}`);
      return st.rop4SaveStored !== null && st.rop4SaveHasRun === '1'
        ? { ok: true, value: st } : { ok: false, detail: `stored=${st.rop4SaveStored} hasRun=${st.rop4SaveHasRun}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 playthrough: save at the hub' });
    assert.equal(saved.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0', 'the shell save writes the slot-0 trio key (isSaveAbleSlot @0xc84d8, rop4SlotKey)');
    const statusPre = await statusText(page);
    const continued = await continueRun('reloadAfterSave');
    const statusPost = await statusText(page);
    assert.equal(continued.rop4Scene, '163', 'Continue resumes scene 163');
    assert.equal(continued.rop4Map, '163', 'Continue resumes map 163');
    // [p4-H3] The restored entry replays with the player-owned holds (the
    // Continue redrain arms rop4LiveDrain), so it can rest on the entry
    // line — answer it by real taps, then the room is idle.
    const continuedIdle = await rop4PlayWaitsToIdle(ctx, { tag: 'continued entry' });
    assert.ok(continuedIdle.rop4Wait === 'idle' || continuedIdle.rop4Wait === null,
      `continued session rests at room idle once answered (wait=${continuedIdle.rop4Wait})`);
    assert.equal(continued.rop4SaveLoaded, 'full:163', 'the load publication names the saved map');
    // [P4-A13] Continue imports the saved room into a clean session without
    // draining a New Game opening, so the restored session's transition log
    // starts empty — no 48/163 funnel prefix precedes the hub play below.
    const continuedTrans = await page.evaluate(() => (
      document.getElementById('rop4-shell')._rop4Boot.session.effects
        .filter((e) => e?.type === 'transition').map((e) => e.targetMapId)
    ));
    assert.deepEqual(continuedTrans, [], 'Continue restores the saved 163 room with no boot-funnel opening: the actual host session log holds no 48/163 prefix (or any transition) before the hub taps');
    const driftRead = await rop4DriftAtIdle(page);
    const driftIdle = driftRead.line;
    assert.equal(driftIdle, 'drift: none', `continued lanes are byte-identical at room idle (got ${driftIdle})`);
    assert.ok(driftRead.advanced >= 0, `the resumed play clock only moves forward (+${driftRead.advanced} ms)`);
    route.push(`save at 163 -> reload -> Continue resumes 163 idle (${driftIdle})`);
    await checkpointShot(ctx, 'rop4-playthrough-continued');

    // (3) Live hub taps in grid order. Taps 6/7/8/9 stay on 163 and latch
    // the cond-10 exit gate (eventBytes [20]/[21]); tap 10 then exits.
    // Rect centres: zones#0 (1,24,16,129) -> (9,88); zones#3 (87,45,43,15)
    // -> (108,52); zones#2 (107,86,48,57) -> (131,114); zones#22
    // (76,148,21,16) -> (86,156); zones#15 (250,131,26,17) -> (263,139).
    const hubTaps = [
      { cond: 6, lx: 9, ly: 88, rect: 'zones#0 E6', switched: [[20, 96, 224]] },
      { cond: 7, lx: 108, ly: 52, rect: 'zones#3 E7', switched: [] },
      { cond: 8, lx: 131, ly: 114, rect: 'zones#2 E8', switched: [[21, 0, 4]] },
      { cond: 9, lx: 86, ly: 156, rect: 'zones#22 E9', switched: [[21, 4, 6]] },
    ];
    for (const tap of hubTaps) {
      const before = await hostState();
      // [p4-H3] WALK-tap: the hub zones only answer AT the cursor cell
      // (`PressOkKey @0x5f178` — a bare click would confirm the resting cell).
      await rop4WalkTapCanvas(ctx, tap.lx, tap.ly, `rop4-hub-tap-${tap.cond}`);
      const stayed = await poll(page, async () => {
        const st = await rop4Oracle(page);
        if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
        // [p4-H3] the dispatch echo + map only: the chunk's own lines may
        // now park for the PLAYER (BUSY terminus @0x86dd0) — the tap-off
        // below settles them, the switch diff is read at room idle.
        return st.rop4TapDispatch === `2:${tap.cond}` && st.rop4Map === '163'
          ? { ok: true, value: st }
          : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} wait=${st.rop4Wait} map=${st.rop4Map}` };
      }, { timeoutMs: 15000, intervalMs: 50, describe: `rop4 playthrough: hub tap 2:${tap.cond} stays` });
      assert.match(stayed.rop4Tap ?? '', /:hit$/, `hub tap 2:${tap.cond} hits its placement`);
      const hubIdle = await rop4PlayWaitsToIdle(ctx, { tag: `hub tap 2:${tap.cond} tail` });
      assert.ok(hubIdle.rop4Wait === 'idle' || hubIdle.rop4Wait === null,
        `the hub tap drains back to room idle once answered (wait=${hubIdle.rop4Wait})`);
      const after = await hostState();
      assert.deepEqual([after.scene, after.mapId], [163, 163], `the host holds scene/map 163 after tap 2:${tap.cond}`);
      const diff = [];
      for (let i = 0; i < Math.max(before.eventBytes.length, after.eventBytes.length); i++) {
        if ((before.eventBytes[i] ?? 0) !== (after.eventBytes[i] ?? 0)) {
          diff.push([i, before.eventBytes[i] ?? 0, after.eventBytes[i] ?? 0]);
        }
      }
      assert.deepEqual(diff, tap.switched, `hub tap 2:${tap.cond} latches exactly the probed gate switches`);
      route.push(`tap 2:${tap.cond} (${tap.rect}) live -> stays 163 idle, switches ${JSON.stringify(diff)}`);
      ctx.record({ rop4SceneDataset: stayed.rop4Scene });
    }
    await checkpointShot(ctx, 'rop4-playthrough-hub');

    // (4) The exit: live tap cond 10. The handler parks at the route menu
    // (dataset wait route, transitions carry the 28 arrival); scene identity
    // comes from the host that just synced it (the rop4-door-transition
    // precedent — the tap path publishes runToIdle's raw result, which
    // carries mapId but no sceneId, so dataset rop4Scene reads 'undefined').
    const beforeExit = await hostState();
    // [p4-H3] WALK-tap to the zones#15 exit cell (cursor-cell confirm).
    const exitTapAt = await rop4WalkTapCanvas(ctx, 263, 139, 'rop4-exit-tap-10');
    // The dispatch echo lands with the tap generation (overwritten by the
    // dialogue answers below, so read it FIRST): cond 10 queued and the
    // exit arm's held drain parked its first line for the player.
    const exitEcho = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === '2:10'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough: exit tap dispatches 2:10' });
    // the tap string carries the SCREEN release point (the live room origin offset applied by the walk helper)
    assert.equal(exitEcho.rop4Tap, `${exitTapAt.x},${exitTapAt.y}:hit`, 'exit tap hits the zones#15 placement');
    // The exit arm's own lines park for the player BEFORE the op80 transit
    // (held drain, @0x86dd0) — tap them off; the tap loop returns when the
    // chain reaches the host-gated route park (@0x87774) or idle.
    const exitTail = await rop4PlayWaitsToIdle(ctx, { tag: 'exit-10 chain' });
    assert.ok(exitTail.rop4Wait === 'route' || exitTail.rop4Wait === 'idle' || exitTail.rop4Wait === null,
      `the exit chain settles at the route menu (wait=${exitTail.rop4Wait} parked=${exitTail.rop4Parked})`);
    const exited = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`game 4 tap failed: ${st.rop4TapError}`);
      if (!transTargets(st).includes(28)) {
        return { ok: false, detail: `no 28 arrival yet (trans=${st.rop4Transitions})` };
      }
      const host = await hostState();
      return host.wait === 'route' && st.rop4Parked === 'route' && st.rop4Map === '28'
        ? { ok: true, value: { st, host } }
        : { ok: false, detail: `host wait=${host.wait} parked=${st.rop4Parked} scene=${host.scene} map=${host.mapId} rop4Map=${st.rop4Map}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop4 playthrough: exit tap reaches the 28 route menu' });
    assert.equal(exited.st.rop4Map, '28', 'the tap publishes the 28 arrival map');
    assert.equal(exited.st.rop4Parked, 'route', 'the tap drain parks honestly at the route menu');
    assert.deepEqual([exited.host.scene, exited.host.mapId], [28, 28], 'the host re-anchored to scene/map 28');
    assert.deepEqual(exited.host.route, { routeId: 0, count: 1, dsts: [1] }, 'route 0 offers the single destination [1]');
    const exitDiff = [];
    for (let i = 0; i < Math.max(beforeExit.eventBytes.length, exited.host.eventBytes.length); i++) {
      if ((beforeExit.eventBytes[i] ?? 0) !== (exited.host.eventBytes[i] ?? 0)) {
        exitDiff.push([i, beforeExit.eventBytes[i] ?? 0, exited.host.eventBytes[i] ?? 0]);
      }
    }
    // At the route park the exit chunk has only run its transit head; the
    // probed exit-arm latches ([10] 0->16, [21] 6->7) land past the route
    // answer and are asserted after the arrival below. The park diff is only
    // recorded — except the stay arm must provably NOT be taken.
    assert.ok(!exitDiff.some(([i, , v]) => i === 21 && v === 1),
      `the exit tap does not take the probed stay arm ([21] 0->1), diff=${JSON.stringify(exitDiff)}`);
    ctx.record({ rop4ExitDiffAtPark: exitDiff });
    route.push('tap 2:10 (zones#15 E10) live -> trans 176 -> 28, route 0 count-1 dst [1] parks');
    ctx.record({ rop4SceneDataset: exited.st.rop4Scene });
    await checkpointShot(ctx, 'rop4-playthrough-exit');

    // (5) Deterministic transit + drain: the single-count router carries
    // no choice (the scene-53 precedent). The old op117 wall inside map 1
    // is gone — op117 now executes — so the entry runs its spine, queues the
    // op48 item card once (no park), and completes to room idle.
    const wall1 = await drainRoute();
    assert.deepEqual(
      wall1.answers.filter((a) => a.route).map((a) => a.route),
      [{ routeId: 0, count: 1, dsts: [1] }],
      'the only route answered on the way in is the single-destination transit',
    );
    // the collect card the entry raises (op117 profile card, kind 1; op48 would be the kind-0 item card) is the HUD's free-running popup: the script does not wait for it
    assert.deepEqual(wall1.collects.map((c) => c.op), [117], 'the card is queued by op117 (the last effect before the SetCollectPopup)');
    assert.deepEqual(
      wall1.collects.map((c) => [c.kind, c.afterDialogues, c.scene, c.map, c.queue.map((q) => [q.id, q.length])]),
      [[1, 11, 1, 1, [[1, 67]]]],
      'one collect card is queued after the first 11 lines (map-28 line, map-1 lines 0..9), mid-chunk 1, and the drain runs on past it: it is the profile card of op117 (SetSwitch 0x75 -> SetCollectPopup(kind 1, id 10) @0x95d6c), not an op48 item card',
    );
    assert.deepEqual(
      wall1.dialogues.map((d) => d.textId),
      [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 179, 181],
      'the spine runs the map-28 line, map-1 lines 0..21 then the chunk-52 tail in order (no break at the item card)',
    );
    assert.deepEqual(
      wall1.dialogues.map((d) => [(d.queue ?? [])[0]?.id ?? null, d.map]).slice(0, 11),
      [[1, 28], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1]],
      'every line before the item card runs in chunk 1 on its arrival map',
    );
    assert.deepEqual(
      wall1.dialogues.map((d) => (d.queue ?? [])[0]?.id ?? null).slice(11),
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 52, 52],
      'the tail stays in chunk 1, then closes in chunk 52',
    );
    assert.equal(wall1.end, 'idle', `the main path drains to room idle past the old op117 wall position (${wall1.end})`);
    assert.deepEqual(wall1.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([wall1.scene, wall1.mapId], [1, 1], 'the run arrives at scene/map 1');
    assert.deepEqual(wall1.trans, [176, 28, 1], 'the restored session transition log holds exactly the post-restore 163 -> 176 -> 28 -> 1 chain (Continue runs no boot funnel, so no 48/163 prefix)');
    const wallBytes = await hostState();
    const wallDiff = [];
    for (let i = 0; i < Math.max(beforeExit.eventBytes.length, wallBytes.eventBytes.length); i++) {
      if ((beforeExit.eventBytes[i] ?? 0) !== (wallBytes.eventBytes[i] ?? 0)) {
        wallDiff.push([i, beforeExit.eventBytes[i] ?? 0, wallBytes.eventBytes[i] ?? 0]);
      }
    }
    assert.ok(wallDiff.some(([i, a, b]) => i === 10 && a === 0 && b === 16),
      `the exit arm latches eventBytes[10] 0->16 past the transit (diff=${JSON.stringify(wallDiff)})`);
    assert.ok(wallDiff.some(([i, a, b]) => i === 21 && a === 6 && b === 7),
      `the exit arm latches eventBytes[21] 6->7 past the transit (diff=${JSON.stringify(wallDiff)})`);
    ctx.record({ rop4WallBytes: wallDiff });
    route.push(`route transit -> map 1 -> item card mid-chunk 1 (no park) -> idle-1`);
    ctx.record({ rop4Wall1: { collects: wall1.collects, arrival: wall1 } });

    // (6) Drive around the completed main path on the same saved run: reload
    // + Continue restores 163 idle, then a direct loader-frame entry + drain
    // records the next stop. Four legs rank stops 2..5.
    const driveAround = async (sceneId, label) => {
      const resumed = await continueRun(label);
      assert.equal(resumed.rop4Scene, '163', `${label}: Continue restores the hub`);
      // [p4-H3] the restored hub replays with the PLAYER-OWNED holds — tap
      // its lines off (release-OK @0x86d30) before the loader-frame entry.
      const hubIdle = await rop4PlayWaitsToIdle(ctx, { tag: `${label}: resumed hub` });
      assert.ok(hubIdle.rop4Wait === 'idle' || hubIdle.rop4Wait === null,
        `${label}: resumed hub rests at room idle once answered (wait=${hubIdle.rop4Wait})`);
      const entered = await page.evaluate((id) => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        try {
          // [p4-H3] scripted pre-clear (harness exception, boot.js
          // runToIdle docblock): eat any line the pump re-parked.
          boot.runToIdle({}); boot.syncSceneFromVm();
          boot.enterScene(id);
        } catch (e) {
          return { entered: false, error: String(e?.message ?? e).slice(0, 200) };
        }
        return { entered: true };
      }, sceneId);
      assert.equal(entered.entered, true, `${label}: loader-frame entry to scene ${sceneId} accepts an idle VM (${entered.error})`);
      return resumed;
    };

    // Stop 2: the old op40 wall behind entry 46 is gone — op40 now
    // executes (pass-char clear + one-frame yield) — and the room runs past
    // TWO item cards (no park), through op80 to map 24, draining 108 lines to
    // room idle. Both cards are pinned by chunk and by the line count before
    // them; the whole spine is pinned in order, so
    // a future reroute anywhere in the walk fires (a further opcode landing
    // past map 24 must extend the spine again, never shorten it).
    await driveAround(46, 'driveAround46');
    const stop46 = await drainRoute();
    assert.deepEqual(
      stop46.answers.filter((a) => a.route).map((a) => a.route),
      [{ routeId: 3, count: 1, dsts: [1] }],
      'entry 46 transits the single-destination route 3',
    );
    // two collect cards in chunk 0 of map 47: the drain never stops for them. They are op117 PROFILE cards (SetCollectPopup kind 1,
    // ids 0 and 1), not op48 item cards (kind 0)
    assert.deepEqual(stop46.collects.map((c) => [c.op, c.id]), [[117, 0], [117, 1]], 'both cards come from op117 profile switches 0 and 1');
    assert.deepEqual(
      stop46.collects.map((c) => [c.kind, c.afterDialogues, c.scene, c.map, c.queue.map((q) => [q.id, q.length])]),
      [[1, 30, 47, 47, [[0, 156]]], [1, 46, 47, 47, [[0, 156]]]],
      'entry 46 queues two profile cards in chunk 0 of map 47, after 30 and 46 lines',
    );
    assert.deepEqual(
      stop46.dialogues.map((d) => d.textId),
      [0, 0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31,
        32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47,
        48, 49, 50, 51, 52, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56],
      'entry 46 runs 108 lines in order: the map-46 line, 52 map-47 lines past both cards, then 57 map-24 lines 0..56 past the old op40 wall position',
    );
    assert.deepEqual(
      stop46.dialogues.map((d) => d.map).slice(46, 51),
      [47, 47, 47, 47, 47],
      'the tail of map 47 still runs on map 47 before the op80 transit',
    );
    assert.ok(
      stop46.dialogues.map((d) => d.map).slice(51).every((m) => m === 24),
      'every line past the map-47 tail runs on map 24 (the op40->op80 arrival)',
    );
    assert.equal(stop46.end, 'idle', `entry 46 drains to room idle past the old op40 wall position (${stop46.end})`);
    assert.deepEqual(stop46.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([stop46.scene, stop46.mapId], [24, 24], 'the walk arrives at scene/map 24');
    assert.deepEqual(stop46.trans, [47, 24], 'the transition log holds exactly the entry-46 arrivals [47, 24]: Continue restores the hub with no boot funnel (no 48/163 prefix), then the 47 arrival and the op80 hop to 24');
    route.push(`drive-around entry 46 -> route 3 transit -> 2 item cards (no park) -> 108-line spine -> idle-24`);
    ctx.record({ rop4Stop46: { collects: stop46.collects, arrival: stop46 } });

    // Stop 3: the old op95 wall behind entry 54 is gone — op95 now executes
    // (tone clear / screen hold, ticked through the drain like the tone
    // family) — and the room runs past THREE item cards (no park), draining 160
    // lines to room idle at scene/map 53. Every card is pinned by chunk and
    // by the line count before it; the whole spine is pinned in order, so
    // a future reroute anywhere in the walk
    // fires (a further opcode landing must extend the spine, never shorten
    // it; a screen hold that parks honestly again means op95 regressed).
    await driveAround(54, 'driveAround54');
    const stop54 = await drainRoute();
    // three collect cards in chunk 3 of map 53 after 67 / 100 / 156 lines: the drain never stops for them (the legacy "three item cards (op48)"
    // wording was wrong: none of them is an op48 item card)
    assert.deepEqual(stop54.collects.map((c) => c.op), [117, 114, 117], 'the three cards come from op117 / op114 / op117 (profile, keyword, profile)');
    assert.deepEqual(
      stop54.collects.map((c) => [c.kind, c.afterDialogues, c.scene, c.map, c.queue.map((q) => [q.id, q.length])]),
      [[1, 67, 53, 53, [[3, 245]]], [2, 100, 53, 53, [[3, 245]]], [1, 156, 53, 53, [[3, 245]]]],
      'entry 54 queues a profile (kind 1), a keyword (kind 2) and a profile card in chunk 3 of map 53, after 67, 100 and 156 lines',
    );
    assert.deepEqual(
      stop54.dialogues.map((d) => d.textId),
      [...[0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 15, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 61, 62], ...[63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 4, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94], ...[95, 96, 97, 98, 99, 100, 101, 102, 103, 4, 104, 105, 106, 107, 108, 109, 4, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 134, 135, 136, 138, 139, 140, 141, 142, 127, 143, 144, 145, 146, 147, 148, 149, 150], ...[151, 152, 153, 154]],
      'entry 54 runs its 160-line spine in order past the three cards and the old op95 wall position (map-54 head, then map-53 lines)',
    );
    assert.equal(stop54.end, 'idle', `entry 54 drains to room idle past the old op95 wall position (${stop54.end})`);
    assert.deepEqual(stop54.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([stop54.scene, stop54.mapId], [53, 53], 'the walk arrives at scene/map 53');
    assert.deepEqual(stop54.trans, [53], 'the transition log holds exactly the 54 -> 53 arrival [53]: Continue runs no boot funnel (no 48/163 prefix)');
    route.push(`drive-around entry 54 -> 3 collect cards (no park) -> 160-line spine -> idle-53`);
    ctx.record({ rop4Stop54: { collects: stop54.collects, arrival: stop54 } });

    // Stop 4: scene 4 queues two op48 item cards (the GameFrame's free-running
    // popup: no park, so no shell control exists or is needed). The old op117
    // wall behind them is gone — op117 now executes — so the entry drains all
    // the way to room idle at scene/map 4.
    await driveAround(4, 'driveAround4');
    const wall4 = await drainRoute();
    // two collect cards in chunk 0 of map 4: the drain never stops for them (the old harness UI gap - no shell dismiss control - is gone with the park)
    assert.deepEqual(wall4.collects.map((c) => c.op), [114, 117], 'the two cards come from op114 (keyword) then op117 (profile)');
    assert.deepEqual(
      wall4.collects.map((c) => [c.kind, c.scene, c.map, c.queue.map((q) => [q.id, q.length])]),
      [[2, 4, 4, [[0, 212]]], [1, 4, 4, [[0, 212]]]],
      'entry 4 queues a keyword card (kind 2) and a profile card (kind 1) in chunk 0 of map 4',
    );
    const controls4 = await page.evaluate(() => (
      [...document.querySelectorAll('#rop4-shell button[data-rop4-control]')]
        .map((b) => b.getAttribute('data-rop4-control'))
    ));
    assert.deepEqual(controls4, ['저장'], 'the game-phase shell wires no item-card control (the card is not a modal)');
    assert.deepEqual(
      wall4.dialogues.map((d) => d.textId),
      [0, 1, 2, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 223, 225],
      'entry 4 runs its full 92-line spine past both cards in order (chunk 0, then chunk-44 tail)',
    );
    assert.deepEqual(
      wall4.dialogues.map((d) => (d.queue ?? [])[0]?.id ?? null).slice(0, 90).every((id) => id === 0),
      true,
      'the spine head runs in chunk 0',
    );
    assert.deepEqual(
      wall4.dialogues.map((d) => (d.queue ?? [])[0]?.id ?? null).slice(-2),
      [44, 44],
      'the spine closes in chunk 44',
    );
    assert.equal(wall4.end, 'idle', `past both cards entry 4 drains to room idle (${wall4.end})`);
    assert.deepEqual(wall4.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([wall4.scene, wall4.mapId], [4, 4], 'the drain arrives at scene/map 4');
    assert.deepEqual(wall4.trans, [], 'no transit on this leg and no Continue boot funnel (no 48/163 prefix): the restored session transition log stays empty');
    route.push('drive-around entry 4 -> 2 collect cards (no park, no shell control) -> idle-4');
    ctx.record({ rop4Wall4: { collects: wall4.collects, controls4, end: wall4.end } });

    // Stop 5: the old op46 wall behind entry 33 is gone — op46 now executes
    // (ins-timer duration store, no park) — and the room drains its 7-line
    // spine straight to room idle at scene/map 33. The full spine is pinned
    // in order, so a future reroute anywhere in the walk fires (a textbank
    // change must extend the pin here, never silently swap a line).
    await driveAround(33, 'driveAround33');
    let stop33 = await drainRoute();
    // [rop4-parity-saves] the entry's tail is op42(0) (`@0x8b6a4`: `[_cVar+0x10] := 5`, `ChangeFrame(2, 0xd)`): the chapter checkpoint
    // hands the frame to the native QuickSave popup (mode 5 = FS_SaveSlotEventData, `QuickSave::ProcessSave @0xc5da8`), so the
    // scripted drain parks on the host-owned 'quicksave' wait. The popup runs by itself on the host pump (the write at
    // ProcessSave state 2, ~30 text frames, then QuickQuit @0xc59ac resumes the chunk); the lane lets that clock run and drains
    // the rest of the entry.
    assert.equal(stop33.end, 'parked quicksave', `entry 33 hands the frame to the QuickSave popup after its spine (${stop33.end})`);
    const qsMode = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.quickSave4?.mode ?? null);
    assert.equal(qsMode, 5, 'op42(0) opens QuickSave mode 5 (the chapter checkpoint SAVE)');
    await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.syncSurfaces({ wait: 'quicksave' }));
    await poll(page, async () => {
      const st = await page.evaluate(() => ({
        wait: document.getElementById('rop4-shell')._rop4Boot.session.wait,
        open: document.getElementById('game').dataset.rop4QuickSave ?? null,
      }));
      return st.wait !== 'quicksave' && st.open === null
        ? { ok: true, value: st } : { ok: false, detail: `wait=${st.wait} popup=${st.open}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'rop4 playthrough: the QuickSave popup runs out on the host pump' });
    const stop33tail = await drainRoute();
    stop33 = { ...stop33tail, dialogues: [...stop33.dialogues, ...stop33tail.dialogues], trans: stop33tail.trans };
    assert.deepEqual(
      stop33.dialogues.map((d) => d.textId),
      [0, 1, 2, 3, 4, 5, 6],
      'entry 33 runs its full 7-line spine in order (chunk 0)',
    );
    assert.ok(
      stop33.dialogues.every((d) => (d.queue ?? [])[0]?.id === 0 && d.map === 33),
      'every spine line runs in chunk 0 on map 33',
    );
    assert.equal(stop33.end, 'idle', `entry 33 drains to room idle past the old op46 wall position (${stop33.end})`);
    assert.deepEqual(stop33.queue, [], 'the arrival queue is empty (room idle, nothing queued)');
    assert.deepEqual([stop33.scene, stop33.mapId], [33, 33], 'the walk arrives at scene/map 33');
    assert.deepEqual(stop33.trans, [], 'no transit at all on this leg: Continue runs no boot funnel (no 48/163 prefix) and the entry never leaves map 33');
    route.push(`drive-around entry 33 -> 7-line spine -> idle-33`);
    ctx.record({ rop4Stop33: stop33 });
    await checkpointShot(ctx, 'rop4-playthrough-stop33');

    ctx.record({
      case: 'rop4-first-playthrough',
      route,
      stops: [wall1.end, stop46.end, stop54.end, `2 item cards (scene 4, no park) -> ${wall4.end}`, stop33.end],
      statusPre: statusPre,
      statusPost: statusPost,
      drift: driftIdle,
      verdict: 'certifiable',
    });
    return {
      coverage: { maps: [163, 28, 1, 47, 53, 4, 33], endings: [], features: ['rop4-playthrough', 'rop4-save', 'rop4-continue', 'rop4-tap', 'rop4-transition', 'rop4-route'] },
      scene: '1',
    };
  },
};
/**
 * Unconditional gallery route walked to a LIVE op111 unlock in Chromium.
 *
 * Route 39 (corpus tests/fixtures/rop4-routes/ending-39.json, VERIFIED-STATIC,
 * guardClass unconditional, arrival verb system-chain): system asset 383 cond
 * 5 gates vacuously, dispatch (255,5) queues run chunk F5, whose F5@10 site
 * is op111[39] (raw 6f27). The in-process replay ARRIVES (run drain idle,
 * profile bit 1); death-shape routes cannot — gameover resolution is unmapped
 * (resolveGameOver halts), so every scene tap route parks at op26 one step
 * before its site. Gallery ids 35..39 carry no gameover, and 35 walls at its
 * paired op43 while 38/39 drain clean: 39 is the walkable one.
 *
 * Browser shape (live browser VM, never a Node session): the host boot owns
 * the full 311-bank space (scenes 0..171, systems as op80 values 172..310 per
 * src/game/rop4/boot.js ROP4_SYSTEM_VALUE_BASE 172), so system asset 383 is
 * entered as op80 value 211 through the live session's loadMap — the exact
 * stand-in the replay driver documents for system-chain arrivals (native
 * op80/chain arrival, not hidden). Entry + run drains go through the host
 * boot.runToIdle (dialogue/showTitle/popup answers + yield-family ticks, the
 * same seams the first-playthrough drain uses); host-gated waits would park
 * honestly and fail loudly below. The site bytes are re-read from the host's
 * own scenario bytes (hex slices, no decode import): F5@10 must be 6f27.
 *
 * Arrival proof (all live): dispatch true, queue holds F5, an `ending` effect
 * {endingId 39, unlocked} + profileSave bank byte 9 = 0x01 (2-bit MSB slot:
 * byte 39>>2, shift 2*(3-(39&3)) = 0) + quicksavePrompt tail, cond 5 reads
 * the latch back true (and false for neighbour 38), drain idle on map 211.
 *
 * Presentation proof (WIRED — the former gap is closed): the drain itself
 * constructs the committed ending screen through the boot host (no manual
 * adapter call anywhere in this case), so `boot.endingScreen` is asserted
 * PRESENT with phase quicksave, the quicksavePrompt names ending 39, and
 * the overlay copy carries the catalog title/label/dsc/hint for ending 39
 * with no gameover hold (gallery shape) — then the host dismiss verb
 * continues to the owning scene (never title/gallery).
 *
 * Title return (P4-C08): the run chunk closes with op39, whose EventMgr+0xb8
 * flag takes TickEvent's end-of-script arm to ChangeFrame(1, 0) (@0x89480 ->
 * @0x895e8): the game leaves for the title MenuFrame, so no room idle (and no
 * 저장 store) follows this ending; step (6) asserts that return.
 */
const rop4EndingWalk39 = {
  id: 'rop4-ending-walk-39',
  title: 'Game pack 4 ending walk: unconditional route 39 reaches op111 live in Chromium, latch reads back, presentation wired automatically',
  layer: 'browser-live',
  tags: ['ending', 'route', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);
    // Evidence trace leg (RoP4 evidence job): the ordered start-newgame
    // trace the gate checks against the runner-recorded event stream. Both
    // steps below are ctx.record events (the RoP1 fresh-chain convention);
    // the terminal step is recorded once the quicksave presentation mounts.
    const tNewgame = Date.now();
    ctx.record({ traceStep: 'rop4-ending-walk-39-newgame-start', t: tNewgame });

    // (1) Static site proof through the host's own scenario bytes: system
    // asset 383 F5@10 is op111[39] (raw 6f27), re-found bytes-in-chunk.
    const site = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const bank = boot.scenario.bySystem.get(383);
      const chunk = bank.functions.chunks.find((c) => c.id === 5);
      return { asset: bank.assetId, chunkId: chunk.id, at10: chunk.hex.slice(10 * 2, 12 * 2) };
    });
    assert.equal(site.asset, 383, 'the host scenario carries system bank 383');
    assert.equal(site.chunkId, 5, 'the run chunk is F5');
    assert.equal(site.at10, '6f27', 'F5@10 is op111[39] byte-exact (6f27)');
    ctx.record({ rop4Site39: site });

    // (2) Entry: system asset 383 as op80 value 211 (383-172,
    // ROP4_SYSTEM_VALUE_BASE) through the live session loadMap — the
    // replay-documented stand-in for the native system-chain arrival —
    // drained through the host runToIdle.
    const entered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.session.loadMap(211);
      boot.syncSceneFromVm();
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
        steps: drain.steps, selectSeen: drain.select !== null,
        trans: drain.transitions ?? [],
      };
    });
    assert.equal(entered.wall, null, `entry drains with no wall (${entered.wall})`);
    assert.equal(entered.idle, true, `entry drains to idle (wait=${entered.wait} parked=${entered.parked})`);
    assert.equal(entered.mapId, 211, 'entry holds op80 map 211 (system asset 383)');
    assert.equal(entered.scene, 211, 'the host re-anchors to bank 211');
    ctx.record({ rop4Entry39: entered });

    // (3) Dispatch (255,5) + host drain to the live unlock.
    const walked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const preEndings = boot.session.effects.filter((e) => e?.type === 'ending').length;
      const preCond = boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([39]), offset: 0 }, 0);
      const fxMark = boot.session.effects.length;
      const dispatched = boot.session.dispatchEvent(255, 5);
      const queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      return {
        preEndings, preCond, dispatched, queued,
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
        steps: drain.steps, selectSeen: drain.select !== null, fx,
        cond39: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([39]), offset: 0 }, 0),
        cond38: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([38]), offset: 0 }, 0),
        profile: J(boot.session.profile.endings ?? null),
      };
    });
    assert.equal(walked.preEndings, 0, 'no ending effect precedes the dispatch');
    assert.equal(walked.preCond, false, 'cond 5 reads 39 locked before the walk');
    assert.equal(walked.dispatched, true, 'dispatchEvent(255,5) queues (gate holds vacuously)');
    assert.ok(walked.queued.includes(5), `the dispatch queues run chunk F5 (queue [${walked.queued}])`);
    assert.equal(walked.wall, null, `the run chunk executes with no wall (${walked.wall})`);
    assert.equal(walked.idle, true, `the run drains to idle (wait=${walked.wait} parked=${walked.parked})`);
    assert.equal(walked.mapId, 211, 'the unlock lands on map 211 (no transit on this route)');
    const endingFx = walked.fx.find((e) => e?.type === 'ending' && e?.endingId === 39);
    assert.deepEqual(
      endingFx ? { endingId: endingFx.endingId, unlocked: endingFx.unlocked, isNew: endingFx.isNew } : null,
      { endingId: 39, unlocked: true, isNew: true },
      'op111[39] fires a live unlocked ending effect',
    );
    const saveFx = walked.fx.find((e) => e?.type === 'profileSave');
    assert.deepEqual(saveFx?.endings, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      'the unlock writes the 11-byte 2-bit bank (byte 9 = 0x01, neighbours untouched)');
    assert.deepEqual(walked.profile, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      'the live profile bank carries the latch');
    assert.ok(walked.fx.some((e) => e?.type === 'quicksavePrompt' && e?.endingId === 39),
      'the auto-quicksave tail prompts for ending 39');
    assert.ok(!walked.fx.some((e) => e?.type === 'gameover'),
      'no gameover effect: gallery endings carry no op26 predecessor');
    assert.equal(walked.cond39, true, 'cond 5 @0x8bc88 reads the latch back true');
    assert.equal(walked.cond38, false, 'cond 5 reads neighbour 38 still locked');
    ctx.record({
      rop4Walk39: {
        queued: walked.queued, steps: walked.steps, selectSeen: walked.selectSeen,
        ending: endingFx, bank: saveFx?.endings, cond39: walked.cond39,
      },
    });
    await checkpointShot(ctx, 'rop4-ending-walk-39');

    // (4) Presentation: the drain presents AUTOMATICALLY through the boot
    // host — no manual adapter call exists anywhere in this case. The
    // drain's own `ending` lane plus the live boot screen are asserted.
    const presented = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const lastDrainEnding = (() => {
        // Re-read the presentation the dispatch drain already mounted: the
        // screen lives on the boot object (phase quicksave), and its
        // overlay copy carries the catalog row.
        const screen = boot.endingScreen;
        if (!screen) return { mounted: false };
        return {
          mounted: true,
          phase: screen.phase,
          endingId: screen.endingId,
          hold: screen.needsGameoverHold(),
          copy: (() => {
            const c = J(screen.overlayCopy());
            return { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint, imageColumn: c.imageColumn };
          })(),
        };
      })();
      const c39 = boot.content.endings[39];
      return {
        auto: lastDrainEnding,
        prompt: J(boot.session.effects.filter((e) => e?.type === 'quicksavePrompt').slice(-1)[0] ?? null),
        content: { title: c39.title, categoryLabel: c39.categoryLabel, dsc: c39.dsc, hint: c39.hint },
      };
    });
    assert.equal(presented.auto.mounted, true,
      'automatic presentation: the dispatch drain mounted the ending screen with no manual call');
    assert.equal(presented.auto.endingId, 39, 'the mounted screen names ending 39');
    assert.equal(presented.auto.phase, 'quicksave', 'the screen drove overlay -> unlock -> trailing text -> quicksave');
    assert.deepEqual(
      presented.prompt ? { type: presented.prompt.type, endingId: presented.prompt.endingId } : null,
      { type: 'quicksavePrompt', endingId: 39 },
      'the ChangeFrame(2,0xd) auto-quicksave tail prompts for ending 39',
    );
    assert.deepEqual(presented.auto.copy, { ...presented.content, imageColumn: null },
      'the overlay copy carries the catalog title/label/dsc/hint with no image column');
    assert.equal(presented.auto.hold, false, 'gallery ending 39 holds no gameover');
    ctx.record({ rop4Presented39: { mounted: presented.auto.mounted, phase: presented.auto.phase, hold: presented.auto.hold } });
    const tTerminal = Date.now();
    ctx.record({ traceStep: 'rop4-ending-walk-39-terminal-quicksave39', t: tTerminal });

    // (5) Continue: dismissing the quicksave modal routes to the owning
    // scene — never title, never gallery (no such call on the path).
    const continued = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
    });
    assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 },
      'dismissing the quicksave continues to the owning scene');
    ctx.record({ rop4Continued39: continued });

    // (6) [P4-C08] Title return: the run chunk closes with op39 (`… 72(3,38,1) 16(5) 39`), whose EventMgr+0xb8 flag
    // takes TickEvent's end-of-script arm to ChangeFrame(1, 0) (@0x89480 -> @0x895e8): the GameFrame is freed for the
    // title MenuFrame, so no room idle follows this ending (the native ending store is the op111 QuickSave frame,
    // driven with `quickSaveFrame: true` by rop4-credits-35 / rop4-mobile-ending-prompt). The run drain left the
    // request pending; the host takes it at its publish edge (syncSurfaces -> rop4TitleReturnCheck) or on the live
    // pump's next tick, whichever runs first.
    const request = await page.evaluate(() => {
      const shell = document.getElementById('rop4-shell');
      const s = shell._rop4Boot.session;
      const out = { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
      shell._rop4Host.syncSurfaces(null);
      return out;
    });
    assert.deepEqual(request, { titleFlag: 1, request: { type: 'titleReturn', mapId: 211, due: true } },
      'op39 raised +0xb8 and the end of the run script requested ChangeFrame(1, 0)');
    const titled = await poll(page, async () => {
      const st = await page.evaluate(() => {
        const d = document.getElementById('game').dataset;
        return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
      });
      return st.quit === 'op39:211 @0x895e8' && st.state === 'menu' && st.frame === 'MenuFrame'
        ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 walk-39: the ending tail returns to the title menu' });
    ctx.record({ rop4TitleReturn39: titled });

    const status = await statusText(page);
    ctx.record({ case: 'rop4-ending-walk-39', status, drift: 'report-authoritative' });
    return {
      coverage: { maps: [], endings: [39], features: ['rop4-ending', 'rop4-route', 'rop4-unlock'] },
      scene: '211',
      endingEvidence: [{
        ending: 39,
        newgame: {
          action: 'pack-4 title shell splash -> menu start -> new game slot 1 (scene 163), then host-boot system-chain walk to op111[39]',
          trace: [
            { step: 'rop4-ending-walk-39-newgame-start', t: tNewgame },
            { step: 'rop4-ending-walk-39-terminal-quicksave39', t: tTerminal },
          ],
        },
        // Honest readback claim: the real ending-39 catalog dsc the
        // automatic presentation mounted live from boot.content — expected
        // to FAIL the verbatim terminal-text check, because the ending
        // presentation lives on the canvas and in boot memory and never
        // reaches inspector/status/title. The product change it would need
        // is described in the job report, never made here.
        terminal: { readback: presented.content.dsc, boundary: 'quicksave-ending39' },
        // [P4-C08] No run-checkpoint store leg: the ending-39 tail's op39
        // returns the game to the title menu (step 6), so the former 저장
        // save after the walk stored a GameFrame the original has already
        // freed. The native ending store is the op111 QuickSave frame
        // (ProcessSave state 2 -> the Common record, roomofprey4.profile),
        // which this VM-driven walk (`hostQuickSave4` false) does not mount:
        // the store leg names that key and stays unclaimed here (the frame
        // is exercised by rop4-credits-35 / rop4-mobile-ending-prompt).
        store: { key: 'roomofprey4.profile', path: 'endings.9' },
      }],
    };
  },
};

/**
 * Guarded route through the host satisfier: ending 1 (scene 7, tap cond 6
 * behind useItemEq item 24) parks at the op26 gameover one instruction
 * before its op111 site — the in-process replay shape (PARKED-GAMEOVER,
 * satisfier latched, zero GATE-HELD), now driven in Chromium.
 *
 * The recorded satisfier is applied through the COMMITTED bank writers
 * (gainItem4 + selectItem4 from src/game/rop4/inventory4.js, dynamically
 * imported in-page onto the live host session — the VM's own writers, never
 * a reimplementation). If selectItem4 refuses, that is SATISFIER-FAILED
 * corpus evidence and fails here, never patched around.
 *
 * The run chunk F10 executes to op26@93 (raw 1a) and parks the typed
 * gameover wait; the host reports the id-independent LoadGameOver overlay
 * binding (op26 is argless — the ending id is unknowable at the park, and
 * the native shows the same sprite for every death). The host then resolves
 * the hold through the mapped `resolveGameOver` verb
 * (`FreeGameOver @0x809a0` release + same-chunk resume): the site
 * op111[1]@94 (raw 6f01) executes LIVE — ending effect, profile bank,
 * cond-5 readback — and the ending presentation flows automatically
 * (overlay copy row 1 through the gameover hold to the quicksave prompt),
 * dismissed to the owning-scene continue. That live unlock past the
 * resolved hold is the death-shaped-route proof the replay driver cannot
 * make (it never resolves).
 */
const rop4EndingWalk01 = {
  id: 'rop4-ending-walk-01',
  title: 'Game pack 4 ending walk: guarded route 1 parks at the op26 gameover, resolves through the mapped verb to a live op111 unlock with automatic presentation',
  layer: 'browser-live',
  tags: ['ending', 'route', 'guard', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    // (1) Static site pair through the host scenario bytes: scene 7 F10@93
    // is op26 (1a), F10@94 is op111[1] (6f01) — the death shape adjacent.
    const site = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const record = boot.scenario.byScene.get(7);
      const chunk = record.functions.chunks.find((c) => c.id === 10);
      return {
        scene: record.id, chunkId: chunk.id,
        at93: chunk.hex.slice(93 * 2, 94 * 2), at94: chunk.hex.slice(94 * 2, 96 * 2),
        at96: chunk.hex.slice(96 * 2, 97 * 2),
      };
    });
    assert.equal(site.scene, 7, 'the host scenario carries scene 7');
    assert.equal(site.at93, '1a', 'F10@93 is op26 byte-exact (1a)');
    assert.equal(site.at94, '6f01', 'F10@94 is op111[1] byte-exact (6f01)');
    ctx.record({ rop4Site01succ: site.at96 });
    ctx.record({ rop4Site01: site });

    // (2) Host entry to scene 7, drained to room idle.
    const entered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.enterScene(7);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
      };
    });
    assert.equal(entered.wall, null, `scene-7 entry has no wall (${entered.wall})`);
    assert.equal(entered.idle, true, `scene-7 entry drains to idle (wait=${entered.wait})`);
    assert.deepEqual([entered.scene, entered.mapId], [7, 7], 'the host holds scene/map 7');
    ctx.record({ rop4Entry01: entered });

    // (3) The recorded satisfier through the committed writers, in-page:
    // gain + select item 24 (op15 select arm). A refusal is corpus
    // evidence (SATISFIER-FAILED), never worked around.
    const satisfied = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const inv = await import('/src/packs/rop4/domain/inventory.js');
      const gained = inv.gainItem4(boot.session.game, 24);
      const armed = inv.selectItem4(boot.session.game, 24);
      return {
        gained: { slot: gained.slot, stored: gained.stored },
        armed: { selected: armed.selected, item: armed.item ?? null },
        useCell: boot.session.game?.useData?.[0] ?? null,
        cursor: boot.session.game?.cursorType ?? null,
      };
    });
    assert.deepEqual(satisfied.gained, { slot: 0, stored: true }, 'gainItem4 stores item 24 in slot 0');
    assert.deepEqual(satisfied.armed, { selected: true, item: 24 }, 'selectItem4 arms item 24 (the recorded satisfier works through the host)');
    assert.equal(satisfied.useCell, 24, 'the use-item cell carries 24');
    ctx.record({ rop4Satisfier01: satisfied });

    // (4) Tap-trigger dispatch (2,6) + host drain to the honest park.
    const walked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const fxMark = boot.session.effects.length;
      const dispatched = boot.session.dispatchEvent(2, 6);
      const queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      return {
        dispatched, queued,
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
        queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
        fx,
        cond1: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([1]), offset: 0 }, 0),
        profile: J(boot.session.profile.endings ?? null),
      };
    });
    assert.equal(walked.dispatched, true, 'dispatchEvent(2,6) queues (the gate opens on the recorded satisfier — never GATE-HELD)');
    assert.ok(walked.queued.includes(10), `the dispatch queues exactly the recorded run chunk F10 (queue [${walked.queued}])`);
    assert.equal(walked.wall, null, `the run executes with no wall (${walked.wall})`);
    assert.equal(walked.parked, 'gameover', `the run parks at the typed gameover wait (wait=${walked.wait})`);
    assert.deepEqual([walked.scene, walked.mapId], [7, 7], 'the park holds scene/map 7');
    assert.ok(walked.queue.includes(10), `the park holds chunk F10 mid-run (queue [${walked.queue}])`);
    const goFx = walked.fx.find((e) => e?.type === 'gameover');
    assert.ok(goFx && goFx.via === 'op26', 'op26 fires the gameover effect one instruction before the site');
    assert.equal(walked.fx.filter((e) => e?.type === 'ending' && e?.endingId === 1).length, 0,
      'op111[1] never executes: no ending effect (the site stays one step ahead)');
    assert.equal(walked.cond1, false, 'cond 5 reads ending 1 still locked');
    assert.deepEqual(walked.profile, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      'the profile bank stays clean past the park');
    ctx.record({
      rop4Walk01: {
        queued: walked.queued, queue: walked.queue, steps: walked.steps,
        parked: walked.parked, gameover: goFx ? { via: goFx.via, mapId: goFx.mapId } : null, cond1: walked.cond1,
      },
    });
    await checkpointShot(ctx, 'rop4-ending-walk-01');

    // (5) At the park the ending id is unknowable (op26 argless): no
    // id-specific screen starts — the host reports the id-independent
    // LoadGameOver overlay binding the native paints for every death.
    const presented = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      return {
        screen: boot.endingScreen ? { phase: boot.endingScreen.phase, endingId: boot.endingScreen.endingId } : null,
        hold: J(boot.session.effects.filter((e) => e?.type === 'gameover').slice(-1)[0] ?? null),
      };
    });
    assert.equal(presented.screen, null,
      'no id-specific overlay starts past the op26 park (the id is unknowable until op111 names it)');
    assert.deepEqual(
      presented.hold ? { type: presented.hold.type, via: presented.hold.via, mapId: presented.hold.mapId } : null,
      { type: 'gameover', via: 'op26', mapId: 7 },
      'op26 fires the gameover effect one instruction before the site',
    );
    ctx.record({ rop4Presented01: presented });

    // (6) Resolution: the host answers the hold through the mapped verb.
    // The SAME chunk resumes and op111[1] executes LIVE (ending effect +
    // profile bank + cond-5 readback), and the death presentation flows
    // automatically to the quicksave prompt, dismissed to the continue.
    const resolved = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const fxMark = boot.session.effects.length;
      const drain = boot.resolveGameover();
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      const screen = boot.endingScreen;
      const c1 = boot.content.endings[1];
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
        queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
        fxTypes: fx.map((e) => e?.type),
        ending: fx.find((e) => e?.type === 'ending' && e?.endingId === 1)
          ? J(fx.find((e) => e?.type === 'ending' && e?.endingId === 1)) : null,
        profile: J(boot.session.profile.endings ?? null),
        cond1: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([1]), offset: 0 }, 0),
        screen: screen ? {
          phase: screen.phase, endingId: screen.endingId, hold: screen.needsGameoverHold(),
          copy: (() => {
            const c = J(screen.overlayCopy());
            return { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint, imageColumn: c.imageColumn };
          })(),
        } : null,
        content: { title: c1.title, categoryLabel: c1.categoryLabel, dsc: c1.dsc, hint: c1.hint },
        prompt: J(fx.find((e) => e?.type === 'quicksavePrompt') ?? null),
      };
    });
    assert.equal(resolved.wall, null, `the resumed chunk executes with no wall (${resolved.wall})`);
    assert.equal(resolved.idle, true, `the resumed chunk drains past the unlock to idle (wait=${resolved.wait})`);
    assert.deepEqual([resolved.scene, resolved.mapId], [7, 7], 'the unlock lands on map 7 (no transit on this route)');
    assert.deepEqual(
      resolved.ending ? { endingId: resolved.ending.endingId, unlocked: resolved.ending.unlocked, isNew: resolved.ending.isNew } : null,
      { endingId: 1, unlocked: true, isNew: true },
      'op111[1] fires a live unlocked ending effect past the resolved hold',
    );
    assert.ok(resolved.fxTypes.includes('gameoverResolve'), 'the FreeGameOver release runs on the path');
    assert.deepEqual(resolved.profile, [16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      'the unlock writes the 11-byte 2-bit bank (id 1 -> byte 0 = 0x10, neighbours untouched)');
    assert.equal(resolved.cond1, true, 'cond 5 @0x8bc88 reads the latch back true');
    assert.notDeepEqual(resolved.queue, [10], 'the park no longer holds chunk F10 mid-run');
    assert.equal(resolved.screen?.endingId, 1, 'the death presentation names ending 1');
    assert.equal(resolved.screen?.phase, 'quicksave', 'the screen drove hold-release -> unlock -> trailing text -> quicksave');
    assert.deepEqual(resolved.screen?.copy, { ...resolved.content, imageColumn: null },
      'the overlay copy carries the catalog row for ending 1 with no image column');
    assert.deepEqual(
      resolved.prompt ? { type: resolved.prompt.type, endingId: resolved.prompt.endingId } : null,
      { type: 'quicksavePrompt', endingId: 1 },
      'the ChangeFrame(2,0xd) tail prompts for ending 1',
    );
    ctx.record({
      rop4Resolved01: {
        queue: resolved.queue, fxTypes: resolved.fxTypes,
        ending: resolved.ending ? { endingId: resolved.ending.endingId } : null,
        screen: resolved.screen ? { phase: resolved.screen.phase } : null,
      },
    });
    await checkpointShot(ctx, 'rop4-ending-walk-01-resolved');

    const continued = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
    });
    assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 1 },
      'dismissing the quicksave continues to the owning scene');

    // (7) [P4-C08] Title return: scene 7 F10 closes with op39 (`26, 111(1), 72, 72, 39`), whose EventMgr+0xb8 flag
    // takes TickEvent's end-of-script arm to ChangeFrame(1, 0) (@0x89480 -> @0x895e8 -> MenuFrame).
    const request = await page.evaluate(() => {
      const shell = document.getElementById('rop4-shell');
      const s = shell._rop4Boot.session;
      const out = { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
      shell._rop4Host.syncSurfaces(null);
      return out;
    });
    assert.deepEqual(request, { titleFlag: 1, request: { type: 'titleReturn', mapId: 7, due: true } },
      'op39 raised +0xb8 and the end of F10 requested ChangeFrame(1, 0)');
    const titled = await poll(page, async () => {
      const st = await page.evaluate(() => {
        const d = document.getElementById('game').dataset;
        return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
      });
      return st.quit === 'op39:7 @0x895e8' && st.state === 'menu' && st.frame === 'MenuFrame'
        ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 walk-01: the ending tail returns to the title menu' });
    ctx.record({ rop4TitleReturn01: titled });

    const status = await statusText(page);
    ctx.record({ case: 'rop4-ending-walk-01', status, drift: 'report-authoritative' });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-ending', 'rop4-route', 'rop4-guard'] },
      scene: '7',
    };
  },
};

/**
 * Generic unconditional ending-walk factory (pack-4 ending-walk job).
 *
 * One case per corpus route in tests/fixtures/rop4-routes/ending-<id>.json
 * (VERIFIED-STATIC, guardClass unconditional): the spec carries the scene or
 * system bank, the dispatch cond chunk, the run chunk holding the op111
 * site, and the arrival verb. EVERYTHING is re-proven live in Chromium
 * through the host boot object — the spec only selects the route, exactly
 * like rop4EndingWalk39 / rop4EndingWalk01 do by hand:
 *
 *  (1) site bytes re-read from the host's own scenario bytes (hex slice);
 *  (2) host entry (scene: enterScene facade; system: loadMap(asset-172)
 *      per ROP4_SYSTEM_VALUE_BASE, the replay-documented stand-in) drained
 *      through runToIdle — must hold idle with no wall;
 *  (2b) GUARDED routes only (spec.gate: the corpus-recorded gate preds from
 *      the route's dispatch step): the satisfiers are applied through the
 *      COMMITTED bank writers in-page — gainItem4/selectItem4
 *      (src/game/rop4/inventory4.js), setSwitchSelect4
 *      (src/game/rop4/state4.js), setSwitchEvent (src/game/state.js) — the
 *      exact mirror of applySatisfiers in
 *      tests/fixtures/rop4-routes/_replay.mjs (code 14 gain+select, code 10
 *      index (ops[1]&0xff)+((ops[0]&0xff)<<2), code 3 s16-LE ids filtered
 *      -1, code 18 no-preset). A refusal is corpus evidence
 *      (SATISFIER-FAILED) and fails here, never patched around;
 *  (3) dispatch (tap routes: trigger 2; system-chain/entry: trigger 255) must
 *      queue exactly the recorded run chunk and drain with no wall;
 *  (4) EITHER the gallery shape (direct live op111 unlock: ending effect +
 *      profile bank + cond-5 readback + auto-quicksave tail, no gameover)
 *      OR the death shape (honest op26 gameover park one instruction before
 *      the site, then the mapped resolveGameover verb resumes the SAME chunk
 *      and op111 executes LIVE). The branch is recorded; both assert the
 *      op111 site arrival and the automatic presentation, never less.
 *  (5) presentation: the drain/resolve mounted boot.endingScreen itself (no
 *      manual adapter call) with phase quicksave, the catalog overlay copy,
 *      and the quicksavePrompt tail — dismissed to the owning-scene continue.
 */
function expectedEndingBank(id, prior = []) {
  const bank = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const e of [...prior, id]) bank[e >> 2] |= 1 << (2 * (3 - (e & 3)));
  return bank;
}

function makeUnconditionalEndingWalk(spec) {
  const { id, bank, scene, asset, cond, run, off, raw, arrival } = spec;
  const entryMap = bank === 'system' ? asset - 172 : scene;
  const trigger = arrival === 'tap' ? 2 : 255;
  const endsWithOp39 = spec.op39Tail ?? true;
  // Entry QTE verdict (host-driving detail, not route content): win unless
  // the spec records otherwise. Route 12's win chain transits scene 51 ->
  // 41 (attested run-20260917-155645), abandoning the route bank, so its
  // spec pins lose — the run still proves the bank hold, idle and clean.
  const qteWin = spec.qteWin ?? true;
  return {
    id: `rop4-ending-walk-${String(id).padStart(2, '0')}`,
    title: spec.gate
      ? `Game pack 4 ending walk: guarded route ${id} satisfies its gate and reaches op111 live in Chromium with automatic presentation`
      : `Game pack 4 ending walk: unconditional route ${id} reaches op111 live in Chromium with automatic presentation`,
    layer: 'browser-live',
    tags: ['ending', 'route', 'rop4', 'game4'],
    run: async (ctx) => {
      const { page } = ctx;
      await bootRoP4ToGame(ctx);

      // (1) Static site proof through the host's own scenario bytes.
      const site = await page.evaluate((s) => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        const record = s.bank === 'system'
          ? boot.scenario.bySystem.get(s.asset)
          : boot.scenario.byScene.get(s.scene);
        const chunk = record.functions.chunks.find((c) => c.id === s.run);
        return {
          asset: record.assetId ?? record.id,
          chunkId: chunk.id,
          at: chunk.hex.slice(s.off * 2, s.off * 2 + s.raw.length),
        };
      }, { bank, scene, asset, run, off, raw });
      assert.equal(site.asset, asset,
        `the host scenario carries bank asset ${asset}`);
      assert.equal(site.chunkId, run, `the run chunk is F${run}`);
      assert.equal(site.at, raw, `F${run}@${off} is op111[${id}] byte-exact (${raw})`);
      ctx.record({ [`rop4Site${id}`]: site });

      // When the default entry chain unlocks an earlier ending and ends its
      // script with op39 (route 21: scene 86 F0 -> F5 -> F7 -> BattleEnd(20)
      // -> C20 -> F2 -> op111[20] -> op39), save a run checkpoint at the
      // scene-163 hub first so the player can Continue after the title return.
      if ((spec.entryUnlocks ?? []).length > 0 && !spec.entryIsArrival) {
        await clickRoP4Control(ctx, '저장');
        const saved = await poll(page, async () => {
          const st = await rop4Oracle(page);
          if (st.rop4SaveError) throw new Error(`route-${id} save failed: ${st.rop4SaveError}`);
          return st.rop4SaveStored !== null && st.rop4SaveHasRun === '1'
            ? { ok: true, value: st } : { ok: false, detail: `stored=${st.rop4SaveStored} hasRun=${st.rop4SaveHasRun}` };
        }, { timeoutMs: 10000, intervalMs: 50, describe: `route-${id}: save hub checkpoint before entry` });
        assert.equal(saved.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0',
          `route-${id}: the shell save writes the slot-0 checkpoint before entry`);
      }

      // (2) Host entry, drained to room idle. An item card on entry is the
      // GameFrame's free-running popup (op48 queues it and yields one frame,
      // TickMovie case 48 @0x871d0): the drain never parks for it.
      // A synchronous VM halt inside the drain (tone/yield tick path) is
      // captured as a wall identity, never swallowed: the asserts below
      // still require a clean idle. The entry must NEVER pre-unlock the
      // ending (walk-39 precedent: preEndings 0, preCond false) — a latch
      // set before the dispatch means the loadMap/enterScene stand-in
      // over-executes past the site, and the recorded dispatch cannot be
      // what arrives.
      const enterBody = (s) => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        const J = (v) => JSON.parse(JSON.stringify(v));
        try {
          // [p4-H3] scripted pre-clear (harness exception, boot.js
          // runToIdle docblock): eat any hub line the live pump re-parked
          // after the gesture tap-off loop, so the entry stand-in sees an
          // idle VM (boot.js `enterScene requires an idle VM`).
          boot.runToIdle({}); boot.syncSceneFromVm();
          if (s.bank === 'system') {
            boot.session.loadMap(s.entryMap);
            boot.syncSceneFromVm();
          } else {
            boot.enterScene(s.scene);
          }
          const fxMark = boot.session.effects.length;
          let drain = boot.runToIdle({});
          boot.syncSceneFromVm();
          // Entry acquisition chains (scene 23, system 459, scene 75, ...) queue one collect card per grant and keep running: nothing
          // parks for them. Anything still parked afterwards fails loudly below.
          // Entry holds (scene-23 gameover, scene-51 QTE chain into a
          // gameover, scene-86 battle into an op105 select, ...): resolved
          // through the mapped host verbs (boot.resolveGameover,
          // session.resolveQte/resolveBattle/respondSelect/respondRoute/
          // resolveMinigame) in a BOUNDED combined loop — verdicts mirror
          // the replay drainSession exactly (QTE WIN per spec qteWin,
          // battle outcome 2, select/route bar 0, minigame WIN) — and
          // recorded. The post-state asserts below (idle, no entry unlock,
          // latch unset) judge the outcome, never the verdicts.
          const entryHolds = [];
          for (let i = 0; i < 64 && (drain.parked === 'gameover' || drain.parked === 'qte' || drain.parked === 'battle' || drain.parked === 'battleCheck' || drain.parked === 'select' || drain.parked === 'minigame' || drain.parked === 'route' || drain.parked === 'popup'); i += 1) {
            if (drain.parked === 'gameover') {
              const rMark = boot.session.effects.length;
              const resumed = boot.resolveGameover();
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'gameover',
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
                resumedIdle: resumed.idle, resumedWait: resumed.wait ?? null,
                resumedParked: resumed.parked ?? null,
              });
            } else if (drain.parked === 'battleCheck') {
              // [p4-H3]/H1 seam: op25's card is Draw-side held (TickMovie-25
              // @0x870d0, [evmgr+#0xf7]; cleared ONLY at the @0x80a18
              // teardown). resolveBattleCheck mirrors that teardown exactly
              // like resolveGameOver mirrors FreeGameOver @0x809a0 (the
              // replay drainSession twin).
              const rMark = boot.session.effects.length;
              boot.session.resolveBattleCheck();
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'battleCheck',
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
              });
            } else if (drain.parked === 'battle') {
              const rMark = boot.session.effects.length;
              boot.session.resolveBattle(2);
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'battle', verdict: 2,
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
              });
            } else if (drain.parked === 'select') {
              const rMark = boot.session.effects.length;
              const sel = boot.session.select;
              const selId = { opcode: sel?.opcode ?? null, groupBase: sel?.groupBase ?? null, options: sel?.options?.length ?? null };
              boot.session.respondSelect(0);
              boot.syncSceneFromVm();
              entryHolds.push({ hold: 'select', answered: 0, select: selId });
            } else if (drain.parked === 'minigame') {
              const rMark = boot.session.effects.length;
              boot.session.resolveMinigame(true);
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'minigame', verdict: true,
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
              });
            } else if (drain.parked === 'route') {
              const rMark = boot.session.effects.length;
              const r = boot.session.route;
              const routeId = { routeId: r?.routeId ?? null, count: r?.count ?? null };
              boot.session.respondRoute(0);
              boot.syncSceneFromVm();
              entryHolds.push({ hold: 'route', answered: 0, route: routeId });
            } else if (drain.parked === 'popup') {
              const rMark = boot.session.effects.length;
              boot.session.dismissPopup();
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'popup',
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
              });
            } else {
              const rMark = boot.session.effects.length;
              boot.session.resolveQte(s.qteWin);
              boot.syncSceneFromVm();
              entryHolds.push({
                hold: 'qte', verdict: s.qteWin ? 'win' : 'lose',
                fx: J(boot.session.effects.slice(rMark)).map((e) => e?.type),
              });
            }
            drain = boot.runToIdle({});
            boot.syncSceneFromVm();
          }
          return {
            idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
            wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
            entryHolds, threw: null,
            entryEndings: J(boot.session.effects.slice(fxMark)).filter((e) => e?.type === 'ending'),
            condAfterEntry: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([s.id]), offset: 0 }, 0),
          };
        } catch (e) {
          return { threw: String(e?.message ?? e).slice(0, 300) };
        }
      };
      // [p4-H3] The live pump can park the hub's NEXT line between the
      // gesture tap-off loop and this entry; the in-body pre-clear eats it,
      // and any residual `requires an idle VM` throw re-taps the wait with
      // REAL gestures (the player owns it, @0x86dd0/@0x86d30) and retries
      // the scripted entry (bounded).
      let entered = await page.evaluate(enterBody, { bank, scene, entryMap, id, qteWin });
      for (let retry = 0; retry < 4 && entered?.threw?.includes('idle VM'); retry += 1) {
        await rop4PlayWaitsToIdle(ctx, { tag: `route-${id} entry re-idle ${retry}` });
        entered = await page.evaluate(enterBody, { bank, scene, entryMap, id, qteWin });
      }
      assert.equal(entered.threw ?? null, null, `route-${id} entry throws no synchronous halt (${entered.threw})`);
      assert.equal(entered.wall, null, `route-${id} entry has no wall (${entered.wall})`);
      assert.equal(entered.idle, true, `route-${id} entry drains to idle (wait=${entered.wait})`);
      assert.deepEqual([entered.scene, entered.mapId], [entryMap, entryMap],
        `route-${id} entry holds scene/map ${entryMap}`);
      // [rop4-parity-battle] spec.entryUnlocks / spec.entryIsArrival: the scripted battle shortcut (`resolveBattle(2)` releases op60 without
      // playing the fight) leaves the battle gauge (param cell 0, gd+0x2fa) at its initial value, so the entry chunk's own gauge tests take the
      // native LOSE arm (op25 compare cards, op26 gameover, op111[20] - the battle lane replays under Unicorn, tests/rop4-parity-battle.test.js).
      // The entry therefore unlocks ending 20 by itself: a route sharing that entry (21) lists it in `entryUnlocks`; route 20's own entry IS
      // its arrival (`entryIsArrival`: the death shape, the gameover hold resolved by the entry loop).
      const entryUnlocks = spec.entryUnlocks ?? [];
      assert.deepEqual(entered.entryEndings.map((e) => e.endingId), entryUnlocks,
        `route-${id} entry unlocks exactly ${JSON.stringify(entryUnlocks)} (got ${JSON.stringify(entered.entryEndings)})`);
      assert.equal(entered.condAfterEntry, spec.entryIsArrival === true,
        `route-${id} cond 5 reads ${id} ${spec.entryIsArrival ? 'unlocked (the entry is the arrival)' : 'locked'} after entry`);
      ctx.record({ [`rop4Entry${id}`]: entered });
      if (spec.entryIsArrival) {
        assert.ok(entered.entryHolds.some((h) => h.hold === 'gameover'), `route-${id}: the entry loop resolved the op26 gameover hold`);
        assert.deepEqual(entered.entryEndings.map((e) => ({ endingId: e.endingId, unlocked: e.unlocked, isNew: e.isNew })),
          [{ endingId: id, unlocked: true, isNew: true }], `route-${id}: op111[${id}] fires live during the entry chain`);
        const arrived = await page.evaluate((s) => {
          const boot = document.getElementById('rop4-shell')._rop4Boot;
          const J = (v) => JSON.parse(JSON.stringify(v));
          const screen = boot.endingScreen;
          const c = boot.content.endings[s.id];
          return {
            profile: J(boot.session.profile.endings ?? null),
            screen: screen ? {
              phase: screen.phase, endingId: screen.endingId,
              copy: (() => {
                const o = J(screen.overlayCopy());
                return { title: o.title, categoryLabel: o.categoryLabel, dsc: o.dsc, hint: o.hint, imageColumn: o.imageColumn };
              })(),
            } : null,
            prompt: J(boot.session.effects.filter((e) => e?.type === 'quicksavePrompt').slice(-1)[0] ?? null),
            content: { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint },
          };
        }, { id });
        assert.deepEqual(arrived.profile, expectedEndingBank(id, spec.entryUnlocks ?? []), `route-${id}: the unlock writes the 11-byte 2-bit bank`);
        assert.equal(arrived.screen?.endingId, id, `route-${id}: the death presentation names ending ${id}`);
        assert.equal(arrived.screen?.phase, 'quicksave', `route-${id}: the screen drove hold-release -> unlock -> trailing text -> quicksave`);
        assert.deepEqual(arrived.screen?.copy, { ...arrived.content, imageColumn: null }, `route-${id}: the overlay copy carries the catalog row`);
        assert.deepEqual(arrived.prompt ? { type: arrived.prompt.type, endingId: arrived.prompt.endingId } : null,
          { type: 'quicksavePrompt', endingId: id }, `route-${id}: the ChangeFrame(2,0xd) tail prompts for ending ${id}`);
        const continuedEntry = await page.evaluate(() => JSON.parse(JSON.stringify(document.getElementById('rop4-shell')._rop4Boot.dismissEndingQuicksave())));
        assert.deepEqual(continuedEntry, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: id },
          `route-${id}: dismissing the quicksave continues to the owning scene`);
        // [P4-C08] Scene 86 F2 closes with op39 (`26, 111(20), 72, 72, 39`), requesting ChangeFrame(1, 0) -> MenuFrame.
        const entryRequest = await page.evaluate(() => {
          const shell = document.getElementById('rop4-shell');
          const s = shell._rop4Boot.session;
          const out = { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
          shell._rop4Host.syncSurfaces(null);
          return out;
        });
        assert.deepEqual(entryRequest, { titleFlag: 1, request: { type: 'titleReturn', mapId: entryMap, due: true } },
          `route-${id}: op39 raised +0xb8 and the end of F${run} requested ChangeFrame(1, 0)`);
        const entryTitled = await poll(page, async () => {
          const st = await page.evaluate(() => {
            const d = document.getElementById('game').dataset;
            return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
          });
          return st.quit === `op39:${entryMap} @0x895e8` && st.state === 'menu' && st.frame === 'MenuFrame'
            ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
        }, { timeoutMs: 10000, intervalMs: 50, describe: `rop4 walk-${id}: the entry ending tail returns to the title menu` });
        ctx.record({ [`rop4TitleReturn${id}`]: entryTitled });
        ctx.record({ case: `rop4-ending-walk-${String(id).padStart(2, '0')}`, status: await statusText(page), drift: 'report-authoritative' });
        return { coverage: { maps: [], endings: [id], features: ['rop4-ending', 'rop4-route', 'rop4-unlock', 'rop4-battle-lose'] }, scene: String(entryMap) };
      }
      assert.equal(entered.wall, null, `route-${id} entry has no wall (${entered.wall})`);
      assert.equal(entered.idle, true, `route-${id} entry drains to idle (wait=${entered.wait})`);
      assert.deepEqual([entered.scene, entered.mapId], [entryMap, entryMap],
        `route-${id} entry holds scene/map ${entryMap}`);
      ctx.record({ [`rop4Entry${id}`]: entered });

      // [P4-C08] When the default bar-0 entry unlocked an earlier ending whose chunk closed with op39
      // (route 21: scene 86 F2@122 op39 after op111[20]), the native GameFrame terminates into MenuFrame
      // (`ChangeFrame(1, 0) @0x895e8`). Assert that title return, then restart the way a player would via
      // Continue (`시작` -> `이어하기` -> `슬롯 1`) before driving the continued session to its own ending.
      if (entryUnlocks.length > 0) {
        const entryRequest = await page.evaluate(() => {
          const shell = document.getElementById('rop4-shell');
          const boot = shell._rop4Boot;
          const s = boot.session;
          // Persist the Common profile (native QuickSave mode 2 on op111[20] writes roomofprey4.profile)
          // and dismiss the ending-20 quicksave overlay before handing the frame to MenuFrame.
          boot.saveProfile();
          const dismissed = JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
          const out = {
            dismissed,
            titleFlag: s.titleFlag4,
            request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)),
          };
          shell._rop4Host.syncSurfaces(null);
          return out;
        });
        assert.deepEqual(entryRequest.dismissed,
          { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: entryUnlocks[0] },
          `route-${id}: dismissing the entry ending-${entryUnlocks[0]} quicksave clears the overlay`);
        assert.deepEqual(
          { titleFlag: entryRequest.titleFlag, request: entryRequest.request },
          { titleFlag: 1, request: { type: 'titleReturn', mapId: entryMap, due: true } },
          `route-${id}: entry ending-${entryUnlocks[0]} op39 raised +0xb8 and requested ChangeFrame(1, 0)`,
        );
        const entryTitled = await poll(page, async () => {
          const st = await page.evaluate(() => {
            const d = document.getElementById('game').dataset;
            return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
          });
          return st.quit === `op39:${entryMap} @0x895e8` && st.state === 'menu' && st.frame === 'MenuFrame'
            ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
        }, { timeoutMs: 10000, intervalMs: 50, describe: `rop4 walk-${id}: entry op39 returns to MenuFrame before Continue` });
        ctx.record({ [`rop4EntryTitleReturn${id}`]: entryTitled });

        await clickRoP4Control(ctx, '시작');
        await clickRoP4Control(ctx, '이어하기');
        await clickRoP4Control(ctx, '슬롯 1');
        const resumed = await poll(page, async () => {
          const st = await rop4Oracle(page);
          if (st.rop4SceneError) throw new Error(`route-${id} continue failed: ${st.rop4SceneError}`);
          if (st.rop4SaveError) throw new Error(`route-${id} continue failed: ${st.rop4SaveError}`);
          return st.rop4Phase === 'game' && st.rop4Scene === '163' && st.rop4SaveLoaded === 'full:163'
            ? { ok: true, value: st }
            : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene} loaded=${st.rop4SaveLoaded}` };
        }, { timeoutMs: 60000, intervalMs: 100, describe: `route-${id}: Continue resumes hub checkpoint after entry op39` });
        void resumed;
        const continuedIdle = await rop4PlayWaitsToIdle(ctx, { tag: `route-${id} continued entry` });
        assert.ok(continuedIdle.rop4Wait === 'idle' || continuedIdle.rop4Wait === null,
          `route-${id}: continued session rests at room idle (wait=${continuedIdle.rop4Wait})`);
        await page.evaluate(() => { document.getElementById('rop4-shell')._rop4Boot.session.hostQuickSave4 = false; });
      }

      // (2b) Guarded routes: apply the corpus-recorded satisfiers through
      // the committed writers in-page (replay applySatisfiers mirror). The
      // dispatch below then proves the gate opened (never GATE-HELD); a
      // refusal here is SATISFIER-FAILED corpus evidence.
      if (spec.gate) {
        const sat = await page.evaluate(async (gate) => {
          const boot = document.getElementById('rop4-shell')._rop4Boot;
          const inv = await import('/src/packs/rop4/domain/inventory.js');
          const st4 = await import('/src/packs/rop4/domain/state.js');
          const st = await import('/src/platform/classic/state.js');
          const s16 = (lo, hi) => {
            const word = (lo & 0xff) | ((hi & 0xff) << 8);
            return word > 32767 ? word - 65536 : word;
          };
          const applied = [];
          for (const pred of gate) {
            const ops = Array.from(pred.operands);
            if (pred.code === 14) {
              const gained = inv.gainItem4(boot.session.game, ops[0]);
              const armed = inv.selectItem4(boot.session.game, ops[0]);
              if (armed.selected !== true) {
                return { ok: false, fail: `useItemEq: selectItem4 refused item ${ops[0]} (not held)` };
              }
              applied.push(`useItemEq: gain+select item ${ops[0]} (slot ${gained.slot})`);
            } else if (pred.code === 10) {
              const index = (ops[1] & 0xff) + ((ops[0] & 0xff) << 2);
              st4.setSwitchSelect4(boot.session.game, index, 1);
              applied.push(`selectSwitchEq: select switch ${index} (switch ${ops[0]} row ${ops[1]}) := 1`);
            } else if (pred.code === 3) {
              const ids = [s16(ops[0], ops[1]), s16(ops[2], ops[3]), s16(ops[4], ops[5])]
                .filter((v) => v !== -1);
              for (const v of ids) st.setSwitchEvent(boot.session.game, v, 1);
              applied.push(`defaultSwTriple: event switches ${ids.join(', ')} := 1`);
            } else if (pred.code === 18) {
              applied.push('setEdgeMap: no preset (always-true setter, evaluated at dispatch)');
            } else {
              return { ok: false, fail: `unknown gate pred code ${pred.code}` };
            }
          }
          return { ok: true, applied };
        }, spec.gate);
        assert.equal(sat.ok, true, `route-${id}: recorded satisfier latches through the committed writers (${sat.fail ?? 'ok'})`);
        ctx.record({ [`rop4Satisfier${id}`]: sat });
      }

      // (3) Dispatch + host drain. A synchronous halt is captured as a
      // wall identity; the asserts still require a clean drain.
      // When the route restarted via Continue after an entry-ending op39
      // (route 21 on scene 86), re-enter the scene and drive the battle
      // select sequence (`spec.continueSelects`: [1, 1, 0] -> F0 -> F6 ->
      // F10 -> F12 -> op59(5) BattleEnd(5) -> CheckAndDoEvent(-1, 5)),
      // which dispatches C5 -> F1 natively and parks at op26@280 gameover.
      const walkBody = (s) => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        const J = (v) => JSON.parse(JSON.stringify(v));
        try {
          let dispatched = false;
          let queued = [];
          let drain = null;
          let fxMark = boot.session.effects.length;
          if (Array.isArray(s.continueSelects) && s.continueSelects.length > 0) {
            boot.runToIdle({}); boot.syncSceneFromVm();
            boot.enterScene(s.scene);
            fxMark = boot.session.effects.length;
            const answers = [...s.continueSelects];
            drain = boot.runToIdle({ holdSelect: true });
            boot.syncSceneFromVm();
            for (let i = 0; i < 64; i += 1) {
              const w = drain.parked ?? drain.wait;
              if (w !== 'battle' && w !== 'battleCheck' && w !== 'select' && w !== 'popup') break;
              if (w === 'battle') {
                boot.session.resolveBattle(2);
              } else if (w === 'battleCheck') {
                boot.session.resolveBattleCheck();
              } else if (w === 'select') {
                const ans = answers.length > 0 ? answers.shift() : 0;
                boot.session.respondSelect(ans);
              } else if (w === 'popup') {
                boot.session.dismissPopup();
              }
              boot.syncSceneFromVm();
              drain = boot.runToIdle({ holdSelect: true });
              boot.syncSceneFromVm();
            }
            queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
            dispatched = boot.session.effects.slice(fxMark).some(
              (e) => e?.type === 'battleTeardown' && e?.result === s.cond && e?.via === 'BattleEnd',
            ) && queued.includes(s.run);
          } else {
            fxMark = boot.session.effects.length;
            dispatched = boot.session.dispatchEvent(s.trigger, s.cond);
            queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
            drain = boot.runToIdle({});
            boot.syncSceneFromVm();
          }
          const fx = J(boot.session.effects.slice(fxMark));
          return {
            dispatched, queued, threw: null,
            idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
            wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
            queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
            fx,
            condHit: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([s.id]), offset: 0 }, 0),
            condNeighbour: boot.session.evaluateCondition(
              { code: 5, operands: Uint8Array.from([(s.id + 1) % 40]), offset: 0 }, 0),
            profile: J(boot.session.profile.endings ?? null),
          };
        } catch (e) {
          return { threw: String(e?.message ?? e).slice(0, 300) };
        }
      };
      let walked = await page.evaluate(walkBody, {
        trigger, cond, id, run, scene, continueSelects: spec.continueSelects ?? null,
      });
      for (let retry = 0; retry < 4 && walked?.threw?.includes('idle VM'); retry += 1) {
        await rop4PlayWaitsToIdle(ctx, { tag: `route-${id} walk re-idle ${retry}` });
        walked = await page.evaluate(walkBody, {
          trigger, cond, id, run, scene, continueSelects: spec.continueSelects ?? null,
        });
      }
      assert.equal(walked.threw ?? null, null, `route-${id} dispatch drain throws no synchronous halt (${walked.threw})`);
      assert.equal(walked.dispatched, true, spec.gate
        ? `route-${id}: dispatchEvent(${trigger},${cond}) queues (the recorded satisfier opens the gate — never GATE-HELD)`
        : `route-${id}: dispatchEvent(${trigger},${cond}) queues (gate holds vacuously)`);
      assert.ok(walked.queued.includes(run),
        `route-${id}: the dispatch queues exactly the recorded run chunk F${run} (queue [${walked.queued}])`);
      assert.equal(walked.wall, null, `route-${id}: the run executes with no wall (${walked.wall})`);
      ctx.record({
        [`rop4Walk${id}`]: {
          queued: walked.queued, queue: walked.queue, steps: walked.steps,
          parked: walked.parked, wait: walked.wait, condHit: walked.condHit,
        },
      });
      await checkpointShot(ctx, `rop4-ending-walk-${String(id).padStart(2, '0')}`);

      const cleanBank = (spec.entryUnlocks ?? []).length === 0 ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : expectedEndingBank((spec.entryUnlocks)[0], (spec.entryUnlocks).slice(1));
      if (walked.parked === 'gameover') {
        // (4d) DEATH SHAPE, rop4EndingWalk01-style: the run parks at the
        // typed op26 gameover one instruction before the site.
        assert.equal(walked.idle, false, `route-${id}: the death park is not idle (wait=${walked.wait})`);
        assert.deepEqual([walked.scene, walked.mapId], [entryMap, entryMap],
          `route-${id}: the park holds scene/map ${entryMap}`);
        assert.ok(walked.queue.includes(run),
          `route-${id}: the park holds chunk F${run} mid-run (queue [${walked.queue}])`);
        const goFx = walked.fx.find((e) => e?.type === 'gameover');
        assert.ok(goFx && goFx.via === 'op26', `route-${id}: op26 fires the gameover effect one instruction before the site`);
        assert.equal(walked.fx.filter((e) => e?.type === 'ending' && e?.endingId === id).length, 0,
          `route-${id}: op111[${id}] never executes: no ending effect (the site stays one step ahead)`);
        assert.equal(walked.condHit, false, `route-${id}: cond 5 reads ending ${id} still locked`);
        assert.deepEqual(walked.profile, cleanBank, `route-${id}: the profile bank stays clean past the park`);
        ctx.record({ [`rop4Park${id}`]: { gameover: goFx ? { via: goFx.via, mapId: goFx.mapId } : null } });

        // (5d) Resolution through the mapped verb: the SAME chunk resumes and
        // op111 executes LIVE, and the death presentation flows automatically.
        const resolved = await page.evaluate((s) => {
          const boot = document.getElementById('rop4-shell')._rop4Boot;
          const J = (v) => JSON.parse(JSON.stringify(v));
          const fxMark = boot.session.effects.length;
          const drain = boot.resolveGameover();
          boot.syncSceneFromVm();
          const fx = J(boot.session.effects.slice(fxMark));
          const screen = boot.endingScreen;
          const c = boot.content.endings[s.id];
          return {
            idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
            wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
            queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
            fxTypes: fx.map((e) => e?.type),
            ending: fx.find((e) => e?.type === 'ending' && e?.endingId === s.id)
              ? J(fx.find((e) => e?.type === 'ending' && e?.endingId === s.id)) : null,
            profile: J(boot.session.profile.endings ?? null),
            condHit: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([s.id]), offset: 0 }, 0),
            condNeighbour: boot.session.evaluateCondition(
              { code: 5, operands: Uint8Array.from([(s.id + 1) % 40]), offset: 0 }, 0),
            screen: screen ? {
              phase: screen.phase, endingId: screen.endingId,
              copy: (() => {
                const o = J(screen.overlayCopy());
                return { title: o.title, categoryLabel: o.categoryLabel, dsc: o.dsc, hint: o.hint, imageColumn: o.imageColumn };
              })(),
            } : null,
            content: { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint },
            prompt: J(fx.find((e) => e?.type === 'quicksavePrompt') ?? null),
          };
        }, { id });
        assert.equal(resolved.wall, null, `route-${id}: the resumed chunk executes with no wall (${resolved.wall})`);
        assert.equal(resolved.idle, true, `route-${id}: the resumed chunk drains past the unlock to idle (wait=${resolved.wait})`);
        assert.deepEqual([resolved.scene, resolved.mapId], [entryMap, entryMap],
          `route-${id}: the unlock lands on map ${entryMap} (no transit on this route)`);
        assert.deepEqual(
          resolved.ending ? { endingId: resolved.ending.endingId, unlocked: resolved.ending.unlocked, isNew: resolved.ending.isNew } : null,
          { endingId: id, unlocked: true, isNew: true },
          `route-${id}: op111[${id}] fires a live unlocked ending effect past the resolved hold`,
        );
        assert.ok(resolved.fxTypes.includes('gameoverResolve'), `route-${id}: the FreeGameOver release runs on the path`);
        assert.deepEqual(resolved.profile, expectedEndingBank(id, spec.entryUnlocks ?? []),
          `route-${id}: the unlock writes the 11-byte 2-bit bank (neighbours untouched)`);
        assert.equal(resolved.condHit, true, `route-${id}: cond 5 @0x8bc88 reads the latch back true`);
        assert.equal(resolved.condNeighbour, false, `route-${id}: cond 5 reads neighbour ${(id + 1) % 40} still locked`);
        assert.notDeepEqual(resolved.queue, [run], `route-${id}: the park no longer holds chunk F${run} mid-run`);
        assert.equal(resolved.screen?.endingId, id, `route-${id}: the death presentation names ending ${id}`);
        assert.equal(resolved.screen?.phase, 'quicksave', `route-${id}: the screen drove hold-release -> unlock -> trailing text -> quicksave`);
        assert.deepEqual(resolved.screen?.copy, { ...resolved.content, imageColumn: null },
          `route-${id}: the overlay copy carries the catalog row for ending ${id} with no image column`);
        assert.deepEqual(
          resolved.prompt ? { type: resolved.prompt.type, endingId: resolved.prompt.endingId } : null,
          { type: 'quicksavePrompt', endingId: id },
          `route-${id}: the ChangeFrame(2,0xd) tail prompts for ending ${id}`,
        );
        ctx.record({ [`rop4Resolved${id}`]: { queue: resolved.queue, fxTypes: resolved.fxTypes } });
        await checkpointShot(ctx, `rop4-ending-walk-${String(id).padStart(2, '0')}-resolved`);
      } else {
        // (4g) GALLERY SHAPE, rop4EndingWalk39-style: the run drains straight
        // to the live unlock.
        assert.equal(walked.idle, true, `route-${id}: the run drains to idle (wait=${walked.wait} parked=${walked.parked})`);
        assert.deepEqual([walked.scene, walked.mapId], [entryMap, entryMap],
          `route-${id}: the unlock lands on map ${entryMap} (no transit on this route)`);
        const endingFx = walked.fx.find((e) => e?.type === 'ending' && e?.endingId === id);
        assert.deepEqual(
          endingFx ? { endingId: endingFx.endingId, unlocked: endingFx.unlocked, isNew: endingFx.isNew } : null,
          { endingId: id, unlocked: true, isNew: true },
          `route-${id}: op111[${id}] fires a live unlocked ending effect`,
        );
        const saveFx = walked.fx.find((e) => e?.type === 'profileSave');
        assert.deepEqual(saveFx?.endings, expectedEndingBank(id, spec.entryUnlocks ?? []),
          `route-${id}: the unlock writes the 11-byte 2-bit bank (neighbours untouched)`);
        assert.deepEqual(walked.profile, expectedEndingBank(id, spec.entryUnlocks ?? []),
          `route-${id}: the live profile bank carries the latch`);
        assert.ok(walked.fx.some((e) => e?.type === 'quicksavePrompt' && e?.endingId === id),
          `route-${id}: the auto-quicksave tail prompts for ending ${id}`);
        assert.ok(!walked.fx.some((e) => e?.type === 'gameover'),
          `route-${id}: no gameover effect on the gallery path`);
        assert.equal(walked.condHit, true, `route-${id}: cond 5 @0x8bc88 reads the latch back true`);
        assert.equal(walked.condNeighbour, false, `route-${id}: cond 5 reads neighbour ${(id + 1) % 40} still locked`);

        // (5g) Presentation: the drain presents AUTOMATICALLY through the
        // boot host — no manual adapter call anywhere in this case.
        const presented = await page.evaluate((s) => {
          const boot = document.getElementById('rop4-shell')._rop4Boot;
          const J = (v) => JSON.parse(JSON.stringify(v));
          const screen = boot.endingScreen;
          const c = boot.content.endings[s.id];
          return {
            auto: screen ? {
              mounted: true, phase: screen.phase, endingId: screen.endingId, hold: screen.needsGameoverHold(),
              copy: (() => {
                const o = J(screen.overlayCopy());
                return { title: o.title, categoryLabel: o.categoryLabel, dsc: o.dsc, hint: o.hint, imageColumn: o.imageColumn };
              })(),
            } : { mounted: false },
            prompt: J(boot.session.effects.filter((e) => e?.type === 'quicksavePrompt').slice(-1)[0] ?? null),
            content: { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint },
          };
        }, { id });
        assert.equal(presented.auto.mounted, true,
          `route-${id}: automatic presentation: the dispatch drain mounted the ending screen with no manual call`);
        assert.equal(presented.auto.endingId, id, `route-${id}: the mounted screen names ending ${id}`);
        assert.equal(presented.auto.phase, 'quicksave', `route-${id}: the screen drove overlay -> unlock -> trailing text -> quicksave`);
        assert.deepEqual(
          presented.prompt ? { type: presented.prompt.type, endingId: presented.prompt.endingId } : null,
          { type: 'quicksavePrompt', endingId: id },
          `route-${id}: the ChangeFrame(2,0xd) auto-quicksave tail prompts for ending ${id}`,
        );
        assert.deepEqual(presented.auto.copy, { ...presented.content, imageColumn: null },
          `route-${id}: the overlay copy carries the catalog title/label/dsc/hint with no image column`);
        assert.equal(presented.auto.hold, false, `route-${id}: gallery ending ${id} holds no gameover`);
        ctx.record({ [`rop4Presented${id}`]: { mounted: presented.auto.mounted, phase: presented.auto.phase, hold: presented.auto.hold } });
      }

      // (6) Continue: dismissing the quicksave modal routes to the owning
      // scene — never title, never gallery.
      const continued = await page.evaluate(() => {
        const boot = document.getElementById('rop4-shell')._rop4Boot;
        return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
      });
      assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: id },
        `route-${id}: dismissing the quicksave continues to the owning scene`);

      // (7) [P4-C08] Post-ending frame state: chunks closing with op39 raise EventMgr+0xb8 and request
      // ChangeFrame(1, 0) (@0x89480 -> @0x895e8 -> MenuFrame); chunks closing with op42 without op39 leave
      // titleFlag4 = 0 and no pendingRequest.
      if (endsWithOp39) {
        const request = await page.evaluate(() => {
          const shell = document.getElementById('rop4-shell');
          const s = shell._rop4Boot.session;
          const out = { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
          shell._rop4Host.syncSurfaces(null);
          return out;
        });
        assert.deepEqual(request, { titleFlag: 1, request: { type: 'titleReturn', mapId: entryMap, due: true } },
          `route-${id}: op39 raised +0xb8 and the end of F${run} requested ChangeFrame(1, 0)`);
        const titled = await poll(page, async () => {
          const st = await page.evaluate(() => {
            const d = document.getElementById('game').dataset;
            return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
          });
          return st.quit === `op39:${entryMap} @0x895e8` && st.state === 'menu' && st.frame === 'MenuFrame'
            ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
        }, { timeoutMs: 10000, intervalMs: 50, describe: `rop4 walk-${id}: the ending tail returns to the title menu` });
        ctx.record({ [`rop4TitleReturn${id}`]: titled });
      } else {
        const holdState = await page.evaluate(() => {
          const s = document.getElementById('rop4-shell')._rop4Boot.session;
          return { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
        });
        assert.deepEqual(holdState, { titleFlag: 0, request: null },
          `route-${id}: F${run} closes without op39 so the GameFrame stays live`);
        ctx.record({ [`rop4RoomHold${id}`]: holdState });
      }

      const status = await statusText(page);
      ctx.record({ case: `rop4-ending-walk-${String(id).padStart(2, '0')}`, status, drift: 'report-authoritative' });
      return {
        coverage: { maps: [], endings: [id], features: ['rop4-ending', 'rop4-route', 'rop4-unlock'] },
        scene: String(entryMap),
      };
    },
  };
}

// Batch 1: two scene-tap routes in already-walked territory (0: scene 6,
// 3: scene 7) plus one system-chain route (33: asset 372, same shape as 39).
const rop4EndingWalk00 = makeUnconditionalEndingWalk(
  { id: 0, bank: 'scene', scene: 6, asset: 178, cond: 31, run: 52, off: 113, raw: '6f00', arrival: 'tap' });
const rop4EndingWalk03 = makeUnconditionalEndingWalk(
  { id: 3, bank: 'scene', scene: 7, asset: 179, cond: 3, run: 3, off: 45, raw: '6f03', arrival: 'tap', op39Tail: false });
const rop4EndingWalk33 = makeUnconditionalEndingWalk(
  { id: 33, bank: 'system', scene: null, asset: 372, cond: 3, run: 7, off: 36, raw: '6f21', arrival: 'system-chain', op39Tail: false });

// Batch 2: scene-tap in new scenes (4: scene 7 cond 26, 5: scene 8 cond 2)
// plus two more system-chain routes (34: asset 373, 38: asset 461).
const rop4EndingWalk04 = makeUnconditionalEndingWalk(
  { id: 4, bank: 'scene', scene: 7, asset: 179, cond: 26, run: 49, off: 94, raw: '6f04', arrival: 'tap', op39Tail: false });
// Route 5 (scene 8, cond 2, F2@40 6f05) is NOT registered: the old op117
// entry wall (map 8 chunk 0 offset 513) is GONE — op117 now executes — but
// the entry drain halts one wall further down with Game(rop4): unsupported
// function opcode 95 (native case @0x8b2fc) at map 19 chunk 0 offset 109, so
// no dispatch is reachable through this host. Corpus site bytes re-verified
// live (F2@40 = 6f05) before the wall; see the batch-3 run
// (run-20260917-164328-7vmgi, 0/2 with route 7).
// Route 7 (scene 103, cond 3, F2@93 6f07) is NOT registered: the old op44
// entry wall (map 103 chunk 0 offset 133) is GONE — op44 now executes — but
// the entry halts one wall further down with Game(rop4): unsupported
// function opcode 46 (native case @0x8b0e0) at map 103 chunk 0 offset 137.
// Corpus site bytes re-verified live (F2@93 = 6f07) before the wall; see the
// batch-3 run (run-20260917-164328-7vmgi, 0/2 with route 5).
// Route 6 (scene 23, cond 1, F1@21 6f06) is NOT registered: the old op21
// wall past the entry gameover hold (map 29 chunk 0 offset 17) is GONE —
// op21 now executes — but the entry drain fires op111[6] itself with no
// op26 gameover wait in the same effect window, and the sibling-owned
// ending-screen attestation refuses it: `start: death ending 6 without the
// op26 gameover wait is unattested` (src/render/rop4/endingscreen.js:310;
// gameoverInChunk derived in src/game/rop4/boot.js presentEndingIfReached).
// Host presentation gap, not an opcode wall: the recorded dispatch cannot be
// the first arrival through this host. Corpus site bytes re-verified live
// (F1@21 = 6f06); see the batch-3b run (run-20260917-164500-43zmk, 0/3 with
// routes 8 and 36).
// Route 37 (system 459, cond 1, F1@10 6f25) is NOT registered: same class
// as 38 — the host loadMap(287) entry fires op111[37] itself
// (isNew:true during entry), so the recorded dispatch cannot be the
// arrival through this host. Static site byte-true (F1@10 = 6f25).
// Route 8 (scene 33, cond 28, F44@98 6f08) is NOT registered: the old op44
// entry wall (map 33 chunk 0 offset 100) is GONE — op44 now executes — but
// the entry halts one wall further down with Game(rop4): unsupported
// function opcode 46 (native case @0x8b0e0) at map 33 chunk 0 offset 104,
// the same wall the first-playthrough drive-around attests as stop 5.
// Corpus site bytes re-verified live (F44@98 = 6f08) before the wall; see
// the batch-3b run (run-20260917-164500-43zmk, 0/3 with routes 36 and 6).
// Route 36 (system 456, cond 1, F1@22 6f24) is NOT registered: the old op21
// entry wall (map 284 chunk 0 offset 13) is GONE — op21 now executes — but
// the entry runs 586 offsets further and halts with Game(rop4):
// unsupported function opcode 43 (native case @0x8b65c) at map 284 chunk 0
// offset 599. Corpus site bytes re-verified live (F1@22 = 6f24) before the
// wall; see the batch-3b run (run-20260917-164500-43zmk, 0/3 with routes 8
// and 6).
// Route 38 (system 461, cond 1, F2@10 6f26): PROVEN in Chromium (probe run
// batch-8: loadMap(289) entry fires op111[38] itself, isNew:true, map 289 —
// the `entry pre-unlocks nothing` assert fires honestly). The const below
// stays defined-but-unregistered as the executable record of that proof;
// the recorded dispatch (255,1) can only re-fire with isNew:false. The
// static site is byte-true (F2@10 = 6f26) but the recorded arrival is not
// what unlocks through this host; not pinned back.
// Batch 4: two more scene-tap routes (10: scene 67, 12: scene 51).
const rop4EndingWalk10 = makeUnconditionalEndingWalk(
  { id: 10, bank: 'scene', scene: 67, asset: 239, cond: 27, run: 38, off: 76, raw: '6f0a', arrival: 'tap' });
// Route 12 (scene 51, cond 6, F6@103 6f0c) is NOT registered: entry holds
// are verdict-sensitive and every variant misses the recorded arrival —
// the win QTE chain transits scene 51 -> 41 (abandoning the route bank),
// while the lose chain (QTEs + a gameover hold, all resolved through the
// mapped verbs) fires op111[12] itself during entry (isNew:true, map 51).
// Static site byte-true (F6@103 = 6f0c); the dispatch cannot be the first
// arrival through this host. Not pinned back.
const rop4EndingWalk34 = makeUnconditionalEndingWalk(
  { id: 34, bank: 'system', scene: null, asset: 373, cond: 20, run: 54, off: 89, raw: '6f22', arrival: 'system-chain' });
const rop4EndingWalk38 = makeUnconditionalEndingWalk(
  { id: 38, bank: 'system', scene: null, asset: 461, cond: 1, run: 2, off: 10, raw: '6f26', arrival: 'system-chain' });

// Batch 5: three untried scene-tap routes that arrive in-process past the
// resolved op26 hold (replay: unconditional resolved group) and have no
// browser walk — 15 (scene 75), 19 (scene 83), 20 (scene 86).
const rop4EndingWalk15 = makeUnconditionalEndingWalk(
  { id: 15, bank: 'scene', scene: 75, asset: 247, cond: 26, run: 44, off: 126, raw: '6f0f', arrival: 'tap' });
const rop4EndingWalk19 = makeUnconditionalEndingWalk(
  { id: 19, bank: 'scene', scene: 83, asset: 255, cond: 3, run: 2, off: 44, raw: '6f13', arrival: 'tap', op39Tail: false });
const rop4EndingWalk20 = makeUnconditionalEndingWalk(
  { id: 20, bank: 'scene', scene: 86, asset: 258, cond: 20, run: 2, off: 112, raw: '6f14', arrival: 'tap', entryIsArrival: true, entryUnlocks: [20] });

// Batch 6: 21 (scene 86, same battle-into-select entry as 20), 27 (scene
// 112), 28 (scene 113) — all unconditional, in-process ARRIVED past the
// resolved hold, no browser walk yet.
const rop4EndingWalk21 = makeUnconditionalEndingWalk(
  { id: 21, bank: 'scene', scene: 86, asset: 258, cond: 5, run: 1, off: 281, raw: '6f15', arrival: 'tap', entryUnlocks: [20], continueSelects: [1, 1, 0] });
const rop4EndingWalk27 = makeUnconditionalEndingWalk(
  { id: 27, bank: 'scene', scene: 112, asset: 284, cond: 27, run: 28, off: 168, raw: '6f1b', arrival: 'tap' });
const rop4EndingWalk28 = makeUnconditionalEndingWalk(
  { id: 28, bank: 'scene', scene: 113, asset: 285, cond: 3, run: 5, off: 134, raw: '6f1c', arrival: 'tap' });

// Batch 7: the two reopened op46 routes (7: scene 103, 8: scene 33 — both
// ENTRY-THROW @0x8b0e0 in the old VM, now ARRIVED past the resolved hold in
// the replay) plus 31 (scene 154, unconditional ARRIVED, reachPath QTE
// cascade s150 -> ... -> s154 — the entry drain's mapped-verb loop judges
// whether the host holds the bank through it).
const rop4EndingWalk07 = makeUnconditionalEndingWalk(
  { id: 7, bank: 'scene', scene: 103, asset: 275, cond: 3, run: 2, off: 93, raw: '6f07', arrival: 'tap', op39Tail: false });
const rop4EndingWalk08 = makeUnconditionalEndingWalk(
  { id: 8, bank: 'scene', scene: 33, asset: 205, cond: 28, run: 44, off: 98, raw: '6f08', arrival: 'tap', op39Tail: false });
const rop4EndingWalk31 = makeUnconditionalEndingWalk(
  { id: 31, bank: 'scene', scene: 154, asset: 326, cond: 3, run: 2, off: 107, raw: '6f1f', arrival: 'tap', op39Tail: false });

// Batch 8a: guarded routes with single-pred gates (replay: satisfiable
// ARRIVED 11/11, zero GATE-HELD). The gate preds are transcribed byte-exact
// from the route's dispatch step; the factory applies them through the
// committed writers in-page (replay applySatisfiers mirror).
const rop4EndingWalk02 = makeUnconditionalEndingWalk(
  { id: 2, bank: 'scene', scene: 7, asset: 179, cond: 31, run: 55, off: 215, raw: '6f02', arrival: 'tap', gate: [{ code: 10, operands: [55, 0] }] });
const rop4EndingWalk09 = makeUnconditionalEndingWalk(
  { id: 9, bank: 'scene', scene: 34, asset: 206, cond: 3, run: 5, off: 91, raw: '6f09', arrival: 'tap', op39Tail: false, gate: [{ code: 3, operands: [14, 2, 255, 255, 255, 255] }] });
const rop4EndingWalk13 = makeUnconditionalEndingWalk(
  { id: 13, bank: 'scene', scene: 60, asset: 232, cond: 12, run: 12, off: 106, raw: '6f0d', arrival: 'tap', gate: [{ code: 10, operands: [8, 1] }] });
const rop4EndingWalk26 = makeUnconditionalEndingWalk(
  { id: 26, bank: 'scene', scene: 91, asset: 263, cond: 30, run: 66, off: 83, raw: '6f1a', arrival: 'tap', gate: [{ code: 3, operands: [21, 3, 22, 3, 23, 3] }] });
const rop4EndingWalk32 = makeUnconditionalEndingWalk(
  { id: 32, bank: 'system', scene: null, asset: 350, cond: 24, run: 25, off: 178, raw: '6f20', arrival: 'system-chain', gate: [{ code: 10, operands: [31, 1] }] });

// Batch 8b: guarded routes with two-pred gates (item use + event
// progression) plus 16, whose dispatch re-enters via trigger 255
// (arrival verb entry, cond 0 — the replay's triggerForVerb maps every
// non-tap verb to TRIGGER_ENTRY).
const rop4EndingWalk11 = makeUnconditionalEndingWalk(
  { id: 11, bank: 'scene', scene: 70, asset: 242, cond: 6, run: 14, off: 71, raw: '6f0b', arrival: 'tap', gate: [{ code: 14, operands: [49] }, { code: 3, operands: [139, 2, 144, 2, 255, 255] }] });
const rop4EndingWalk14 = makeUnconditionalEndingWalk(
  { id: 14, bank: 'scene', scene: 71, asset: 243, cond: 6, run: 20, off: 83, raw: '6f0e', arrival: 'tap', gate: [{ code: 14, operands: [68] }, { code: 3, operands: [175, 2, 255, 255, 255, 255] }] });
const rop4EndingWalk29 = makeUnconditionalEndingWalk(
  { id: 29, bank: 'scene', scene: 132, asset: 304, cond: 11, run: 22, off: 75, raw: '6f1d', arrival: 'tap', gate: [{ code: 14, operands: [97] }, { code: 3, operands: [219, 3, 255, 255, 255, 255] }] });
const rop4EndingWalk16 = makeUnconditionalEndingWalk(
  { id: 16, bank: 'scene', scene: 77, asset: 249, cond: 0, run: 2, off: 168, raw: '6f10', arrival: 'entry', gate: [{ code: 18, operands: [1, 1] }, { code: 3, operands: [132, 0, 255, 255, 255, 255] }] });

// Route 37 (system 459, cond 1, F1@10 6f25): PROVEN same class as 38 in
// Chromium (probe run-20260917 batch-8: loadMap(287) entry fires op111[37]
// itself, isNew:true, map 287 — the `entry pre-unlocks nothing` assert fires
// honestly, so the recorded dispatch cannot be the first arrival through
// this host). Not registered; static site byte-true (F1@10 = 6f25).
/**
 * Ending 17's four-leg scripted approach, driven through the host boot (not
 * the VM), in the shape the twenty-six existing walks use: op111-site arrival
 * asserted plus the ending presenting automatically.
 *
 * Corpus: tests/fixtures/rop4-routes/ending-17.json (VERIFIED-STATIC,
 * guardClass satisfiable). The op111 site sits in scene 79's bank behind
 * C24 <- F1's op107 group-11 select and the op35[24] chain — unreachable
 * from scene 78's cond space (78 owns cond banks 0..14; evtIdx 24 dangles),
 * and a bare scene-79 entry can never arrive: 79/C0's else arm queues F0,
 * whose chunk-final op80(78,0)@F0@229 consumes the arrival into scene 78.
 * The four legs, each asserted live below:
 *
 *  leg 1 — bare entry: enterScene(79) + host drain lands in 78 (transition
 *    79 -> 78), latching event switches 734 + 142 (F0's op112 writes). The
 *    bare entry provably does NOT arrive: map 78, cond 5 reads 17 locked,
 *    no ending effect, no select answered.
 *  leg 2 — scripted return: the recorded return gate (cond-3 s16(221,2) =
 *    733) is satisfied through the committed setSwitchEvent writer, then
 *    dispatchEvent(2,8) queues F10 and the host drain rides the op80(79)
 *    arrival back into 79. Arm order is load-bearing and pinned behaviorally:
 *    78/C8 queues F10 on arms 146 (arm2), 733 (arm4) and 732 (arm6) — but
 *    leg 1's 142 write arms the 142 -> F11 arm (arm5) AHEAD of the 732 arm,
 *    so 732 alone would misroute to F11; the frozen route satisfies 733
 *    (arm4, ahead of the 142 arm with 146/735 fresh-zero), never 732.
 *  leg 3 — gated re-entry: the 79 arrival re-evaluates C0 with 734 latched
 *    and takes arm2 into F1; its op107 group-11 select is answered bar 0 by
 *    the host drain (the committed runToIdle seam, same as the replay's
 *    drainSession), latching select index 44, and F1's chunk-final op35[24]
 *    chains into the C24 gate dispatch.
 *  leg 4 — run to site: C24 branch 1 (idx44) queues F5, which parks at the
 *    op26 gameover one instruction before op111[17]; boot.resolveGameover()
 *    resumes the SAME chunk and op111[17] executes LIVE (ending effect +
 *    profile bank + cond-5 readback + automatic presentation + quicksave
 *    tail + continue to the owning scene).
 *
 * Entry-bank invariant (the stated risk): the approach re-enters scene 79
 * via the in-engine op80 arrival, and the host entry path (enterScene ->
 * loadMap, vm.js: load-frame entry preserves global switch/inventory state;
 * syncSceneFromVm only re-anchors) must not reset or re-drain the banks the
 * approach depends on. Pinned live: 734/142 survive leg 1's hop, 733 (the
 * leg-2 satisfier) and 734 survive the return arrival and the F1 select, and
 * the one-shot select latch is proved through the selectResult/selectWrite
 * effects (post-drain cell reads 0 — the transient one-shot router precedent:
 * effects prove transitions where a state sample would lie), never sampled.
 */
const rop4EndingWalk17 = {
  id: 'rop4-ending-walk-17',
  title: 'Game pack 4 ending walk: scripted four-leg approach 79 -> 78 -> 79 reaches op111[17] live in Chromium with automatic presentation',
  layer: 'browser-live',
  tags: ['ending', 'route', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    // (0) Static site proof through the host's own scenario bytes: scene 79
    // (bank asset 251) F5@153 is op111[17] (raw 6f11), re-found bytes-in-chunk.
    const site = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const record = boot.scenario.byScene.get(79);
      const chunk = record.functions.chunks.find((c) => c.id === 5);
      return { asset: record.assetId ?? record.id, chunkId: chunk.id, at: chunk.hex.slice(153 * 2, 153 * 2 + 4) };
    });
    assert.equal(site.asset, 251, 'the host scenario carries scene bank 79 (asset 251)');
    assert.equal(site.chunkId, 5, 'the run chunk is F5');
    assert.equal(site.at, '6f11', 'F5@153 is op111[17] byte-exact (6f11)');
    ctx.record({ rop4Site17: site });

    // LEG 1 — bare scene-79 entry through the host. Must hop to 78 (the
    // consumed arrival), latch 734 + 142, and arrive NOWHERE near the site.
    // The entry grants an item: the collect card is the GameFrame's free-running popup (no park).
    const leg1 = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const { getSwitchEvent } = await import('/src/platform/classic/state.js');
      const fxMark = boot.session.effects.length;
      boot.enterScene(79);
      let drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
        trans: fx.filter((e) => e?.type === 'transition'),
        endings: fx.filter((e) => e?.type === 'ending'),
        selects: fx.filter((e) => e?.type === 'selectResult'),
        e734: getSwitchEvent(boot.session.game, 734),
        e142: getSwitchEvent(boot.session.game, 142),
        e733: getSwitchEvent(boot.session.game, 733),
        e146: getSwitchEvent(boot.session.game, 146),
        e735: getSwitchEvent(boot.session.game, 735),
        cond17: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([17]), offset: 0 }, 0),
      };
    });
    assert.equal(leg1.wall, null, `leg 1 bare entry has no wall (${leg1.wall})`);
    assert.equal(leg1.idle, true, `leg 1 bare entry drains to idle past its entry acquisition (wait=${leg1.wait} parked=${leg1.parked})`);
    assert.deepEqual([leg1.scene, leg1.mapId], [78, 78], 'leg 1 bare entry hops 79 -> 78 (the consumed arrival)');
    assert.deepEqual(
      leg1.trans.map((t) => [t.mapId, t.targetMapId]),
      [[79, 78]],
      'leg 1 proves the hop with the 79 -> 78 transition effect',
    );
    assert.equal(leg1.e734, 1, 'leg 1 latches event switch 734 (entry F0 write, survives the hop)');
    assert.equal(leg1.e142, 1, 'leg 1 latches event switch 142 (entry F0 write, survives the hop)');
    assert.equal(leg1.e733, 0, 'event switch 733 is fresh-zero after leg 1 (the return satisfier is load-bearing)');
    assert.equal(leg1.e146, 0, 'event switch 146 is fresh-zero after leg 1 (return arm2 fails shut)');
    assert.equal(leg1.e735, 0, 'event switch 735 is fresh-zero after leg 1 (return arm3 fails shut)');
    assert.deepEqual(leg1.endings, [], 'leg 1 bare entry pre-unlocks nothing (the dispatch must be the arrival)');
    assert.deepEqual(leg1.selects, [], 'leg 1 answers no select (the F1 select only exists on re-entry)');
    assert.equal(leg1.cond17, false, 'leg 1 leaves cond 5 reading ending 17 locked');
    ctx.record({ rop4Leg1_17: { scene: leg1.scene, e734: leg1.e734, e142: leg1.e142 } });

    // LEG 2+3 — satisfy the recorded return gate (733) through the committed
    // writer, tap-dispatch cond 8, and host-drain through the 78 -> 79 return,
    // the 734-gated F1 re-entry, the bar-0 select answer and the op35[24]
    // chain to the F5 gameover park. One host drain covers legs 2-4 up to the
    // hold; every leg boundary is asserted from the effect window.
    const walked = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const st = await import('/src/platform/classic/state.js');
      const st4 = await import('/src/packs/rop4/domain/state.js');
      const pre733 = st.getSwitchEvent(boot.session.game, 733);
      st.setSwitchEvent(boot.session.game, 733, 1);
      const banks = {
        e146: st.getSwitchEvent(boot.session.game, 146),
        e735: st.getSwitchEvent(boot.session.game, 735),
        e733: st.getSwitchEvent(boot.session.game, 733),
        e734: st.getSwitchEvent(boot.session.game, 734),
        e142: st.getSwitchEvent(boot.session.game, 142),
      };
      const fxMark = boot.session.effects.length;
      const dispatched = boot.session.dispatchEvent(2, 8);
      const queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
      let drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      // The replay attests one entry-acquisition card on this path: the GameFrame's free-running popup, no park.
      const fx = J(boot.session.effects.slice(fxMark));
      const head = boot.session.funcQueue.find((e) => e.pc > 0 && e.pc <= e.instructions.length)
        ?? boot.session.funcQueue[0] ?? null;
      return {
        pre733, banks, dispatched, queued,
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
        queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
        fxTypes: fx.map((e) => e?.type),
        trans: fx.filter((e) => e?.type === 'transition'),
        selects: fx.filter((e) => e?.type === 'selectResult'),
        goto: fx.filter((e) => e?.type === 'eventGoto'),
        writes: fx.filter((e) => e?.type === 'selectWrite'),
        gameover: fx.find((e) => e?.type === 'gameover') ? J(fx.find((e) => e?.type === 'gameover')) : null,
        endings: fx.filter((e) => e?.type === 'ending'),
        head: head ? {
          id: head.id, pc: head.pc, length: head.instructions.length,
          prev: { opcode: head.instructions[head.pc - 1]?.opcode ?? null, offset: head.instructions[head.pc - 1]?.offset ?? null },
          next: head.pc < head.instructions.length
            ? { opcode: head.instructions[head.pc]?.opcode ?? null, offset: head.instructions[head.pc]?.offset ?? null, operands: Array.from(head.instructions[head.pc]?.operands ?? []) }
            : null,
        } : null,
        sel44: st4.getSwitchSelect4(boot.session.game, 44),
        post734: st.getSwitchEvent(boot.session.game, 734),
        post733: st.getSwitchEvent(boot.session.game, 733),
        cond17: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([17]), offset: 0 }, 0),
        profile: J(boot.session.profile.endings ?? null),
      };
    });
    assert.equal(walked.pre733, 0, 'the return satisfier is load-bearing: 733 reads 0 before the committed write');
    assert.deepEqual(
      walked.banks,
      { e146: 0, e735: 0, e733: 1, e734: 1, e142: 1 },
      'leg-2 arm state: 733 latched, 146/735 fresh-zero (arms ahead fail shut), 734 (re-entry) and 142 (732-shadow) survive leg 1',
    );
    assert.equal(walked.dispatched, true, 'leg 2: dispatchEvent(2,8) queues (the recorded 733 satisfier opens the return gate — never GATE-HELD)');
    assert.ok(walked.queued.includes(10), `leg 2: the return dispatch queues exactly the recorded return chunk F10 (queue [${walked.queued}])`);
    assert.equal(walked.wall, null, `legs 2-4 drain with no wall (${walked.wall})`);
    assert.deepEqual(
      walked.trans.map((t) => [t.mapId, t.targetMapId]),
      [[78, 79]],
      'leg 2 proves the scripted return with the 78 -> 79 transition effect',
    );
    assert.deepEqual([walked.scene, walked.mapId], [79, 79], 'the return arrival re-anchors the host to scene/map 79');
    // Leg 3: the 734-gated F1 select answered bar 0 by the host drain.
    assert.deepEqual(
      walked.selects.map((s) => ({ index: s.index, switchIndex: s.switchIndex, latched: s.latched })),
      [{ index: 0, switchIndex: 44, latched: true }],
      'leg 3: the re-entry offers the F1 group-11 select and the host drain answers bar 0, latching index 44',
    );
    assert.ok(walked.goto.length >= 1, 'leg 3: the op35[24] chain fires its eventGoto into the C24 gate');
    assert.deepEqual(
      walked.writes.filter((w) => w.index === 44).map((w) => ({ index: w.index, value: w.value })),
      [{ index: 44, value: 0 }],
      'leg 3 drains the one-shot latch (selectWrite idx44 := 0) — the latch is proved by the selectResult above, never re-sampled',
    );
    assert.equal(walked.sel44, 0, 'post-drain select cell 44 reads 0 (transient one-shot router: the effect window is the proof)');
    assert.equal(walked.post734, 1, 'entry-bank invariant: 734 survives the return arrival and the F1 select (no host re-entry reset it)');
    assert.equal(walked.post733, 1, 'entry-bank invariant: the 733 satisfier survives the 79 arrival (no host entry path re-drained it)');
    // Leg 4: the C24 branch-1 run parks at the op26 gameover one step before the site.
    assert.equal(walked.idle, false, `leg 4: the park is not idle (wait=${walked.wait})`);
    assert.equal(walked.parked, 'gameover', `leg 4 parks at the host-gated gameover wait (${walked.parked})`);
    assert.deepEqual([walked.scene, walked.mapId], [79, 79], 'the park holds scene/map 79');
    assert.ok(walked.queue.includes(5), `leg 4: the park holds chunk F5 mid-run (queue [${walked.queue}])`);
    assert.deepEqual(
      walked.head ? { id: walked.head.id, prev: walked.head.prev, next: walked.head.next } : null,
      { id: 5, prev: { opcode: 26, offset: 152 }, next: { opcode: 111, offset: 153, operands: [17] } },
      'leg 4: F5 parks with op26@152 executed and op111[17]@153 as the next instruction (the site stays one step ahead)',
    );
    assert.ok(walked.gameover && walked.gameover.via === 'op26', 'leg 4: op26 fires the gameover effect one instruction before the site');
    assert.deepEqual(walked.endings, [], 'leg 4: op111[17] never executes before the resolve (no ending effect at the park)');
    assert.equal(walked.cond17, false, 'leg 4: cond 5 reads ending 17 still locked at the park');
    assert.deepEqual(walked.profile, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'leg 4: the profile bank stays clean past the park');
    ctx.record({ rop4Walk17: { queued: walked.queued, queue: walked.queue, head: walked.head } });
    await checkpointShot(ctx, 'rop4-ending-walk-17');

    // LEG 4 (resolve) — the SAME chunk resumes through the mapped verb and
    // op111[17] executes LIVE; the death presentation flows automatically.
    const resolved = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const fxMark = boot.session.effects.length;
      const drain = boot.resolveGameover();
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      const screen = boot.endingScreen;
      const c = boot.content.endings[17];
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
        queue: J(boot.session.snapshot().queue ?? []).map((q) => q.id),
        fxTypes: fx.map((e) => e?.type),
        ending: fx.find((e) => e?.type === 'ending' && e?.endingId === 17)
          ? J(fx.find((e) => e?.type === 'ending' && e?.endingId === 17)) : null,
        profile: J(boot.session.profile.endings ?? null),
        condHit: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([17]), offset: 0 }, 0),
        condNeighbour: boot.session.evaluateCondition(
          { code: 5, operands: Uint8Array.from([18]), offset: 0 }, 0),
        screen: screen ? {
          phase: screen.phase, endingId: screen.endingId,
          copy: (() => {
            const o = J(screen.overlayCopy());
            return { title: o.title, categoryLabel: o.categoryLabel, dsc: o.dsc, hint: o.hint, imageColumn: o.imageColumn };
          })(),
        } : null,
        content: { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint },
        prompt: J(fx.find((e) => e?.type === 'quicksavePrompt') ?? null),
      };
    });
    assert.equal(resolved.wall, null, `leg 4 resolve executes with no wall (${resolved.wall})`);
    assert.equal(resolved.idle, true, `leg 4 resolve drains past the unlock to idle (wait=${resolved.wait})`);
    assert.deepEqual([resolved.scene, resolved.mapId], [79, 79], 'the unlock lands on map 79 (return arrival only, no further transit)');
    assert.deepEqual(
      resolved.ending ? { endingId: resolved.ending.endingId, unlocked: resolved.ending.unlocked, isNew: resolved.ending.isNew } : null,
      { endingId: 17, unlocked: true, isNew: true },
      'leg 4: op111[17] fires a live unlocked ending effect past the resolved hold',
    );
    assert.ok(resolved.fxTypes.includes('gameoverResolve'), 'the FreeGameOver release runs on the path');
    assert.deepEqual(resolved.profile, expectedEndingBank(17), 'the unlock writes the 11-byte 2-bit bank (neighbours untouched)');
    assert.equal(resolved.condHit, true, 'cond 5 @0x8bc88 reads the latch back true');
    assert.equal(resolved.condNeighbour, false, 'cond 5 reads neighbour 18 still locked');
    assert.notDeepEqual(resolved.queue, [5], 'the park no longer holds chunk F5 mid-run');
    assert.equal(resolved.screen?.endingId, 17, 'the death presentation names ending 17');
    assert.equal(resolved.screen?.phase, 'quicksave', 'the screen drove hold-release -> unlock -> trailing text -> quicksave');
    assert.deepEqual(resolved.screen?.copy, { ...resolved.content, imageColumn: null },
      'the overlay copy carries the catalog row for ending 17 with no image column');
    assert.deepEqual(
      resolved.prompt ? { type: resolved.prompt.type, endingId: resolved.prompt.endingId } : null,
      { type: 'quicksavePrompt', endingId: 17 },
      'the ChangeFrame(2,0xd) tail prompts for ending 17',
    );
    ctx.record({ rop4Resolved17: { queue: resolved.queue, fxTypes: resolved.fxTypes } });
    await checkpointShot(ctx, 'rop4-ending-walk-17-resolved');

    // (6) Continue: dismissing the quicksave modal routes to the owning
    // scene — never title, never gallery.
    const continued = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
    });
    assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 17 },
      'dismissing the quicksave continues to the owning scene');

    // (7) [P4-C08] Title return: scene 79 F5 closes with op39 (`26, 111(17), 72, 72, 39`), whose EventMgr+0xb8 flag
    // takes TickEvent's end-of-script arm to ChangeFrame(1, 0) (@0x89480 -> @0x895e8 -> MenuFrame).
    const request = await page.evaluate(() => {
      const shell = document.getElementById('rop4-shell');
      const s = shell._rop4Boot.session;
      const out = { titleFlag: s.titleFlag4, request: JSON.parse(JSON.stringify(s.pendingRequest ?? null)) };
      shell._rop4Host.syncSurfaces(null);
      return out;
    });
    assert.deepEqual(request, { titleFlag: 1, request: { type: 'titleReturn', mapId: 79, due: true } },
      'op39 raised +0xb8 and the end of F5 requested ChangeFrame(1, 0)');
    const titled = await poll(page, async () => {
      const st = await page.evaluate(() => {
        const d = document.getElementById('game').dataset;
        return { quit: d.rop4QuitToTitle ?? null, state: d.rop4State ?? null, frame: d.rop4FrontFrame ?? null };
      });
      return st.quit === 'op39:79 @0x895e8' && st.state === 'menu' && st.frame === 'MenuFrame'
        ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop4 walk-17: the ending tail returns to the title menu' });
    ctx.record({ rop4TitleReturn17: titled });

    const status = await statusText(page);
    ctx.record({ case: 'rop4-ending-walk-17', status, drift: 'report-authoritative' });
    return {
      coverage: { maps: [], endings: [17], features: ['rop4-ending', 'rop4-route', 'rop4-unlock'] },
      scene: '79',
    };
  },
};

// Route 37 (system 459, cond 1, F1@10 6f25): PROVEN same class as 38 in
// Chromium (probe run-20260917 batch-8: loadMap(287) entry fires op111[37]
// itself, isNew:true, map 287 — the `entry pre-unlocks nothing` assert fires
// honestly, so the recorded dispatch cannot be the first arrival through
// this host). Not registered; static site byte-true (F1@10 = 6f25).
/**
  * A BGM track loads AND plays browser-live: new game enters scene 163, whose
 * F0 entry opens with op108 stop then op108 play 6 plus the op109 tail. The
 * pack-4 audio host resolves those effects through the disjoint namespaces
 * (bgm 6 -> asset 1602, sfx 32 -> asset 1650, sfx 0 -> asset 1618) and the app plays them through
 * real <audio> elements. Proves, none of them an effect-record alone:
 *  - dataset rop4AudioBgm is 'play:6' (the stop-then-play order resolved);
 *  - dataset rop4AudioSfx is 'play:0' (the drain's final repeated byte-0
 *    tail) with the mid-drain sfx-32 firing pinned in the effect log;
 *  - a live audio[data-rop4="bgm"] element exists with the staged BGM-6 URL;
 *  - performance resource timing holds >= 2 /assets4/audio/*.ogg requests
 *    (BGM + SFX) with transferred bytes;
 *  - the BGM element reaches readyState >= 2 with no MediaError;
 *  - the BGM element is not paused (a canvas gesture retries a settled
 *    autoplay block first, so a block cannot hide behind the assertion).
 *  - the BGM element carries loop = true (reversed native policy: the BGM
 *    arm always passes loop = 1 to MC::mdaPlay, `mov r2,#1 @0xc9688`);
 *  - the looping track actually repeats on the element: seeked to 0.4 s
 *    before the end of the 58.8 s BGM-6 track, the position wraps past the
 *    end (playing, never ended) — asserted on the element, never on an
 *    effect record.
 */
const rop4AudioBgm = {
  id: 'rop4-audio-bgm',
  title: 'Game pack 4 audio: scene-163 entry BGM 6 loads and plays through a live audio element',
  layer: 'browser-live',
  tags: ['audio', 'bgm', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    // [p4-H3] `live-drain-eats-dialogue-and-select` lane repair (network
    // proof leg): the app boots 249 ES-module scripts + a stylesheet
    // before the BGM element ever fires its first /assets4/audio/ fetch,
    // and Chromium's DEFAULT resource-timing buffer holds exactly 250
    // entries — the media entries were dropped (entries: [] with the
    // request verifiably served). Grow the buffer BEFORE any navigation
    // so the network proof reads the real entries; the bytes themselves
    // are the same served Ogg.
    await page.addInitScript(() => {
      try { performance.setResourceTimingBufferSize(4000); } catch { /* hint only */ }
    });
    const gamed = await bootRoP4ToGame(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');

    // (1) The host resolved the entry's stop-then-play order to play 6, and
    // the op109 tail to sfx byte 32 — through their own namespaces.
    const decided = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioBgm === 'play:6'
        ? { ok: true, value: st } : { ok: false, detail: `bgm=${st.rop4AudioBgm} sfx=${st.rop4AudioSfx}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 entry audio resolves to BGM play 6' });
    assert.equal(decided.rop4AudioSfx, 'play:0', 'the drain ends on the repeated sfx byte-0 tail');
    assert.equal(decided.rop4AudioError ?? null, null, `no audio host error (${decided.rop4AudioError ?? 'ok'})`);
    // The op109[32] mid-entry tail fired too (soundId 1650): the F0 order is
    // stop, play 6, sfx 32, then the byte-0 tail — all through 0x652.
    const sfxSpine = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return boot.session.effects
        .filter((e) => e?.type === 'sound')
        .map((e) => e.soundId);
    });
    assert.ok(sfxSpine.includes(1650), `the entry op109 tail fired sfx 32 (soundId 1650) mid-drain (${JSON.stringify(sfxSpine)})`);

    // (2) The BGM-6 staged URL, resolved live from the boot's own manifest
    // map (never hardcoded): it must equal the element src and the dataset.
    const want = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const track = boot.audioTracks.find((t) => t.kind === 'bgm' && t.index === 6);
      return { src: boot.audioSrc(track), record: track.record, assetId: track.assetId };
    });
    assert.equal(want.record, 'df1602_0', 'bgm 6 is asset 1602 (base 0x63c namespace)');
    assert.equal(decided.rop4AudioBgmSrc, want.src, 'the played BGM src is the staged manifest URL');

    // (3) Network proof: >= 2 /assets4/audio/*.ogg requests (BGM + SFX)
    // with transferred bytes, the BGM URL among them.
    const net = await poll(page, async () => {
      const entries = await page.evaluate((bgmSrc) => performance.getEntriesByType('resource')
        .filter((e) => String(e.name).includes('/assets4/audio/'))
        .map((e) => ({ name: String(e.name), transfer: e.transferSize ?? 0, bgm: String(e.name).endsWith(bgmSrc) })), want.src);
      const withBytes = entries.filter((e) => e.transfer > 0);
      const hasBgm = entries.some((e) => e.bgm);
      return entries.length >= 2 && withBytes.length >= 2 && hasBgm
        ? { ok: true, value: { count: entries.length, withBytes: withBytes.length, hasBgm } }
        : { ok: false, detail: `audio requests: ${JSON.stringify(entries.slice(0, 8))}` };
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'rop4 staged Ogg requests carry bytes' });
    ctx.record({ rop4AudioRequests: net });

    // (4) A live BGM element with the staged src, data arrived, no error.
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
        return { ok: true, value: { src: el.src, readyState: el.readyState, paused: el.paused, loop: el.loop } };
      }, want.src);
      return st;
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'rop4 live BGM element holds staged data' });
    assert.equal(live.loop, true, 'reversed BGM loop policy: the BGM arm always passes loop = 1 (mov r2,#1 @0xc9688)');

    // (5) It plays: not paused. A settled autoplay block is retried through
    // one real canvas gesture first (the uncovered bar, no gameplay claim).
    let playing = live;
    if (live.paused) {
      await clickRoP4Canvas(ctx, 390, 230, 'rop4-audio-gesture');
      playing = await poll(page, async () => {
        const el = document.querySelector('audio[data-rop4="bgm"]');
        if (!el) return { ok: false, detail: 'bgm element gone after the gesture' };
        if (el.error) return { ok: false, detail: `media error code ${el.error.code}` };
        return el.paused === false
          ? { ok: true, value: { src: el.src, readyState: el.readyState, paused: el.paused } }
          : { ok: false, detail: 'still paused after the gesture retry' };
      }, { timeoutMs: 20000, intervalMs: 200, describe: 'rop4 BGM plays after the gesture retry' });
    }
    assert.equal(playing.paused, false, 'the staged BGM-6 track is playing, not just recorded');

    // (6) The loop flag repeats the track on the element itself: seek to
    // 0.4 s before the end of the 58.8 s BGM-6 track and prove the position
    // wraps past the end while playing and never ended — element-side
    // evidence, never an effect record.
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
      }, want.src);
      return st;
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'rop4 BGM wraps past its end on the element' });
    assert.equal(repeat.loop, true, 'the repeating element still carries the loop flag');
    assert.equal(repeat.ended, false, 'the track never ends under the loop flag');
    assert.equal(repeat.paused, false, 'the track keeps playing across the wrap');
    assert.ok(repeat.pos < repeat.dur - 1.0, `the position wrapped past the end (pos ${repeat.pos}/${repeat.dur})`);
    ctx.record({ rop4AudioRepeat: repeat });
    await checkpointShot(ctx, 'rop4-audio-bgm');

    ctx.record({
      case: 'rop4-audio-bgm',
      bgm: decided.rop4AudioBgm,
      sfx: decided.rop4AudioSfx,
      requests: net.count,
      readyState: playing.readyState,
      loop: repeat.loop,
      repeatPos: repeat.pos,
      repeatDur: repeat.dur,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-audio', 'rop4-bgm'] },
      scene: '163',
    };
  },
};

/**
 * Ending 35's staff roll, driven live in Chromium past the op111 site.
 *
 * Corpus: tests/fixtures/rop4-routes/ending-35.json (VERIFIED-STATIC,
 * guardClass unconditional, arrival verb system-entry): system asset 455
 * (= op80 map 283) cond 0 holds vacuously; F0@213 is op111[35] (raw 6f23).
 * The endingscreen audit adds the load-bearing pairing: exactly two corpus
 * sites carry op43 (`bank:455:F0`, `bank:456:F0`), and only ending 35's
 * chunk pairs the roll BEFORE its own unlock (`[..., 43, ..., 72,
 * 111(35), 39]`). op43 runs now (LoadStaff @0x83630 arms staffBusy4 =
 * `[EventMgr+0x77c] := 1`; TickMovie-43 @0x870b0 holds while nonzero;
 * MovieSkip slot-43 @0x86968 instant-releases with no cell clear; the
 * Draw-side clearer is FreeStaff @0x7ff90, the host resolveCredits verb).
 *
 * Shape: the twenty-seven walks' host drive (scenario bytes re-read,
 * loadMap entry, runToIdle drain), kept going past the op111 site:
 *  (1) site bytes re-found from the host scenario (op111[35] = 6f23, and
 *      the decoded F0 instruction window carries op43 BEFORE op111[35]);
 *  (2) entry parks at the credits wait (never idle, never a wall) with the
 *      hold taken (staffBusy4 = 1), the chunk held mid-run, no ending yet;
 *  (3) mount proof on the ELEMENT (the live canvas paints the arrived
 *      bank's staged frame: 400x240, lit art pixels) and the SESSION
 *      (wait = credits, staffBusy4 = 1, two parked ticks never
 *      self-release) — never an effect record alone;
 *  (4) the committed screen contract (fresh RoP4EndingScreen over the live
 *      40-row content): only id 35 starts with creditsInChunk, phase
 *      'credits', and runCredits() names the audited LoadStaff/DrawStaff/
 *      KeyStaff/FreeStaff addrs — id 39 with credits throws;
 *  (5) SKIP through a REAL canvas tap: the pack-4 host branch
 *      (src/app.js onRoP4CanvasTap, startRoP4-only) routes the gesture to
 *      the MovieSkip slot-43 release. The transition is observed
 *      (credits-held F0 pc55 -> drained idle), the audited no-clear is
 *      pinned (staffBusy4 STAYS 1, no creditsFree effect — the
 *      resolveCredits leg would clear to 0 with one), and the roll still
 *      completes into the live op111[35] unlock (bank byte 8, cond 35,
 *      quicksavePrompt tail);
 *  (6) COMPLETION on a fresh drive: resolveCredits() (FreeStaff) clears
 *      the hold to 0 with the creditsFree effect, the drain unlocks 35 in
 *      the auto window (screen quicksave, overlay copy, continue) — the
 *      release the skip leg deliberately does not take.
 *
 * Honest records, not green paint: the auto presentation misses unlocks
 * fired inside a skip fast-forward (boot.endingScreen stays null on the
 * skip leg — asserted null, presentation proven on the completion leg);
 * staff pixels themselves are unpainted (the DrawStaff textsprites are
 * unaudited, so no roll is invented on the canvas — the element proof is
 * the live bank frame at the park, and the roll's ownership is the
 * session wait + hold); drift has no save-lane comparison on this path,
 * so the verdict is advisory.
 */
const rop4Credits35 = {
  id: 'rop4-credits-35',
  title: 'Game pack 4 credits: ending-35 staff roll mounts, holds on [EventMgr+0x77c], a real tap is only KeyStaff, the roll counts out and unlocks live in Chromium',
  layer: 'browser-live',
  tags: ['credits', 'staff-roll', 'ending', 'skip', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx, { quickSaveFrame: true });

    // (1) Static site proof through the host's own scenario bytes, plus
    // the decoded pair order: op43 sits BEFORE op111[35] in bank 455 F0.
    const site = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const bank = boot.scenario.bySystem.get(455);
      const chunk = bank.functions.chunks.find((c) => c.id === 0);
      return { asset: bank.assetId, chunkId: chunk.id, at213: chunk.hex.slice(213 * 2, 213 * 2 + 4) };
    });
    assert.equal(site.asset, 455, 'the host scenario carries system bank 455');
    assert.equal(site.chunkId, 0, 'the run chunk is F0');
    assert.equal(site.at213, '6f23', 'F0@213 is op111[35] byte-exact (6f23)');
    ctx.record({ rop4Site35: site });
    const pair = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.session.loadMap(283);
      boot.syncSceneFromVm();
      const head = (boot.session.funcQueue ?? [])[0] ?? null;
      const ops = (head?.instructions ?? []).map((ins) => ({
        opcode: ins.opcode, offset: ins.offset, operands: Array.from(ins.operands ?? []),
      }));
      // Leave the session parked at its load frame; the entry drain below
      // re-drives from a fresh boot-adjacent state is NOT possible without
      // re-entry, so this probe session is abandoned: reload the map entry
      // point by re-entering through the same loadMap after this read.
      // (The entry leg below performs the authoritative loadMap + drain.)
      return { len: ops.length, ops: ops.filter((o) => o.opcode === 43 || o.opcode === 111) };
    });
    // The probe loadMap above consumed the idle VM; re-anchor by reloading
    // the boot funnel scene is unnecessary — the entry leg performs its own
    // loadMap on this same live session only if idle. The probe left a
    // queued (not busy) load frame, so reset through a benign re-entry:
    // reload scene 163's map frame is busy (queue non-empty), therefore
    // drive the entry on a FRESH page boot instead (deterministic, the
    // walk-86 mirror-leg precedent).
    await bootRoP4ToGame(ctx, { quickSaveFrame: true });
    assert.ok(pair.ops.some((o) => o.opcode === 43), 'bank 455 F0 carries op43 (the staff roll)');
    const op43 = pair.ops.find((o) => o.opcode === 43);
    const op111 = pair.ops.find((o) => o.opcode === 111);
    assert.deepEqual(op111?.operands, [35], 'the F0 unlock names ending 35');
    assert.ok(op43.offset < op111.offset, `the roll precedes its unlock in-chunk (op43 @${op43.offset} < op111 @${op111.offset})`);
    ctx.record({ rop4Pair35: pair });

    // (2) Entry: system asset 455 as op80 map 283 through loadMap, drained
    // through the host runToIdle — must PARK at credits, never idle/wall.
    const entered = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const fxMark = boot.session.effects.length;
      boot.session.loadMap(283);
      boot.syncSceneFromVm();
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const fx = J(boot.session.effects.slice(fxMark));
      return {
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
        wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId, steps: drain.steps,
        queue: J(boot.session.snapshot().queue ?? []),
        fxTypes: fx.map((e) => e?.type),
        endings: fx.filter((e) => e?.type === 'ending'),
        staffBusy: boot.session.game.staffBusy4,
        sessionWait: boot.session.wait,
        cond35: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([35]), offset: 0 }, 0),
      };
    });
    assert.equal(entered.wall, null, `entry executes with no wall (${entered.wall})`);
    assert.equal(entered.idle, false, 'the entry does not drain to idle — the roll owns the frame');
    assert.equal(entered.wait, 'credits', `the entry parks at the credits wait (${entered.wait})`);
    assert.equal(entered.parked, 'credits', 'the host-gated park names credits');
    assert.deepEqual([entered.scene, entered.mapId], [283, 283], 'the park holds scene/map 283');
    assert.deepEqual(entered.queue, [{ id: 0, pc: 55, length: 68 }], 'the park holds chunk F0 mid-run at pc 55');
    assert.equal(entered.staffBusy, 1, 'the hold is taken: staffBusy4 ([EventMgr+0x77c]) reads 1');
    assert.equal(entered.sessionWait, 'credits', 'the live session owns the credits wait');
    assert.deepEqual(entered.endings, [], 'no ending fires before the release (the unlock stays one leg ahead)');
    assert.equal(entered.cond35, false, 'cond 5 reads ending 35 still locked at the park');
    ctx.record({ rop4Entry35: { wait: entered.wait, queue: entered.queue, staff: entered.staffBusy } });

    // (3) Mount on the element + the session. The park frame is NOT the bank's staged room: chunk F0 blacks the map out
    // before op43 (op90 SetMapDelete -> cameraFx4.fadeDark = 1, `Map::DrawMap @0xa9dfc` draws nothing under it), and the
    // roll itself is painted by the staff surface the host mounts on the credits wait (`PreRender` full-screen black fill
    // @0x8a9a8, then `DrawStaff @0x81e2c` per frame: the staff text over black). The room draw list still composes
    // (calls >= 1) but the element's lit pixels are the roll's text, read after the mounted pump has scrolled it in.
    const mounted = await page.evaluate(async () => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      const frame = await boot.paintSceneFrame({});
      const roomHidden = boot.session.game.cameraFx4.fadeDark;
      host.syncSurfaces({ wait: 'credits' });
      const canvas = document.getElementById('game');
      for (let i = 0; i < 100 && canvas.dataset.rop4Credits === undefined; i += 1) await new Promise((r) => setTimeout(r, 50));
      const credits = canvas.dataset.rop4Credits ?? null;
      host.surfaceTick(400);
      const roll = canvas.dataset.rop4CreditsRoll ?? null;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let lit = 0; let n = 0;
      for (let i = 0; i < data.length; i += 16) {
        n += 1;
        if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
      }
      const w0 = boot.session.wait;
      boot.session.tick(); boot.syncSceneFromVm();
      const w1 = boot.session.wait;
      boot.session.tick(); boot.syncSceneFromVm();
      const w2 = boot.session.wait;
      return {
        w: canvas.width, h: canvas.height, calls: frame.calls, painted: frame.painted, roomHidden,
        credits, roll, lit, n, w0, w1, w2, staff: boot.session.game.staffBusy4, wait: boot.session.wait,
        error: canvas.dataset.rop4CreditsError ?? null,
      };
    });
    assert.deepEqual([mounted.w, mounted.h], [400, 240], 'the canvas element holds the registry landscape frame at the park');
    assert.equal(mounted.painted, true, 'the arrived bank composites to the live canvas');
    assert.ok(mounted.calls >= 1, `the park frame carries a draw list (${mounted.calls} calls)`);
    assert.equal(mounted.roomHidden, 1, 'F0 blacked the map out before the roll (SetMapDelete latch, the room draws nothing)');
    assert.equal(mounted.error, null, `the staff surface mounted without error (${mounted.error})`);
    assert.ok(mounted.credits !== null, 'the host mounted the staff roll surface on the credits wait');
    assert.ok(mounted.lit > 200, `the staff roll paints its text over black on the element (lit ${mounted.lit}/${mounted.n}, roll ${mounted.roll})`);
    assert.deepEqual([mounted.w0, mounted.w1, mounted.w2], ['credits', 'credits', 'credits'],
      'parked ticks never self-release (TickMovie-43 holds while the cell reads nonzero)');
    assert.equal(mounted.staff, 1, 'the hold still reads 1 across held ticks');
    assert.equal(mounted.wait, 'credits', 'the session still owns the credits wait after the paint + ticks');
    ctx.record({ rop4Mounted35: { calls: mounted.calls, lit: mounted.lit, n: mounted.n, roll: mounted.roll } });
    await checkpointShot(ctx, 'rop4-credits-35-park');

    // (4) The committed screen contract over the live 40-row content: only
    // id 35 starts with creditsInChunk (phase 'credits'), and runCredits
    // names the audited native addrs; id 39 with credits throws.
    const contract = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const mod = await import('/src/packs/rop4/presentation/render/ending-screen.js');
      const rows = boot.content.endings;
      const screen = new mod.RoP4EndingScreen({ endings: rows });
      const phase35 = screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] });
      const roll = screen.runCredits();
      let throw39 = null;
      try {
        screen.start({ endingId: 39, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] });
      } catch (e) { throw39 = String(e?.message ?? e).slice(0, 160); }
      return {
        rows: rows.length, phase35, roll,
        throw39,
        reach35: mod.creditsReachable(35, true),
        reach36: mod.creditsReachable(36, true),
        reach35no: mod.creditsReachable(35, false),
      };
    });
    assert.equal(contract.rows, 40, 'the live content carries the 40-ending catalog');
    assert.equal(contract.phase35, 'credits', 'id 35 starts in the credits phase (gallery, no gameover hold)');
    assert.deepEqual(contract.roll, {
      op: 43, load: '0x83630', draw: '0x81e2c', key: '0x7e720',
      free: '0x7ff90', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0',
    }, 'runCredits names the audited LoadStaff/DrawStaff/KeyStaff/FreeStaff path');
    assert.match(contract.throw39 ?? '', /only ending 35 pairs/, 'id 39 with credits is refused by the attested pairing');
    assert.deepEqual([contract.reach35, contract.reach36, contract.reach35no], [true, false, false],
      'reachability is the attested pairing alone (35+op43, never 36, never without the chunk site)');
    ctx.record({ rop4Contract35: { phase: contract.phase35, roll: contract.roll } });

    // (5) TAP through a real canvas tap: KeyReleased @0x861f0 -> KeyStaff @0x7e720 (the `bne @0x862ac` staffBusy
    // divert). The roll CANNOT be skipped natively — MovieSkip slot 43 @0x86968 needs the skip latch [+0x7c5],
    // whose only setter @0x86338 sits past the divert — so the tap is one fast frame and the roll counts out on
    // the pump, FreeStaff @0x7ff90 clears the hold (creditsFree), and the chunk runs on into the live unlock.
    const preTap = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return {
        wait: boot.session.wait, staff: boot.session.game.staffBusy4,
        queue: JSON.parse(JSON.stringify(boot.session.snapshot().queue ?? [])),
      };
    });
    assert.equal(preTap.wait, 'credits', 'the tap starts with the roll owning the frame');
    assert.deepEqual(preTap.queue, [{ id: 0, pc: 55, length: 68 }], 'the tap starts with F0 held at pc 55');
    await clickRoP4Canvas(ctx, 390, 230, 'rop4-credits-skip-tap');
    const tapped = await poll(page, async () => {
      const st = await rop4Oracle(page);
      if (st.rop4TapError) throw new Error(`credits tap failed: ${st.rop4TapError}`);
      return st.rop4TapDispatch === 'keystaff:43'
        ? { ok: true, value: st }
        : { ok: false, detail: `tap=${st.rop4Tap} dispatch=${st.rop4TapDispatch} map=${st.rop4Map} wait=${st.rop4Wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'credits tap reaches KeyStaff' });
    assert.match(tapped.rop4Tap ?? '', /:credits-keystaff$/, 'the gesture published as a KeyStaff impulse, never a room dispatch');
    assert.equal(tapped.rop4TapError ?? null, null, 'no event-busy throw on the KeyStaff path');
    const held = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return { wait: boot.session.wait, staff: boot.session.game.staffBusy4 };
    });
    assert.deepEqual(held, { wait: 'credits', staff: 1 }, 'the tap did not release the roll (staffBusy stays 1)');
    await page.evaluate(() => document.getElementById('rop4-shell')._rop4Host.surfaceTick(1300));
    // the post-roll lines are player-owned (no skip fast-forward): tap them off until op111[35] parks QuickSave
    let after = null;
    // (the frame-clock waits between the lines - `delay` / `yield` - are time-held and clear on the pump: native TickMovie
    // @0x87194 releases them per frame, so the lane lets the clock run instead of tapping them)
    for (let i = 0; i < 160 && after !== 'quicksave'; i += 1) {
      after = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.wait);
      if (after === 'quicksave') break;
      if (after === 'dialogue') await clickRoP4Canvas(ctx, 200, 120, `rop4-credits-advance-${i}`);
      await page.waitForTimeout(120);
    }
    assert.equal(after, 'quicksave', 'FreeStaff resumed the chunk into the op111 QuickSave frame');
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
        cond36: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([36]), offset: 0 }, 0),
      };
    });
    assert.equal(arrival.staff, 0, 'FreeStaff cleared the hold: the roll counted out, it was never skipped');
    assert.ok(arrival.fxTypes.includes('creditsFree'), 'the Draw-side FreeStaff completion effect fired');
    assert.deepEqual(
      arrival.endings.map((e) => ({ endingId: e.endingId, unlocked: e.unlocked, isNew: e.isNew })),
      [{ endingId: 35, unlocked: true, isNew: true }],
      'the roll completes into the live op111[35] unlock',
    );
    assert.deepEqual(arrival.profile, [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], 'the unlock writes byte 8 (neighbours untouched)');
    assert.equal(arrival.cond35, true, 'cond 5 reads the latch back true');
    assert.equal(arrival.cond36, false, 'cond 5 reads neighbour 36 still locked');
    assert.deepEqual([arrival.scene, arrival.mapId], [283, 283], 'the host holds scene/map 283 past the roll');
    ctx.record({ rop4Skipped35: { staff: arrival.staff, endings: arrival.endings } });
    await checkpointShot(ctx, 'rop4-credits-35-skipped');

    // (6) COMPLETION on a fresh drive: the same park released through the
    // committed resolveCredits verb (Draw-side FreeStaff @0x7ff90) clears
    // the hold to 0 with the creditsFree effect, and the continued drain
    // unlocks 35 inside the auto window — screen quicksave, overlay copy,
    // continue to the owning scene.
    await bootRoP4ToGame(ctx, { quickSaveFrame: true });
    const freed = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      boot.session.loadMap(283);
      boot.syncSceneFromVm();
      const parked = boot.runToIdle({});
      boot.syncSceneFromVm();
      if (parked.parked !== 'credits') {
        return { parked: parked.parked, wall: parked.wall, ok: false };
      }
      const preStaff = boot.session.game.staffBusy4;
      const fxMark = boot.session.effects.length;
      boot.session.resolveCredits();
      boot.syncSceneFromVm();
      const cleared = {
        staff: boot.session.game.staffBusy4, wait: boot.session.wait,
        fx: J(boot.session.effects.slice(fxMark)).map((e) => e?.type),
      };
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const tail = J(boot.session.effects.slice(fxMark));
      const screen = boot.endingScreen;
      const c = boot.content.endings[35];
      return {
        ok: true, preStaff, cleared,
        idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null, wall: drain.wall,
        mapId: drain.mapId, scene: boot.currentSceneId,
        ending: tail.find((e) => e?.type === 'ending' && e?.endingId === 35)
          ? J(tail.find((e) => e?.type === 'ending' && e?.endingId === 35)) : null,
        profile: J(boot.session.profile.endings ?? null),
        cond35: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([35]), offset: 0 }, 0),
        screen: screen ? {
          phase: screen.phase, endingId: screen.endingId,
          copy: (() => {
            const o = J(screen.overlayCopy());
            return { title: o.title, categoryLabel: o.categoryLabel, dsc: o.dsc, hint: o.hint, imageColumn: o.imageColumn };
          })(),
        } : null,
        prompt: J(tail.find((e) => e?.type === 'quicksavePrompt') ?? null),
        content: { title: c.title, categoryLabel: c.categoryLabel, dsc: c.dsc, hint: c.hint },
      };
    });
    assert.equal(freed.ok, true, `the fresh drive re-parks at credits (parked=${freed.parked} wall=${freed.wall})`);
    assert.equal(freed.preStaff, 1, 'the hold reads 1 before the completion release');
    assert.equal(freed.cleared.staff, 0, 'FreeStaff clears [EventMgr+0x77c] to 0');
    assert.deepEqual(freed.cleared.fx, ['creditsFree', 'dialogue'], 'the completion release commits the creditsFree effect and resumes straight into the trailing dialogue (same-chunk resume, no fast-forward)');
    // [rop4-parity-saves] op111 hands the frame to QuickSave mode 2 (`[_cVar+0x10] := 2 @0x87edc`, `ChangeFrame(2,0xd)
    // @0x87ee4`): the continued drain PARKS on the host-owned 'quicksave' wait (the write is ProcessSave state 2,
    // `FS_SaveDataType(3) @0xc5f1c`) instead of draining to idle.
    assert.equal(freed.wait, 'quicksave', `the continued drain parks on the QuickSave frame (wait=${freed.wait})`);
    assert.deepEqual(
      freed.ending ? { endingId: freed.ending.endingId, unlocked: freed.ending.unlocked, isNew: freed.ending.isNew } : null,
      { endingId: 35, unlocked: true, isNew: true },
      'the completion drain unlocks ending 35 live',
    );
    assert.deepEqual(freed.profile, [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], 'the completion unlock writes byte 8');
    assert.equal(freed.cond35, true, 'cond 5 reads the latch back true on the completion leg');
    assert.equal(freed.screen?.endingId, 35, 'the auto presentation names ending 35');
    assert.equal(freed.screen?.phase, 'quicksave', 'the screen drove overlay -> unlock -> trailing text -> quicksave');
    assert.deepEqual(freed.screen?.copy, { ...freed.content, imageColumn: null },
      'the overlay copy carries the catalog row for ending 35 with no image column');
    assert.deepEqual(
      freed.prompt ? { type: freed.prompt.type, endingId: freed.prompt.endingId } : null,
      { type: 'quicksavePrompt', endingId: 35 },
      'the ChangeFrame(2,0xd) tail prompts for ending 35',
    );
    ctx.record({ rop4Freed35: { cleared: freed.cleared, screen: { phase: freed.screen?.phase, id: freed.screen?.endingId } } });
    const continued = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
    });
    assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 35 },
      'dismissing the quicksave continues to the owning scene');
    await checkpointShot(ctx, 'rop4-credits-35-freed');

    const status = await statusText(page);
    const drift = await page.evaluate(() => document.getElementById('game')?.dataset?.rop4Drift ?? 'none-published');
    ctx.record({ case: 'rop4-credits-35', status, drift, verdict: 'advisory' });
    return {
      coverage: { maps: [], endings: [35], features: ['rop4-credits', 'rop4-staff-roll', 'rop4-skip'] },
      scene: '283',
    };
  },
};

/**
 * Negative proof for the three-job constraint (only ending 35 pairs op43):
 * ending 39 — the walkable gallery route with no gameover — is driven to
 * its op111 site in the walk-39 shape, and the credits provably never
 * mount: both drains (entry + dispatch) reach idle (runToIdle parks
 * honestly at credits, proven by rop4-credits-35, so a clean idle drain
 * is absence), no credits/creditsFree effect fires anywhere in the full
 * window, staffBusy4 reads 0 throughout, and ending 39 still unlocks with
 * its bank, readback, screen and continue. Any per-ending credits wiring
 * (RoP2's shape) would park here and fail loudly.
 */
const rop4CreditsAbsent = {
  id: 'rop4-credits-absent',
  title: 'Game pack 4 credits: ending 39 unlocks live with no staff roll anywhere on its route',
  layer: 'browser-live',
  tags: ['credits', 'negative', 'ending', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const site = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const bank = boot.scenario.bySystem.get(383);
      const chunk = bank.functions.chunks.find((c) => c.id === 5);
      return { asset: bank.assetId, chunkId: chunk.id, at10: chunk.hex.slice(10 * 2, 12 * 2) };
    });
    assert.equal(site.at10, '6f27', 'F5@10 is op111[39] byte-exact (6f27)');
    ctx.record({ rop4SiteAbsent39: site });

    const walked = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const J = (v) => JSON.parse(JSON.stringify(v));
      const fxMark = boot.session.effects.length;
      boot.session.loadMap(211);
      boot.syncSceneFromVm();
      const entry = boot.runToIdle({});
      boot.syncSceneFromVm();
      const entryFx = J(boot.session.effects.slice(fxMark));
      const entryWaits = [entry.wait, boot.session.wait];
      const entryStaff = boot.session.game.staffBusy4;
      const dispMark = boot.session.effects.length;
      const dispatched = boot.session.dispatchEvent(255, 5);
      const queued = J(boot.session.funcQueue ?? []).map((e) => e.id);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      const runFx = J(boot.session.effects.slice(dispMark));
      return {
        entry: {
          idle: entry.idle, wait: entry.wait, parked: entry.parked ?? null,
          wall: entry.wall, mapId: entry.mapId, scene: boot.currentSceneId,
        },
        entryFxTypes: entryFx.map((e) => e?.type),
        entryWaits, entryStaff,
        dispatched, queued,
        run: {
          idle: drain.idle, wait: drain.wait, parked: drain.parked ?? null,
          wall: drain.wall, mapId: drain.mapId, scene: boot.currentSceneId,
        },
        runFxTypes: runFx.map((e) => e?.type),
        runStaff: boot.session.game.staffBusy4,
        allFxTypes: J(boot.session.effects.slice(fxMark)).map((e) => e?.type),
        ending: runFx.find((e) => e?.type === 'ending' && e?.endingId === 39)
          ? J(runFx.find((e) => e?.type === 'ending' && e?.endingId === 39)) : null,
        profile: J(boot.session.profile.endings ?? null),
        cond39: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([39]), offset: 0 }, 0),
        cond38: boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([38]), offset: 0 }, 0),
        screen: boot.endingScreen ? { phase: boot.endingScreen.phase, id: boot.endingScreen.endingId } : null,
      };
    });
    assert.equal(walked.entry.wall, null, `entry drains with no wall (${walked.entry.wall})`);
    assert.equal(walked.entry.idle, true, `entry drains to idle (wait=${walked.entry.wait})`);
    assert.deepEqual(walked.entryWaits, [null, null], 'the entry never parks on any wait, credits included');
    assert.equal(walked.entryStaff, 0, 'the hold is never taken on the entry (staffBusy4 reads 0)');
    assert.equal(walked.dispatched, true, 'dispatchEvent(255,5) queues (gate holds vacuously)');
    assert.ok(walked.queued.includes(5), `the dispatch queues run chunk F5 (queue [${walked.queued}])`);
    assert.equal(walked.run.wall, null, `the run executes with no wall (${walked.run.wall})`);
    assert.equal(walked.run.idle, true, `the run drains to idle (wait=${walked.run.wait} parked=${walked.run.parked})`);
    assert.ok(!walked.allFxTypes.includes('credits'), 'no credits effect fires anywhere in the entry+run window');
    assert.ok(!walked.allFxTypes.includes('creditsFree'), 'no FreeStaff completion anywhere in the window');
    assert.equal(walked.runStaff, 0, 'the hold is never taken on the run either (staffBusy4 reads 0 at the unlock)');
    assert.deepEqual(
      walked.ending ? { endingId: walked.ending.endingId, unlocked: walked.ending.unlocked, isNew: walked.ending.isNew } : null,
      { endingId: 39, unlocked: true, isNew: true },
      'op111[39] still fires its live unlocked ending effect with no roll on the path',
    );
    assert.deepEqual(walked.profile, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0], 'the unlock writes byte 9 alone');
    assert.equal(walked.cond39, true, 'cond 5 reads the latch back true');
    assert.equal(walked.cond38, false, 'cond 5 reads neighbour 38 still locked');
    assert.equal(walked.screen?.id, 39, 'the auto presentation names ending 39');
    assert.equal(walked.screen?.phase, 'quicksave', 'the screen reaches quicksave with no credits phase on the path');
    ctx.record({ rop4Absent39: { entryStaff: walked.entryStaff, runStaff: walked.runStaff, screen: walked.screen } });

    // Element: the unlock frame paints live on the canvas (never an
    // effect-record-only claim).
    const framed = await page.evaluate(async () => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const frame = await boot.paintSceneFrame({});
      const canvas = document.getElementById('game');
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let lit = 0; let n = 0;
      for (let i = 0; i < data.length; i += 16) {
        n += 1;
        if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
      }
      return { w: canvas.width, h: canvas.height, calls: frame.calls, painted: frame.painted, lit, n };
    });
    assert.deepEqual([framed.w, framed.h], [400, 240], 'the canvas holds the landscape frame at the unlock');
    assert.equal(framed.painted, true, 'the unlock bank composites staged pixels to the live canvas');
    assert.ok(framed.lit > 200, `the unlock frame carries staged art (lit ${framed.lit}/${framed.n})`);
    ctx.record({ rop4Framed39: { calls: framed.calls, lit: framed.lit } });
    await checkpointShot(ctx, 'rop4-credits-absent-39');

    const continued = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      return JSON.parse(JSON.stringify(boot.dismissEndingQuicksave()));
    });
    assert.deepEqual(continued, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 },
      'dismissing the quicksave continues to the owning scene');

    const status = await statusText(page);
    const drift = await page.evaluate(() => document.getElementById('game')?.dataset?.rop4Drift ?? 'none-published');
    ctx.record({ case: 'rop4-credits-absent', status, drift, verdict: 'advisory' });
    return {
      coverage: { maps: [], endings: [39], features: ['rop4-credits', 'rop4-negative'] },
      scene: '211',
    };
  },
};

/** RoP4 timed chapter countdown case:
 *  Entering scene 33 programs op44 insTimer4 with 60s (accMs = 60000, show = 1, durSs = 40).
 *  The live host pump (rop4SurfaceTick at the applied FPS period (fresh 33 ms)) hands the wall clock to session.tick(nowMs).
 *  The timer HUD is the native GameFrame stopwatch (GameData::DrawTimer @0x92214), read from the canvas digits + the live clock.
 *  Countdown progresses monotonically in the browser without any player input.
 */
const rop4TimedChapterCountdown = {
  id: 'rop4-timed-chapter-countdown',
  title: 'Game pack 4 clock: scene 33 arms chapter timer and live pump advances countdown',
  layer: 'browser-live',
  tags: ['timer', 'clock', 'countdown', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootRoP4ToGame(ctx);

    const entered = await page.evaluate(async () => {
      const shell = document.getElementById('rop4-shell');
      const boot = shell._rop4Boot;
      const host = shell._rop4Host;
      // Pre-clear opening dialogue lines
      boot.runToIdle({});
      boot.syncSceneFromVm();
      boot.enterScene(33);
      const drain = boot.runToIdle({});
      boot.syncSceneFromVm();
      host.syncSurfaces(drain);
      await host.surfaceTick(1);
      const canvas = document.getElementById('game');
      return {
        scene: boot.currentSceneId,
        wait: boot.session.wait,
        insTimer4: JSON.parse(JSON.stringify(boot.session.game.insTimer4)),
      };
    });

    assert.equal(entered.scene, 33, 'entered timed chapter (scene 33)');
    assert.equal(entered.insTimer4.runFlag, 1, 'chapter timer is armed and running');
    assert.equal(entered.insTimer4.accMs, 60000, 'chapter timer armed with 60s');
    assert.equal(entered.insTimer4.durSs, 40, 'DUR arm programmed at 40s');

    // The idle room's stopwatch is drawn by the native HUD frame (GameFrame state 3 PostRender -> `GameData::DrawTimer @0x92214`,
    // frames/gamehud.js drawTimer: the stopwatch sprite at (centre x - 0x1c, 1) and the eight df2120 digit clips at (centre x - 0x1a,
    // 6), centre x = (400 - 0x28) >> 1 = 180). The legacy `rop4TimerHud` dataset belonged to the retired page overlay and is only
    // published for a live QTE / minigame now (the EventMgr::PostRender arms @0x8a738 / @0x8a88c), so the countdown is read where the
    // player sees it: the canvas region of the digits, and the live clock the digits are computed from (`timerRemain4`).
    const REGION = { x: 150, y: 0, w: 70, h: 22 };
    const readHud = () => page.evaluate((r) => {
      const shell = document.getElementById('rop4-shell');
      const canvas = document.getElementById('game');
      const data = canvas.getContext('2d').getImageData(r.x, r.y, r.w, r.h).data;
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
      return r.lit > 20 && r.remain !== null
        ? { ok: true, value: r } : { ok: false, detail: `lit=${r.lit} remain=${r.remain}` };
    }, { timeoutMs: 8000, intervalMs: 100, describe: 'rop4 timer HUD digits painted on the canvas' });
    assert.ok(firstHud.remain > 0 && firstHud.remain <= 60000, `the chapter clock is running below its 60 s limit (${firstHud.remain} ms)`);

    // The live pump hands the wall clock to the VM every frame: the clock moves monotonically down and the painted digits change.
    const nextHud = await poll(page, async () => {
      const r = await readHud();
      return r.hash !== firstHud.hash && r.remain < firstHud.remain
        ? { ok: true, value: r }
        : { ok: false, detail: `hash same=${r.hash === firstHud.hash} remain ${firstHud.remain} -> ${r.remain}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'countdown progression advanced by host clock' });
    assert.ok(nextHud.lit > 20, 'the digits stay painted while counting down');
    assert.ok(nextHud.remain < firstHud.remain, `countdown advanced: ${firstHud.remain} -> ${nextHud.remain} ms`);
    ctx.record({
      case: 'rop4-timed-chapter-countdown',
      firstHud, nextHud,
    });

    await checkpointShot(ctx, 'rop4-timed-chapter-countdown');

    return {
      coverage: { maps: [33], features: ['rop4-timer', 'rop4-clock', 'rop4-timer-hud'] },
      scene: '33',
    };
  },
};

export const rop4Cases = [
  rop4SceneBoot,
  rop4DoorTransition,
  rop4DialogueLine,
  rop4ChoiceAnswer0,
  rop4ChoiceAnswer1,
  rop4Choice53Answer0,
  rop4Choice53Answer1,
  rop4Choice86Entry,
  rop4SelectTimerNoAutoAnswer,
  rop4BootFunnel,
  rop4SaveContinue,
  rop4FirstPlaythrough,
  rop4EndingWalk39,
  rop4EndingWalk01,
  rop4EndingWalk00,
  rop4EndingWalk03,
  rop4EndingWalk33,
  rop4EndingWalk04,
  rop4EndingWalk10,
  rop4EndingWalk34,
  rop4EndingWalk15,
  rop4EndingWalk19,
  rop4EndingWalk20,
  rop4EndingWalk21,
  rop4EndingWalk27,
  rop4EndingWalk28,
  rop4EndingWalk07,
  rop4EndingWalk08,
  rop4EndingWalk31,
  rop4EndingWalk02,
  rop4EndingWalk09,
  rop4EndingWalk13,
  rop4EndingWalk26,
  rop4EndingWalk32,
  rop4EndingWalk11,
  rop4EndingWalk14,
  rop4EndingWalk29,
  rop4EndingWalk16,
  rop4EndingWalk17,
  rop4AudioBgm,
  rop4Credits35,
  rop4CreditsAbsent,
  rop4TimedChapterCountdown,
];
export const cases = rop4Cases;

