/** RoP3 (game pack 3) browser host drivers (PROOF-LANE owner).
 *
 *  Mirrors the RoP2 lane's shape (tests/headless/rop2-host-play.mjs +
 *  rop2-world-tap.mjs): observes the committed RoP3 host-ADAPTER dataset keys
 *  and drives the title with real input. NO product edits, NO VM mutation, NO
 *  fabricated pass state — every helper throws a named error when the host has
 *  not published what it claims.
 *
 *  RoP3 host dataset contract this lane consumes (the app-wiring job owns
 *  publishing them; names mirror the committed adapter headers and the RoP2
 *  `rop2*` convention generalised to `rop3*`; where a key is an addition over
 *  the committed adapters it is marked NEW-CONTRACT):
 *    rop3State / rop3VmState      host VM state mirror ('title'|'idle'|...)
 *    rop3Map / rop3VmMap          current scene/map id
 *    rop3VmIdle                   '1'|'0' room-idle mirror            NEW-CONTRACT
 *    rop3Sprites / rop3Markers    sprites drawn in the room           NEW-CONTRACT
 *    rop3Parts                    sprite/overlay parts drawn          NEW-CONTRACT
 *    rop3DialogueState            'idle'|'held'|...                   NEW-CONTRACT
 *    rop3DialogueText             current VM-published dialogue text  NEW-CONTRACT
 *    rop3Items / rop3Inventory    JSON array of live item slot ids    NEW-CONTRACT
 *    rop3TitlePhase               committed src/packs/rop3/presentation/ui/index.js title adapter
 *    rop3AudioBgm                 committed audio adapter ('bgm:<id>'|'silent')
 *    rop3SaveHasRun/Stored/Loaded committed saves adapter
 *    rop3WorldCursor / rop3WorldTap  committed world-input convention (NEW-CONTRACT)
 *
 *  The Node-side pure mirrors (touch-layout decode, the title/menu geometry,
 *  the run/item codecs, the BGM hash path) are imported from committed product
 *  modules — never re-typed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { poll } from './helpers.mjs';
import { tapCanvasLogical } from './mobile-touch.mjs';
import { rop3WaitVerdictKind } from '../helpers/rop3-wait-walk.js';
import { ROP3_MAINMENU_ROWS } from '../../src/packs/rop3/presentation/render/main-menu.js';
import { ACT_BASE, loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import {
  decodeProfileSave, decodeRunSave, decodeItemSave,
} from '../../src/packs/rop3/domain/saves.js';
import { bgmSrc } from '../../src/packs/rop3/application/audio-policy.js';

const root = new URL('../..', import.meta.url);
const shellRecordsFile = fileURLToPath(new URL('public/assets3/shell-records.json', root));

/** Native RoP3 run envelope format (src/packs/rop3/presentation/ui/saves.js NATIVE_RUN_FORMAT). */
export const ROP3_RUN_FORMAT = 'roomofprey3-native-save-v1';
/** Native RoP3 one-slot run key (ROP3_PACK.storage.savePrefix + 'run'). */
export const ROP3_RUN_KEY = 'roomofprey3.save.run';
/** Native RoP3 profile key (ROP3_PACK.storage.profileKey). */
export const ROP3_PROFILE_KEY = 'roomofprey3.profile';
/** Native title BGM track (Title_SetElementFunc @0x3fb1c loads clip 0). */
export const ROP3_TITLE_BGM_ID = 0;

/* ------------------------------- read state ------------------------------- */

/** Read the RoP3 host dataset snapshot (observation only). */
export function readRoP3HostState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    const j = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    const num = (...keys) => {
      for (const k of keys) {
        const v = d[k];
        if (v === undefined || v === null || v === '') continue;
        const n = Number(v);
        if (Number.isFinite(n)) return n;
      }
      return null;
    };
    const jsonArr = (...keys) => {
      for (const k of keys) {
        const raw = d[k];
        if (typeof raw !== 'string' || raw === '') continue;
        try { const v = JSON.parse(raw); if (Array.isArray(v)) return v; } catch { /* keep looking */ }
      }
      return null;
    };
    return {
      game: s('game'),
      status: document.getElementById('status')?.textContent ?? null,
      state: s('rop3State') ?? s('rop3VmState'),
      map: num('rop3Map', 'rop3VmMap'),
      idle: s('rop3VmIdle'),
      sprites: num('rop3Sprites', 'rop3Markers'),
      parts: num('rop3Parts'),
      dialogueState: s('rop3DialogueState'),
      dialogueText: s('rop3DialogueText'),
      dialogueReveal: s('rop3DialogueReveal'),
      dialoguePage: s('rop3DialoguePage'),
      select: s('rop3Select'),
      selectSel: s('rop3SelectSel'),
      selectOp: s('rop3SelectOp'),
      selectTap: s('rop3SelectTap'),
      selectPaint: j('rop3SelectPaint'),
      softkey: s('rop3SoftkeyTap'),
      mainMenuVia: s('rop3MainMenuVia'),
      switchBank: jsonArr('rop3SwitchBank'),
      items: jsonArr('rop3Items', 'rop3Inventory'),
      titlePhase: s('rop3TitlePhase'),
      audioBgm: s('rop3AudioBgm'),
      saveHasRun: s('rop3SaveHasRun'),
      saveStored: s('rop3SaveStored'),
      saveLoaded: s('rop3SaveLoaded'),
      hostError: s('rop3HostError') ?? s('rop3VmError') ?? s('rop3TitleError'),
      worldCursor: j('rop3WorldCursor'),
      worldTap: j('rop3WorldTap'),
    };
  });
}

function statusIsError(status) {
  return typeof status === 'string' && (status.startsWith('오류') || status.includes('미구현'));
}

/* ---------------------------------- boot ---------------------------------- */

/** Navigate to a game-3 URL (plain `/` or with `?inspect=1`). */
export async function rop3Goto(ctx, { inspect = false, search = 'game=3' } = {}) {
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const url = `${base}/?${search}${inspect ? '&inspect=1' : ''}`;
  await ctx.page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'rop3Goto', url });
  return url;
}

/** Wait for the native game-3 title to own the frame. */
export async function waitRoP3Title(ctx, { timeoutMs = 60000, label = 'rop3-title' } = {}) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (statusIsError(st.status)) {
      throw new Error(`${label}: host boot error: ${String(st.status).slice(0, 300)}`);
    }
    if (st.game && st.game !== '3') {
      throw new Error(`${label}: wrong pack booted (dataset.game=${st.game}; expected '3')`);
    }
    // The host publishes dataset.rop3State='title' synchronously at boot
    // (src/app.js startRoP3) but the title ADAPTER only publishes
    // dataset.rop3TitlePhase='title' at rop3Host.title.mount(), after
    // paintTitle() + shell/catalog/host-art loads — and the saves adapter
    // mounts just before it in the same sync block (app.js:16934->16938).
    // Under load that gap widens, so a state-alone poll returns with the
    // phase (and rop3SaveHasRun) still null. Require the mounted phase,
    // the way RoP2's goto requires rop2TitlePhase='title'.
    if (st.state === 'title' && st.titlePhase === 'title') return { ok: true, value: st };
    return {
      ok: false,
      detail: `no RoP3 title published (state=${st.state}, titlePhase=${st.titlePhase}, game=${st.game}, status=${String(st.status).slice(0, 120)})`,
    };
  }, { timeoutMs, intervalMs: 100, describe: label });
}

/** Wait until the host is in-game (past the title): a live map or non-title state. */
export async function waitRoP3InGame(ctx, { timeoutMs = 45000, label = 'rop3-in-game' } = {}) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (statusIsError(st.status)) {
      throw new Error(`${label}: host error after start: ${String(st.status).slice(0, 300)}`);
    }
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (st.state !== null && st.state !== 'title') return { ok: true, value: st };
    return { ok: false, detail: `still on title (state=${st.state}, map=${st.map}, titlePhase=${st.titlePhase})` };
  }, { timeoutMs, intervalMs: 100, describe: label });
}

/** Wait for the room to be idle (no player wait owns the frame). No input is
 *  sent; use `rop3AnswerWaitsUntil` to get past a player wait. */
export async function waitRoP3Idle(ctx, { timeoutMs = 180000, label = 'rop3-idle' } = {}) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (statusIsError(st.status)) {
      throw new Error(`${label}: host error while draining: ${String(st.status).slice(0, 300)}`);
    }
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (st.idle === '1' || st.state === 'idle') return { ok: true, value: st };
    return { ok: false, detail: `not idle (state=${st.state}, idle=${st.idle}, map=${st.map})` };
  }, { timeoutMs, intervalMs: 150, describe: label });
}

/* -------------------------- player-wait walking --------------------------- */

/** [P3-C20] room idle: the VM parked with no player-owned wait. */
export const rop3IsIdle = (st) => st.idle === '1' && st.state === 'idle';

/** A read that captures every field a tap can advance (reveal->close and
 *  page-turn publish the same verdict, so the text/page must join the key). */
function rop3WaitStateKey(st) {
  return [st.state, st.dialogueText, st.dialoguePage, st.softkey, st.map].join('|');
}

async function rop3WaitStateChange(page, before, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const st = await readRoP3HostState(page);
    if (rop3WaitStateKey(st) !== before) return true;
    if (Date.now() > deadline) return false;
    await page.waitForTimeout(40);
  }
}

/** Touch: a reveal tap and a close tap publish the same `advance` verdict, so
 *  tap like a player (the first tap completes the reveal, the next closes) and
 *  re-tap while the serialised gate drops taps. Tallies are diagnostic only.
 *  Native: EventMgr_keyPressedInTextBox @0x48c44 swallows the reveal-complete
 *  OK and @0x48c84 closes on the next. */
async function rop3TouchBox(ctx, st, tally, label) {
  const before = rop3WaitStateKey(st);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await tapCanvasLogical(ctx, 120, 200, `${label}:box`);
    tally.close += 1;
    if (await rop3WaitStateChange(ctx.page, before, 320)) return true;
    tally.retaps += 1;
  }
  return false;
}

async function rop3TouchSelect(ctx, st, tally, choose, label, prev) {
  let cur = st;
  if (prev !== 'wait:select') {
    for (let k = 0; k < 8 && cur.state === 'wait:select' && cur.select !== 'closed' && (cur.selectOp === null || cur.selectSel === null); k += 1) {
      await ctx.page.waitForTimeout(60);
      cur = await readRoP3HostState(ctx.page);
    }
    if (cur.state !== 'wait:select' || cur.select === 'closed') return 'closed';
    tally.selects.push({ map: cur.map ?? st.map, op: cur.selectOp, sel0: cur.selectSel });
  }
  let paint = cur.selectPaint;
  if (!paint || !Array.isArray(paint.rows) || paint.rows.length === 0) {
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && (!paint || !Array.isArray(paint.rows) || paint.rows.length === 0)) {
      await ctx.page.waitForTimeout(80);
      cur = await readRoP3HostState(ctx.page);
      if (cur.state !== 'wait:select' || cur.select === 'closed') return 'closed';
      paint = cur.selectPaint;
    }
  }
  if (!paint || !Array.isArray(paint.rows) || !paint.rows[choose]) {
    // [SB-07 mfix A-01] input=touch is STRICTLY touch-only: a missing live row
    // audit must FAIL the touch proof, never silently reroute through the key
    // legs (a keyboard fallback proves neither the touch route nor its painted
    // hit geometry). The product publishes rop3SelectPaint from
    // src/packs/rop3/presentation/ui/select.js paint() (row-rect audit), so a live select always
    // has rows; the key-mode cases exercise the keyboard route separately.
    throw new Error(`${label}: touch select: rop3SelectPaint has no row ${choose} (paint=${JSON.stringify(paint)}) — touch-only proof cannot use the key legs`);
  }
  const row = paint.rows[choose];
  const cx = Math.round(row.x + row.w / 2);
  const cy = Math.round(row.y + row.h / 2);
  const beforeTap = cur.selectTap;
  if (cur.selectSel !== String(choose)) {
    await tapCanvasLogical(ctx, cx, cy, `${label}:select-move`);
    tally.selectMove += 1;
    await ctx.page.waitForTimeout(120);
    return 'moved';
  }
  await tapCanvasLogical(ctx, cx, cy, `${label}:select-confirm`);
  tally.selectConfirm += 1;
  await ctx.page.waitForTimeout(120);
  const after = await readRoP3HostState(ctx.page);
  if (after.state === 'wait:select' && after.select !== 'closed' && after.selectTap !== beforeTap
    && (after.selectTap === 'answered' || (typeof after.selectTap === 'string' && after.selectTap.endsWith(':confirm')))) {
    return 'confirmed';
  }
  return 'confirm-pending';
}

/**
 * [P3-C20] Answer each PLAYER-owned wait with one real input per observation
 * until `until(state)`; the host never answers one itself. Returns
 * `{ state, tally }` (tally shape = tests/helpers/rop3-wait-walk.js, plus
 * firstDialogue). Key mode is exact (keydown publishes synchronously); touch
 * tallies are diagnostic only. A parked terminal/minigame wait that `until`
 * does not accept throws with the tally.
 */
export async function rop3AnswerWaitsUntil(ctx, {
  until = rop3IsIdle, input = 'key', choose = 0, label = 'rop3-waits', timeoutMs = 200000,
} = {}) {
  const tally = {
    close: 0, page: 0, reveal: 0, dwell: 0, selectMove: 0, selectConfirm: 0, selectIgnored: 0,
    popup: 0, closeUp: 0, other: 0, selects: [], frames: 0, retaps: 0, selectKeyFallback: 0,
    firstDialogue: null,
  };
  const read = () => readRoP3HostState(ctx.page);
  const softkey = () => ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3SoftkeyTap ?? null);
  const ensure = (st) => {
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (statusIsError(st.status)) throw new Error(`${label}: host error: ${String(st.status).slice(0, 300)}`);
  };
  const started = Date.now();
  let dwellText = null;
  let confirmed = false;
  let prev = null;
  for (;;) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`${label}: timeout after ${timeoutMs}ms (state=${prev}, tally=${JSON.stringify(tally)})`);
    }
    const st = await read();
    ensure(st);
    if (until(st)) return { state: st, tally };
    tally.frames += 1;
    const state = st.state;
    if (state === 'blocked') throw new Error(`${label}: blocked (${st.hostError ?? st.status})`);
    if (state === 'wait:gameover' || state === 'wait:credits' || state === 'wait:minigame') {
      throw new Error(`${label}: parked on ${state} before the target (tally=${JSON.stringify(tally)})`);
    }
    if (state !== 'wait:select') confirmed = false;
    if (state === 'wait:dialogue') {
      if (tally.firstDialogue === null && typeof st.dialogueText === 'string' && st.dialogueText.length > 0) tally.firstDialogue = st.dialogueText;
      if (input === 'touch') {
        await rop3TouchBox(ctx, st, tally, label);
      } else {
        if (st.dialogueState !== 'held' || !st.dialogueText) { await ctx.page.waitForTimeout(40); prev = state; continue; }
        // A counted box ignores OK: once its text returned `dwell` leave it
        // to close itself (tickMovie @0x49f40-@0x49f6c / keyPressedInTextBox @0x48c28).
        if (st.dialogueText === dwellText) { await ctx.page.waitForTimeout(80); prev = state; continue; }
        await ctx.page.keyboard.press('Enter');
        const kind = rop3WaitVerdictKind(await softkey());
        if (kind === 'dwell') { dwellText = st.dialogueText; tally.dwell += 1; }
        else if (kind in tally) tally[kind] += 1;
        else tally.other += 1;
        await ctx.page.waitForTimeout(110);
      }
    } else if (state === 'wait:select') {
      if (input === 'touch') {
        if (!confirmed) {
          if (await rop3TouchSelect(ctx, st, tally, choose, label, prev) === 'confirmed') confirmed = true;
        } else {
          await ctx.page.waitForTimeout(80);
        }
      } else if (!confirmed) {
        let sel = st;
        if (prev !== 'wait:select') {
          // The select surface mounts with the wait and publishes rop3SelectOp /
          // rop3SelectSel on its first paint; wait for them before recording the
          // opening cursor (the values legitimately lag by a frame).
          for (let k = 0; k < 8 && (sel.selectOp === null || sel.selectSel === null); k += 1) {
            await ctx.page.waitForTimeout(60);
            sel = await readRoP3HostState(ctx.page);
          }
          tally.selects.push({ map: sel.map ?? st.map, op: sel.selectOp, sel0: sel.selectSel });
        }
        if (sel.selectSel !== String(choose)) {
          await ctx.page.keyboard.press('ArrowDown'); // from none any move lands on row 0 (@0x49710/@0x4984c)
          tally.selectMove += 1;
          await ctx.page.waitForTimeout(80);
        } else {
          await ctx.page.keyboard.press('Enter');
          if (rop3WaitVerdictKind(await softkey()) === 'select-confirm') { tally.selectConfirm += 1; confirmed = true; }
          await ctx.page.waitForTimeout(80);
        }
      } else {
        await ctx.page.waitForTimeout(80);
      }
    } else if (state === 'wait:popup') {
      if (input === 'touch') await tapCanvasLogical(ctx, 120, 200, `${label}:popup`);
      else await ctx.page.keyboard.press('Enter');
      tally.popup += 1;
      await ctx.page.waitForTimeout(80);
    } else if (state === 'wait:closeUp') {
      // keydown does not route a close-up (only dialogue/select/popup); tap.
      await rop3TapFrame(ctx, 120, 200, `${label}:closeUp`, { touch: input === 'touch' });
      tally.closeUp += 1;
      await ctx.page.waitForTimeout(80);
    } else {
      // Engine-owned frame (fade/delay/yield/screenFx/banner/...): the pump
      // advances it; a player wait never self-clears, so poll coarsely.
      await ctx.page.waitForTimeout(150);
    }
    prev = state;
  }
}

/** Visible interactive DOM controls (must be empty for a native title). */
export async function visibleDomControls(page) {
  return page.evaluate(() => {
    const vis = (el) => {
      if (!el || !el.isConnected) return false;
      if (el.closest('[hidden]')) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse') return false;
      if (Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const sel = 'button, input, select, textarea, a[href], [role="button"], [data-control]';
    return [...document.querySelectorAll(sel)]
      .filter(vis)
      .map((el) => ({ tag: el.tagName.toLowerCase(), id: el.id || null, text: (el.textContent || '').trim().slice(0, 40) }));
  });
}

/* ------------------------------- title drive ------------------------------ */

/** One real frame tap: touchscreen when the context has touch, else mouse. */
export async function rop3TapFrame(ctx, lx, ly, label, { touch = false } = {}) {
  if (touch) {
    await tapCanvasLogical(ctx, lx, ly, label);
    return;
  }
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable`);
  await ctx.page.mouse.click(box.x + (lx * box.width) / 240, box.y + (ly * box.height) / 400);
  ctx.record({ click: label, logical: { x: lx, y: ly } });
}

/** Main-menu START row (row 0) tap point, from the committed geometry. */
export function rop3MainMenuStartPoint() {
  const r = ROP3_MAINMENU_ROWS[0].rect; // order 0 -> target 'start'
  return { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) };
}

let touchLayoutsCache = null;
/** Start-menu row tap point from the decoded td/T_D_MM page 4 (acts 15001..). */
export function rop3StartMenuRowPoint(rowIndex) {
  if (!touchLayoutsCache) {
    if (!fs.existsSync(shellRecordsFile)) {
      throw new Error(`rop3: shell-records.json missing (${shellRecordsFile}); stage the pack (node scripts/stage-rop3-pack.mjs)`);
    }
    touchLayoutsCache = loadTouchLayouts(JSON.parse(fs.readFileSync(shellRecordsFile, 'utf8')));
  }
  const page4 = touchLayoutsCache['td/T_D_MM'].pages[4];
  const act = ACT_BASE + 1 + rowIndex;
  const zone = page4.zones.find((z) => z.act === act);
  if (!zone) throw new Error(`rop3: td/T_D_MM page 4 has no act ${act} (start-menu row ${rowIndex})`);
  return { x: Math.round((zone.absX1 + zone.absX2) / 2), y: Math.round((zone.absY1 + zone.absY2) / 2) };
}

async function waitTitlePhase(ctx, phase, label) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (st.hostError) throw new Error(`${label}: title seam error: ${st.hostError}`);
    return st.titlePhase === phase
      ? { ok: true, value: st }
      : { ok: false, detail: `titlePhase=${st.titlePhase} (want ${phase})` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: title phase ${phase}` });
}

/**
 * Drive the native title to a fresh new game by real input (touch or mouse),
 * then wait for the first room. Fresh per-case contexts own an empty RoP3
 * namespace, so the new-game row takes the direct path (no restart confirm);
 * a confirm is an explicit refusal, never silently answered.
 */
export async function startNewGameRoP3(ctx, { touch = false, waitRoom = true, label = 'rop3-newgame' } = {}) {
  await waitRoP3Title(ctx, { label: `${label}:title-ready` });
  // Splash -> main menu (one any-tap / OK).
  await rop3TapTitleToMenu(ctx, `${label}:title-any`, { touch });
  await waitTitlePhase(ctx, 'menu', label);
  // Main menu row 0 (게임시작) activates the cursor row.
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch });
  await waitTitlePhase(ctx, 'start', label);
  await rop3WaitStartReady(ctx.page);
  // Start menu row 0 (처음부터) starts a new game directly (no save in a fresh context).
  const sp = rop3StartMenuRowPoint(0);
  await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-new`, { touch });
  if (!waitRoom) return readRoP3HostState(ctx.page);
  const after = await poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (st.hostError) throw new Error(`${label}: start seam error: ${st.hostError}`);
    if (st.titlePhase === 'confirm') {
      throw new Error(`${label}: unexpected restart/continue confirm for a fresh save-less context (title phase 'confirm')`);
    }
    if (st.map !== null || (st.state !== null && st.state !== 'title')) return { ok: true, value: st };
    return { ok: false, detail: `titlePhase=${st.titlePhase} state=${st.state} map=${st.map}` };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label}: first room` });
  ctx.record({ rop3Start: { titlePhase: after.titlePhase, state: after.state, map: after.map } });
  return after;
}

/* --------------------------- dialogue / room probes ----------------------- */

/** Capture the first VM-published dialogue page (its text) during the opening. */
export async function captureRoP3Dialogue(ctx, { timeoutMs = 60000, label = 'rop3-dialogue' } = {}) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (typeof st.dialogueText === 'string' && st.dialogueText.length > 0) {
      return { ok: true, value: { text: st.dialogueText, dialogueState: st.dialogueState, map: st.map, state: st.state } };
    }
    return { ok: false, detail: `no dialogue text (state=${st.state}, wait=${st.dialogueState})` };
  }, { timeoutMs, intervalMs: 40, describe: label });
}

/* -------------------------------- audio decode ---------------------------- */

/** Real in-page fetch + Chromium AudioContext.decodeAudioData of one asset. */
export async function probeRoP3AudioDecode(page, url, { timeoutMs = 25000 } = {}) {
  return poll(page, async () => {
    const r = await page.evaluate(async (targetUrl) => {
      let ctx = null;
      const ctrl = new AbortController();
      const timer = setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, 10000);
      try {
        const res = await fetch(targetUrl, { signal: ctrl.signal });
        if (res.status !== 200) return { ok: false, reason: `HTTP ${res.status}` };
        const buf = await res.arrayBuffer();
        const head = new Uint8Array(buf.slice(0, 4));
        let magic = '';
        for (const b of head) magic += String.fromCharCode(b);
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return { ok: false, reason: 'no AudioContext' };
        ctx = new AC();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        return {
          ok: true,
          bytes: buf.byteLength,
          magic,
          duration: decoded.duration,
          channels: decoded.numberOfChannels,
          sampleRate: decoded.sampleRate,
        };
      } catch (error) {
        return { ok: false, reason: String(error && error.message ? error.message : error).slice(0, 200) };
      } finally {
        clearTimeout(timer);
        if (ctx) { try { await ctx.close(); } catch { /* ignore */ } }
      }
    }, url);
    if (r.ok && Number(r.duration) > 0 && Number(r.channels) >= 1 && Number(r.sampleRate) > 0) {
      return { ok: true, value: r };
    }
    return { ok: false, detail: `${r.reason ?? 'invalid decode params'} (${JSON.stringify(r).slice(0, 160)})` };
  }, { timeoutMs, intervalMs: 250, describe: `rop3 audio decode ${url}` });
}

/** The served title BGM URL (track 0) via the committed adapter hash table. */
export function rop3TitleBgmUrl() {
  return bgmSrc(ROP3_TITLE_BGM_ID);
}

/* ------------------------------ save storage ------------------------------ */

/** Read one localStorage key (observation only). */
export async function readRoP3Storage(page, key = ROP3_RUN_KEY) {
  return page.evaluate((k) => {
    try { return window.localStorage.getItem(k); } catch { return null; }
  }, key);
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new RangeError(`rop3 run envelope: not a hex record (${String(hex).slice(0, 16)}…)`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * Decode a stored RoP3 run envelope with the committed codec: returns the
 * decoded profile/run/item records or null when the key is absent. Throws on a
 * corrupt/foreign envelope (never a silent empty bag).
 */
export function decodeRoP3RunStorage(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  const env = JSON.parse(raw);
  if (!env || typeof env !== 'object' || env.format !== ROP3_RUN_FORMAT
    || typeof env.kg_h !== 'string' || typeof env.dg_u !== 'string' || typeof env.it_e !== 'string') {
    throw new Error(`rop3 run envelope: corrupt/foreign format (${String(raw).slice(0, 80)})`);
  }
  return {
    envelope: env,
    profile: decodeProfileSave(hexToBytes(env.kg_h)),
    run: decodeRunSave(hexToBytes(env.dg_u)),
    item: decodeItemSave(hexToBytes(env.it_e)),
  };
}

/** Live item-slot ids from a decoded item record. */
export function rop3ItemBagIds(decoded) {
  return decoded && decoded.item && Array.isArray(decoded.item.itemSlots)
    ? [...decoded.item.itemSlots]
    : [];
}

/**
 * Wait for the native in-game menu to own the frame (the committed
 * src/packs/rop3/presentation/ui/index.js menu adapter publishes `rop3Menu`). Fails naming the
 * missing seam rather than guessing a key.
 */
export async function waitRoP3Menu(ctx, { open = true, timeoutMs = 15000, label = 'rop3-menu' } = {}) {
  return poll(ctx.page, async () => {
    const st = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return { menu: d.rop3Menu ?? null, error: d.rop3MenuError ?? null, key: d.rop3MenuKey ?? null };
    });
    if (st.error) throw new Error(`${label}: in-game menu seam error: ${st.error}`);
    // [p3-G3] the OPEN state is 'open' (GameMenu_OnMsgOpen(0,1) @0x511bc
    // published by the menu adapter — the shell2 cases' contract);
    // 'mounted' is the adapter's pre-open mount value — waiting on it let a
    // really-opened menu time out. move back means: the menu again owning
    // the frame without publishing 'open'.
    const want = open ? 'open' : 'closed';
    return st.menu === want ? { ok: true, value: st } : { ok: false, detail: `rop3Menu=${st.menu}` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: menu ${open ? 'open' : 'closed'}` });
}

/** Title_KeyPressed @0x3ff44 is MOTION-driven, not key-driven: a tap during
 *  the motion-0 intro only skips to idle (changeSprMot(1)); a tap in idle
 *  starts the exit animation (changeSprMot(5)) whose overrun calls
 *  Title_goNextState. Tap until the main menu is up, re-checking the phase
 *  before every tap so no tap lands on a main-menu row. Taps during the
 *  native EA828/EA-logo boot splash (MainFrame_NullKey) are swallowed. */
async function rop3TapTitleToMenu(ctx, label, opts) {
  for (let i = 0; i < 24; i += 1) {
    const phase = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3TitlePhase ?? null);
    if (phase === 'menu') return;
    await rop3TapFrame(ctx, 120, 200, i === 0 ? label : `${label}#${i}`, opts);
    await ctx.page.waitForTimeout(700);
  }
}

/** StartMenu_KeyPressed @0x8ee40 / Render gate @0x8ebd8: the start menu takes
 *  input only once its paper (motion 0xf) has settled at 0x11; the adapter
 *  publishes rop3StartReady=1 from that frame on. */
async function rop3WaitStartReady(page) {
  for (let i = 0; i < 100; i += 1) {
    const r = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3StartReady ?? null);
    if (r === '1' || r === null) return;
    await page.waitForTimeout(50);
  }
}
