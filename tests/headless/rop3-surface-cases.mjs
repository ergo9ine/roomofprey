/** RoP3 (game pack 3) SHELL-SURFACE browser-live cases (second lane file).
 *
 *  WHY A NEW FILE: `tests/headless/rop3-cases.mjs` is owned by the sibling
 *  `rop3-world-fix` job (git status shows it modified). This module covers the
 *  same shell-surface sweep independently so the two lanes never edit one file.
 *
 *  REGISTRATION (one line, applied by the runner owner):
 *    QA_HEADLESS_CASES=tests/headless/rop3-surface-cases.mjs node scripts/qa-headless.mjs --game 3
 *  The module exports `cases` so the runner loads it directly via
 *  QA_HEADLESS_CASES without touching tests/headless/cases.mjs.
 *
 *  Every case drives REAL input only (canvas taps through the committed host
 *  routing) and asserts a VM- or host-observable effect — a published act
 *  code, a native key, a state transition, real catalog text. A case that
 *  asserts a draw happened proves nothing.
 *
 *  TAP-POINT PROVENANCE (never a guessed coordinate):
 *    - HUD band: decoded td/T_D_IG page 0 via hudZoneMap() (acts 15000..15006).
 *    - Start-menu rows: decoded td/T_D_MM page 4 via rop3StartMenuRowPoint()
 *      (acts 15001..15005 -> rows 0..4).
 *    - Main-menu rows: the documented bank exception — MainMenu_checkTouchPoint
 *      @0x70afc hardcodes them, via ROP3_MAINMENU_ROWS / rop3MainMenuStartPoint().
 *    - GameMenu 5-tab strip: decoded td/T_D_GM page 0 (acts 15000..15004).
 *    - Collection hub: decoded td/T_D_MM page 9 (acts 15001..15004).
 *    - Ending gallery: decoded td/T_D_MM page 0xd (21 cells, acts 15003..15023).
 *    - Title splash: any-tap (no zones on the splash; 120,200 is frame centre).
 *
 *  HONEST FAILURES: surfaces the host does not route are LEFT FAILING with a
 *  named blocker. No hit region is widened, no timeout stretched.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import {
  ROP3_RUN_KEY,
  readRoP3HostState, rop3Goto, rop3MainMenuStartPoint, rop3StartMenuRowPoint,
  rop3TapFrame, waitRoP3Idle, waitRoP3InGame, waitRoP3Title,
} from './rop3-host-play.mjs';
import { loadRoP3Scenario } from '../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession } from '../../src/packs/rop3/application/vm.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import {
  encodeProfileSave, encodeRunSave, encodeItemSave, defaultProfileSave,
} from '../../src/packs/rop3/domain/saves.js';
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import { loadShellTexts } from '../../src/packs/rop3/domain/data/texts.js';
import { ROP3_MAINMENU_ROWS } from '../../src/packs/rop3/presentation/render/main-menu.js';
import { ROP3_STARTMENU_ROWS } from '../../src/packs/rop3/presentation/render/start-menu.js';
import { hudZoneMap, ROP3_HUD_ACT_TO_KEY } from '../../src/packs/rop3/presentation/render/hud.js';
import {
  loadRoP3Catalogs, getCharName, getKeywordSubect, getMissionTitle,
  getTimeLineDsc, getEndTitle, getEndSection, getGoalPanel,
} from '../../src/packs/rop3/domain/data/catalogs.js';

const root = new URL('../..', import.meta.url);

function pickFile(relCandidates) {
  for (const rel of relCandidates) {
    const abs = fileURLToPath(new URL(rel, root));
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error(`rop3 surface cases: none of ${relCandidates.join(', ')} staged (node scripts/stage-rop3-pack.mjs)`);
}

/* ------------------------- Node-side oracles (read-only) ------------------------- */

let shellCache = null;
function rop3ShellBank() {
  if (shellCache) return shellCache;
  const file = pickFile(['public/assets3/shell-records.json', '.analysis/rop3/assets/shell-records.json']);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  shellCache = { raw: json, layouts: loadTouchLayouts(json), texts: loadShellTexts(json) };
  return shellCache;
}

/* RETIRED (RoP3 consolidation): the per-scene VM terminal oracle and the
 * catalog-data oracle served the retired blocker cases only. The wired
 * shell2 cases own those assertions now; this file keeps the title
 * cursor-model walk. */

/** Extra shell dataset keys the host adapters publish (read-only). */
function readSurface(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    return {
      state: s('rop3State'), map: s('rop3Map'),
      softkey: s('rop3SoftkeyTap'), shellError: s('rop3ShellError'), hostError: s('rop3HostError'),
      titlePhase: s('rop3TitlePhase'), titleSel: s('rop3TitleSel'), titleTarget: s('rop3TitleTarget'),
      titleEvent: s('rop3TitleEvent'), titleError: s('rop3TitleError'), titleRefusal: s('rop3TitleRefusal'),
      hudTap: s('rop3HudTap'), hudKey: s('rop3HudKey'), hudVmKey: s('rop3HudVmKey'), hudError: s('rop3HudError'),
      menu: s('rop3Menu'), menuKey: s('rop3MenuKey'), menuPopup: s('rop3MenuPopup'), menuError: s('rop3MenuError'),
      collection: s('rop3Collection'), collectionAct: s('rop3CollectionAct'), collectionError: s('rop3CollectionError'),
      gameOver: s('rop3GameOver'), gameOverId: s('rop3GameOverId'), gameOverPhase: s('rop3GameOverPhase'),
      gameOverFrame: s('rop3GameOverFrame'), gameOverWait: s('rop3GameOverWait'), gameOverError: s('rop3GameOverError'),
      credits: s('rop3Credits'), creditsFrame: s('rop3CreditsFrame'), creditsPhase: s('rop3CreditsPhase'),
      creditsError: s('rop3CreditsError'),
    };
  });
}

async function waitTitlePhase(ctx, phase, label) {
  return poll(ctx.page, async () => {
    const s = await readSurface(ctx.page);
    return s.titlePhase === phase ? { ok: true, value: s } : { ok: false, detail: `titlePhase=${s.titlePhase} (want ${phase})` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${label}: title phase ${phase}` });
}

async function waitTitleEvent(ctx, event, label) {
  return poll(ctx.page, async () => {
    const s = await readSurface(ctx.page);
    return s.titleEvent === event ? { ok: true, value: s } : { ok: false, detail: `titleEvent=${s.titleEvent} (want ${event})` };
  }, { timeoutMs: 10000, intervalMs: 40, describe: `${label}: title event ${event}` });
}

/* ================= (1) title -> main menu -> start menu ================= */
const surfaceTitleMainStart = {
  id: 'rop3-surface-title-main-start',
  title: 'RoP3 shell: title -> main menu -> start menu by real taps (cursor model: non-cursor row moves, cursor row resolves)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'title', 'mainmenu', 'startmenu', 'cursor-model'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const bank = rop3ShellBank();
    // Bank-shape evidence: T_D_MM decodes to 48 pages; page 4 carries the five
    // start-menu row acts 15001..15005 (row k = act 15001+k).
    assert.equal(bank.layouts['td/T_D_MM'].pageCount, 48, 'td/T_D_MM decodes to 48 pages');
    const page4 = bank.layouts['td/T_D_MM'].pages[4];
    for (let row = 0; row < 5; row += 1) {
      const act = 15001 + row;
      const z = page4.zones.find((zn) => zn.act === act);
      assert.ok(z, `td/T_D_MM page 4 carries start-menu row ${row} (act ${act})`);
      const c = rop3StartMenuRowPoint(row);
      assert.ok(c.x >= z.absX1 && c.x < z.absX2 && c.y >= z.absY1 && c.y < z.absY2,
        `start row ${row} tap point (${c.x},${c.y}) lies inside its bank zone`);
      assert.equal(ROP3_STARTMENU_ROWS[row].act, act, `startmenu.js row ${row} binds act ${act} (same bank fact)`);
    }

    await rop3Goto(ctx, { inspect: false });
    await waitRoP3Title(ctx, { label: 'rop3-surface-title' });
    const boot = await readSurface(ctx.page);
    assert.equal(boot.shellError, null, `shell banks decoded in the host (rop3ShellError=${boot.shellError})`);

    // Splash has no touch zones: any tap advances to the main menu.
    await rop3TapTitleToMenu(ctx, 'rop3-surface-title-any', { touch: false });
    await waitTitlePhase(ctx, 'menu', 'rop3-surface-title-any');

    // Main-menu rows are the documented bank exception (hardcoded @0x70afc).
    const rowPoint = (i) => {
      const r = ROP3_MAINMENU_ROWS[i].rect;
      return { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) };
    };
    const p1 = rowPoint(1);
    await rop3TapFrame(ctx, p1.x, p1.y, 'rop3-surface-main-row1', { touch: false });
    const moved1 = await waitTitleEvent(ctx, 'move:1', 'rop3-surface-main-row1');
    assert.equal(moved1.titlePhase, 'menu', 'non-cursor main-menu row tap only moves the cursor');
    assert.equal(moved1.titleSel, '1', 'main-menu cursor moved to row 1');
    const p0 = rowPoint(0);
    await rop3TapFrame(ctx, p0.x, p0.y, 'rop3-surface-main-row0-move', { touch: false });
    const moved0 = await waitTitleEvent(ctx, 'move:0', 'rop3-surface-main-row0-move');
    assert.equal(moved0.titleSel, '0', 'main-menu cursor moved back to row 0');
    await rop3TapFrame(ctx, p0.x, p0.y, 'rop3-surface-main-start', { touch: false });
    await waitTitlePhase(ctx, 'start', 'rop3-surface-main-start');
    await rop3WaitStartReady(ctx.page);
    const toStart = await readSurface(ctx.page);
    assert.equal(toStart.titleTarget, 'start', 'activating the cursor row resolved to the start menu');

    // Start menu cursor model on real bank zones.
    const sp2 = rop3StartMenuRowPoint(2);
    await rop3TapFrame(ctx, sp2.x, sp2.y, 'rop3-surface-start-row2', { touch: false });
    const smoved = await waitTitleEvent(ctx, 'start-move:2', 'rop3-surface-start-row2');
    assert.equal(smoved.titlePhase, 'start', 'non-cursor start-menu row tap does not navigate');
    assert.equal(smoved.titleSel, '2', 'start-menu cursor moved to row 2');
    const sp0 = rop3StartMenuRowPoint(0);
    await rop3TapFrame(ctx, sp0.x, sp0.y, 'rop3-surface-start-row0-move', { touch: false });
    await waitTitleEvent(ctx, 'start-move:0', 'rop3-surface-start-row0-move');
    await rop3TapFrame(ctx, sp0.x, sp0.y, 'rop3-surface-start-new', { touch: false });
    const started = await poll(ctx.page, async () => {
      const s = await readSurface(ctx.page);
      if (s.hostError) throw new Error(`start seam error: ${s.hostError}`);
      const map = s.map === null ? null : Number(s.map);
      return (s.state !== null && s.state !== 'title' && Number.isInteger(map)) ? { ok: true, value: { ...s, map } } : { ok: false, detail: `state=${s.state} phase=${s.titlePhase} map=${s.map}` };
    }, { timeoutMs: 30000, intervalMs: 80, describe: 'rop3-surface-title: new game reaches a live scene' });
    assert.equal(started.titleTarget, 'new-game-direct', 'row 0 with no save took the direct new-game path');
    const lit = await canvasLitPixels(ctx.page);
    assert.ok(lit.lit > 200, `new-game room paints (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-surface-title-main-start');
    ctx.record({ case: 'rop3-surface-title-main-start', map: started.map, events: ['move:1', 'move:0', 'start-move:2', 'start-move:0'] });
    return {
      coverage: { maps: [started.map], endings: [], features: ['rop3', 'shell', 'title', 'mainmenu', 'startmenu', 'cursor-model'] },
      nativeStart: true,
    };
  },
};

/* RETIRED (RoP3 consolidation): the HUD-band, GameMenu-tabs-paper, leaves,
 * collection-hub, gameover-wait and credits-wait cases lived here. The three
 * GameMenu/leaves/collection cases plus credits documented blockers for a
 * world that no longer exists (all wired now); their bank facts live on in
 * rop3-shell2-menu-tabs-paper, rop3-shell2-menu-leaves, rop3-shell2-hud-leaves
 * (incl. the goal -1 dashes), rop3-shell2-collection, and the credits
 * lifecycle in rop3-shell-credits-wait. The HUD six-zone routing lives on in
 * rop3-shell-hud-six-zones and the gameover inert→save-wait→accept lifecycle
 * in rop3-shell2-gameover-art. This file keeps the title cursor-model walk. */

/* --------------------------- registration export -------------------------- */

export const rop3SurfaceCases = [
  surfaceTitleMainStart,
];

// Direct-load form for QA_HEADLESS_CASES=tests/headless/rop3-surface-cases.mjs.
export const cases = rop3SurfaceCases;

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
