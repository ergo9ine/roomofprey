// Consolidated unit suite (9 source files): tests/unit/rop3/rop3-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { effectBlendTableValue } from '../../../src/packs/rop2/presentation/render/effects.js';
import * as P2 from '../../../src/packs/rop2/presentation/render/prim565.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createRop3FrameLoopHost } from '../../../src/packs/rop3/adapters/frame-loop.js';
import { createRop3SessionBridgeHost } from '../../../src/packs/rop3/adapters/session-bridge.js';
import { createRop3HostState } from '../../../src/packs/rop3/adapters/state.js';
import { exportRoP3Checkpoint, importRoP3Checkpoint } from '../../../src/packs/rop3/domain/checkpoint.js';
import * as E from '../../../src/packs/rop3/domain/event-effects.js';
import { createMiniGame, KEY, miniFrame, miniKeyPressed, miniKeyReleased, miniTouch, stepMiniGame } from '../../../src/packs/rop3/domain/minigames/index.js';
import * as N from '../../../src/packs/rop3/domain/minigames/native.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3MissionPop, createRoP3PlayClock, decodeItemSave, decodeProfileSave, decodeRunSave, defaultProfileSave, encodeItemSave, encodeProfileSave, encodeRunSave, foldPlaytimeForSaveRoP3, isCollItemRop3, playtimeAdvanceRoP3, playtimeForRankRoP3, playtimePauseRoP3, playtimeStartRoP3, PROFILE_SAVE_BYTES, pushRoP3MissionPop, ROP3_PLAYTIME_CLAMP_MS, ROP3_PLAYTIME_MISSION_MS, RUN_SAVE_BYTES, setMissionSwitchRoP3, stepRoP3MissionPop } from '../../../src/packs/rop3/domain/saves.js';
import { getSwitchMissionRop3, roP3AnalogKeyFromRng, rop3MiniMapIdxS8 } from '../../../src/packs/rop3/domain/state.js';
import { RoP3GameSession, rop3OffscreenStep, rop3RealCharImgIdx as vmRealCharImgIdx } from '../../../src/packs/rop3/application/vm.js';
import * as __imp_2_W from '../../../src/packs/rop3/domain/world.js';
import { rop3BattleStart } from '../../../src/packs/rop3/domain/battle-state.js';
import { createRoP3FaceState, rop3FaceReleaseAll, rop3FaceReleaseAllData, rop3FaceSetCenter, rop3FaceSetWithFace } from '../../../src/packs/rop3/domain/face-state.js';
import { rop3FaceDraw, rop3FaceNameBoxArgs, rop3FacePause, rop3FaceResourceNames, rop3FaceTalkerMotion, rop3NameBoxPlan, rop3RealCharImgIdx } from '../../../src/packs/rop3/presentation/render/faces.js';
import { ROP3_MAINMENU_ROWS } from '../../../src/packs/rop3/presentation/render/main-menu.js';
import { isMovingPaperMot } from '../../../src/packs/rop3/presentation/render/menu.js';
import { describeRoP3MinigameDraw, paintRoP3Minigame } from '../../../src/packs/rop3/presentation/render/minigame.js';
import * as NB from '../../../src/packs/rop3/presentation/render/notebook.js';
import * as P from '../../../src/packs/rop3/presentation/render/prim565.js';
import { containerImages3 } from '../../../src/packs/rop3/presentation/render/room.js';
import { drawSpriteCell3, parseSpriteRecord3 as __imp_1_parseSpriteRecord3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { describeRoP3StartConfirmDraw, rop3ReadDataFloorLabel, rop3TimeToChar } from '../../../src/packs/rop3/presentation/render/start-confirm.js';
import { drawRoP3Page, layoutRoP3Text, rope3CharAdvance, rope3CharExtent, rope3LineCount, rope3TextWidth } from '../../../src/packs/rop3/presentation/render/text.js';
import { ROP3_ENG_WIDTHS, ROP3_TALK_SPEED, rop3Cells, rop3DrawGlyph, rop3DrawWalk, rop3EngWidth, rop3NextLen, rop3NextWord, rop3OpenTextBox, rop3TextBoxDrawPlan, rop3TextBoxKey, rop3TextBoxPages, rop3TextBoxTick, rop3TextBoxWidth, rop3TextOpBox } from '../../../src/packs/rop3/presentation/render/textbox.js';
import * as CATNS from '../../../src/packs/rop3/domain/data/catalogs.js';
import { getMaxFrame3, parseSpriteRecord3 as __imp_0_parseSpriteRecord3 } from '../../../src/packs/rop3/domain/data/sprites.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3HostAdapters, createRoP3RunDriver, paintRoP3Plan } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { changeHsb565 } from '../../../src/platform/primitives/rgb565.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { replayEvtFxCase } from '../../helpers/rop3-evtfx-replay.mjs';
import { replayMapImgCase as __imp_3_replay } from '../../helpers/rop3-mapimg-replay.mjs';
import { replayWorldCase } from '../../helpers/rop3-world-replay.mjs';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs, { existsSync, readFileSync } from 'node:fs';
import path, { dirname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-parity-dialogue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-dialogue", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** Pack-3 (RoP3) dialogue textbox native parity — the EventMgr textbox machine,
 * the HF_* walkers and the glyph pixels, replayed against vectors produced by
 * running the guest's OWN routines under unicorn:
 *   tools/rop-audit/rop3-dialogue-cpu.py -> tests/fixtures/rop3-parity-dialogue/native-vectors.json
 *   guest: .analysis/rop3/native/guest3.arm32
 *
 * Findings fixed (each cited to its instructions):
 *   P1 ASCII is PROPORTIONAL: every span counter and drawer reads
 *      HF_getRealEngWidth @0x62d40 (_iWidthEng @0xa808c for 0x20..0x7d,
 *      WIDTH_ENG 7 otherwise) and advances width+1 (' ' 4, '.' 3). The port
 *      advanced every ASCII byte 7 (wrap, centring and spacing all off).
 *   P2 "'N" (HF_IsSpeedChar @0x62db4) and "#N" (HF_IsLookChar @0x62da4) are
 *      two-byte in-text controls, never drawn: the drawer calls
 *      EventMgr_setTextSpeed(N) @0x669b4 / setTalkerMotion(N) @0x669cc. 465
 *      corpus strings carry them; the port drew "#0" / "'2" as glyphs.
 *   P3 typing speed (+0x8a, EventMgr_setCurLineLength @0x4823c): 0 one glyph
 *      per frame, 1 a word per frame (HF_GetNextWordForPanicR @0x632b4), 2 one
 *      glyph every TALK_SPEED[2]+1 = 5 frames (TALK_SPEED @0xa805c).
 *   P4 the pause char stops the DRAW at the (skip+1)-th '`' (@0x66654) and
 *      freezes typing until an OK releases it (keyPressedInTextBox @0x48c30 ->
 *      PauseText(0)); the box shows drawContinue (@0x47618) meanwhile.
 *   P5 the page is the HF_GetByteLenPrintableForPanicR @0x6350c span; the next-
 *      page arrow (drawDnArrow @0x478b4) lands on EVERY fully typed page — the
 *      last one included; the port only drew it while more pages remained.
 *   P6 base text colour HF_SetColor(0xc7c1b8) @0x47530 (the port drew #ffffff).
 *   P7 the glyph cells: ASCII drops one row (the 8-wide arm), and the Hangul
 *      vowel-row table G4 is the int32 table each drawer indexes at
 *      0xa00c0/0xa0110/0xa0160 — the port's 0xa0154 read mis-composed 61
 *      syllables (룸 붙 흙 ...); see tests/rop3-font-atlas.test.js.
 *   P8 mode-2 box Y = CY - (((n-1)*5 + n*HEIGHT_HAN) >> 1) with n from
 *      EventMgr_getSelectBarLine @0x41c34 (HF_GetLineCount at lcdW-0x1d)
 *      (@0x48958-0x489b4); mode-8 box Y = showY+showH - 16*lines - 0x13
 *      (@0x48a1c-0x48a54). The port dropped the n*11 term / used 5 per line.
 *   P9 the touch-phone SKIP art (GUI child 0x1b at (0, lcdH-h), anchor 9,
 *      @0x476b8-0x4770c) is part of every flag box.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-dialogue', 'native-vectors.json'), 'utf8'));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const font = fs.existsSync(GLYPHS) ? createBitmapFont(JSON.parse(fs.readFileSync(GLYPHS, 'utf8'))) : null;
const word = (a) => BIN.readUInt32LE(a);
const dataByte = (va) => BIN[va - 0x1000]; // RW segment: file offset = VA - 0x1000

function pixHash(glyphs) {
  const set = new Set();
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w = 1, h = 1) {
      const c = this.fillStyle.slice(1);
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) set.add(`${x + dx},${y + dy},${c}`);
    },
  };
  for (const g of glyphs) rop3DrawGlyph(ctx, font, g.char, g.x, g.y, g.color);
  const px = [...set].map((s) => s.split(',')).map(([x, y, c]) => [+x, +y, c])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
  return crypto.createHash('sha1').update(px.map((p) => `${p[0]},${p[1]},${p[2]}`).join(';')).digest('hex');
}

/** Port replay of one machine run under the generator's key policy. */
function runPort(text, op, operands, policy, frames = 400) {
  const o = rop3TextOpBox(op, operands, { lcdH: 400 });
  const tb = rop3OpenTextBox({ raw: text, op, mode: o.mode, width: rop3TextBoxWidth({ mode: o.mode, op }, 240), maxLines: o.maxLines, hold: o.hold });
  const trace = [];
  let pf = 0;
  let last = -1;
  for (let f = 0; f < frames; f += 1) {
    if (rop3TextBoxTick(tb).close) { trace.push(['closed', f]); break; }
    const plan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, show: { x: 0, y: 0, w: 240, h: 400 } });
    pf = tb.pageStart === last ? pf + 1 : 1;
    last = tb.pageStart;
    const chrome = [];
    if (plan.sheet) chrome.push(['blend', 0, plan.boxY, 240, 400 - plan.boxY, 3, 0x4b4a4a]);
    if (plan.skip) chrome.push(['gbm', plan.skip.child, plan.skip.x, 400 - 18, plan.skip.anchor]); // child 0x1b is 42x18
    if (plan.marker) chrome.push([plan.marker.kind, plan.marker.x, plan.marker.y]);
    const row = [f, tb.cursor, tb.pageStart, tb.pageLen, tb.pauseState, (tb.speed << 24) >> 24, tb.motion ?? 0, tb.dwell, pixHash(plan.glyphs).slice(0, 12), chrome];
    const typed = tb.cursor >= tb.pageLen;
    const press = policy === 'wait' ? (tb.pauseState === 1 || typed) : (pf === 2 || tb.pauseState === 1 || typed);
    if (press) {
      row.push('key');
      if (rop3TextBoxKey(tb) === 'close') { trace.push(row); trace.push(['closed', f + 1]); break; }
    }
    trace.push(row);
  }
  return trace;
}

test('guest words behind the fixes (P1..P9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256, 'vectors come from this very guest');
  const pins = [
    [0x62d48, 0xe352005d, 'HF_getRealEngWidth: cmp r2,#0x5d (table 0x20..0x7d)'],
    [0x62da4, 0xe3500023, "HF_IsLookChar: cmp r0,#0x23 '#'"],
    [0x62db4, 0xe3500027, "HF_IsSpeedChar: cmp r0,#0x27 '"],
    [0x62d94, 0xe3500060, 'HF_IsPauseChar: cmp r0,#0x60'],
    [0x669b4, 0xebff6b97, 'drawer -> EventMgr_setTextSpeed'],
    [0x669cc, 0xebff6b86, 'drawer -> EventMgr_setTalkerMotion'],
    [0x4830c, 0xeb006c4a, 'setCurLineLength speed 0 -> HF_GetNextLenForPanicR (one glyph)'],
    [0x48330, 0xeb006bdf, 'setCurLineLength speed 1 -> HF_GetNextWordForPanicR'],
    [0x47530, 0xe59f046c, 'drawTextFrame: ldr r0,=0xc7c1b8 (base colour)'],
    [0x479a4, 0x00c7c1b8, 'the base colour literal'],
    [0x478b4, 0xebffea52, 'flag box fully typed -> drawDnArrow (no more-pages gate)'],
    [0x47618, 0xebffea9d, 'paused & typing -> drawContinue'],
    [0x489a4, 0xe16202a1, 'mode 2: smultb r2,r1,r2 (n * HEIGHT_HAN)'],
    [0x41c50, 0xe246201d, 'getSelectBarLine: lcdW - 0x1d'],
    [0x476d4, 0xe3a0101b, 'touch SKIP art: GUI child 0x1b'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  assert.deepEqual(Array.from({ length: 94 }, (_, k) => dataByte(0xa808c + k)), [...ROP3_ENG_WIDTHS], '_iWidthEng @0xa808c');
  assert.deepEqual(V.iWidthEng.slice(0, 94), [...ROP3_ENG_WIDTHS]);
  assert.deepEqual(Array.from({ length: 3 }, (_, k) => dataByte(0xa805c + k)), [...ROP3_TALK_SPEED].slice(0, 3), 'TALK_SPEED @0xa805c = 1,1,4');
});

test('P1: proportional ASCII metrics reach the shared text layout too', () => {
  assert.equal(rop3EngWidth(' '), 3);
  assert.equal(rope3CharAdvance(' '), 4);
  assert.equal(rope3CharAdvance('.'), 3);
  assert.equal(rope3CharExtent('?'), 6);
  assert.equal(rope3CharAdvance('~'), 8, '0x7e is outside the table: WIDTH_ENG 7 (+1)');
  assert.equal(rope3CharAdvance('가'), 11);
  assert.equal(layoutRoP3Text('가 나.', { width: 220 }).pages[0].lines[0].width, 11 + 4 + 11 + 3);
});

test('P1/P5: every corpus string pages exactly as HF_GetByteLenPrintableForPanicR (wrap 220x3 and 200x5)', () => {
  let n = 0;
  for (const row of V.corpus) {
    assert.deepEqual(rop3TextBoxPages(row.text, 220, 3), row.spans220x3, `220x3 ${JSON.stringify(row.text)}`);
    assert.deepEqual(rop3TextBoxPages(row.text, 200, 5), row.spans200x5, `200x5 ${JSON.stringify(row.text)}`);
    n += 1;
  }
  assert.ok(n > 9000, `${n} strings`);
});

// Two debug strings draw bytes the native drawer turns into GARBAGE glyph cells
// (a non-KS syllable 쫒 = CP949 a6 69, and a speed control that swallows a
// lead byte so the trail is drawn as a lead): the served atlas carries only the
// 2350 KS cells, so those two pages cannot match pixel for pixel.
const GARBAGE_GLYPH_STRINGS = new Set(['이사람들 빨리 쫒아내요!', "깜빡 잠이 들었'S'하'보넨fddg'네'seld요"]);

test('P1/P2/P6/P7: every corpus page draws the SAME pixels as HF_DrawTextAnchorH2ForPanicR (mode-0 pen)', (t) => {
  if (!font) return t.skip('public/assets3/font-glyphs.json not staged');
  let pages = 0;
  const bad = [];
  for (const row of V.corpus) {
    const cells = rop3Cells(row.text);
    let pos = 0;
    row.spans220x3.forEach((ln, k) => {
      const walk = rop3DrawWalk(cells, { start: pos, end: pos + ln, width: 220, x: 10, y: 330, pauseSkip: 0x7f });
      if (pixHash(walk.glyphs) !== row.pix220[k] && !GARBAGE_GLYPH_STRINGS.has(row.text)) bad.push(`${JSON.stringify(row.text)} p${k}`);
      pos += ln;
      pages += 1;
    });
  }
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length}/${pages} pages differ`);
});

test('P2..P5/P8/P9: the textbox machine replays the emulated tickMovie/drawText/keyPressedInTextBox frame traces', (t) => {
  if (!font) return t.skip('public/assets3/font-glyphs.json not staged');
  const bad = [];
  for (const m of V.machine) {
    const text = V.corpus[m.i].text;
    if (GARBAGE_GLYPH_STRINGS.has(text)) continue;
    const tr = runPort(text, m.op, m.operands, m.policy);
    const h = crypto.createHash('sha1').update(JSON.stringify(tr)).digest('hex');
    if (h !== m.sha1) {
      let detail = '';
      if (m.trace) {
        let k = 0;
        while (k < Math.min(tr.length, m.trace.length) && JSON.stringify(tr[k]) === JSON.stringify(m.trace[k])) k += 1;
        detail = ` frame ${k}: port ${JSON.stringify(tr[k])} native ${JSON.stringify(m.trace[k])}`;
      }
      bad.push(`op${m.op}/${m.policy} ${JSON.stringify(text)}${detail}`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${V.machine.length} runs differ`);
  assert.ok(V.machine.length > 2000);
});

test('P3: speed 2 types one glyph every 5 frames; speed 1 a word per frame', () => {
  const cells = rop3Cells("가나 다라.");
  assert.equal(rop3NextLen(cells, 0, 0), 2);
  assert.equal(rop3NextWord(cells, 0, 0), 5, 'the word runs to (and includes) the space delimiter');
  const tb = rop3OpenTextBox({ raw: "'2가나다라마", op: 56, width: 220 });
  const seen = [];
  for (let f = 0; f < 12; f += 1) { rop3TextBoxTick(tb); seen.push(tb.cursor); }
  assert.deepEqual(seen, [4, 4, 4, 4, 4, 6, 6, 6, 6, 6, 8, 8], 'the first glyph lands before the draw meets the control; then 1 per 5 frames');
});

test('P4: a pause freezes typing until one OK releases it', () => {
  const tb = rop3OpenTextBox({ raw: '가나`다라', op: 56, width: 220 });
  for (let f = 0; f < 6; f += 1) rop3TextBoxTick(tb);
  assert.equal(tb.pauseState, 1);
  const frozen = tb.cursor;
  rop3TextBoxTick(tb);
  assert.equal(tb.cursor, frozen, 'tickTextBox skips setCurLineLength while _iPauseState == 1 (@0x483b0)');
  assert.equal(rop3TextBoxKey(tb), 'unpause');
  rop3TextBoxTick(tb);
  assert.ok(tb.cursor > frozen);
});

test('P10 drawContinue @0x42094: steady 0x12 at (x,y) + 0x11 at (x+3,y) while MainFrame%10 <= 4', async () => {
  if (BIN) {
    for (const [a, w, why] of [
      [0x420a4, 0xeb010b53, 'bl MainFrame_Get'], [0x420d0, 0xe3530004, 'cmp r3,#4'],
      [0x420d4, 0xda000023, 'ble 0x42168'], [0x420e8, 0xe3a01012, 'mov r1,#0x12 (steady)'],
      [0x4214c, 0xe1a01006, 'mov r1,r6 (x)'], [0x42170, 0xe3a01011, 'mov r1,#0x11 (blink)'],
      [0x421dc, 0xe2861003, 'add r1,r6,#3 (x+3)'], [0x421f0, 0xeaffffba, 'b 0x420e0 (into the 0x12 draw)'],
      [0x4215c, 0xebffee38, 'bl DM_DrawEffect (0x12)'], [0x421ec, 0xebffee14, 'bl DM_DrawEffect (0x11)'],
    ]) assert.equal(word(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  }
  const log = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {}, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage(img, x, y) { log.push({ src: img?.__src, x, y }); },
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; } };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
  const raw = maps.scenes[0].strings.entries.find((e) => e.id === 31).text;
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: raw, mode: 0, opcode: 37, battleFace: false };
  let view = null;
  for (let i = 0; i < 600; i += 1) {
    view = boot.paintDialogue(raw, { mode: 0, frameNo: 0 });
    if (view.marker?.kind === 'continue') break;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(view.marker?.kind, 'continue', 'the paused box shows drawContinue');
  assert.equal(view.revealed, 10);
  assert.deepEqual([view.marker.x, view.marker.y], [221, 375]);
  const rec = boot.pack3.manifest.recordByName.get('i/MGR_GUI');
  const guiSrc = (rec.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id).src);
  // A LIVE box (S09-13) reads the MainFrame/evtClock counter, which
  // renderRoom steps once per frame; frameNo is only the observation override.
  for (const f of [0, 1, 2, 3, 4]) {
    if (f > 0) await boot.renderRoom({ animate: true });
    log.length = 0;
    const v = boot.paintDialogue(raw, { mode: 0, frameNo: f });
    assert.deepEqual(log.filter((b) => b.y === 375).map((b) => [guiSrc.indexOf(b.src), b.x]), [[17, 224], [18, 221]], `frame ${f}: 0x11 at x+3 then 0x12`);
    assert.deepEqual([v.marker.visible, v.marker.cells], [true, 2], `frame ${f} marker`);
  }
  for (const f of [5, 6, 7, 8, 9]) {
    await boot.renderRoom({ animate: true });
    log.length = 0;
    const v = boot.paintDialogue(raw, { mode: 0, frameNo: f });
    assert.deepEqual(log.filter((b) => b.y === 375).map((b) => [guiSrc.indexOf(b.src), b.x]), [[18, 221]], `frame ${f}: 0x12 alone`);
    assert.deepEqual([v.marker.visible, v.marker.cells], [true, 1], `frame ${f} marker`);
  }
  log.length = 0;
  // Observation paints (not the live wait) still take the explicit frameNo.
  const vn = boot.paintDialogue(`${raw}.`, { mode: 0, opcode: 56, frameNo: null });
  assert.deepEqual(log.filter((b) => b.y === 375), []);
  assert.deepEqual([vn.marker.visible, vn.marker.cells], [false, 0], 'a missing frame counter fails closed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-faces.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-faces", async () => {
      const parseSpriteRecord3 = __imp_0_parseSpriteRecord3;
// [rop3-parity-faces] The op49/op50 dialogue face machine + the name box,
// replayed against the Unicorn run of guest3.arm32
// (tools/rop-audit/rop3-faces-cpu.py): EventMgr_setTextBoxWithFace @0x43c04,
// setTextBoxCenterFace @0x43b74, releaseFaceAll @0x43618,
// releaseAllFaceData @0x436e0, setTalkerMotion @0x417ec, PauseText @0x41a78,
// drawNormalFace @0x48494 (+ setBright @0x483e8) and drawNameBox @0x46f88,
// over EVERY face-bearing script chunk of public/assets3/maps.json.


const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = resolve(ROOT, 'tests/fixtures/rop3-parity-faces/native-vectors.json');
const SPRITES = resolve(ROOT, 'public/assets3/sprites.json');
const skip = !existsSync(FIX) || !existsSync(SPRITES);

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const u8 = (v) => v & 0xff;
const LCD_W = 240;
const LCD_H = 400;

function loadMaxFrame() {
  const sp = JSON.parse(readFileSync(SPRITES, 'utf8'));
  const recs = {};
  for (let f = 0; f < 12; f += 1) {
    const name = rop3FaceResourceNames(f).sprite; // EventMgr_loadFace @0x43aac: 09/10 keep their own SPR
    const e = sp.sprites.find((x) => x.name === name && typeof x.payloadHex === 'string');
    recs[f] = parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), e.name);
  }
  return (face, action) => getMaxFrame3(recs[face], action, 0);
}

/** One chunk through the port, in the harness's frame protocol. */
function replay(seq, texts, names, maxFrame) {
  const st = createRoP3FaceState();
  rop3FaceReleaseAll(st);
  const pdir = { last: -1, side: 0 };
  let mf = seq.start;
  const runs = [];
  const nameText = (src) => (src.kind === 'char' ? names[`char:${src.id}`] : names[`text:${src.bank}:${src.index}`]);
  for (const [op, ...operands] of seq.ops) {
    const slotsOf = (bd) => [...st.slots.slice(0, 7), ...st.slots.slice(9, 16), st.d8, st.be, bd];
    if (op === 51) {
      rop3FaceReleaseAllData(st);
      // bytes 6..8 of a released slot are uninitialised stack natively (@0x43704-0x43714): unread
      runs.push([op, operands, -1, [[...st.slots.slice(0, 6), ...st.slots.slice(9, 15)]]]);
      continue;
    }
    const ti = (runs.length + seq.n) % texts.length;
    // EventMgr_initTextBox @0x48b8c: +0xd8 = 0, +0xbd = 0xff
    st.d8 = 0;
    let bd = 0xff;
    let textOp = op;
    if (op === 49 || op === 50) {
      bd = u8(operands[0]);
      const args = { face: rop3RealCharImgIdx(operands[0]), raw: s8(operands[0]), motion: s8(operands[1]), cx: LCD_W >> 1 };
      if (op === 49) rop3FaceSetWithFace(st, args); else rop3FaceSetCenter(st, args);
    } else {
      bd = u8(op === 52 ? operands[1] : operands[0]);
      const sid = s8(bd);
      if (pdir.last === -1) { pdir.side = 1; pdir.last = sid; } else if (pdir.last !== sid) { pdir.side = pdir.side - 1 !== 0 ? 1 : 0; pdir.last = sid; }
    }
    const tb = rop3OpenTextBox({ raw: texts[ti], op: textOp, mode: 0, maxLines: 3, width: rop3TextBoxWidth({ mode: 0, op: textOp, textAuto: false, battleFace: false }, LCD_W) });
    const frames = [];
    let afterFull = 0;
    for (let f = 0; f < 80; f += 1) {
      const frame = mf;
      mf += 1; // the harness spends the frame whose tickMovie finds the box closed
      if (tb.closed) break;
      const rec = [];
      const r = rop3TextBoxTick(tb, {
        beforeDraw: (t) => {
          if ((op === 49 || op === 50) && bd !== 0xff) {
            for (const c of rop3FaceDraw(st, {
              frame, cy: LCD_H >> 1, speaker: bd, typing: t.cursor < t.pageLen, paused: t.pauseState === 1,
              speed: t.speed, speedCount: t.speedCount, talkSpeed2: ROP3_TALK_SPEED[2], maxFrame,
            })) {
              if (c.kind === 'bright') rec.push(['bright', c.face, c.level]);
              else rec.push(['sp', c.face, c.action, c.cell, c.x, c.y, c.flags, c.ret]);
            }
          }
        },
      });
      // drawTextFrame (after the walk's setTalkerMotion / PauseText): the name box
      for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v);
      if (r.pauseHit) rop3FacePause(st, true);
      const nb = rop3FaceNameBoxArgs(st, { op, speaker: bd, pdirSide: pdir.side });
      if (nb) {
        const plan = rop3NameBoxPlan({ ...nb, boxY: LCD_H - 0x4b, lcdW: LCD_W, artW: 77, artH: 22, heroChar: 0 });
        rec.push(['nbEff', plan.art.x, plan.art.y, 16, plan.art.mode, 0, 5, 9]);
        const t = plan.text;
        rec.push(['nbText', t.x, t.y, nameText(t.source), t.outline, t.anchor, t.source.flag, t.color]);
      }
      const row = [frame, tb.cursor, tb.pageLen, tb.pauseState, rec, slotsOf(bd), [...st.bright], 0];
      let press = false;
      if (tb.pauseState === 1) press = true;
      else if (tb.cursor >= tb.pageLen) { afterFull += 1; press = afterFull >= 4; }
      if (press) {
        const k = rop3TextBoxKey(tb);
        if (k === 'unpause') rop3FacePause(st, false);
        row[7] = 1;
      }
      frames.push(row);
    }
    runs.push([op, operands, ti, frames]);
  }
  return runs;
}

test('rop3 faces: getRealCharImgIdx @0x41590 (>200 +0x38, >100 -100, >50 -50, s8 % 12)', () => {
  const native = (c) => { c &= 0xff; if (c > 200) c = (c + 0x38) & 0xff; else if (c > 100) c -= 100; else if (c > 50) c -= 50; return s8(c) % 12; };
  for (let c = 0; c < 256; c += 1) {
    assert.equal(rop3RealCharImgIdx(c), native(c), `char ${c}`);
    assert.equal(vmRealCharImgIdx(c), native(c), `vm-rop3 char ${c}`);
  }
  assert.equal(rop3RealCharImgIdx(101), 1);
  assert.equal(rop3RealCharImgIdx(203), 3);
  assert.equal(rop3RealCharImgIdx(55), 5);
});

test('rop3 faces: every face chunk replays the native face/name-box frames', { skip }, () => {
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const maxFrame = loadMaxFrame();
  let frames = 0;
  nv.seqs.forEach((seq, n) => {
    const runs = replay({ ...seq, n }, nv.texts, nv.names, maxFrame);
    if (seq.runs) {
      // structural diff first (readable failure) on the full-trace subset
      seq.runs.forEach((nr, k) => {
        const jr = runs[k];
        assert.equal(jr[0], nr[0]);
        if (nr[0] === 51) { assert.deepEqual(jr[3][0], nr[3][0], `seq ${n} op51 slots`); return; }
        assert.equal(jr[3].length, nr[3].length, `seq ${n} run ${k} frame count`);
        nr[3].forEach((row, i) => {
          const j = jr[3][i];
          assert.deepEqual(j.slice(0, 4), row.slice(0, 4), `seq ${n} run ${k} frame ${i} textbox`);
          assert.deepEqual(j[4], row[4], `seq ${n} run ${k} frame ${i} draws`);
          assert.deepEqual(j[5], row[5], `seq ${n} run ${k} frame ${i} slots`);
          assert.deepEqual(j[6], row[6], `seq ${n} run ${k} frame ${i} bright cache`);
          assert.equal(j[7], row[7], `seq ${n} run ${k} frame ${i} key`);
        });
      });
    }
    const sha = createHash('sha1').update(JSON.stringify(runs)).digest('hex');
    assert.equal(sha, seq.sha1, `seq ${n} (scene ${seq.scene} chunk ${seq.chunk}) trace sha1`);
    for (const r of runs) frames += r[3].length;
  });
  assert.ok(nv.seqs.length >= 700 && frames > 50000, `${nv.seqs.length} chunks / ${frames} frames`);
});

test('rop3 faces: the name box sources resolve to the native strings (catalogs.json / t/T_GAME)', { skip }, async () => {
  const { loadRoP3Catalogs, getCharName } = await import("../../../src/packs/rop3/domain/data/catalogs.js");
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const cat = loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
  const banks = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/content.json'), 'utf8')).textBanks; // the host's t/T_GAME (rop3.pack3.contentJson)
  let n = 0;
  for (const [k, v] of Object.entries(nv.names)) {
    const [kind, a, b] = k.split(':');
    if (kind === 'char') {
      if (Number(a) >= 12) continue; // d/DI_00 has 12 rows (ids the corpus names: 0..11; 0x33..0x3d / >0x63 go to t/T_GAME)
      assert.equal(getCharName(cat, Number(a)), v, k);
    } else {
      if (Number(b) >= 14) continue; // t/T_GAME has 14 entries (drawNameBox reaches 0, 3..12)
      assert.equal(banks['t/T_GAME']?.entries?.[Number(b)], v, k);
    }
    n += 1;
  }
  assert.ok(n > 10);
  // the drawer per id (EventMgr_drawNameBox @0x47200-0x473fc)
  const src = (id) => rop3NameBoxPlan({ id, side: 0, boxY: 325, lcdW: 240, artW: 77, artH: 22, heroChar: 0 }).text.source;
  assert.deepEqual(src(0xca), { kind: 'char', id: 8, drawer: 'item', flag: 1 });
  assert.deepEqual(src(0x35), { kind: 'text', bank: 3, index: 6, drawer: 'hf', flag: -1 });
  assert.deepEqual(src(0x3d), { kind: 'text', bank: 3, index: 12, drawer: 'hf', flag: -1 });
  assert.deepEqual(src(101), { kind: 'text', bank: 3, index: 0, drawer: 'item', flag: 0 });
});

test('rop3 battle: every op44/45/46/47/87/88 window replays drawBattleFace / drawBattleText / drawBattleGra / drawBattleSelect', { skip: !existsSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/battle-vectors.json')) }, async () => {
  const BV = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/battle-vectors.json'), 'utf8'));
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const BT = await import("../../../src/packs/rop3/presentation/render/battle.js");
  const BS = await import("../../../src/packs/rop3/domain/battle-state.js");
  const maxFrame = loadMaxFrame();
  const [sx, sy, sw, sh] = BV.source.show;
  const nameText = (src) => (src.kind === 'char' ? nv.names[`char:${src.id}`] : nv.names[`text:${src.bank}:${src.index}`]);
  const CX = LCD_W >> 1;
  const CY = LCD_H >> 1;
  const gbm = [{ w: 74, h: 83 }, { w: 23, h: 65 }];
  let boxes = 0;
  BV.wins.forEach((w, n) => {
    const st = createRoP3FaceState();
    const bt = BS.rop3BattleState(st);
    let mf = w.start;
    let id = -1;
    let mode = 0;
    const runs = [];
    const eRow = () => [bt.e74, bt.e75, bt.e76, bt.e77, bt.e78, bt.e79, bt.e7a, bt.e7b, bt.e7c].map(s8);
    let tb = null;
    let lastPause = 0;
    const frame = (rows) => {
      const fno = mf;
      mf += 1;
      const rec = [];
      const env = {
        frame: fno, cx: CX, cy: CY, lcdW: LCD_W, lcdH: LCD_H, show: { y: sy, h: sh }, gbm, maxFrame, heroChar: 0,
      };
      const draw = (t) => {
        if (bt.e74) {
          const y = mode === 9 ? CY - 0x5d : LCD_H - 0x4b;
          rec.push(...BT.rop3BattleFace(st, {
            ...env, y, talking: id >= 0, typing: t ? t.cursor < t.pageLen : false, paused: t ? t.pauseState === 1 : false,
            cursor: t ? t.cursor : 0, start: t ? t.pageStart : 0, width: t ? t.width : 0,
          }));
        }
        if (bt.e75) rec.push(...BT.rop3BattleSelectDraw(st, env));
      };
      let r = null;
      if (tb && !tb.closed) r = rop3TextBoxTick(tb, { beforeDraw: draw });
      else draw(null);
      for (const v of r?.looks ?? []) rop3FaceTalkerMotion(st, v);
      for (const x of rec) if (x[0] === 'nbText') x[3] = nameText(x[3]);
      const row = [fno, tb ? tb.cursor : 0, tb ? tb.pageLen : 0, tb ? tb.pauseState : lastPause, rec, eRow(), [...st.slots], st.d8, mode, id, [...st.cell], st.loaded.map((v) => (v ? 1 : 0))];
      rows.push(row);
      return row;
    };
    w.ops.forEach((o, k) => {
      const [op, ...operands] = o;
      if (op === 47) { BS.rop3BattleStart(st); runs.push([47, [], -1, [eRow()]]); return; }
      if (op === 46) { BS.rop3BattleEnd(st); runs.push([46, [], -1, [eRow()]]); return; }
      const rows = [];
      if (op === 44 || op === 45) {
        const ti = (n + k) % BV.texts.length;
        const s = operands.map(s8);
        const set = op === 45
          ? BS.rop3BattleSolo(st, { a: s[0], b: s[1], c: s[2], d: s[3], e: s[4], cx: CX })
          : BS.rop3BattleTwo(st, { a: s[0], b: s[1], c: s[2], d: s[3], e: s[4], f: s[5], g: s[6], cx: CX });
        mode = set.mode;
        id = u8(operands[op === 45 ? 5 : 7]);
        tb = rop3OpenTextBox({ raw: BV.texts[ti], op, mode, maxLines: set.lines, width: rop3TextBoxWidth({ mode, op, textAuto: false, battleFace: set.narrow }, LCD_W) });
        let after = 0;
        for (let f = 0; f < 80; f += 1) {
          const row = frame(rows);
          let press = false;
          if (tb.pauseState === 1) press = true;
          else if (tb.cursor >= tb.pageLen) { after += 1; press = after >= 4; }
          if (press) { const kk = rop3TextBoxKey(tb); if (kk === 'close') id = -1; row.push(1); }
          if (id < 0) { lastPause = tb.pauseState; tb = null; break; } // initBattleTextBox @0x48b10 zeroes +0x90/+0x94/+0x98 (_iPauseState persists)
        }
        boxes += 1;
        runs.push([op, operands, ti, rows]);
      } else {
        BS.rop3BattleSelectOpen(st, { cx: CX });
        for (let f = 0; f < 5; f += 1) frame(rows);
        bt.e75 = 0;
        runs.push([op, operands, -1, rows]);
      }
    });
    // ce (+0xce, slot B byte 6) is op51-style stack garbage after a solo box's releaseAllFaceData: masked
    const mask = (rs) => rs.map(([op, ops, ti, rows]) => [op, ops, ti, rows.map((r) => (r.length >= 12 ? r.map((v, i) => (i === 6 ? v.map((b, j) => (j === 15 ? 0 : b)) : v)) : r))]);
    if (w.runs) {
      const J = mask(runs);
      mask(w.runs).forEach((nr, k) => {
        assert.equal(J[k][0], nr[0]);
        nr[3].forEach((row, i) => {
          const j = J[k][3][i];
          assert.ok(j, `win ${n} run ${k} frame ${i} missing`);
          if (row.length < 12) { assert.deepEqual(j, row, `win ${n} run ${k} e`); return; }
          for (let c = 0; c < row.length; c += 1) assert.deepEqual(j[c], row[c], `win ${n} run ${k} (op ${nr[0]}) frame ${i} col ${c}`);
          assert.equal(j.length, row.length, `win ${n} run ${k} frame ${i} key`);
        });
        assert.equal(J[k][3].length, nr[3].length, `win ${n} run ${k} frame count`);
      });
    }
    assert.equal(createHash('sha1').update(JSON.stringify(mask(runs))).digest('hex'), w.sha1, `win ${n} (scene ${w.scene}) trace sha1`);
    void sx; void sw;
  });
  assert.ok(boxes >= 143);
});

test('rop3 faces: the idle-animation frame counter under the real event loop (MainFrame_Process + tickEvent + Render, OK between frames)', { skip: !existsSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/faceloop-vectors.json')) }, async () => {
  const LV = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/faceloop-vectors.json'), 'utf8'));
  const { createRoP3EvtClock, rop3EvtClockStep, rop3EvtClockInitTextBox } = await import("../../../src/packs/rop3/presentation/render/faces.js");
  const maxFrame = loadMaxFrame();
  let frames = 0;
  for (const c of LV.cases) {
    // the port's schedule (boot.js tickDialogueReveal / completeDialogueReveal)
    const st = createRoP3FaceState();
    rop3FaceReleaseAll(st);
    const clock = createRoP3EvtClock();
    clock.n = c.start;
    const rows = [];
    let k = 0;
    let tb = null;
    let fresh = false;
    let after = 0;
    let bd = 0xff;
    for (let guard = 0; guard < 400; guard += 1) {
      const n = rop3EvtClockStep(clock);
      if (!tb || tb.closed) { // the interpreter sets the next box after tickMovie
        if (k >= c.script.length) break;
        const [op, a, m, textId] = c.script[k]; k += 1; void textId;
        bd = a & 0xff;
        const args = { face: rop3RealCharImgIdx(a), raw: s8(a), motion: s8(m), cx: LCD_W >> 1 };
        if (op === 49) rop3FaceSetWithFace(st, args); else rop3FaceSetCenter(st, args);
        tb = rop3OpenTextBox({ raw: LV.texts[c.text], op, mode: 0, maxLines: 3, width: rop3TextBoxWidth({ mode: 0, op }, LCD_W) });
        tb.opcode = op;
        fresh = true;
      }
      const rec = [];
      const draw = (t, typingLen) => {
        for (const x of rop3FaceDraw(st, {
          frame: n, cy: LCD_H >> 1, speaker: bd, typing: t.cursor < typingLen, paused: t.pauseState === 1,
          speed: t.speed, speedCount: t.speedCount, talkSpeed2: ROP3_TALK_SPEED[2], maxFrame,
        })) if (x.kind === 'sprite') rec.push(['sp', x.face, x.action, x.cell, x.x, x.y, x.flags, x.ret]);
      };
      let cur;
      let pl;
      if (fresh) {
        fresh = false;
        draw({ cursor: 0, pauseState: tb.pauseState, speed: tb.speed, speedCount: tb.speedCount }, clock.stalePageLen);
        cur = 0; pl = clock.stalePageLen;
      } else {
        const r = rop3TextBoxTick(tb, { beforeDraw: (t) => draw(t, t.pageLen) });
        for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v);
        if (r.pauseHit) rop3FacePause(st, true);
        cur = tb.cursor; pl = tb.pageLen;
      }
      const row = [n, cur, pl, tb.pauseState, rec, [...st.slots.slice(0, 7), ...st.slots.slice(9, 16)], tb.opcode];
      let press = tb.pauseState === 1;
      if (!press && cur >= pl && pl > 0) { after += 1; press = after >= 3; }
      if (press) {
        after = 0;
        const kk = rop3TextBoxKey(tb);
        if (kk === 'unpause') rop3FacePause(st, false);
        if (kk === 'close') rop3EvtClockInitTextBox(clock, tb.pageLen);
        row.push(1);
      }
      rows.push(row);
    }
    const nat = c.rows.map((r) => r.map((v, i) => (i === 4 ? v.filter((x) => x[0] === 'sp') : v)));
    assert.equal(rows.length, nat.length, `case start ${c.start} text ${c.text}: frame count`);
    nat.forEach((r, i) => assert.deepEqual(rows[i], r, `case start ${c.start} text ${c.text} frame ${i}`));
    frames += rows.length;
  }
  assert.ok(frames > 500);
});

/** [P3-C21 refuted] Guard: the VM-opened battle select paints its faces at the
 *  NATIVE absolute anchor (native d8 = CX + the VM's CX-relative d8), i.e. the
 *  VM's cx:0 convention + boot.paintFaces' lcdW>>1 add must stay ONE-SIDED.
 *  A "fix" that also passes CX at the VM sites would double the anchor and this
 *  test fails loudly. */
function battleStubRenderer() {
  const log = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage(img, x, y) { log.push({ src: img?.__src, x, y }); },
  };
  return { log, renderer: { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } } };
}

test('the VM-opened battle select paints its faces at the NATIVE absolute anchor (no double CX)', async () => {
  const sprites = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const ch01 = sprites.sprites.find((e) => e.name === 's/SPR_CH_01' && typeof e.payloadHex === 'string');
  assert.ok(ch01, 's/SPR_CH_01 staged');
  const rec = parseSpriteRecord3(Uint8Array.from(ch01.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_CH_01');
  for (const e76 of [9, 10]) {
    const { log, renderer } = battleStubRenderer();
    const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
    const s = boot.session;
    s.loadMap(2);
    rop3BattleStart(s.faces3);
    const bt = s.faces3.bt;
    bt.e76 = bt.mode = e76;
    s.faces3.slots[0] = 1; s.faces3.slots[1] = 0; s.faces3.slots[9] = -1;
    s.faces3.loaded[1] = true;
    s._executeSelect(87, [0, 11, 12, 13, 7], { id: 99 });
    let drawn = 0;
    for (let i = 0; i < 50 && drawn === 0; i += 1) {
      s.faces3.cell[1] = 0;
      log.length = 0;
      const audit = boot.paintBattleFrame({});
      drawn = audit?.drawn ?? 0;
      if (drawn === 0) await new Promise((r) => setTimeout(r, 5));
    }
    assert.ok(drawn > 0, `e76 ${e76}: the face art staged and painted`);
    const recCh = boot.pack3.manifest.recordByName.get('i/MGR_CH_01');
    const chSrc = new Set((recCh.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id).src));
    const blits = log.filter((b) => chSrc.has(b.src)).map((b) => [b.x, b.y]);
    const expected = drawSpriteCell3(rec, containerImages3((recCh.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id))), {
      action: 0, dir: 0, cell: 0, x: 120 + s.faces3.d8, y: 200, firstFrame: false,
    }).parts.map((p) => [p.left, p.top]);
    assert.deepEqual(blits, expected, `e76 ${e76}: face blits equal the CX-relative + CX anchor`);
    assert.equal(blits[0][0], e76 === 9 ? 140 : 95, `e76 ${e76}: first part x (140 for CX, 95 for CX+DX[1])`);
    assert.equal(blits[0][1], 115, `e76 ${e76}: first part y`);
    s.wait = null; s.select = null;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-lifecycle", async () => {
/** Pack-3 native parity — save/load lifecycle, run starts, clocks and the
 *  main-menu hand-off (audit 2026-10-01, `[rop3-parity-lifecycle]`).
 *
 * Every behaviour is pinned to the ARM words of
 * `.analysis/rop3/native/guest3.arm32` first, then exercised on the port:
 *  1. GameData_loadDataType @0x4e920: modes 0/3 wipe kg_h (initKGameData) and
 *     write the fresh trio; mode 1 with no save falls back to mode 0; mode 2
 *     re-inits dg_u (map 0) and writes it_e + dg_u only.
 *  2. Start-menu chain: Restart -> RestartQ -> mode 2; GameInit -> mode 3.
 *  3. GameData_saveKGameData: PlaytimeForRank clamp stored AND folded back;
 *     clearCnt==1 copies the clamped PLAYTIME (not GameFrame+0x50) into the
 *     rank slot.
 *  4. GameFrame_PlaytimePause: fold-on-pause, mission 9 above 8 h.
 *  5. EventMgr_tickEvent: an op28 script tail reaches LoadFrame lw5 (main
 *     menu) on the `_mapToLoad < 0` arm too; QuitGame 예 is lw5 as well.
 *  6. dg_u timers store the REMAINING time (getTimerLimit = limit - elapsed);
 *     loadTimer re-arms paused, loadRTimer needs +0x49.
 *  7. D-6: the pack-3 keydown listener unlocks audio (noteGesture).
 */


const ROOT = new URL('../', __TESTS_URL);
const BIN = fs.readFileSync(new URL('.analysis/rop3/native/guest3.arm32', ROOT));
const HOST = new URL('src/packs/rop3/adapters/', ROOT);
const readHost = (name) => fs.readFileSync(new URL(name, HOST), 'utf8');
const sessionBridgeSrc = readHost('session-bridge.js');
const frameLoopSrc = readHost('frame-loop.js');
const artSavesSrc = readHost('art-saves.js');
const runLifecycleSrc = readHost('run-lifecycle.js');
const sessionHostSrc = readHost('session.js');
const inputRouterSrc = readHost('input-router.js');

const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const LOAD_DATA_TYPE = 0x4e920;
const SAVE_DG = 0x4e39c;
const SAVE_KG = 0x4e714;
const SAVE_IT = 0x4e34c;
const SET_LOAD_WHAT = 0x6d750;

/* ============================ 1. native words ============================ */

test('native: loadDataType modes 0/3 = TimerInit/RTimerInit/PlaytimeInit/initDG/initKG + loadItemData/initItemData + the fresh trio', () => {
  for (const [va, slot] of [[0x4e940, 0x4e980], [0x4e944, 0x4e96c], [0x4e948, 0x4e950], [0x4e94c, 0x4e980]]) {
    assert.equal(branchTarget(va), slot, `jump-table slot @0x${va.toString(16)}`);
  }
  assert.equal(branchTarget(0x4e980), 0x50224, 'GameFrame_TimerInit');
  assert.equal(branchTarget(0x4e98c), 0x4f79c, 'GameFrame_PlaytimeInit');
  assert.equal(branchTarget(0x4e994), 0x4d87c, 'GameData_initDGameData');
  assert.equal(branchTarget(0x4e998), 0x4d5dc, 'GameData_initKGameData (the kg_h meta WIPE)');
  assert.equal(branchTarget(0x4e99c), 0x4dc50, 'GameData_loadItemData (the stored it_e)');
  assert.equal(branchTarget(0x4e9a0), 0x4d5a4, 'GameData_initItemData (coll filter / empty)');
  assert.equal(branchTarget(0x4d5b8), 0x2ec58, 'initItemData: MX_sdGetSize("it_e")');
  assert.equal(u32(0x4d5c0), 0xba000001, 'blt -> no record');
  assert.equal(branchTarget(0x4d5c8), 0x69680, 'record -> Item_removeAllExceptCollItem');
  assert.equal(branchTarget(0x4d5d0), 0x6943c, 'no record -> Item_createItem');
  assert.equal(branchTarget(0x4e9a4), SAVE_DG);
  assert.equal(branchTarget(0x4e9a8), SAVE_KG);
  assert.equal(branchTarget(0x4e9b0), SAVE_IT, 'tail b saveItemData');
  // initKGameData zeroes _switchEnd (str r4,[r7] @0x4d67c, r7 = GOT _switchEnd).
  assert.equal(u32(0x4d67c), 0xe5874000, 'str r4,[r7] @0x4d67c (_switchEnd := 0)');
});

test('native: mode 1 with no save falls back to the mode-0 new game (isLoadGDExist @0x4e9b8)', () => {
  assert.equal(u32(0x4e92c), 0xe3540001, 'cmp r4,#1');
  assert.equal(branchTarget(0x4e930), 0x4e9b8, 'beq -> the existence probe');
  assert.equal(branchTarget(0x4e9b8), 0x4d53c, 'bl GameData_isLoadGDExist');
  assert.equal(u32(0x4e9bc), 0xe2504000, 'subs r4,r0,#0 (absent -> r4 = 0)');
  assert.equal(u32(0x4e9c0), 0x13a04001, 'movne r4,#1');
  assert.equal(branchTarget(0x4e9c4), 0x4e934, 'back into the table with mode 0');
  // ContinueMenu 예 is unconditional: loadDataType(1) + lw3.
  assert.equal(u32(0x8f258), 0xe3a00001);
  assert.equal(branchTarget(0x8f25c), LOAD_DATA_TYPE);
  assert.equal(branchTarget(0x8f268), SET_LOAD_WHAT);
});

test('native: mode 2 = loadKG, initDG, loadItem + coll filter, saveItem + saveDG (kg_h NOT rewritten); map 0', () => {
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'GameData_loadKGameData');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'GameData_initDGameData');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'GameData_loadItemData');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'GameData_initItemData (removeAllExceptCollItem)');
  assert.equal(branchTarget(0x4e960), SAVE_IT);
  assert.equal(branchTarget(0x4e968), SAVE_DG, 'tail b saveDGameData — no saveKGameData');
  // initDGameData: _curMapNum and _mapToLoad := 0 -> lw3 enters map 0.
  assert.equal(u32(0x4d8dc), 0xe1ce50b0, 'strh r5,[lr] @0x4d8dc (_curMapNum := 0)');
  assert.equal(u32(0x4d8ec), 0xe1cc50b0, 'strh r5,[ip] @0x4d8ec (_mapToLoad := 0)');
});

test('native: start-menu chain — Restart -> RestartQ -> mode 2; GameInit -> mode 3; RestartSaved/InitComp -> lw3', () => {
  assert.equal(branchTarget(0x8edf0), 0x8c57c, 'StartMenu row 0 with data -> RestartMenu_OnMsgOpen');
  assert.equal(branchTarget(0x8f364), 0x8c4e4, 'RestartMenu 예 -> RestartQ_OnMsgOpen (NOT the load)');
  assert.equal(u32(0x8f2dc), 0xe3a00002);
  assert.equal(branchTarget(0x8f2e0), LOAD_DATA_TYPE, 'RestartQ 예 -> loadDataType(2)');
  assert.equal(u32(0x8f1d8), 0xe3a00003);
  assert.equal(branchTarget(0x8f1dc), LOAD_DATA_TYPE, 'GameInit 예 -> loadDataType(3)');
  assert.equal(branchTarget(0x8e348), SET_LOAD_WHAT, 'InitComp key -> lw3');
  assert.equal(branchTarget(0x8e380), SET_LOAD_WHAT, 'RestartSaved key -> lw3');
  assert.equal(branchTarget(0x8ee1c), LOAD_DATA_TYPE, 'row 0 with no data: loadDataType(0) direct');
});

test('native: saveKGameData stores the CLAMPED playtime, folds it back, and copies it into _lRankTime at clearCnt==1', () => {
  assert.equal(branchTarget(0x4e868), 0x4f7c4, 'bl GameFrame_PlaytimeForRank');
  assert.equal(u32(0x4e864), 0xe1c600d0, 'ldrd r0,r1,[r6] (r6 = &_lPlayTime)');
  assert.equal(u32(0x4e874), 0xe1c600f0, 'strd r0,r1,[r6] (clamp folded back)');
  assert.equal(u32(0x4e884), 0xe3500401, 'cmp clearCnt,#1');
  assert.equal(branchTarget(0x4e888), 0x4e8cc);
  assert.equal(u32(0x4e8d0), 0xe1c600d0, 'ldrd r0,r1,[r6] @0x4e8d0 — the PLAYTIME, not GameFrame+0x50');
  assert.equal(u32(0x4e8d8), 0xe1c300f0, 'strd -> _lRankTime');
  assert.equal(u32(0x4f7fc), ROP3_PLAYTIME_CLAMP_MS, 'clamp literal 0x15752618');
});

test('native: PlaytimePause folds on 0->1 and completes mission 9 above 8 h; lw3 PlaytimeStart', () => {
  assert.equal(u32(0x4fcac), 0xe1530006, 'cmp flag,new (same flag -> no-op)');
  assert.equal(u32(0x4fcec), 0xe1cc20f0, 'strd _lPlayTime (fold)');
  assert.equal(u32(0x4fd14), 0xe3a0176d);
  assert.equal(u32(0x4fd18), 0xe2811bdd, '0x1b40000 + 0x37400 = 28,800,000 ms');
  assert.equal(0x1b40000 + 0x37400, ROP3_PLAYTIME_MISSION_MS);
  assert.equal(u32(0x4fcf4), 0xe3a00009, 'mission 9');
  assert.equal(branchTarget(0x4fd00), 0x4eda4, 'b GameData_setMissionSwitch');
  assert.equal(branchTarget(0x6d968), 0x4fd30, 'LoadFrame lw3 -> GameFrame_PlaytimeStart');
  assert.equal(branchTarget(0x5919c), 0x4fc94, 'GameMenu_OnMsgOpen pauses playtime');
  assert.equal(branchTarget(0x53138), 0x4fc94, 'QuickSave_OnMsgOpen pauses playtime (fold before the write)');
});

test('native: op28 latch -> LoadFrame lw5 at the script end on BOTH _mapToLoad arms; QuitGame 예 is lw5', () => {
  assert.equal(u32(0x4b138), 0xe5c32502, 'op28 strb #1,[em,#0x502]');
  assert.equal(branchTarget(0x4bf98), 0x4bfd0, '_mapToLoad < 0 arm');
  assert.equal(branchTarget(0x4bfd4), 0x4bfa4, '... branches back to the [0x502] test');
  assert.equal(u32(0x4bfa8), 0xe5d30502, 'ldrb r0,[em,#0x502]');
  assert.equal(u32(0x4bfb4), 0xe3a00005);
  assert.equal(branchTarget(0x4bfb8), SET_LOAD_WHAT, 'setLoadWhat(5) = MAIN MENU');
  assert.equal(branchTarget(0x5942c), 0x8a410, 'QuitGame: SM_ReleaseBgSnd');
  assert.equal(u32(0x59430), 0xe3a00005);
  assert.equal(branchTarget(0x59438), SET_LOAD_WHAT, 'QuitGame: setLoadWhat(5)');
});

test('native: dg_u timer lanes are limit - accumulated elapsed; loadTimer re-arms paused, loadRTimer needs +0x49', () => {
  assert.equal(branchTarget(0x4e410), 0x50040, 'saveDGameData -> GameFrame_getTimerLimit');
  assert.equal(u32(0x50048), 0xe1c042d0, 'ldrd [frame,#0x20] (accumulated elapsed)');
  assert.equal(u32(0x50050), 0xe0522004, 'subs limit - elapsed');
  assert.equal(branchTarget(0x4e420), 0x4fdb0, 'saveDGameData -> getRTimerLimit');
  assert.equal(branchTarget(0x5026c), 0x501a8, 'loadTimer -> TimerOn(limit, +0x29)');
  assert.equal(branchTarget(0x50278), 0x500dc, '... then TimerPause(1)');
  assert.equal(u32(0x4ff2c), 0xe5d02049, 'loadRTimer ldrb [frame,#0x49]');
  assert.equal(u32(0x4fe74), 0xe5c06058, 'RTimerOn strb #1 -> +0x58');
  assert.equal(u32(0x4febc), 0xe5c46049, 'RTimerOn strb #1 -> +0x49');
});

/* ======================= 2. port behaviour (codec) ======================= */

test('kg_h codec: playtime clamp stored; clearCnt==1 rank slot = clamped playtime; RAM fold-back', () => {
  const p = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  p.clearCnt = 1; p.rankFrameTimeMs = 777; p.playTimeMs = ROP3_PLAYTIME_CLAMP_MS + 5000; p.rankTimeMs = 42;
  const back = decodeProfileSave(encodeProfileSave(p));
  assert.equal(back.playTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'record+0xB9 holds the clamp');
  assert.equal(back.rankTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'record+0xC1 = clamped playtime (not rankFrameTimeMs)');
  assert.equal(back.rankFrameTimeMs, 777, 'record+0x06 still the frame slot');
  p.clearCnt = 0;
  assert.equal(decodeProfileSave(encodeProfileSave(p)).rankTimeMs, 42, 'clearCnt != 1: _lRankTime as is');
  assert.equal(playtimeForRankRoP3(-5), -5, 'negative hi word returns unchanged (@0x4f7e8)');
  const g = { clearCount: 1, playTimeMs: ROP3_PLAYTIME_CLAMP_MS + 1, rankTimeMs: 3 };
  foldPlaytimeForSaveRoP3(g);
  assert.deepEqual([g.playTimeMs, g.rankTimeMs], [ROP3_PLAYTIME_CLAMP_MS, ROP3_PLAYTIME_CLAMP_MS]);
});

test('playtime clock: only running time folds; mission 9 completes above 8 h on the fold', () => {
  const game = { playTimeMs: ROP3_PLAYTIME_MISSION_MS - 100, swMissionBytes: [0, 0, 0] };
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 60);
  assert.equal(playtimePauseRoP3(clock, game, 1), false, 'still <= 8 h');
  assert.equal(game.playTimeMs, ROP3_PLAYTIME_MISSION_MS - 40);
  playtimeAdvanceRoP3(clock, 10_000); // paused: never counted
  assert.equal(playtimePauseRoP3(clock, game, 1), false, 'same flag: no-op');
  playtimePauseRoP3(clock, game, 0);
  playtimeAdvanceRoP3(clock, 41);
  assert.equal(playtimePauseRoP3(clock, game, 1), true, 'crossed 28,800,000 ms');
  assert.equal(game.playTimeMs, ROP3_PLAYTIME_MISSION_MS + 1);
  assert.equal(getSwitchMissionRop3(game, 9), 1);
});

/* ======================= 3. port behaviour (VM) ========================== */

function navSession() {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({ maps: [mk(0), mk(1)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(1);
  return s;
}

test('VM: an op28 tail with no map hands off ONCE (lw5); resetRoP3Run re-inits the run (initDG/initKG/initValue)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [], offset: 0 });
  s.tick(50);
  assert.deepEqual(s.effects.filter((e) => e.type === 'sceneResources').map((e) => e.loadWhat), [5]);
  s.game.swEventBytes[3] = 0x55;
  s.game.playTimeMs = 1234;
  s.profile.endings = [1, 0, 0, 0];
  s.resetRoP3Run();
  assert.equal(s.game.leaveToScene, 0, 'EventMgr_initValue @0x4a980 clears [0x502]');
  assert.equal(s.game.swEventBytes[3] ?? 0, 0, 'initDGameData zeroes _switchEvent');
  assert.equal(s.game.playTimeMs, 0, 'initKGameData zeroes _lPlayTime');
  assert.equal(s.game.rankTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'initKGameData seeds _lRankTime = 0x15752618');
  assert.equal(s.game.heroChar, 0);
  assert.deepEqual(s.profile.endings, [1, 0, 0, 0], 'the port endings owner is the host\'s to wipe (modes 0/3)');
  assert.equal(s.wait, null);
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [], offset: 0 });
  s.tick(50);
  assert.equal(s.effects.filter((e) => e.type === 'sceneResources').length, 1, 'a new run re-arms the hand-off');
});

/* ===================== 4. port behaviour (host flow) ===================== */

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('run driver: new/gameinit wipe + fresh trio + opening; continue without a save = mode 0; restart = reinit, keep-meta load, dg+it write, map-0 opening', async () => {
  const log = [];
  const saves = {
    present: false,
    hasRunSave() { return this.present; },
    loadRun: ({ full }) => { log.push(['loadRun', full]); return { run: { mapId: 9 }, profile: {}, item: { itemSlots: [] } }; },
    writeFreshRun: ({ withKg }) => log.push(['write', withKg]),
  };
  const driver = createRoP3RunDriver({
    session: { titleOnPhase: () => {} }, saves,
    newGame: () => { log.push(['opening']); return { mapId: 0 }; },
    dgReinit: () => log.push(['dgReinit']),
    resetRun: ({ wipeMeta }) => log.push(['reset', wipeMeta]),
  });
  await driver.start('new');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']]);
  log.length = 0;
  await driver.start('gameinit');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']], 'mode 3 = mode 0 chain');
  log.length = 0;
  const cont = await driver.start('continue');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']], 'no save: @0x4e9b8 falls back to mode 0');
  assert.equal(cont.decoded, null);
  log.length = 0;
  saves.present = true;
  await driver.start('continue');
  assert.deepEqual(log, [['loadRun', true]]);
  log.length = 0;
  await driver.start('restart');
  assert.deepEqual(log, [['dgReinit'], ['loadRun', false], ['write', false], ['opening']]);
});

test('saves adapter: writeFreshRun(withKg:false) keeps the stored kg_h byte-for-byte; withKg:true rewrites it', () => {
  const storage = memStorage();
  const game = { itemSlots: [-90, 5], swEventBytes: new Array(94).fill(0) };
  const profile = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), itemSlots: game.itemSlots }, profile: { ...profile }, item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
  };
  const errs = [];
  const adapter = createRoP3SavesAdapter({ storage, session, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  assert.equal(adapter.writeFreshRun({ withKg: false }), false, 'mode 2 never fabricates a kg_h');
  assert.equal(adapter.writeFreshRun({ withKg: true }), true, errs.join(' | '));
  assert.equal(folds, 1, 'the kg_h write folds the playtime first');
  const env1 = JSON.parse(storage.getItem('roomofprey3.save.run'));
  assert.equal(env1.kg_h.length, PROFILE_SAVE_BYTES * 2);
  assert.equal(adapter.hasRunSave(), true, 'the trio exists right after a new game (native writes it at loadDataType)');
  const tampered = { ...env1, kg_h: 'ab'.repeat(PROFILE_SAVE_BYTES) };
  storage.setItem('roomofprey3.save.run', JSON.stringify(tampered));
  assert.equal(adapter.writeFreshRun({ withKg: false }), true);
  const env2 = JSON.parse(storage.getItem('roomofprey3.save.run'));
  assert.equal(env2.kg_h, tampered.kg_h, 'kg_h untouched by mode 2');
  assert.equal(folds, 1);
});

test('title adapter: Restart 예 -> RestartQ 예 -> RestartSaved message; cursors open on 아니오 (_isYesNoLSel 0)', () => {
  const calls = [];
  const adapters = createRoP3HostAdapters({
    session: { titleActivate: (t) => calls.push(t), titleHasSave: () => true, titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: true, floor: 0, roomTitle: 'R', charName: 'C', timeText: '01:02:03' }) },
    publish: () => {},
  });
  const title = adapters.title;
  title.mount();
  assert.equal(title.handleKey('OK'), 'title-to-menu');
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  for (let i = 0; i < 5 && title.status().startSel !== 0; i += 1) title.handleKey('up');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'restart');
  assert.equal(title.plan().kind, 'rop3-start-restart', 'StartMenu_RenderCommon plan');
  assert.equal(title.handleKey('OK'), 'confirm-back', 'RestartMenu opens on 아니오 (@0x8c588 strb #0)');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'restart');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'confirm:restartQ', 'RestartMenu 예 -> RestartQ_OnMsgOpen');
  assert.equal(title.plan().kind, 'rop3-start-restartQ');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'message:restartSaved');
  assert.deepEqual(calls, ['confirm:restart:save'], '[P3-C26] RestartQ 예 = loadDataType(2) BEFORE the card (@0x8f2e0 < @0x8f2e8)');
  assert.equal(title.plan().kind, 'rop3-start-restartSaved');
  assert.equal(title.handleKey('OK'), 'confirm-restart-yes', 'RestartSaved key -> lw3');
  assert.deepEqual(calls, ['confirm:restart:save', 'confirm:restart:yes']);
  title.openMainMenu();
  assert.equal(title.status().phase, 'menu', 'lw5 lands on the MAIN MENU');
});

test('start-confirm plans: native geometry (RenderCommon, RestartQ, OK pops, read-data panel)', () => {
  const texts = (bank, id) => `${bank}:${id}`;
  const L = { CX: 120, CY: 200, W: 240, H: 400 };
  const cont = describeRoP3StartConfirmDraw({ kind: 'continue', yesNoSel: 1, texts, readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' }, lcd: L });
  const byText = (plan, t) => plan.draws.find((d) => d.text === t);
  assert.deepEqual([byText(cont, '- 5:2').x, byText(cont, '- 5:2').y], [L.CX - 0x2e, L.CY - 0x44], 'drawSubTitle(Text(5,2), CX-0x2e) @0x8ea74');
  assert.equal(byText(cont, '5:7').y, L.CY + 0x16, 'body 7 at CY+0x16');
  assert.deepEqual([byText(cont, '0:0').x, byText(cont, '0:0').y], [L.CX - 0x28, L.CY + 0x53]);
  assert.equal(byText(cont, '0:0').selected, true, '_isYesNoLSel 1: 예 selected');
  assert.equal(byText(cont, '3F Hall').x, L.CX + 3);
  assert.equal(byText(cont, '00:10:05').x, L.CX + 0x23);
  const q = describeRoP3StartConfirmDraw({ kind: 'restartQ', yesNoSel: 0, texts, lcd: L });
  assert.equal(byText(q, '5:11').y, L.CY - 5);
  assert.equal(byText(q, '0:1').x, L.CX + 0x32);
  assert.equal(byText(q, '0:1').selected, true);
  const ic = describeRoP3StartConfirmDraw({ kind: 'initComp', texts, lcd: L });
  assert.equal(byText(ic, '5:9').y, L.CY - 0xf);
  assert.equal(byText(ic, '0:25').y, L.CY + 0x41);
  const rs = describeRoP3StartConfirmDraw({ kind: 'restartSaved', texts, lcd: L });
  assert.equal(byText(rs, '5:12').y, L.CY - 7);
  const none = describeRoP3StartConfirmDraw({ kind: 'gameinit', texts, readData: { hasKg: false }, lcd: L });
  assert.ok(byText(none, '5:42') && byText(none, '5:43') && byText(none, '5:44'), 'no kg_h: Text(5,0x2a..0x2c)');
  assert.equal(rop3TimeToChar(3723999), '01:02:03');
  assert.deepEqual([0, 6, 7, 4].map(rop3ReadDataFloorLabel), ['B1', 'Park', '??', '4F']);
});

test('native: confirm cursors + screens (words)', () => {
  assert.equal(u32(0x8c458) >>> 0, 0xe3a03001, 'ContinueMenu _isYesNoLSel = 1');
  for (const va of [0x8c3c0, 0x8c4f0, 0x8c588]) assert.equal(u32(va), 0xe3a03000, `@0x${va.toString(16)} _isYesNoLSel = 0`);
  assert.equal(branchTarget(0x8eae4), 0x6f1bc, 'RenderCommon drawYesNoPop');
  assert.equal(u32(0x8eab0), 0xe2861053, 'yes/no row CY+0x53');
  assert.equal(u32(0x8eab4), 0xe2866016, 'body CY+0x16');
  assert.equal(u32(0x8e480), 0xe3a0100c, 'RestartSaved body Text(5,0xc)');
  assert.equal(u32(0x8e3d8), 0xe3a01009, 'InitComp body Text(5,9)');
  assert.equal(branchTarget(0x8e41c), 0x6f294, 'InitComp drawOkPop');
});

test('[P3-C25] confirm bodies draw every HF_DrawTextAnchorH2 line at the native wrap; subtitles start at x (TS-05)', () => {
  // MainMenu_drawYesNoPop @0x6f1bc / MainMenu_drawOkPop @0x6f294 wrap + HF_DrawTextAnchorH2 words:
  assert.equal(u32(0x6f1ec), 0xe353060f, 'cmp r3,#0xf00000');
  assert.equal(u32(0x6f1f0), 0xd24aa014, 'suble sl,sl,#0x14 (W<=240 -> 220)');
  assert.equal(u32(0x6f204), 0xc3a0a0dc, 'movgt sl,#0xdc (220)');
  assert.equal(u32(0x6f248), 0xe3a04001, 'drawYesNoPop anchor = 1');
  assert.equal(u32(0x6f254), 0xe58d4010, 'str r4,[sp,#0x10]');
  assert.equal(branchTarget(0x6f25c), 0x67d78, 'bl HF_DrawTextAnchorH2');
  assert.equal(u32(0x6f2f8), 0xe3a0a001, 'drawOkPop anchor = 1');
  assert.equal(branchTarget(0x6f330), 0x67d78, 'bl HF_DrawTextAnchorH2');
  assert.equal(u32(0x67f48), 0xe353003b, 'HF_DrawTextAnchorH2: cmp r3,#0x3b (\';\' break)');
  assert.equal(u32(0x6810c), 0xe2833005, 'HF_DrawTextAnchorH2: add r3,r3,#5 (11+5 = 16 px pitch)');
  // MainMenu_drawSubTitle @0x6eb4c:
  assert.equal(u32(0x6eba0), 0xe3a0c000, 'drawSubTitle anchor = 0');
  assert.equal(branchTarget(0x6ebb8), 0x68afc, 'bl HF_DrawTextAnchorH');
  assert.equal(u32(0x68b54), 0xe3a03ffa, 'HF_DrawTextAnchorH: mov r3,#0x3e8 (width 1000)');

  const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
  const font = createBitmapFont(JSON.parse(read('public/assets3/font-glyphs.json')));
  const content = JSON.parse(read('public/assets3/content.json'));
  const entries = (name) => content.textBanks[name].entries ?? content.textBanks[name];
  const texts = (b, id) => entries(b === 5 ? 't/T_MAINM' : 't/T_SYS')[id] ?? null;
  const assets = { font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } };

  const capture = (drawOp) => {
    const lit = new Set();
    const ctx = {
      globalAlpha: 1,
      fillStyle: '#000',
      fillRect(x, y, w, h) {
        const x0 = Math.max(0, x | 0); const x1 = Math.min(240, (x + w) | 0);
        const y0 = Math.max(0, y | 0); const y1 = Math.min(400, (y + h) | 0);
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) lit.add(py * 240 + px);
        }
      },
    };
    const audit = paintRoP3Plan(ctx, { kind: 'probe', draws: [drawOp] }, assets);
    const sorted = [...lit].sort((a, b) => a - b);
    const sha = createHash('sha256').update(sorted.join(',')).digest('hex');
    return { audit, sorted, count: sorted.length, sha };
  };

  // Unicorn HF_DrawTextAnchorH2(lcd, 120, y, 220, text, 0, 0, len, 1) pixel digests:
  const bodyVectors = [
    ['restart', 2, 749, '5d60931d83dc5036c65fc986b40b6750fe2f285b4723df6880a7f30c1c3a55ca'],
    ['continue', 2, 765, '2e5afe821aa643efa7ad2e7e0064b1f9b891b495ba6fbbfc9c259ab9a0c38164'],
    ['gameinit', 2, 880, '4cbe71417c3eb45271383c35fdfc4783cc1c0b66ca33992dd44ee91d4cf3caf7'],
    ['restartQ', 3, 1230, 'e294e1fb1a0dfc5667d9b0d551cf1b65aec9d42bb6daa7be557f046c81dae36a'],
    ['restartSaved', 1, 212, 'e779ce177495b18badc3fd34f1000cae00bbbf17f015023e00dc7fa512be26f8'],
    ['initComp', 1, 416, '49340bc4524d0761aeab10e704646b86c4cf03f7c52be165ba7aa11ba9bab974'],
  ];
  for (const [kind, lines, count, sha] of bodyVectors) {
    const plan = describeRoP3StartConfirmDraw({ kind, texts, readData: { hasKg: false } });
    const body = plan.draws.find((d) => d.kind === 'text-outline' && Number.isInteger(d.wrap));
    assert.ok(body, `${kind}: body op exists`);
    assert.equal(body.wrap, 220, `${kind}: wrap width 220`);
    const res = capture(body);
    assert.deepEqual(res.audit.textLines, [lines], `${kind}: line count`);
    assert.equal(res.count, count, `${kind}: lit pixel count`);
    assert.equal(res.sha, sha, `${kind}: Unicorn lit-pixel set sha256`);
  }

  // Unicorn HF_DrawTextAnchorH(lcd, 74, 132, "- "+T_MAINM[sub], len, 0) pixel digests:
  const subVectors = [
    ['restart', 159, 'b0afe5970281ca974d625e99c7f0b21ef845766356c095d81970f55987614302'],
    ['continue', 159, '429bfbe467146139c94b491db567fb9666d0f1f1b2abbcab94f690c8614636e3'],
    ['gameinit', 187, '857b0bb51e7b37cbd594534d6b727b91176156f8d92d80adf684c132ad55e3f2'],
  ];
  for (const [kind, count, sha] of subVectors) {
    const plan = describeRoP3StartConfirmDraw({ kind, texts, readData: { hasKg: false } });
    const sub = plan.draws.find((d) => d.kind === 'text-outline' && d.mode === 0);
    assert.ok(sub, `${kind}: subtitle op exists`);
    assert.deepEqual([sub.x, sub.y], [74, 132], `${kind}: subtitle origin (CX-0x2e, CY-0x44)`);
    const res = capture(sub);
    assert.equal(res.count, count, `${kind}: subtitle lit pixel count`);
    assert.equal(res.sha, sha, `${kind}: subtitle Unicorn sha256`);
    assert.equal(Math.min(...res.sorted.map((v) => v % 240)), 75, `${kind}: subtitle starts at x (TS-05)`);
  }
});

/* ======================= 5. app wiring (source pins) ===================== */

test('app: gameinit, restart landing, lw5 hand-offs, timer lanes and the playtime clock are wired', () => {
  assert.match(sessionBridgeSrc, /if \(target === 'confirm:restart:save' \|\| target === 'confirm:gameinit:save'\) \{[\s\S]{0,200}?c\.state\.session\.runDriver\.prepare\(/);
  assert.match(sessionBridgeSrc, /if \(target === 'confirm:gameinit:yes'\) \{ void c\.startRoP3Run\('gameinit'\); return; \}/);
  assert.match(sessionBridgeSrc, /if \(options\?\.full === false\) \{ c\.importRoP3RunRecord\(decoded, \{ full: false \}\); return; \}/,
    'mode 2 never lands on the saved map');
  assert.match(runLifecycleSrc, /state\.pendingMainMenuHandoff = 'lw5:op28';/);
  assert.match(frameLoopSrc, /c\.rop3ReturnToMainMenu\('lw5:quit'\)/);
  assert.match(frameLoopSrc, /if \(typeof c\.rop3ConsumeMainMenuHandoff === 'function' && c\.rop3ConsumeMainMenuHandoff\(\)\) return true;/);
  assert.match(artSavesSrc, /timerLimitMs: rop3TimerRemainingMs\(chapter\)/, 'dg_u+0x03 = getTimerLimit (remaining)');
  assert.match(artSavesSrc, /rTimerLimitMs: rop3TimerRemainingMs\(r\)/);
  // [rop3-parity-title-menu] the slice is one MyTimer period: 50 ms on the
  // menu rate (MyTimer_setFrameRateMenu @0x7e934) and 1000/_iOptionSpeed[cell 6]
  // once GameFrame_SetElementFunc @0x503b8 applies the default rate
  // (MyTimer_setFrameRate @0x7e8d4) — still folded before the QuickSave write.
  // [rop3-parity-minigames] GameFrame_PlaytimeStart/Pause (@0x4fd30/@0x4fc94)
  // read MC_knlCurrentTime: the fold is the slice's REAL whole ms (the pump
  // period is only the no-pump fallback). Move back means a frame-counted clock.
  assert.match(frameLoopSrc, /rop3PlaytimeSlice\(c, playMs\); \/\/ before the QuickSave write/);
  assert.match(frameLoopSrc, /typeof frame\.playWallPendingMs === 'number' \? frame\.playWallPendingMs : frame\.periodMs/);
  assert.match(runLifecycleSrc, /playtimeStartRoP3\(c\.state\.frame\.playClock\); \/\/ LoadFrame lw3/);
  assert.match(sessionBridgeSrc, /foldPlaytimeForSave: \(opts = true\) => rop3FoldPlaytimeForSave\(c, opts\)/);
});

test('pump cadence: one native one-shot deadline with the timerLoop 10 ms early window, re-armed from the frame start', () => {
  // [SB-03/P3-C37] Native, read directly: timerCB @0x7ea48 stores the frame
  // start BEFORE Process+Render (`strd r0,r1,[r3]` @0x7ea64) and tail-branches
  // to MyTimer_setTimerAfterPaint @0x7e94c (@0x7eaac), which computes
  // elapsed = now - frameStart (ldrd @0x7e968), remaining = period - elapsed
  // (ldrd period @0x7e974) with a 10 ms floor (cmp @0x7e9b0, mov #0xa
  // @0x7e9b8): the cadence is anchored to the actual frame start. The period
  // itself is the 64-bit integer divide 1000/fps (@0x7e8d4 mov r0,#0x3e8; bl
  // divide @0x7e8e0; strd @0x7e8e4) — the port's Math.trunc matches.
  assert.equal(u32(0x7ea64), 0xe1c300f0, 'strd frame-start @0x7ea64');
  assert.equal(branchTarget(0x7eaac), 0x7e94c, 'timerCB tails to setTimerAfterPaint');
  assert.equal(u32(0x7e968), 0xe1c360d0, 'ldrd frame-start @0x7e968');
  assert.equal(u32(0x7e974), 0xe1c360d8, 'ldrd period @0x7e974');
  assert.equal(u32(0x7e9b0), 0xe356000a, 'cmp remaining,#0xa (10 ms floor)');
  assert.equal(u32(0x7e9b8), 0xe3a0600a, 'mov r6,#0xa (floor value)');
  assert.equal(u32(0x7e8d4), 0xe3a00ffa, 'mov r0,#0x3e8 (1000) @0x7e8d4');
  assert.equal(branchTarget(0x7e8e0), 0x9ccc8, '64-bit divide @0x7e8e0');
  assert.equal(u32(0x7e8e4), 0xe1c400f8, 'strd period @0x7e8e4');
  // [P3-S21-12] MIDASKernelManager::timerLoop @0x9a7c0: the 10 ms slack
  // (`mov r6,#0xa` @0x9a7d4) is ADDED to the current time (@0x9a810-@0x9a81c)
  // and the deadline test dispatches only when now+10 > deadline STRICTLY
  // (`cmp r0,r2; bhi 0x9a820` @0x9a8f4-@0x9a8f8).
  assert.equal(u32(0x9a7d4), 0xe3a0600a, 'timerLoop slack = 10 ms @0x9a7d4');
  assert.equal(u32(0x9a8f4), 0xe1500002, 'cmp now+10, deadline @0x9a8f4');
  assert.equal(branchTarget(0x9a8f8), 0x9a820, 'strict bhi dispatches @0x9a8f8');
  // Default speed: _iOptionSpeed cell 4 = 19 fps -> period 52 ms. On a 60 Hz
  // display the 10 ms early window permits a 50 ms steady cadence instead of
  // 66.7 ms. The initial 10 ms start/show arm is due at the first 16.7 ms poll.
  const period = Math.trunc(1000 / 19);
  assert.equal(period, 52);
  const run = (useSlack) => {
    let deadline = 10; let slices = 0; let first = null;
    for (let i = 0; i < 600; i += 1) { // 600 rAF at 60 Hz ~ 10 s
      const now = (i * 1000) / 60;
      if ((useSlack ? now + 10 : now) > deadline) {
        if (first === null) first = now;
        slices += 1;
        deadline = now + Math.max(period, 10); // timerCB re-arms from this frame's start
      }
    }
    return { slices, first };
  };
  const exact = run(false);
  assert.equal(exact.first, 1000 / 60, 'initial 10 ms arm is due at the first 16.7 ms poll even without slack');
  assert.equal(exact.slices, 150, 'without slack, subsequent 52 ms arms wait for the 66.7 ms poll');
  const native = run(true);
  assert.equal(native.first, 1000 / 60, 'MyTimer_setTimer @0x7ea1c starts with 10 ms');
  assert.equal(native.slices, 200, 'native slack: 20 callbacks per second after the 10 ms boundary arm');
  // The production start/show arms are checked below; a fixture's defensive
  // unarmed fallback is not evidence for MyTimer_setTimer.
  assert.match(frameLoopSrc, /const mainFrameDue = \(now \+ 10\) > pumpState\._hostPumpDeadline;/,
    'strict now+10 > deadline (timerLoop @0x9a8f4-@0x9a8f8)');
  // [S18-01] MyTimer_setTimerAfterPaint @0x7e94c measures the finish clock at
  // 0x7e954 and computes max(10, period - (finish-start)); MC_knlSetTimer
  // @0x9392c then samples MIDASKernelManager::currentTime AGAIN and adds the
  // delay (@0x9393c/@0x93950), so the deadline uses the second arm sample.
  assert.match(frameLoopSrc, /c\.rop3\.session\._hostPumpDeadline = armNow \+ Math\.max\(10, c\.state\.frame\.periodMs - elapsed\);/,
    'the next deadline is the second currentTime sample + max(10, period - measured cost)');
  assert.ok(frameLoopSrc.includes('frame.periodMs = Math.trunc(1000 / fps);'),
    'the period stays the native integer divide (no un-truncated fast clock)');
});

test('[P3-S21-12] timer start / show arms 10 ms deadline (MyTimer_setTimer @0x7ea1c/0x7ea2c)', () => {
  // 0x7ea1c mov r2, #10
  // 0x7ea2c bl MC_knlStartTimer
  // 0x7ea38 b MyTimer_setFrameRateMenu (20fps, 50ms)
  assert.equal(u32(0x7ea1c), 0xe3a0200a, 'mov r2, #10 @0x7ea1c (initial delay 10ms)');
  assert.equal(branchTarget(0x7ea2c), 0x26fe4, 'bl MC_knlStartTimer @0x7ea2c');
  assert.equal(branchTarget(0x7ea38), 0x7e934, 'b MyTimer_setFrameRateMenu @0x7ea38');
  assert.match(frameLoopSrc, /c\.rop3\.session\._hostPumpDeadline = showNow \+ 10;/, 'MainFrame_ShowNotify MyTimer_setTimer arms initial 10 ms deadline');
  // [S18-02] The arm lives in the same wall domain timerLoop compares against.
  assert.match(sessionHostSrc, /c\.rop3\.session\._hostPumpDeadline = c\.rop3WallNow\(\) \+ 10;/, 'the session boot arms the initial 10 ms deadline on the wall clock');
});

test('app D-6: the pack-3 keydown listener unlocks audio first (keyboard-only players)', () => {
  const at = inputRouterSrc.indexOf('function handleRoP3Keydown(c, event) {');
  assert.ok(at > 0, 'pack-3 keyboard routing block found');
  const block = inputRouterSrc.slice(at, at + 900);
  assert.match(block, /rop3AdapterHost\(c\)\.audio\.noteGesture\(\)/);
  assert.match(inputRouterSrc, /bindRop3Listener\(doc, 'keydown', \(event\) => handleRoP3Keydown\(c, event\)/,
    'the document keydown listener reaches the gesture-unlocking owner');
});

/* ============ 6. timer +0x29, checkpoint timers, mission queue ============ */

test('native: MissionData push/pop + drawPop state machine words', () => {
  assert.equal(branchTarget(0x4edd4), 0x34338, 'setMissionSwitch pushes BEFORE the bit write');
  assert.equal(branchTarget(0x4ee1c), 0x34338, '19-all cascade pushes 0x13 (no already-set test)');
  assert.equal(branchTarget(0x6e674), 0x349e0, 'MainFrame_Render -> MissionData_drawPop every frame');
  assert.equal(u32(0x34b6c), 0xe3a02011, 'state 1 holds frames 0..0x11');
  assert.equal(u32(0x3498c), 0xe3a02014, '20-slot queue (memset 0x14)');
  assert.equal(branchTarget(0x34c34), 0x3495c, 'queue empty after state 1 -> MissionData_Init, state 3');
});

test('mission queue: push order, 2+18+1 frames per toast, swap state for a second id, slide-out', () => {
  const g = { swMissionBytes: [0, 0, 0] };
  assert.equal(setMissionSwitchRoP3(g, 3, 1), true);
  assert.equal(setMissionSwitchRoP3(g, 3, 1), false, 'already set: early return, no push');
  setMissionSwitchRoP3(g, 7, 1);
  assert.deepEqual(g.missionPushLog, [3, 7]);
  const q = createRoP3MissionPop();
  for (const id of g.missionPushLog) pushRoP3MissionPop(q, id);
  const frames = [];
  for (let i = 0; i < 60; i += 1) frames.push(stepRoP3MissionPop(q, 240));
  const states = frames.map((f) => (f ? `${f.state}:${f.id}` : '-'));
  assert.deepEqual(states.slice(0, 2), ['0:3', '0:3'], 'slide-in 2 frames');
  assert.deepEqual([frames[0].x, frames[1].x], [249, 246]);
  assert.equal(states.slice(2, 20).every((v) => v === '1:3'), true, '18 held frames');
  // MissionData_drawPop @0x34b94 draws drawBase BEFORE @0x34bac pops the next
  // id, so the state-2 swap frame still paints the OLD id (S06-04).
  assert.equal(states[20], '2:3', 'swap frame still draws the old id');
  assert.equal(states.slice(21, 39).every((v) => v === '1:7'), true);
  assert.equal(states[39], '3:7', 'slide-out frame');
  assert.equal(frames[39].x, 244);
  assert.equal(states[40], '-', 'idle');
  const all = { swMissionBytes: [0xff, 0xff, 0x07] }; // 0..0x12 set
  setMissionSwitchRoP3(all, 0x13, 0); // value != 1 path: push, write, cascade
  assert.deepEqual(all.missionPushLog, [0x13, 0x13]);
});

test('VM: op101 / ending cascade go through GameData_setMissionSwitch (push log)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 101, operands: [2], offset: 0 });
  assert.deepEqual(s.game.missionPushLog, [2]);
});

test('native: setSelectSwitch (158,1) -> mission 13 tail words', () => {
  assert.equal(u32(0x4ee7c), 0xe3550001, 'cmp r5,#1');
  assert.equal(u32(0x4ee80), 0x0354009e, 'cmpeq r4,#0x9e');
  assert.equal(u32(0x4ee84), 0x0a000000, 'beq the mission arm');
  assert.equal(u32(0x4ee8c), 0xe3a0000d, 'mov r0,#13');
  assert.equal(u32(0x4ee90), 0xe3a01001, 'mov r1,#1');
  assert.equal(branchTarget(0x4ee98), 0x4eda4, 'b GameData_setMissionSwitch');
});

test('VM: op104 (158,1) and the scene-76 row-2 commit go through GameData_setMissionSwitch (push log)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 104, operands: [39, 2, 1], offset: 0 });
  assert.deepEqual(s.game.missionPushLog, [13]);
  assert.equal(getSwitchMissionRop3(s.game, 13), 1);
  const c = navSession();
  c.execute({ id: 0, pc: 0 }, { opcode: 89, operands: [10, 1, 104, 105, 106, 107, 39], offset: 0 });
  assert.equal(c.wait, 'select');
  c.moveSelectCursor(2 - c.select.selected);
  c.beginSelectConfirm(2, c.select.id);
  assert.deepEqual(c.game.missionPushLog, [13]);
  assert.equal(getSwitchMissionRop3(c.game, 13), 1);
});

test('GameFrame+0x29: TimerOn style / RTimerOn 1, sticky through TimerOff, zeroed by initDGameData', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 1], offset: 0 });
  assert.equal(s.game.timerFlag29, 1);
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [0, 0, 0], offset: 0 }); // TimerOff
  assert.equal(s.game.timerFlag29, 1, 'TimerOff/TimerInit never clear +0x29');
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 0], offset: 0 });
  assert.equal(s.game.timerFlag29, 0, 'style 0');
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [5, 0], offset: 0 });
  assert.equal(s.game.timerFlag29, 1, 'RTimerOn stores 1');
  s.tick(50);
  s.resetRoP3Run();
  assert.equal(s.game.timerFlag29, 0);
});

test('checkpoint3: timer lanes are the REMAINING time; R timer needs +0x49 on import', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [100, 0, 1], offset: 0 });
  s.tick(50);
  s.game.timer2.elapsedMs = 30000;
  s.game.itemSlots = [];
  const cp = exportRoP3Checkpoint(s);
  assert.equal(cp.timerLimitMs, 70000, 'getTimerLimit = limit - elapsed');
  assert.equal(cp.timerVisible, 1);
  assert.equal(cp.chapterTimerOn, 0);
  const n = navSession();
  importRoP3Checkpoint(n, { ...cp, mapId: 1, rTimerLimitMs: 5000 });
  assert.equal(n.game.timer2.limitMs, 70000);
  assert.equal(n.game.timer2.paused, true);
  assert.equal(n.game.rTimer.limitMs, 0, 'loadRTimer: +0x49 clear -> RTimerInit');
});

test('app: start-menu init loads the saved run RAM, read-data seam, show re-stamp, mission pop slice', () => {
  assert.match(sessionBridgeSrc, /function rop3TitleStartMenuInit\(c\) \{/);
  assert.match(sessionBridgeSrc, /applyProfileSave\(g, c\.rop3\.session\.profile, peek\.profile, \{ full: true \}\)/);
  assert.match(sessionBridgeSrc, /function rop3TitleReadData\(c\) \{/);
  assert.match(frameLoopSrc, /GameFrame_ShowNotify @0x50154/);
  assert.match(frameLoopSrc, /playtimePauseRoP3\(frame\.playClock, c\.rop3\.session\.game, 0\)/);
  assert.match(frameLoopSrc, /rop3MissionPopSlice\(c\); \/\/ MissionData_drawPop/);
  assert.match(artSavesSrc, /timerVisible: g\.timerFlag29 \? 1 : 0/);
});

test('run driver [P3-C35]: modes 0/3 and the mode-1 fallback open the run with the stored coll items (loadItemData + initItemData before the trio)', async () => {
  const storage = memStorage();
  const runKey = 'roomofprey3.save.run';
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => Number.parseInt(h, 16));
  const live = { itemSlots: [12, 34] }; // the previous run's RAM bag
  const profile = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  const session = {
    titleOnPhase: () => {},
    installFreshRunBag: (slots) => { live.itemSlots = [...slots]; },
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: { ...profile }, item: { itemSlots: live.itemSlots } }),
    foldPlaytimeForSave: () => {},
  };
  const errs = [];
  const saves = createRoP3SavesAdapter({ storage, session, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  const driver = createRoP3RunDriver({ session, saves, resetRun: () => { live.itemSlots = []; }, newGame: () => ({ mapId: 0 }) });
  const seed = (env) => storage.setItem(runKey, JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1, ...env }));
  const kgHex = hex(encodeProfileSave(defaultProfileSave()));
  const stored = () => decodeItemSave(unhex(JSON.parse(storage.getItem(runKey)).it_e)).itemSlots;
  // Unicorn loadDataType(0): stored [a6,05,a9,20,a7] -> bag [a6,a9,a7]; writes dg_u, kg_h, it_e.
  seed({ kg_h: kgHex, dg_u: hex(new Uint8Array(RUN_SAVE_BYTES)), it_e: hex(encodeItemSave({ itemSlots: [0xa6, 0x05, 0xa9, 0x20, 0xa7] })) });
  await driver.start('new');
  assert.deepEqual(driver.order(), ['title-exit', 'reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'new']);
  assert.deepEqual(live.itemSlots, [166, 169, 167]);
  assert.deepEqual(stored(), [166, 169, 167], 'the fresh trio saved the seeded bag');
  await driver.start('gameinit'); // mode 3 = the mode-0 chain
  assert.deepEqual(live.itemSlots, [166, 169, 167]);
  // Unicorn loadDataType(1) with it_e + kg_h but no dg_u: isLoadGDExist false -> mode 0 -> [a8,a6].
  seed({ kg_h: kgHex, it_e: hex(encodeItemSave({ itemSlots: [0xa8, 0x11, 0xa6] })) });
  await driver.start('continue');
  assert.deepEqual(driver.order(), ['title-exit', 'continue:no-save->mode0', 'reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'new']);
  assert.deepEqual(live.itemSlots, [168, 166]);
  // No record: Item_createItem — an empty bag, and the trio is still written.
  storage.removeItem(runKey);
  live.itemSlots = [12];
  await driver.start('new');
  assert.deepEqual(live.itemSlots, []);
  assert.deepEqual(stored(), []);
  assert.deepEqual(errs, []);
  // The seeded key arms and passes the special-route gate (useItemIdEq 166: 37C9/69C9/109C9/155C9).
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [166, 169, 167];
  s.confirmItemUseSlot(0);
  assert.equal(s.evaluateCondition({ kind: 'cond', code: 12, operands: Uint8Array.from([166]), offset: 0 }, 0), true);
});

test('app seam [P3-C35]: installFreshRunBag copies the stored coll items, import landing filters 166..169', () => {
  // The real modular session seam installs on the shared host state; the
  // adapter's fresh-run bag lands through it (loadItemData @0x4e99c).
  const c = {
    canvas: { dataset: {} },
    renderer: { ctx: {} },
    patchPolicy: null,
    state: createRop3HostState(),
    rop3: { session: { game: { itemSlots: [1] }, world3Hooks: {}, profile: { endings: [] } } },
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    rop3ShellText: () => null,
    rop3ShellCatalog: () => null,
    rop3SafeSwitch: (fn) => { try { return fn(); } catch { return null; } },
    rop3CreatePlayer: () => ({}),
    rop3MissionPopDrain: () => {},
    stageRoP3Opening: () => {},
    startRoP3Run: async () => {},
    rop3OpenCollection: () => 'collection',
    rop3OpenTitleLeaf: () => 'leaf',
    rop3OpenFront: () => 'front',
    rop3CloseFront: () => 'closed',
  };
  createRop3SessionBridgeHost(c);
  const seam = c.state.session.sessionObj;
  assert.equal(typeof seam.installFreshRunBag, 'function', 'installFreshRunBag in rop3Session');
  seam.installFreshRunBag([166, 169]);
  assert.deepEqual([...c.rop3.session.game.itemSlots], [166, 169]);
  seam.installFreshRunBag(null);
  assert.deepEqual([...c.rop3.session.game.itemSlots], []);
  assert.match(artSavesSrc, /if \(Array\.isArray\(raw\)\) g\.itemSlots = raw\.filter\(isCollItemRop3\);/);
  const start = artSavesSrc.indexOf('function importRoP3RunRecordImpl');
  const end = artSavesSrc.indexOf('\n}\n', start);
  assert.ok(start > 0 && end > start, 'importRoP3RunRecordImpl present');
  const imp = artSavesSrc.slice(start, end + 3);
  assert.doesNotMatch(imp, /0xa8/, 'no hand-typed coll range is left in the landing');
});

test('[P3-C26] native: loadDataType runs before the result card opens; the card key is lw3 only', () => {
  assert.equal(branchTarget(0x8f2e0), LOAD_DATA_TYPE, 'RestartQ 예: bl GameData_loadDataType(2) @0x8f2e0');
  assert.equal(branchTarget(0x8f2e8), 0x8e280, '... then b RestartSaved_OnMsgOpen @0x8f2e8');
  assert.equal(branchTarget(0x8f1dc), LOAD_DATA_TYPE, 'GameInit 예: bl GameData_loadDataType(3) @0x8f1dc');
  assert.equal(branchTarget(0x8f1e4), 0x8e1ec, '... then b InitComp_OnMsgOpen @0x8f1e4');
  assert.equal(u32(0x8e340), 0xe3a00003, 'InitComp_KeyPressed: mov r0,#3 @0x8e340');
  assert.equal(branchTarget(0x8e348), SET_LOAD_WHAT, 'InitComp_KeyPressed: b LoadFrame_setLoadWhat @0x8e348');
  assert.equal(u32(0x8e378), 0xe3a00003, 'RestartSaved_KeyPressed: mov r0,#3 @0x8e378');
  assert.equal(branchTarget(0x8e380), SET_LOAD_WHAT, 'RestartSaved_KeyPressed: b LoadFrame_setLoadWhat @0x8e380');
});

test('[P3-C26] title adapter: GameInit 예 calls confirm:gameinit:save before InitComp; a refused prepare returns to the start menu', () => {
  const calls = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => calls.push(t),
      titleHasSave: () => true,
      titleOnPhase() {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK');
  title.handleKey('OK');
  while (title.status().startSel !== 4) title.handleKey('down');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'gameinit');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'message:initComp');
  assert.deepEqual(calls, ['confirm:gameinit:save'], 'GameInit 예 persists before InitComp opens');
  assert.equal(title.handleKey('OK'), 'confirm-gameinit');
  assert.deepEqual(calls, ['confirm:gameinit:save', 'confirm:gameinit:yes']);

  const refused = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => { if (t.endsWith(':save')) throw new Error('corrupt store'); },
      titleHasSave: () => true,
      titleOnPhase() {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  refused.mount();
  refused.handleKey('OK');
  refused.handleKey('OK');
  while (refused.status().startSel !== 4) refused.handleKey('down');
  refused.handleKey('OK');
  refused.handleKey('left');
  assert.equal(refused.handleKey('OK'), 'confirm-seam-refused');
  assert.equal(refused.status().phase, 'start');
  assert.equal(refused.status().seamBlocked, true);
});

test('[P3-C26] run driver: prepare() persists loadDataType(2|3); start() after it is lw3 only', async () => {
  const base = memStorage();
  let writes = 0;
  const counted = {
    getItem: (k) => base.getItem(k),
    setItem: (k, v) => { writes += 1; base.setItem(k, v); },
    removeItem: (k) => base.removeItem(k),
  };
  const runKey = 'roomofprey3.save.run';
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => Number.parseInt(h, 16));
  const live = { itemSlots: [12, 34] };
  const profile = {
    ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0,
  };
  const session = {
    titleOnPhase: () => {},
    installFreshRunBag: (slots) => { live.itemSlots = [...slots]; },
    installRunSave: (decoded) => { live.itemSlots = decoded.item.itemSlots.filter((t) => isCollItemRop3(t)); },
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: { ...profile }, item: { itemSlots: live.itemSlots } }),
    foldPlaytimeForSave: () => {},
  };
  const saves = createRoP3SavesAdapter({ storage: counted, session, publish: () => {} });
  const calls = [];
  const driver = createRoP3RunDriver({
    session,
    saves,
    resetRun: () => { calls.push('reset'); live.itemSlots = []; },
    dgReinit: () => { calls.push('dgReinit'); },
    newGame: () => { calls.push('opening'); return { mapId: 0 }; },
  });
  const seed = (env) => base.setItem(runKey, JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1, ...env }));
  const dgOld = hex(encodeRunSave({ ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), mapId: 9 }));
  const itOld = hex(encodeItemSave({ itemSlots: [0xa6, 0x05] }));

  // gameinit (mode 3): prepare() runs reset + coll-bag seed + fresh trio write BEFORE the card key
  seed({ kg_h: 'ab'.repeat(PROFILE_SAVE_BYTES), dg_u: dgOld, it_e: itOld });
  writes = 0;
  driver.prepare('gameinit');
  assert.deepEqual(driver.order(), ['reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it']);
  assert.equal(writes, 1, 'loadDataType(3) persisted before InitComp opens');
  const storedGi = JSON.parse(base.getItem(runKey));
  assert.notEqual(storedGi.kg_h, 'ab'.repeat(PROFILE_SAVE_BYTES), 'kg_h wiped and rewritten');
  assert.equal(decodeRunSave(unhex(storedGi.dg_u)).mapId, 0, 'dg_u reset to map 0');
  assert.deepEqual(decodeItemSave(unhex(storedGi.it_e)).itemSlots, [166], 'coll item 166 preserved');
  assert.equal(createRoP3SavesAdapter({ storage: counted, session, publish: () => {} }).hasRunSave(), true);
  await driver.start('gameinit');
  assert.deepEqual(driver.order(), ['reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'title-exit', 'new']);
  assert.equal(writes, 1, 'InitComp key performs lw3 only — no second write');
  assert.deepEqual(calls, ['reset', 'opening']);

  // restart (mode 2): prepare() runs dgReinit + loadRun(full:false) + write(withKg:false) BEFORE the card key
  const kgSeed = hex(encodeProfileSave(defaultProfileSave()));
  seed({ kg_h: kgSeed, dg_u: dgOld, it_e: itOld });
  writes = 0;
  calls.length = 0;
  driver.prepare('restart');
  assert.deepEqual(driver.order(), ['dg-reinit', 'loadRun:restart', 'write:dg+it']);
  assert.equal(writes, 1, 'loadDataType(2) persisted before RestartSaved opens');
  const storedRs = JSON.parse(base.getItem(runKey));
  assert.equal(storedRs.kg_h, kgSeed, 'mode 2 keeps kg_h byte-identical');
  assert.deepEqual(decodeItemSave(unhex(storedRs.it_e)).itemSlots, [166]);
  assert.equal(decodeRunSave(unhex(storedRs.dg_u)).mapId, 0, 'dg_u reset from map 9 to map 0');
  await driver.start('restart');
  assert.deepEqual(driver.order(), ['dg-reinit', 'loadRun:restart', 'write:dg+it', 'title-exit', 'new']);
  assert.equal(writes, 1, 'RestartSaved key performs lw3 only — no second write');
  assert.deepEqual(calls, ['dgReinit', 'opening']);

  // fail closed when no stored run exists
  base.removeItem(runKey);
  assert.throws(() => driver.prepare('restart'), /no stored run/);
  assert.equal(driver.prepared(), null);

  // legacy start('gameinit') without prepare() still runs the full chain
  await driver.start('gameinit');
  assert.deepEqual(driver.order().slice(0, 2), ['title-exit', 'reset:wipe-meta']);
});

test('[P3-C49] title adapter: entering Start observes start; CLR from Start observes start-cancel then menu', () => {
  const phases = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: (ph) => phases.push(ph),
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  assert.deepEqual(phases, ['title']);
  title.handleKey('OK');
  assert.deepEqual(phases, ['title', 'menu']);
  title.handleKey('OK');
  assert.deepEqual(phases, ['title', 'menu', 'start']);
  assert.equal(title.handleKey('CLR'), 'dismiss');
  assert.deepEqual(phases, ['title', 'menu', 'start', 'start-cancel', 'menu']);
});

test('[SB-13: TS-21 / back tap / touch SFX] StartMenu_KeyPressed drops CLR on a moving paper; act 15000 is -16; touch moves play SM_PlayEff(0,0)', async () => {
  const phases = []; const sfx = []; let ready = false;
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8')));
  const title = createRoP3HostAdapters({
    session: { titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: (ph) => phases.push(ph),
      titleReadData: () => ({ hasKg: false }), titleTouchSfx: (id) => sfx.push(id) },
    titleNative: { paint() {}, key: () => 'menu', paintMenu() {}, resetMenu() {}, paintStart() {}, openStart() {}, startMoved() {}, startReady: () => ready },
    touch: () => layouts, publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK'); // Title_KeyPressed (native seam returns 'menu') -> main menu
  const r1 = ROP3_MAINMENU_ROWS[1].rect;
  // MainMenu_Render 0x70edc consumes the point after the paint, not at DOWN.
  assert.equal(title.handlePointer(r1.x + 38, r1.y + 13), 'touch-pending');
  assert.equal(title.status().menuSel, 0);
  await title.tick();
  assert.equal(title.status().menuSel, 1);
  assert.deepEqual(sfx, [0], 'MainMenu_checkTouchPoint SM_PlayEff(0,0) @0x70b78');
  title.handleKey('up');
  assert.deepEqual(sfx, [0], 'key moves are silent (no SM_PlayEff caller in the key arms)');
  title.handleKey('OK'); // row 0 -> StartMenu_OnMsgOpen(1)
  assert.equal(phases.at(-1), 'start');
  assert.equal(title.handleKey('CLR'), 'paper-moving', 'StartMenu_KeyPressed @0x8ee40-@0x8ee50: isMovingPaperMot first');
  assert.equal(phases.at(-1), 'start', 'no loaded-BGM restore, no MainMenu_OnMsgOpen(0)');
  assert.equal(title.handlePointer(118, 229), 'touch-pending', 'StartMenu_Render @0x8ebd8 retains the point while paperMot != 0x11');
  assert.equal(title.status().startSel, 0);
  await title.tick();
  assert.equal(title.status().startSel, 0, 'a blocked render does not consume the point');
  ready = true;
  await title.tick();
  assert.equal(title.status().startSel, 2, 'row 2 (act 15003), cursor 0 -> 2');
  assert.deepEqual(sfx, [0, 0], 'StartMenu_checkTouchPoint SM_PlayEff(0,0) @0x8eb7c');
  assert.equal(title.handlePointer(215, 111), 'touch-pending', 'act 15000 waits for the render tail');
  await title.tick();
  assert.deepEqual(phases.slice(-2), ['start-cancel', 'menu'], 'the -16 arm: loaded-BGM restore, then MainMenu_OnMsgOpen(0)');
  assert.deepEqual(sfx, [0, 0], 'the back tap plays nothing');
  title.handleKey('OK'); // main cursor survived (MainMenu_OnMsgOpen(0) skips initVal) -> start again
  assert.equal(phases.at(-1), 'start');
  assert.equal(title.handleKey('CLR'), 'dismiss', 'settled paper: CLR runs the -16 arm');
  assert.deepEqual(phases.slice(-2), ['start-cancel', 'menu']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-minigames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-minigames", async () => {
      const parseSpriteRecord3 = __imp_1_parseSpriteRecord3;
/** Pack 3 (검은방 3) minigame NATIVE-PARITY regressions.
 *
 *  Gold standard: tools/rop-audit/rop3-minigame-cpu.py runs the shipped
 *  guest's MiniGame_Initialize / KeyPressed / KeyReleased / Render (Process →
 *  checkTouchPoint → KeyProc → per-slot renderer → DrawPopUp) under Unicorn
 *  for all 16 slots and writes tests/fixtures/rop3-parity-minigames/
 *  native-traces.json. Every frame pins the gState bytes, ctx timer words,
 *  popup byte, latched _iKeyCode, _lMouseCTime≠0, SM_PlayEff count, the
 *  GameData_setSwitchEvent write, and a digest of the FULL leaf draw-call
 *  stream; each trace pins its UM_Rand (lo,hi) sequence. The port
 *  (src/packs/rop3/domain/minigames/native.js) must reproduce all of it.
 *
 *  Mismatches this pass fixed (all proven by the replay; cited inline):
 *   - P3-PUZZLE-SEVENTH-ROW   PUZ_GROUP has 7 rows; Initialize draws UM_Rand(0,6) (0x7e4b0)
 *   - P3-ANA-RANDOM-UNIQUE    Ana_CreateNumber k3 rescans k0..k2 (0x7a298..0x7a308)
 *   - P3-DIGI-UNIQUE          CreateRanNum rescans ALL earlier digits (0x7a45c..0x7a484)
 *   - P3-DIGI-PHASE / INTRO   phase −1 during the intro, input opens at 8+5·len (0x7c480 tail)
 *   - P3-DIGI-RENDER-*        lamps 19×19 @+(10,11) 0xfff5b0, imb by Digi_Render, strip at Y[4]
 *   - P3-ANA-Y-TABLE/CURSOR-X/DPY   Y = 0xa8150, cursor on SelX, y += Map_getDPY
 *   - P3-GRASP-*              header child 28, 0x2a2924 131² backing, HSB held/cursor, letter
 *                             overlay, 3 cursor rects, swap stage 2→1→0 with held cleared
 *   - P3-LIGHT/CAL/RULE/PUZZLE render   native tables + GUI back button (child 0x1c)
 *   - P3-GAUGE-END-PHASE      decay in Press_Release_draw, expiry at remaining<=0 in drawTimer
 *   - P3-MINI-SCREEN-DIM      full-LCD DM_FillRectAlphaRGB 60 %, no top band/HUD
 *   - P3-MINI-POPUP-BANK      DrawPopUp reads t/T_TOUCH_MINI (bank 0xb, _isTouchPhone=1)
 *   - P3-MINI-KEY-LATCH       one latched key per frame; KeyReleased clears; non-consumed keys stay latched
 *   - P3-MINI-TOUCH           checkTouchPoint writes (Ana disarm, Digi halfword @+0x18) + popup release
 *   - P3-MINI-EFFECT-PIXELS   GM_DrawEffect(Clip) pixels: blend0/alpha255 is the plain RotateClip copy (full green)
 *   - P3-MINI-POPUP-TEXT-PIXELS  DrawPopUp text = exact glyph walk + 9-offset outline (was a 4-offset approximation)
 *   - P3-MINI-DOUBLE-BACKDROP rooms 3/0xd/0x30: GM_LoadDoubleImage row + mirrored row (was the plain record)
 *   - P3-MINI-WALL-CLOCK      timers read MC_knlCurrentTime: real elapsed ms, not +50 per slice
 *   - P3-MINI-ROOM-TIMER      drawTimer(1) strip painted in frame order (was a host placeholder)
 *  Pixel gold standards: rop3-minigame-cpu.py --effects / --text / --double over
 *  effect-cases.json (tools/rop-audit/rop3-minigame-effect-cases.mjs).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = resolve(__TESTS_DIR, '..');
const NATIVE = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const FIXTURE = resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/native-traces.json');
const frameLoopHostSrc = readFileSync(resolve(ROOT, 'src/packs/rop3/adapters/frame-loop.js'), 'utf8');
const fx = JSON.parse(readFileSync(FIXTURE, 'utf8'));
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };

const linked = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/linked-text.json'), 'utf8'));
const banks = { 4: linked.banks['t/T_MINI'].entries.map((e) => e.text), 11: linked.banks['t/T_TOUCH_MINI'].entries.map((e) => e.text) };
const texts = (b, i) => banks[b][i];

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const digest = (ops) => createHash('sha256').update(JSON.stringify(sorted(ops))).digest('hex').slice(0, 20);

function replay(t) {
  const log = t.rands; let ri = 0; const rngErr = [];
  const rng = (lo, hi) => { const e = log[ri++]; if (!e || e[0] !== lo || e[1] !== hi) rngErr.push([ri - 1, e, lo, hi]); return e ? e[2] : lo; };
  const s = N.createNative(t.slot, { answer: t.analog, rng, nowMs: t.now0, backImgIdx: t.back, dpy: 45, showY: t.showY, touch: 1 });
  const view = (ops) => ({
    st: N.gStateBytes(s).map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)),
    popup: s.done ? 'exit' : s.popup,
    timer: s.done ? null : (s.timer ? [s.timer.durationMs, s.timer.startMs, s.timer.accumMs, s.timer.paused ? 1 : 0] : [0, 0, 0, 0]),
    key: s.done ? null : s.keyCode, mouse: s.mouseCTime ? 1 : 0, sfx: s.sfxCount | 0,
    sw: s.done && s.exitSwitch !== 0xff ? [[s.exitSwitch, 1]] : [],
    ops: ops ? digest(ops) : null, n: ops ? ops.length : null,
  });
  const nat = (f) => ({
    st: f.st.map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)),
    popup: f.popup, timer: f.popup === 'exit' ? null : f.timer, key: f.key, mouse: f.mouse, sfx: f.sfx, sw: f.sw, ops: f.ops, n: f.n,
  });
  const init = view(null);
  assert.deepEqual([init.st, init.popup, init.timer], [t.init.st.map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)), t.init.popup, t.init.timer], `slot ${t.slot} seed ${t.seed} init`);
  let prev = t.now0;
  t.frames.forEach((f, i) => {
    s.nowMs = prev;
    for (const e of f.ev) {
      if (e[0] === 'press') N.nativeKeyPressed(s, e[1]);
      else if (e[0] === 'release') N.nativeKeyReleased(s);
      else s.pendingAct = e[1];
    }
    const ops = N.nativeFrame(s, f.now, texts);
    prev = f.now;
    assert.deepEqual(view(ops), nat(f), `slot ${t.slot} seed ${t.seed} frame ${i} (events ${JSON.stringify(f.ev)})`);
  });
  assert.deepEqual(rngErr, [], `slot ${t.slot} seed ${t.seed}: UM_Rand (lo,hi) sequence`);
  assert.equal(ri, log.length, `slot ${t.slot} seed ${t.seed}: UM_Rand call count`);
}

test('fixture was generated from the reviewed guest3.arm32', requiresNative, () => {
  assert.equal(createHash('sha256').update(readFileSync(NATIVE)).digest('hex'), fx.binary_sha256);
});

for (let slot = 0; slot < 16; slot += 1) {
  test(`slot ${slot}: every Unicorn frame (state, timer, popup, latch, rng, exit switch, leaf draw stream) matches`, () => {
    const ts = fx.traces.filter((t) => t.slot === slot);
    assert.ok(ts.length >= 4);
    for (const t of ts) replay(t);
  });
}

test('fixture coverage: every slot reaches its native exits (both verdict bits where they exist)', () => {
  const seen = new Map();
  for (const t of fx.traces) for (const f of t.frames) for (const [b] of f.sw) seen.set(b, true);
  for (const b of [51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 69, 70, 71, 72, 73, 74]) assert.ok(seen.has(b), `switch ${b} earned in the traces`);
  assert.ok(fx.traces.reduce((n, t) => n + t.frames.length, 0) > 8000);
});

test('DM_ChangeHSB @0x3b0b8: all 65,536 565 words match the native for the minigame (h,s,b)', () => {
  for (const [k, v] of Object.entries(fx.hsb)) {
    const [h, s, b] = k.split(',').map(Number);
    const out = new Uint16Array(65536);
    for (let w = 0; w < 65536; w += 1) out[w] = changeHsb565(w, h, s, b);
    assert.equal(createHash('sha256').update(Buffer.from(out.buffer)).digest('hex'), v.sha, `HSB ${k}`);
    for (const [w, o] of Object.entries(v.sample)) assert.equal(changeHsb565(Number(w), h, s, b), o);
  }
});

test('P3-ANA-RANDOM-UNIQUE: MiniGame_Ana_CreateNumber @0x7a194 rand sequence and key for 600 native runs', () => {
  for (const t of fx.anaKey) {
    let i = 0;
    const key = roP3AnalogKeyFromRng((lo, hi) => { const e = t.log[i++]; assert.deepEqual([lo, hi], [e[0], e[1]]); return e[2]; });
    assert.equal(i, t.log.length);
    assert.deepEqual(key, t.key);
  }
});

/* ------------------------------------------------- pinned native words -- */
function elf() {
  const buf = readFileSync(NATIVE);
  const phoff = buf.readUInt32LE(0x1c); const phnum = buf.readUInt16LE(0x2c); const phent = buf.readUInt16LE(0x2a);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) === 1) segs.push({ off: buf.readUInt32LE(o + 4), va: buf.readUInt32LE(o + 8), sz: buf.readUInt32LE(o + 16) });
  }
  const at = (va) => { const s = segs.find((g) => va >= g.va && va < g.va + g.sz); return s.off + va - s.va; };
  return { word: (va) => buf.readUInt32LE(at(va)), byte: (va) => buf[at(va)], s16: (va) => buf.readInt16LE(at(va)) };
}

test('pinned words: PUZ_GROUP seven rows + UM_Rand(0,6); Ana tables; DIM 0x3c; touch bank 0xb', requiresNative, () => {
  const { word, byte, s16 } = elf();
  assert.equal(word(0x7e4b0), 0xe3a01006, 'mov r1,#6 → UM_Rand(0,6)');
  for (let r = 0; r < 7; r += 1) assert.deepEqual(Array.from({ length: 9 }, (_, i) => byte(0xa04cc + 9 * r + i)), [...N.PUZ_GROUP[r]]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => s16(0xa8150 + 2 * i)), [...N.ANALOG_Y], '_iAnalog_Y (GOT+0xc80 → 0xa8150)');
  assert.deepEqual([0, 1, 2].map((i) => s16(0xa8148 + 2 * i)), [...N.ANALOG_SELX]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa816c + 2 * i)), [...N.LIGHT_X]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa8178 + 2 * i)), [...N.LIGHT_Y]);
  assert.deepEqual([0, 1, 2, 3].map((i) => s16(0xa8184 + 2 * i)), [...N.DIGIT_X]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa818c + 2 * i)), [...N.DIGIT_Y]);
  assert.equal(word(0x7de84), 0xe3a0c03c, 'MiniGame_Render dim: mov ip,#0x3c (60 %)');
  assert.equal(word(0x7ade8), 0x13a0700b, 'DrawPopUp: movne r7,#0xb (touch bank)');
});

/* ------------------------------------------------- host input seam ------ */
test('P3-MINI-KEY-LATCH: MiniGame_KeyPressed latches only while NOKEY; the frame KeyProc consumes it; release clears', () => {
  let s = createMiniGame(13, { nowMs: 0, texts });
  s = miniFrame(miniKeyPressed(s, KEY.OK), 50).state;            // intro closes
  assert.equal(s.popup, 'play');
  s = miniKeyPressed(s, KEY.DOWN); s = miniKeyPressed(s, KEY.DOWN); // two keys before one frame
  s = miniFrame(s, 100).state;
  assert.equal(s.cursor, 1, 'only the first latched key survives (0x7d758 streq)');
  s = miniKeyPressed(s, 0x37);                                     // a key Ana ignores is still consumed (0x7d8b4)
  s = miniFrame(s, 150).state;
  assert.equal(s.keyCode, N.NOKEY);
  let i = miniFrame(miniKeyPressed(createMiniGame(13, { nowMs: 0 }), KEY.UP), 50).state; // non-gate key on the intro
  assert.equal(i.keyCode, KEY.UP, 'PopKeyProc returns 0 and KeyProc exits WITHOUT clearing the latch (0x7d7bc)');
  i = miniFrame(miniKeyPressed(i, KEY.OK), 100).state;
  assert.equal(i.popup, 'intro', 'the stuck key blocks the OK until a release');
  i = miniFrame(miniKeyPressed(miniKeyReleased(i), KEY.OK), 150).state;
  assert.equal(i.popup, 'play');
});

test('P3-MINI-KEY-LATCH: slots 6/7 bypass the latch — Press_KeyProc runs at the KeyPressed instant', () => {
  let s = miniKeyPressed(createMiniGame(6, { nowMs: 0 }), KEY.OK, 10);
  assert.equal(s.popup, 'play'); assert.equal(s.timer.paused, false); assert.equal(s.timer.startMs, 10);
  s = miniKeyPressed(s, KEY.OK, 20); s = miniKeyPressed(s, KEY.OK, 30);
  assert.equal(s.gauge, 12, 'two presses inside one frame both count');
});

test('P3-MINI-TOUCH: a tap is consumed by the next frame\'s checkTouchPoint; popup taps release + inject OK', () => {
  let s = createMiniGame(0, { answer: [1, 2, 3, 4], nowMs: 0 });
  s = miniFrame(miniTouch(miniKeyPressed(s, KEY.UP), -1), 50).state;
  assert.equal(s.popup, 'play', 'KeyReleased clears the stuck UP, KeyPressed(−5) closes the intro');
  s = miniFrame(miniTouch(s, 15003), 100).state;
  assert.deepEqual([s.cursor, s.cells[3], s.count], [3, 1, 1], 'zone 3: cursor := 3, armed := 0, OK toggles');
  let n = 0; const d = stepMiniGame(createMiniGame(4, { rng: (lo, hi) => lo + (n++ % (hi - lo + 1)) }), KEY.OK).state;
  const t = miniFrame(miniTouch(d, 15002), 50).state;
  assert.deepEqual([t.input[5], t.input[6]], [2, 0], 'Digi taps n≤5 fall into the Light arm: halfword write at gState+0x18');
});

/* ---------------------------------------------- pixels, backdrop, clock -- */

const manifest3 = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/manifest.json'), 'utf8'));
function decodePng(raw) {
  const w = raw.readUInt32BE(16), h = raw.readUInt32BE(20); assert.deepEqual([raw[24], raw[25]], [8, 6]);
  const idat = []; let o = 8;
  while (o < raw.length) { const n = raw.readUInt32BE(o), t = raw.subarray(o + 4, o + 8).toString(); if (t === 'IDAT') idat.push(raw.subarray(o + 8, o + 8 + n)); o += 12 + n; if (t === 'IEND') break; }
  const d = inflateSync(Buffer.concat(idat)), st = w * 4, px = new Uint8ClampedArray(w * h * 4); let p = 0;
  for (let y = 0; y < h; y += 1) {
    const f = d[p++];
    for (let x = 0; x < st; x += 1) {
      const i = y * st + x, a = x >= 4 ? px[i - 4] : 0, b = y ? px[i - st] : 0, c = x >= 4 && y ? px[i - st - 4] : 0; let r = d[p++];
      if (f === 1) r += a; else if (f === 2) r += b; else if (f === 3) r += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); r += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[i] = r & 0xff;
    }
  }
  return { width: w, height: h, px };
}
const stagedChild = (name, c) => {
  const rec = manifest3.records.find((r) => r.name === name), im = manifest3.images.find((i) => i.id === rec.imageIds[c]);
  return decodePng(readFileSync(resolve(ROOT, 'public', im.src.slice(1))));
};
function raster565(words, W = 240, H = 400) {
  const up5 = (v) => (v << 3) | (v >> 2), up6 = (v) => (v << 2) | (v >> 4), data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) { const w = words[i]; data.set([up5(w >> 11), up6((w >> 5) & 0x3f), up5(w & 0x1f), 255], i * 4); }
  return {
    canvas: { width: W, height: H }, save() {}, restore() {}, globalAlpha: 1,
    getImageData(x, y, w, h) { const out = new Uint8ClampedArray(w * h * 4); for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) { const sx = x + xx, sy = y + yy; if (sx >= 0 && sy >= 0 && sx < W && sy < H) out.set(data.subarray((sy * W + sx) * 4, (sy * W + sx) * 4 + 4), (yy * w + xx) * 4); } return { width: w, height: h, data: out }; },
    putImageData(img, x, y) { for (let yy = 0; yy < img.height; yy += 1) for (let xx = 0; xx < img.width; xx += 1) { const sx = x + xx, sy = y + yy; if (sx >= 0 && sy >= 0 && sx < W && sy < H) data.set(img.data.subarray((yy * img.width + xx) * 4, (yy * img.width + xx) * 4 + 4), (sy * W + sx) * 4); } },
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      const n = Number.parseInt(String(this.fillStyle).slice(1), 16), wd = (((n >> 19) & 31) << 11) | (((n >> 10) & 63) << 5) | ((n >> 3) & 31);
      for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) if (xx >= 0 && yy >= 0 && xx < W && yy < H) data.set([up5(wd >> 11), up6((wd >> 5) & 0x3f), up5(wd & 0x1f), 255], (yy * W + xx) * 4);
    },
    drawImage() { throw new Error('pixel leaves never fall back to drawImage'); },
    bytes() { const o = Buffer.alloc(W * H * 2); for (let i = 0; i < W * H; i += 1) o.writeUInt16LE(((data[i * 4] >> 3) << 11) | ((data[i * 4 + 1] >> 2) << 5) | (data[i * 4 + 2] >> 3), i * 2); return o; },
  };
}
function seedWords(seed, n = 240 * 400) { // the CPU tool's LCG seed framebuffer
  const out = new Uint16Array(n); let x = seed >>> 0;
  for (let i = 0; i < n; i += 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; out[i] = x >>> 16; }
  return out;
}

test('P3-MINI-EFFECT-PIXELS: every GM_DrawEffect(Clip) leaf the minigames emit (97 shapes, HSB included) is pixel-exact vs the ORIGINAL on a 565 framebuffer', () => {
  const cases = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).cases;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-native.json'), 'utf8'));
  assert.equal(nat.results.length, cases.length);
  const words = seedWords(nat.seed);
  assert.equal(createHash('sha256').update(Buffer.from(words.buffer)).digest('hex'), nat.seedSha256, 'seed framebuffer is the one the native run used');
  const imgs = new Map(); const img = (src, c) => { const k = `${src}:${c}`; if (!imgs.has(k)) imgs.set(k, stagedChild(src, c)); return imgs.get(k); };
  let bad = 0; const fails = [];
  cases.forEach((cs, i) => {
    const ctx = raster565(words);
    const { slot: _s, hsb, ...op } = cs;
    const draws = [...(hsb ? [{ k: 'hsb', src: cs.src, c: cs.c, h: hsb[0], s: hsb[1], b: hsb[2] }] : []), op];
    const assets = { images: { [cs.src]: Object.assign([], { [cs.c]: img(cs.src, cs.c) }) } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot: cs.slot, draws }, assets, { makeTemp: () => null });
    const got = createHash('sha256').update(ctx.bytes()).digest('hex');
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot: cs.slot, draws }, assets, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), got, 'batched frame == per-leaf readback');
    if (got !== nat.results[i].sha256) { bad += 1; if (fails.length < 6) fails.push(`${cs.src}[${cs.c}] ${cs.k} mir${cs.mir} rot${cs.rot} blend${cs.blend} a${cs.alpha255} hsb${hsb}`); }
  });
  assert.equal(bad, 0, `effect pixel mismatches:\n${fails.join('\n')}`);
});


test('P3-MINI-POPUP-TEXT-PIXELS: every DrawPopUp title/body string (HF_DrawTextOutlineH2 / HF_DrawTextAnchorH2, touch bank) is pixel-exact vs the ORIGINAL', () => {
  const fxp = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).texts;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/text-native.json'), 'utf8'));
  assert.equal(nat.results.length, fxp.length);
  const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/font-glyphs.json'), 'utf8')));
  const assets = { font: { font }, texts: { 't/T_MINI': banks[4], 't/T_TOUCH_MINI': banks[11] } };
  const words = seedWords(nat.seed); const fails = [];
  fxp.forEach((cs, i) => {
    const ctx = raster565(words);
    const { color, slot, popup, ...op } = cs;
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot, draws: [{ k: 'color', rgb: color }, op] }, assets, { makeTemp: () => null });
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot, draws: [{ k: 'color', rgb: color }, op] }, assets, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), createHash('sha256').update(ctx.bytes()).digest('hex'), 'batched == unbatched');
    if (createHash('sha256').update(ctx.bytes()).digest('hex') !== nat.results[i].sha256) fails.push(`slot ${slot} ${popup} ${op.k} [${op.text}] ${JSON.stringify(banks[op.text[0]][op.text[1]])}`);
  });
  assert.deepEqual(fails, []);
});

test('P3-MINI-DOUBLE-BACKDROP: rooms 3/0xd/0x30 load GM_LoadDoubleImage (row + mirrored row, 2W wide) and the painter draws exactly that', requiresNative, () => {
  const { word } = elf();
  assert.equal(word(0x76fe8), 0xe3540003, 'Map_loadMapImage: cmp r4,#3'); assert.equal(word(0x76fec), 0x1354000d, 'cmpne r4,#0xd');
  assert.equal(word(0x77054), 0xe3540030, 'cmp r4,#0x30 -> GM_LoadDoubleImage'); assert.equal(word(0x77004) >>> 24, 0xeb, 'bl GM_LoadDoubleImage');
  assert.equal(word(0x5c374), 0xe5621001, 'GM_LoadDoubleImageResID: strb r1,[r2,#-1]! (the reversed second half)');
  const fxd = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/double-image.json'), 'utf8')).double;
  for (const r of fxd) {
    const raw = readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', r.file));
    assert.equal(createHash('sha256').update(raw).digest('hex'), r.recordSha256);
    const W = raw.readUInt16LE(2), H = raw.readUInt16LE(4), off = 6 + 2 * raw[1];
    const pal = Array.from({ length: raw[1] }, (_, i) => raw.readUInt16LE(6 + 2 * i));
    const dbl = Buffer.alloc(2 * W * H);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const v = raw[off + y * W + x]; dbl[y * 2 * W + x] = v; dbl[y * 2 * W + 2 * W - 1 - x] = v; }
    assert.equal(createHash('sha256').update(dbl).digest('hex'), r.indexSha256, `${r.name}: row + mirrored row == the original's buffer`);
    // painter: the 2W image centred at (ox, oy) anchor 0x12, second half mirrored
    const img = stagedChild(r.name, 0);
    const fb = new Uint16Array(240 * 400); let T = { tx: 0, ty: 0, sx: 1 };
    const ctx = { canvas: { width: 240, height: 400 }, save() { this._s = { ...T }; }, restore() { T = this._s; }, globalAlpha: 1,
      translate(x, y) { T.tx += x * 1; T.ty += y; }, scale(sx) { T.sx *= sx; }, fillRect() {},
      drawImage(im, x, y) {
        for (let v = 0; v < im.height; v += 1) for (let u = 0; u < im.width; u += 1) {
          const i = (v * im.width + u) * 4; if (!im.px[i + 3]) continue;
          const dx = T.sx > 0 ? T.tx + x + u : T.tx - 1 - (x + u), dy = T.ty + y + v;
          if (dx >= 0 && dy >= 0 && dx < 240 && dy < 400) fb[dy * 240 + dx] = ((im.px[i] >> 3) << 11) | ((im.px[i + 1] >> 2) << 5) | (im.px[i + 2] >> 3);
        }
      } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot: 1, roomImage: r.name, roomDouble: true, draws: [{ k: 'img', src: 'room', c: 0, x: 120, y: 200, anchor: 0x12 }] }, { images: { [r.name]: [img] } }, { makeTemp: () => null });
    let bad = 0; const left = 120 - W, top = 200 - (H >> 1);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < 2 * W; x += 1) {
      const dx = left + x, dy = top + y; if (dx < 0 || dx >= 240 || dy < 0 || dy >= 400) continue;
      const wd = pal[dbl[y * 2 * W + x]]; if (wd === 0 || wd === 0xf81f) continue;
      if (fb[dy * 240 + dx] !== wd) bad += 1;
    }
    assert.equal(bad, 0, `${r.name}: painted double backdrop pixels`);
  }
});

test('P3-MINI-WALL-CLOCK: MiniGame_TimerSet/TimerPause and GameFrame_drawTimer read MC_knlCurrentTime; the host accrues real elapsed ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at, target) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, target, `bl @${at.toString(16)}`); };
  bl(0x7919c, 0x938e4); bl(0x79134, 0x938e4); bl(0x79144, 0x938e4);
  const app = frameLoopHostSrc;
  assert.match(app, /const miniDt = clock\.hasWall \? clock\.wallDt : clock\.rawDt;/, 'the minigame ctx clock takes MC_knlCurrentTime; its own pump never takes the room show anchor');
  assert.match(app, /mini\.wallPendingMs = \(mini\.wallPendingMs \?\? 0\) \+ miniDt/, 'the pump feeds the native wall delta');
  assert.match(app, /mini\.clockMs \+= wallMs;/, 'the mini frame advances by the real elapsed ms (not +50)');
  assert.match(app, /sessionObj\.minigameAdvanceClock\(sliceWallMs\)/, 'the room clock under the minigame accrues the room frame slice');
});

test('P3-ROOM-WALL-CLOCK: GameFrame chapter/R timers read MC_knlCurrentTime; the room-idle VM tick gets the slice\'s real ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, 0x938e4, `bl MC_knlCurrentTime @${at.toString(16)}`); };
  for (const at of [0x50110, 0x50120, 0x501c4, 0x51c70, 0x51c9c, 0x4fe18, 0x4fe28, 0x4fe7c]) bl(at); // TimerPause/TimerOn/drawTimer/RTimerPause/RTimerOn
  const app = frameLoopHostSrc;
  assert.match(app, /frame\.roomWallPendingMs = \(frame\.roomWallPendingMs \?\? frame\.roomWallFracMs\) \+ clock\.wallDt/, 'the pump accrues the native wall delta');
  assert.match(app, /const sliceWallMs = pendingMs === null \? 50 : Math\.floor\(pendingMs\)/, 'integer ms (MC_knlCurrentTime), the fraction carries');
  assert.match(app, /frame\.roomWallPendingMs = undefined;/, 'consumed every slice (paused waits are never charged later)');
  csvSliceTickPin(app);
});

test('P3-SELECT-PLAYTIME-WALL-CLOCK: the select countdown and the play clock read MC_knlCurrentTime; both accrue real whole ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, 0x938e4, `bl MC_knlCurrentTime @${at.toString(16)}`); };
  for (const at of [0x428c8, 0x428e4, 0x42a1c, 0x48ec0, 0x48eec]) bl(at); // EventMgr_STimerPause/On, drawSTimer
  for (const at of [0x4fcc4, 0x4fd04, 0x4fd3c]) bl(at);                   // GameFrame_PlaytimePause/Start
  const app = frameLoopHostSrc;
  assert.match(app, /const playMs = Math\.floor\(playPend\);\s*\n\s*frame\.playWallPendingMs = playPend - playMs;/, 'integer ms, fraction carried');
});

/** Room-idle VM tick: the GameFrame_Process slice gets the real slice ms. */
function csvSliceTickPin(app) {
  const start = app.indexOf('async function rop3HandleRoomOrTimedSlice');
  assert.ok(start > 0, 'rop3HandleRoomOrTimedSlice present');
  const body = app.slice(start, app.indexOf('\nasync function ', start + 10));
  assert.match(body, /session\.tick\(slice\.sliceWallMs\);/, 'the room-idle tick advances the VM clock by the real ms');
}

test('P3-SELECT-DRAW-CLOCK: production select frames accrue the STimer draw interval, not the pump slice', async () => {
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18 samples MC_knlCurrentTime and
  // accrues elapsed = bank + now - start from the CURRENT draw (bl pins in
  // P3-SELECT-PLAYTIME-WALL-CLOCK above). This behavioral check drives the
  // production host slice (rop3GameSlice extracted from src/app.js) with a
  // slow second draw: key 990, pumps 1000/1050, draws 1010/1101 must accrue
  // 20 then 111 ms. Charging the 50 ms pump slice instead gives 20/70 ms.
  const hex = '5a0a012c2d2e01'; // op90 10 s, the shipped ms/SCR_M_01 shape
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  const wall = { now: 990 };
  const painted = [];
  const noop = () => {};
  const c = {
    canvas: { dataset: {} },
    state: createRop3HostState(),
    rop3: { session, stepMainFrame: noop, prepareDialogueFaces: async () => {}, prepareBattleArt: async () => true, paintBattleFrame: noop },
    gate: { isCurrent: () => true },
    token: 1,
    nowMs: () => wall.now,
    drainRoP3Audio: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PaintRoomAndDialogue: async () => {},
    rop3PublishWorld3Dispatch: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
    rop3MissionPopSlice: noop,
    rop3PublishIdleNav: noop,
    rop3ResetWorldNav: noop,
    syncRoP3SelectMount: (snap) => { c.state.frame.selectMounted = snap.wait === 'select'; },
  };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    select: { status: () => ({ mounted: true }), paint: (ms, now) => painted.push([ms, now]) },
    audio: { poll: noop },
    saves: {},
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  createRop3FrameLoopHost(c);
  // EventMgr_KeyPressed @0x49850-@0x49860: the first UP/DOWN stores row 0 and
  // restarts the paused EventMgr_STimer AT THE KEY EVENT (MC_knlCurrentTime).
  session.moveSelectCursor(1);
  assert.equal(session.startSelectTimerAt(990), true, 'the key-event STimer start lands at 990');
  const pumps = [1000, 1050];
  const draws = [1010, 1101];
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    c.state.frame.roomWallPendingMs = wallDt;
    c.state.frame.playWallPendingMs = (c.state.frame.playWallPendingMs ?? 0) + wallDt;
    c.state.frame.pumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await c.rop3GameSlice();
    assert.equal(c.canvas.dataset.rop3HostError, undefined);
  }
  assert.deepEqual(painted.map(([ms]) => ms), [50, 50], 'each admitted pump slice paints one select frame');
  assert.deepEqual(painted.map(([, now]) => now), [1010, 1101], 'the select painter reads the same draw-time wall sample the VM banks');
  assert.equal(session.select.timerElapsedMs, 111, 'slow draw accrues 1101 - 990 = 111 ms, not 70');
  assert.equal(session.select.displaySeconds, 9);
  assert.equal(session.select.closePhase, 0);
});

test('P3-MINI-SPRITE-PIXELS: every Press/Release SP_drawSprite(s/SPR_MINI_06_1) cell (action 0: 4, action 1: 25) is pixel-exact vs the ORIGINAL', () => {
  const cases = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).sprites;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/sprite-native.json'), 'utf8'));
  assert.equal(cases.length, 29); assert.equal(nat.results.length, cases.length);
  const sj = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const raw = sj.sprites.find((x) => x.name === 's/SPR_MINI_06_1' && x.payloadHex);
  const rec = parseSpriteRecord3(Uint8Array.from(raw.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), raw.name);
  const n = manifest3.records.find((r) => r.name === 'i/MGR_MINI_06_1').imageIds.length;
  const cells = Array.from({ length: n }, (_, c) => stagedChild('i/MGR_MINI_06_1', c));
  const words = seedWords(nat.seed); const fails = [];
  cases.forEach((cs, i) => {
    assert.equal(cs.frame, nat.results[i].ret, 'SP_drawSprite returns the drawn (clamped) cell');
    const ctx = raster565(words);
    const { slot, ...op } = cs;
    const sa = { sprites: { 's/SPR_MINI_06_1': rec }, spriteImages: { 's/SPR_MINI_06_1': cells } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot, draws: [op] }, sa, { makeTemp: () => null });
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot, draws: [op] }, sa, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), createHash('sha256').update(ctx.bytes()).digest('hex'), 'batched == unbatched');
    if (createHash('sha256').update(ctx.bytes()).digest('hex') !== nat.results[i].sha256) fails.push(`a${op.a} f${op.frame}`);
  });
  assert.deepEqual(fails, []);
});

test('P3-STAGED-IMAGES: every staged rgb565-indexed PNG equals the ORIGINAL GM_LoadImageResID + plain GM_DrawEffect output', () => {
  const v = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/image-native.json'), 'utf8'));
  const ids = manifest3.images.filter((i) => i.format === 'rgb565-indexed').map((i) => i.id);
  assert.equal(v.checked, ids.length, 'all indexed images were run natively');
  assert.equal(v.imagesSha256, createHash('sha256').update(ids.join('')).digest('hex'), 'the vectors cover THIS staging (re-run --images after restaging)');
  assert.deepEqual(v.mismatching_images, [], 'decoded index/palette/transparency == the staged RGBA (565 words)');
  assert.ok(v.drawn > 6e6, `${v.drawn} native pixels drawn`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-notebook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-notebook", async () => {
      const parseSpriteRecord3 = __imp_0_parseSpriteRecord3;
// RoP3 notebook / collection leaves vs the native render routines run on the
// real instruction words (tools/rop-audit/rop3-notebook-cpu.py ->
// tests/fixtures/rop3-parity-notebook/native-vectors.json).

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = resolve(__TESTS_DIR, '..');
const V = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/native-vectors.json'), 'utf8'));
const LCD = { W: V.source.lcd[0], H: V.source.lcd[1], CX: V.source.lcd[0] >> 1, CY: V.source.lcd[1] >> 1 };
const CMEFF_MAX = V.maxFrame._SprCMEff;
const maxFrame = (key, action) => {
  assert.equal(key, 'CMEFF');
  return CMEFF_MAX[action];
};
const CONTENT = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/content.json'), 'utf8'));
const CAT = CATNS.loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
const textOf = (tok) => NB.rop3NotebookText(tok, {
  cat: CAT, fns: CATNS, bankText: (b, id) => CONTENT.textBanks?.[CATNS.ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null,
});
const textWidth = (tok) => NB.rop3HfGetWidth(textOf(tok) ?? '');
// MenuFrame_initPageText's HF_GetLineCount: the native byte walk over the
// catalog string (+ the byte past it) — pinned by the pagewrap vectors below.
const lineCount = (tok, w) => {
  const raw = NB.rop3CatalogTextBytes(CAT, tok);
  return raw ? NB.rop3NativeWrap(raw, w).pageLineCount : rope3LineCount(textOf(tok) ?? '', w);
};
const charInfoOf = (ch) => ({ sex: CATNS.getCharSex(CAT, ch), age: CATNS.getCharAge(CAT, ch), height: CATNS.getCharHeight(CAT, ch) });
const notShowOf = (c) => (ch) => {
  const idx = c.sw.GameData_getShowCharArrayIdx[ch] ?? -1;
  return idx === -1 ? 0 : (c.sw.GameData_getSwitchShowChar[ch] === 0 ? 1 : 0);
};
const pokes = (c) => Object.fromEntries(c.poke.map(([sym, , off, val]) => [`${sym}+${off}`, val]));
/** The recorder writes CMEff sprites as the stack copy ('STK'). */
const nat = (calls) => calls.map((x) => (x[0] === 'sp' && x[1] === 'STK' ? ['sp', 'CMEFF', ...x.slice(2)] : x));

test('notebook: SP_getMaxFrame over s/SPR_CM_EFF matches the parsed sprite record', () => {
  const sp = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8')).sprites
    .find((s) => s.kind === 'definition' && s.name === 's/SPR_CM_EFF');
  const rec = parseSpriteRecord3(Uint8Array.from(sp.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_CM_EFF');
  for (let a = 0; a < 20; a += 1) assert.equal((getMaxFrame3(rec, a, 0) << 24) >> 24, CMEFF_MAX[a], `action ${a}`);
});

test('notebook: MenuFrame setMenu/setPage/keyUpDownRow/keyLeftRight/getCurPage match the native struct math', () => {
  for (const v of V.menuFrame) {
    const [b4, cols, count, per] = v.cfg;
    const fresh = () => NB.nbSetPage(NB.nbSetMenu(b4, cols, count), per);
    const m0 = fresh();
    assert.deepEqual([m0.count, m0.b4, m0.cols, m0.perPage, m0.pages], v.struct);
    for (const [key, ret, cur, page] of v.keys) {
      const m = fresh();
      m.cur = v.cur;
      const r = [-1, -2, 0x32, 0x38].includes(key) ? NB.nbKeyUpDownRow(m, key) : NB.nbKeyLeftRight(m, key);
      assert.deepEqual([r, m.cur, NB.nbGetCurPage(m)], [ret, cur, page], `${v.cfg} cur ${v.cur} key ${key}`);
    }
  }
});

test('notebook: MissionMenu_Render / drawMission / drawIcon call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'mission');
  assert.ok(cases.length >= 24);
  for (const c of cases) {
    const p = pokes(c);
    const st = { mm: NB.nbMissionMenuInit(), cm: NB.nbCmEffState(), openMission: p['_iOpenMission+0'] };
    st.mm.cur = p['_missionMenu+0'];
    NB.nbChangeCmEff(st.cm, 0, 0x0f);
    NB.nbChangeCmEff(st.cm, 1, 0x11);
    const sw = c.sw.GameData_getMissionSwitch;
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3MissionNative({
        st, inGame: p['_bInGame+0'] === 1, paperMot: p['_iGmPaperSprMot+0'], getSwitch: (i) => sw[i] ?? 0, maxFrame, lcd: LCD,
      }));
    }
    const want = nat(c.calls).map((x) => (x[0] === 'HF_DrawTextAnchorH2' ? [...x.slice(0, 8), null, x[9]] : x));
    for (const x of nat(c.calls)) if (x[0] === 'HF_DrawTextAnchorH2') assert.ok(x[8] > 0);
    assert.deepEqual(calls, want, JSON.stringify(c.poke));
  }
});

test('notebook: MiniMap_Render call lists match the native routine (shown / popup / goal / no goal)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'minimap');
  assert.equal(cases.length, 16);
  for (const c of cases) {
    const p = pokes(c);
    const calls = NB.describeRoP3MiniMapNative({
      on: p['_isMipimapOn+0'] === 1, idx: p['_iMiniMapIdx+0'], paperMot: p['_iGmPaperSprMot+0'],
      floor: p['_iMnMapFloor+0'], mot: p['_iMnMapMotIdx+0'], goal: p['_iGoalIdx+0'], lcd: LCD,
    });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify(c.poke));
  }
});

test('notebook: miniMapFloorMot matches MiniMap_getCurFloor @0x865a8 / getCurMapMot @0x86534 for every reachable idx', async () => {
  const { miniMapFloorMot } = await import("../../../src/packs/rop3/domain/data/catalogs.js");
  for (const [idx, floor, mot] of V.floorMot) {
    let fm = null;
    try { fm = miniMapFloorMot(idx); } catch { fm = null; }
    assert.deepEqual(fm && [fm.floor, fm.mot], [floor, mot], `idx ${idx}`);
  }
});

test('notebook: CharMenu_Render / drawBg call lists match the native routine (in game + collection, paging, cursor states)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'char');
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const p = pokes(c);
    const inGame = p['_bInGame+0'] === 1;
    const sw = c.sw.GameData_getSwitchChar;
    const show = c.sw.GameData_getSwitchShowChar;
    const showIdx = c.sw.GameData_getShowCharArrayIdx;
    const { ids } = NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => sw[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] });
    const st = NB.nbCharOpen({ ids, inGame });
    const cur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    // the recorder's pre-calls: init(1) + selChar(cur) (CMEff 0 action 4)
    st.cm = NB.nbCmEffState();
    NB.nbCharSel(st, cur);
    const notShow = (ch) => {
      const idx = showIdx[ch] ?? -1;
      return idx === -1 ? 0 : (show[ch] === 0 ? 1 : 0);
    };
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CharMenuNative({
        st, inGame, paperMot: p['_iGmPaperSprMot+0'], getSwitchChar: (ch) => sw[ch] ?? 0, notShow, charCnt: p['_iCharCnt+0'], maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

function charInfoState(c) {
  const p = pokes(c);
  const inGame = p['_bInGame+0'] === 1;
  const sw = c.sw.GameData_getSwitchChar;
  const { ids } = NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => sw[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] });
  const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
  const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
  const prof = (id) => c.sw.GameData_getSwitchProfile[id] ?? 0;
  const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: prof });
  info.mm.cur = icur;
  return { p, inGame, ids, ccur, icur, info, prof, sw };
}

test('notebook: CharInfoMenu_Render / drawBg / drawIcon / drawTitle call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'charinfo');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const { p, inGame, ids, ccur, info, prof, sw } = charInfoState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CharInfoNative({
        st: info, inGame, paperMot: p['_iGmPaperSprMot+0'], charCh: ids[ccur], getSwitchChar: (ch) => sw[ch] ?? 0,
        getSwitchProfile: prof, notShow: notShowOf(c), info: charInfoOf, textWidth, textOf, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: CharDscMenu_Render / selectInfo / initPageText / keyPageText match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'chardsc');
  assert.ok(cases.length >= 50);
  for (const c of cases) {
    const { p, inGame, icur, info, prof } = charInfoState(c);
    const opt7 = c.pre.find((x) => x[0] === '_poke' && x[1] === '_iOptionSel')[4];
    const dsc = NB.nbCharDscSelect({ info, idx: icur, inGame, lineCount, scrollMode: opt7, lcd: LCD, getSwitchProfile: prof });
    for (const x of c.pre) if (x[0] === 'MenuFrame_keyPageText') NB.nbKeyPageText(dsc.pt, x[1]);
    const calls = NB.describeRoP3CharDscNative({ info, dsc, inGame, paperMot: p['_iGmPaperSprMot+0'], textWidth, lcd: LCD });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

const textLen = (tok) => NB.rop3TextByteLen(textOf(tok) ?? '');
function keywordState(c) {
  const p = pokes(c);
  const inGame = p['_bInGame+0'] === 1;
  const sw = c.sw.GameData_getSwitchKeyword;
  const cat = c.pre.find((x) => x[0] === '_poke' && x[1] === '_keyWordType')[4];
  const cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_keyWordMenu')[4];
  const get = (id) => sw[id] ?? 0;
  const categoryOf = (id) => CATNS.getKeywordCategory(CAT, id);
  const st = NB.nbKeywordInit({ cat, tab: 0, cm: NB.nbCmEffState(), inGame }, { inGame, getSwitchKeyword: get, categoryOf });
  NB.nbChangeCmEff(st.cm, 0, 9);
  NB.nbChangeCmEff(st.cm, 1, 7);
  st.mm.cur = st.mm.count > 0 ? Math.min(cur, st.mm.count - 1) : cur; // the recorder's _clamp
  const ctx = {
    getSwitchKeyword: get, roomOf: (id) => CATNS.getKeywordRoomIdx(CAT, id), charOf: (id) => CATNS.getKeywordGetChar(CAT, id),
    miniMapIdx: p['_iMiniMapIdx+0'], keyCnt: p['_iKeyCnt+0'], textWidth, textOf, textLen, maxFrame,
  };
  return { p, inGame, st, ctx, get, cur: st.mm.cur };
}

test('notebook: KeywordMenu_Render / drawBg / drawTab / drawIcon call lists match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'keyword');
  assert.ok(cases.length >= 40);
  for (const c of cases) {
    const { p, inGame, st, ctx } = keywordState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3KeywordNative({ st, inGame, paperMot: p['_iGmPaperSprMot+0'], lcd: LCD, ...ctx }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: KeywordDscMenu_Render / selectKeyword / drawText / close-up image match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'keyworddsc');
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const { p, inGame, st, get, cur } = keywordState(c);
    const dsc = NB.nbKeywordDscSelect({
      kw: st, idx: cur, inGame, getSwitchKeyword: get, imgOf: (id) => CATNS.getKeywordImgIdx(CAT, id), lineCount, scrollMode: 0, lcd: LCD,
    });
    const calls = NB.describeRoP3KeywordDscNative({
      kw: st, dsc, inGame, paperMot: p['_iGmPaperSprMot+0'], imgShown: p['_isKeyImgShow+0'] === 1, getSwitchKeyword: get, textWidth, textLen, maxFrame, lcd: LCD,
    });
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre]));
  }
});

test('notebook: TimeLine_Render / drawTimeLine / Init start pages match the native routine (menu + quick)', () => {
  const cases = V.cases.filter((c) => c.leaf === 'timeline');
  assert.ok(cases.length >= 16);
  for (const c of cases) {
    const p = pokes(c);
    const pre = (sym) => c.pre.find((x) => x[0] === '_poke' && x[1] === sym)[4];
    const data = c.pre.find((x) => x[0] === '_bytes')[2];
    const st = NB.nbTimeLineOpen({ quick: pre('_isTimeQuick') === 1, charCurIdx: pre('_iTimeCharCurIdx'), timeCurIdx: pre('_iTimeTimeCurIdx') });
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3TimeLineNative({
        st, paperMot: p['_iGmPaperSprMot+0'], data, charOn: (ch) => c.sw.GameData_getSwitchTimeCharOn[ch] ?? 0, textLen, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat(c.calls), JSON.stringify([c.poke, c.pre.slice(0, 4)]));
  }
});

/* ------------------------------ input vectors ------------------------------ */
// The leaves' KeyPressed / KeyProc / checkTouchPoint ran on the real words
// with their side-effect callees logged: the port's outcome must name the
// same transitions and leave the same cursor / page / CMEff state.
const MAJOR = new Set(['GameMenu_select', 'GameMenu_LeftRight', 'DetailMenu_Close', 'CollMain_OnMsgOpen', 'GameFrame_SetElementFunc',
  'CharInfoMenu_OnMsgOpen', 'CharMenu_OnMsgOpen', 'CharDscMenu_OnMsgOpen', 'KeywordDscMenu_OnMsgOpen', 'KeywordMenu_OnMsgOpen', 'MainFrame_KeyPressed',
  'KeywordDscMenu_loadKeywordImg', 'KeywordDscMenu_releaseKeywordImg']);
const ARG = new Set(['GameMenu_select', 'MainFrame_KeyPressed', 'GameMenu_LeftRight']);
const major = (log) => log.filter((x) => MAJOR.has(x[0])).map((x) => (ARG.has(x[0]) ? `${x[0]}(${x[1]})` : x[0]));
const IN = (leaf) => V.input.filter((c) => c.leaf === leaf);
const ipoke = (c, sym) => c.poke.find((x) => x[0] === sym)?.[3] ?? c.pre.find((x) => x[0] === '_poke' && x[1] === sym)?.[4];

test('notebook input: MissionMenu_KeyPressed / checkTouchPoint (cursor, page offset, paper swallow, close arms)', () => {
  for (const c of IN('mission')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const st = { mm: NB.nbMissionMenuInit() };
    st.mm.cur = ipoke(c, '_missionMenu');
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbMissionKey(st, v, { inGame, paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'close') want.push(inGame ? 'GameFrame_SetElementFunc' : 'CollMain_OnMsgOpen');
    } else {
      const out = NB.nbMissionTap(st, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, major(c.out.log)], [c.out.state._missionMenu[0], want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

test('notebook input: MiniMap_KeyPressed / checkTouchPoint (shown vs popup, paper gate)', () => {
  for (const c of IN('minimap')) {
    const shown = ipoke(c, '_isMipimapOn') === 1 && ipoke(c, '_iMiniMapIdx') !== -1;
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      if (NB.nbMiniMapKey(v, { shown, paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) }) === 'close') want.push('GameFrame_SetElementFunc');
    } else {
      const out = NB.nbMiniMapTap(v, { shown });
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual(major(c.out.log), want, JSON.stringify(c.steps) + JSON.stringify(c.poke));
  }
});

function charIds(c, inGame) {
  return NB.nbCountEnableChar(1, { inGame, getSwitchChar: (i) => c.sw.GameData_getSwitchChar[i], getListUpChar: (i) => c.sw.GameData_getSwitchListUpChar[i] }).ids;
}
test('notebook input: CharMenu / CharInfoMenu / CharDscMenu keys and taps', () => {
  for (const c of IN('char')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const st = NB.nbCharOpen({ ids: charIds(c, inGame), inGame });
    st.mm.cur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharKey(st, v, { paperMoving: false });
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
      if (out === 'close') want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen');
      if (out === 'info') want.push('CharInfoMenu_OnMsgOpen');
    } else {
      const out = NB.nbCharTap(st, v);
      if (out.kind === 'tab') want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, st.cm, major(c.out.log)], [c.out.state._charMenu[0], c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('charinfo')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const ids = charIds(c, inGame);
    const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: (id) => c.sw.GameData_getSwitchProfile[id] ?? 0 });
    const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
    info.mm.cur = info.mm.count > 0 ? Math.min(icur, info.mm.count - 1) : icur;
    info.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharInfoKey(info, v, { paperMoving: false });
      if (out === 'back') want.push('CharMenu_OnMsgOpen');
      if (out === 'dsc') want.push('CharDscMenu_OnMsgOpen');
    } else {
      const out = NB.nbCharInfoTap(info, v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([info.mm.cur, info.cm, major(c.out.log)], [c.out.state._charInfoMenu[0], c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('chardsc')) {
    const inGame = ipoke(c, '_bInGame') === 1;
    const ids = charIds(c, inGame);
    const ccur = c.pre.find((x) => x[0] === 'CharMenu_selChar')[1];
    const prof = (id) => c.sw.GameData_getSwitchProfile[id] ?? 0;
    const info = NB.nbCharInfoOpen({ ch: ids[ccur], getSwitchProfile: prof });
    const icur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_charInfoMenu')[4];
    info.mm.cur = info.mm.count > 0 ? Math.min(icur, info.mm.count - 1) : icur;
    const dsc = NB.nbCharDscSelect({ info, idx: info.mm.cur, inGame, lineCount, scrollMode: 0, lcd: LCD, getSwitchProfile: prof });
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCharDscKey(info, dsc.pt, v, { paperMoving: false });
      if (out === 'back') want.push('CharInfoMenu_OnMsgOpen');
      if (out === 'leftright') Object.assign(dsc, NB.nbCharDscSelect({ info, idx: info.mm.cur, inGame, lineCount, scrollMode: 0, lcd: LCD, getSwitchProfile: prof }));
      if (out !== 'leftright') assert.equal(dsc.pt.pos, c.out.state.ptPos, `page-text scroll ${JSON.stringify(c.steps)}`);
    } else {
      const out = NB.nbCharDscTap(v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([info.mm.cur, major(c.out.log)], [c.out.state._charInfoMenu[0], want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

function kwInputState(c) {
  const inGame = ipoke(c, '_bInGame') === 1;
  const sw = c.sw.GameData_getSwitchKeyword;
  const get = (id) => sw[id] ?? 0;
  const categoryOf = (id) => CATNS.getKeywordCategory(CAT, id);
  const st = NB.nbKeywordInit({ cat: ipoke(c, '_keyWordType'), tab: 0, cm: NB.nbCmEffState(), inGame }, { inGame, getSwitchKeyword: get, categoryOf });
  const cur = ipoke(c, '_keyWordMenu');
  st.mm.cur = st.mm.count > 0 ? Math.min(cur, st.mm.count - 1) : cur;
  st.cm = c.out.cm0.map((x) => [...x]);
  return { inGame, st, get, categoryOf };
}
test('notebook input: KeywordMenu KeyPressed+KeyProc / checkTouchPoint and KeywordDscMenu keys / taps (touch phone)', () => {
  for (const c of IN('keyword')) {
    const { inGame, st, get, categoryOf } = kwInputState(c);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbKeywordKey(st, v, { paperMoving: false });
      if (out === 'close') want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen');
      if (out === 'dsc') want.push('KeywordDscMenu_OnMsgOpen');
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
    } else {
      const out = NB.nbKeywordTap(st, v, { getSwitchKeyword: get, categoryOf });
      if (out.kind === 'tab') want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') {
        if (out.key === -16) want.push(inGame ? 'DetailMenu_Close' : 'CollMain_OnMsgOpen'); // KeywordMenu_KeyClear runs directly
        else want.push(`MainFrame_KeyPressed(${out.key})`);
      }
    }
    assert.deepEqual([st.mm.cur, st.cat, st.cm, major(c.out.log)],
      [c.out.state._keyWordMenu[0], c.out.state._keyWordType, c.out.state._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
  for (const c of IN('keyworddsc')) {
    const { inGame, st, get } = kwInputState(c);
    const imgShown = ipoke(c, '_isKeyImgShow') === 1;
    const dsc = NB.nbKeywordDscSelect({ kw: st, idx: st.mm.cur, inGame, getSwitchKeyword: get, imgOf: (id) => CATNS.getKeywordImgIdx(CAT, id), lineCount, scrollMode: 0, lcd: LCD });
    const [kind, v] = c.steps[0];
    const want = [];
    let shown = imgShown;
    if (kind === 'key') {
      const out = NB.nbKeywordDscKey(st, dsc, v, { paperMoving: false, imgShown, getSwitchKeyword: get });
      if (out === 'imgclose') { want.push('KeywordDscMenu_releaseKeywordImg'); shown = false; }
      if (out === 'img') { want.push('KeywordDscMenu_loadKeywordImg'); shown = true; }
      if (out === 'back') want.push('KeywordMenu_OnMsgOpen');
      if (out === 'scroll') assert.equal(dsc.pt?.pos ?? 0, c.out.state.ptPos ?? 0, `scroll ${JSON.stringify(c.steps)}`);
    } else {
      const out = NB.nbKeywordDscTap(v, inGame);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    assert.deepEqual([st.mm.cur, shown, major(c.out.log)], [c.out.state._keyWordMenu?.[0] ?? st.mm.cur, c.out.state._isKeyImgShow === 1, want], JSON.stringify(c.steps) + JSON.stringify(c.pre));
  }
});

test('notebook input: TimeLine KeyPressed+KeyProc / checkTouchPoint (menu + quick)', () => {
  for (const c of IN('timeline')) {
    const quick = ipoke(c, '_isTimeQuick') === 1;
    const st = NB.nbTimeLineOpen({ quick, charCurIdx: ipoke(c, '_iTimeCharCurIdx'), timeCurIdx: ipoke(c, '_iTimeTimeCurIdx') });
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbTimeLineKey(st, v, { paperMoving: false });
      if (out === 'tab') want.push(`GameMenu_LeftRight(${v})`);
      if (out === 'close') want.push(quick ? 'GameFrame_SetElementFunc' : 'DetailMenu_Close');
    } else {
      const out = NB.nbTimeLineTap(st, v);
      if (out.kind === 'tab' && out.tab !== 2) want.push(`GameMenu_select(${out.tab})`);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const s = c.out.state;
    assert.deepEqual([st.charMenu.cur, st.timeMenu.cur, st.charStart, st.timeStart, st.cm, major(c.out.log)],
      [s._timeCharMenu[0], s._timeTimeMenu[0], s._iTimeCharStartIdx, s._iTimeTimeStartIdx, s._cEffSprMot, want], JSON.stringify(c.steps) + JSON.stringify(c.pre.slice(0, 4)));
  }
});

/* ------------------------ hold-to-repeat (key latch) ------------------------ */
function runHold(c, { press, latchAfter, frame }) {
  let latch = null;
  for (const step of c.steps) {
    if (step[0] === 'key') { const out = press(step[1]); latch = latchAfter(step[1], 1000, out); }
    else if (step[0] === 'age') { if (latch) latch.t0 = step[1]; }
    else if (step[0] === 'proc') latch = frame(latch, 1000);
  }
  return latch;
}
test('notebook hold: KeywordMenu KeyPressed + KeyProc repeat after 500 ms (pressUDLRKey(key, 1), row-0 / edge release, cur <= 6 up drop)', () => {
  const cases = IN('kwhold');
  assert.ok(cases.length >= 150);
  for (const c of cases) {
    const { st } = kwInputState(c);
    const latch = runHold(c, {
      press: (k) => NB.nbKeywordKey(st, k, { paperMoving: false }),
      latchAfter: (k, now) => NB.nbKeywordLatchAfterPress(st, k, now),
      frame: (l, now) => NB.nbKeywordHoldFrame(st, l, now),
    });
    const s = c.out.state;
    assert.deepEqual([st.mm.cur, latch ? latch.key : -9999, st.cm], [s._keyWordMenu[0], s.keyCode, s._cEffSprMot], JSON.stringify([c.steps, c.pre.slice(2, 3), c.pre.slice(-2)]));
  }
});
test('notebook hold: TimeLine KeyPressed + KeyProc repeat after 500 ms (timeSetCurPage every frame; char keys consumed)', () => {
  const cases = IN('tlhold');
  assert.ok(cases.length >= 90);
  for (const c of cases) {
    const st = NB.nbTimeLineOpen({ quick: false, charCurIdx: ipoke(c, '_iTimeCharCurIdx'), timeCurIdx: ipoke(c, '_iTimeTimeCurIdx') });
    st.cm = c.out.cm0.map((x) => [...x]);
    const latch = runHold(c, {
      press: (k) => NB.nbTimeLineKey(st, k, { paperMoving: false }),
      latchAfter: (k, now, out) => NB.nbTimeLineLatchAfterPress(k, now, out),
      frame: (l, now) => NB.nbTimeLineHoldFrame(st, l, now),
    });
    const s = c.out.state;
    assert.deepEqual([st.timeMenu.cur, st.timeStart, st.charMenu.cur, latch ? latch.key : -9999], [s._timeTimeMenu[0], s._iTimeTimeStartIdx, s._timeCharMenu[0], s.keyCode], JSON.stringify([c.steps, c.pre.slice(2, 4)]));
  }
});

/* ------------------------------ collection ------------------------------ */
const GUI16 = V.gui16;
const nat2 = (calls) => nat(calls).map((x) => (x[0] === 'MainMenu_drawTitle' ? ['MainMenu_drawTitle'] : x));
test('collection: _iMainMenuOrder / i/MGR_GUI child 0x16 size read from the guest', () => {
  assert.deepEqual(V.mainMenuOrder, [...NB.ROP3_MAIN_MENU_ORDER]);
  assert.deepEqual(GUI16, [120, 30]);
});
test('collection: CollMain_Render (rows, percent bar, CMEff, reward popups 1..4 with DrawPopupY quads, save popups 5/6) matches the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'collmain');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const coll = NB.nbCollCreate();
    coll.mm.cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_collMenu')?.[4] ?? 0;
    coll.state = p['_iCollMainState+0'] ?? 0;
    coll.pct = p['_iCompPercent+0'] ?? 0;
    coll.cnt.cur = p['_iCollCurCnt+0'] ?? 0;
    coll.cnt.all = p['_iCollAllCnt+0'] ?? 0;
    NB.nbChangeCmEff(coll.cm, 0, 1);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3CollMainNative({ coll, paperMot: p['_iGmPaperSprMot+0'], textOf, maxFrame, lcd: LCD, gui16: GUI16 }));
    }
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify(c.poke));
  }
});
function endingState(c) {
  const st = NB.nbEndingOpen({}, true);
  st.mm.cur = c.pre.find((x) => x[0] === '_poke' && x[1] === '_endMenu')?.[4] ?? 0;
  if (!c.pre.some((x) => x[0] === 'MenuFrame_changeCMCursorEff')) st.cm = NB.nbCmEffState();
  return st;
}
test('collection: EndingMenu_Render / drawBg / drawIcon (note dots, cursor icon, paging, summary/section line) match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'ending');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const st = endingState(c);
    let calls = [];
    for (let f = 0; f < (c.frames ?? 1); f += 1) {
      calls = calls.concat(NB.describeRoP3EndingNative({
        st, paperMot: p['_iGmPaperSprMot+0'], getSwitchEnd: (i) => sw[i] ?? 0, endCnt: p['_iEndingCnt+0'] ?? 0,
        section: (i) => CATNS.getEndSection(CAT, i), textOf, textWidth, maxFrame, lcd: LCD,
      }));
    }
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify([c.poke, c.pre.slice(-1)]));
  }
});
test('collection: EndDscMenu_Render / selectEnding / drawText (locked + open, page scroll) match the native routine', () => {
  const cases = V.cases.filter((c) => c.leaf === 'enddsc');
  assert.ok(cases.length >= 20);
  for (const c of cases) {
    const p = pokes(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const getSwitchEnd = (i) => sw[i] ?? 0;
    const st = endingState(c);
    if (c.pre.some((x) => x[0] === '_callcur')) {
      st.pt = NB.nbEndDscSelect({ idx: st.mm.cur, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD });
      for (const x of c.pre) if (x[0] === 'MenuFrame_keyPageText' && st.pt) NB.nbKeyPageText(st.pt, x[1]);
    }
    const calls = NB.describeRoP3EndDscNative({ st, paperMot: p['_iGmPaperSprMot+0'], getSwitchEnd, textOf, textWidth, maxFrame, lcd: LCD });
    assert.deepEqual(calls, nat2(c.calls), JSON.stringify([c.poke, c.pre.slice(-4)]));
  }
});
test('collection input: CollMain_KeyPressed / checkTouchPoint (rows, select, close, popup states 1..6, paper swallow)', () => {
  const cases = IN('collmain');
  assert.ok(cases.length >= 150);
  const SEL = ['CharMenu_OnMsgOpen', 'KeywordMenu_OnMsgOpen', 'EndingMenu_OnMsgOpen', 'MissionMenu_OnMsgOpen'];
  for (const c of cases) {
    const coll = NB.nbCollCreate();
    coll.mm.cur = ipoke(c, '_collMenu');
    coll.state = ipoke(c, '_iCollMainState');
    coll.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbCollKey(coll, v, { paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'select') want.push(SEL[coll.mm.cur]);
      if (out === 'close') want.push('CollMain_freeRes', 'StartMenu_OnMsgOpen');
    } else {
      const out = NB.nbCollTap(coll, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => [...SEL, 'CollMain_freeRes', 'StartMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0]))
      .map((x) => (x[0] === 'MainFrame_KeyPressed' ? `${x[0]}(${x[1]})` : x[0]));
    for (const x of c.out.log) if (SEL.includes(x[0])) assert.equal(x[1], 1, 'CollMain_select opens with OnMsgOpen(1)');
    assert.deepEqual([coll.mm.cur, coll.state, coll.cm, got], [c.out.state._collMenu[0], c.out.state._iCollMainState, c.out.state._cEffSprMot, want], JSON.stringify([c.steps, c.pre.slice(1), c.poke]));
  }
});
test('collection input: EndingMenu / EndDscMenu keys and taps (paging cells, up without CMEff, detail open/close, left/right reselect)', () => {
  for (const c of IN('ending')) {
    const st = endingState(c);
    st.cm = c.out.cm0.map((x) => [...x]);
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbEndingKey(st, v, { paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')) });
      if (out === 'back') want.push('CollMain_OnMsgOpen(0)');
      if (out === 'detail') want.push(`EndDscMenu_OnMsgOpen(${st.mm.cur})`);
    } else {
      const out = NB.nbEndingTap(st, v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => ['CollMain_OnMsgOpen', 'EndDscMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0])).map((x) => `${x[0]}(${x[1]})`);
    assert.deepEqual([st.mm.cur, st.cm, got], [c.out.state._endMenu[0], c.out.state._cEffSprMot, want], JSON.stringify([c.steps, c.pre.slice(-1), c.poke]));
  }
  for (const c of IN('enddsc')) {
    const st = endingState(c);
    const sw = c.sw.GameData_getSwitchEnd;
    const getSwitchEnd = (i) => sw[i] ?? 0;
    st.pt = NB.nbEndDscSelect({ idx: st.mm.cur, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD });
    const [kind, v] = c.steps[0];
    const want = [];
    if (kind === 'key') {
      const out = NB.nbEndDscKey(st, v, {
        paperMoving: isMovingPaperMot(ipoke(c, '_iGmPaperSprMot')),
        reselect: (i) => { st.pt = NB.nbEndDscSelect({ idx: i, getSwitchEnd, lineCount, scrollMode: 0, lcd: LCD, prevPt: st.pt }); },
      });
      if (out === 'back') want.push('EndingMenu_OnMsgOpen(0)');
      if (out === 'scroll') assert.equal(st.pt?.pos ?? 0, c.out.state.ptPos, JSON.stringify(c.steps));
    } else {
      const out = NB.nbEndDscTap(v);
      if (out.kind === 'key') want.push(`MainFrame_KeyPressed(${out.key})`);
    }
    const got = c.out.log.filter((x) => ['EndingMenu_OnMsgOpen', 'MainFrame_KeyPressed'].includes(x[0])).map((x) => `${x[0]}(${x[1]})`);
    assert.deepEqual([st.mm.cur, got], [c.out.state._endMenu[0], want], JSON.stringify([c.steps, c.pre.slice(-3), c.poke]));
  }
});
test('collection: CollMain_checkCompPercent + CollMain_Proc + the popup OK keys replay the native reward state machine (items 0xa6..0xa9, missions 16..18, states 1..6)', () => {
  assert.ok(V.proc.length >= 100);
  const FL = NB.ROP3_COLL_FLAGS;
  for (const v of V.proc) {
    const [cc, kc, ec, mc] = v.cnt;
    const collItem = [...v.coll];
    const ms = Object.fromEntries(Object.entries(v.ms).map(([k, x]) => [Number(k), x]));
    const have = new Set(v.have);
    const coll = NB.nbCollCreate();
    NB.nbCheckCompPercent(coll, { charCnt: cc, keyCnt: kc, endCnt: ec, missionCnt: mc, collItem: (k) => collItem[k], mission: (i) => ms[i] ?? 0 });
    const t0 = v.trace[0];
    assert.deepEqual([coll.state, FL.map((k) => coll.flags[k]), [coll.cnt.char, coll.cnt.key, coll.cnt.end, coll.cnt.mission, coll.cnt.cur, coll.cnt.all], coll.pct],
      [t0.state, t0.flags, t0.cnt, t0.pct], JSON.stringify(v));
    for (const t of v.trace.slice(1)) {
      let log = [];
      if (t.after === 'proc') {
        log = NB.nbCollProc(coll, { haveItem: (i) => have.has(i) }).map(([k, x]) => {
          if (k === 'item') { have.add(x); return ['Item_insertItem', x]; }
          if (k === 'mission') { ms[x] = 1; return ['GameData_setMissionSwitch', x, 1]; }
          if (k === 'collItem') { collItem[x] = 1; return ['GameData_setCollItemSwitch', x, 1]; }
          if (k === 'cash') return ['GameData_setCashSwitch', x, 2];
          return ['GameData_saveType', x];
        });
      } else {
        const out = NB.nbCollKey(coll, -5, { paperMoving: false });
        if (out === 'select') log.push(['CollMain_select', coll.mm.cur]);
      }
      const want = t.log.map((x) => (x[0] === 'GameData_setMissionSwitch' || x[0] === 'GameData_setCollItemSwitch' || x[0] === 'GameData_setCashSwitch' ? x : x.slice(0, 2)));
      assert.deepEqual([coll.state, FL.map((k) => coll.flags[k]), log], [t.state, t.flags, want], JSON.stringify([v.cnt, v.coll, v.ms, v.have, t.after]));
    }
  }
});
test('collection: DM_FillRoundRectRGB (the 4x4 r4 note dot and other shapes) pixel set matches the native routine', () => {
  const R = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/roundrect-native.json'), 'utf8'));
  for (const c of R.cases) {
    const got = NB.rop3RoundRectPixels(0, 0, c.w, c.h, c.r).map(([x, y]) => `${x},${y}`).sort();
    const want = c.px.map(([x, y]) => `${x},${y}`).sort();
    assert.deepEqual(got, want, `${c.w}x${c.h} r${c.r}`);
    assert.ok(c.px.every((p) => p[2] === 0x5289), '0x565149 -> 565 0x5289 (opaque store)');
  }
});

test('notebook text: the native HF line breaking (HF_GetByteLenPrintable spans + HF_GetLineCount over len+1) of every wrapped catalog string matches the guest', () => {
  const W = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-notebook/pagewrap-native.json'), 'utf8'));
  assert.ok(W.cases.length >= 600);
  let phantom = 0;
  for (const c of W.cases) {
    const raw = NB.rop3CatalogTextBytes(CAT, `${c.getter}:${c.id}`);
    assert.deepEqual([raw.bytes.length, raw.next], [c.len, c.next], `${c.getter}:${c.id} raw bytes`);
    const w = NB.rop3NativeWrap(raw, c.w);
    assert.deepEqual([w.spans.map((x) => x[1]), w.pageLineCount], [c.spans, c.lc], `${c.getter}:${c.id} @${c.w}`);
    if (c.lc !== c.spans.length) phantom += 1;
  }
  assert.ok(phantom > 0, 'the byte past the string changes some page counts (the native over-read is reproduced)');
});

/* --------------------- native evidence (ELF words) --------------------- */
const NATIVE = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };
function nativeElf() {
  const buf = readFileSync(NATIVE);
  const shoff = buf.readUInt32LE(0x20); const shnum = buf.readUInt16LE(0x30); const shent = buf.readUInt16LE(0x2e);
  const secs = [];
  for (let i = 0; i < shnum; i += 1) {
    const o = shoff + i * shent;
    secs.push({ type: buf.readUInt32LE(o + 4), addr: buf.readUInt32LE(o + 0x0c), off: buf.readUInt32LE(o + 0x10), size: buf.readUInt32LE(o + 0x14), flags: buf.readUInt32LE(o + 8) });
  }
  const text = secs.find((s) => s.addr === 0x21160);
  const at = (va) => text.off + va - text.addr;
  const word = (va) => buf.readUInt32LE(at(va));
  const blTarget = (va) => { const w = word(va); return (w >>> 24) === 0xeb || (w >>> 24) === 0xea ? (va + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0 : null; };
  return { buf, secs, text, word, blTarget };
}
test('timers: MissionMenu / MiniMap OnMsgOpen pause the chapter + R timers (Mission also the playtime, in game), GameFrame_Process resumes them; the port leaf arm never ticks the VM', requiresNative, () => {
  const { word, blTarget } = nativeElf();
  const MOV_R0_1 = 0xe3a00001; const MOV_R0_0 = 0xe3a00000;
  const TIMER = 0x500dc; const RTIMER = 0x4fde4; const PLAY = 0x4fc94;
  for (const [site, target, arg] of [[0x87a94, TIMER, MOV_R0_1], [0x87a9c, RTIMER, MOV_R0_1], [0x87acc, PLAY, MOV_R0_1], // MissionMenu_OnMsgOpen
    [0x86f08, TIMER, MOV_R0_1], [0x86f10, RTIMER, MOV_R0_1], [0x86f3c, TIMER, MOV_R0_1], [0x86f44, RTIMER, MOV_R0_1], // MiniMap_OnMsgOpen (both arms)
    [0x51f40, TIMER, MOV_R0_0], [0x51f28, RTIMER, MOV_R0_0], [0x51f34, PLAY, MOV_R0_0]]) { // GameFrame_Process resumes
    assert.equal(blTarget(site), target, `bl @${site.toString(16)}`);
    assert.equal(word(site - 4), arg, `r0 before @${site.toString(16)}`);
  }
  for (let a = 0x86e04; a < 0x86e04 + 424; a += 4) assert.notEqual(blTarget(a), PLAY, 'MiniMap_OnMsgOpen never pauses the playtime');
  const app = readFileSync(resolve(ROOT, 'src/packs/rop3/adapters/frame-loop.js'), 'utf8');
  const dispatchStart = app.indexOf('async function dispatchWaitOwner');
  assert.ok(dispatchStart > 0, 'dispatchWaitOwner present in the modular frame loop');
  const dispatchBody = app.slice(dispatchStart, app.indexOf('\nasync function ', dispatchStart + 10));
  assert.doesNotMatch(dispatchBody, /session\.tick\(/, 'a HUD leaf frame never ticks the VM clocks (TimerPause/RTimerPause(1))');
  assert.match(dispatchBody, /if \(shell\.menu === null && shell\.leaf === null[\s\S]{0,160}?return await rop3HandleRoomOrTimedSlice\(c, snap, slice\);/,
    'only the room owner tick advances the VM clock; menu/leaf frames return before it');
  assert.match(app, /leaf\.kind === 'mission' \|\| leaf\.kind === 'timeline'/, 'the playtime pauses under the mission leaf (PlaytimePause(1) @0x87acc), not under the minimap');
});
test('timeline: the quick (HUD) TimeLine is unreachable in this build — the only TimeLine_OnMsgOpen caller passes quick 0 and no table holds its address', requiresNative, () => {
  const { buf, secs, text, word, blTarget } = nativeElf();
  const OPEN = 0x54ef4;
  const sites = [];
  for (let va = text.addr; va < text.addr + text.size; va += 4) {
    if (blTarget(va) === OPEN) sites.push(va);
    if (word(va) === OPEN || word(va) === OPEN + 1) sites.push(`lit@${va.toString(16)}`);
  }
  assert.deepEqual(sites, [0x55cdc], 'GameMenu_select @0x55cdc is the only reference');
  assert.equal(word(0x55cd0), 0xe3a00000, 'mov r0, #0 (quick = 0)');
  assert.equal(word(0x55cd4), 0xe3a01001, 'mov r1, #1 (fresh open)');
  for (const s of secs.filter((x) => (x.flags & 1) && x.type !== 8)) { // every writable section with file bytes (data / GOT)
    for (let o = s.off; o + 4 <= s.off + s.size; o += 4) assert.notEqual(buf.readUInt32LE(o), OPEN, `data word @${(s.addr + o - s.off).toString(16)}`);
  }
});

test('[P3-C31] MiniMap_OnMsgOpen(1) state twin = the Unicorn sequence: floor/mot only on the shown arm, stale otherwise; visit stamp; mission 15 on room 41', () => {
  const mn = { floor: 0, mot: 0 };
  const visit = [0, 0, 0, 0, 0, 0];
  const hex = (b) => b.map((x) => x.toString(16).padStart(2, '0')).join('');
  const POP = { bank: 3, id: 2, w: 0x50 };
  for (const [on, idx, floor, mot, resLoaded, popup, v] of [
    [1, 1, 0, 1, true, null, '020000000000'], [1, -1, 0, 1, false, POP, '020000000000'],
    [1, 17, 3, 2, true, null, '020002000000'], [0, 3, 3, 2, false, POP, '020002000000'],
    [1, 44, 7, 1, true, null, '020002000000'], [1, 0, 0, 0, true, null, '030002000000'],
    [1, 42, 6, 7, true, null, '030002000004'], [1, 35, 6, 0, true, null, '030002000804'],
  ]) {
    const o = NB.nbMiniMapOpenNative({ on: on === 1, idx, mn, visit });
    assert.deepEqual([o.idx, o.floor, o.mot, o.resLoaded, o.popup, hex(visit), o.award15],
      [idx, floor, mot, resLoaded, popup, v, false], `on ${on} idx ${idx}`);
  }
  const awards = [];
  for (let r = 0; r <= 0x2a; r += 1) if (NB.nbMiniMapOpenNative({ on: true, idx: r, mn, visit }).award15) awards.push(r);
  assert.deepEqual(awards, [41], 'setMissionSwitch(15,1) @0x86f78 once, on the last missing room (35 not required)');
  assert.equal(hex(visit), 'ffffffffff07');
});

test('[P3-C31] released _cMiniFloorImg/_cSprMiniMap draw nothing; the native call list still names them', () => {
  const calls = NB.describeRoP3MiniMapNative({ on: true, idx: -1, paperMot: 0x11, floor: 0, mot: 1, goal: -1, lcd: LCD });
  assert.ok(calls.some((c) => c[0] === 'Gbm_DrawGbmImg' && c[1] === '@_cMiniFloorImg'));
  const base = { text: () => '', lcd: LCD, popupText: () => '' };
  const loaded = NB.rop3NotebookOps(calls, base);
  const released = NB.rop3NotebookOps(calls, { ...base, released: NB.ROP3_MINIMAP_RES_HOLDERS });
  const has = (ops, f) => ops.some(f);
  assert.ok(has(loaded, (o) => o.kind === 'gbm' && o.record === 'i/MGR_MAP_F'));
  assert.ok(has(loaded, (o) => o.kind === 'sprite' && o.sprite === 'MINIMAP'));
  assert.ok(!has(released, (o) => o.kind === 'gbm' && o.record === 'i/MGR_MAP_F'), 'Gbm_DrawGbmImg @0x5a43c returns');
  assert.ok(!has(released, (o) => o.kind === 'sprite' && o.sprite === 'MINIMAP'), 'SP_drawSprite @0x8af84 returns');
  assert.ok(has(released, (o) => o.kind === 'gbm' && o.record === 'i/MGR_GUI' && o.child === 0xf), '_cGUIImage is never released');
  assert.equal(released.length, loaded.length - 2);
  assert.deepEqual([...NB.ROP3_MINIMAP_RES_HOLDERS], ['@_cMiniFloorImg', '@_cSprMiniMap']);
});

test('[P3-C31] the modular host never reads the minigame slot as the room, nor the null content getter; every consumer reads the signed _iMiniMapIdx in its own span', () => {
  const lane = (name) => readFileSync(resolve(ROOT, 'src/packs/rop3/adapters', name), 'utf8');
  const sessionBridge = lane('session-bridge.js');
  const notebook = lane('notebook.js');
  const collectionFront = lane('collection-front.js');
  const roomPaint = lane('room-paint.js');
  const artSaves = lane('art-saves.js');
  const all = [sessionBridge, notebook, collectionFront, roomPaint, artSaves,
    lane('menus-shell.js'), lane('frame-loop.js'), lane('run-lifecycle.js'), lane('minigames.js')].join('\n');
  assert.doesNotMatch(all, /\.miniIdx\b/, '_iCurMiniIdx @0xbe424 is the minigame slot');
  assert.doesNotMatch(all, /getRoP3RoomTitleByMiniMapIdx/, 'null on rop3Catalogs');
  for (const pin of ['miniMapIdx: rop3U8Or(g.miniMapIdx)', 'rop3MiniMapIdxS8(g)', 'getRoP3RoomTitleNative', 'nbMiniMapOpenNative', 'ROP3_MINIMAP_RES_HOLDERS']) {
    assert.ok(all.includes(pin), pin);
  }
  const span = (src, a, b) => { // src.slice(indexOf(a), indexOf(b, after a))
    const i = src.indexOf(a);
    assert.ok(i >= 0, `anchor ${a}`);
    const j = src.indexOf(b, i + a.length);
    assert.ok(j > i, `anchor ${b}`);
    return src.slice(i, j);
  };
  for (const [src, from, to, pin, why] of [
    [roomPaint, 'const roomTitle = c.rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g));', 'const bannerOps = describeHudTitleBannerDraw',
      'const roomTitle = c.rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g));', 'banner: Map_drawMapTitle @0x74b54 ldrsb -> getRoomTitle @0x74b64'],
    [sessionBridge, 'function rop3TitleStartMenuInit(c) {', 'function rop3TitleReadData(c) {',
      'g.miniMapIdx = peek.run.miniMapIdx & 0xff;', 'title peek: StartMenu_initVal @0x8ef58 loadDGameData -> @0x4dfac'],
    [sessionBridge, 'function rop3TitleStartMenuInit(c) {', 'function rop3TitleReadData(c) {',
      'c.state.session.titleRead.floor = miniMapFloor(rop3MiniMapIdxS8(g));', 'title peek: StartMenu_initVal @0x8ef68 ldrsb -> MiniMap_getCurFloor @0x8ef6c'],
    [sessionBridge, 'function rop3TitleReadData(c) {', 'function rop3TitleOnPhase(c, phase, opts) {',
      'roomTitle: c.rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g)),', 'read data: RestartMenu_drawReadData @0x8e78c ldrsb -> @0x8e798'],
    [notebook, 'miniMapIdx: rop3MiniMapIdxS8(g),', 'textOf: (tok) => rop3NotebookTextOf',
      'miniMapIdx: rop3MiniMapIdxS8(g),', 'in-game keyword: KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8'],
    [collectionFront, 'miniMapIdx: rop3MiniMapIdxS8(game),', 'textOf: c.rop3NotebookTextOf',
      'miniMapIdx: rop3MiniMapIdxS8(game),', 'collection keyword: KeywordMenu_drawIcon / drawBg'],
  ]) assert.ok(span(src, from, to).includes(pin), `${why}: ${pin}`);
  // The composition those pins name, on a saved sentinel (dg_u+0x19 = 255): native
  // MiniMap_getCurFloor(-1) = 0 (Unicorn, §1.7) and ItemData_getRoomTitle(-1) = row 0.
  const saved = rop3MiniMapIdxS8({ miniMapIdx: 255 });
  assert.equal(saved, -1);
  assert.equal(CATNS.miniMapFloor(saved), 0, 'the title floor of a saved 255');
  assert.equal(CATNS.miniMapFloor(255), 7, 'what the raw byte would give (the defect the span pin rules out)');
  assert.equal(CATNS.getRoP3RoomTitleNative(CAT, saved), '감옥', 'the read-data room title of a saved 255');
});

test('[SB-19] DM_DrawRectRGB maps to the drawRect op (rank frame @0x81498)', () => {
  assert.deepEqual(
    NB.rop3NotebookOps([['DM_DrawRectRGB', 'BUF', 23, 264, 190, 48, 0x969087]], { text: () => '', lcd: LCD }),
    [{ kind: 'drawRect', x: 23, y: 264, w: 190, h: 48, color: 0x969087 }],
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-primitives.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-primitives", async () => {
/** Pack-3 (검은방 3) native-parity pins — the DM_* DRAWING PRIMITIVES.
 *
 *  Native: .analysis/rop3/native/guest3.arm32. Golden vectors:
 *  tests/fixtures/rop3-parity-primitives/native-vectors.json, produced by
 *  tools/rop-audit/rop3-primitives-cpu.py — unicorn running pack 3's own
 *  DM_Initialize @0x3f5e0 (565 arm, blend tables) and then each routine on a
 *  240x400 RGB565 framebuffer seeded with a xorshift32 stream (the pack-2
 *  generator's seeded case list, so the two packs are directly comparable).
 *  src/packs/rop3/presentation/render/prim565.js must reproduce every resulting framebuffer byte
 *  for byte (sha256 over the 565 words).
 *
 *  What this file pins as FIXED:
 *   1. the leaves pack 3 shares with pack 2 (fill, alpha fill, rects, lines,
 *      round rect, mosaic, 565 pack) are the same bytes on pack 3's binary;
 *   2. pack 3's blend table differs in mode 5 (colour dodge over 31 - s,
 *      @0x3b8d0) — every blending fill rides pack 3's own table;
 *   3. DM_FillRectBlendingAlphaRGB with alpha byte 0 stores nothing on pack 3
 *      (@0x395ac), unlike pack 2;
 *   4. the pack-3 Constant_* border helpers and MenuFrame_drawRoundLineRect;
 *   5. DM_BoxBlurLCD565 (the GameMenu backdrop snapshot blur).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va); // text segment: file offset == vaddr
const W = 240; const H = 400;

function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s >>> 16;
  }
  return out;
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

function replayRand(c) {
  const log = c.rand ?? [];
  let k = 0;
  return (lo, hi) => {
    assert.ok(k < log.length, `UM_Rand call #${k} beyond the native log`);
    const [elo, ehi, v] = log[k];
    assert.deepEqual([lo, hi], [elo, ehi], `UM_Rand call #${k} range`);
    k += 1;
    return v;
  };
}

const FN = {
  DM_ProdLcdMosaic: (fb, c, x, y, w, h, block) => P.dmProdLcdMosaic(fb, x, y, w, h, block, replayRand(c)),
  DM_FillRectRGB: (fb, c, ...a) => P.dmFillRectRGB(fb, ...a),
  DM_FillRectAlphaRGB: (fb, c, ...a) => P.dmFillRectAlphaRGB(fb, ...a),
  DM_FillRectBlendingRGB: (fb, c, ...a) => P.dmFillRectBlendingRGB3(fb, ...a),
  DM_FillRectBlendingAlphaRGB: (fb, c, ...a) => P.dmFillRectBlendingAlphaRGB3(fb, ...a),
  DM_DrawRectRGB: (fb, c, ...a) => P.dmDrawRectRGB(fb, ...a),
  DM_DrawRectAlphaRGB: (fb, c, ...a) => P.dmDrawRectAlphaRGB(fb, ...a),
  DM_DrawRectBlendingAlphaRGB: (fb, c, ...a) => P.dmDrawRectBlendingAlphaRGB3(fb, ...a),
  DM_FillRoundRectRGB: (fb, c, ...a) => P.dmFillRoundRectRGB(fb, ...a),
  DM_DrawLineRGB: (fb, c, ...a) => P.dmDrawLineRGB(fb, ...a),
  MenuFrame_drawRoundLineRect: (fb, c, ...a) => P.rop3MenuFrameRoundLineRect(fb, ...a),
  Constant_drawBorderRect: (fb, c, ...a) => P.rop3ConstantDrawBorderRect(fb, ...a),
  Constant_fillBorderRect: (fb, c, ...a) => P.rop3ConstantFillBorderRect(fb, ...a),
  Constant_drawBorderRectBlending: (fb, c, ...a) => P.rop3ConstantDrawBorderRectBlending(fb, ...a),
  Constant_drawRoundRect: (fb, c, ...a) => P.rop3ConstantDrawRoundRect(fb, ...a),
  DM_BoxBlurLCD: (fb, c, n) => P.dmBoxBlurLCD(fb, n),
};

test('guest words: the fixture is pack 3\'s ELF and the divergent arms are the pinned instructions', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'), 'vectors were generated from guest3.arm32');
  assert.equal(V.framebuffer.format, 'rgb565le');
  assert.equal(V.cases.some((c) => c.error), false, 'no harness case errored');
  // DM_SetBlendingTable565 mode-5 arm: cmp r6,#0x1f / ldreq r0,[sp,#0x30] / beq / ... / bl __aeabi_idiv / cmp r0,#0x1f
  assert.equal(u32(0x3b8d0), 0xe356001f, 'cmp r6, #0x1f (s == 31 skips the divide)');
  assert.equal(u32(0x3b8e0), 0xe59d103c, 'ldr r1, [sp, #0x3c] (divisor 31 - s)');
  assert.equal(u32(0x3b8f0), 0xe350001f, 'cmp r0, #0x1f (clamp)');
  // DM_FillRectBlendingAlphaRGB: ldrb r7,[sp,#0x78] (alpha byte) ... cmp r7,#0 ... beq exit
  assert.equal(u32(0x39588), 0xe5dd7078, 'ldrb r7, [sp, #0x78]');
  assert.equal(u32(0x395ac), 0xe3570000, 'cmp r7, #0');
  assert.equal(u32(0x395c4) >>> 24, 0x0a, 'beq (alpha 0 -> no store)');
});

test('every native framebuffer vector is reproduced byte for byte', () => {
  const seen = new Set();
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `port covers ${c.fn}`);
    seen.add(c.fn);
    const fb = P.rop3ArrayFb565(W, H, seedWords(c.seed));
    f(fb, c, ...c.args.map((a) => a | 0));
    assert.equal(sha(fb.data), c.sha256, `${c.fn}(${c.args.join(', ')}) seed ${c.seed}`);
  }
  assert.ok(seen.size >= 15, `covered ${seen.size} routines`);
});

test('DM_ProcPixelBlending (3000 words) and MC_grpGetPixelFromRGB match pack 3', () => {
  for (const [src, dst, mode, alpha, out] of V.procPixelBlending) {
    assert.equal(P.rop3ProcPixelBlending(src, dst, mode, alpha), out, `blend(${src}, ${dst}, ${mode}, ${alpha})`);
  }
  for (const [rgb, word] of V.pack565) assert.equal(P.rop3Pack565(rgb), word, `pack ${rgb.toString(16)}`);
});

test('pack 3 diverges from pack 2 exactly where the guest does (mode 5, alpha 0)', () => {
  // Mode-5 table: s=1, d=30 -> 31*30/30 = 31 on pack 3 (pack 2: 31*30/31 = 30).
  assert.equal(P.rop3BlendTableValue(5, 1, 30), 31);
  assert.equal(P.rop3BlendTableValue(5, 31, 0), 0);
  assert.equal(P.rop3BlendTableValue(5, 31, 1), 31);
  for (let m = 0; m < 18; m += 1) {
    if (m === 5) continue;
    for (let s = 0; s < 32; s += 3) for (let d = 0; d < 32; d += 3) {
      assert.equal(P.rop3BlendTableValue(m, s, d), effectBlendTableValue(m, s, d), `mode ${m} (${s}, ${d}) shared with pack 2`);
    }
  }
  const before = seedWords(0x1234);
  const fb3 = P.rop3ArrayFb565(W, H, before.slice());
  assert.equal(P.dmFillRectBlendingAlphaRGB3(fb3, 10, 20, 5, 3, 3, 0, 0x8d8c8d), 'none');
  assert.equal(sha(fb3.data), sha(before), 'alpha 0 leaves the framebuffer untouched');
  const fb2 = P2.rop2ArrayFb565(W, H, before.slice());
  P2.dmFillRectBlendingAlphaRGB(fb2, 10, 20, 5, 3, 3, 0, 0x8d8c8d);
  assert.notEqual(sha(fb2.data), sha(before), 'pack 2 does draw at alpha 0 (the reason pack 3 needs its own variant)');
});

test('GM_DrawImageBlendingClip565 (pack 3, GM_RevisionAlpha565): the shared wide-part rasterizer with ROP3_LEAF565 reproduces every vector', async () => {
  const { paintWidePartOp } = await import("../../../src/platform/primitives/raster565.js");
  assert.equal(u32(0x5c768), 0xe2822001, 'GM_RevisionAlpha565: a5 + 1');
  assert.equal(u32(0x5c76c), 0xe2833002, 'GM_RevisionAlpha565: a6 + 2');
  assert.equal(u32(0x60820) >>> 24, 0xeb, 'bl GM_RevisionAlpha565 in the blending leaf');
  const up5 = (v) => (v << 3) | (v >> 2); const up6 = (v) => (v << 2) | (v >> 4);
  const raster = (words) => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i += 1) { const w0 = words[i]; data.set([up5(w0 >> 11), up6((w0 >> 5) & 0x3f), up5(w0 & 0x1f), 255], i * 4); }
    return {
      canvas: { width: W, height: H },
      getImageData(x, y, w, h) { const out = new Uint8ClampedArray(w * h * 4); for (let yy = 0; yy < h; yy += 1) out.set(data.subarray(((y + yy) * W + x) * 4, ((y + yy) * W + x + w) * 4), yy * w * 4); return { width: w, height: h, data: out }; },
      putImageData(img, x, y) { for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * W + x) * 4); },
      words() { const o = new Uint16Array(W * H); for (let i = 0; i < W * H; i += 1) o[i] = ((data[i * 4] >> 3) << 11) | ((data[i * 4 + 1] >> 2) << 5) | (data[i * 4 + 2] >> 3); return o; },
    };
  };
  let differs = 0;
  for (const c of V.blendLeaf) {
    const data = Buffer.from(c.data, 'hex');
    const px = new Uint8ClampedArray(c.w * c.h * 4);
    for (let i = 0; i < c.w * c.h; i += 1) {
      const w0 = c.palette[data[i]];
      if (w0) px.set([up5(w0 >> 11), up6((w0 >> 5) & 0x3f), up5(w0 & 0x1f), 255], i * 4);
    }
    const img = { width: c.w, height: c.h, px };
    const part = { op: 'drawEffect', child: 'syn', left: c.x, top: c.y, boxW: c.w, boxH: c.h, mode: c.flip, scale: c.blend, alpha255: c.alpha, angle: 0,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: c.alpha } };
    const ctx = raster(seedWords(c.seed));
    paintWidePartOp(ctx, { ...part, leaf565: P.ROP3_LEAF565 }, img, undefined, 'rop3-test');
    assert.equal(sha(ctx.words()), c.sha256, `leaf flip ${c.flip} blend ${c.blend} alpha ${c.alpha}`);
    const ctx2 = raster(seedWords(c.seed));
    paintWidePartOp(ctx2, part, img, undefined, 'rop2-arith');
    if (sha(ctx2.words()) !== c.sha256) differs += 1;
  }
  assert.ok(differs >= 6, `pack 2's unrevised arithmetic misses pack 3 (${differs} of ${V.blendLeaf.length} differ)`);
});

test('[P3-C06] DM_GrayLcd565 @0x3a098: words, all 65536 565 words, seeded frames, and the offscreen post-process (Unicorn)', () => {
  for (const [va, w] of [[0x3a234, 0xe5d23086], [0x3a23c, 0x0a000002], [0x3a24c, 0xeaffff91], [0x3a0e0, 0xe202cb3e], [0x3a0e4, 0xe1a0c44c],
    [0x3a0e8, 0xe1a0a182], [0x3a0ec, 0xe08cc08c], [0x3a0f0, 0xe2022e7e], [0x3a0f4, 0xe08cc0a2], [0x3a0f8, 0xe20aa0ff], [0x3a0fc, 0xe08cc00a],
    [0x3a100, 0xe1a021cc], [0x3a104, 0xe3120c03], [0x3a10c, 0xe1a03182], [0x3a110, 0xe1a02402], [0x3a114, 0xe2033e7e], [0x3a118, 0xe1a0ca8c],
    [0x3a11c, 0xe2022b3e], [0x3a124, 0xe1833dac], [0x3c538, 0xeaffff57], [0x3c2d8, 0xb3a02002], [0x3c504, 0xebff9243]]) {
    assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}`);
  }
  const lut = new Uint16Array(65536);
  for (let p = 0; p < 65536; p += 1) lut[p] = P.rop3GrayWord565(p);
  assert.equal(sha(lut), '588bc5a9d0652275d5d0d6a8763fc4dc257efe066443f068560f44268aa19134', 'Unicorn DM_GrayLcd565 over every word');
  assert.deepEqual([0, 0xffff, 0xf800, 0x07e0, 0x001f, 0x1234, 0x8410].map(P.rop3GrayWord565), [0, 0xffdf, 0x5aeb, 0x7bef, 0x18e3, 0x39e7, 0x8410]);
  for (const [seed, want] of [
    [0x1234, '9aad5ef731a7773a37a3abebf80cb5dcb0c173463769a604d300304be99502f0'],
    [0x9e3779b9, 'f84abd6972ce6e6a6b339fea02ccf32a26407eff289a3b6c50ed61956b52c3cd'],
    [0xdeadbeef, 'e6aeb3f61618f4b6cd2013bacbc45667f0e20a3789b8fe3eb205179221f90ebb'],
  ]) {
    const fb = P.rop3ArrayFb565(W, H, seedWords(seed));
    assert.equal(P.dmGrayLcd(fb), 'exact');
    assert.equal(sha(fb.data), want, `seed ${seed.toString(16)}`);
  }
  const blur = P.rop3ArrayFb565(W, H, seedWords(0x1234));
  assert.equal(P.rop3OffscreenProcess(blur, 1), 'exact');
  assert.equal(sha(blur.data), 'ee51d2c11b9416a8628d70c3264e2b0df066be04eef15b27aa83811977070a5d', 'setBlur: DM_BoxBlurLCD(lcd, 1) == offscreen (Unicorn)');
  const grey = P.rop3ArrayFb565(W, H, seedWords(0x1234));
  assert.equal(P.rop3OffscreenProcess(grey, 2), 'exact');
  assert.equal(sha(grey.data), '9aad5ef731a7773a37a3abebf80cb5dcb0c173463769a604d300304be99502f0', 'setGrayScale: grey(screen) == offscreen (Unicorn)');
  assert.equal(P.rop3OffscreenProcess(P.rop3ArrayFb565(W, H, seedWords(1)), 0), 'none');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-room-camera.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-room-camera", async () => {
      const W = __imp_2_W;
/** RoP3 (pack 3) native-parity pins — the map CAMERA, the world CURSOR and
 *  Map_drawMap (room-draw / camera / map-effects / world-input area).
 *
 *  Native: .analysis/rop3/native/guest3.arm32 (text VA == file offset).
 *  Golden vectors: tests/fixtures/rop3-parity-room-camera/native-vectors.json
 *  from tools/rop-audit/rop3-world-cpu.py — Unicorn runs the guest's own
 *  Map_* setters, Map_procCamera @0x766f0, Map_procMovingCamera @0x76604,
 *  Map_initVar @0x71600, Map_drawMap @0x751f4 and the Cursor_* routines over
 *  800 seeded random sequences; after EVERY call the whole 0x104-byte camera
 *  block, the 0x26-byte cursor block, _iCameraState, the cursor globals and
 *  the ordered callee/draw log must equal src/packs/rop3/domain/world.js's replay.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. ops 1-5/7-9 never moved the camera or cursor (op1-4 wrote the TARGET
 *      into a draw offset; no Map_procCamera state machine at all) and never
 *      waited — native parks on the tickMovie class (@0x4ae44 epilogue);
 *   2. every map screen effect was an approximation (fade length = b frames,
 *      cover/blind/flash alpha ramps, no zoom/circle/scroll/tone states, the
 *      fade stop byte +0xe2, tone terminals) — now the guest's own cells;
 *   3. the room camera was pinned to the Map_initVar seed (no live scroll);
 *   4. the smooth-camera speed table is {2:20,5:10,10:5,20:2} (@0x74880).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-camera', 'native-vectors.json'), 'utf8'));

test('native words: the routines the vectors were taken from', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256, 'vectors match this binary');
  assert.equal(u32(0x76728), 0xe3510015, 'Map_procCamera: cmp r1,#0x15 (22 camera states)');
  assert.equal(u32(0x76c00), 0xdafffee1, 'fade: level <= 99 -> the +0xe2 stop test @0x7678c');
  assert.equal(u32(0x7678c), 0xe1d42ed2, 'ldrsb r2,[r4,#0xe2] (fade stop byte)');
  assert.equal(u32(0x76c84), 0xe060300c, 'smooth camera: dx = next - cam (Map_MoveGapXY)');
  assert.equal(u32(0x4ae4c), 0xe2555000, 'onFunctions epilogue: r5 = skip byte (0 = the op WAITS)');
  assert.equal(u32(0x4b410), 0xe3a05001, 'op3 (moving camera) continues: mov r5,#1');
  assert.equal(u32(0x4afe0), 0xe3a05001, 'ops 69/71 continue: mov r5,#1');
  assert.equal(u32(0x49fd4), 0xe3a00001, 'tickMovie map class: BUSY after Map_procCamera');
  assert.equal(u32(0x748b0), 0xea000043, 'smooth speed table idx 8 (speed 10) -> +0x79 = 5');
  assert.equal(u32(0x51e04), 0xeb009239, 'GameFrame_Render: bl Map_procCamera every idle frame');
  assert.equal(u32(0x7633c), 0xebfefeb3, 'Map_drawMap: bl Cursor_drawCursor (arg != 0)');
});

test('world3 replays every native camera / cursor / drawMap vector exactly', () => {
  assert.ok(VEC.cases.length >= 800);
  let steps = 0;
  let itemIcons = 0;
  let itemBullets = 0;
  for (const c of VEC.cases) {
    const trace = replayWorldCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    assert.equal(dig, c.digest, `${c.label}: trace differs from the guest`);
    steps += trace.length;
    for (const t of trace) {
      for (const e of t[t.length - 1]) {
        if (e[0] === 'effect' && e[3] === 1000 + 0xab) itemBullets += 1;
        else if (e[0] === 'effect' && e[3] >= 1000 && e[3] < 1000 + 0x36) itemIcons += 1;
      }
    }
  }
  assert.ok(steps > 40000, `exercised ${steps} native calls`);
  assert.ok(itemIcons > 50 && itemBullets > 20, `item cursor draws compared (icons ${itemIcons}, bullet items ${itemBullets})`);
});

test('Map_initVar: DP rect / show box / centred camera from the live LCD', () => {
  const w = W.createRoP3World({ lcdW: 240, lcdH: 400 });
  W.mapLoad(w, 480, 560);
  const v = W.rop3WorldView(w);
  assert.deepEqual([v.dpX, v.dpY, v.dpW, v.dpH], [0, 45, 240, 280]);
  assert.deepEqual([v.showX, v.showY, v.showW, v.showH], [0, 45, 240, 280]);
  assert.deepEqual([v.camX, v.camY, v.maxCamX, v.maxCamY], [120, 140, 240, 280]);
});

test('smooth camera walks at the +0x79 speed and releases on arrival', () => {
  const w = W.createRoP3World();
  W.mapLoad(w, 480, 280);
  W.mapSetEvtSmoothCamera(w, 0, 0, 10, 0); // speed 10 -> 5 px/frame
  assert.equal(w.cameraState, 1);
  const xs = [];
  while (w.cameraState !== 0 && xs.length < 100) { W.mapProcCamera(w); xs.push(W.rop3WorldView(w).camX); }
  assert.equal(xs[0], 115, 'first frame moves 5 px');
  assert.equal(xs.at(-1), 0, 'lands on the revised target (x - showW/2 clamped to 0)');
  assert.equal(W.mapIsEffOn(w), 0);
});

test('room-idle OK press: the event runs INSIDE the frame\'s Map_drawMap (checkAndDoEvent @0x4be10 ticks it at @0x4be3c), not on a later frame', async () => {
  assert.equal(u32(0x4bec4), 0xebffffd1, 'EventMgr_OnEventMsgOkKey: bl EventMgr_checkAndDoEvent');
  assert.equal(u32(0x4be3c), 0xeb000024, 'EventMgr_checkAndDoEvent: bl EventMgr_tickEvent (first tick, same frame)');
  assert.equal(u32(0x4be50), 0xebffd83f, 'EventMgr_checkAndDoEvent: bl EventMgr_OnMsgEvent only while it keeps running');
  assert.equal(u32(0x51e0c), 0xeb008cf8, 'GameFrame_Render: bl Map_drawMap');
  const { RoP3GameSession } = await import("../../../src/packs/rop3/application/vm.js");
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 280 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  g.enterMap(0);
  g.game.titleBannerStep = -1;
  g.tick(); // GameFrame_SetElementFunc shows the cursor
  const v = W.rop3WorldView(g.world3);
  g.game.zones = [{ x: v.cursor.x - 10, y: v.cursor.y - 10, w: 20, h: 20, eventId: 7, enabled: true }];
  const order = [];
  g.dispatchEvent = (t, id) => { order.push(['dispatch', t, id, g._world3InDraw === true, g._mainFrameCount]); return true; };
  W.cursorPressOkKey(g.world3);
  let frames = 0;
  while (!order.some((e) => e[0] === 'dispatch') && frames < 40) { g.tick(); frames += 1; }
  const d = order.find((e) => e[0] === 'dispatch');
  assert.ok(d, 'the press animation dispatched');
  assert.deepEqual(d.slice(0, 4), ['dispatch', 2, 7, true], 'dispatched from inside the draw (no next-frame latch)');
  assert.equal(g.world3LastDispatch.verb, 'dispatchEvent(2,7)');
});

test('[P3-C08] Map_EffdrawMap replays the guest on all 800 camera states (Unicorn: GM_DrawEffectClip + Objects_drawObject logs)', () => {
  const words = [
    [0x4c294, 0xeb00a3d6, 'Render: bl Map_drawMap'], [0x4c298, 0xe5d63452, 'ldrb [em+0x452]'], [0x4c2a0, 0x0affff7b, 'latch 0 -> skip'],
    [0x4c2a4, 0xe5d60456, 'ldrb [em+0x456] (s8 effect)'], [0x4c2b4, 0xe19610f3, 'ldrsh [em+0x454] (alpha)'], [0x4c2bc, 0xeb00a23b, 'bl Map_EffdrawMap'],
    [0x4c08c, 0x0a000080, 'offscreen byte 0 -> the live-map branch'],
    [0x74c44, 0xe5d32076, 'covered +0x76'], [0x74c50, 0xe5d3b0cc, 'deleted +0xcc'], [0x74cd8, 0xe3a0e010, 'mode 0x10'],
    [0x74d38, 0xebff9c08, 'bl GM_DrawEffectClip'], [0x74e20, 0xe3a07001, 'def hold 1'], [0x74e34, 0xeb003b20, 'def bl Objects_drawObject'],
    [0x75120, 0xe3a08001, 'top hold 1'], [0x75134, 0xeb003a60, 'top bl Objects_drawObject'], [0x7517c, 0xe3a09001, 'par hold 1'],
    [0x751a4, 0xe3a00005, 'par kind 5'], [0x751c0, 0xeb003a3d, 'par bl Objects_drawObject'],
  ];
  for (const [va, w, why] of words) assert.equal(u32(va), w, `@0x${va.toString(16)} ${why}`);
  const E = [17, 0, -1, 5, -128]; const A = [255, 50, 100, 18];
  const all = []; let hidden = 0; let objects = 0;
  VEC.cases.forEach((c, i) => {
    const t = replayWorldCase(c);
    const w = W.createRoP3World({ lcdW: c.lcd[0], lcdH: c.lcd[1] });
    w.cam.set(Buffer.from(t[t.length - 1][1], 'hex')); // the camera block after the case's last native step
    const lists = { def: c.lists.def, top: c.lists.top, par: c.lists.par, col: (k, j) => c.cols[`${k}:${j}`] ?? [0, 0, 0, 0] };
    const L = W.mapEffdrawMap(w, E[i % 5], A[i % 4], lists).map((o) => (o.op === 'effMapImg'
      ? ['clip', o.x, o.y, o.w, o.h, o.sx, o.sy, 16, 0, 100, 100, o.blend, o.alpha, 5, 9]
      : ['object', o.kind, o.idx, o.x, o.y, o.effect, o.alpha, 1]));
    all.push(L);
    if (L.length === 0) hidden += 1;
    objects += L.filter((l) => l[0] === 'object').length;
  });
  assert.deepEqual([all.length, hidden, objects], [800, 331, 2826]);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 16), '9f36b74d3ce1d086');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-room-evtfx.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-room-evtfx", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** RoP3 (pack 3) native-parity pins — the EventMgr screen tone / mosaic lane
 *  (map-effects area): EventMgr_setPTone @0x40ed4, changePTone @0x40f94,
 *  setSTone @0x41008, changeSTone @0x410cc, setMosaic @0x418a0 and the
 *  per-frame EventMgr_procEvt @0x41140, plus the EventMgr_Render draws.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-evtfx/native-vectors.json
 *  from tools/rop-audit/rop3-evtfx-cpu.py (Unicorn, 500 seeded sequences,
 *  nothing stubbed). After EVERY call the `_eventManager` cells
 *  +0x5a0..+0x5cf must equal src/packs/rop3/domain/event-effects.js.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. one invented alpha ramp ((to-from)*steps/100 per frame, 100/steps
 *      frames) for all four tone ops — native: a/b (or (to-from)/steps) per
 *      frame over b (or steps) frames counted on +0x5b9, a > 100 forcing 2
 *      frames, the overshoot clamp and the sTone change arm's +0x5bb quirk;
 *   2. the mosaic (op77) never drawn and never waited on;
 *   3. pTone and sTone painted as one overlay — native draws sTone right
 *      after Map_drawMap and pTone over the text/UI (EventMgr_Render
 *      @0x4c098 / @0x4c1b8), mosaic last (@0x4c244), event frames only.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-evtfx', 'native-vectors.json'), 'utf8'));

test('native words: the tone / mosaic routines and their draw sites', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x4a018), 0xebffdc48, 'tickMovie: bl EventMgr_procEvt while +0x5b8');
  assert.equal(u32(0x4c098), 0xe5d635bd, 'EventMgr_Render: ldrb r3,[r6,#0x5bd] (sTone after the map)');
  assert.equal(u32(0x4c1b8), 0xe5d635af, 'EventMgr_Render: ldrb r3,[r6,#0x5af] (pTone over the UI)');
  assert.equal(u32(0x4c244), 0xebffcbb3, 'EventMgr_Render: bl DM_ProdLcdMosaic');
  assert.equal(u32(0x41274), 0xe5d0c5bb, 'procEvt sTone change: ldrb ip,[r0,#0x5bb] (the pTone step — native quirk)');
});

test('evtfx3 replays every native tone / mosaic vector exactly', () => {
  assert.ok(VEC.cases.length >= 500);
  let steps = 0;
  for (const c of VEC.cases) {
    const trace = replayEvtFxCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    steps += trace.length;
  }
  assert.ok(steps > 10000, `exercised ${steps} native calls`);
});

test('the corpus sTone change (70 -> 100 in 5) walks +6 per frame; the terminal overshoots to 106 (no pTone step -> no clamp)', () => {
  const fx = E.createEvtFx();
  E.evtChangeSTone(fx, false, 70, 100, 5);
  const walk = [];
  while (fx.r8(E.EVTFX.LATCH) !== 0 && walk.length < 20) { E.evtProcEvt(fx, false); walk.push(fx.r8(E.EVTFX.S_ALPHA)); }
  // the terminal frame restarts from the target and adds the step again; the
  // clamp @0x41290 is gated on the PTONE step +0x5bb (0 here), so it stays 106.
  assert.deepEqual(walk, [76, 82, 88, 94, 100, 106]);
  assert.deepEqual(E.evtSToneOps(fx, 240, 400).map((o) => o.op), ['fillAlpha']);
});

test('mosaic UM_Rand timing: two samples per VM frame inside EventMgr_Render (@0x3f1b4/@0x3f1cc), none when the event ends or skips', async () => {
  // native words: EventMgr_Render ticks the event first (@0x4c024), returns
  // on tickEvent == 0 (@0x4c02c) / the skip byte (@0x4c034), and the mosaic
  // is its last call (@0x4c244); DM_ProdLcdMosaic draws sx then sy.
  assert.equal(u32(0x4c024), 0xebffffaa, 'bl EventMgr_tickEvent');
  assert.equal(u32(0x4c244), 0xebffcbb3, 'bl DM_ProdLcdMosaic');
  assert.equal(u32(0x3f1b4), 0xeb014137, 'bl UM_Rand @0x8f698 (sx)');
  assert.equal(u32(0x3f1cc), 0xeb014131, 'bl UM_Rand @0x8f698 (sy)');
  const { RoP3GameSession } = await import("../../../src/packs/rop3/application/vm.js");
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  g.enterMap(0);
  const calls = [];
  const rng = g.rng.bind(g);
  g.rng = (lo, hi) => { calls.push([lo, hi]); return rng(lo, hi); };
  g.evtFx.w8(E.EVTFX.M_LEVEL, 7);
  // room idle: GameFrame_Render never draws the mosaic
  g.wait = null; g.funcQueue = [];
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls, [], 'room idle frame: no mosaic samples');
  assert.equal(g.world3Mosaic, null);
  // an event frame (a held delay): exactly the two mosaic samples, LCD 240x400 / block 7 -> rem 2, 1
  g.wait = 'delay'; g.delayTicks = 1000;
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls.slice(-2), [[0, 240 % 7 - 1], [0, 400 % 7 - 1]]);
  assert.equal(g.world3Mosaic.length, 1);
  assert.deepEqual(g.world3Mosaic[0].rands.length, 2);
  // a divisible size samples 0..block>>2
  g.evtFx.w8(E.EVTFX.M_LEVEL, 8);
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls.slice(-2), [[0, 2], [0, 2]]);
  // skipping: EventMgr_Render returns before any draw
  g.skipping = true;
  calls.length = 0;
  g._mosaicFrameEnd();
  assert.deepEqual(calls, []);
  assert.equal(g.world3Mosaic, null);
});

// ---------------------------------------------------------------- [P3-C06] offscreen mode byte

const mkOff = (hex, extra = []) => new RoP3GameSession({
  maps: [
    { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
      functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] }, strings: { count: 0, entries: [] } },
    ...extra,
  ],
  sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0,
});

test('[P3-C06] native words: op64/op76 arms, setBlur/setGrayScale guards, freeOffscreen, drawOffScreen, releaseRes', () => {
  for (const [va, w, why] of [
    [0x45688, 0xe1d300de, 'op64 ldrsb b0'], [0x45690, 0x13a00001, 'movne r0,#1'], [0x4569c, 0xeafff459, 'b EventMgr_setBlur'],
    [0x4547c, 0xe1d300de, 'op76 ldrsb b0'], [0x45490, 0xeafff4ac, 'b EventMgr_setGrayScale'],
    [0x42824, 0xe5d305f8, 'setBlur ldrb [em+0x5f8]'], [0x4282c, 0xe1b06c40, 'asrs (s8)'], [0x42830, 0x0a000007, 'on only from 0'],
    [0x42844, 0xe3530001, 'off: cmp #1'], [0x42848, 0x1afffff9, 'bne return'], [0x42850, 0xeaffffb3, 'b freeOffscreen'],
    [0x42858, 0xe5c355f8, 'mode := 1'], [0x4285c, 0xebffe5c2, 'bl DM_makeOffScreenBuffer'], [0x42860, 0xe1a00006, 'r0 = 0'],
    [0x42864, 0xeb00ca62, 'bl Map_drawMap(0)'], [0x4286c, 0xe1a01005, 'n = 1'], [0x4287c, 0xeaffe725, 'b DM_BoxBlurLCD'],
    [0x42768, 0xe5d345f8, 'setGrayScale ldrb'], [0x42770, 0xe1b04c44, 'asrs'], [0x42774, 0x0a000009, 'on only from 0'],
    [0x4278c, 0xe3530002, 'off: cmp #2'], [0x42790, 0x1afffff8, 'bne return'], [0x4279c, 0xeaffffe0, 'b freeOffscreen'],
    [0x427a4, 0xe5c325f8, 'mode := 2'], [0x427a8, 0xebffe5ef, 'bl DM_makeOffScreenBuffer'], [0x427b0, 0xeb00ca8f, 'bl Map_drawMap(0)'],
    [0x427c0, 0xebffde97, 'bl DM_GrayLcd'], [0x427f4, 0xeb013932, 'bl MC_grpCopyFrameBuffer (offscreen <- lcd)'],
    [0x42738, 0xe5c235f8, 'freeOffscreen: mode := 0'], [0x4273c, 0xeaffe5f8, 'b DM_releaseOffScreenBuffer'],
    [0x426c8, 0xe5d225f8, 'drawOffScreen ldrb'], [0x426d0, 0x0a00000e, 'mode 0 -> nothing'], [0x4270c, 0xeb01396c, 'bl MC_grpCopyFrameBuffer (lcd <- offscreen)'],
    [0x4a8f4, 0xebffdf8a, 'releaseRes bl freeOffscreen'], [0x4a988, 0xebffffd8, 'initValue bl releaseRes'], [0x77240, 0xebff4daa, 'Map_releaseMap bl releaseRes'],
  ]) assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('[P3-C06] rop3OffscreenStep: on only from mode 0, off only on an exact match (Unicorn lifecycle)', () => {
  const row = (m, w, on) => { const r = rop3OffscreenStep(m, w, on); return [r.mode, r.capture, r.free]; };
  assert.deepEqual([row(0, 1, true), row(0, 2, true)], [[1, true, false], [2, true, false]]);
  assert.deepEqual([row(1, 1, true), row(1, 2, true), row(2, 1, true), row(2, 2, true)], [[1, false, false], [1, false, false], [2, false, false], [2, false, false]]);
  assert.deepEqual([row(1, 1, false), row(2, 2, false)], [[0, false, true], [0, false, true]]);
  assert.deepEqual([row(0, 1, false), row(0, 2, false), row(2, 1, false), row(1, 2, false)], [[0, false, false], [0, false, false], [2, false, false], [1, false, false]]);
});

test('[P3-C06] ops 76/64 drive [em+0x5f8]: one capture Map_drawMap(0), no live map while set, resumes on the off frame; skip, map load and run reset clear it', () => {
  // op76[1] op13[3] op64[1] op64[0] op76[0] op13[3] op76[0]
  const g = mkOff('4c010d03400140004c000d034c00');
  let draws = 0;
  const inner = g._world3DrawMapInner.bind(g);
  g._world3DrawMapInner = (c) => { draws += 1; return inner(c); };
  g.enterMap(0); // the entry event's first frame runs op76[1]
  assert.deepEqual([g.offscreenMode, g.offscreenLoad.seq, g.offscreenLoad.kind, draws], [2, 1, 2, 1], 'mode 2 + ONE Map_drawMap(0) @0x427b0');
  assert.equal(g.offscreenLoad.frame, g.world3Frame, 'the capture is that draw\'s op list');
  const trace = [];
  while (!(g.wait === null && g.funcQueue.length === 0) && trace.length < 20) { draws = 0; g.tick(); trace.push([g.game.latchedOpcode, g.offscreenMode, draws]); }
  assert.deepEqual(trace, [
    [13, 2, 0], [13, 2, 0], [13, 2, 0], // no Map_drawMap @0x4c294 while set (drawOffScreen @0x4c090)
    [64, 2, 0], [64, 2, 0],             // blur on/off while grey: untouched, no draw (@0x42830 / @0x42848)
    [76, 0, 1],                         // grey off: Render reads the byte after tickEvent -> live map this frame
    [13, 0, 1], [13, 0, 1], [13, 0, 1], [76, 0, 1], [76, 0, 0],
  ]);
  assert.deepEqual(g.effects.filter((e) => e.type === 'grayScale').map((e) => e.on), [true, false, false]);
  assert.deepEqual(g.effects.filter((e) => e.type === 'blur').map((e) => e.on), [true, false]);
  assert.deepEqual(g.snapshot().offscreen, { mode: 0, seq: null });
  const k = mkOff('4c010d03400140004c000d034c00');
  k.enterMap(0);
  k.setSkipEvent(true);
  k.tick();
  assert.deepEqual([k.wait, k.offscreenMode, k.offscreenLoad], [null, 0, null], 'under skip the pair runs in one drain');
  const m = mkOff('40010d0a', [{ id: 1, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } }]);
  m.enterMap(0);
  assert.deepEqual([m.offscreenMode, m.offscreenLoad.kind], [1, 1], 'op64[1]: blur');
  m.wait = null; m.funcQueue = [];
  m.enterMap(1);
  assert.deepEqual([m.offscreenMode, m.offscreenLoad], [0, null], 'every map load: releaseRes -> freeOffscreen @0x4a8f4');
  const r = mkOff('4c010d0a');
  r.enterMap(0);
  r.wait = null; r.funcQueue = [];
  r.resetRoP3Run();
  assert.deepEqual([r.offscreenMode, r.offscreenLoad], [0, null]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-parity-room-mapimg.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-parity-room-mapimg", async () => {
      const W = __imp_2_W;
      const replay = __imp_3_replay;
/** RoP3 (pack 3) native-parity pins — the map image LAYERS (room-draw area):
 *  Map_drawBgi @0x72d14 (+ Map_setBgiType @0x73704 / Map_loadBgi @0x735f8),
 *  Map_drawFgi @0x73730 (+ Map_setFgiRgbType @0x74134 / Map_loadFgi
 *  @0x74054), Map_drawTape @0x72870 and Map_drawFireEffect @0x74300.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-mapimg/native-vectors.json
 *  from tools/rop-audit/rop3-mapimg-cpu.py (Unicorn, 600 seeded sequences of
 *  loads / camera moves / shakes / option bytes / MainFrame parities / raw
 *  cell pokes and draws). After EVERY call the whole 0xbc-byte map block, the
 *  camera block and the ordered draw-call log (GM_DrawEffectClip /
 *  GM_DrawEffect with every argument, SP_drawSprite, DM fills) must equal
 *  src/packs/rop3/domain/world.js.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. the bgi layer was a flat 60% tint of the cond-13 colour (no image, no
 *      parallax/ribbon scroll, no _iOptionSel[4] gate, no show-box fill);
 *   2. the fgi layer was a flat alpha tint (no image / sprite / ribbon);
 *   3. Map_drawTape (the letterbox bars) was never painted;
 *   4. the fire layer was a guessed ember wash — native is five
 *      DM_FillRectBlendingRGB mode-5 bands (@0x7445c-@0x7446c colours).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-mapimg', 'native-vectors.json'), 'utf8'));
test('native words: the layer routines the vectors were taken from', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x72da0), 0xe5d33004, 'Map_drawBgi: ldrb r3,[r3,#4] (_iOptionSel[4])');
  assert.equal(u32(0x73750), 0xe5d33003, 'Map_drawFgi: ldrb r3,[r3,#3] (_iOptionSel[3])');
  assert.equal(u32(0x72e38), 0xe1d534f8, 'Map_drawBgi vertical: ldrsh r3,[r5,#0x48] (the FGI word, native quirk)');
  assert.equal(u32(0x7445c), 0x00c89334, 'fire band colour 0');
  assert.equal(u32(0x7446c), 0x00fffa4e, 'fire band colour 4');
  assert.equal(u32(0x53d9c), 0xe3a00004, 'OptMainMenu_setFirst: row 4 ...');
  assert.equal(u32(0x53da0), 0xe3a01001, '... := 1 (the bgi layer defaults ON)');
});

test('world3 replays every native bgi / fgi / tape / fire vector exactly', () => {
  assert.ok(VEC.cases.length >= 600);
  let steps = 0;
  let draws = 0;
  let pins = 0;
  for (const c of VEC.cases) {
    const trace = replay(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    steps += trace.length;
    for (const t of trace) {
      draws += t[3].filter((e) => e[0] === 'clip' || e[0] === 'effect' || e[0] === 'spr').length;
      pins += t[3].filter((e) => e[0] === 'effect' && e[5] === 8 && e[12] === 0x21).length;
    }
  }
  assert.ok(pins > 300, `pin-light halves compared (${pins})`);
  assert.ok(steps > 15000, `exercised ${steps} native calls`);
  assert.ok(draws > 3000, `compared ${draws} image/sprite blits`);
});

test('Map_drawTape: the four letterbox bars around the 240x280 show box on 240x400', () => {
  const w = W.createRoP3World({ lcdW: 240, lcdH: 400 });
  W.mapLoad(w, 480, 560);
  const ops = [];
  W.mapDrawTape(w, ops);
  assert.deepEqual(ops.map((o) => [o.x, o.y, o.w, o.h]), [[0, 45, 0, 280], [240, 45, 0, 280], [0, 325, 240, 75], [0, 0, 240, 45]]);
});

test('pack-3 DM_MaskShape / DM_ProcLcdShape / DM_ProdLcdMosaic / DM_FillRect are pack 2\'s routines word for word', () => {
  // Branch words compare with their 24-bit offset masked (the routines sit at
  // other addresses), the trailing literal pools (GOT offsets) are skipped.
  // Identical code -> the pack-2 ports (src/render/rop2/effects.js
  // paintMaskShape, prim565 dmProdLcdMosaic) are exact for pack 3 too.
  const P2 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
  const parsedS2 = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json'), 'utf8'));
  const rawS2 = parsedS2?.symbols ?? parsedS2;
  const S2 = Array.isArray(rawS2)
    ? Object.fromEntries(rawS2.filter((e) => e && typeof e.name === 'string').map((e) => [e.name, { addr: e.value ?? e.addr, size: e.size }]))
    : rawS2;
  const rows = [
    ['DM_MaskShape', 0x3ec08, 1080, 2],
    ['DM_ProcLcdShape', 0x3f054, 196, 2],
    ['DM_ProdLcdMosaic', 0x3f118, 1076, 3],
    ['DM_FillRect', 0x3ebd0, 56, 2],
  ];
  for (const [name, a3, size, pool] of rows) {
    const a2 = S2[name].addr;
    assert.equal(S2[name].size, size, `${name}: same size in both guests`);
    for (let off = 0; off < size - 4 * pool; off += 4) {
      let w3 = BIN.readUInt32LE(a3 + off);
      let w2 = P2.readUInt32LE(a2 + off);
      if (((w3 >>> 25) & 7) === 5) { w3 = (w3 & 0xff000000) >>> 0; w2 = (w2 & 0xff000000) >>> 0; }
      assert.equal(w3, w2, `${name} +0x${off.toString(16)}`);
    }
  }
});

test('Map_loadMapImage: ids 3/0xd/0x30 load the DOUBLED image (2W), 0x11/0x21/0x26 the mirrored 0x10/0x20/5 record', async () => {
  const { rop3MapImageSource, rop3MapImageDims } = await import("../../../src/packs/rop3/presentation/render/room.js");
  assert.equal(u32(0x76fe8), 0xe3540003, 'cmp r4,#3');
  assert.equal(u32(0x76fec), 0x1354000d, 'cmpne r4,#0xd');
  assert.equal(u32(0x77004), 0xebff95a6, 'bl GM_LoadDoubleImage');
  assert.equal(u32(0x77054), 0xe3540030, 'cmp r4,#0x30 (the third doubled room)');
  assert.equal(u32(0x77014), 0xe3a01008, 'DM_ConvertImageMirror(cell, 8)');
  assert.deepEqual(rop3MapImageSource(3), { name: 'mt/IMG_M_03', mode: 'double' });
  assert.deepEqual(rop3MapImageSource(0x30), { name: 'mt/IMG_M_48', mode: 'double' });
  assert.deepEqual(rop3MapImageSource(0x11), { name: 'mt/IMG_M_16', mode: 'mirror' });
  assert.deepEqual(rop3MapImageSource(0x26), { name: 'mt/IMG_M_05', mode: 'mirror' });
  assert.deepEqual(rop3MapImageSource(7), { name: 'mt/IMG_M_07', mode: 'plain' });
  // the minigame agent's Unicorn run of GM_LoadDoubleImageResID: 223 -> 446 wide
  const dbl = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames', 'double-image.json'), 'utf8')).double;
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const dims = (name) => {
    const rec = mf.records.find((r) => r.name === name);
    const im = rec ? mf.images.find((i) => i.id === rec.imageIds[0]) : null;
    return im ? { w: im.width, h: im.height } : null;
  };
  for (const d of dbl) {
    const id = Number(d.name.slice(-2));
    assert.deepEqual(rop3MapImageDims(id, dims), { w: d.w, h: d.h }, `${d.name}: the native loaded size`);
  }
  assert.deepEqual(rop3MapImageDims(0x11, dims), dims('mt/IMG_M_16'), 'room 17 is the 240-wide mirrored 16, not the staged 250-wide _17');
});

test('[P3-C06] EventMgr_Render: drawOffScreen replaces Map_drawMap while [em+0x5f8] != 0 (@0x4c07c-@0x4c090 / @0x4c294 / effdraw @0x4c2bc)', () => {
  for (const [va, w, why] of [
    [0x4c07c, 0xebffc88c, 'DM_FillRectRGB(lcd,0,0,W,H,0)'], [0x4c080, 0xe5d605f8, 'ldrb [em+0x5f8] (after tickEvent)'],
    [0x4c088, 0xe1b00c40, 'asrs'], [0x4c08c, 0x0a000080, 'beq -> Map_drawMap'], [0x4c090, 0xebffd986, 'bl EventMgr_drawOffScreen'],
    [0x4c294, 0xeb00a3d6, 'bl Map_drawMap(0)'], [0x4c2bc, 0xeb00a23b, 'bl Map_EffdrawMap (live branch only)'],
  ]) assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 6, hex: '4c010d034c00' }] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  g.enterMap(0); // op76[1] op13[3] op76[0]
  const cap = g.world3Frame;
  assert.equal(g.offscreenLoad.frame, cap);
  for (let k = 0; k < 3; k += 1) { g.tick(); assert.equal(g.world3Frame, cap, `delay frame ${k}: no Map_drawMap(0)`); }
  g.tick();
  assert.equal(g.offscreenMode, 0);
  assert.notEqual(g.world3Frame, cap, 'the off frame draws the live map again');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
