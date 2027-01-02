// @ts-check
/** RoP4 EventMgr dialogue text-box state machine (native-exact).
 *
 *  Transliteration of EventMgr::InitTextBox 0x8579c, SetTextBox 0x805e4, SetCurLineLength 0x848c4,
 *  TickTextBox 0x84a50, KeyPressedInTextBox 0x85874, PauseText 0x7f150, PauseInit 0x7e8b0,
 *  IsProceedTalk 0x7e6dc, IsTalkState 0x7e6c4 and SetTextSpeed 0x7e6f4 of libroomofprey4.arm32 (plus the op77 / op76 caption-plate
 *  cases of EventMgr::onFunction, 0x8b35c / 0x8b39c: openPlate / closePlate),
 *  replayed frame by frame against the guest's own code under unicorn
 *  (tools/rop-audit/rop4-text-cpu.py machine -> tests/fixtures/rop4-parity-text/machine-vectors.json).
 *
 *  Field map (EventMgr offsets): mode +0x322, id +0x32a (s16, -1 = no box), size +0x338, start +0x334,
 *  cur +0x34c (revealed bytes of the page), plen +0x350 (page length, GetByteLenPrintable),
 *  maxLines +0x354, wrap +0x364, full +0x324, speed +0x326, sctr +0x327, page +0x344, lock +0x35c
 *  (counted boxes ignore keys while > 0), pauseState/pauseCount = EFont +0xd/+0xe, pauseIdx +0x348,
 *  motion +0x39c/+0x39e (talker motion cells written by PauseText).
 *
 *  Pure: no DOM. `view` is the Scene::InitVar 0xa7a04 struct S (viewW = S+0xe, viewX = S+0xa, ...).
 */
import {
  getByteLenPrintable, getLineCount, getNextLenEvent, getNextWordEvent,
} from './efont-metrics.js';
import { applyRoP4Patch } from './patches/policy.js';

/** TALK_SPEED 0xf2f40 (the 16 bytes behind it are read for speed digits > 3: `ldrb r3,[r1,r3]` 0x84930). */
export const TALK_SPEED = Object.freeze([1, 1, 4, 0, 0xbb, 0xe1, 0x08, 0x2f, 0x54, 0, 0, 0, 0x08, 0, 0, 0]);

const s8 = /** @param {any} v */ (v) => (v << 24) >> 24;

/** Scene::InitVar 0xa7a04: the view struct S from the screen and the map size (screen W-40 is the playfield). */
/** @param {any} lcdW @param {any} lcdH @param {any} mapW @param {any} mapH */
export function sceneView(lcdW, lcdH, mapW, mapH) {
  const S6 = lcdW - 0x28;
  const S8 = lcdH;
  const v = /** @type {any} */ ({ s4: 0, s6: S6, s8: S8 });
  if (mapW > S6) { v.viewW = S6; v.viewX = 0; } else { v.viewW = mapW; v.viewX = ((S6 - mapW) >> 1); }
  if (mapH > S8) { v.viewH = S8; v.viewY = 0; } else { v.viewH = mapH; v.viewY = (v.s4 + ((S8 - mapH) >> 1)); }
  return v;
}

export function createTextBox() {
  const st = {
    mode: 0, id: -1, op: 0, bytes: null, size: 0, start: 0, cur: 0, plen: 0, maxLines: 2, wrap: 0, lines: 0,
    full: 0, speed: 0, sctr: 0, page: 0, lock: -1, f328: 0, f319: 0, f325: 0, pauseState: 0, pauseCount: 0, pauseIdx: 0,
    motion: 0, motionB: 0, flag1c: 0, events: [],
  };
  return st;
}

/** EventMgr::InitTextBox 0x8579c (the text part). */
/** @param {any} st */
export function initTextBox(st) {
  st.size = 0; st.start = 0; st.cur = 0; st.lines = 0; st.page = 0;
  st.id = -1; // strh -1,[+0x32a]
  st.maxLines = 2; st.full = 0; st.bytes = null; st.lock = -1; st.f325 = 0;
}

/** EFont pause state reset: EventMgr::PauseInit 0x7e8b0 (EFont +0xe = +0xd = 0). */
/** @param {any} st */
export function pauseInit(st) { st.pauseCount = 0; st.pauseState = 0; }

/** EventMgr::SetTextBox(id, mode) 0x805e4. `bytes` is the string (Interpreter::Strings::getString), `view` S. */
/** @param {any} st @param {{bytes: any, id: any, mode: any, view: any}} arg1 */
export function setTextBox(st, { bytes, id, mode, view }) {
  if (!bytes) { st.bytes = null; st.id = -1; return; } // `str r0(null),[+0x330]` @0x8060c, then `strh -1,[+0x32a]` @0x80748
  st.bytes = bytes;
  st.id = id;
  st.mode = mode;
  st.size = bytes.length;
  if (mode === 4) st.wrap = view.viewW - 0x32;
  else if (st.op === 0x47 || st.op === 0x3d || st.f328 !== 0) st.wrap = view.viewW - 0x28;
  else if (((mode - 5) & 0xffff) <= 2) st.wrap = view.viewW;
  else if (mode === 9) st.wrap = 0x64;
  else st.wrap = view.viewW - 0x2c;
  st.lines = getLineCount(bytes, st.size, st.wrap);
  st.lock = -1; st.speed = 0; st.full = 0; st.start = 0; st.cur = 0; st.page = 0; st.sctr = 0;
  pauseInit(st);
}

/** EventMgr::SetTextSpeed 0x7e6f4 (`>N` code, drawn by EFont::DrawSDKString 0x7cce4). */
/** @param {any} st @param {any} n */
export function setTextSpeed(st, n) { st.speed = s8(n); }

/** EventMgr::SetCurLineLength 0x848c4. */
/** @param {any} st */
export function setCurLineLength(st) {
  if (!st.bytes) return;
  const { bytes, size, start } = st;
  st.plen = getByteLenPrintable(bytes, size, start, st.wrap, st.maxLines);
  let n;
  const sp = st.speed & 0xff;
  let reach; // true: take the page-end arm (@0x849c8)
  if (sp === 0) {
    n = getNextLenEvent(bytes, size, start, st.cur, 1);
    st.cur = n;
    reach = !(st.plen > n);
  } else if (sp === 1) {
    n = getNextWordEvent(bytes, size, start, st.cur);
    st.cur = n;
    reach = !(st.plen > n);
  } else if (st.sctr === (TALK_SPEED[sp] ?? 0)) { // @0x84a08: one glyph, counter back to 0
    n = getNextLenEvent(bytes, size, start, st.cur, 1);
    st.cur = n;
    st.sctr = 0;
    reach = !(st.plen > n);
  } else { // @0x8693c: the counter ticks, no glyph this frame
    st.sctr = (st.sctr + 1) & 0xff;
    reach = !(st.plen > st.cur);
  }
  if (reach) { st.cur = st.plen; st.events.push({ t: 'nextbut', n: 2 }); } // @0x849c8
  // @0x84950: ops 0x47/0x4e (and the flag-0x328 boxes) show the whole page at once
  if (st.op === 0x47 || st.op === 0x4e) { st.cur = st.plen; st.full = 1; return; }
  if (st.f328 !== 0) { st.cur = st.plen; st.full = 1; return; }
  st.full = 1;
}

/** EventMgr::onFunction case op77 0x8b35c, the caption plate (`[+0xc8]` = 0x4d from the prologue 0x8ade8): `strb 1,[+0x328]` 0x8b370,
 *  SetTextBox(token0, 2) 0x8b380 (the flag: wrap viewW - 0x28, 0x8066c -> 0x80650), `str 5,[+0x354]` 0x8b388, SetCurLineLength
 *  0x8b390 (the flag: cur := plen, full := 1, 0x84978 -> 0x84960, the whole page at once). A null string leaves no box (id -1). */
/** @param {any} st @param {{bytes: any, id: any, view: any}} arg1 */
export function openPlate(st, { bytes, id, view }) {
  st.op = 0x4d;
  st.f328 = 1;
  setTextBox(st, { bytes, id, mode: 2, view });
  st.maxLines = 5;
  setCurLineLength(st);
}

/** EventMgr::onFunction case op76 0x8b39c: `strb 0,[+0x328]` 0x8b3a0, then InitTextBox 0x8b3a8 (+0x32a -1, maxLines 2; plen and the
 *  mode cell stay). */
/** @param {any} st */
export function closePlate(st) {
  st.f328 = 0;
  initTextBox(st);
}

/** EventMgr::TickTextBox 0x84a50 (always returns 1). */
/** @param {any} st */
export function tickTextBox(st) {
  if (st.plen !== 0) {
    if (st.pauseState !== 1) setCurLineLength(st);
    st.f325 = 0;
    return 1;
  }
  setCurLineLength(st);
  return 1;
}

/** EventMgr::PauseText(b, idx) 0x7f150 (b != 0: the draw met the pause char; b == 0: a tap releases it). */
/** @param {any} st @param {any} b @param {any} idx */
export function pauseText(st, b, idx) {
  if (b) {
    st.pauseState = 1;
    if (st.f319 === 0 && !(st.motionB & 1)) st.motionB = (st.motion + 1) & 0xffff;
    st.pauseIdx = idx;
    st.events.push({ t: 'nextbut', n: 1 });
  } else {
    st.pauseState = 2;
    st.pauseCount = s8(st.pauseCount + 1);
    const m = st.motion;
    st.cur = st.pauseIdx;
    if (st.f319 === 0) st.motionB = m;
    st.events.push({ t: 'nextbut', n: 0 });
  }
}

/** EventMgr::IsProceedTalk 0x7e6dc */
export const isProceedTalk = /** @param {any} st */ (st) => st.cur < st.plen;
/** EventMgr::IsTalkState 0x7e6c4 */
export const isTalkState = /** @param {any} st */ (st) => st.id >= 0;

/** EventMgr::KeyPressedInTextBox 0x85874. Returns 'ignored' | 'unpause' | 'complete' | 'page' | 'close' | 'wait'. */
/** @param {any} st @param {any} opts */
export function keyPressedInTextBox(st, opts = {}) {
  if (st.lock > 0) return 'ignored';
  if (st.pauseState === 1) { pauseText(st, 0, 0); return 'unpause'; } // @0x85954
  if (isProceedTalk(st)) { st.cur = st.plen; return 'complete'; } // @0x85914
  const next = st.cur + st.start;
  if (next < st.size) { // @0x85920
    if (st.full === 0) return 'wait';
    st.page = (st.page + 1) & 0xff;
    st.start = next;
    if (applyRoP4Patch(opts?.patchPolicy, 'ROP4-B20', 'textbox.pageTurnOrder', { page: st.page, next, op: st.op })) {
      st.cur = 0;
      setCurLineLength(st);
    } else {
      setCurLineLength(st);
      st.cur = 0;
    }
    return 'page';
  }
  if (st.f319 !== 0) return 'battle';
  if (st.f328 !== 0) return 'wait';
  // @0x858e8: op 0x4a with the [slot+0x1c] flag set re-arms UI component 0x18 instead of closing (@0x85970)
  if (st.op === 0x4a && st.flag1c === 1) return 'component18';
  initTextBox(st); // @0x85908
  return 'close';
}

/** EventMgr::GetSelectBarLine(id, width) 0x804dc: GetLineCount at `width - 0x1d` (the select-bar wrap). */
export const selectBarLines = /** @param {any} bytes @param {any} width */ (bytes, width) => getLineCount(bytes, bytes.length, width - 0x1d);

/**
 * Where EventMgr::DrawText 0x842a0 / DrawTextFrame 0x83e40 put the dialogue text: the y arm per mode
 * (0x8430c-0x844e8) and the x / alignment arm (0x83f24-0x84240), for the modes that need no UI-component
 * query. `view` = sceneView(), `lcdW` = GameImpl::getGraphics()+0x20 (the 400-wide frame).
 * Returns { x, y, w, i4, flag } or null for the UI-driven arms (mode 4 popup: component 0x18 position).
 *  y arms: default S4+S8-0x27 | mode1 viewY+5 | mode2 centred on S4+S8/2 over min(5, lines-5*page) rows of 11+5
 *  | modes 3,5,6,7 viewY+viewH-0x39 | mode8 viewY+viewH-0x13-16*lines | mode9 S4+S8/2.
 *  x arms: modes 2,6 viewX+viewW/2 centred (i4 1) | 3,7,8 right edge-0x16 (i4 2) | 9 viewX-0x5a+viewW/2 (1)
 *  | others viewX+0x16 (i4 0). flag (name-box gate) = 0 for modes 2..8.
 */
/** @param {any} st @param {any} view @param {any} lcdW */
export function talkPlacement(st, view, lcdW) {
  const m = st.mode;
  let y;
  switch (m) {
    case 1: y = view.viewY + 5; break;
    case 2: {
      const n = selectBarLines(st.bytes, lcdW);
      let k = n - 5 * (st.page << 24 >> 24);
      if (k >= 5) k = 5;
      const h = 11 * k + 5 * (k - 1);
      y = view.s4 + (view.s8 >> 1) - (h >> 1);
      break;
    }
    case 3: case 5: case 6: case 7: y = view.viewY + view.viewH - 0x39; break;
    case 4: return null;
    case 8: y = view.viewY + view.viewH - 0x13 - 16 * st.lines; break;
    case 9: y = view.s4 + (view.s8 >> 1); break;
    default: y = view.s4 + view.s8 - 0x27;
  }
  let x; let i4;
  if (m === 2 || m === 6) { x = view.viewX + (view.viewW >> 1); i4 = 1; } else if (m === 4) return null;
  else if (m === 3 || m === 7 || m === 8) { x = (lcdW > view.viewW ? view.viewX + view.viewW : lcdW) - 0x16; i4 = 2; } else if (m === 9) { x = view.viewX - 0x5a + (view.viewW >> 1); i4 = 1; } else { x = view.viewX + 0x16; i4 = 0; }
  const flag = (m - 2 >>> 0) <= 6 ? 0 : 1;
  return { x, y: ((y << 16) >> 16), w: st.wrap, i4, flag };
}

/** EventMgr::SetTalkerMotion(n) 0x7ddfc: both talker motion cells take n when it changes. */
/** @param {any} st @param {any} n */
export function setTalkerMotion(st, n) {
  const v = (n << 16) >> 16;
  if (st.motion !== v) { st.motionB = v & 0xffff; st.motion = v; }
}
