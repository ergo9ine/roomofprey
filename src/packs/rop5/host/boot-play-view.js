// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { getRoP5Text } from '../core/tables.js';
import { planRoP5TalkChrome, rop5BuildPlayTalkOverlay } from '../render/form-paint.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../render/sprite.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { ROP5_NAME_COLORS, ROP5_TYPE_MAX_LINES, boxKindForPrintType, choiceRowColors, createRoP5Typewriter, getRoP5ChoiceRows, isRoP5TypingEnd, layoutRoP5Dialogue, normalizeRoP5PrintAlign, printAnchorFor, printTextBox, resolveRoP5Speaker, rop5TalkDisplayText, stripRoP5Line, typewriterLineClip } from '../ui/dialogue.js';
import { paintRoP5Scene, resolveRoP5MarkerSprite } from '../render/scene.js';
import { roP5TimeUpPlan } from '../ui/screens.js';
import { alignCflX as alignRoP5X } from '../../../platform/primitives/cfl-draw.js';
import { stepRoP5Staff } from '../render/staff.js';
import { roP5FieldSceneView, roP5ClueDrawFx, roP5TimerArt } from '../render/field.js';
import { rop5PlayHudBridgeState, rop5PlayVoiceMarkState } from './boot-play-input.js';
import { roP5QteDraw } from '../core/minigames/qte-engine.js';
import { ROP5_FIGHT_SHAKE_Y, roP5FightArt, roP5FightStep, planRoP5Fight, setRoP5FightSpr, stepRoP5FightSprites, drawRoP5DeadScreen } from '../core/minigames/minigame.js';
import { roP5QteLiveSurface } from '../ui/qte.js';
import { roP5MontageSurface, roP5MontagePaintOps } from '../core/minigames/montage.js';
import { roP5LockPickPlan } from '../core/minigames/lockpick.js';
import { planRoP5Jigsow } from '../core/minigames/jigsaw.js';
import { roP5ScratchPlan, roP5ScratchSurface } from '../core/minigames/scratch.js';
import { roP5KeypadSurface, roP5KeypadFx } from '../core/minigames/keypad.js';
import { roP5RollSurface, roP5RollPlan } from '../core/minigames/roll.js';
import { roP5DialSurface, roP5DialPlan } from '../core/minigames/dial.js';

// ---- dialogue mounting (K-scene §3) ----
export function rop5PlayPrintFormOf(rt) {
    const t = rt.session?.vmPrintState?.().type ?? 0;
    try {
      return boxKindForPrintType(t);
    } catch {
      return 'S';
    }
  }

export function rop5PlayTalkButtonsHidden(rt) { // [P5-G19] field-hint (type 4 + field) / QTE gate
    const t = rt.session?.vmPrintState?.().type ?? 0;
    if (t === 4 && rt.fieldView) return true; // tutorial/field hints only (block 2002); plain type-4 dialogue (block 1) keeps its buttons
    return rt.qteEngine.state !== -1 && rt.session?.waits?.().includes('qte');
  }

export function rop5PlayMountLine(rt, e) {
    rt.setAutoMode(rt.autoMode, false); // SetAutoMode([0xa],0) @0x14751e (ShowPrintWindow)
    rt.printWindow = 1; // PrintTextStart reopens the window op69 hid (ShowPrintWindow(0) @0x1472cc)
    const bytes = new TextEncoder().encode(e.text);
    const uiSize = rt.rop5IsSmallUi(rt.surface) ? 'small' : 'big';
    const formKey = rt.printFormOf();
    const box = printTextBox(formKey, uiSize);
    const alignMode = normalizeRoP5PrintAlign(rt.session?.vmPrintState?.().align ?? 0);
    const anchor = printAnchorFor(alignMode, box.w, box.h) ?? { x: 0, y: 0, align: 0x09 };
    const fontH = rt.slotFonts.slot0.height;
    const layoutPitch = formKey === 'S'
      ? (uiSize === 'small' ? 36 : 50)
      : fontH;
    const maxLines = Math.min(
      ROP5_TYPE_MAX_LINES,
      Math.max(1, Math.round(box.h / layoutPitch)),
    );
    const layout = layoutRoP5Dialogue(bytes, { maxWidth: box.w, maxLines, measure: rt.measureBytes, patchPolicy: rt.playPatchPolicy });
    rt.print = {
      bytes,
      text: e.text,
      displayText: rop5TalkDisplayText(e.text, bytes, rt.playPatchPolicy),
      speaker: e.speaker,
      voice: e.voice,
      layout,
      box,
      maxLines,
      align: alignMode,
      anchor,
      tw: createRoP5Typewriter({
        widths: layout.lines.map((ln) => ln.width),
        xs: layout.lines.map((ln) => alignRoP5X(anchor.align, anchor.x, ln.width)),
        max: maxLines,
      }),
    };
  }

export function rop5PlayPrintableText(rt) {
    if (!rt.print) return null;
    return rt.print.layout.lines
      .map((ln) => new TextDecoder().decode(stripRoP5Line(rt.print.bytes, ln.start, ln.end, { patchPolicy: rt.playPatchPolicy })))
      .join('\n');
  }

export function rop5PlayNameEntries(rt) {
    if (!rt.print || rt.print.speaker === -1 || !rt.printWindow || rt.printFormOf() !== 'S') return [];
    // K-scene §4: CHARACTER row slot1 pool offset (`DrawNameTag` @0x142678);
    // `resolveRoP5Speaker` fail-closes on the engine's own holes (53..99).
    const res = resolveRoP5Speaker(rt.print.speaker, { mainCharId: rop5PlayMainCharId(rt) });
    let name;
    if (res.kind === 'character') {
      const sheet = rt.tables.sheets.SET_06; // CHARACTER (scene tests read slot1 @row*52+4)
      if (!sheet) rt.playFail('CHARACTER sheet (SET_06) missing');
      const off = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
        .getUint32(res.nameRef.row * sheet.stride + 1 * 4, true);
      name = getRoP5Text(rt.tables, 'pool', off);
    } else {
      // FIXED name: set39 [set39]+0xc0 (K-scene §4) — no speaker use.
      const sheet = rt.tables.sheets.SET_39;
      if (!sheet) rt.playFail('set39 missing (fixed speaker name)');
      const off = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
        .getUint32(0xc0, true);
      name = getRoP5Text(rt.tables, 'pool', off);
    }
    return [{
      bytes: new TextEncoder().encode(name),
      form: 'S',
      side: rt.rop5SpeakerSide(rt.print.speaker, rt.session ? rt.session.vmCharSlots() : []),
      palette: ROP5_NAME_COLORS[res.palette],
      font: { ...rt.slotFonts.slot0, measure: rt.measureBytes },
    }];
  }

export function rop5PlayChoiceRowColorsOf(rt, idx) {
    const kind = rt.choiceState?.kind;
    return choiceRowColors({
      rowVisible: rt.rop5ChoiceRowVisible(rt.choiceState, idx),
      pressed: idx === rt.choicePressedIdx,
      firstAns: Number.isInteger(kind) && Number.isInteger(idx) && rt.gameSwitch.getSwitchSelectBef(kind, idx) === 1,
    });
  }

const ROP5_PLAY_INQUIRY_ALPHA_COLOR = 0xff271748;
const ROP5_PLAY_DECODER = new TextDecoder();

function rop5PlayMainCharId(rt) {
  return rt.session?.getMainCharacter?.() ?? 1;
}

function rop5PlayIsSmallUi(rt) {
  if (typeof rt.rop5IsSmallUi === 'function') {
    try {
      return Boolean(rt.rop5IsSmallUi(rt.surface));
    } catch { /* expected: a harness without a surface keeps the big UI */ }
  }
  const w = rt.surface?.width ?? 960;
  const h = rt.surface?.height ?? 640;
  return w < 960 || h < 640;
}

function rop5PlayAnimTick(rt) {
  if (Number.isFinite(rt.talkAnimTick)) return Math.max(0, Math.trunc(rt.talkAnimTick));
  if (Number.isFinite(rt.frames)) return Math.max(0, Math.trunc(rt.frames));
  return 0;
}

function rop5PlayCutIdxAt(rt, setNo, dataIdx, fallbackCount, tick) {
  const data = rt.mount?.cutData?.(setNo, dataIdx);
  const cuts = data?.cuts;
  const count = Number.isInteger(fallbackCount) && fallbackCount > 0 ? fallbackCount : 1;
  if (!Array.isArray(cuts) || cuts.length === 0) return tick % count;
  const cutCount = Number.isInteger(data?.cutCount) && data.cutCount > 0
    ? Math.min(data.cutCount, cuts.length)
    : cuts.length;
  const norm = { cuts, cutCount };
  const cycle = cuts.reduce((sum, cut) => sum + (Number.isFinite(cut?.duration) ? cut.duration : 0) + 1, 0);
  if (!(cycle > 0)) return 0;
  let anim = freshRoP5Anim(dataIdx);
  const steps = tick % cycle;
  for (let i = 0; i < steps; i += 1) anim = describeRoP5NextCut(norm, anim).state;
  return Number.isInteger(anim.cutIdx) ? Math.min(anim.cutIdx, cutCount - 1) : 0;
}

function rop5PlayLiveCutIdx(rt, setNo, dataIdx, fallbackCount, tick = rop5PlayAnimTick(rt)) {
  return rop5PlayCutIdxAt(rt, setNo, dataIdx, fallbackCount, tick);
}

function rop5PlaySkipCutIdx(rt) {
  const tick = rop5PlayAnimTick(rt);
  for (const [setNo, dataIdx] of [[5, 18], [1022, 0]]) {
    const cuts = rt.mount?.cutData?.(setNo, dataIdx)?.cuts;
    if (Array.isArray(cuts) && cuts.length > 0) {
      return rop5PlayLiveCutIdx(rt, setNo, dataIdx, 25, tick);
    }
  }
  return tick % 25;
}

function rop5PlayTalkCuts(rt) {
  const marker = resolveRoP5MarkerSprite(rt.tables, { smallUi: rop5PlayIsSmallUi(rt) });
  const markerCount = marker.dataIdx === 38 ? 38 : 36;
  return {
    markerCutIdx: rop5PlayLiveCutIdx(rt, marker.setNo, marker.dataIdx, markerCount),
    voiceMarkCutIdx: rop5PlayLiveCutIdx(rt, 5, 35, 13),
    autoMarkCutIdx: rop5PlayLiveCutIdx(rt, 12, 0, 8),
    talkBCutIdx: rop5PlayLiveCutIdx(rt, 5, 26, 82),
    skipCutIdx: rop5PlaySkipCutIdx(rt),
  };
}

function rop5PlayChoiceTimer(rt) {
  if (!rt.choiceOpen) return null;
  try {
    const timer = rt.session?.vmTimerState?.();
    if (timer && Object.prototype.hasOwnProperty.call(timer, 'choice')) return timer.choice ?? null;
    return rt.session?.choiceTimerState?.() ?? null;
  } catch {
    return null;
  }
}

function rop5PlayClearColor(rt) {
  const rgb = rt.screenFx?.initRgb ?? rt.dPass?.initRgb ?? [0, 0, 0];
  const ir = rgb?.[0] ?? 0;
  const ig = rgb?.[1] ?? 0;
  const ib = rgb?.[2] ?? 0;
  return ((0xff000000 | ((ir & 0xff) << 16) | ((ig & 0xff) << 8) | (ib & 0xff)) >>> 0);
}

function rop5PlayInquiryViewOf(rt) {
  return rt.inquiryView ?? rt.router?.vmViewOf?.('inquiry') ?? null;
}

function rop5PlaySubsViewOf(rt) {
  return rt.subsView ?? rt.router?.vmViewOf?.('subs') ?? null;
}

function rop5PlayInquiryOpenOf(rt, iv) {
  if (rt.inquiryOpen !== undefined && rt.inquiryOpen !== null) return Boolean(rt.inquiryOpen);
  return Boolean(iv);
}

function rop5PlaySubsOpenOf(rt, sv) {
  if (rt.subsOpen !== undefined && rt.subsOpen !== null) return Boolean(rt.subsOpen);
  if (sv) return true;
  try {
    if (rt.session?.subsState?.()?.open === true) return true;
  } catch { /* expected: headless session keeps the explicit gate */ }
  return false;
}

function rop5PlayMeterFrom(value, side = 0) {
  if (Number.isFinite(value)) return value;
  if (Array.isArray(value)) {
    const v = value[side] ?? value[0];
    return Number.isFinite(v) ? v : null;
  }
  if (!value || typeof value !== 'object') return null;
  const keys = side === 1 ? ['right', 'R', 'gaugeR'] : ['left', 'L', 'gaugeL'];
  for (const key of keys) {
    if (Number.isFinite(value[key])) return value[key];
  }
  return Number.isFinite(value.value) ? value.value : null;
}

function rop5PlayInquiryMeterOf(rt, iv) {
  if (Number.isFinite(rt.inquiryMeter)) return rt.inquiryMeter;
  if (!iv) return 10;
  if (Number.isFinite(iv.meter)) return iv.meter;
  const side = Number.isInteger(iv.gaugeSide) ? iv.gaugeSide : (Number.isInteger(iv.side) ? iv.side : 0);
  const fromGauge = rop5PlayMeterFrom(iv.gauge, side);
  if (fromGauge !== null) return fromGauge;
  const fromGauges = rop5PlayMeterFrom(iv.gauges, side);
  if (fromGauges !== null) return fromGauges;
  const left = rop5PlayMeterFrom(iv.left, 0);
  return left !== null ? left : 10;
}

function rop5PlayFirstFinite(list, fallback) {
  for (const value of list) {
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function rop5PlaySubsStateOf(rt) {
  try {
    const ss = rt.session?.subsState?.();
    return ss && typeof ss === 'object' ? ss : null;
  } catch { /* expected: headless session has no subs state */ return null; }
}

function rop5PlaySubsFightMeterShake(rt, sv) {
  const ss = rop5PlaySubsStateOf(rt);
  const meter = rop5PlayFirstFinite([rt.subsMeter, sv?.meter, rt.subsDamage?.meter, ss?.meter], 10);
  const shake = rop5PlayFirstFinite([rt.subsShake, sv?.shake, rt.subsDamage?.shake, ss?.shake], 0);
  return { meter, shake };
}

function rop5PlayFightDrawState(rt, runner, iv = null, sv = null) {
  const fight = runner?.fight ?? null;
  const fightGate = fight?.gate === true;
  const inquiryOpen = rop5PlayInquiryOpenOf(rt, iv);
  const subsOpen = rop5PlaySubsOpenOf(rt, sv);
  if (!fightGate && !inquiryOpen && !subsOpen) return { gate: false, leg: null, value: null, countdown: 0, step: -1 };
  if (fightGate) {
    const value = Number.isFinite(fight.damage) ? fight.damage : (rt.dPass?.fightByte ?? 10);
    const countdown = Number.isFinite(fight.countdown) ? fight.countdown : 0;
    return { gate: true, leg: 'fight', value, countdown, step: roP5FightStep(value) };
  }
  if (inquiryOpen) {
    const value = rop5PlayInquiryMeterOf(rt, iv);
    const countdown = Number.isFinite(rt.inquiryShake) ? rt.inquiryShake : (Number.isFinite(iv?.shake) ? iv.shake : 0);
    return { gate: true, leg: 'inquiry', value, countdown, step: roP5FightStep(value) };
  }
  const { meter, shake } = rop5PlaySubsFightMeterShake(rt, sv);
  return { gate: true, leg: 'subs', value: meter, countdown: shake, step: roP5FightStep(meter) };
}

function rop5PlayEnsureFightSpr(rt, draw) {
  const cur = Array.isArray(rt.fightSpr) && rt.fightSpr.length === 4 ? rt.fightSpr : [null, null, null, null];
  if (cur.some((s) => s) || !(draw.step > 0)) return cur;
  const art = roP5FightArt(rt.tables);
  return setRoP5FightSpr(cur, draw.step, draw.leg === 'subs' ? art.big : art.small);
}

function rop5PlayBackAlphaPct(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
  if (typeof value !== 'object' || value.active === false) return 0;
  if (value.backAlpha) return rop5PlayBackAlphaPct(value.backAlpha);
  const raw = value.alphaPct ?? value.alpha ?? value.value ?? value.flash ?? value.pct;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function rop5PlayInquiryAlphaPct(rt, iv, sv) {
  const sources = [
    rt.inquiryBackAlpha, rt.inquiryFlash, rt.inquiryAlpha, iv?.backAlpha, iv,
    rt.subsBackAlpha, rt.subsFlash, rt.subsAlpha, rt.subsDamage?.backAlpha,
    sv?.backAlpha, sv,
  ];
  let best = 0;
  for (const src of sources) {
    const pct = rop5PlayBackAlphaPct(src);
    if (pct > best) best = pct;
  }
  return best;
}

function rop5PlayInquiryAlphaState(rt, iv, sv) {
  const pct = rop5PlayInquiryAlphaPct(rt, iv, sv);
  if (!(pct > 0)) return null;
  const alpha = pct > 1 ? Math.min(1, pct / 100) : pct;
  return Object.freeze({
    color: ROP5_PLAY_INQUIRY_ALPHA_COLOR,
    alpha,
    alphaPct: alpha * 100,
    active: true,
  });
}

function rop5PlayInquiryAlphaFx(rt, iv, sv) {
  const state = rop5PlayInquiryAlphaState(rt, iv, sv);
  if (!state) return [];
  return [Object.freeze({
    stage: 'inquiryAlpha',
    kind: 'rect',
    color: state.color,
    alpha: state.alpha,
    alphaPct: state.alphaPct,
  })];
}

const ROP5_PLAY_READ_SET40_PAIRS = Object.freeze({
  observe: Object.freeze({ off: 0x650, setNo: 919, dataIdx: 8 }),
  subfieldBorder: Object.freeze({ off: 0x648, setNo: 228, dataIdx: 1 }),
});

function rop5PlayReadSet40Pair(rt, spec) {
  let setNo = spec.setNo;
  let dataIdx = spec.dataIdx;
  const rows = rt.tables?.sheets?.SET_40?.rows;
  if (rows && rows.byteLength >= spec.off + 4) {
    try {
      const view = rows instanceof ArrayBuffer
        ? new DataView(rows)
        : new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
      const s = view.getInt16(spec.off, true);
      const d = view.getInt16(spec.off + 2, true);
      if (Number.isInteger(s) && s >= 0) setNo = s;
      if (Number.isInteger(d) && d >= 0) dataIdx = d;
    } catch { /* expected: malformed SET_40 sheet keeps the shipped pair */ }
  }
  return { setNo, dataIdx };
}

function rop5PlayObserveCutIdx(rt, pair) {
  const live = [rt.observeCutIdx, rt.hudState?.observeCutIdx, rt.fieldView?.observeCutIdx]
    .find((value) => Number.isFinite(value));
  const cuts = rt.mount?.cutData?.(pair.setNo, pair.dataIdx)?.cuts;
  const count = Array.isArray(cuts) && cuts.length > 0 ? cuts.length : 127;
  if (live !== undefined) return ((Math.trunc(live) % count) + count) % count;
  return rop5PlayLiveCutIdx(rt, pair.setNo, pair.dataIdx, count);
}

function rop5PlayObserveSprite(rt) {
  const explicit = rt.observeSprite && Number.isInteger(rt.observeSprite.setNo) ? rt.observeSprite : null;
  const pair = explicit
    ? { setNo: explicit.setNo, dataIdx: Number.isInteger(explicit.dataIdx) ? explicit.dataIdx : 8 }
    : rop5PlayReadSet40Pair(rt, ROP5_PLAY_READ_SET40_PAIRS.observe);
  if (!explicit) rt.mount?.requestSet?.(pair.setNo);
  const cutIdx = rop5PlayObserveCutIdx(rt, pair);
  return Object.freeze({ ...(explicit ?? {}), setNo: pair.setNo, dataIdx: pair.dataIdx, cutIdx });
}

function rop5PlayFieldObjectAt(view, target) {
  if (!view || !Array.isArray(view.objects) || !Number.isFinite(target)) return null;
  const uid = target | 0;
  if (view.byUid?.has?.(uid)) {
    const hit = view.byUid.get(uid);
    if (hit && typeof hit === 'object') return hit;
    if (Number.isInteger(hit) && view.objects[hit]) return view.objects[hit];
  }
  for (const o of view.objects) {
    if (o?.uid === uid) return o;
  }
  return null;
}

function rop5PlayCameraSpotlightState(rt) {
  const base = rt.cameraSpotlight;
  if (!base) return null;
  if (base.targetPos && Number.isFinite(base.targetPos.x) && Number.isFinite(base.targetPos.y)) return base;
  const target = Number.isFinite(base.target) ? base.target : -1;
  if (!(target >= 0)) return base;
  const obj = rop5PlayFieldObjectAt(rt.fieldView, target);
  if (!obj || !Number.isFinite(obj.x) || !Number.isFinite(obj.y)) return base;
  const targetPos = Object.freeze({
    x: Math.round(obj.x + (obj.w ?? 0) / 2),
    y: Math.round(obj.y + (obj.h ?? 0) / 2),
  });
  return Object.freeze({ ...base, targetPos });
}

function rop5PlaySmallGoalText(rt, idx) {
  const sheet = rt.tables?.sheets?.SET_08;
  if (!sheet || !Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return '';
  const rows = sheet.rows;
  const at = idx * sheet.stride;
  if (!rows || !Number.isInteger(sheet.stride) || at < 0 || at + 4 > rows.byteLength) return '';
  try {
    const dv = rows instanceof ArrayBuffer
      ? new DataView(rows)
      : new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    return getRoP5Text(rt.tables, 'pool', dv.getUint32(at, true));
  } catch { /* expected: an out-of-range SET_08 pool row stays blank */ return ''; }
}

function rop5PlaySceneSmallGoal(rt) {
  if (!rt.fieldView || rt.mapLoad || rt.world === 'mainmenu' || rt.world === 'title') return null;
  let idx = -1;
  try {
    idx = rt.gameSwitch?.getSwitchGoalIdx?.() ?? -1;
  } catch { /* expected: a fresh GameSwitch answers goal -1 */ idx = -1; }
  if (!Number.isInteger(idx) || idx < 0) return null;
  const text = rop5PlaySmallGoalText(rt, idx);
  return Object.freeze({
    kind: 'small',
    idx,
    goalIdx: idx,
    text,
    label: text,
    active: true,
  });
}

function rop5PlayMonoSlotActive(slot) {
  if (!slot || typeof slot !== 'object') return false;
  if (typeof slot.text === 'string' && slot.text.length > 0) return true;
  const bytes = slot.bytes;
  if (bytes instanceof Uint8Array) return bytes.length > 0;
  if (Array.isArray(bytes)) return bytes.length > 0;
  return typeof bytes === 'string' && bytes.length > 0;
}

function rop5PlayMonoSlots(rt) {
  const m = rt.monoState;
  const rawSlots = Array.isArray(m?.slots)
    ? m.slots.filter(rop5PlayMonoSlotActive).slice(0, 2)
    : [];
  if (rawSlots.length > 0) return rawSlots;
  const text = typeof m?.text === 'string' && m.text.length > 0
    ? m.text
    : (typeof m?.args?.[0] === 'string' ? m.args[0] : '');
  if (!text) return [];
  const slot = {
    text,
    inTicks: m.inTicks ?? 0,
    holdTicks: m.holdTicks ?? 0,
    outTicks: m.outTicks ?? 0,
    totalTicks: m.totalTicks ?? 0,
    ticks: m.ticks ?? 0,
    alphaPct: Number.isFinite(m.alphaPct) ? m.alphaPct : 100,
    charCount: m.charCount ?? null,
  };
  return [slot];
}

function rop5PlaySceneMono(rt) {
  const m = rt.monoState;
  if (!m) return null;
  const font = rt.slotFonts?.slot0;
  const measure = rt.slotFonts?.slot0?.measure ?? rt.measureBytes;
  const slots = rop5PlayMonoSlots(rt);
  return { ...m, font, measure, slots };
}

/**
   * [p5-S14] P5-C70/C71: the event Render stages this port draws on its own models
   * (cGameInGameEvent::Render @0x1498d8). Each paints from the CURRENT state, then
   * advances it once, as the engine draws and then NextCuts / scrolls inside the same
   * call. Returns the frame's stage ops ({dead, fight}) and the staff roll as drawn.
   */
export function rop5PlayRenderStageDraw(rt) {
    const out = { dead: [], fight: [], staff: null };
    const W = rt.surface.width;
    const H = rt.surface.height;
    // DrawDeadScreen @0x1421e4 (Render @0x1498f0): the slot sprites + the state-0 ramp, then the slot
    // NextCuts / state switch / tick; entering state 3 or -1 cleared [ev+0x215] (@0x1421b8-d6).
    if (rt.deadScreen && rt.deadScreen.drawFlag) {
      const d = drawRoP5DeadScreen(rt.deadScreen, { viewW: W, viewH: H, tables: rt.tables });
      rt.deadScreen = d.dead;
      out.dead = d.ops;
      if (d.released) rt.session.resolveDeadScreen(); // the op186 poll @0x1103d0 answers done next tick
    }
    // DrawFight @0x140ae8 (Render @0x149902): the fight gate [ev+0x13d] (the inquiry/subs legs are
    // S18's), GetStepValue() >= 0 (@0x140b06-0c): four sprites + the countdown flash, one NextCut each.
    const runner = rt.session ? rt.session.vmRunnerState() : { fight: null };
    const iv = rop5PlayInquiryViewOf(rt);
    const sv = rop5PlaySubsViewOf(rt);
    const draw = rop5PlayFightDrawState(rt, runner, iv, sv);
    if (!draw.gate) {
      rt.fightSpr = [null, null, null, null]; // ExitFight (op149 / ProcFightDamage @0x140ad8) -> FreeFightSpr @0x140a3c
    } else if (draw.step >= 0) {
      const spr = rop5PlayEnsureFightSpr(rt, draw);
      out.fight = planRoP5Fight(spr, draw.countdown, W, H);
      rt.fightSpr = stepRoP5FightSprites(spr, (setNo, motion) => (rt.mount ? rt.mount.cutData(setNo, motion) : null));
    }
    // DrawStaff @0x149878 (Render @0x14991a): the backdrop + every row at its y (the plan reads out.staff),
    // then the scroll / spawn / head expiry; an emptied list is InitStaff (@0x1497c6 clears [ev+0x1f8]).
    if (rt.staff && rt.staff.active) {
      out.staff = rt.staff;
      rt.staff = stepRoP5Staff(rt.staff);
      if (!rt.staff.active) {
        rt.session.resolveStaff(); // ProcStaff @0x14163c answers done on the next poll
        rt.staff = null;
        rt.staffCapture = null; // ManageShowForm(0, 0x48) @0x149814: form 72 is gone
      }
    }
    return out;
  }

function rop5PlaySceneLiveRunner(rt, runner) {
    let liveRunner = runner;
if (rt.rollCtl && runner) {
      // [P5-C34] publish the live lock (digits/modes/fore) for the painter.
      liveRunner = { ...liveRunner, roll: { ...(runner.roll ?? {}), ...roP5RollSurface(rt.rollCtl) } };
    }
const qteSurface = roP5QteLiveSurface(rt.qteEngine);
if (qteSurface && runner) {
      liveRunner = { ...liveRunner, qte: { ...(runner.qte ?? {}), ...qteSurface } };
    }
if (rt.keypadMachine && liveRunner) {
      liveRunner = {
        ...liveRunner,
        keypad: {
          ...(liveRunner.keypad ?? {}),
          ...roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height }),
        },
      };
    }
if (rt.dialMachine && liveRunner) {
      liveRunner = { ...liveRunner, dial: { ...(liveRunner.dial ?? {}), ...roP5DialSurface(rt.dialMachine) } };
    }
if (rt.scratchGame && runner) {
      liveRunner = {
        ...liveRunner,
        scratch: { ...(runner.scratch ?? {}), ...roP5ScratchSurface(rt.scratchGame) },
      };
    } else if (rt.scratchRefusal && runner) {
      liveRunner = {
        ...liveRunner,
        scratch: { ...(runner.scratch ?? {}), refusal: rt.scratchRefusal },
      };
    }
    return liveRunner;
  }

/** Live `5:0` TalkBox gleam cut for this frame (cycle-bounded `NextCut` walk). */
function rop5PlayTalkBoxCutIdx(rt) {
  const dataIdx = rop5PlayIsSmallUi(rt) ? 3 : 0;
  const elapsed = Number.isFinite(rt.frames) ? Math.max(0, Math.trunc(rt.frames)) : 0;
  return rop5PlayCutIdxAt(rt, 5, dataIdx, 1, elapsed);
}

function rop5PlayTalkNaChrome(rt, smallUi) {
  return planRoP5TalkChrome({
    printForm: 'NA',
    smallUi,
    surface: rt.surface,
    pressedTalkBtn: rt.talkPressTracker?.pressed ?? null,
    hideTalkButtons: false,
    cutIdx: rop5PlayTalkBoxCutIdx(rt),
    tick: rt.frames ?? 0,
  });
}

function rop5PlayTalkChromeOpCut(op, cuts) {
  if (!op?.sprite) return op;
  if (op.role === 'talk-box-b') {
    return { ...op, sprite: { ...op.sprite, cutIdx: cuts.talkBCutIdx % 82 } };
  }
  if (op.role === 'talk-skip') {
    const s = op.sprite;
    const unpressed = (s.setNo === 5 && s.dataIdx === 18) || (s.setNo === 1022 && s.dataIdx === 0);
    if (unpressed) return { ...op, sprite: { ...s, cutIdx: cuts.skipCutIdx % 25 } };
  }
  return op;
}

function rop5PlayPatchTalkOverlay(overlay, cuts, choiceQuestion) {
  if (!overlay || typeof overlay !== 'object') return overlay;
  const next = { ...overlay };
  if (overlay.marker?.sprite) {
    const count = overlay.marker.sprite.dataIdx === 38 ? 38 : 36;
    next.marker = {
      ...overlay.marker,
      sprite: { ...overlay.marker.sprite, cutIdx: cuts.markerCutIdx % count },
    };
  }
  if (Array.isArray(overlay.talkChrome)) {
    next.talkChrome = overlay.talkChrome.map((op) => rop5PlayTalkChromeOpCut(op, cuts));
  }
  if (overlay.choice && choiceQuestion !== null && choiceQuestion !== undefined) {
    next.choice = { ...overlay.choice, question: choiceQuestion };
  }
  return next;
}

function rop5PlaySceneTalkOverlay(rt, talkCuts = rop5PlayTalkCuts(rt)) {
    const backlogUp = rt.backlogExists();
    const smallUi = rop5PlayIsSmallUi(rt);
    const choiceQuestion = rt.choiceState?.question ?? null;
    const talkOverlay = rop5BuildPlayTalkOverlay({
      print: backlogUp ? null : rt.print,
      printWindow: backlogUp ? null : rt.printWindow,
      printForm: rt.printFormOf(),
      rawNames: backlogUp ? [] : rt.nameEntries(),
      choiceState: backlogUp ? null : rt.choiceState,
      choiceOpen: backlogUp ? false : rt.choiceOpen,
      choiceRows: rt.choiceState ? getRoP5ChoiceRows(rt.choiceState.mode) : null,
      choiceColorsOf: rt.choiceRowColorsOf,
      choiceTimer: rop5PlayChoiceTimer(rt),
      choiceQuestion,
      smallGoals: rt.smallGoalToasts ?? [],
      mainCharId: rop5PlayMainCharId(rt),
      markerCutIdx: talkCuts.markerCutIdx,
      voiceMarkCutIdx: talkCuts.voiceMarkCutIdx,
      autoMarkCutIdx: talkCuts.autoMarkCutIdx,
      talkBCutIdx: talkCuts.talkBCutIdx,
      skipCutIdx: talkCuts.skipCutIdx,
      autoMode: rt.autoMode === true,
      autoSprMotion: rt.autoMode === true ? rt.autoSprMotion : null,
      autoMarkDataIdx: rt.autoMode === true ? (rt.autoMarkDataIdx ?? rt.autoSprMotion ?? null) : null,
      smallUi,
      surface: rt.surface,
      tables: rt.tables,
      playFont: rt.slotFonts.slot0,
      printStyle: rt.ROP5_PLAY_PRINT_STYLE,
      measureBytes: rt.measureBytes,
      // [P5-UI-11] the held TalkS corner control reaches the chrome painter so
      // 자동/지난글/건너뛰기 show the pressed sprite + tint/ring while held.
      pressedTalkBtn: rt.talkPressTracker.pressed, hideTalkButtons: rt.talkButtonsHidden(), // [P5-G19]
      cutIdx: rop5PlayTalkBoxCutIdx(rt), tick: rop5PlayAnimTick(rt),
      pressedChoiceIdx: rt.choicePressedIdx ?? -1,
    });
    const overlay = rt.monoState?.active !== true || backlogUp
      ? talkOverlay
      : {
        ...talkOverlay,
        talkChrome: [...(talkOverlay.talkChrome ?? []), ...rop5PlayTalkNaChrome(rt, smallUi)],
      };
    return rop5PlayPatchTalkOverlay(overlay, talkCuts, choiceQuestion);
  }

function rop5PlaySceneCharsFades(rt) {
const slots = rt.session ? rt.session.vmCharSlots() : [];
const chars = rt.rop5ResolveTalkChars(rt.tables, slots, rt.talkCharAnims);
const fades = rt.session ? rt.session.vmFadeState() : { layer0: null, layer1: null };
const timerMode = rt.session?.vmInGameState?.()?.mode;
const timerState = rt.session && timerMode !== 3 && timerMode !== 4 ? rt.session.vmTimerState?.() ?? null : null;
    return { chars, fades, timerState };
  }

function rop5PlayFieldSceneOpts(rt, opts = {}) {
  const observeActive = opts.observeActive === true;
  const map = opts.map ?? rt.fieldMap;
  const fieldOpts = {
    clues: [],
    assets: rt.mount?.assets,
    cursor: opts.cursor ?? null,
    phase: rt.frames,
    objShow: (uid) => (typeof rt.objShowBit === 'function' ? rt.objShowBit(map, uid) : 1),
    tables: rt.tables,
    observeActive,
    tutorial: rt.tutorialIcon,
    tutorialIcon: rt.tutorialIcon,
  };
  if (observeActive) {
    const observeSprite = rop5PlayObserveSprite(rt);
    fieldOpts.observeSprite = observeSprite;
    fieldOpts.observeCutIdx = observeSprite.cutIdx ?? 0;
  }
  if (opts.cameraSpotlight) fieldOpts.cameraSpotlight = opts.cameraSpotlight;
  return fieldOpts;
}

function rop5PlayOffsetFieldView(view, shakeY) {
  if (!view || !Number.isFinite(shakeY) || shakeY === 0) return view;
  const camera = view.camera && typeof view.camera === 'object' ? view.camera : null;
  if (!camera) return view;
  return {
    ...view,
    camera: {
      ...camera,
      offsetY: (Number.isFinite(camera.offsetY) ? camera.offsetY : 0) + shakeY,
    },
  };
}

function rop5PlaySubFieldInset(view) {
  const { field, camera } = view;
  return Object.freeze({
    x: -(camera.offsetX ?? 0), y: -(camera.offsetY ?? 0),
    w: Math.min(field.width, camera.viewW), h: Math.min(field.height, camera.viewH),
  });
}

function rop5PlaySceneSubFieldPlan(rt, shakeY = 0) {
  if (!rt.subfield?.ready) return null;
  const subView = rop5PlayOffsetFieldView(rt.fieldView, shakeY);
  if (!subView) return null;
  const W = rt.surface?.width ?? 960;
  const H = rt.surface?.height ?? 640;
  const bridge = roP5FieldSceneView(subView, rop5PlayFieldSceneOpts(rt, {
    observeActive: rt.hudState?.observeActive === true && rt.fieldObservable !== false,
    cursor: rt.fieldCursor,
    map: rt.subfield.map,
  }));
  const inset = rop5PlaySubFieldInset(subView);
  const dimBox = Object.freeze({ x: 0, y: 0, w: W, h: H });
  const dim = Object.freeze({
    stage: 'slmBg',
    kind: 'rect',
    role: 'subfield-dim',
    color: 0xff000000,
    alpha: 0.5,
    box: dimBox,
    el: Object.freeze({ box: dimBox, color: 0xff000000, alpha: 0.5 }),
  });
  const pair = rop5PlayReadSet40Pair(rt, ROP5_PLAY_READ_SET40_PAIRS.subfieldBorder);
  rt.mount?.requestSet?.(pair.setNo);
  const border = Object.freeze({
    stage: 'slmBg',
    kind: 'sprite',
    role: 'subfield-border',
    x: inset.x + (inset.w >> 1),
    y: inset.y + (inset.h >> 1),
    setNo: pair.setNo,
    dataIdx: pair.dataIdx,
    cutIdx: 0,
    sprite: Object.freeze({ setNo: pair.setNo, dataIdx: pair.dataIdx, cutIdx: 0 }),
    rect: inset,
    box: inset,
    el: Object.freeze({ box: inset, color: 0xffffffff, alpha: 1 }),
  });
  return {
    dim,
    border,
    inset,
    view: bridge,
    slm: bridge.slm,
    field: bridge.field,
    elements: bridge.elements ?? bridge.field?.elements ?? [],
    fx: bridge.fx,
    ops: Object.freeze([border]),
  };
}

function rop5PlaySceneFieldBridge(rt, cluePaint, shakeY = 0) {
  const observeActive = rt.hudState?.observeActive === true && rt.fieldObservable !== false;
  const spotState = rop5PlayCameraSpotlightState(rt);
  const parent = rt.parentField;
  const fieldView = rop5PlayOffsetFieldView(parent ? parent.view : rt.fieldView, shakeY);
  const fieldBridge = fieldView
    ? roP5FieldSceneView(fieldView, rop5PlayFieldSceneOpts(rt, {
      map: parent ? parent.map : rt.fieldMap,
      cursor: parent ? null : rt.fieldCursor,
      cameraSpotlight: spotState,
      observeActive: !parent && observeActive,
    }))
    : { slm: false, field: null, fx: [] };
  const subFieldPlan = rop5PlaySceneSubFieldPlan(rt, shakeY);
  const clueFx = roP5ClueDrawFx(rt.tables, cluePaint, {
    logW: rt.surface.width, logH: rt.surface.height,
  });
  const keypadCutIdxOf = (setNo, dataIdx, elapsed) => {
    const d = rt.mount?.cutData(setNo, dataIdx);
    if (!d || !d.cuts?.length) return 0;
    let anim = freshRoP5Anim(dataIdx);
    for (let i = 0; i < elapsed; i++) anim = describeRoP5NextCut(d, anim).state;
    return anim.cutIdx;
  };
  const keypadFx = rt.keypadMachine
    ? roP5KeypadFx(
      roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height }),
      { tables: rt.tables, cutIdxOf: keypadCutIdxOf, width: rt.surface.width, height: rt.surface.height },
    )
    : [];
  return { fieldBridge, subFieldPlan, spotlight: spotState, clueFx, keypadFx };
}

function rop5PlayMinigameActive(rt) {
  return Boolean(
    rt.montage || rt.lockpickGame || rt.lockpick || rt.jigsow || rt.jigsaw
    || rt.scratchGame || rt.scratch || rt.keypadMachine || rt.keypad
    || rt.rollCtl || rt.roll || rt.dialMachine || rt.dial,
  );
}

function rop5PlayHudSuppressed(rt) {
  return Boolean(rt.invenOpen) || rt.invenDrawer?.open === true || rop5PlayMinigameActive(rt);
}

function rop5PlayUiOverlayOps(ops) {
  if (!Array.isArray(ops)) return [];
  return ops.map((op) => ({ ...op, stage: 'uiOverlay' }));
}

function rop5PlayOverlayOpsFrom(plan, pick = null) {
  try {
    const value = plan();
    return rop5PlayUiOverlayOps(pick ? pick(value) : value);
  } catch { return []; }
}

function rop5PlayJigsawSceneOp(op, W, H) {
  if (op.kind === 'jigsow-glow') return null;
  if (op.kind === 'jigsow-dim' || op.kind === 'jigsow-fade') {
    const color = op.kind === 'jigsow-dim' || op.color !== -1 ? 0xff000000 : 0xffffffff;
    return {
      stage: 'uiOverlay',
      kind: 'rect',
      role: op.kind,
      el: { box: { x: 0, y: 0, w: W, h: H }, color, alpha: op.alpha },
    };
  }
  if (op.kind === 'jigsow-piece') {
    return {
      stage: 'uiOverlay',
      kind: 'sprite',
      role: 'jigsow-piece',
      x: Math.round(op.x),
      y: Math.round(op.y),
      sprite: { setNo: op.image, dataIdx: op.id, cutIdx: 0, tick: 0 },
    };
  }
  return { ...op, stage: 'uiOverlay' };
}

function rop5PlayJigsawOverlayFx(rt, W, H) {
  const game = rt.jigsow ?? rt.jigsaw;
  if (!game || !Array.isArray(game.pieces) || !Array.isArray(game.order)) return [];
  let plan;
  try {
    plan = planRoP5Jigsow(game);
  } catch { /* expected: an incomplete jigsaw fixture plans no ops */ return []; }
  rt.jigsowScenePaint = true;
  const ops = [];
  for (const op of plan.ops ?? []) {
    const mapped = rop5PlayJigsawSceneOp(op, W, H);
    if (mapped) ops.push(mapped);
  }
  return ops;
}

function rop5PlayMinigameOverlayFx(rt, keypadFx) {
  const W = rt.surface?.width ?? 960;
  const H = rt.surface?.height ?? 640;
  const ops = [];
  if (rt.montage) ops.push(...rop5PlayOverlayOpsFrom(() => roP5MontagePaintOps(rt.montage, W, H)));
  if (rt.lockpickGame) ops.push(...rop5PlayOverlayOpsFrom(() => roP5LockPickPlan(rt.lockpickGame, W, H)));
  if (rt.scratchGame) {
    ops.push(...rop5PlayOverlayOpsFrom(
      () => roP5ScratchPlan(roP5ScratchSurface(rt.scratchGame), W, H),
      (result) => result.ops,
    ));
  }
  ops.push(...rop5PlayUiOverlayOps(keypadFx));
  if (rt.rollCtl) {
    ops.push(...rop5PlayOverlayOpsFrom(
      () => roP5RollPlan(roP5RollSurface(rt.rollCtl), W, H),
      (result) => result.ops,
    ));
  }
  if (rt.dialMachine) {
    ops.push(...rop5PlayOverlayOpsFrom(
      () => roP5DialPlan(roP5DialSurface(rt.dialMachine), W, H),
      (result) => result.ops,
    ));
  }
  rt.jigsowScenePaint = false;
  if (rt.jigsow ?? rt.jigsaw) ops.push(...rop5PlayJigsawOverlayFx(rt, W, H));
  return ops;
}

function rop5PlayApplyCutOps(ops, role, setNo, cutIdx) {
  if (!Array.isArray(ops) || !Number.isFinite(cutIdx)) return ops ?? [];
  return ops.map((op) => {
    if (!op?.sprite) return op;
    if (op.role !== role && op.sprite.setNo !== setNo) return op;
    return { ...op, sprite: { ...op.sprite, cutIdx } };
  });
}

function rop5PlayBridgeOp(stage, role, bridge, method, payload, opts = undefined) {
  return opts === undefined
    ? { stage, kind: 'cfl-ui-overlay', role, bridge, method, payload }
    : { stage, kind: 'cfl-ui-overlay', role, bridge, method, payload, opts };
}

function rop5PlaySyncStaffBridge(rt, staff) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncStaffRoll !== 'function') return { bridged: false, op: null };
  if (!staff || staff.active === false) {
    bridge.syncStaffRoll({ active: false });
    return { bridged: false, op: null };
  }
  const rows = Array.isArray(staff.rows)
    ? staff.rows.map((r) => ({
      bytes: staff.texts?.get?.(r.row) ?? new Uint8Array(0),
      y: r.y,
      h: r.h,
    }))
    : [];
  const payload = {
    active: true,
    rows,
    scrollY: 0,
    fastForward: (staff.speed ?? 0) > 5,
    touchSkip: staff.skipShown === true,
    skipPressed: staff.skipPressed === true,
    tables: rt.tables ?? null,
  };
  if (!bridge.syncStaffRoll(payload)) return { bridged: false, op: null };
  return { bridged: true, op: rop5PlayBridgeOp('staff', 'staff-cfl-ui', bridge, 'paintStaffRoll', payload) };
}

function rop5PlaySyncQteBridge(rt) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncQte !== 'function') return { bridged: false, op: null };
  const engine = rt.qteEngine;
  if (!engine || engine.state === -1 || engine.state === undefined || engine.state === null) {
    bridge.syncQte({ active: false });
    return { bridged: false, op: null };
  }
  const payload = { active: true, qteEngine: engine };
  if (!bridge.syncQte(payload)) return { bridged: false, op: null };
  return { bridged: true, op: rop5PlayBridgeOp('qte', 'qte-cfl-ui', bridge, 'paintQte', payload) };
}

function rop5PlaySyncHudBridge(rt, qteBridged) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncHud !== 'function') return { bridged: false, op: null };
  if (qteBridged || rop5PlayHudSuppressed(rt)) {
    bridge.syncHud({ active: false });
    return { bridged: false, op: null };
  }
  const payload = typeof rt.hudBridgeState === 'function' ? rt.hudBridgeState() : rop5PlayHudBridgeState(rt);
  if (!payload || !bridge.syncHud(payload)) {
    bridge.syncHud({ active: false });
    return { bridged: false, op: null };
  }
  return { bridged: true, op: rop5PlayBridgeOp('uiOverlay', 'hud-cfl-ui', bridge, 'paintHud', payload) };
}

function rop5PlayChoiceTimerMs(choiceTimer) {
  if (!choiceTimer || choiceTimer.active === false) return null;
  const raw = choiceTimer.remainingMs ?? choiceTimer.ms;
  return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : null;
}

function rop5PlaySyncSelectBridge(rt, backlogUp, choiceTimer) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncSelect !== 'function') return { bridged: false, op: null };
  if (backlogUp || !rt.choiceOpen || !rt.choiceState) {
    bridge.syncSelect({ active: false });
    return { bridged: false, op: null };
  }
  const kind = rt.choiceState.kind;
  const choices = (rt.choiceState.answers ?? []).map((ans, idx) => ({
    text: typeof ans === 'string' ? ans : String(ans?.text ?? ''),
    visible: typeof rt.rop5ChoiceRowVisible === 'function' ? Boolean(rt.rop5ChoiceRowVisible(rt.choiceState, idx)) : true,
    firstAns: Number.isInteger(kind) && typeof rt.gameSwitch?.getSwitchSelectBef === 'function'
      ? rt.gameSwitch.getSwitchSelectBef(kind, idx) === 1
      : false,
  }));
  const timerMs = rop5PlayChoiceTimerMs(choiceTimer);
  const payload = {
    active: true,
    formId: rt.choiceState.mode === 1 || choices.length >= 3 ? 19 : 18,
    mode: rt.choiceState.mode,
    choices,
    question: rt.choiceState.question ?? '',
    pressedIndex: Number.isInteger(rt.choicePressedIdx) && rt.choicePressedIdx >= 0 ? rt.choicePressedIdx : null,
    talkBox: rt.printFormOf() === 'B' ? 'B' : 'S',
    timerActive: timerMs !== null,
    ...(timerMs !== null ? { timerMs } : {}),
    ...(Number.isFinite(rt.hostProfile?.data?.intuition) ? { intuitionCount: rt.hostProfile.data.intuition } : {}),
  };
  if (!bridge.syncSelect(payload)) return { bridged: false, op: null };
  return { bridged: true, op: rop5PlayBridgeOp('uiOverlay', 'choice-cfl-ui', bridge, 'paintSelect', payload) };
}

function rop5PlayTalkPrintPayload(rt, smallUi, mono, hasMono) {
  const printForm = rt.printFormOf();
  const names = typeof rt.nameEntries === 'function' ? rt.nameEntries() : [];
  const speakerEntry = names?.[0] ?? null;
  const speaker = speakerEntry?.bytes instanceof Uint8Array ? ROP5_PLAY_DECODER.decode(speakerEntry.bytes) : null;
  const voiceMark = typeof rt.voiceMarkState === 'function' ? rt.voiceMarkState() : rop5PlayVoiceMarkState(rt);
  const monoAttached = hasMono && printForm === 'NA';
  return {
    monoAttached,
    payload: {
      active: true,
      printForm,
      text: rt.print.displayText ?? rt.print.text,
      bytes: rt.print.bytes,
      tw: rt.print.tw,
      typingEnd: isRoP5TypingEnd(rt.print.tw),
      align: rt.print.align,
      maxLines: rt.print.maxLines,
      speaker,
      speakerId: Number.isInteger(rt.print.speaker) ? rt.print.speaker : -1,
      side: speakerEntry?.side ?? 'L',
      mainCharId: rop5PlayMainCharId(rt),
      auto: rt.autoMode === true,
      pressed: rt.talkPressTracker?.pressed ?? null,
      hideButtons: typeof rt.talkButtonsHidden === 'function' ? rt.talkButtonsHidden() : false,
      showAutoMark: rt.autoMode === true && rt.autoSprMotion !== 3,
      showVoiceMark: Number.isInteger(rt.print.voice) && rt.print.voice >= 0,
      voicePlaying: voiceMark.playing === true,
      voicePressed: voiceMark.pressed === true,
      smallUi,
      ...(monoAttached ? { mono } : {}),
    },
  };
}

function rop5PlaySyncTalkBridge(rt, backlogUp, smallUi, mono, suppressForSelect) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncTalk !== 'function') {
    return { bridged: false, suppressLegacy: false, monoBridged: false, op: null };
  }
  const hasPrint = !backlogUp && !suppressForSelect && Boolean(rt.print && rt.printWindow);
  const hasMono = !backlogUp && rt.monoState?.active === true;
  if (!hasPrint && !hasMono) {
    bridge.syncTalk({ active: false });
    return { bridged: false, suppressLegacy: suppressForSelect, monoBridged: false, op: null };
  }
  if (hasPrint) {
    const { payload, monoAttached } = rop5PlayTalkPrintPayload(rt, smallUi, mono, hasMono);
    if (!bridge.syncTalk(payload)) return { bridged: false, suppressLegacy: false, monoBridged: false, op: null };
    return {
      bridged: true,
      suppressLegacy: true,
      monoBridged: monoAttached,
      op: rop5PlayBridgeOp('uiOverlay', 'talk-cfl-ui', bridge, 'paintTalk', payload),
    };
  }
  const monoPayload = {
    active: true,
    formId: 7,
    printForm: 'NA',
    mono,
    showSkip: true,
    pressed: rt.talkPressTracker?.pressed ?? null,
    showAutoMark: rt.autoMode === true && rt.autoSprMotion !== 3,
    smallUi,
  };
  if (!bridge.syncTalk(monoPayload)) return { bridged: false, suppressLegacy: false, monoBridged: false, op: null };
  return {
    bridged: true,
    suppressLegacy: true,
    monoBridged: true,
    op: rop5PlayBridgeOp('uiOverlay', 'talk-cfl-ui', bridge, 'paintTalk', monoPayload),
  };
}

function rop5PlaySyncMapNameBridge(rt) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncMapName !== 'function') return { bridged: false, op: null };
  const banner = rt.mapNameState;
  if (!banner || banner.active === false) {
    bridge.syncMapName({ active: false });
    return { bridged: false, op: null };
  }
  const payload = { ...banner, active: true };
  if (!bridge.syncMapName({ active: true, banner: payload })) return { bridged: false, op: null };
  return { bridged: true, op: rop5PlayBridgeOp('uiOverlay', 'mapname-cfl-ui', bridge, 'paintMapName', payload) };
}

function rop5PlayActiveMinigamePayload(rt) {
  if (rt.lockpickGame) return { active: true, formId: 36, state: rt.lockpickGame };
  const jigsaw = rt.jigsow ?? rt.jigsaw;
  if (jigsaw) return { active: true, formId: 37, state: jigsaw };
  if (rt.scratchGame) return { active: true, formId: 38, state: roP5ScratchSurface(rt.scratchGame) };
  if (rt.montage) return { active: true, formId: 39, state: rt.montage };
  if (rt.keypadMachine) {
    return {
      active: true,
      formId: 40,
      state: roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height }),
    };
  }
  if (rt.rollCtl) return { active: true, formId: 41, state: roP5RollSurface(rt.rollCtl) };
  if (rt.dialMachine) return { active: true, formId: 42, state: roP5DialSurface(rt.dialMachine) };
  return null;
}

function rop5PlaySyncMinigameBridge(rt) {
  const bridge = rt.cflUiBridge;
  if (typeof bridge?.syncMinigame !== 'function') {
    rt.jigsowBridged = false;
    return { bridged: false, op: null };
  }
  const payload = rop5PlayActiveMinigamePayload(rt);
  if (!payload || !bridge.syncMinigame(payload)) {
    rt.jigsowBridged = false;
    bridge.syncMinigame({ active: false });
    return { bridged: false, op: null };
  }
  rt.jigsowBridged = payload.formId === 37;
  return { bridged: true, op: rop5PlayBridgeOp('uiOverlay', 'minigame-cfl-ui', bridge, 'paintMinigame', payload) };
}

function rop5PlaySyncAllBridges(rt, ctx) {
  const staff = rop5PlaySyncStaffBridge(rt, ctx.renderPaint?.staff);
  const qte = rop5PlaySyncQteBridge(rt);
  const hud = rop5PlaySyncHudBridge(rt, qte.bridged);
  const minigame = rop5PlaySyncMinigameBridge(rt);
  const select = rop5PlaySyncSelectBridge(rt, ctx.backlogUp, ctx.choiceTimer);
  const suppressTalk = select.bridged && Boolean(rt.choiceState?.question);
  const talk = rop5PlaySyncTalkBridge(rt, ctx.backlogUp, ctx.smallUi, ctx.mono, suppressTalk);
  const mapName = rop5PlaySyncMapNameBridge(rt);
  return { staff, qte, hud, minigame, talk, select, mapName };
}

function rop5PlayFilterLegacyTalkChrome(chromeOps, suppressTalk, selectBridged) {
  if (!Array.isArray(chromeOps) || chromeOps.length === 0) return [];
  if (!suppressTalk && !selectBridged) return chromeOps;
  if (suppressTalk && selectBridged) return [];
  return chromeOps.filter((op) => {
    const role = typeof op?.role === 'string' ? op.role : '';
    const isChoice = role.startsWith('choice-') || role === 'select-timer';
    return selectBridged ? !isChoice : isChoice;
  });
}

function rop5PlaySceneMarkOps(rt, suppressTalk, overlayAutoMark, voiceMarkCutIdx) {
  if (suppressTalk) return [];
  const autoOps = (typeof rt.autoMarkFx === 'function' ? rt.autoMarkFx() : [])
    .map((op) => (overlayAutoMark === true && op?.role === 'auto-mark' ? { ...op, external: true } : op));
  const voiceOps = typeof rt.voiceMarkFx === 'function'
    ? rop5PlayApplyCutOps(rt.voiceMarkFx(), 'voice-mark', 5, voiceMarkCutIdx)
    : [];
  return [...autoOps, ...voiceOps];
}

function rop5PlaySceneOverlayBridgeOps(rt, b, p) {
  const hudOps = b.hud.bridged
    ? [b.hud.op]
    : (rop5PlayHudSuppressed(rt) || typeof rt.hudFx !== 'function' ? [] : rt.hudFx());
  const qteStageOps = b.qte.bridged ? [b.qte.op] : p.qteOps;
  const mgOps = b.minigame.bridged ? [b.minigame.op] : rop5PlayMinigameOverlayFx(rt, p.keypadFx);
  const tail = [b.talk.op, b.select.op, b.mapName.op].filter(Boolean);
  return { qteStageOps, hudOps, mgOps, tail };
}

function rop5PlaySceneFx(rt, p) {
  const cuts = p.talkCuts ?? {};
  const b = p.bridges;
  const markOps = rop5PlaySceneMarkOps(rt, b.talk.suppressLegacy, p.overlayAutoMark, cuts.voiceMarkCutIdx);
  const { qteStageOps, hudOps, mgOps, tail } = rop5PlaySceneOverlayBridgeOps(rt, b, p);
  return [
    ...p.renderPaint.dead,
    ...p.renderPaint.fight,
    ...(b.staff.op ? [b.staff.op] : []),
    ...p.inquiryAlphaFx,
    ...rt.rop5EffViewSprites(rt.effState),
    ...p.clueFx,
    ...p.fieldBridge.fx,
    ...(p.subFieldPlan ? [...p.subFieldPlan.ops, ...p.subFieldPlan.fx] : []),
    ...qteStageOps,
    ...markOps,
    ...hudOps,
    ...mgOps,
    ...tail,
    ...rt.rop5ChapterClearFx(rt.chapterClearDirection, rt.surface),
  ];
}

function rop5PlaySceneBacklogUp(rt) {
  if (typeof rt.backlogExists === 'function' && rt.backlogExists() === true) return true;
  if (rt.backlogExists === true) return true;
  return Boolean(rt.backlog);
}

function rop5PlayScenePrintBox(rt) {
  if (rop5PlaySceneBacklogUp(rt)) return null;
  if (rt.printBox) return { ...rt.printBox };
  if (rt.printWindow) return { show: true, form: rt.printFormOf(), pending: true, ticks: 0 };
  return null;
}

function rop5PlaySceneGoalPublish(rt) {
  return {
    printbox: rop5PlayScenePrintBox(rt),
    bigoal: rt.goalBanner?.kind === 'big' ? { ...rt.goalBanner } : null,
    goal: rt.goalBanner && rt.goalBanner.kind !== 'big' ? { ...rt.goalBanner } : null,
  };
}

function rop5PlaySceneTimeup(rt) {
  if (!rt.session?.waits?.().includes('timeup')) return null;
  const v = rt.router?.vmViewOf?.('timeup');
  if (!v || v.closed) return null;
  const plan = roP5TimeUpPlan(v, rt.router.rowsOf('timeup') ?? []);
  if (!plan.shown) return null;
  return { ...plan, font: { ...rt.slotFonts.slot0, measure: rt.measureBytes } };
}

function rop5PlaySceneFlashlight(rt, runner) {
  if (!runner.flashlight?.instance) return null;
  return rt.flashMove ? { ...runner.flashlight, cx: rt.flashMove.cx, cy: rt.flashMove.cy } : runner.flashlight;
}

function rop5PlaySceneFightPaint(rt, runner) {
  const iv = rop5PlayInquiryViewOf(rt);
  const sv = rop5PlaySubsViewOf(rt);
  return {
    fight: rop5PlayFightDrawState(rt, runner, iv, sv),
    inquiryAlphaState: rop5PlayInquiryAlphaState(rt, iv, sv),
    inquiryAlphaFx: rop5PlayInquiryAlphaFx(rt, iv, sv),
  };
}

function rop5PlaySceneObserve(rt) {
  if (rt.hudState?.observeActive !== true || rt.fieldObservable === false) {
    return { active: false, sprite: null, cutIdx: 0 };
  }
  const sprite = rop5PlayObserveSprite(rt);
  return { active: true, sprite, cutIdx: sprite.cutIdx ?? 0 };
}

function rop5PlayFightShakeY(fight) {
  if (!fight?.gate) return 0;
  return ROP5_FIGHT_SHAKE_Y[fight.countdown] ?? 0;
}

function rop5PlaySceneSlm(fieldBridge, subFieldPlan) {
  return fieldBridge.slm || Boolean(subFieldPlan?.slm);
}

function rop5PlayPrefetchVisibleWorldMap(rt) {
  if (rt.worldMapParkPrefetched === true || typeof rt.prefetchWorldMap !== 'function') return;
  const view = rt.router?.vmViewOf?.('worldmap') ?? null;
  if (!view && !rt.worldMapPark) return;
  rt.prefetchWorldMap(view);
  rt.worldMapParkPrefetched = true;
}

function rop5PlayActiveModel(model) {
  return model && !model.torn && model.active ? model : null;
}

function rop5PlaySceneInvenPublish(invenDrawer) {
  if (!invenDrawer) return null;
  return {
    open: true,
    count: invenDrawer.count,
    selected: invenDrawer.selected,
    curSelSlot: invenDrawer.curSelSlot ?? null,
  };
}

function rop5PlaySceneTalkPublish(rt, bridges, talkOverlay, legacyChrome) {
  const suppressTalk = bridges.talk.suppressLegacy;
  return {
    print: suppressTalk ? null : talkOverlay.print,
    names: suppressTalk ? [] : talkOverlay.names,
    talkChrome: legacyChrome,
    choice: bridges.select.bridged ? null : talkOverlay.choice,
    timeup: rop5PlaySceneTimeup(rt),
    marker: suppressTalk ? null : talkOverlay.marker,
  };
}

export function rop5PlaySceneView(rt, timerPaint = null, qteOps = rt.lastQteOps, cluePaint = rt.lastCluePaint, renderPaint = rt.lastRenderPaint) {
    const runner = rt.session ? rt.session.vmRunnerState() : { fight: null, dead: null, qte: null, roll: null, inqDamage: null };
    const liveRunner = rop5PlaySceneLiveRunner(rt, runner);
    const fightPaint = rop5PlaySceneFightPaint(rt, runner);
    const shakeY = rop5PlayFightShakeY(fightPaint.fight);
    const talkCuts = rop5PlayTalkCuts(rt);
    const observe = rop5PlaySceneObserve(rt);
    const backlogUp = rop5PlaySceneBacklogUp(rt);
    const smallUi = rop5PlayIsSmallUi(rt);
    const choiceTimer = rop5PlayChoiceTimer(rt);
    const choiceQuestion = rt.choiceState?.question ?? null;
    const mono = rop5PlaySceneMono(rt);
    const bridges = rop5PlaySyncAllBridges(rt, { backlogUp, smallUi, mono, choiceTimer, renderPaint });
    const needLegacyTalk = !bridges.talk.suppressLegacy || !bridges.select.bridged;
    const talkOverlay = needLegacyTalk
      ? rop5PlaySceneTalkOverlay(rt, talkCuts)
      : { print: null, names: [], talkChrome: [], choice: null, marker: null };
    const { chars, fades, timerState } = rop5PlaySceneCharsFades(rt);
    const { fieldBridge, subFieldPlan, spotlight, clueFx, keypadFx } = rop5PlaySceneFieldBridge(rt, cluePaint, shakeY);
    rop5PlayPrefetchVisibleWorldMap(rt);
    const legacyChrome = rop5PlayFilterLegacyTalkChrome(
      talkOverlay.talkChrome,
      bridges.talk.suppressLegacy,
      bridges.select.bridged,
    );
    const timer = timerState ? { main: timerPaint ?? timerState.main, art: roP5TimerArt(rt.tables), tick: rt.frames } : null;
    return {
      viewW: rt.surface.width,
      viewH: rt.surface.height,
      patchPolicy: rt.playPatchPolicy,
      state1: rt.world !== 'mainmenu' && (rt.phase === 'scene' || rt.phase === 'done'),
      slm: rop5PlaySceneSlm(fieldBridge, subFieldPlan),
      fight: fightPaint.fight.gate,
      shakeY,
      fieldShakeY: shakeY,
      clear: { color: rop5PlayClearColor(rt) },
      field: fieldBridge.field,
      subField: subFieldPlan,
      chars,
      fade0: fades.layer0,
      fade1: fades.layer1,
      timer,
      cutin: rop5PlayActiveModel(rt.cutin),
      closeup: rop5PlayActiveModel(rt.closeup),
      staff: renderPaint.staff,
      flashlight: rop5PlaySceneFlashlight(rt, runner),
      cameraSpotlight: spotlight,
      spotlight,
      observeActive: observe.active,
      observeSprite: observe.sprite,
      observeCutIdx: observe.cutIdx,
      ...talkCuts,
      choiceTimer,
      choiceQuestion,
      smallGoals: rt.smallGoalToasts ?? [],
      mainCharId: rop5PlayMainCharId(rt),
      tutorial: rt.tutorialIcon ?? null,
      tutorialIcon: rt.tutorialIcon ?? null,
      inquiryAlpha: fightPaint.inquiryAlphaState,
      fx: rop5PlaySceneFx(rt, {
        renderPaint, clueFx, fieldBridge, subFieldPlan,
        inquiryAlphaFx: fightPaint.inquiryAlphaFx, keypadFx, qteOps, talkCuts, bridges,
        overlayAutoMark: legacyChrome.some((op) => op?.role === 'auto-mark'),
      }),
      chapterClearExternal: true,
      mono,
      monoBridged: bridges.talk.monoBridged,
      mapName: rt.mapNameState,
      mapNameBridged: bridges.mapName.bridged,
      bgeffect: rt.bgEffect,
      tick: rt.frames ?? 0,
      smallGoal: rop5PlaySceneSmallGoal(rt),
      ...rop5PlaySceneGoalPublish(rt),
      camera: rt.cameraState,
      inven: rop5PlaySceneInvenPublish(rt.invenDrawer),
      tables: rt.tables,
      screenfx: rt.screenFx,
      ...rop5PlaySceneTalkPublish(rt, bridges, talkOverlay, legacyChrome),
      pressedTalkBtn: rt.talkPressTracker.pressed,
      autoMode: rt.autoMode,
      runner: liveRunner,
      clue: cluePaint,
    };
  }

function rop5PlayOffscreenSource() {
  if (typeof globalThis.OffscreenCanvas === 'function') return globalThis.OffscreenCanvas;
  const doc = globalThis.document;
  if (doc && typeof doc.createElement === 'function') return doc;
  return null;
}

function rop5PlayAcquireJigsowOffscreen(rt, width, height) {
  const source = rop5PlayOffscreenSource();
  if (!source) return null;
  const pool = rt._jigsowGlowOff;
  if (pool && pool.source === source && pool.off && pool.ctx) {
    if (pool.width !== width) { pool.off.width = width; pool.width = width; }
    if (pool.height !== height) { pool.off.height = height; pool.height = height; }
    if (typeof pool.ctx.setTransform === 'function') pool.ctx.setTransform(1, 0, 0, 1, 0, 0);
    pool.ctx.globalAlpha = 1;
    pool.ctx.globalCompositeOperation = 'source-over';
    if (typeof pool.ctx.clearRect === 'function') pool.ctx.clearRect(0, 0, width, height);
    return { off: pool.off, ctx: pool.ctx };
  }
  const off = rop5PlayCreateOffscreen(width, height);
  let offCtx = null;
  try {
    offCtx = off?.getContext?.('2d') ?? null;
  } catch { /* expected: offscreen context unavailable */ }
  if (!off || !offCtx || typeof offCtx.fillRect !== 'function') {
    rt._jigsowGlowOff = null;
    return null;
  }
  rt._jigsowGlowOff = { off, ctx: offCtx, width, height, source };
  return { off, ctx: offCtx };
}

function rop5PlayCreateOffscreen(width, height) {
  try {
    const Ctor = globalThis.OffscreenCanvas;
    if (typeof Ctor === 'function') return new Ctor(width, height);
    const doc = globalThis.document;
    if (doc && typeof doc.createElement === 'function') {
      const canvas = doc.createElement('canvas');
      if (canvas) {
        canvas.width = width;
        canvas.height = height;
        return canvas;
      }
    }
  } catch { /* expected: an offscreen-less host falls back to the additive pass */ }
  return null;
}

function rop5PlayPaintJigsowGlow(rt, op, framePlan, assets) {
  const W = rt.surface?.width ?? 960;
  const H = rt.surface?.height ?? 640;
  const acquired = rop5PlayAcquireJigsowOffscreen(rt, W, H);
  if (!acquired) {
    rt.ctx2d.save();
    try {
      if ('globalCompositeOperation' in rt.ctx2d) rt.ctx2d.globalCompositeOperation = 'lighter';
      rt.ctx2d.globalAlpha = op.alpha;
      return paintRoP5Frame(rt.ctx2d, framePlan, { image: (i) => assets.spriteImage?.(op.image, i) });
    } finally {
      rt.ctx2d.restore();
    }
  }
  const off = acquired.off;
  const offCtx = acquired.ctx;
  const count = paintRoP5Frame(offCtx, framePlan, { image: (i) => assets.spriteImage?.(op.image, i) });
  offCtx.globalCompositeOperation = 'source-atop';
  offCtx.fillStyle = '#ffffff';
  offCtx.fillRect(0, 0, W, H);
  rt.ctx2d.save();
  try {
    if ('globalCompositeOperation' in rt.ctx2d) rt.ctx2d.globalCompositeOperation = 'source-over';
    rt.ctx2d.globalAlpha = op.alpha;
    rt.ctx2d.drawImage(off, 0, 0);
  } finally {
    rt.ctx2d.restore();
  }
  return count;
}

export function rop5PlayPaintJigsowPieceOp(rt, op, assets) {
    // data record = piece id, cut 0, at the piece's board position.
    const parsed = assets.spriteSet(op.image);
    if (!parsed || parsed === rt.ART_NONE) return 0;
    const data = parsed.spriteDatas?.[op.id] ?? parsed.datas?.[op.id];
    if (!data?.cuts?.[0]) return 0;
    const cutPlan = describeRoP5Cut(parsed, { x: op.x, y: op.y }, data.cuts[0], {
      set: op.image,
      dataUnknown1: data.unknown1,
    });
    if (!cutPlan || cutPlan.frameIdx < 0) return 0;
    const images = new Map();
    for (const part of parsed.frames[cutPlan.frameIdx]?.parts ?? []) {
      if (!images.has(part.image)) {
        images.set(part.image, assets.imageSize?.(op.image, part.image) ?? { w: 0, h: 0 });
      }
    }
    const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx', set: op.image, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit,
      images, pt: cutPlan.origin,
    });
    if (!framePlan) return 0;
    if (op.kind === 'jigsow-glow') return rop5PlayPaintJigsowGlow(rt, op, framePlan, assets);
    rt.ctx2d.save();
    try {
      return paintRoP5Frame(rt.ctx2d, framePlan, { image: (i) => assets.spriteImage?.(op.image, i) });
    } finally {
      rt.ctx2d.restore();
    }
  }

export function rop5PlayPaintJigsowOverlay(rt, assets) {
    // [P5-C31] paint the mounted Jigsaw over the scene when not bridged via
    // Form 37 `cfl-ui` (an unloaded set silent-skips like the engine).
    if (rt.jigsowBridged === true) {
      if (rt._jigsowGlowOff) rt._jigsowGlowOff = null;
      return 0;
    }
    if (!rt.ctx2d || !rt.jigsow || !rt.session?.waits?.().includes('minigame-jigsow')) {
      if (rt._jigsowGlowOff) rt._jigsowGlowOff = null;
      return 0;
    }
    let added = 0;
    const jp = planRoP5Jigsow(rt.jigsow);
    const scenePaint = rt.jigsowScenePaint === true;
    for (const op of jp.ops) {
      if (op.kind === 'jigsow-glow') {
        if (rt.mount) added += rt.paintJigsowPieceOp(op, assets);
      } else if (scenePaint) {
        continue;
      } else if (op.kind === 'jigsow-fade' || op.kind === 'jigsow-dim') {
        rt.ctx2d.save();
        rt.ctx2d.globalAlpha = op.alpha;
        rt.ctx2d.fillStyle = op.kind === 'jigsow-dim' || op.color !== -1 ? '#000000' : '#ffffff';
        rt.ctx2d.fillRect(0, 0, rt.surface.width, rt.surface.height);
        rt.ctx2d.restore();
      } else if (op.kind === 'sprite') {
        paintRoP5Scene(rt.ctx2d, { ops: [op], viewW: rt.surface.width, viewH: rt.surface.height }, assets);
      } else if (rt.mount) {
        added += rt.paintJigsowPieceOp(op, assets);
      }
    }
    return added;
  }

export function rop5PlayCollectSceneDrawState(rt, repaint) {
    if (repaint) {
      return {
        timerPaint: rt.session ? rt.session.vmTimerState().main : null,
        cluePaint: rt.lastCluePaint,
        qteOps: rt.lastQteOps,
        renderPaint: rt.lastRenderPaint,
      };
    }
    let timerPaint = null;
    let cluePaint = null;
    let qteOps = [];
    let renderPaint = { dead: [], fight: [], staff: null };
    if (!rt.mapLoad && rt.session && (rt.phase === 'scene' || rt.phase === 'done')) {
      // [p5-S14] P5-C70/C71: cGameInGameEvent::Render @0x1498d8 (state Draw @0x151664, before
      // DrawClue): its dead / fight / staff stages paint AND advance once per drawn frame.
      if (rt.world !== 'mainmenu') renderPaint = rt.renderStageDraw();
      // [p5-S04] P5-C05: DrawClue @0x151682 precedes DrawTimer @0x1516c6.
      cluePaint = rt.session.drawClue();
      // [p5-S13] P5-C50: GameQuickTimeEvent::Draw @0x15168a sits between
      // DrawClue and DrawTimer (whose expiry may ExitQTE @0x1515be). It emits
      // this frame's ops and applies the draw-side counters exactly once.
      qteOps = roP5QteDraw(rt.qteEngine, {
        view: { w: rt.surface.width, h: rt.surface.height },
        cutData: (setNo, dataIdx) => (rt.mount ? rt.mount.cutData(setNo, dataIdx) : null),
      });
      timerPaint = rt.session.drawTimers(); // paint is issued before expiry/checkpoint callbacks
      for (const e of rt.session.takeEvents()) rt.applyEvent(e);
      const state = rt.session.state();
      if (state.block !== null) rt.lastBlock = state.block;
      if (state.gmFired && rt.phase === 'done') rt.phase = 'scene';
    }
    if (rt.session && rt.choiceOpen && rt.choiceState
      && !rt.inGameMenuUp() && !rt.backlogExists() && !rt.popupPark && !rt.printPark) {
      rt.session.choiceTimerPause?.(false, rt.now());
    }
    rt.lastCluePaint = cluePaint; // null when the Draw stage is skipped
    rt.lastQteOps = qteOps;
    rt.lastRenderPaint = renderPaint;
    return { timerPaint, cluePaint, qteOps, renderPaint };
  }

export function rop5PlaySceneRenderAssets(rt) {
    // [p5-HE] HB-H1: the painters resolve art through the mounted cache. When
    // an `art` adapter is mounted, `mount.assets` carries imageAt (the raw
    // IMAGE path DrawImg @0x18161d — the cut-in CHARACTER art, the close-up
    // SET_22 art, a field `image` element and the clue blits all resolve here;
    // the OLD line was `imageAt: () => null`, so they drew NOTHING yet still
    // counted as painted), plus spriteSet/spriteImage/imageSize (an unloaded or
    // refused set reads EMPTY → paintSpriteOp silent-skips @0x192aac, never a
    // throw). Without a mount there is no cache, so every lookup is the empty
    // stand-in (the byte-identical pre-HB dialogue behaviour).
    const slotFonts = rt.slotFonts ?? {};
    const slot1 = slotFonts.slot1 ?? null;
    const staffMeasure = slot1?.measure ?? rt.staffMeasure;
    const assets = rt.mount
      ? { measure: rt.measureBytes, ...rt.mount.assets }
      : {
        measure: rt.measureBytes,
        imageAt: () => null,
        spriteSet: () => rt.ART_NONE,
        spriteImage: () => null,
        imageSize: () => null,
      };
    assets.font = { ...(slot1 ?? {}), measure: rt.staffMeasure };
    assets.staffFont = slot1;
    assets.staffMeasure = staffMeasure;
    assets.slotFonts = slotFonts;
    return assets;
  }

function rop5PlayPublishedMonoState(view) {
  return view?.mono
    ? {
      text: view.mono.text,
      text2: view.mono.text2 ?? null,
      mode: view.mono.mode,
      alphaPct: view.mono.alphaPct,
      charCount: view.mono.charCount ?? null,
      slots: view.mono.slots ?? null,
      ticks: view.mono.ticks,
      totalTicks: view.mono.totalTicks,
    }
    : null;
}

function rop5PlayPublishedStaffState(rt) {
  return {
    fightSpr: rt.fightSpr.map((s) => (s ? { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx } : null)), // [p5-S14] P5-C70 F-05
    // [p5-S14] P5-C71: the staff roll after this frame's draw (null once InitStaff ran).
    staff: rt.staff && rt.staff.active
      ? {
        speed: rt.staff.speed,
        next: rt.staff.next,
        count: rt.staff.count,
        rows: rt.staff.rows.length,
        head: rt.staff.rows[0] ? { row: rt.staff.rows[0].row, y: rt.staff.rows[0].y, h: rt.staff.rows[0].h } : null,
      }
      : null,
    // P5-UI-14: the TouchSkip panel state is published separately so the
    // byte-pinned staff snapshot above keeps its exact native shape.
    staffSkip: rt.staff && rt.staff.active
      ? { shown: rt.staff.skipShown === true, pressed: rt.staff.skipPressed === true }
      : null,
    // [p5-S14] P5-C70: the live dead screen after this frame's draw (null once InitDeadScreen ran).
    deadScreen: rt.deadScreen && rt.deadScreen.drawFlag
      ? {
        state: rt.deadScreen.state,
        procFlag: rt.deadScreen.procFlag,
        tick: rt.deadScreen.tick,
        align: { ...rt.deadScreen.align },
        slots: rt.deadScreen.slots.map((s) => (s ? { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx } : null)),
      }
      : null,
  };
}

export function rop5PlayBuildPublishedVisualState(rt, view) {
    return Object.assign({}, {
      // [p5-CA] surfaces that now reach the screen (proven in the frame): the
      // live fade layers, the character count drawn, the mounted cut-in /
      // close-up, the flashlight instance, and the F-BD5 withheld-paint notes.
      fade0: view ? view.fade0 : null,
      fade1: view ? view.fade1 : null,
      charsOn: view ? view.chars.filter(Boolean).length : 0,
      cutin: view ? view.cutin : null,
      closeup: view ? view.closeup : null,
      // P5-UI-09: mono / printbox / bgeffect / bigoal / goal / camera now
      // publish real visual state instead of dissolving into a blank frame.
      printbox: view ? view.printbox : rop5PlayScenePrintBox(rt),
      mono: rop5PlayPublishedMonoState(view),
      bgeffect: view ? view.bgeffect : rt.bgEffect,
      bigoal: view ? view.bigoal : (rt.goalBanner?.kind === 'big' ? { ...rt.goalBanner } : null),
      goal: view ? view.goal : (rt.goalBanner && rt.goalBanner.kind !== 'big' ? { ...rt.goalBanner } : null),
      smallGoal: view ? view.smallGoal : rop5PlaySceneSmallGoal(rt),
      inquiryAlpha: view ? view.inquiryAlpha
        : rop5PlayInquiryAlphaState(rt, rop5PlayInquiryViewOf(rt), rop5PlaySubsViewOf(rt)),
      camera: view ? view.camera : rt.cameraState,
      inven: rt.invenDrawer
        ? { open: true, count: rt.invenDrawer.count, selected: rt.invenDrawer.selected, curSelSlot: rt.invenDrawer.curSelSlot ?? null }
        : null,
    }, rop5PlayPublishedStaffState(rt), {
      flashlight: view ? view.flashlight : null,
      chapterClearDirection: rt.chapterClearDirection ? { ...rt.chapterClearDirection } : null,
      screens: rt.router ? rt.router.stackOf().map((f) => f.screen) : [],
    });
  }

export function rop5PlayBuildPublishedFrame(rt, view, plan, painted, verdicts) {
    return {
      phase: rt.phase,
      pump: rt.pump,
      block: rt.lastBlock,
      waits: rt.session ? rt.session.waits() : [],
      text: rt.printableText(),
      lines: rt.print ? rt.print.layout.lines.length : 0,
      revealed: rt.print ? rt.print.layout.lines.map((_, i) => typewriterLineClip(rt.print.tw, i)) : [],
      typingEnd: rt.print ? isRoP5TypingEnd(rt.print.tw) : null,
      choice: rt.choiceState && rt.choiceOpen
        ? {
          mode: rt.choiceState.mode,
          q: rt.choiceState.question,
          answers: rt.choiceState.answers.map((a) => a.text),
          // [p5-AA] X-H1: the PLACED rows the hit-test used (live-surface
          // rects; the headless lane taps their centres for real).
          rows: getRoP5ChoiceRows(rt.choiceState.mode),
        }
        : null,
      // [p5-AA] mount publishes: the VM `popup` park while its form is up,
      // the runner snapshot (Z-H3) and the effect sets on screen (Z-H2).
      popup: rt.popupPark ? { ...rt.popupPark } : null,
      extraPop: rt.extraPop.snapshot(),
      extraPopDrawn: rt.extraPop.drawn(),
      // (P5-C07) the live form-39 surface (selectors/verdict/fades) while
      // the montage park holds; the part sprite art stays withheld.
      montage: rt.montage ? roP5MontageSurface(rt.montage, rt.surface.width, rt.surface.height) : null,
      // [P5-C31] the mounted Jigsaw's public snapshot (state/fade/board +
      // piece positions) while the op240 park holds; the LIVE controller
      // itself is the loop's `jigsowOf()` host handle.
      jigsow: rt.jigsow
        ? {
          state: rt.jigsow.state, image: rt.jigsow.image, fired: rt.jigsow.fired,
          finished: rt.jigsow.finished, board: { ...rt.jigsow.board },
          pieceW: rt.jigsow.pieceW, pieceH: rt.jigsow.pieceH,
          order: [...rt.jigsow.order],
          pieces: rt.jigsow.pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, state: p.state })),
        }
        : null,
      runner: view ? view.runner : null,
      // [G-MG-2] the live form-36 game (host paints from this).
      lockpick: rt.lockpickGame ? Object.freeze({
        state: rt.lockpickGame.state, alpha: rt.lockpickGame.alpha,
        pickX: rt.lockpickGame.pickX, pickY: rt.lockpickGame.pickY,
        progress: rt.lockpickGame.progress,
        cylinders: rt.lockpickGame.cylinders.length,
        pins: rt.lockpickGame.cylinders.map((c) => ({ index: c.index, cut: c.cut, subState: c.subState })),
        grabbed: rt.lockpickGame.grabbed === true,
        resultScript: rt.lockpickGame.resultScript ?? null,
        refusals: rt.lockpickGame.refusals,
      }) : null,
      // [p5-S04] P5-C05: the DrawClue record this frame {row,state,dimAlpha,
      // icons,revealed} (null = no clue strip).
      clue: rt.lastCluePaint,
      fieldTouch: rt.lastFieldTouch,
      autoMode: rt.autoMode,
      backlog: rt.backlogSummary(), // [G-BL] P5-C58 (null = form 9 absent)
      item: rt.item.snapshot(),
      saveFailure: rt.takeSaveFailure(),
      lastSaveFailure: rt.unconsumedSaveFailure,
      ...rt.buildPublishedVisualState(view),
      world: rt.world,
      withheld: rt.withheld.slice(),
      route: rt.routeEvent, // [p5-FA] route-tap crossing: `cross:N->head` / `pending:via`
      effSets: rt.effState.slots.filter(Boolean).map((s) => s.setNo),
      painted,
      ops: plan ? plan.ops.map((op) => op.kind) : [],
      verdicts,
      refusal: rt.refusal,
      finishedBlock: rt.finishedBlock,
      frames: rt.frames,
    };
  }

// ---- [/G-BL seam: backlog] ----

  // ---- P5-UI-09 / P5-UI-07 overlay pass -------------------------------------
/** Canonical Form 27 (`BigGoal`) banner painted via `cfl-ui` bridge. */
export function rop5PlayPaintRoP5GoalBanner(rt, ctx, assets) {
    if (!rt.goalBanner) {
      rt.cflUiBridge?.syncGoalBanner?.({ active: false });
      return 0;
    }
    if (!ctx || typeof rt.cflUiBridge?.paintGoalBanner !== 'function') return 0;
    const banner = {
      ...rt.goalBanner,
      tick: rt.goalBanner.tick ?? rt.goalBanner.ticks ?? 0,
    };
    const painted = rt.cflUiBridge.paintGoalBanner(ctx, banner, assets, { tables: rt.tables ?? null });
    return painted >= 0 ? painted : 0;
  }

/** Canonical Form 3 (`cFormInven`) painted over the field via `cfl-ui` bridge. */
export function rop5PlayPaintRoP5InvenDrawer(rt, ctx, assets) {
    if (!rt.invenDrawer?.open || !ctx) {
      if (!rt.invenDrawer?.open) rt.cflUiBridge?.syncInven?.({ active: false });
      return 0;
    }
    if (typeof rt.cflUiBridge?.paintInven !== 'function') return 0;
    const painted = rt.cflUiBridge.paintInven(ctx, rt.invenDrawer, assets, {
      pressedId: rt.invenPressedId ?? null,
      tables: rt.tables ?? null,
      slideFrames: rt.invenSlideFrames ?? 0,
    });
    return painted >= 0 ? painted : 0;
  }

export function rop5BindPlayView(rt) {
  rt.printFormOf = rop5PlayPrintFormOf.bind(null, rt);
  rt.talkButtonsHidden = rop5PlayTalkButtonsHidden.bind(null, rt);
  rt.mountLine = rop5PlayMountLine.bind(null, rt);
  rt.printableText = rop5PlayPrintableText.bind(null, rt);
  rt.nameEntries = rop5PlayNameEntries.bind(null, rt);
  rt.choiceRowColorsOf = rop5PlayChoiceRowColorsOf.bind(null, rt);
  rt.renderStageDraw = rop5PlayRenderStageDraw.bind(null, rt);
  rt.sceneView = rop5PlaySceneView.bind(null, rt);
  rt.paintJigsowPieceOp = rop5PlayPaintJigsowPieceOp.bind(null, rt);
  rt.paintJigsowOverlay = rop5PlayPaintJigsowOverlay.bind(null, rt);
  rt.collectSceneDrawState = rop5PlayCollectSceneDrawState.bind(null, rt);
  rt.sceneRenderAssets = rop5PlaySceneRenderAssets.bind(null, rt);
  rt.buildPublishedVisualState = rop5PlayBuildPublishedVisualState.bind(null, rt);
  rt.buildPublishedFrame = rop5PlayBuildPublishedFrame.bind(null, rt);
  rt.paintRoP5GoalBanner = rop5PlayPaintRoP5GoalBanner.bind(null, rt);
  rt.paintRoP5InvenDrawer = rop5PlayPaintRoP5InvenDrawer.bind(null, rt);
}
