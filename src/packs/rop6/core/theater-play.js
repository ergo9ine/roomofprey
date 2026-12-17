// RoP6 theater play dispatch (P6-TM, round 10 phase 2).
//
// The 61 Lua ops of cmd.m2t (public/assets6/blobs/cmd.png/container.bin,
// 17,330 B / 689 lines / 70 functions, sole loader @T+0x215664) as a data
// table + a tiny player — no Lua runtime. Device ci is the 1-based Lua op
// ordinal (tag(ci) = names[ci-1]); the guest dispatches by tag name
// (CallScript(std::string) @T+0x215ed4 -> lua_newthread + gettable).
// Arity = the Lua formals, exactly (70 functions enumerated; TernaryOper +
// 8 Lua_Proc* are helpers, not ops). Params pass through untouched — zero
// empty-string compares/defaults exist in the 689 lines; numeric use sites
// call tonumber() (e.g. PrintText L52).
// 26 ops yield across frames (every yield sits in an unconditional
// `while true do ... coroutine.yield() end` loop): 7 inline (PrintText
// L69, ScreenScrollline L366, ScreenFocuslines L383, ScreenFlashback L454,
// ScreenFrame L472, ScreenNegative L497, EffectDelay L596) + 19 via the 8
// Lua_Proc* fns (MonoFade L128 <- 3 mono ops; CameraNormalMove L158 <-
// CameraMoveFixedPixel/CameraMoveAccelFixedPixel/CameraMove; Delay L257 <-
// Delay/DelaySecond; Fade L349 <- 4 fade ops; Cover L436 <- CoverOn/Off;
// Blending L535 <- BlendingOn/Off; CameraFocus L654 <- FocusOn/Off;
// CameraZoom L675 <- CameraZoom). PrintText waits for a tap (ProcPrint);
// Delay/DelaySecond wait ticks; the other 23 auto-advance with no input,
// which is '' (instant) at this abstraction. CameraMove (ci 61) is live.

import { ROP6_THEATER_OPS } from './theater-state.js';

// [ci, name, arity, wait, event-type] — ci is the device 1-based op id,
// arity the Lua formal count; wait: '' = instant/auto-advance, 'print' =
// tap-to-continue, 'ticks' = Delay/DelaySecond countdown.
const ROWS = [
  [1, 'PrintSetting', 1, '', 'printSetting'],
  [2, 'PrintAlign', 1, '', 'printAlign'],
  [3, 'PrintText', 3, 'print', 'talk'],
  [4, 'PrintDelay', 2, '', 'printDelay'],
  [5, 'PrintDelayEnd', 1, '', 'printDelayEnd'],
  [6, 'TextWindowOff', 0, '', 'textOff'],
  [7, 'PrintOrderMonoFade', 3, '', 'monoFade'],
  [8, 'PrintOnceMonoFade', 4, '', 'monoFadeOnce'],
  [9, 'PrintOnceMonoFade2', 8, '', 'monoFadeOnce2'],
  [10, 'CameraMoveFixedPixel', 4, '', 'camMove'],
  [11, 'CameraMoveAccelFixedPixel', 4, '', 'camMoveAccel'],
  [12, 'CameraCenter', 0, '', 'camCenter'],
  [13, 'CameraShake', 2, '', 'camShake'],
  [14, 'PlayBgmSound', 4, '', 'bgm'],
  [15, 'VolumeBgmSound', 2, '', 'bgmVol'],
  [16, 'PlayEffectSound', 6, '', 'sfx'],
  [17, 'VolumeEffectSound', 3, '', 'sfxVol'],
  [18, 'PlayVoiceSound', 2, '', 'voice'],
  [19, 'VolumeVoiceSound', 2, '', 'voiceVol'],
  [20, 'Reaction', 2, '', 'reaction'],
  [21, 'Delay', 1, 'ticks', 'delay'],
  [22, 'DelaySecond', 1, 'ticks', 'delaySec'],
  [23, 'CharacterAppear', 4, '', 'charIn'],
  [24, 'CharacterLeave', 1, '', 'charOut'],
  [25, 'CharacterMotion', 3, '', 'charMotion'],
  [26, 'CharacterShake', 4, '', 'charShake'],
  [27, 'CharacterAllLeave', 0, '', 'charAllOut'],
  [28, 'CharacterY', 2, '', 'charY'],
  [29, 'ScreenFadeOut', 4, '', 'fadeOut'],
  [30, 'ScreenFadeIn', 4, '', 'fadeIn'],
  [31, 'ScreenAllFadeOut', 4, '', 'fadeAllOut'],
  [32, 'ScreenAllFadeIn', 4, '', 'fadeAllIn'],
  [33, 'ScreenScrollline', 3, '', 'scrollline'],
  [34, 'ScreenFocuslines', 3, '', 'focuslines'],
  [35, 'ScreenFixedFocuslines', 3, '', 'focuslinesFixed'],
  [36, 'ScreenHorizontalFocuslines', 1, '', 'focuslinesH'],
  [37, 'ScreenCoverOn', 2, '', 'coverOn'],
  [38, 'ScreenCoverOff', 2, '', 'coverOff'],
  [39, 'ScreenFlashback', 2, '', 'flashback'],
  [40, 'ScreenFrame', 1, '', 'frame'],
  [41, 'ScreenBlur', 1, '', 'blur'],
  [42, 'ScreenNegative', 2, '', 'negative'],
  [43, 'ScreenGray', 1, '', 'gray'],
  [44, 'ScreenBlendingOn', 6, '', 'blendOn'],
  [45, 'ScreenBlendingOff', 1, '', 'blendOff'],
  [46, 'ScreenShockOn', 3, '', 'shockOn'],
  [47, 'ScreenShockOff', 0, '', 'shockOff'],
  [48, 'EffectSpritePlay', 7, '', 'fxPlay'],
  [49, 'EffectSpriteChangeMotion', 4, '', 'fxMotion'],
  [50, 'EffectSpriteDelete', 2, '', 'fxDel'],
  [51, 'EffectFixedSpritePlay', 6, '', 'fxFixedPlay'],
  [52, 'EffectFixedSpriteDelete', 1, '', 'fxFixedDel'],
  [53, 'EffectDelay', 0, '', 'fxDelay'],
  [54, 'CostumeChange', 3, '', 'costume'],
  [55, 'CostumeForceChange', 3, '', 'costumeForce'],
  [56, 'CostumeReturn', 1, '', 'costumeReturn'],
  [57, 'SetBackground', 2, '', 'bg'],
  [58, 'CameraFocusOn', 3, '', 'camFocusOn'],
  [59, 'CameraFocusOff', 1, '', 'camFocusOff'],
  [60, 'CameraZoom', 3, '', 'camZoom'],
  [61, 'CameraMove', 3, '', 'camMoveFree'],
];

/** The 61 op rows: [{ ci, name, arity, wait, event }]. All live. */
export function roP6TheaterPlayOps() {
  return ROWS.map(([ci, name, arity, wait, event]) => ({ ci, name, arity, wait, event }));
}

/** Look up an op row by ci, or null (refused by name, never throws). */
export function roP6TheaterPlayOp(ci) {
  const row = ROWS.find((r) => r[0] === ci);
  if (!row) return null;
  if (row[1] !== ROP6_THEATER_OPS[ci - 1]) return null; // table/Lua drift guard
  return { ci: row[0], name: row[1], arity: row[2], wait: row[3], event: row[4] };
}

function normParam(v) {
  return v === undefined || v === null ? '' : String(v);
}

/** Expand one script row to its play event (no side effects). Unknown
 *  ci -> { refusal } (refused by name, never throws). */
export function roP6TheaterPlayExpand(script) {
  const op = roP6TheaterPlayOp(script.ci);
  if (!op) return { refusal: 'rop6-theater-play-bad-ci' };
  const args = [];
  for (let i = 0; i < op.arity; i += 1) {
    args.push(normParam(script.params[i]));
  }
  return { event: { t: op.event, ci: op.ci, args, ri: script.ri } };
}

/** DelaySecond seconds -> ticks at the engine frame rate (30fps; the
 *  Lua passes seconds to a frame counter — rate assumption, record R9). */
export const ROP6_THEATER_TICKS_PER_SECOND = 30;

// ---- pure stage snapshot ----
//
// A stage is the replayable visual state a scene's events build up:
// background, on-stage characters (with costumes), the current talk/mono
// text, print settings, fade/cover, camera, and screen effects. Pure
// helpers: create a fresh stage, then fold play events into it one by one.

function stageNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function stageInt(v) {
  return Math.trunc(stageNum(v));
}

function stageFlag(v) {
  return Number(v) !== 0;
}

/** A fresh stage snapshot (see the shape documented above). */
export function createRoP6TheaterPlayStage() {
  return {
    bg: { mapId: null, overlayMode: 0 },
    chars: [],
    costumes: {},
    talk: null,
    mono: null,
    printSetting: { size: 28, align: 0 },
    fade: { kind: null, r: 0, g: 0, b: 0, alpha: 0 },
    cover: { active: false, id: 0, arg: 0 },
    camera: { x: 0, y: 0, zoom: 100, shake: false, shakeMag: 0, focus: null },
    fx: {
      gray: false, negative: false, blur: false, flashback: false, frame: false,
      focuslines: false, focuslinesH: false, blend: null, shock: false,
      scrollline: false, activeEffects: [],
    },
  };
}

function ensureTheaterStage(stage) {
  const s = stage && typeof stage === 'object' ? stage : createRoP6TheaterPlayStage();
  const d = createRoP6TheaterPlayStage();
  for (const key of Object.keys(d)) {
    if (s[key] === undefined) s[key] = d[key];
  }
  for (const section of ['bg', 'printSetting', 'fade', 'cover', 'camera', 'fx']) {
    if (!s[section] || typeof s[section] !== 'object') s[section] = d[section];
    for (const key of Object.keys(d[section])) {
      if (s[section][key] === undefined) s[section][key] = d[section][key];
    }
  }
  if (!Array.isArray(s.chars)) s.chars = [];
  if (!s.costumes || typeof s.costumes !== 'object' || Array.isArray(s.costumes)) s.costumes = {};
  if (!Array.isArray(s.fx.activeEffects)) s.fx.activeEffects = [];
  return s;
}

function cloneTheaterStage(stage) {
  if (typeof structuredClone === 'function') return structuredClone(stage);
  return JSON.parse(JSON.stringify(stage));
}

function findStageChar(stage, charId) {
  return stage.chars.find((c) => c && c.charId === charId) ?? null;
}

function applyStageBg(stage, args) {
  const raw = args[0];
  const n = Number(raw);
  stage.bg.mapId = raw !== undefined && raw !== null && raw !== '' && Number.isFinite(n)
    ? Math.trunc(n) : null;
  stage.bg.overlayMode = Math.trunc(Number(args[1])) || 0;
}

function applyStageCharIn(stage, args) {
  const charId = stageInt(args[0]);
  const prior = findStageChar(stage, charId);
  const stored = stage.costumes[charId];
  const costume = prior && prior.costume ? { ...prior.costume }
    : stored ? { ...stored } : null;
  const entry = {
    charId, slot: stageInt(args[1]), flag: stageInt(args[2]), motion: stageInt(args[3]),
    y: 0, shake: null, costume,
  };
  const idx = stage.chars.findIndex((c) => c && c.charId === charId);
  if (idx >= 0) stage.chars[idx] = entry;
  else stage.chars.push(entry);
}

function applyStageCharOut(stage, args) {
  const charId = stageInt(args[0]);
  stage.chars = stage.chars.filter((c) => !c || c.charId !== charId);
}

function applyStageCharMotion(stage, args) {
  const ch = findStageChar(stage, stageInt(args[0]));
  if (!ch) return;
  ch.flag = stageInt(args[1]);
  ch.motion = stageInt(args[2]);
}

function applyStageCharY(stage, args) {
  const ch = findStageChar(stage, stageInt(args[0]));
  if (ch) ch.y = stageInt(args[1]);
}

function applyStageCharShake(stage, args) {
  const ch = findStageChar(stage, stageInt(args[0]));
  if (ch) ch.shake = args.slice(1);
}

function applyStageCostume(stage, args) {
  const charId = stageInt(args[0]);
  const costume = { head: stageInt(args[1]), body: stageInt(args[2]) };
  stage.costumes[charId] = { ...costume };
  const ch = findStageChar(stage, charId);
  if (ch) ch.costume = { ...costume };
}

function applyStageCostumeReturn(stage, args) {
  const charId = stageInt(args[0]);
  delete stage.costumes[charId];
  const ch = findStageChar(stage, charId);
  if (ch) ch.costume = null;
}

function applyStagePrintSetting(stage, args) {
  stage.printSetting.size = Math.trunc(Number(args[0])) || 28;
}

function applyStagePrintAlign(stage, args) {
  stage.printSetting.align = Math.trunc(Number(args[0])) || 0;
}

function applyStageTalk(stage, args) {
  stage.talk = {
    charId: Math.trunc(Number(args[0])),
    voice: String(args[1] ?? ''),
    text: String(args[2] ?? ''),
    align: stage.printSetting.align,
    size: stage.printSetting.size,
  };
  stage.mono = null;
}

function applyStageMono(stage, ev, args) {
  stage.mono = {
    kind: ev.t === 'monoFade' ? 'order' : ev.t,
    text: String(args[0] ?? ''),
    args: args.slice(1),
  };
  stage.talk = null;
}

function applyStageTextOff(stage) {
  stage.talk = null;
  stage.mono = null;
}

function applyStageFadeOut(stage, args) {
  stage.fade = {
    kind: 'out',
    r: stageInt(args[0]) & 255, g: stageInt(args[1]) & 255, b: stageInt(args[2]) & 255,
    alpha: 1,
  };
}

function applyStageFadeIn(stage) {
  stage.fade = { ...stage.fade, kind: 'in', alpha: 0 };
}

function applyStageCover(stage, args, active) {
  stage.cover = { active, id: stageInt(args[0]), arg: stageInt(args[1]) };
}

function applyStageCamMove(stage, args) {
  stage.camera.x += stageNum(args[0]);
  stage.camera.y += stageNum(args[1]);
}

function applyStageCamMoveFree(stage, args) {
  stage.camera.x = stageNum(args[0]);
  stage.camera.y = stageNum(args[1]);
}

function applyStageCamCenter(stage) {
  stage.camera.x = 0;
  stage.camera.y = 0;
  stage.camera.zoom = 100;
}

function applyStageCamZoom(stage, args) {
  stage.camera.zoom = Math.max(10, stageNum(args[0]) || 100);
}

function applyStageCamShake(stage, args) {
  stage.camera.shake = Boolean(Number(args[0]));
  stage.camera.shakeMag = stageNum(args[1]) || 0;
}

function applyStageCamFocusOn(stage, args) {
  stage.camera.focus = { args: args.slice() };
}

function applyStageCamFocusOff(stage) {
  stage.camera.focus = null;
}

function applyStageShockOn(stage, args) {
  stage.fx.shock = true;
  stage.camera.shake = true;
  stage.camera.shakeMag = stageNum(args[2]) || 0;
}

function applyStageShockOff(stage) {
  stage.fx.shock = false;
  stage.camera.shake = false;
  stage.camera.shakeMag = 0;
}

const STAGE_FX_BOOL = {
  gray: 'gray', negative: 'negative', blur: 'blur', flashback: 'flashback', frame: 'frame',
  focuslines: 'focuslines', focuslinesFixed: 'focuslines', focuslinesH: 'focuslinesH',
  scrollline: 'scrollline',
};

function applyStageFxBool(stage, t, args) {
  const key = STAGE_FX_BOOL[t];
  if (key) stage.fx[key] = stageFlag(args[0]);
}

function applyStageBlendOn(stage, args) {
  stage.fx.blend = { args: args.slice() };
}

function applyStageBlendOff(stage) {
  stage.fx.blend = null;
}

function applyStageFxPlay(stage, ev, args) {
  stage.fx.activeEffects.push({ t: ev.t, args: args.slice() });
}

function applyStageFxMotion(stage, args) {
  const id = String(args[0] ?? '');
  const entry = stage.fx.activeEffects.find(
    (e) => e && Array.isArray(e.args) && String(e.args[0]) === id,
  );
  if (entry) entry.args = args.slice();
}

function applyStageFxDel(stage, args) {
  const id = String(args[0] ?? '');
  stage.fx.activeEffects = stage.fx.activeEffects.filter(
    (e) => !(e && Array.isArray(e.args) && String(e.args[0]) === id),
  );
}

const STAGE_EVENT_HANDLERS = {
  bg: (s, args) => applyStageBg(s, args),
  charIn: (s, args) => applyStageCharIn(s, args),
  charOut: (s, args) => applyStageCharOut(s, args),
  charAllOut: (s) => { s.chars = []; },
  charMotion: (s, args) => applyStageCharMotion(s, args),
  charY: (s, args) => applyStageCharY(s, args),
  charShake: (s, args) => applyStageCharShake(s, args),
  costume: (s, args) => applyStageCostume(s, args),
  costumeForce: (s, args) => applyStageCostume(s, args),
  costumeReturn: (s, args) => applyStageCostumeReturn(s, args),
  printSetting: (s, args) => applyStagePrintSetting(s, args),
  printAlign: (s, args) => applyStagePrintAlign(s, args),
  talk: (s, args) => applyStageTalk(s, args),
  monoFade: (s, args, ev) => applyStageMono(s, ev, args),
  monoFadeOnce: (s, args, ev) => applyStageMono(s, ev, args),
  monoFadeOnce2: (s, args, ev) => applyStageMono(s, ev, args),
  textOff: (s) => applyStageTextOff(s),
  fadeOut: (s, args) => applyStageFadeOut(s, args),
  fadeAllOut: (s, args) => applyStageFadeOut(s, args),
  fadeIn: (s) => applyStageFadeIn(s),
  fadeAllIn: (s) => applyStageFadeIn(s),
  coverOn: (s, args) => applyStageCover(s, args, true),
  coverOff: (s, args) => applyStageCover(s, args, false),
  camMove: (s, args) => applyStageCamMove(s, args),
  camMoveAccel: (s, args) => applyStageCamMove(s, args),
  camMoveFree: (s, args) => applyStageCamMoveFree(s, args),
  camCenter: (s) => applyStageCamCenter(s),
  camZoom: (s, args) => applyStageCamZoom(s, args),
  camShake: (s, args) => applyStageCamShake(s, args),
  camFocusOn: (s, args) => applyStageCamFocusOn(s, args),
  camFocusOff: (s) => applyStageCamFocusOff(s),
  shockOn: (s, args) => applyStageShockOn(s, args),
  shockOff: (s) => applyStageShockOff(s),
  blendOn: (s, args) => applyStageBlendOn(s, args),
  blendOff: (s) => applyStageBlendOff(s),
  fxPlay: (s, args, ev) => applyStageFxPlay(s, ev, args),
  fxFixedPlay: (s, args, ev) => applyStageFxPlay(s, ev, args),
  fxMotion: (s, args) => applyStageFxMotion(s, args),
  fxDel: (s, args) => applyStageFxDel(s, args),
  fxFixedDel: (s, args) => applyStageFxDel(s, args),
};

// Boolean FX flags share applyStageFxBool; populate them before freezing.
for (const key of [
  'gray', 'negative', 'blur', 'flashback', 'frame',
  'focuslines', 'focuslinesFixed', 'focuslinesH', 'scrollline',
]) {
  STAGE_EVENT_HANDLERS[key] = (s, args) => applyStageFxBool(s, key, args);
}

Object.freeze(STAGE_EVENT_HANDLERS);

/** Fold one play event into a stage (mutates and returns it). Events with
 *  no stage presence (sound, delays, printAdvance, printDelay...) are
 *  no-ops here — in particular printAdvance must NOT clear the talk text,
 *  so a paused / single-stepped view still shows the line it stopped on. */
export function applyRoP6TheaterPlayEvent(stage, ev) {
  const s = ensureTheaterStage(stage);
  if (!ev || typeof ev !== 'object') return s;
  const args = Array.isArray(ev.args) ? ev.args : [];
  const handler = Object.hasOwn(STAGE_EVENT_HANDLERS, ev.t)
    ? STAGE_EVENT_HANDLERS[ev.t]
    : null;
  if (handler) handler(s, args, ev);
  return s;
}

function createPlayState(rows) {
  return {
    rows,
    pc: 0,
    wait: null, // { kind: 'print', ci, ri } | { kind: 'ticks', n, ci, ri } | null
    done: false,
    paused: false,
    stage: createRoP6TheaterPlayStage(),
    stopHistory: [], // pc just past each print op a wait stopped at
  };
}

function resetPlayState(st) {
  st.pc = 0;
  st.wait = null;
  st.done = false;
  st.paused = false;
  st.stage = createRoP6TheaterPlayStage();
  st.stopHistory.length = 0;
}

function applyPlayEvent(st, ev) {
  st.stage = applyRoP6TheaterPlayEvent(st.stage, ev);
  return ev;
}

function tapPlayState(st) {
  if (st.wait && st.wait.kind === 'print') {
    const ev = { t: 'printAdvance', ci: st.wait.ci, args: [], ri: st.wait.ri };
    st.wait = null;
    applyPlayEvent(st, ev);
    return [ev];
  }
  return [];
}

function stepPlayState(st) {
  const out = [];
  if (st.done) return out;
  if (st.paused) return out;
  if (st.wait && st.wait.kind === 'ticks') {
    st.wait.n -= 1;
    if (st.wait.n <= 0) st.wait = null;
    else return out;
  }
  if (st.wait && st.wait.kind === 'print') return out;
  while (st.pc < st.rows.length) {
    const row = st.rows[st.pc];
    st.pc += 1;
    const r = roP6TheaterPlayExpand(row);
    if (r.refusal) {
      const ev = { t: 'refusal', ci: row.ci, args: [], ri: row.ri, refusal: r.refusal };
      out.push(ev);
      applyPlayEvent(st, ev);
      continue;
    }
    out.push(r.event);
    applyPlayEvent(st, r.event);
    const op = roP6TheaterPlayOp(row.ci);
    if (op.wait === 'print') {
      st.wait = { kind: 'print', ci: row.ci, ri: row.ri };
      st.stopHistory.push(st.pc);
      break;
    }
    if (op.wait === 'ticks') {
      let n = Number(row.params?.[0]);
      if (!Number.isFinite(n) || n < 0) n = 0;
      n = Math.trunc(op.event === 'delaySec' ? n * ROP6_THEATER_TICKS_PER_SECOND : n);
      if (n > 0) {
        st.wait = { kind: 'ticks', n, ci: row.ci, ri: row.ri };
        break;
      }
    }
  }
  if (st.pc >= st.rows.length && !st.wait) st.done = true;
  return out;
}

function restartPlayState(st) {
  resetPlayState(st);
  return stepPlayState(st);
}

function nextPlayState(st) {
  st.paused = false;
  if (st.wait && st.wait.kind === 'ticks') {
    st.wait = null;
    return stepPlayState(st);
  }
  if (st.wait && st.wait.kind === 'print') {
    const a = tapPlayState(st);
    return a.concat(stepPlayState(st));
  }
  return stepPlayState(st);
}

function prevPlayState(st) {
  if (st.stopHistory.length > 1) {
    const target = st.stopHistory[st.stopHistory.length - 2];
    resetPlayState(st);
    let last = stepPlayState(st);
    while (st.pc < target && !st.done) {
      const pcBefore = st.pc;
      const waitBefore = st.wait ? `${st.wait.kind}:${st.wait.n ?? ''}` : '';
      if (st.wait && st.wait.kind === 'print') tapPlayState(st);
      last = stepPlayState(st);
      const waitAfter = st.wait ? `${st.wait.kind}:${st.wait.n ?? ''}` : '';
      if (st.pc === pcBefore && waitAfter === waitBefore) break;
    }
    return last;
  }
  if (st.pc > 0) return restartPlayState(st);
  return [];
}

/** Create a player over one scene's scripts (in vec order). step()
 *  runs until the next wait or end; tap() releases a print wait.
 *  Events are plain { t, ci, args, ri } for the host to render, and
 *  every emitted event is also folded into the `stage` snapshot
 *  (a clean clone — mutating it cannot corrupt the player). While
 *  paused, step() is a no-op; restart()/prev()/next() navigate
 *  between print stops (next() also skips a ticks wait). */
export function createRoP6TheaterPlay(scripts) {
  const st = createPlayState(scripts.slice());
  return {
    get pc() { return st.pc; },
    get waiting() { return st.wait ? { ...st.wait } : null; },
    get finished() { return st.done; },
    get paused() { return st.paused; },
    set paused(v) { st.paused = Boolean(v); },
    get stage() { return cloneTheaterStage(st.stage); },
    get stopHistory() { return st.stopHistory.slice(); },
    tap() { return tapPlayState(st); },
    step() { return stepPlayState(st); },
    setPaused(v) { st.paused = Boolean(v); return st.paused; },
    togglePause() { st.paused = !st.paused; return st.paused; },
    restart() { return restartPlayState(st); },
    prev() { return prevPlayState(st); },
    next() { return nextPlayState(st); },
  };
}
