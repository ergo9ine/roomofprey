/** RoP2 dialogue paging — the host must serve EVERY page of a multi-page text.
 *
 *  Native evidence: a `;`-boxed string is paged by ONE OK key per displayed
 *  page. `EventMgr_keyPressedInTextBox @0x3d1f8` advances the text byte cursor
 *  `_eventManager+0x80` by the current page's byte span `+0x8c`
 *  (0x3d23c-0x3d258) and only calls `EventMgr_initTextBox @0x3a3b8` (close)
 *  when `+0x80 >= +0x84` (the whole string). That span is the return of
 *  `HF_GetByteLenPrintable @0x526f0` for the `maxLinePage` line budget stored
 *  at `_eventManager+0xa8` by `EventMgr_setTextScript @0x3e3fc`
 *  (`EventMgr_setCurLineLength @0x3d140` reads it at 0x3d158). The port renders
 *  one page (boot.js `paintDialogue`) and the tap path used to call
 *  `advanceDialogue()` straight away, so 4+ line strings lost their tail.
 *
 *  These tests drive the REAL corpus (no synthesised strings):
 *   - scene 0 / chunk 24 / op37 / text 88 is the game's FIRST dialogue and is
 *     exactly 4 lines: 2 pages at the port constant (10,172-site audit's 28
 *     standard-box 4-line sites);
 *   - scene 0 / chunk 24 / op37 / text 90 is exactly 3 lines: 1 page;
 *   - the skip path is exercised over text 88 on a real RoP2GameSession.
 *
 *  Rendered geometry is out of scope (browser QA owns that): this locks the
 *  paging API, the host decision (`hasMore` -> page vs close), the clamp/null
 *  contract, and the skip drive.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  layoutRoP2Text, DIALOGUE_WIDTH, rope2DialoguePage, splitRoP2Pages, tokenizeRoP2,
  rop2DefaultWrapWidth, rop2TextBoxWrapWidth, LINE_HEIGHT,
} from '../src/render/rop2/text.js';
import { ROPE2_NATIVE_METRICS } from '../src/render/rop2/font.js';
import {
  ROP2_DIALOGUE_LINES_PER_PAGE, rop2DialoguePageView, rop2DialogueAdvance, drainSkipDrive,
} from '../src/game/rop2/boot.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { STANDARD_FRAME, STANDARD_TEXT } from '../src/render/scene.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MAPS = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));

/** EventMgr_setTextScript @0x3e3fc id-slot per outer opcode. */
const TEXT_ID_SLOT = Object.freeze({ 37: 0, 38: 2, 39: 2, 41: 0, 42: 1, 43: 1, 44: 0, 45: 0 });
const COLOR = new Set(['&', '|', '$', '{', '}', "'", '\\', '"']);

function loadMaps() {
  return MAPS ? JSON.parse(fs.readFileSync(MAPS, 'utf8')) : null;
}

function sceneTextMap(maps, sceneId) {
  const scene = maps.scenes.find((s) => s.id === sceneId);
  return new Map((scene?.strings?.entries ?? []).map((e) => [e.id, e.text]));
}

/** First real site in a scene whose text op resolves `textId` through the op's
 *  own id slot (the audit's resolution), or null. */
function findTextSite(maps, sceneId, textId, opcode) {
  const scene = maps.scenes.find((s) => s.id === sceneId);
  const slot = TEXT_ID_SLOT[opcode];
  if (!scene || slot === undefined) return null;
  for (const chunk of scene.functions?.chunks ?? []) {
    let ins;
    try { ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id }); } catch { continue; }
    for (const i of ins) {
      if (i.opcode === opcode && i.operands[slot] === textId) return { sceneId, chunkId: chunk.id, opcode };
    }
  }
  return null;
}

/** Non-space drawable glyph stream (colors/breaks/pause removed). */
function drawableChars(text) {
  const out = [];
  for (const tok of tokenizeRoP2(text)) {
    if (tok.type === 'glyph' && tok.char !== ' ' && !COLOR.has(tok.char)) out.push(tok.char);
  }
  return out;
}

function pageGlyphs(page) {
  const out = [];
  for (const line of page.lines) {
    for (const it of line.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
  }
  return out;
}

function wholeLineCount(text) {
  return layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 }).pages[0].lines.length;
}

test('rop2 dialogue page budget: the native maxLinePage default (initTextBox) that the port frame fits', () => {
  // EventMgr_initTextBox @0x3a3b8 `mov r3,#3` @0x3a418 / `str r3,[r4,#0xa8]`
  // @0x3a420 is the budget inherited by the dominant op38/39/43 sites; the
  // port's standard frame fits exactly this many 15px rows.
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'single named native page budget');
  const fits = Math.floor((STANDARD_FRAME.y + STANDARD_FRAME.h - STANDARD_TEXT.y) / STANDARD_TEXT.lineHeight);
  assert.equal(fits, ROP2_DIALOGUE_LINES_PER_PAGE, 'the port standard frame fits exactly the page budget');
  assert.equal(STANDARD_TEXT.maxLines, ROP2_DIALOGUE_LINES_PER_PAGE, 'the frame layout constant agrees');
});

test('rop2 dialogue paging: a REAL multi-page site serves every page in order and closes only at the last', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  // scene 0 text 135 is a corpus op45 tutorial page (chunk 25), 11 lines.
  const site = findTextSite(maps, 0, 135, 45);
  assert.ok(site, 'scene 0 has a real op45 site resolving text 135');
  assert.equal(site.chunkId, 25, 'text 135 lives in chunk 25');
  const text = sceneTextMap(maps, 0).get(135);
  assert.ok(typeof text === 'string' && text.length > 0, 'text 135 resolves in its own scene bank');

  const expected = drawableChars(text);
  assert.equal(wholeLineCount(text), 11, 'text 135 is an 11-line string');
  const whole = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 });
  // The committed paging API's split agrees with the maxLines layout.
  const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  assert.equal(split.pages.length, 4, '11 lines at a 3-line page = 4 pages');
  assert.equal(splitRoP2Pages(whole, ROP2_DIALOGUE_LINES_PER_PAGE).length, 4, 'splitRoP2Pages agrees');

  const seen = [];
  const turns = [];
  for (let i = 0; i < split.pages.length; i += 1) {
    const view = rop2DialoguePageView(text, i);
    assert.ok(view, `page ${i} is served (never null for a real string)`);
    assert.equal(view.pageIndex, i, 'pages are served in order');
    assert.equal(view.pageCount, 4, 'page count');
    assert.equal(view.hasMore, i < 3, `hasMore is true only before the last page (page ${i})`);
    turns.push(rop2DialogueAdvance(view));
    seen.push(...pageGlyphs(view.page));
  }
  // A tap turns each page and closes only the last — never skips or closes early.
  assert.deepEqual(turns, ['page', 'page', 'page', 'close'], 'one OK tap per page, close only at the last');
  assert.deepEqual(seen, expected, 'every glyph survives across all pages, once and in order');
  // The defect: page 0 alone drops most of the tail (this site needed the fix).
  const page0 = pageGlyphs(rop2DialoguePageView(text, 0).page);
  assert.ok(page0.length < expected.length, 'page 0 alone loses the tail of text 135');
});

test('rop2 dialogue paging: a REAL 4-line blank-tail standard box still page-turns without dropping glyphs', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  // scene 0 text 88 is the game's opening line (chunk 24, op37 standard box).
  const site = findTextSite(maps, 0, 88, 37);
  assert.ok(site, 'scene 0 has a real op37 site resolving text 88');
  assert.equal(site.chunkId, 24, 'the opening text 88 lives in chunk 24');
  const text = sceneTextMap(maps, 0).get(88);
  const expected = drawableChars(text);
  assert.equal(wholeLineCount(text), 4, 'text 88 is exactly the audit 4-line standard-box string');
  const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  assert.equal(split.pages.length, 2, '4 lines (last blank) at a 3-line page = 2 pages');
  const seen = [];
  for (let i = 0; i < split.pages.length; i += 1) {
    const view = rop2DialoguePageView(text, i);
    seen.push(...pageGlyphs(view.page));
    assert.equal(view.hasMore, i < 1, 'page 0 reports more, page 1 closes');
  }
  assert.deepEqual(seen, expected, 'both pages reproduce the string exactly once');
});

test('rop2 dialogue paging: a REAL single-page site closes on the first tap', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const site = findTextSite(maps, 0, 90, 37);
  assert.ok(site, 'scene 0 has a real op37 site resolving text 90');
  const text = sceneTextMap(maps, 0).get(90);
  assert.equal(wholeLineCount(text), 3, 'text 90 is exactly one page at the budget');
  const view = rop2DialoguePageView(text, 0);
  assert.equal(view.pageCount, 1);
  assert.equal(view.hasMore, false, 'no page turn remains');
  assert.equal(rop2DialogueAdvance(view), 'close', 'the first tap closes the box');
});

test('rop2 dialogue paging: page index clamps to the last page; a null/empty layout is null (textMissing)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const text = sceneTextMap(maps, 0).get(88);
  const layout = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  const last = layout.pages.length - 1;
  const clamped = rope2DialoguePage(layout, 999);
  assert.equal(clamped.pageIndex, last, 'a too-large index clamps to the last page');
  assert.equal(clamped.hasMore, false, 'the clamped last page reports no more');
  assert.equal(rope2DialoguePage(layout, -5).pageIndex, 0, 'a negative index clamps to page 0');
  assert.equal(rope2DialoguePage(null), null, 'no layout -> null (textMissing diagnostic, not an empty box)');
  assert.equal(rope2DialoguePage({ pages: [] }), null, 'empty pages -> null');
  assert.equal(rop2DialoguePageView('', 0), null, 'empty string -> null');
  assert.equal(rop2DialoguePageView(null, 0), null, 'null string -> null');
  assert.equal(rop2DialoguePageView(text, -5).pageIndex, 0, 'the host helper clamps too');
  assert.equal(rop2DialogueAdvance(null), 'close', 'a null view closes (nothing to page)');
});

test('rop2 dialogue skip: skipping a REAL multi-page dialogue clears it without stranding the VM', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(0);
  let guard = 0;
  while (session.wait !== 'dialogue' && session.busy && guard++ < 5000) {
    if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, 'dialogue', 'the opening parks on its first textbox');
  assert.equal(session.dialogue.textId, 88, 'the first dialogue is the 4-line multi-page site');
  const view = rop2DialoguePageView(session.dialogue.rawText, 0);
  assert.equal(view.hasMore, true, 'the skipped dialogue is genuinely multi-page');

  // The skip drive throws unless a dialogue owns input (never drives blind).
  const bare = new RoP2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  assert.throws(() => drainSkipDrive(bare), /does not own input/, 'skip is gated on the dialogue wait');

  const driven = drainSkipDrive(session);
  assert.ok(driven.steps >= 1, 'skip drove at least one tick');
  assert.equal(driven.skipping, false, 'the skip flag is cleared at the terminus');
  assert.equal(session.error, null, 'skip never halted the VM');
  // The multi-page wait is fully consumed, and whatever remains is a real,
  // resumable VM state (a fresh dialogue or idle) — never a stranded half-wait.
  const after = session.snapshot();
  assert.ok(after.wait === null || after.wait === 'yield' || after.wait === 'screenFx' || (after.wait === 'dialogue' && after.dialogue !== null),
    'skip leaves a coherent state (yield/effect/idle or a fresh textbox), not a mid-page limbo');
  assert.notEqual(after.dialogue?.textId, 88, 'the skipped multi-page textbox is gone');

  // It resumes: drive the remaining waits to idle.
  let resume = 0;
  while (session.busy && resume++ < 5000) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, null, 'the VM drains back to room idle after the skip');
  assert.equal(session.busy, false, 'not stranded');
});
test('rop2 native wrap ladder (EventMgr_setTextBox @0x3c5a4): mode4 -> lcdW-0x32, op37/41 -> lcdW-0x28, DEFAULT (op38/39/42/43/45 + select body) -> lcdW-2*10', () => {
  // The three arms @0x3c5e4-0x3c67c. The old single-arm model wrapped EVERY
  // dialogue string at lcdW-40; the phone wraps the dominant op38/39/43
  // family (9,233 of the 10,172 text sites) at the DEFAULT arm lcdW-20:
  //   ldrsh r7,[_lcdG,#0x4c]; bl getDscBoxTextXMargin (=10 @0x61264);
  //   sub r2,r7,r2,asr #15 @0x3c660  ->  lcdW - 20.
  assert.equal(rop2TextBoxWrapWidth(37, { lcdW: 240 }), 200, 'op37 arm @0x3c608');
  assert.equal(rop2TextBoxWrapWidth(41, { lcdW: 240 }), 200, 'op41 shares the arm');
  assert.equal(rop2TextBoxWrapWidth(null, { mode: 4, lcdW: 240 }), 190, 'mode 4 checked FIRST @0x3c5e4/0x3c678');
  assert.equal(rop2TextBoxWrapWidth(44, { mode: 4, lcdW: 240 }), 190);
  assert.equal(rop2TextBoxWrapWidth(38, { mode: 0, lcdW: 240 }), 220, 'op38 default arm');
  assert.equal(rop2TextBoxWrapWidth(39, { mode: 0, lcdW: 240 }), 220, 'op39 face text default arm');
  assert.equal(rop2TextBoxWrapWidth(43, { mode: 0, lcdW: 240 }), 220, 'op43 (dominant) default arm');
  assert.equal(rop2TextBoxWrapWidth(42, { mode: 6, lcdW: 240 }), 220, 'op42 modes 5..8 are NOT op37/41 and not mode 4');
  assert.equal(rop2TextBoxWrapWidth(45, { mode: 1, lcdW: 240 }), 220, 'op45 default arm');
  // Device-derived: prove the ladder at a second live width (never bake 220).
  assert.equal(rop2DefaultWrapWidth(320), 300);
  assert.equal(rop2TextBoxWrapWidth(37, { lcdW: 320 }), 280);
  assert.equal(rop2TextBoxWrapWidth(null, { mode: 4, lcdW: 320 }), 270);
  assert.equal(DIALOGUE_WIDTH, 200, 'the op37/41 arm keeps its historical name/const');
});

test('rop2 HF line advance is HEIGHT_HAN+5 = 16 (GOT[0x6e0] @0x55348-0x55364, select rowH 16*lines agrees)', () => {
  assert.equal(ROPE2_NATIVE_METRICS.koreanRows, 11);
  assert.equal(LINE_HEIGHT, 11 + 5, '15 was the RoP1 advance; RoP2 rows step 16px');
});

test('rop2 op39 face word + op38/43 name byte land on the native slots (setTextScript arms; vm snapshot fields)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  // Drive scene 0 to its first op39 face line (chunk 2: op43[255,0], op39[103,1,1]...).
  session.loadMap(0);
  let guard = 0;
  let seen39 = null;
  while (guard++ < 5000 && !seen39) {
    if (session.wait === 'dialogue') {
      if (session.dialogue?.face) { seen39 = session.snapshot().dialogue; break; }
      session.advanceDialogue();
    } else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else if (!session.busy) break;
    else session.tick();
  }
  assert.ok(seen39, 'scene 0 reaches an op39 face dialogue');
  // @0x3e520: face = s8(op[0]) % 10, name id = op[0] (>99 = right-side arm
  // @0x3b764), motion = s8(op[1]). The first real face line is scene 0
  // op39[102,5,94] — the old port read face = op[1] (the MOTION byte, 5), a
  // mislabel of the 4-argument setTextBoxWithFace call.
  assert.equal(seen39.face.a, 102, 'face word = op[0]');
  assert.equal(seen39.face.faceId, 2, 'op39[102,...] face slot 102 % 10 = 2');
  assert.equal(seen39.face.motion, 5, 'op39[102,5,...] motion = op[1]');
  assert.equal(seen39.profileId, 102, '+0xb3 name id = op[0] (CharGetName 102 = right side)');
  assert.equal(seen39.side, 'right', 'id > 99 -> right (drawNameBox 0x3b764 bhi arm)');
  assert.equal(seen39.opcode, 39, 'the snapshot carries the opcode for the host wrap/page ladder');
});

test('rop2 op37/41/42 scroll bytes ride the dialogue (setTextBox arms +0x74/+0x78 @0x3e4c8/@0x3e5ac; setTextBox default -1 @0x3c62c)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(0);
  let guard = 0;
  let first = null;
  while (guard++ < 5000) {
    if (session.wait === 'dialogue') {
      if (session.dialogue?.opcode === 37) { first = session.snapshot().dialogue; break; }
      session.advanceDialogue();
    } else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else if (!session.busy) break;
    else session.tick();
  }
  assert.ok(first, 'the opening reaches an op37 scroll box (scene 0 chunk 22: op37[76,1])');
  // op[1] = 1 -> +0x78 = 1 and +0x74 = 1: the OK key is swallowed by
  // keyPressedInTextBox @0x3d210 until the box ticks itself. The port serves
  // it on OK (the auto page-turn engine of +0x74 is not decoded) but the
  // native bytes must be VISIBLE to the host — never silently dropped.
  assert.deepEqual(first.scroll, { dwell: 1, auto: 1 }, 'scroll bytes published verbatim');
});

test('rop2 next-page marker: i/IMG_GUI children 13/14 blink on MainFrame%10 at (lcdW-14, lcdH-15) anchor 9 — 240 AND 320 wide (0x3cb00/0x39ec4)', async () => {
  const { ROP2_TEXTBOX_MARKER } = await import('../src/render/rop2/text.js');
  assert.equal(ROP2_TEXTBOX_MARKER.record, 'i/IMG_GUI');
  assert.deepEqual([ROP2_TEXTBOX_MARKER.child, ROP2_TEXTBOX_MARKER.blinkChild, ROP2_TEXTBOX_MARKER.blinkDx, ROP2_TEXTBOX_MARKER.anchor], [13, 14, 4, 9]);
  assert.deepEqual(ROP2_TEXTBOX_MARKER.at(240, 400), { x: 226, y: 385 });
  assert.deepEqual(ROP2_TEXTBOX_MARKER.at(320, 480), { x: 306, y: 465 }, 'device-derived position lives with the screen, never 226/385 baked');
  assert.equal(ROP2_TEXTBOX_MARKER.blinkPeriod, 10);
  assert.equal(ROP2_TEXTBOX_MARKER.blinkOnThrough, 4, 'children 13+14 both drawn only while frame%10 <= 4 (0x39efc bgt-skip)');
  // The port's app.js (RoP1 path) blinks p/RMGC child 4 with gameFrame%6===1
  // — neither the cell nor the cadence exists in pack 2.
});

test('rop2 standard box is the mode-0 DSC sheet (drawDscBox @0x39c18): rows 898989/575757/292929, body 080808, edges 4b4d4b, text (10, lcdH-65), alpha = 60-20*[+0xbe] — 240 AND 320', async () => {
  const { ROP2_TEXTBOX_SHEET } = await import('../src/render/rop2/text.js');
  assert.equal(ROP2_TEXTBOX_SHEET.heightFromBottom, 74, '#0x4a @0x3cc80');
  // literal pool @0x39d94..0x39da4 (loads @0x39c3c/0x39cdc/0x39d08/0x39d34/0x39d64)
  assert.deepEqual(ROP2_TEXTBOX_SHEET.rows.map((r) => [r.dy, r.color]), [[0, '#898989'], [1, '#575757'], [2, '#292929']]);
  assert.equal(ROP2_TEXTBOX_SHEET.body.color, '#080808');
  assert.equal(ROP2_TEXTBOX_SHEET.edges.color, '#4b4d4b');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.fills(240, 400, 326).map((f) => [f.x, f.y, f.w, f.h, f.color]), [
    [0, 329, 1, 71, '#4b4d4b'], [239, 329, 1, 71, '#4b4d4b'], [0, 399, 240, 1, '#4b4d4b'],
    [0, 326, 240, 1, '#898989'], [0, 327, 240, 1, '#575757'], [0, 328, 240, 1, '#292929'],
    [0, 329, 240, 74, '#080808'],
  ], 'the seven DM_FillRectAlphaRGB calls in guest order (body last, height H-y)');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.textOrigin(240, 400), { x: 10, y: 335 }, 'xMargin 10 @0x61264 + yMargin 9 @0x6125c — the port paints 11/337 (RoP1)');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.textOrigin(320, 480), { x: 10, y: 415 }, 'the sheet lives with the screen bottom');
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(2), 20, 'fresh face (+0xbe=2 @0x3e1f8) -> 20% sheet');
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(1), 40);
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(0), 60 & 0xff, 'the resting sheet: +0xbe only fades it in (the gate is the mode<=1 flag @0x3c848/0x3c85c)');
  assert.deepEqual([ROP2_TEXTBOX_SHEET.skipLabel.child, ROP2_TEXTBOX_SHEET.skipLabel.dxFromRight, ROP2_TEXTBOX_SHEET.skipLabel.dyFromBottom], [16, -29, -8]);
});
