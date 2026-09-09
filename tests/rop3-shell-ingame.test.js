/** GAME-PACK 3 (RoP3) WAVE-4B: the in-game shell — HUD band, GameMenu frame,
 *  the leaves (incl. the three RoP3 adds), and the corrected goal model.
 *
 *  Every hit rect under test is RESOLVED FROM THE REAL DECODED td/ BANK
 *  (public/assets3/shell-records.json, exact-EOF decoder in
 *  src/resources/rop3/touch-layout.js) — the structural rule that RoP2's
 *  hardcoded zone constants must be replaced by the data bank. Sprite cell
 *  counts for the two animation machines come from the REAL parsed
 *  s/SPR_GM_UP / s/SPR_GM_P records (public/assets3/sprites.json).
 *
 *  Pinned (job brief list):
 *   - the HUD band's six zones resolving from the real T_D_IG page 0 (+ the
 *     dead legacy softkey pair staying dead — no 0x23 in live in-room input);
 *   - the tab strip's hit map and the 9-state machine TICK-BY-TICK incl. the
 *     `-1` draw-nothing terminus and the state-9 -> 6 return;
 *   - the paper machine as a SEPARATE state (errata §5);
 *   - the page decision table per leaf incl. the _bInGame bank switch and the
 *     +4 act offset, cross-checked against the decoded banks themselves;
 *   - Mission's 5x3 grid at origin (18,182) stride (40,27), 2 pages of 15,
 *     exactly two icon states (errata §10);
 *   - TimeLine's two-axis paging with the (charStart+i)*33+(timeStart+j)
 *     <= 0x83 bank guard and the clamp the port adds (errata §9);
 *   - MiniMap's floor partition for every room 0..44 (errata §11);
 *   - the goal panel drawing with dashes at -1 (errata §7);
 *   - a fail-closed case where a malformed record throws BEFORE mutating.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeTouchLayout, createRoP3Stu, TOUCH_PRESS, ACT_BASE } from '../src/resources/rop3/touch-layout.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';
import * as c3 from '../src/resources/rop3/catalogs3.js';
import {
  hudZoneMap, hudTapKey, hudBandRect, describeHudBandDraw,
  ROP3_HUD_ACT_TO_KEY, ROP3_HUD_KEY_SEMANTICS, ROP3_HUD_LEGACY_SOFTKEYS,
} from '../src/render/rop3/hud.js';
import {
  tabStripHitMap, createGmUiMachine, createPaperMachine, gameMenuActOutcome,
  gameMenuTabSnap, isMovableSelect, ROP3_GM_TABS, ROP3_TAB_VARIANTS,
  ROP3_ACT_BASE, GM_UI_COUNTING, GM_UI_TRANSITIONS, PAPER_CHAIN,
  isMovingPaperMot, gmBackdropAlphaPct, gmCaption, describeGameMenuFrameDraw,
  rop3HelpTap, ROP3_GM_TD_PAGES,
} from '../src/render/rop3/menu.js';
import {
  ROP3_LEAF_PAGE_TABLE, leafPagePlan, ROP3_CHAR_ACTS, ROP3_KEYWORD_ACTS,
  ROP3_MISSION, missionWindow, missionTapOutcome, missionKeyOutcome, describeMissionDraw,
  ROP3_TIMELINE, timelineSetCurPage, timelineBankIdx, timelineTapOutcome,
  timelineKeyProcOutcome, describeTimeLineDraw,
  ROP3_MINIMAP, miniMapTapOutcome, describeMiniMapDraw,
  ROP3_FLOOR_MAP_CNT, ROP3_EXCLUDED_SURFACES, refuseActivation,
  ROP3_QUITGAME_TAP,
} from '../src/render/rop3/secondary.js';
import {
  ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES, ROP3_ENDING_MENU, endingWindow, endingTapOutcome,
  collMainTapOutcome, endDscTapOutcome, ROP3_ENDDSC, ROP3_COLLECTION_ACT_BASE,
} from '../src/render/rop3/collection.js';
import { loadRoP3Catalogs } from '../src/resources/rop3/catalogs3.js';
import { createYesNo, tapYesNo } from '../src/ui/rop3/popup.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A3 = path.join(ROOT, 'public', 'assets3');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const SHELL_PATH = path.join(A3, 'shell-records.json');
const SPRITES_PATH = path.join(A3, 'sprites.json');
const DEV_SKIP = !exists(SHELL_PATH) ? 'staged shell-records.json absent (dev checkout)' : false;

function shellRecords() {
  return JSON.parse(fs.readFileSync(SHELL_PATH, 'utf8'));
}
function decodeRecord(name, expectPages = null) {
  const rec = shellRecords().records[name];
  assert.ok(rec, `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return decodeTouchLayout(bytes, { name, expectPages });
}
function parsedSprite(name) {
  const j = JSON.parse(fs.readFileSync(SPRITES_PATH, 'utf8'));
  const rec = j.sprites.find((s) => s.name === name);
  assert.ok(rec, `sprites.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return parseSpriteRecord3(bytes, name);
}

const IG = () => decodeRecord('td/T_D_IG', 15);
const GM = () => decodeRecord('td/T_D_GM', 25);
const MM = () => decodeRecord('td/T_D_MM', 48);

/* ============================== 1. the HUD band ============================ */

test('HUD band: the six zones resolve from the REAL T_D_IG page 0 to the six keys', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const map = hudZoneMap(ig);
  assert.equal(map.length, 6);
  // exact bank rects (abs, half-open) -> keys, in attach order
  assert.deepEqual(map.map((z) => [z.act, z.x1, z.y1, z.x2, z.y2, z.key]), [
    [15000, 49, 370, 82, 399, 0x31],
    [15001, 84, 370, 124, 399, 0x33],
    [15002, 125, 370, 158, 399, 0x37],
    [15003, 159, 370, 191, 399, 0x39],
    [15005, 192, 374, 240, 400, -16],
    [15006, 0, 374, 48, 400, 0x2a],
  ]);
  // taps through the real stu runtime (first-hit-wins, page 0)
  const stu = createRoP3Stu();
  stu.initWithResource(ig);
  stu.setPage(0);
  assert.deepEqual([
    hudTapKey(stu, 49, 370).key, hudTapKey(stu, 84, 370).key, hudTapKey(stu, 125, 370).key,
    hudTapKey(stu, 159, 370).key, hudTapKey(stu, 192, 374).key, hudTapKey(stu, 0, 374).key,
  ], [0x31, 0x33, 0x37, 0x39, -16, 0x2a]);
  // half-open upper bound: x2/y2 EXCLUSIVE
  assert.equal(hudTapKey(stu, 82, 370).key, -5); // miss -> room cursor key
  assert.equal(hudTapKey(stu, 82, 370).cursorMove, true);
  assert.equal(hudTapKey(stu, 81, 370).key, 0x31);
  // the key semantics table covers exactly the six keys
  assert.deepEqual(Object.keys(ROP3_HUD_KEY_SEMANTICS).map(Number).sort((a, b) => a - b),
    [-16, 0x2a, 0x31, 0x33, 0x37, 0x39]);
});

test('HUD: the legacy hardcoded softkey pair stays DEAD — no 0x23 in any live path', () => {
  // errata §4: MainFrame_checkPointSoftKey @0x6df20 has zero references and
  // must not be ported; mutual exclusion is by td/ blob lifetime instead.
  assert.equal(ROP3_HUD_LEGACY_SOFTKEYS.verdict.startsWith('DEAD'), true);
  assert.equal(Object.values(ROP3_HUD_ACT_TO_KEY).includes(0x23), false);
  assert.equal(ROP3_HUD_ACT_TO_KEY[15004], undefined, 'page 0 publishes no act 15004 (inert table slot)');
});

test('HUD band draw: derived-from-bank rect, no magic y; select-popup suppression', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const band = hudBandRect(ig);
  assert.equal(band.y, 370, 'band top = min bank zone y1');
  assert.equal(band.h, 30);
  const d = describeHudBandDraw({ decodedIG: ig, charName: '테스트' });
  assert.equal(d.suppressed, false);
  assert.ok(d.ops.some((o) => o.kind === 'outlineText' && o.text === '테스트'));
  const popup = describeHudBandDraw({ decodedIG: ig, selectPopupOpen: true });
  // [p3-G2] move-back-means: `GameFrame_drawGameBotUI @0x50cf8 bl isSelectPopup
  // / @0x50d0c bne #0x50d24` skips ONLY the mode-1 call — the tail
  // `mov r2,#2; b #0x50710 @0x50d2c-0x50d38` STILL draws the 0x1e right
  // softkey arm (full suppression existed at no native address).
  assert.equal(popup.suppressed, false);
  assert.equal(popup.mode1Suppressed, true, 'the select popup gates the mode-1 block only');
  assert.deepEqual(popup.ops.map((o) => o.child), [0x1e], 'the right softkey still paints');
});

/* ======================= 2. the tab strip hit map ========================== */

test('tab strip: five 38x38 tabs at x=20,60,105,144,183 y=2 from the REAL T_D_GM page 0', { skip: DEV_SKIP }, () => {
  const gm = GM();
  const tabs = tabStripHitMap(gm);
  assert.deepEqual(tabs.map((t) => [t.tab, t.act, t.x1, t.y1, t.x2 - t.x1, t.y2 - t.y1, t.leaf]), [
    [0, 15000, 20, 2, 38, 38, 'CharMenu'],
    [1, 15001, 60, 2, 38, 38, 'KeywordMenu'],
    [2, 15002, 105, 2, 38, 38, 'TimeLine'],
    [3, 15003, 144, 2, 38, 38, 'OptMainMenu'],
    [4, 15004, 183, 2, 38, 38, 'SysMenu'],
  ]);
  // the attach stack GameMenu_OnMsgOpen builds: page0 tabs + page1 pane + page2 bar
  const stu = createRoP3Stu();
  stu.initWithResource(gm);
  stu.setPage(0); stu.attachPage(1); stu.attachPage(2);
  assert.deepEqual(stu.attachedPages, [0, 1, 2]);
  assert.equal(stu.onEvent(TOUCH_PRESS, 110, 20), 15002, 'TimeLine tab tap wins on page 0 (attach order)');
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 150), 15005, 'content-pane tap resolves on page 1');
});

test('tab variants: each leaf page drops its own tab; ROP3_TAB_VARIANTS matches the decoded banks', { skip: DEV_SKIP }, () => {
  const gm = GM();
  for (const [leaf, v] of Object.entries(ROP3_TAB_VARIANTS)) {
    const page = gm.pages[v.page];
    assert.equal(page.zoneCount, 4, `${leaf} variant page ${v.page.toString(16)} has 4 tabs`);
    const sorted = [...page.zones].sort((a, b) => a.absX1 - b.absX1);
    sorted.forEach((z, i) => {
      assert.equal(z.act, 15000 + i, `${leaf} acts renumber left-to-right`);
    });
    const xs = sorted.map((z) => z.absX1);
    if (leaf === 'CharMenu') assert.deepEqual(xs, [60, 104, 144, 183]);
    if (leaf === 'KeywordMenu') assert.deepEqual(xs, [20, 104, 144, 183]);
    if (leaf === 'TimeLine') assert.deepEqual(xs, [20, 61, 144, 184]);
    if (leaf === 'OptMainMenu') assert.deepEqual(xs, [20, 61, 105, 183]);
    if (leaf === 'SysMenu') assert.deepEqual(xs, [20, 61, 105, 145]);
  }
  // OptMainMenu's fourth act is the FIFTH tab (@0x55f8c mov r0,#4)
  assert.equal(ROP3_TAB_VARIANTS.OptMainMenu.tabOfAct[15003], 4);
});

/* ================= 3. the 9-state tab-strip machine (tick) ================= */

test('strip machine open: 6 rendered frames, motion 0x00 cells then the -1... chain to tab+2, state 3', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  assert.equal(rec.actions.length, 64, 'SPR_GM_UP exposes 64 actions');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 2 });
  ui.changeGmUiState(1);
  assert.equal(ui.upMot, 0, 'state 1 motion is ABSOLUTE 0 (no tab added)');
  assert.equal(maxOf(0), 2, 'action 0x00 has 3 cells');
  const rows = [];
  for (let f = 1; f <= 6; f += 1) {
    const r = ui.tickFrame(maxOf);
    // strip.mot/strip.cell = what was DRAWN this frame; upMot = motion after the chain
    rows.push([f, r.state, ui.gmUiFrm, r.strip.draw ? r.strip.mot : -1, r.strip.draw ? r.strip.cell : null, r.strip.chained, ui.upMot]);
  }
  // frames 1..3 draw cells 0,1,2 of motion 0; frame 3 draws the LAST cell and
  // the chain then re-motes to tab+2 (=4) for the following frames
  assert.deepEqual(rows[0], [1, 1, 1, 0, 0, false, 0]);
  assert.deepEqual(rows[2], [3, 1, 3, 0, 2, true, 4], 'chain fires on the LAST cell frame -> tab+2');
  assert.deepEqual(rows[3], [4, 1, 4, 4, 0, false, 4], 'tab+2 static art holds (1-cell action chains miss)');
  assert.deepEqual(rows[5], [6, 3, 0, 4, 0, false, 4], 'budget 6 -> state 3, motion re-set, frm 0');
});

test('strip machine close: state 2 motion 1 (2 cells), frame 2 chains to -1 = DRAW NOTHING, frame 5 -> state 0 + close', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  let closed = 0;
  const ui = createGmUiMachine({ tab: () => 0, onClose: () => { closed += 1; } });
  ui.changeGmUiState(2);
  assert.equal(ui.upMot, 1);
  const seen = [];
  for (let f = 1; f <= 5; f += 1) {
    const r = ui.tickFrame(maxOf);
    seen.push([r.state, r.strip.draw, r.strip.mot]);
    if (r.events.includes('closed')) {
      assert.equal(f, 5, 'close lands exactly on frame 5 (budget 5)');
      break;
    }
  }
  assert.deepEqual(seen[0], [2, true, 1]);
  assert.deepEqual(seen[1], [2, true, 1]);
  assert.deepEqual(seen[2], [2, false, -1], 'the -1 draw-nothing terminus');
  assert.deepEqual(seen[4], [0, false, -1]);
  assert.equal(closed, 1, 'GameMenu_Close ran exactly once');
  assert.equal(ui.gmUiState, 0);
});

test('strip machine transitions: 5->6 (enter leaf), 9->6 (RETURN from sub-leaf, NOT 3), 7->8, 4->3; counter only ticks in {1,2,4,5,7,9}', { skip: DEV_SKIP }, () => {
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 1 });
  // enter a leaf (state 5): motion tab+7 = 8, 3 cells -> state 6, exactly 3 frames
  ui.changeGmUiState(5);
  assert.equal(ui.upMot, 8);
  let r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 6, '5 -> 6 after 3 frames');
  assert.equal(ui.upMot, 1 + 0x0c, 'state 6 motion = tab+0xc');
  // return from a sub-leaf (state 9): motion tab+0x2c -> 3 frames -> 6 (NOT 3)
  ui.changeGmUiState(9);
  assert.equal(ui.upMot, 1 + 0x2c);
  r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 6, '9 -> 6 (errata §5: not back to top-level)');
  assert.deepEqual(GM_UI_TRANSITIONS[9], 6);
  // descend (7) -> 8 with the invisible tab+0x27 motion
  ui.changeGmUiState(7);
  r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf); r = ui.tickFrame(maxOf);
  assert.equal(r.state, 8);
  assert.equal(ui.upMot, 1 + 0x27);
  assert.equal(getMaxFrame3(rec, ui.upMot, 0), 0, 'tab+0x27 is a 1-cell action');
  // resting states never count frames
  for (const rest of [3, 6, 8]) {
    ui.changeGmUiState(rest);
    for (let f = 0; f < 5; f += 1) ui.tickFrame(maxOf);
    assert.equal(ui.gmUiFrm, 0, `state ${rest} keeps _iGmUiFrm frozen`);
  }
  // the counting set itself
  assert.deepEqual([...GM_UI_COUNTING].sort((a, b) => a - b), [1, 2, 4, 5, 7, 9]);
});

test('strip machine skip-animation: transients last ONE frame, state 1 shows tab+0xc art, close motion is -1', () => {
  const ui = createGmUiMachine({ tab: () => 1, skipAnim: () => true });
  ui.changeGmUiState(1);
  assert.equal(ui.upMot, 1 + 0x0c, 'skip mode state 1 uses state-6 art (visible one frame — the documented oddity)');
  let r = ui.tickFrame(() => 0);
  assert.equal(r.state, 3, 'one rendered frame');
  ui.changeGmUiState(2);
  assert.equal(ui.upMot, -1, 'skip-mode close motion is -1 immediately');
  r = ui.tickFrame(() => 0);
  assert.equal(r.state, 0);
  assert.ok(r.events.includes('closed'));
});

test('strip machine popup remap: motions shift into the 3-tab set (+0x11 / +0x0f), and -1 stays -1', () => {
  const ui = createGmUiMachine({ tab: () => 1, selectPopup: () => true });
  ui.changeGmUiState(3);
  assert.equal(ui.upMot, (1 + 2) + 0x11, 'low band +0x11');
  ui.changeGmUiState(7);
  assert.equal(ui.upMot, (1 + 0x22) + 0x0f, 'high band +0x0f');
  ui.changeGmUiSprMot(-1);
  assert.equal(ui.upMot, -1, 'low byte 0xff is in neither band — stored unchanged');
  // tabs 3/4 are blocked in popup mode (the 10 zero-part actions corroborate)
  assert.equal(isMovableSelect(3, true), false);
  assert.equal(isMovableSelect(2, true), true);
  assert.equal(gameMenuTabSnap(3, true), 0);
  assert.equal(gameMenuTabSnap(4, true), 2);
  assert.equal(gameMenuTabSnap(2, false), 2);
});

/* ==================== 4. the paper machine stays SEPARATE ================== */

test('paper machine: its own motion/cell pair; strip state changes never move it and vice versa', () => {
  const ui = createGmUiMachine({ tab: () => 0 });
  const paper = createPaperMachine({});
  ui.changeGmUiState(1);
  assert.equal(paper.paperMot, -1, 'GameMenu_OnMsgOpen starts the paper HIDDEN (@0x59184 changePaperState(-1))');
  assert.equal(ui.upMot, 0, 'and the strip at motion 0 — two states, one machine each');
  paper.changePaperState(9);
  assert.equal(paper.paperMot, 9);
  assert.equal(ui.upMot, 0, 'a paper change left the strip machine untouched');
  ui.changeGmUiState(5);
  assert.equal(paper.paperMot, 9, 'a strip change left the paper untouched');
});

test('paper machine: chain table settles to {6,7,8,0xd,0xe,0x11,0x12}; -1 draws nothing AT ALL (no letterboxes); 0xf -> 0x11', () => {
  const settled = new Set(Object.values(PAPER_CHAIN).filter((v) => v >= 0));
  assert.deepEqual([...settled].sort((a, b) => a - b), [6, 7, 8, 0x0d, 0x0e, 0x11, 0x12]);
  for (const m of settled) assert.equal(isMovingPaperMot(m), false, `motion ${m.toString(16)} is settled`);
  for (const m of [0, 5, 9, 0x0a, 0x0c, 0x0f, 0x10, -1]) assert.equal(isMovingPaperMot(m), true);
  const p = createPaperMachine({});
  let res = p.drawPaper(1, () => 1);
  assert.equal(res.hidden, true);
  assert.equal(res.ops.length, 0, 'motion -1 skips EVERYTHING including the letterboxes (@0x5513c beq)');
  p.changePaperState(0x0f);
  res = p.drawPaper(1, () => 1);
  assert.equal(res.ops[0].kind, 'sprite');
  assert.equal(res.ops[0].y, 200, 'in-game y = CY');
  assert.equal(res.ops[0].sprite, 's/SPR_GM_P_T', 'touch build uses the _T paper record');
  const fills = res.ops.filter((o) => o.kind === 'fill');
  assert.deepEqual(fills.map((f) => [f.y, f.h]), [[0, 45], [362, 38]], 'letterbox bands');
  res = p.drawPaper(1, () => 1); // cell 1 -> exhausts -> settle
  assert.equal(p.paperMot, 0x11);
  const out = createPaperMachine({ inGame: () => false });
  out.changePaperState(6);
  const o2 = out.drawPaper(1, () => 0);
  assert.equal(o2.ops[0].y, 188, 'out-of-game paper y = CY-12');
});

test('paper machine: every tab activation RESTARTS the paper (cell reset) while the strip only ever runs states 4/5', () => {
  const p = createPaperMachine({});
  p.changePaperState(0); // CharMenu mot 0
  p.drawPaper(1, () => 1); // advance cell
  assert.equal(p.paperCell, 1);
  p.changePaperState(9); // KeywordMenu opens -> fresh cell counter, new motion
  assert.equal(p.paperCell, 0, 'changePaperState zeroes _cSprPaper[0x40] (@0x521bc)');
  assert.equal(p.paperMot, 9);
});

test('paper machine: skip-animation routes through the fast-settle table (9 -> 0xd instantly)', () => {
  const p = createPaperMachine({ skipAnim: () => true });
  p.changePaperState(9);
  assert.equal(p.paperMot, 0x0d, 'transient replaced by its settled end motion (@0x521c4 -> getFastPaperMot)');
});

test('frame order glue: drawBg wash alpha schedule, caption cross-fade, changeGmUiFrm LAST', { skip: DEV_SKIP }, () => {
  assert.deepEqual([gmBackdropAlphaPct(1, 0), gmBackdropAlphaPct(1, 3)], [20, 40]);
  assert.deepEqual([0, 1, 2, 3, 4].map((f) => gmBackdropAlphaPct(2, f)), [40, 35, 30, 25, 20]);
  assert.equal(gmBackdropAlphaPct(3, 0), 40);
  const rec = parsedSprite('s/SPR_GM_UP');
  const maxOf = (mot) => (mot < 0 ? -1 : getMaxFrame3(rec, mot & 0xff, 0));
  const ui = createGmUiMachine({ tab: () => 2 });
  const paper = createPaperMachine({});
  ui.changeGmUiState(4); // tab cursor move: caption fades 0,50,100
  const frames = [];
  for (let f = 0; f < 3; f += 1) {
    const plan = describeGameMenuFrameDraw({ ui, paper, maxFrameOfUp: maxOf, maxFrameOfPaper: () => 0 });
    frames.push(plan.ops.find((o) => o.alphaPct !== undefined && o.child === 0xd)?.alphaPct ?? null);
  }
  assert.deepEqual(frames, [0, 50, 100], 'state-4 caption DM_change255Alpha(50*frm) cross-fade');
});

/* ==================== 5. tab input gating (checkTouchPoint) ================ */

test('tab taps dropped while closing; act 15007 emits -5 UNLESS state 1 (spec polarity fixed); current-tab tap resolves', () => {
  assert.deepEqual(gameMenuActOutcome(15002, { state: 2 }), { kind: 'drop' });
  assert.deepEqual(gameMenuActOutcome(15003, { state: 0, selectPopup: true }), { kind: 'drop' }, 'tabs 3/4 dropped while a select popup is up');
  assert.deepEqual(gameMenuActOutcome(15003, { state: 0, currentTab: 2 }), { kind: 'cursor', tab: 3, state: 4 }, 'non-current tab = cursor move only (never state 1)');
  assert.deepEqual(gameMenuActOutcome(15002, { state: 0, currentTab: 2 }), { kind: 'key', key: -5, via: 'GameMenu_select @0x55c80' });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1 }), { kind: 'drop' }, 'errata §5: -5 is SUPPRESSED during the open animation');
  assert.equal(gameMenuActOutcome(15007, { state: 3 }).key, -5);
  assert.equal(gameMenuActOutcome(15005, { state: 3 }).key, -16);
  assert.equal(gameMenuActOutcome(15006, { state: 3 }).key, -16);
});

/* =================== 6. page decision table + the +4 offset ================ */

test('page decision table: every leaf arm names its bank+pages, and T_D_GM leaf acts start at 15004', () => {
  const cases = [
    ['CharMenu', { inGame: true, charCur: 3 }, 'td/T_D_GM', [3, 4], 15004],
    ['CharMenu', { inGame: true, charCur: 9 }, 'td/T_D_GM', [3, 5], 15004],
    ['CharMenu', { inGame: false, charCur: 3 }, 'td/T_D_MM', [0x10], 15000],
    ['CharMenu', { inGame: false, charCur: 9 }, 'td/T_D_MM', [0x11], 15000],
    ['CharInfoMenu', { inGame: true }, 'td/T_D_GM', [6], 15004],
    ['CharInfoMenu', { inGame: false }, 'td/T_D_MM', [0x12], 15000],
    ['CharDscMenu', { inGame: true }, 'td/T_D_GM', [7], 15004],
    ['CharDscMenu', { inGame: false }, 'td/T_D_MM', [0x13], 15000],
    ['KeywordMenu', { inGame: true }, 'td/T_D_GM', [8, 9], 15004],
    ['KeywordMenu', { inGame: false }, 'td/T_D_MM', [0xa], 15000],
    ['KeywordDscMenu', { inGame: true, isKeyImgShow: false }, 'td/T_D_GM', [0xa], 15004],
    ['KeywordDscMenu', { inGame: true, isKeyImgShow: true }, 'td/T_D_GM', [0xb], 15004],
    ['KeywordDscMenu', { inGame: false, isKeyImgShow: false }, 'td/T_D_MM', [0xb], 15000],
    ['KeywordDscMenu', { inGame: false, isKeyImgShow: true }, 'td/T_D_MM', [0xc], 15000],
    ['MiniMap', { inGame: true }, 'td/T_D_IG', [0xc], 15000], // errata §8
    ['MissionMenu', { inGame: true }, 'td/T_D_IG', [0xa], 15000], // errata §8
    ['MissionMenu', { inGame: false }, 'td/T_D_MM', [0xf], 15000], // errata §8
    ['TimeLine', { inGame: true }, 'td/T_D_GM', [0xc, 0xd], 15004], // errata §8
    ['TimeLine', { inGame: true, isTimeQuick: true }, 'td/T_D_IG', [0xb], 15000],
    ['SysMenu', { inGame: true }, 'td/T_D_GM', [0x14, 0x15], 15004],
    ['OptMainMenu', { inGame: true }, 'td/T_D_GM', [0xe, 0xf], 15004],
    ['OptMainMenu', { inGame: false }, 'td/T_D_MM', [0x15], 15000],
    ['OptSndMenu', { inGame: true, sndVolOnOffMode: 0 }, 'td/T_D_GM', [0x10], 15004],
    ['OptSndMenu', { inGame: true, sndVolOnOffMode: 1 }, 'td/T_D_GM', [0x11], 15004],
    ['OptSndMenu', { inGame: false, sndVolOnOffMode: 0 }, 'td/T_D_MM', [0x16], 15000],
    ['OptSndMenu', { inGame: false, sndVolOnOffMode: 1 }, 'td/T_D_MM', [0x17], 15000],
    ['HelpMenu', { inGame: true }, 'td/T_D_GM', [0x17], 15004],
    ['HelpMenu', { inGame: false }, 'td/T_D_MM', [0x14], 15000],
    ['QuitGame', { inGame: true }, 'td/T_D_GM', [0x18], 15004],
  ];
  for (const [leaf, ctx, bank, pages, base] of cases) {
    const plan = leafPagePlan(leaf, ctx);
    assert.equal(plan.bank, bank, `${leaf} ${JSON.stringify(ctx)} bank`);
    assert.deepEqual(plan.pages, pages, `${leaf} ${JSON.stringify(ctx)} pages`);
    assert.equal(plan.actBase, base, `${leaf} ${JSON.stringify(ctx)} act base`);
  }
  // the offset IS exactly 4 between the GM arm and the MM/IG arm of each shared leaf
  assert.equal(leafPagePlan('CharMenu', { inGame: true }).actBase - leafPagePlan('CharMenu', { inGame: false }).actBase, 4);
  assert.equal(ROP3_CHAR_ACTS.inGame.cancel - ROP3_CHAR_ACTS.outGame.cancel, 4);
  assert.equal(ROP3_KEYWORD_ACTS.inGame.cell0 - ROP3_KEYWORD_ACTS.outGame.cell0, 4);
  // out-of-game-only and in-game-only errors
  assert.throws(() => leafPagePlan('MiniMap', { inGame: false }), /no out-of-game context/);
  assert.throws(() => leafPagePlan('SysMenu', { inGame: false }), /in-game only/);
  assert.throws(() => leafPagePlan('QuitGame', { inGame: false }), /in-game only/);
});

test('the page table against the DECODED banks: page ids exist and act ranges honour the bases', { skip: DEV_SKIP }, () => {
  const gm = GM(); const mm = MM(); const ig = IG();
  const banks = { 'td/T_D_GM': gm, 'td/T_D_MM': mm, 'td/T_D_IG': ig };
  for (const leaf of Object.keys(ROP3_LEAF_PAGE_TABLE)) {
    for (const ctx of [{ inGame: true, charCur: 0, isKeyImgShow: true, sndVolOnOffMode: 1 }, { inGame: false, charCur: 0, isKeyImgShow: true, sndVolOnOffMode: 1 }]) {
      let plan;
      try { plan = leafPagePlan(leaf, { ...ctx, isTimeQuick: false }); } catch { continue; } // documented out-of-context arms
      assert.ok(banks[plan.bank], `${leaf} bank ${plan.bank} loaded`);
      for (const pid of plan.pages) {
        const page = banks[plan.bank].pages[pid];
        assert.ok(page, `${leaf} page ${pid.toString(16)} of ${plan.bank} exists`);
      }
      // a T_D_GM leaf-content page never carries the tab-strip acts
      if (plan.bank === 'td/T_D_GM' && plan.pages.length > 1) {
        const content = banks['td/T_D_GM'].pages[plan.pages[plan.pages.length - 1]];
        const minAct = Math.min(...content.zones.map((z) => z.act));
        assert.ok(minAct >= plan.actBase, `${leaf} content acts start >= ${plan.actBase} (got ${minAct})`);
      }
    }
  }
  // TimeLine quick variant + Mission/MiniMap IG pages carry base-15000 acts
  assert.equal(Math.min(...ig.pages[0xb].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...ig.pages[0xa].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...ig.pages[0xc].zones.map((z) => z.act)), 15000);
  assert.equal(Math.min(...gm.pages[0xd].zones.map((z) => z.act)), 15004);
  assert.equal(Math.min(...mm.pages[0xf].zones.map((z) => z.act)), 15000);
  // collection hub pages live on T_D_MM with base 15000
  assert.equal(ROP3_COLLECTION_ACT_BASE, ACT_BASE);
  assert.equal(Math.min(...mm.pages[9].zones.map((z) => z.act)), 15000);
});

test('CharMenu runtime paging: in-game detach+attach keeps the tab strip; out-of-game setPage', () => {
  const plan = leafPagePlan('CharMenu', { inGame: true, charCur: 0 });
  assert.equal(plan.runtimePaging, 'detach+attach');
  assert.equal(leafPagePlan('CharMenu', { inGame: false }).runtimePaging, 'setPage');
});

/* ============================ 7. Mission leaf ============================== */

test('Mission: 5x3 grid origin (18,182) stride (40,27) cell 34x23, 2 pages of 15, drawn rect inside every bank zone', { skip: DEV_SKIP }, () => {
  assert.deepEqual([ROP3_MISSION.cols, ROP3_MISSION.rows, ROP3_MISSION.perPage, ROP3_MISSION.total, ROP3_MISSION.pages], [5, 3, 15, 20, 2]);
  assert.deepEqual([ROP3_MISSION.origin.x, ROP3_MISSION.origin.y], [18, 182]);
  assert.deepEqual([ROP3_MISSION.stride.x, ROP3_MISSION.stride.y], [40, 27]);
  const p1 = missionWindow(0);
  assert.equal(p1.cells.length, 15);
  assert.equal(p1.page, 1);
  assert.deepEqual([p1.cells[0].x, p1.cells[0].y], [18, 182]);
  assert.deepEqual([p1.cells[4].x, p1.cells[4].y], [178, 182]);
  assert.deepEqual([p1.cells[10].x, p1.cells[10].y], [18, 236]);
  const p2 = missionWindow(19);
  assert.equal(p2.page, 2);
  assert.equal(p2.cells.length, 5, 'page 2 draws 5 icons in row 0 and nothing else (row-break at idx>=20)');
  // the DRAW cells sit inside the TOUCH zones of the real T_D_IG page 0xa.
  const ig = IG();
  const zones = ig.pages[0xa].zones.filter((z) => z.act >= 15003 && z.act <= 15017);
  assert.equal(zones.length, 15);
  const zoneXs = [...new Set(zones.map((z) => z.absX1))].sort((a, b) => a - b);
  const zoneYs = [...new Set(zones.map((z) => z.absY1))].sort((a, b) => a - b);
  // touch columns lead the draw columns by 2px (draw x = zone x + 2)
  assert.deepEqual(zoneXs, [16, 56, 96, 136, 176]);
  assert.deepEqual(p1.cells.map((c) => c.x), p1.cells.map((c) => 18 + 40 * c.col));
  assert.ok(zoneYs.every((y) => y >= 181 && y <= 235), `zone rows within the band (${zoneYs.join(',')})`);
  // every draw cell is covered by exactly one same-index touch zone
  for (const cell of p1.cells) {
    const cover = zones.find((z) => z.absX1 <= cell.x && cell.x + 34 <= z.absX2 + 2 && z.absY1 <= cell.y && cell.y + 23 <= z.absY2 + 2);
    assert.ok(cover, `draw cell (${cell.x},${cell.y}) covered by a bank zone`);
  }
});

test('Mission icons are TWO-state; a 2-bit value is refused (the dash branch is dead code)', () => {
  assert.equal(ROP3_MISSION.iconStates.length, 2);
  assert.deepEqual(ROP3_MISSION.iconStates.map((s) => s.name), ['locked', 'cleared']);
  assert.deepEqual([ROP3_MISSION.iconStates[0].eff.slot, ROP3_MISSION.iconStates[0].eff.motion], [0, 0x0f]);
  assert.deepEqual([ROP3_MISSION.iconStates[1].eff.slot, ROP3_MISSION.iconStates[1].eff.motion], [1, 0x11]);
  assert.throws(
    () => describeMissionDraw({ inGame: true, cursor: 0, getSwitch: () => 2, texts: () => 'x' }),
    /dead code/,
  );
});

test('Mission tap = the cursor model on both banks; keys: 0x37 ignored out-of-game, paper-move swallows all', () => {
  assert.deepEqual(missionTapOutcome(15000), { kind: 'key', key: -16 });
  assert.deepEqual(missionTapOutcome(15001), { kind: 'key', key: -1 });
  assert.deepEqual(missionTapOutcome(15002), { kind: 'key', key: -2 });
  assert.deepEqual(missionTapOutcome(15006, { cursor: 0 }), { kind: 'move-cursor', to: 3 }, 'pageStart=0, cellIdx=3');
  assert.deepEqual(missionTapOutcome(15006, { cursor: 16 }), { kind: 'move-cursor', to: 18 }, 'pageStart=15 on page 2');
  assert.deepEqual(missionTapOutcome(15017, { cursor: 0 }), { kind: 'move-cursor', to: 14 }, 'last row-2 cell of page 1');
  assert.deepEqual(missionTapOutcome(15008, { cursor: 16 }), { kind: 'ignore' }, 'page 2 cell 5 -> idx 20 >= 20 ignored');
  assert.deepEqual(missionTapOutcome(15005, { cursor: 2 }), { kind: 'key', key: -5, note: 'Mission -5 resolves NOTHING (@0x87004->0x870fc) — commit is via the cursor model only' });
  assert.equal(missionKeyOutcome(0x37, { inGame: false }).kind, 'ignore');
  assert.equal(missionKeyOutcome(0x37, { inGame: true }).kind, 'close');
  assert.equal(missionKeyOutcome(-16, { inGame: false }).to, 'CollMain_OnMsgOpen(0)');
  assert.equal(missionKeyOutcome(-2, { inGame: true, paperMoving: true }).kind, 'swallow');
  assert.equal(missionKeyOutcome(-5, { inGame: true }).kind, 'nothing');
  assert.equal(missionKeyOutcome(-4, { inGame: true }).kind, 'keyLeftRight');
  assert.equal(missionKeyOutcome(0x38, { inGame: true }).kind, 'keyUpDownRow');
});

test('Mission desc redaction: curSel<=4 OR switch set shows the real dsc, else t/T_SYS 0x18', () => {
  const texts = (bank, id) => (bank === 0 && id === 0x18 ? 'REDACTED' : 'x');
  const red = describeMissionDraw({ inGame: true, cursor: 6, getSwitch: () => 0, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(red.ops.some((o) => o.text === 'REDACTED'));
  const shown = describeMissionDraw({ inGame: true, cursor: 6, getSwitch: () => 1, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(shown.ops.some((o) => o.text === 'real'));
  const early = describeMissionDraw({ inGame: true, cursor: 4, getSwitch: () => 0, texts, titleOf: () => 't', dscOf: () => 'real' });
  assert.ok(early.ops.some((o) => o.text === 'real'), 'missions 0..4 are always readable');
});

/* ============================ 8. TimeLine leaf ============================= */

test('TimeLine two-axis paging: seeds, arrow pageOnly moves, cursor moves keep 2-col/5-row context, ends guard', () => {
  // char axis (visible 3 of 4, maxStart 1)
  let s = timelineSetCurPage('char', { sel: 2, start: 0 }, { init: true });
  assert.equal(s.start, 1, 'init seeds start=1 for cur>1');
  s = timelineSetCurPage('char', { sel: 0, start: 1 }, { init: true });
  assert.equal(s.start, 0, 'cur<=1 -> start 0');
  s = timelineSetCurPage('char', { sel: 0, start: 0 }, { pageOnly: true, key: -4 });
  assert.equal(s.start, 1, 'RIGHT scrolls one window');
  s = timelineSetCurPage('char', { sel: 0, start: 1 }, { pageOnly: true, key: -4 });
  assert.equal(s.start, 1, 'no scroll past maxStart');
  s = timelineSetCurPage('char', { sel: 2, start: 0 }, { key: -4 });
  assert.deepEqual([s.sel, s.start], [3, 1], 'cursor to 3 drags the window, NO wrap at the end');
  s = timelineSetCurPage('char', { sel: 0, start: 0 }, { key: -3 });
  assert.deepEqual([s.sel, s.start], [0, 0], 'guarded at the start');
  // time axis (visible 6 of 33, maxStart 27)
  s = timelineSetCurPage('time', { sel: 0, start: 5 }, { pageOnly: true, key: -2 });
  assert.equal(s.start, 6);
  s = timelineSetCurPage('time', { sel: 0, start: 27 }, { pageOnly: true, key: -2 });
  assert.equal(s.start, 27, 'clamped at 27');
  s = timelineSetCurPage('time', { sel: 10, start: 5 }, { key: -2 });
  assert.deepEqual([s.sel, s.start], [11, 6], 'cursor move drags keeping 5 rows of context');
  s = timelineSetCurPage('time', { sel: 0, start: 0 }, { key: -1 });
  assert.equal(s.latchRelease, -2, 'at the top end native tails into KeyReleased(-2)');
  s = timelineSetCurPage('time', { sel: 32, start: 27 }, { key: -2 });
  assert.equal(s.latchRelease, -2);
});

test('TimeLine PORT FIX #1 (errata §9): the init seed CLAMPS to 27 — the native clamp-to-27 was dead', () => {
  const native = (cur) => cur <= 2 ? 0 : cur - 2; // what the buggy native effectively computes
  for (const cur of [30, 31, 32]) {
    const port = timelineSetCurPage('time', { sel: cur }, { init: true });
    assert.equal(port.start, 27, `sel ${cur} must clamp to 27 (native seed ${native(cur)} walks off the bank)`);
  }
});

test('TimeLine bank guard: (charStart+i)*33+(timeStart+j) <= 0x83 skips, exactly like @0x54b04', () => {
  const bank = new Array(132).fill(0x11);
  assert.equal(timelineBankIdx(bank, 1, 27, 2, 5), 0x11, 'the last legal index is 131 = 0x83');
  assert.equal(timelineBankIdx(bank, 1, 28, 2, 5), null, 'an UNCLAMPED start 28 walks to 132 > 0x83 -> skipped');
  assert.equal(timelineBankIdx(bank, 4, 0, 0, 0), null, 'col index 4 -> 132 > 0x83 — the guard bounds against the 132-BYTE bank, not 4x33 logically');
  assert.equal(timelineBankIdx(bank, 0, 0, 2, 5), 0x11, 'legal cell (66+5=71) resolves');
});

test('TimeLine taps: cell sets BOTH cursors and never emits OK; the header tap passes SLOT 0 (port fix #2)', () => {
  // menu variant, T_D_GM page 0xd acts (base 15004)
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15004, charStart: 0, timeStart: 0 }), { kind: 'key', key: -16 });
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15005, charStart: 0, timeStart: 0 }), { kind: 'scroll', axis: 'char', key: -3 });
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15007, charStart: 0, timeStart: 0 }), { kind: 'key', key: -2 }, 'DOWN');
  assert.deepEqual(timelineTapOutcome({ quick: false, act: 15008, charStart: 0, timeStart: 0 }), { kind: 'key', key: -1 }, 'UP');
  const cell = timelineTapOutcome({ quick: false, act: 15014, charStart: 0, timeStart: 10 });
  assert.deepEqual(cell, { kind: 'cell', charSel: 0, timeSel: 15, ok: false }, 'col-major cells: 15009..15014 = col 0 rows 0..5, NO OK');
  const head = timelineTapOutcome({ quick: false, act: 15028, charStart: 1, timeStart: 0 });
  assert.deepEqual(head, { kind: 'header', charSel: 2, effSlot: 0, ok: false }, 'errata §9: slot 0, never the uninitialised register');
  const label = timelineTapOutcome({ quick: false, act: 15033, charStart: 0, timeStart: 4 });
  assert.deepEqual(label, { kind: 'label', timeSel: 7, ok: false });
  const tab = timelineTapOutcome({ quick: false, act: 15003, charStart: 0, timeStart: 0 });
  assert.equal(tab.tab, 4, 'page 0xc renumbers the SysMenu tab to act 15003');
  // quick variant (T_D_IG page 0xb): base 15000 and UP/DOWN SWAPPED
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15003, charStart: 0, timeStart: 0 }), { kind: 'key', key: -1 });
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15004, charStart: 0, timeStart: 0 }), { kind: 'key', key: -2 });
  assert.deepEqual(timelineTapOutcome({ quick: true, act: 15000, charStart: 0, timeStart: 0 }), { kind: 'key', key: -16 });
});

test('TimeLine keys: char axis fires ONCE per press; time axis auto-repeats after 500ms; tab jump menu-only', () => {
  assert.equal(timelineKeyProcOutcome(-3, { quick: false }).repeat, false);
  assert.equal(timelineKeyProcOutcome(-2, { quick: false, heldMs: 501, latched: true }).repeat, true);
  assert.equal(timelineKeyProcOutcome(-2, { quick: false, heldMs: 499, latched: true }).repeat, false, 'cmp r2,#0x1f4 — 500ms threshold');
  assert.equal(timelineKeyProcOutcome(0x31, { quick: true }).kind, 'none', 'quick variant has no tabs');
  assert.equal(timelineKeyProcOutcome(0x39, { quick: true }).kind, 'close');
  assert.equal(timelineKeyProcOutcome(-16, { quick: false }).to, 'DetailMenu_Close');
});

test('TimeLine draw plan: rules at x=33/91/149/207, cells at (47+58i, 196+16j), dashes on 0xFF, quick shifts every y by -12', () => {
  const bank = new Array(132).fill(0xFF);
  bank[0] = 7; // charStart 0 col
  const texts = (b, id) => `bank${b}:${id}`;
  const common = {
    bank, texts,
    getCharName: (c) => `C${c}`,
    isTabUnlocked: (t) => t !== 1,
    getDsc: (row) => `dsc-${row}`,
  };
  const menu = describeTimeLineDraw({ ...common, charStart: 0, timeStart: 0, charSel: 0, timeSel: 0 });
  const xs = [...new Set(menu.ops.filter((o) => o.w === 1 && o.h === 12).map((o) => o.x))].sort((a, b) => a - b);
  assert.deepEqual(xs, [33, 91, 149, 207]);
  const firstCell = menu.ops.find((o) => o.kind === 'gbm' && o.child === 9);
  assert.deepEqual([firstCell.x, firstCell.y], [47, 196]);
  const sel = menu.ops.find((o) => o.child === 0x0a);
  assert.deepEqual([sel.x, sel.y], [45, 194], 'selection highlight at cell-2');
  const dash = menu.ops.find((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual([dash.x, dash.y], [119, 203], '0xFF -> 8x2 dash at cellX+14/cellY+7 (first empty cell = col 1)');
  assert.ok(menu.ops.some((o) => o.text === 'bank3:0'), 'locked column prints t/T_GAME id 0');
  assert.ok(menu.ops.some((o) => o.text === 'C0'));
  const quick = describeTimeLineDraw({ ...common, quick: true, charStart: 0, timeStart: 0, charSel: 0, timeSel: 0 });
  const qdash = quick.ops.find((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual([qdash.x, qdash.y], [119, 191], 'the -12 y shift of the quick variant');
});

/* ============================ 9. MiniMap leaf ============================== */

test('MiniMap floor partition for EVERY room 0..44 (errata §11): 6+3+6+8+9+3+8+2 groups', () => {
  assert.deepEqual([...ROP3_FLOOR_MAP_CNT], [5, 8, 14, 22, 31, 34, 42]);
  const expectFloor = [];
  const sizes = [6, 3, 6, 8, 9, 3, 8, 2];
  let n = 0;
  for (const [f, len] of sizes.entries()) for (let k = 0; k < len; k += 1) expectFloor.push(f);
  assert.equal(expectFloor.length, 45);
  for (let idx = 0; idx <= 44; idx += 1) {
    const floor = c3.miniMapFloor(idx);
    assert.equal(floor, expectFloor[idx], `room ${idx} floor`);
    const mot = c3.miniMapMot(floor, idx);
    assert.ok(Number.isInteger(mot) && mot >= 0, `room ${idx} mot ${mot}`);
    if (floor === 0) assert.equal(mot, idx);
    else if (floor === 7) assert.equal(mot, Math.min(idx - 43, 1));
    else assert.equal(mot, idx - ROP3_FLOOR_MAP_CNT[floor - 1] - 1, `room ${idx} mot formula`);
  }
  // the partition lands exactly on the 45 d/DI_08 rows (catalogs3 expectation)
  assert.equal(c3.ROP3_EXPECTED_ROWS[8], 45);
});

test('MiniMap input: three page-0xc zones all close with -16; a miss only resets the touch point; popup dismisses with -5', { skip: DEV_SKIP }, () => {
  const ig = IG();
  const page = ig.pages[0xc];
  assert.equal(page.zoneCount, 3);
  assert.deepEqual([...new Set(page.zones.map((z) => z.act))], [15000]);
  const stu = createRoP3Stu();
  stu.initWithResource(ig);
  stu.setPage(0xc);
  for (const [x, y] of [[200, 100], [100, 50], [100, 380]]) {
    const act = stu.onEvent(TOUCH_PRESS, x, y);
    assert.deepEqual(miniMapTapOutcome(act), { kind: 'key', key: -16, to: 'Minimap_freeRes + GameFrame_SetElementFunc' });
  }
  assert.deepEqual(miniMapTapOutcome(stu.onEvent(TOUCH_PRESS, 100, 200)), { kind: 'touchpoint-init-only' });
  assert.equal(miniMapTapOutcome(-1, { popup: true }).key, -5, 'popup: the whole screen dismisses');
});

test('MiniMap draw: goal panel is CHROME-ALWAYS and -1 draws two 8x2 dashes at (116,301)/(116,321)', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, 'the new-game default is -1 (not 0)');
  const cat = loadRoP3Catalogs(JSON.parse(fs.readFileSync(path.join(A3, 'catalogs.json'), 'utf8')));
  const panel0 = c3.getGoalPanel(cat, 0);
  assert.equal(panel0.placeholder, false);
  const plan0 = describeMiniMapDraw({ miniMapOn: true, floor: 0, mot: 0, roomTitle: '로비', goalPanel: panel0 });
  assert.ok(plan0.ops.some((o) => o.kind === 'fillBlend' && o.w === 215 && o.h === 39));
  assert.ok(plan0.ops.some((o) => o.kind === 'fill' && o.rgb === '#4c4944'));
  assert.ok(plan0.ops.some((o) => o.kind === 'outlineText' && typeof o.text === 'string'), 'real goal paints its title');
  assert.ok(!plan0.ops.some((o) => o.w === 8 && o.h === 2), 'a real goal has no dashes');
  const panel = c3.getGoalPanel(cat, -1);
  assert.equal(panel.placeholder, true, 'getGoalPanel(-1) is NOT null any more (errata §7)');
  const plan = describeMiniMapDraw({ miniMapOn: true, floor: 3, mot: 2, roomTitle: '창고', goalPanel: panel });
  const dashes = plan.ops.filter((o) => o.kind === 'fill' && o.w === 8 && o.h === 2);
  assert.deepEqual(dashes.map((d) => [d.x, d.y, d.rgb]), [[116, 301, '#404040'], [116, 321, '#404040']]);
  assert.ok(plan.ops.some((o) => o.kind === 'fillBlend' && o.w === 215), 'background still draws at -1 — it is NOT a hidden panel');
  assert.ok(!plan.ops.some((o) => o.kind === 'outlineText'));
  const off = describeMiniMapDraw({ miniMapOn: false, goalPanel: panel });
  assert.equal(off.popup, true);
  assert.ok(off.ops.some((o) => o.kind === 'fillBlend' && o.w === 225 && o.h === 40 && o.rgb === '#6e685c'));
});

/* ============================ 10. collection hub =========================== */

test('collection hub: page 9 rows + ending gallery paging from the decoded T_D_MM banks', { skip: DEV_SKIP }, () => {
  const mm = MM();
  assert.equal(mm.pages[9].zoneCount, 7); // 3 close/bands + 4 rows
  const rows = mm.pages[9].zones.filter((z) => z.act >= 15001 && z.act <= 15004);
  assert.equal(rows.length, 4);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.row), [0, 1, 2, 3]);
  const tap0 = collMainTapOutcome(15001, { cursor: 1 });
  assert.deepEqual([tap0.kind, tap0.to], ['move-cursor', 0]);
  const tap1 = collMainTapOutcome(15003, { cursor: 2 });
  assert.deepEqual([tap1.kind, tap1.route.leaf], ['key', 'EndingMenu']);
  // EndingMenu 3x7 grid, 30 endings, 2 pages of 21
  assert.deepEqual([ROP3_ENDING_MENU.rows, ROP3_ENDING_MENU.cols, ROP3_ENDING_MENU.perPage, ROP3_ENDING_MENU.total], [3, 7, 21, 30]);
  assert.equal(endingWindow(0).cells.length, 21);
  assert.equal(endingWindow(25).cells.length, 9);
  const page = mm.pages[0xd];
  assert.equal(page.zones.filter((z) => z.act >= 15003 && z.act <= 15023).length, 21);
  assert.deepEqual(endingTapOutcome(15003, { cursor: 25 }), { kind: 'move-cursor', to: 21 }, 'page 2 cell 0 -> idx 21');
  assert.deepEqual(endingTapOutcome(15011, { cursor: 21 }), { kind: 'move-cursor', to: 29 }, 'page 2 holds 9 ids (21..29)');
  assert.deepEqual(endingTapOutcome(15012, { cursor: 21 }), { kind: 'ignore' }, 'page 2 cell 9 -> idx 30 past the 30 endings');
  assert.deepEqual(endingTapOutcome(15023, { cursor: 4 }), { kind: 'move-cursor', to: 20 }, 'page 1 cell 20 -> idx 20');
  assert.deepEqual(endingTapOutcome(15003, { cursor: 21 }), { kind: 'key', key: -5, to: 'EndDscMenu_OnMsgOpen @0x8e1d8' });
  // EndDsc page 0xe: close + two UNPROVEN buttons (host must route them)
  assert.equal(mm.pages[0xe].zoneCount, 5);
  assert.deepEqual(endDscTapOutcome(15000), { kind: 'key', key: -16, to: ROP3_ENDDSC.backTo });
  assert.equal(endDscTapOutcome(15001).route, null, 'UNPROVEN native button action stays unrouted');
});

/* ============================== 11. exclusions ============================= */

test('excluded-by-policy surfaces refuse activation with the reason cited', () => {
  // SB-19: the NetMenu is wired (createRoP3FrontAdapter); nothing refuses by policy.
  assert.deepEqual(ROP3_EXCLUDED_SURFACES, []);
  assert.equal(refuseActivation('NetMenu').reason, 'not an excluded surface (route unknown)');
  for (const s of ['CashMain', 'RankMain', 'CommMenu', 'SurveyMain/SurveyQ', 'InqueryMenu']) {
    assert.equal(refuseActivation(s).reason, 'not an excluded surface (route unknown)', `${s} implemented`);
  }
});

/* ============================ 12. fail-closed ============================== */

test('fail-closed: a malformed td/ record throws BEFORE mutating; a bad page id leaves the attach list intact', () => {
  const good = (() => {
    const rec = shellRecords().records['td/T_D_IG'];
    return Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  })();
  // pageCount inflated -> decode refuses (expectPages cross-check) and the
  // INPUT BYTES are never mutated by the decoder
  const before = Uint8Array.from(good);
  const bad = Uint8Array.from(good);
  bad[8] = 0x20; bad[9] = 0x00; // pageCount 32
  assert.throws(() => decodeTouchLayout(bad, { name: 'td/T_D_IG', expectPages: 15 }), /pageCount 32 != expected 15/);
  assert.deepEqual(Array.from(good), Array.from(before), 'the decoder never mutates its input');
  // truncated tail -> residue throw
  assert.throws(() => decodeTouchLayout(good.subarray(0, good.length - 2), { name: 'truncated' }), /residue|past EOF|truncated/);
  // the runtime: setPage with a bad id throws BEFORE clearing (never leaves a
  // half-applied page list)
  const stu = createRoP3Stu();
  stu.initWithResource(decodeTouchLayout(good, { name: 'td/T_D_IG', expectPages: 15 }));
  stu.setPage(0);
  stu.attachPage(0xc);
  const attached = stu.attachedPages;
  assert.throws(() => stu.setPage(99), /no page 99/);
  assert.deepEqual(stu.attachedPages, attached, 'the failed setPage left [0, 12] intact');
  assert.throws(() => stu.attachPage(-3), /no page/);
  assert.deepEqual(stu.attachedPages, attached);
});

/* ==================== 13. ACT_BASE table (+4 offset rule) ================== */

test('ROP3_ACT_BASE encodes the bank rule: GM 15004, MM/IG 15000', () => {
  assert.deepEqual({ ...ROP3_ACT_BASE }, { 'td/T_D_GM': 15004, 'td/T_D_MM': 15000, 'td/T_D_IG': 15000 });
});

test('[P3-C50/C51] the Sys sub-leaves answer their own T_D_GM pages (Unicorn: QuitGame_checkTouchPoint @0x52388 / HelpMenu_checkTouchPoint @0x528d0)', { skip: DEV_SKIP }, () => {
  const gm = GM();
  const hit = (pid, x, y) => { const z = gm.pages[pid].zones.find((zn) => x >= zn.absX1 && x < zn.absX2 && y >= zn.absY1 && y < zn.absY2); return z ? z.act : -1; };
  // quit page 0x18 — the drawn buttons sit INSIDE their zones (QuitGame_Render x = CX-7 -/+ 0x30, y = CY+0x40)
  assert.deepEqual([[65, 264], [161, 264], [85, 280], [214, 122], [60, 290]].map(([x, y]) => hit(0x18, x, y)), [15005, 15006, 15005, 15004, -1]);
  // native table (Unicorn, _isQuitGame 0/1) through the port's act map + cursor model
  for (const [sel, act, want] of [[0, 15005, 'move'], [0, 15006, 'resolve'], [1, 15005, 'resolve'], [1, 15006, 'move']]) {
    const r = tapYesNo(createYesNo({ isYesNoLSel: sel }), ROP3_QUITGAME_TAP[act]);
    assert.equal(r.outcome, want, `_isQuitGame ${sel} act ${act}`);
    if (want === 'move') assert.equal(r.isYesNoLSel, sel ? 0 : 1, '_isQuitGame := 1 - _isQuitGame (@0x52420-@0x52430)');
    else assert.equal(r.choice, sel ? 0 : 1, 'resolve on the selected side: 예 when _isQuitGame != 0 (@0x5942c)');
  }
  assert.equal(ROP3_QUITGAME_TAP[15004], 'cancel');
  for (const act of [15003, 15007, -1]) assert.equal(ROP3_QUITGAME_TAP[act], undefined);
  // help page 0x17
  assert.deepEqual([[47, 198], [100, 198], [127, 198], [187, 198], [100, 300], [226, 316], [100, 240], [226, 234], [214, 122], [20, 198]].map(([x, y]) => hit(0x17, x, y)),
    [15007, 15010, 15011, 15014, 15005, 15005, 15006, 15006, 15004, -1]);
  assert.deepEqual(rop3HelpTap(15010, { page: 0, inGame: true }), { kind: 'page', page: 3 }, 'Unicorn cur 0: setText(3)');
  assert.deepEqual(rop3HelpTap(15007, { page: 0, inGame: true }), { kind: 'none' }, 'same page: no-op @0x52964');
  assert.deepEqual(rop3HelpTap(15007, { page: 3, inGame: true }), { kind: 'page', page: 0 }, 'Unicorn cur 3: setText(0)');
});

test('[P3-C42] the top-level GameMenu owns T_D_GM pages 0/1/2 (GameMenu_OnMsgOpen @0x591dc-@0x591f8); the band strip is page 2 act 15007', { skip: DEV_SKIP }, () => {
  const gm = GM();
  assert.deepEqual([...ROP3_GM_TD_PAGES], [0, 1, 2]);
  const hit = (x, y) => { for (const p of ROP3_GM_TD_PAGES) { const z = gm.pages[p].zones.find((zn) => x >= zn.absX1 && x < zn.absX2 && y >= zn.absY1 && y < zn.absY2); if (z) return z.act; } return -1; };
  assert.deepEqual([[104, 385], [140, 385], [216, 387], [120, 180], [216, 330], [39, 21], [120, 290]].map(([x, y]) => hit(x, y)),
    [15007, 15007, 15007, 15005, 15006, 15000, -1]);
  assert.deepEqual(gameMenuActOutcome(15007, { state: 3, currentTab: 2 }), { kind: 'key', key: -5 }, '@0x566b4-@0x566b8');
  assert.equal(gameMenuActOutcome(15007, { state: 1 }).kind, 'drop', '@0x566ac-@0x566b0 (opening)');
  assert.deepEqual(gameMenuActOutcome(15005, { state: 3 }), { kind: 'key', key: -16 }, '@0x566c0-@0x566c4');
});
