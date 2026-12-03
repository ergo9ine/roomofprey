// Regenerate tests/fixtures/rop5-scene/live.json from shipped bytes.
// Usage: node tests/fixtures/rop5-scene/regen-live.mjs
//
// Captures REAL published states from the interpreter (src/game/rop5/vm.js)
// running the shipped first-chapter scene (chunk 2, block 1006) plus the boot
// intro (block 1 -> block 1001), and the shipped-table anchors the live scene
// consumes: the CHARACTER sheet setNo per speaking char (u16@0x22, stride 52,
// SetTalkChar @0x13f7b4), the SOUND-sheet voice file per dialogue voice id
// (op65 -> ChPlayVoice @0x10f5a3 unless -1), one real timed select (op102),
// and one real TALK_MOTION BefMotData row (SetTalkCharMotion @0x13f71c).
// Text is kept as real UTF-8; tag control bytes stay as the engine bytes.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';
import { parseRoP5Tables, getRoP5SoundFileName } from '../../../src/packs/rop5/core/tables.js';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT_FIX = join(HERE, '..', 'rop5-script');
const meta = JSON.parse(readFileSync(join(SCRIPT_FIX, 'streams.json'), 'utf8'));
const blob = readFileSync(join(SCRIPT_FIX, 'streams.bin'));
const u8 = new Uint8Array(blob.buffer, blob.byteOffset, blob.length);
const realChunk = (i) => {
  const e = meta[i];
  return { bytes: u8.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};

const gs = {
  getMainCharacter: () => 0, getSwitchCollData: () => 0, setSwitchCollLock: () => {},
  setSwitchCollData: () => ({ cb: 'now', wrote: false, firstGain: false, journal: null, extra: null, cell: 0 }),
  getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, insertItem: () => true, removeItemIdx: () => {}, useSpecificItem: () => {},
  getSwitchExtra: () => 0, getSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false, getItemCursor: () => 0,
  readMgrByte: () => 0, getLoadingGuard: () => 0, isFormType1Open: () => false, isInquiryFormOpen: () => false,
};
const keepKeys = ['k', 'op', 'speaker', 'voice', 'text', 'ch', 'args', 'align', 'bgType', 'show', 'name', 'mode', 'audio', 'frames', 'ms', 'value', 'options', 'idx', 'popupId', 'kind', 'shown'];
function keepEvent(e) {
  const o = {};
  for (const k of keepKeys) if (k in e && e[k] !== undefined) o[k] = e[k];
  return o;
}
const RESOLVE = (s, w) => {
  if (w === 'delay-ms' || w === 'delay-frames') return true;
  if (w === 'text') { s.advanceText(); s.resolvePrintBox(); return true; }
  if (w === 'printbox') { s.resolvePrintBox(); return true; }
  if (w === 'effdelay') { s.notifyEffCutEnd(0); s.notifyEffCutEnd(1); s.notifyEffCutEnd(2); return true; }
  const verb = {
    voice: 'resolveVoice', mapname: 'resolveMapName', mono: 'resolveMonoFade', field: 'resolveField',
    obj: 'resolveObj', camera: 'resolveCamera', fadestate: 'resolveFadeState', bgeffect: 'resolveBGEffect',
    focusline: 'resolveFocusLine', effect: 'resolveEffect', cutin: 'resolveCutIn', closeup: 'resolveCloseup',
    inquiry: 'resolveInquiry', subfield: 'resolveSubField',
  }[w];
  if (verb) { s[verb](); return true; }
  if (w === 'popup') { s.closePopup(); s.resolveSwitch(); return true; }
  return false;
};
function drive(chunks, block) {
  const s = createRoP5Session({ chunks, gameState: gs, rng: () => 0x12345678 });
  s.fireBlock(block);
  let t = 1000;
  const events = [];
  const unknownKinds = new Set();
  let stalls = 0;
  for (let i = 0; i < 400; i += 1) {
    const st = s.tick(t); t += 16;
    for (const e of s.takeEvents()) events.push(keepEvent(e));
    const w = st.waits || [];
    let stalled = false;
    for (const kind of w) if (!RESOLVE(s, kind)) { unknownKinds.add(kind); stalls += 1; stalled = true; }
    if (st.state === 'idle' && w.length === 0) break;
    if (stalled) break; // scene boundary (network/switch/choice): events already captured
  }
  drive.unknown = [...unknownKinds];
  return { events, stalls, finalState: s.state().finishedBlock };
}

// Real chapter-1 scene: chunk 2, block 1006 (speakers, voices, fades, chars).
const chapter = drive(new Map([[1, realChunk(1)], [2, realChunk(2)]]), 1006);
// Boot intro: block 1 -> block 1001 (effect-sprite layers, tagged narration).
const intro = drive(new Map([[1, realChunk(1)], [2, realChunk(2)]]), 1);
// Both drives stop at a scene boundary (a wait whose release is out-of-scene
// — network/switch/popup), which is expected; the published events up to that
// boundary are what the port replays.
const assertDrives = () => {
  const chapterPrints = chapter.events.filter((e) => e.k === 'print').length;
  const chapterFades = chapter.events.filter((e) => e.k === 'fadestate').length;
  const chapterChars = chapter.events.filter((e) => e.k === 'talkchar').length;
  const introFx = intro.events.filter((e) => e.k === 'effsprite' || e.k === 'effsprite-del').length;
  if (chapterPrints < 4) throw new Error(`chapter prints ${chapterPrints} (want >= 4)`);
  if (chapterFades < 2) throw new Error(`chapter fades ${chapterFades} (want >= 2)`);
  if (chapterChars < 2) throw new Error(`chapter talkchar ${chapterChars} (want >= 2)`);
  if (introFx < 2) throw new Error(`intro effsprite ${introFx} (want >= 2)`);
};
assertDrives();

// ---- shipped-table anchors ----
const xlsx = await extractEntry(DEFAULT_PACK, 'xlsx.png');
const tables = parseRoP5Tables(new Uint8Array(xlsx.data.buffer, xlsx.data.byteOffset, xlsx.data.byteLength));
const dv = (sheet, row, byte, get) => {
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + row * sheet.stride, sheet.stride);
  return view[get](byte, true);
};
const CHAR = tables.sheets.SET_06;
const speaking = [...new Set(chapter.events.filter((e) => e.k === 'print' && e.speaker >= 0 && e.speaker < 53).map((e) => e.speaker))].sort((a, b) => a - b);
const characters = speaking.map((c) => ({ char: c, setNo: dv(CHAR, c, 0x22, 'getUint16') }));
const voiceIds = [...new Set(chapter.events.filter((e) => e.k === 'print' && e.voice >= 0).map((e) => e.voice))].sort((a, b) => a - b);
const voices = voiceIds.map((v) => ({ voice: v, file: getRoP5SoundFileName(tables, v) }));

// TALK_MOTION (set 20) BefMotData: s8[col=motion] of row=char, motion 0..33.
const TM = tables.sheets.SET_20;
const talkMotion = {
  count: TM.count, stride: TM.stride,
  rows: speaking.map((c) => ({ char: c, s8: Array.from({ length: 34 }, (_, m) => dv(TM, c, m, 'getInt8')) })),
};

// One real timed select (op102 mode 0/1 with timer>0) + its answers (op104).
function findTimedSelect() {
  for (const e of meta) {
    if (!e.streamLen) continue;
    let p; try { p = parseRoP5Script(u8.subarray(e.streamOff, e.streamOff + e.streamLen), { bank: e.bank, count: e.hdrB, chunkIndex: e.i }); } catch { continue; }
    for (const b of p.blocks) {
      const bs = b.commands;
      for (let k = 0; k < bs.length; k += 1) {
        if (bs[k].op !== 102) continue;
        const a = bs[k].args.argv;
        const g = (j) => (a[j] && !a[j].indirect ? a[j].raw : null);
        const modeRaw = g(1); const timer = g(2); const defRaw = g(3);
        if (modeRaw === null || timer === null || defRaw === null) continue;
        const mode = modeRaw & 0xff; const def = ((defRaw & 0xffff) << 16) >> 16;
        if (!(mode === 0 || mode === 1) || !(timer > 0)) continue;
        const q = (() => { for (let m = k + 1; m < bs.length && bs[m].op !== 105; m += 1) if (bs[m].op === 103) return bs[m].args.argv[0]?.text ?? null; return null; })();
        const answers = [];
        for (let m = k + 1; m < bs.length && bs[m].op !== 105; m += 1) if (bs[m].op === 104) { const ta = bs[m].args.argv; if (ta[0]?.text != null) answers.push(ta[0].text); }
        if (answers.length === mode + 2 && answers.every((x) => typeof x === 'string')) {
          return { chunk: e.i, block: b.id, kind: g(0), mode, timerSec: timer, defaultBranch: def, question: q, answers };
        }
      }
    }
  }
  return null;
}
const select = findTimedSelect();
if (!select) throw new Error('no drivable timed select found');

const out = {
  kind: 'rop5.sceneLive',
  chapter: { block: 1006, chunk: 2, events: chapter.events },
  intro: { block: 1001, events: intro.events },
  characters,
  voices,
  talkMotion,
  select,
};
writeFileSync(join(HERE, 'live.json'), `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log('wrote live.json: chapter events', chapter.events.length, 'intro', intro.events.length,
  'speaking', speaking, 'voices', voiceIds.length, 'select block', select.block, 'timer', select.timerSec);
