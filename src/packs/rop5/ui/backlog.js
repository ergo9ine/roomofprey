/** RoP5 form 9 backlog (dialogue history) model — `cGameInBackLogMenu`.
 *
 * Pure state machine: no canvas, no DOM, no audio. Every routine mirrors
 * one native function (addresses inline):
 * - entry TalkS `0x145e3c` / TalkB `0x145dbc` (CheckExistForm(9) gate,
 *   ShowForm, SetAutoMode(0,1)); the play loop owns that call site.
 * - OnConstruct @0x13d8cc: metrics [0x11c..0x127], __CheckLogData @0x13d76c,
 *   bottom anchor [0x134], __CheckScrollBarEnable @0x13d7f8, tail
 *   ChStopVoice(0) @0x13da84.
 * - OnSpriteEnd @0x13d220: appear clocks; back+area shown when the title
 *   appear sprite ends @0x13d25c-72.
 * - scroll: __SetScrollParam @0x13daa8, __ScrollProc @0x13dbc0,
 *   __ChangeFirstLineIndex_byPosOffset @0x13db74, ScrollUp @0x13db2c,
 *   ScrollDown @0x13dae2.
 * - input: __InputProc_TextArea @0x13dcfc, __InputProc_ScrollBarBody
 *   @0x13d27c, thumb anim @0x13d3fa-74, BackBtn @0x13d1c8.
 * - draw list: text-area OnDraw @0x13df14 + __DrawLogData @0x13d564
 *   (voice latch rect = 2x image size @0x13d606/@0x13d624).
 * - parser mask: cflInputSingleTouchParser events live one frame
 *   (cflInput::Unlock @0x1b9658 -> mask &= 0xf); `st.input` is that mask.
 * - NB-03 (flick entry `KeyProcPrintFlick` @0x145ebc) is dead code: zero
 *   xrefs; deliberately not ported.
 * @module ui/rop5/backlog
 */
import { roP5AnchoredLayout } from '../core/coords.js';
import { isRoP5SmallUi, layoutRoP5Dialogue } from './dialogue.js';
import { rop5FontSlot, ROP5_FONT_SLOTS } from '../render/typography.js';
import { getRoP5Text } from '../core/tables.js';
import { applyRoP5Patch, getActiveRoP5PatchPolicy } from '../core/patches/policy.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const u8 = (v) => v & 0xff;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const u16 = (v) => v & 0xffff;
const f32 = Math.fround;

export const ROP5_BACKLOG_FORM_ID = 9; // cBaseFormBackLog, ID word @0x2b6110
export const ROP5_BACKLOG_GAMEUI_SET = 8; // gameui.png/1_8.bin
export const ROP5_BACKLOG_SPRITE_SET = 15; // every form-9 sprite control
export const ROP5_BACKLOG_LINE_GAP = 13; // [0x125]=fontH+13 @0x13da0c; SetLineHeight(13) @0x13df78
export const ROP5_BACKLOG_TEXT_X = 30; // DrawString x / voice x (0x1e) @0x13d6a8/@0x13d746
export const ROP5_BACKLOG_TEXT_MARGIN = 60; // [0x11c]-60 @0x13d574/@0x13d7b0
export const ROP5_BACKLOG_NAME_GAP = 10; // [0x120]+10 @0x13d6b2
export const ROP5_BACKLOG_RULE_DY = 5; // fontH+5 @0x13e07e
export const ROP5_BACKLOG_RULE_CAP = 40; // x=40 middle, textW-40 right @0x13e0d4/@0x13e0f0
export const ROP5_BACKLOG_RULE_INSET = 80; // (textW-0x50)*100/40 @0x13e016-62
export const ROP5_BACKLOG_DIM = Object.freeze({ color: 0xff000000, alpha: 80 }); // FillFullAlphaRect(0,0,0,0x50) @0x13ce7a-84
export const ROP5_BACKLOG_NAME_STYLE = Object.freeze({ fill: 0xff748790, outline: 0xff182535 }); // @0x13d758/@0x13d75c
export const ROP5_BACKLOG_BODY_STYLE = Object.freeze({ fill: 0xffffffff, outline: 0xff000000 }); // @0x13d728/@0x13d732
export const ROP5_BACKLOG_APPEAR_TICKS = Object.freeze({ line: 9, deco: 25, title: 13 }); // sum(dur+1) set 15 d1/d4/d7
export const ROP5_BACKLOG_SPRITE_DATA = Object.freeze({
  line: Object.freeze({ rest: 0, appear: 1 }),
  deco: Object.freeze({ rest: 3, appear: 4 }),
  title: Object.freeze({ rest: 6, appear: 7, pressed: 9 }),
  up: Object.freeze({ normal: 12, pressed: 13 }),
  down: Object.freeze({ normal: 14, pressed: 15 }),
});
export const ROP5_BACKLOG_ART_DEFAULTS = Object.freeze({ // SET_40 row offsets (shipped values)
  ruleSet: 17, ruleL: 25, ruleM: 26, ruleR: 27, uiSet: 16, voice: 3, voicePressed: 5, track: 11, thumb: 12,
});
export const ROP5_BACKLOG_ART_OFFSETS = Object.freeze({
  ruleSet: 0x584, ruleL: 0x596, ruleM: 0x59a, ruleR: 0x59e, uiSet: 0x5a0, voice: 0x5a6, voicePressed: 0x5aa, track: 0x5ae, thumb: 0x5b2,
});
export const ROP5_BACKLOG_IMG = Object.freeze({ // staged image headers (pinned by test)
  voice: Object.freeze({ w: 28, h: 38 }), // max(16:3, 16:5) @0x13d9c4-e6
  thumb: Object.freeze({ w: 31, h: 37 }), // 16:12 @0x13d85e-a4
  track: Object.freeze({ w: 31, h: 2 }), // 16:11 (scaleY = 100*bodyH/h @0x13d4b4-be)
});

const P = (offset, reg, idWord, x, y, w, h, s8a, m1, m2, children = []) => Object.freeze({
  offset, reg, kind: 8, idWord, x, y, w, h,
  tail: Object.freeze({ anchorMode: s8a, marginX: m1, marginY: m2 }),
  children: Object.freeze(children),
});
const S = (offset, reg, idWord, w, h, dataIdx) => Object.freeze({
  offset, reg, kind: 3, idWord, x: 0, y: 0, w, h,
  tail: Object.freeze({ spriteSetId: 15, spriteIndex: dataIdx }),
  children: Object.freeze([]),
});

/** The frozen gameui 1_8.bin tree (pinned to the staged blob by test). */
export const ROP5_BACKLOG_FORM = Object.freeze({
  formId: 9,
  header: Object.freeze({ idWord: 0x4001, x: 0, y: 0, w: 960, h: 640 }),
  children: Object.freeze([
    P(44, 0, 0x1, 0, 0, 960, 640, 17, 0, 0),
    P(72, -1, 0x0, 50, 24, 9, 558, 1, 0, 58, [S(108, 1, 0x8001, 9, 800, 0), S(132, 2, 0x2008001, 9, 800, 1), S(156, 3, 0x1008001, 9, 800, 2)]),
    P(180, -1, 0x0, 50, -103, 9, 559, 8, 0, 0, [S(216, 4, 0x8001, 9, 800, 0), S(240, 5, 0x2008001, 9, 800, 1), S(264, 6, 0x1008001, 9, 800, 2)]),
    P(288, -1, 0x0, 24, 18, 26, 622, 0, 0, 0, [S(324, 7, 0x8001, 26, 167, 3), S(348, 8, 0x2008001, 26, 167, 4), S(372, 9, 0x1008001, 26, 167, 5)]),
    P(396, -1, 0x0, 24, 0, 26, 462, 8, 0, 0, [S(432, 10, 0x8001, 26, 167, 3), S(456, 11, 0x2008001, 26, 167, 4), S(480, 12, 0x1008001, 26, 167, 5)]),
    P(504, -1, 0x0, 393, 0, 175, 38, 120, 0, 0, [S(540, 13, 0x8001, 169, 36, 6), S(564, 14, 0x2008001, 169, 36, 7), S(588, 15, 0x1008001, 169, 36, 8), S(612, 16, 0x8001, 169, 36, 9)]),
    P(636, 17, 0x8001, 25, 23, 31, 559, -127, 0, 58, [
      P(672, 18, 0x4001, 0, 0, 31, 27, 0, 0, 0, [S(704, 19, 0x8001, 31, 27, 12), S(728, 20, 0x8001, 31, 27, 13)]),
      P(752, 21, 0x1, 0, 27, 31, 505, 1, 0, 27),
      P(780, 22, 0x4001, 0, 0, 31, 27, 8, 0, 0, [S(812, 23, 0x8001, 31, 27, 14), S(836, 24, 0x8001, 31, 27, 15)]),
    ]),
    P(860, 25, 0x8001, 65, 23, 833, 559, 17, 62, 58),
    P(888, -1, 0x0, 0, 0, 960, 640, 17, 0, 0, [P(920, 26, 0xc001, 0, 0, 880, 58, 24, 80, 0)]),
  ]),
});

/** Anchored absolute rects: SetSize(viewBox) @0x19de18 precedes OnConstruct. */
export function roP5BacklogGeometry(surfW, surfH) {
  const L = roP5AnchoredLayout(ROP5_BACKLOG_FORM, surfW, surfH);
  const at = new Map();
  for (const [c, r] of L) at.set(c.offset, Object.freeze({ ...r }));
  const small = isRoP5SmallUi(surfW, surfH); // IsUseSmallUi @0x13d8e0 picks the member variant
  return Object.freeze({
    surface: Object.freeze({ w: surfW, h: surfH }),
    smallUi: small,
    linePanel: at.get(small ? 180 : 72),
    lineSprite: at.get(small ? 216 : 108),
    decoPanel: at.get(small ? 396 : 288),
    decoSprite: at.get(small ? 432 : 324),
    titlePanel: at.get(504),
    titleSprite: at.get(540),
    scrollbar: at.get(636),
    up: at.get(672),
    upSprite: at.get(704),
    body: at.get(752),
    down: at.get(780),
    downSprite: at.get(812),
    area: at.get(860),
    back: at.get(920),
  });
}

/** SET_40 art numbers; shipped defaults per field when the sheet is absent. */
export function roP5BacklogArtCfg(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows) return ROP5_BACKLOG_ART_DEFAULTS;
  const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  const out = {};
  for (const [k, off] of Object.entries(ROP5_BACKLOG_ART_OFFSETS)) {
    out[k] = off + 2 <= rows.byteLength ? dv.getInt16(off, true) : ROP5_BACKLOG_ART_DEFAULTS[k];
  }
  return Object.freeze(out);
}

/** Speaker name @0x13d6ba-d8: SET_06 slot 1; speaker > 99 -> SET_39 @0xc0. */
export function roP5BacklogNameOf(tables, speaker) {
  try {
    if (!Number.isInteger(speaker) || speaker < 0) return null;
    if (speaker > 99) {
      const rows = tables?.sheets?.SET_39?.rows;
      if (!rows || rows.byteLength < 0xc0 + 4) return null;
      const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
      return getRoP5Text(tables, 'pool', dv.getUint32(0xc0, true));
    }
    const sheet = tables?.sheets?.SET_06;
    if (!sheet?.rows || !sheet.stride) return null;
    if (speaker * sheet.stride + 8 > sheet.rows.byteLength) return null; // 53..99 read OOB natively
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    return getRoP5Text(tables, 'pool', dv.getUint32(speaker * sheet.stride + 4, true));
  } catch {
    return null;
  }
}

/** Per-record measure cache: the analog of [rec+8]/[rec+9] @0x13d7b8-c4. */
export function createRoP5BacklogCache() {
  return { textW: -1, entries: [] };
}

export function measureRoP5BacklogRecords(records, {
  textW, measure, nameOf = null, voiceW = ROP5_BACKLOG_IMG.voice.w, cache = null, patchPolicy = null,
}) {
  const c = cache ?? createRoP5BacklogCache();
  const policy = patchPolicy ?? getActiveRoP5PatchPolicy();
  if (c.patchPolicy !== policy || c.textW !== textW || records.length < c.entries.length) {
    c.patchPolicy = policy;
    c.textW = textW;
    c.entries = [];
  }
  const wrap = textW - ROP5_BACKLOG_TEXT_MARGIN;
  const enc = new TextEncoder();
  const out = [];
  for (let i = 0; i < records.length; i += 1) {
    const r = records[i];
    const speaker = Number.isInteger(r.speaker) ? r.speaker : -1;
    const voice = Number.isInteger(r.voice) ? r.voice : -1;
    const text = typeof r.text === 'string' ? r.text : '';
    let e = c.entries[i];
    if (!e || e.text !== text || e.speaker !== speaker || e.voice !== voice) {
      const bytes = enc.encode(text);
      const bodyLayout = layoutRoP5Dialogue(bytes, { maxWidth: wrap, measure, patchPolicy: policy });
      const lines = u8(bodyLayout.lines.length + (speaker >= 0 ? 1 : 0)); // [rec+9] @0x13d7ba-c4
      let nameBytes = null;
      let nameLayout = null;
      if (speaker >= 0) {
        const name = typeof nameOf === 'function' ? nameOf(speaker) : null;
        if (typeof name === 'string') {
          nameBytes = enc.encode(name);
          const nameX = voice >= 0 ? voiceW + ROP5_BACKLOG_NAME_GAP : 0;
          nameLayout = layoutRoP5Dialogue(nameBytes, { maxWidth: wrap - nameX, measure, patchPolicy: policy });
        }
      }
      e = Object.freeze({ speaker, voice, text, bytes, lines, bodyLayout, nameBytes, nameLayout });
      c.entries[i] = e;
      c.entries.length = i + 1;
    }
    out.push(e);
  }
  return out;
}

const VOICE_STOP = (via) => ({ type: 'audio', event: { k: 'stop', bus: 2, ch: 0 }, via });
const VOICE_PLAY = (id, via) => ({ type: 'audio', event: { k: 'play', bus: 2, ch: 0, id, loop: 1 }, via });

/** Native Slot 0 render height (`50` big / `36` small, `EFont+4`), with the
 * legacy font-size caller value normalized to the render height so the BackLog
 * line pitch is always the native `63` / `49` px. A caller that configures no
 * font at all reads the zero-initialised EFont height member (0), matching
 * OnConstruct's `vt+0x30` read before `SetCurFont(0)` registers a slot;
 * production hosts always pass the configured slot height. */
function rop5BacklogRenderHeight(fontHeight, font, smallUi) {
  const slot0 = rop5FontSlot(0, smallUi);
  let raw = null;
  if (font && typeof font === 'object' && Number.isFinite(font.height)) raw = font.height;
  else if (Number.isFinite(fontHeight)) raw = fontHeight;
  else if (font && typeof font === 'object' && Number.isFinite(font.size)) raw = font.size;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const n = Math.round(raw);
  const bigSize = ROP5_FONT_SLOTS.slot0.big.size;
  const smallSize = ROP5_FONT_SLOTS.slot0.small.size;
  if (n === slot0.size || n === bigSize || n === smallSize) return u8(slot0.height);
  return u8(n);
}

/** `addBackLogData` voice gate @0x13cf50 (tail @0x13cfa2-aa): the stored
 *  voice is cleared to -1 unless `GetSwitchBuyVoice(chapter)` @0x120060
 *  returns 1 for the current chapter. A fresh GameSwitch has no BuyVoice
 *  bit set, so ungated records lose their voice icon/replay and the name
 *  draws at the full text X with the full wrap width in `__DrawLogData`
 *  @0x13d564. `voiceBought` may be a boolean or a per-record predicate;
 *  `undefined` means the caller did not gate (live hosts without the native
 *  chapter switch wired in) and records pass through uncensored; only
 *  `false` (or a predicate that does not return true) clears the voice. */
export function rop5BacklogGateVoices(records, voiceBought) {
  if (voiceBought === undefined || !Array.isArray(records)) return records;
  const bought = (rec) => (typeof voiceBought === 'function'
    ? voiceBought(rec) === true
    : voiceBought === true);
  return records.map((rec) => {
    const voice = Number.isInteger(rec?.voice) ? rec.voice : -1;
    if (voice < 0 || bought(rec)) return rec;
    return { ...rec, voice: -1 };
  });
}

/** ShowForm -> OnConstruct @0x13d8cc (+ __CheckLogData, __CheckScrollBarEnable). */
export function createRoP5Backlog({ records, surface, fontHeight, font, measure, nameOf, cache, art, instant, patchPolicy, voiceBought }) {
  const geom = roP5BacklogGeometry(surface.width, surface.height);
  const textW = geom.area.w;
  const areaH = geom.area.h;
  const fontH = rop5BacklogRenderHeight(fontHeight, font, geom.smallUi);
  const lineH = s8(fontH + ROP5_BACKLOG_LINE_GAP);
  const voiceW = ROP5_BACKLOG_IMG.voice.w;
  const voiceH = ROP5_BACKLOG_IMG.voice.h;
  const voiceDy = s8((lineH - voiceH) >> 1);
  const visible = s8(Math.trunc(areaH / lineH));
  const recs = measureRoP5BacklogRecords(
    rop5BacklogGateVoices(records, voiceBought),
    { textW, measure, nameOf, voiceW, cache, patchPolicy },
  );
  let total = 0;
  for (const r of recs) total += s8(r.lines);
  total = s16(total);
  const bottom = s16((visible - u16(total)) * lineH);
  const state = {
    geom,
    cfg: art ?? ROP5_BACKLOG_ART_DEFAULTS,
    textW, areaH, fontH, lineH, voiceW, voiceH, voiceDy, visible,
    records: recs, total, bottom,
    patchPolicy: patchPolicy ?? arguments[0]?.patchPolicy ?? null,
    dir: 0, speed: 0, textCaptured: false, thumbCaptured: false, dragMode: null, touchX: 0, touchY: 0,
    firstLine: 0, offset: 0, snap: false, lineChanged: false, thumbY: 0, travel: 0,
    thumbW: ROP5_BACKLOG_IMG.thumb.w, thumbH: ROP5_BACKLOG_IMG.thumb.h, pxPerLine: 0,
    voiceHeld: -1, voiceRect: null, pressedVoiceEntryIndex: -1,
    appearTick: instant === true ? 25 : 0,
    scrollbarShown: false, areaShown: false, backShown: false,
    artState: {
      line: { mode: 'appear', t: 0 }, deco: { mode: 'appear', t: 0 }, title: { mode: 'appear', t: 0 },
      up: 'normal', down: 'normal',
    },
    capture: null,
    input: { down: null, move: null, up: false, flick: null, fingerDown: false, downAt: null },
    drawn: null,
  };
  // __CheckScrollBarEnable @0x13d7f8
  if (visible < total) {
    state.scrollbarShown = true;
    state.artState.up = 'normal';
    state.artState.down = 'normal';
    state.travel = s16(u16(geom.body.h - state.thumbH));
    state.pxPerLine = f32(f32(state.travel) / f32(total - visible));
    state.thumbY = state.travel;
    state.firstLine = u16(total - visible);
    state.offset = bottom;
  }
  if (instant === true) {
    state.artState.line = { mode: 'rest', t: 0 };
    state.artState.deco = { mode: 'rest', t: 0 };
    state.artState.title = { mode: 'rest', t: 0 };
    state.areaShown = true;
    state.backShown = true;
    state.drawn = state.records.length > 0 ? drawLogList(state) : null;
  }
  const fx = [VOICE_STOP('cGameInBackLogMenu::OnConstruct tail ChStopVoice(0) @0x13da84')];
  return { state, fx };
}

function setScrollParam(st, dir, speed) { // @0x13daa8
  if (!st.scrollbarShown) return;
  if (dir === 0 || speed === 0) { st.dir = 0; st.speed = 0; st.snap = true; return; }
  st.dir = s8(dir);
  st.speed = s8(speed);
}

function changeFirstLineIndex(st) { // @0x13db74
  const off = s16(st.offset);
  const idx = off >= 0 ? 0 : u16(Math.trunc(f32(f32(f32(-off) / f32(st.lineH)) + 0.5)));
  if (idx !== st.firstLine) { st.firstLine = idx; st.lineChanged = true; }
}

function applyBacklogFirstLine(st, firstLine) {
  const maxIdx = Math.max(0, s16(st.total - st.visible));
  const next = u16(Math.max(0, Math.min(s16(firstLine), maxIdx)));
  st.firstLine = next;
  st.offset = s16(u16(-(next * st.lineH)));
  st.dir = 0;
  st.speed = 0;
  st.snap = false;
  st.lineChanged = false;
  const thumb = s16(Math.trunc(f32(0.5 + f32(f32(next) * st.pxPerLine))));
  st.thumbY = s16(Math.max(0, Math.min(thumb, s16(st.travel))));
  return next;
}

function backlogWheelDelta(raw) {
  if (raw && typeof raw === 'object') {
    const value = Number(raw.deltaY);
    if (!Number.isFinite(value)) return 0;
    const mode = Number(raw.deltaMode);
    if (mode === 1) return value * 100; // DOM_DELTA_LINE
    if (mode === 2) return value * 400; // DOM_DELTA_PAGE
    return value;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Mouse-wheel scroll for Form 9: DOM `deltaY > 0` (wheel down) moves toward
 * newer entries (`firstLine` increases, offset toward the bottom); `deltaY < 0`
 * moves toward older entries. Pure state mutation, returns whether consumed.
 */
export function rop5BacklogWheel(state, deltaY) {
  const st = state;
  if (!st || st.scrollbarShown !== true) return false;
  const delta = backlogWheelDelta(deltaY);
  if (delta === 0) return false;
  const maxIdx = Math.max(0, s16(st.total - st.visible));
  if (maxIdx <= 0) return false;
  const lines = Math.max(1, Math.round(Math.abs(delta) / 100));
  const dir = delta > 0 ? 1 : -1;
  const next = Math.max(0, Math.min(maxIdx, s16(st.firstLine) + dir * lines));
  applyBacklogFirstLine(st, next);
  return true;
}

function scrollProc(st) { // @0x13dbc0
  if (!st.scrollbarShown) return;
  if (st.snap) {
    const target = s16(u16(-(st.firstLine * st.lineH)));
    const cur = s16(st.offset);
    const diff = Math.abs(cur - target);
    const step = s16(u16(5 * Math.trunc(diff / st.lineH) + 10));
    if (diff <= step) { st.offset = target; st.snap = false; }
    else st.offset = s16(u16(cur > target ? cur - step : cur + step));
    return;
  }
  if (st.dir === 0) return;
  const step = 5 * st.speed + 10;
  const oldIdx = st.firstLine;
  const n = st.dir > 0 ? s16(st.offset) + step : s16(st.offset) - step;
  st.offset = n >= st.bottom ? s16(u16(Math.min(n, 0))) : st.bottom; // unconditional store @0x13dc72/@0x13dcbc
  changeFirstLineIndex(st);
  if (st.dir > 0) {
    st.speed = s8(u8(st.speed + (st.firstLine & 0xff) - oldIdx));
    if (st.speed > 0 && st.offset < 0) return;
  } else {
    st.speed = s8(u8(oldIdx + st.speed - (st.firstLine & 0xff)));
    if (st.speed > 0 && st.offset > st.bottom) return;
  }
  setScrollParam(st, 0, 0);
  st.snap = true;
}

function inputProcScrollBarBody(st) { // @0x13d27c
  if (st.textCaptured) return;
  const inp = st.input;
  const B = st.geom.body;
  let capturedNow = false;
  if (inp.down && !st.thumbCaptured) {
    const { x, y } = inp.down;
    if (x >= B.x && x < B.x + B.w && y >= B.y && y < B.y + B.h) {
      st.touchX = x;
      st.touchY = y;
      st.thumbCaptured = true;
      st.dragMode = 'thumb';
      st.lineChanged = false;
      capturedNow = true;
    }
  }
  if (!st.thumbCaptured) return;
  if (capturedNow && (!((inp.move || inp.up) && applyRoP5Patch(st.patchPolicy, 'ROP5-B12', 'backlog.scrollBarSameFrame', { hasMove: Boolean(inp.move), hasUp: Boolean(inp.up) })))) {
    return;
  }
  if (inp.move) {
    // VScrollBar thumb drag: finger down (dy > 0) advances the thumb toward the
    // bottom and increases `firstLine` / scroll toward newer entries.
    const dy = s16(u16(inp.move.y) - u16(st.touchY));
    let t = s16(st.thumbY) + dy;
    t = t < 0 ? 0 : Math.min(t, s16(st.travel));
    st.thumbY = t;
    const idx = s16(Math.trunc(f32(f32(f32(t) / st.pxPerLine) + 0.5)));
    const maxIdx = Math.max(0, s16(st.total - st.visible));
    st.firstLine = u16(Math.max(0, Math.min(idx, maxIdx)));
    st.snap = true;
    st.lineChanged = false;
    st.touchX = inp.move.x;
    st.touchY = inp.move.y;
    if (!(inp.up && applyRoP5Patch(st.patchPolicy, 'ROP5-B12', 'backlog.scrollBarMoveUpSameFrame', { y: inp.move.y }))) {
      return;
    }
  }
  if (inp.up) { st.thumbCaptured = false; st.dragMode = null; st.lineChanged = true; }
}

function thumbAnim(st) { // @0x13d3fa-74
  if (!st.lineChanged) return;
  const target = s16(Math.trunc(f32(0.5 + f32(f32(s16(st.firstLine)) * st.pxPerLine))));
  const cur = s16(st.thumbY);
  const diff = Math.abs(cur - target);
  const step = Math.max(diff >> 2, 4);
  if (diff <= step) { st.thumbY = target; st.lineChanged = false; }
  else st.thumbY = s16(u16(cur + (cur > target ? -step : step)));
}

function latchSameFrameVoice(st) {
  if (!st.areaShown || st.records.length === 0 || !st.input.down) return;
  let y = s16(st.offset);
  for (let i = 0; i < st.records.length; i += 1) {
    const rec = st.records[i];
    if (st.areaH <= y) break;
    if (st.lineH * s8(rec.lines) + y >= 0 && y + st.lineH >= 0 && rec.speaker >= 0 && rec.voice >= 0) {
      if (isBacklogVoicePressed(st, i, y)) return;
    }
    y = s16(u16(y + s8(rec.lines) * st.lineH));
  }
}

function shouldBlockBacklogTextSameFrame(st, inp, capturedNow) {
  if (!capturedNow) return false;
  const hasLater = Boolean(inp.move || inp.up || inp.flick);
  if (hasLater && applyRoP5Patch(st.patchPolicy, 'ROP5-B12', 'backlog.textAreaSameFrame', {
    hasUp: Boolean(inp.up),
    hasFlick: Boolean(inp.flick),
  })) {
    if (inp.up && st.voiceHeld < 0) latchSameFrameVoice(st);
    return false;
  }
  return true;
}

function finishBacklogVoiceTap(st, fx) {
  st.pressedVoiceEntryIndex = -1;
  if (st.voiceHeld < 0) return;
  const r = st.voiceRect;
  const tx = s16(st.touchX);
  const ty = s16(st.touchY);
  if (r && tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) {
    const voice = st.records[st.voiceHeld].voice;
    fx.push(VOICE_STOP('__InputProc_TextArea @0x13ded2'));
    fx.push(VOICE_PLAY(voice, 'ChPlayVoice(voice,0,1) @0x13dee6'));
  }
  st.voiceHeld = -1;
}

function dragBacklogContent(st, move) {
  if (st.voiceHeld >= 0) return;
  // logArea content drag: finger up (dy < 0) increases scroll toward newer.
  const n = s16(u16(st.offset) + u16(move.y) - u16(st.touchY));
  st.offset = n >= st.bottom ? s16(u16(Math.min(n, 0))) : st.bottom;
  changeFirstLineIndex(st);
}

function inputProcTextArea(st, fx) { // @0x13dcfc
  if (st.thumbCaptured) return;
  const inp = st.input;
  const A = st.geom.area;
  let capturedNow = false;
  if (inp.down && !st.textCaptured) {
    const { x, y } = inp.down;
    if (x >= A.x && x < A.x + A.w && y >= A.y && y < A.y + A.h) {
      st.touchX = x;
      st.touchY = y;
      setScrollParam(st, 0, 0);
      st.snap = false;
      st.textCaptured = true;
      st.dragMode = 'content';
      capturedNow = true;
    }
  }
  if (!st.textCaptured) return;
  if (shouldBlockBacklogTextSameFrame(st, inp, capturedNow)) return;
  if (inp.flick && st.scrollbarShown && st.voiceHeld < 0 && inp.flick.pctY > 3) {
    setScrollParam(st, s16(inp.flick.relY - inp.flick.downY) <= 0 ? -1 : 1, inp.flick.pctY >> 2);
    st.textCaptured = false;
    st.dragMode = null;
  }
  if (inp.move && st.scrollbarShown && st.dir === 0) {
    dragBacklogContent(st, inp.move);
    st.touchX = inp.move.x;
    st.touchY = inp.move.y;
  }
  if (inp.up && st.dir === 0) {
    st.textCaptured = false;
    st.dragMode = null;
    st.snap = true;
    finishBacklogVoiceTap(st, fx);
  }
  if (!inp.fingerDown) {
    st.textCaptured = false;
    if (st.dragMode === 'content') st.dragMode = null;
    st.snap = true;
    st.voiceHeld = -1;
    st.pressedVoiceEntryIndex = -1;
  }
}

function isBacklogVoicePressed(st, i, y) {
  if (!st.textCaptured || (st.voiceHeld >= 0 && st.voiceHeld !== i)) {
    if (st.pressedVoiceEntryIndex === i) st.pressedVoiceEntryIndex = -1;
    return false;
  }
  const A = st.geom.area;
  const bx = A.x + ROP5_BACKLOG_TEXT_X;
  const by = A.y + y + st.voiceDy;
  const w2 = st.voiceW * 2;
  const h2 = st.voiceH * 2;
  const pointer = st.input?.move ?? { x: st.touchX, y: st.touchY };
  const tx = s16(pointer.x);
  const ty = s16(pointer.y);
  if (tx < bx || tx >= bx + w2 || ty < by || ty >= by + h2) {
    if (st.pressedVoiceEntryIndex === i) st.pressedVoiceEntryIndex = -1;
    return false;
  }
  if (st.input.down) {
    st.voiceHeld = i;
    st.voiceRect = { x: bx, y: by, w: w2, h: h2 };
    st.pressedVoiceEntryIndex = i;
    return true;
  }
  if (st.voiceHeld === i) {
    st.pressedVoiceEntryIndex = i;
    return true;
  }
  return false;
}

function buildBacklogRow(st, i, rec, y) {
  const A = st.geom.area;
  const row = { index: i, top: A.y + y, voice: null, name: null, body: null };
  let nameX = 0;
  if (y + st.lineH >= 0 && rec.speaker >= 0) {
    if (rec.voice >= 0) {
      const pressed = isBacklogVoicePressed(st, i, y);
      row.voice = {
        setNo: st.cfg.uiSet,
        imgNo: pressed ? st.cfg.voicePressed : st.cfg.voice,
        x: A.x + ROP5_BACKLOG_TEXT_X, y: A.y + y + st.voiceDy, pressed,
      };
      nameX = st.voiceW + ROP5_BACKLOG_NAME_GAP;
    }
    if (rec.nameBytes) {
      row.name = {
        bytes: rec.nameBytes, layout: rec.nameLayout,
        x: A.x + ROP5_BACKLOG_TEXT_X + nameX, y: A.y + y, style: ROP5_BACKLOG_NAME_STYLE,
      };
    }
  }
  const by2 = rec.speaker >= 0 ? s16(y + st.lineH) : y;
  if (st.areaH > by2) {
    row.body = {
      bytes: rec.bytes, layout: rec.bodyLayout,
      x: A.x + ROP5_BACKLOG_TEXT_X, y: A.y + by2, style: ROP5_BACKLOG_BODY_STYLE,
    };
  }
  return row;
}

function drawLogList(st) { // @0x13df4c-da + __DrawLogData @0x13d564 (absolute coords)
  const A = st.geom.area;
  const rows = [];
  const rules = [];
  let y = s16(st.offset);
  let first = null;
  let fp = 0;
  for (let i = 0; i < st.records.length; i += 1) {
    const rec = st.records[i];
    if (st.areaH <= y) break; // @0x13df9a-9c
    if (st.lineH * s8(rec.lines) + y >= 0) { // @0x13dfa2-a8
      if (first === null) first = y;
      rows.push(buildBacklogRow(st, i, rec, y));
      fp = u8(fp + rec.lines);
    }
    y = s16(u16(y + s8(rec.lines) * st.lineH));
  }
  if (first !== null) {
    let ry = u16(st.fontH + ROP5_BACKLOG_RULE_DY + u16(first));
    for (let k = 0; k < fp; k += 1) { rules.push(A.y + s16(ry)); ry = u16(ry + st.lineH); }
  }
  return { rows, rules };
}

/** One drawn frame of form 9, in tree order (sprite ends, thumb, text area). */
export function stepRoP5Backlog(st) {
  const fx = [];
  const tick = Number.isFinite(st.appearTick) ? st.appearTick : 0;
  st.appearTick = Math.min(25, tick + 1);
  for (const g of ['line', 'deco', 'title']) { // OnSpriteEnd @0x13d220
    const a = st.artState[g];
    if (a.mode !== 'appear') continue;
    a.t += 1;
    if (a.t >= ROP5_BACKLOG_APPEAR_TICKS[g]) {
      st.artState[g] = { mode: 'rest', t: 0 };
      if (g === 'title') { st.areaShown = true; st.backShown = true; } // @0x13d25c-72
    }
  }
  if (st.scrollbarShown) { inputProcScrollBarBody(st); thumbAnim(st); } // reg 21 OnDraw @0x13d3ec
  st.drawn = null;
  if (st.areaShown && st.records.length > 0) { // reg 25 OnDraw @0x13df14 (empty -> return)
    inputProcTextArea(st, fx);
    scrollProc(st);
    st.drawn = drawLogList(st);
  }
  const inp = st.input; // cflInput::Unlock @0x1b9658 -> mask &= 0xf
  inp.down = null;
  inp.move = null;
  inp.up = false;
  inp.flick = null;
  return { fx };
}

function hitPanel(st, x, y) {
  const inside = (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  if (st.backShown && inside(st.geom.back)) return 'back';
  if (st.scrollbarShown && inside(st.geom.down)) return 'down';
  if (st.scrollbarShown && inside(st.geom.up)) return 'up';
  return null;
}

function cancelBacklogInput(st) {
  st.capture = null;
  st.thumbCaptured = false;
  st.textCaptured = false;
  st.dragMode = null;
  st.voiceHeld = -1;
  st.pressedVoiceEntryIndex = -1;
  st.input.down = null;
  st.input.move = null;
  st.input.up = false;
  st.input.flick = null;
  st.input.fingerDown = false;
  st.input.downAt = null;
  st.artState.up = 'normal';
  st.artState.down = 'normal';
  if (st.artState.title?.mode === 'pressed') st.artState.title = { mode: 'rest', t: 0 };
}

function dispatchBacklogCapturedPanel(st, cap, ph, inside, out) {
  let type = inside ? 3 : 4;
  if (ph === 'press') type = 1;
  else if (ph === 'moved') type = inside ? 1 : 2;
  out.panel = cap;
  out.type = type;
  if (cap === 'back') {
    if (type === 1) { st.artState.title = { mode: 'pressed', t: 0 }; out.verb = 'back-press'; }
    else if (type === 3) {
      st.artState.title = { mode: 'rest', t: 0 };
      out.fx.push(VOICE_STOP('_pnlTouch_BackBtn__OnKeypress @0x13d1fe'));
      out.close = true;
      out.verb = 'close';
    } else { st.artState.title = { mode: 'rest', t: 0 }; out.verb = 'back-rest'; }
    return;
  }
  if (type === 1) st.artState[cap] = 'pressed';
  else {
    st.artState[cap] = 'normal';
    if (type === 3) {
      setScrollParam(st, cap === 'up' ? 1 : -1, 1);
      out.verb = cap === 'up' ? 'scroll-up' : 'scroll-down';
    }
  }
}

function recordBacklogInputPhase(st, inp, ph, rec, now, classifyFlick) {
  const x = rec.x;
  const y = rec.y;
  if (ph === 'press') {
    inp.down = { x, y };
    inp.fingerDown = true;
    inp.downAt = { x, y, t: now };
    return;
  }
  if (ph === 'moved') {
    inp.move = { x, y };
    const r = st.voiceRect;
    if (st.pressedVoiceEntryIndex >= 0 && r && (x < r.x || x >= r.x + r.w || y < r.y || y >= r.y + r.h)) {
      st.pressedVoiceEntryIndex = -1;
    }
    return;
  }
  inp.up = true;
  inp.fingerDown = false;
  st.pressedVoiceEntryIndex = -1;
  if (inp.downAt && typeof classifyFlick === 'function') {
    const fl = classifyFlick(x - inp.downAt.x, y - inp.downAt.y, now - inp.downAt.t);
    if (fl) inp.flick = { downY: inp.downAt.y, relY: y, pctX: fl.pctX, pctY: fl.pctY };
  }
  inp.downAt = null;
}

/** One input record: parser mask + cflUi press-capture dispatch. */
export function roP5BacklogTouch(st, rec, { now = 0, classifyFlick = null } = {}) {
  const out = { panel: null, verb: null, type: 0, close: false, fx: [] };
  const ph = rec?.phase;
  if (ph === 'cancelled') { cancelBacklogInput(st); out.verb = 'cancelled'; return out; }
  if (ph !== 'press' && ph !== 'moved' && ph !== 'release') return out;
  const x = rec.x;
  const y = rec.y;
  const inp = st.input;
  recordBacklogInputPhase(st, inp, ph, rec, now, classifyFlick);
  if (ph === 'press') st.capture = hitPanel(st, x, y);
  const cap = st.capture;
  if (!cap) return out;
  const r = cap === 'back' ? st.geom.back : cap === 'up' ? st.geom.up : st.geom.down;
  const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  dispatchBacklogCapturedPanel(st, cap, ph, inside, out);
  if (ph === 'release') st.capture = null;
  return out;
}

function backlogViewTick(st, frame) {
  const external = typeof frame === 'number' ? frame : frame?.tick;
  const raw = Number.isFinite(external) ? external : (Number.isFinite(st?.appearTick) ? st.appearTick : null);
  if (raw == null) return 25;
  return Math.max(0, Math.min(25, Math.trunc(raw)));
}

function backlogAppearSprite(st, role, clip, at, tick) {
  const rest = ROP5_BACKLOG_SPRITE_DATA[role];
  let dataIdx = rest.rest;
  let cutIdx = 0;
  if (role === 'line' && tick < ROP5_BACKLOG_APPEAR_TICKS.line) {
    dataIdx = rest.appear;
    cutIdx = tick;
  } else if (role === 'deco' && tick < ROP5_BACKLOG_APPEAR_TICKS.deco) {
    dataIdx = rest.appear;
    cutIdx = tick;
  } else if (role === 'title') {
    if (tick < ROP5_BACKLOG_APPEAR_TICKS.title) {
      dataIdx = rest.appear;
      cutIdx = tick;
    } else if (st.artState?.title?.mode === 'pressed') {
      dataIdx = rest.pressed;
    }
  }
  return Object.freeze({
    role, clip, x: at.x, y: at.y, setNo: ROP5_BACKLOG_SPRITE_SET, dataIdx, cutIdx,
  });
}

function backlogScrollbarVisible(st) {
  if (!st.scrollbarShown) return false;
  if (Number.isFinite(st.total) && Number.isFinite(st.visible)) return st.total > st.visible;
  return true;
}

function backlogArrowMode(st, key) {
  return st.artState?.[key] === 'pressed' ? 'pressed' : 'normal';
}

/** Frozen paint view in ABSOLUTE coordinates (see backlog-paint.js). */
export function roP5BacklogView(st) {
  const tick = backlogViewTick(st, arguments[1] ?? null);
  const revealed = tick >= ROP5_BACKLOG_APPEAR_TICKS.title;
  const cfg = st.cfg ?? ROP5_BACKLOG_ART_DEFAULTS;
  const body = st.geom.body;
  return Object.freeze({
    surface: Object.freeze({ w: st.geom.surface.w, h: st.geom.surface.h }),
    dim: Object.freeze({ x: 0, y: 0, w: st.geom.surface.w, h: st.geom.surface.h, color: ROP5_BACKLOG_DIM.color, alpha: ROP5_BACKLOG_DIM.alpha }),
    appearTick: tick,
    totalLines: st.total,
    visibleLines: st.visible,
    pressedVoiceEntryIndex: Number.isInteger(st.pressedVoiceEntryIndex) ? st.pressedVoiceEntryIndex : -1,
    voicePressedImgNo: cfg.voicePressed,
    sprites: Object.freeze([
      backlogAppearSprite(st, 'line', st.geom.linePanel, st.geom.lineSprite, tick),
      backlogAppearSprite(st, 'deco', st.geom.decoPanel, st.geom.decoSprite, tick),
      backlogAppearSprite(st, 'title', st.geom.titlePanel, st.geom.titleSprite, tick),
    ]),
    scrollbar: revealed && backlogScrollbarVisible(st) ? Object.freeze({
      up: Object.freeze({
        clip: st.geom.up, x: st.geom.upSprite.x, y: st.geom.upSprite.y,
        setNo: ROP5_BACKLOG_SPRITE_SET, dataIdx: ROP5_BACKLOG_SPRITE_DATA.up[backlogArrowMode(st, 'up')],
      }),
      body,
      track: Object.freeze({
        setNo: cfg.uiSet, imgNo: cfg.track, x: body.x, y: body.y,
        scaleY: Math.trunc((body.h * 100) / ROP5_BACKLOG_IMG.track.h),
      }),
      thumb: Object.freeze({ setNo: cfg.uiSet, imgNo: cfg.thumb, x: body.x, y: body.y + s16(st.thumbY) }),
      down: Object.freeze({
        clip: st.geom.down, x: st.geom.downSprite.x, y: st.geom.downSprite.y,
        setNo: ROP5_BACKLOG_SPRITE_SET, dataIdx: ROP5_BACKLOG_SPRITE_DATA.down[backlogArrowMode(st, 'down')],
      }),
    }) : null,
    area: revealed && st.drawn ? Object.freeze({
      clip: st.geom.area, rows: st.drawn.rows, rules: st.drawn.rules,
      rule: Object.freeze({
        setNo: cfg.ruleSet, left: cfg.ruleL, mid: cfg.ruleM, right: cfg.ruleR,
        xLeft: st.geom.area.x,
        // The middle rule segment is centre-anchored on its unscaled slot
        // centre (@0x13e0d4), so its scaled dest left edge lands left of the
        // area when the stretch exceeds the slot.
        xMid: (() => {
          const midScaleX = Math.trunc(f32(f32(f32(f32(st.textW - ROP5_BACKLOG_RULE_INSET) * 100) / ROP5_BACKLOG_RULE_CAP) + 0.5));
          const scaledW = Math.floor((ROP5_BACKLOG_RULE_CAP * midScaleX) / 100);
          return Math.floor((st.geom.area.x + ROP5_BACKLOG_RULE_CAP + ROP5_BACKLOG_RULE_CAP / 2) - scaledW / 2);
        })(),
        xRight: st.geom.area.x + st.textW - ROP5_BACKLOG_RULE_CAP,
        midScaleX: Math.trunc(f32(f32(f32(f32(st.textW - ROP5_BACKLOG_RULE_INSET) * 100) / ROP5_BACKLOG_RULE_CAP) + 0.5)),
      }),
    }) : null,
  });
}

/** Compact frozen summary for the play-loop publish lane. */
export function roP5BacklogSummary(st) {
  return Object.freeze({
    open: true,
    title: st.artState.title.mode,
    areaShown: st.areaShown,
    backShown: st.backShown,
    scrollbar: st.scrollbarShown,
    records: st.records.length,
    total: st.total,
    visible: st.visible,
    firstLine: st.firstLine,
    offset: st.offset,
    bottom: st.bottom,
    thumbY: st.thumbY,
    dir: st.dir,
    speed: st.speed,
    snap: st.snap,
    textCaptured: st.textCaptured,
    thumbCaptured: st.thumbCaptured,
    voiceHeld: st.voiceHeld,
    pressedVoiceEntryIndex: st.pressedVoiceEntryIndex ?? -1,
    appearTick: Number.isFinite(st.appearTick) ? st.appearTick : 25,
  });
}
