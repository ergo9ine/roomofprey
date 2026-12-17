// RoP5 title hosts helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { getRoP5SoundFileName } from '../core/tables.js';
import { ROP5_LOOP_INFINITE, audioHandle, rop5DuckVol, rop5MixVol } from '../core/audio.js';
import { ROP5_ID_HIDDEN } from '../ui/forms.js';
import { createUiSession, dispatchKeypress } from '../ui/input.js';
import { rop5IntroActiveRegs, rop5IntroPanelDrawCall, rop5IntroPanelSpriteIds, rop5IntroRowMeta, rop5TitleVersionDrawCall } from '../render/title-paint.js';
import { describeRoP5Cut, describeRoP5Frame, parseRoP5SpriteSet } from '../render/sprite.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { wiringForForm } from '../ui/wiring.js';

const ROP5_TITLE_REST_PRESSED_REGS = Object.freeze({ 28: Object.freeze([13, 16]), 29: Object.freeze([18, 21]) });
const ROP5_TITLE_EXTRA_SPRITE_REGS = Object.freeze([14, 15, 19, 20]);
const ROP5_TITLE_APPEAR_IDLE_REGS = Object.freeze({ 1: 0, 4: 3, 7: 6, 10: 9, 14: 13, 19: 18, 25: 24 });
// Settled idle sprite of every title group (bg/side/bottom/logo/
// Kakao/Guest/version): `SetTitleState(1)` at main-appear completion
// (tick 50) re-zeros each via ChangeMotSpr @0x10177ca9.
const ROP5_TITLE_SETTLED_IDLE_REGS = Object.freeze([0, 3, 6, 9, 13, 18, 24]);
const ROP5_TITLE_MAIN_APPEAR_REGS = Object.freeze([1, 4, 7, 10, 25]);
const ROP5_TITLE_BUTTON_APPEAR_REGS = Object.freeze([14, 19]);
const ROP5_TITLE_SFX_BUTTON = 116; // 0x74 PlayUISoundFx on Kakao/Guest release
const ROP5_TITLE_SFX_RBB = 98; // 0x62 PlayUISoundFx on RBB release
const ROP5_TITLE_SFX_CANCEL = 99; // 0x63 PlayUISoundFx on Cancel release (_pnlTouch_CancelBtn__OnKeypress @0x15908c; cf. rop5CancelResult sound 99 in boot.js)
const ROP5_INTRO_RBB_SPRITE_SET = 464;
const ROP5_INTRO_RUNTIME_SLOTS = Object.freeze(['face', 'title', 'chNum', 'partNum', 'rbb1', 'rbb2']);
const ROP5_INTRO_APPEAR_SEEDS = Object.freeze({ face: 1, title: 2, chNum: 1, partNum: 0 });
const ROP5_INTRO_REST_DATA = Object.freeze({ face: 0, title: 1, chNum: 0, partNum: 1 });
const ROP5_INTRO_CLOSE_DATA = Object.freeze({ face: 2, title: 3, chNum: 2, partNum: 2 });
const ROP5_TITLE_BUTTON_FALLBACKS = Object.freeze({
  53: Object.freeze({
    28: Object.freeze({ x: 220, y: 362, w: 486, h: 120 }),
    29: Object.freeze({ x: 373, y: 532, w: 197, h: 89 }),
  }),
  54: Object.freeze({
    28: Object.freeze({ x: 280, y: 322, w: 392, h: 100 }),
    29: Object.freeze({ x: 406, y: 551, w: 155, h: 63 }),
  }),
});

export function rop5TitleBuildHiddenSet(rt) {
    return new Set(rt.ROP5_INTRO_MILESTONE_HIDDEN_REGS.map((reg) => {
      const control = rt.introForm.regOrder[reg];
      if (!control) rt.fail(`title hosts: hidden reg ${reg} past ${rt.form.regOrder.length} registered`);
      return control;
    }));
  }

export function rop5TitleIntroIdWordOf(rt, c) {
  return rt.rop5IntroIdWordOf(c, rt.introVis);
}

export function rop5TitleTitleIdWordOf(rt, c) {
  return rt.rop5TitleIdWordOf(c, rt.visOverride);
}

export function rop5TitleBuildTitleHandlers(rt) {
    return new Map([
      ['OnKeypress/CancelBtn', (_f, e) => rt.rop5CancelResult(e.touchType)],
      ['OnKeypress/RightBottomBtn1', (_f, e) => rt.rop5RbbResult(1, rt.menu, rt.vm, e.touchType, rt.replayState)],
      ['OnKeypress/RightBottomBtn2', (_f, e) => rt.rop5RbbResult(2, rt.menu, rt.vm, e.touchType, rt.replayState)],
      ['OnKeypress/VoiceBuyBtn', (_f, e) => rt.rop5VoiceResult('buy', rt.menu, e.touchType, rt.voiceOwned)],
      ['OnKeypress/VoiceDownloadBtn', (_f, e) => rt.rop5VoiceResult('download', rt.menu, e.touchType, rt.voiceOwned)],
      ['OnKeypress/KakaoLogin', (_f, e) => (rt.freezeTitle ? rt.freezeTitle({ acted: e?.touchType === 3, closed: false, guest: false }) : { acted: e?.touchType === 3, closed: false, guest: false })],
      ['OnKeypress/GuestStart', (_f, e) => (rt.freezeTitle ? rt.freezeTitle({ acted: e?.touchType === 3, closed: false, guest: true }) : { acted: e?.touchType === 3, closed: false, guest: true })],
    ]);
  }

export function rop5TitleActivateTitleMount(rt, id) { // [P5-G02] switch active mount pointers
    const tm = (id === rt.ROP5_TITLE_FORM_ID || id === rt.ROP5_TITLE_FORM_S_ID) ? rt.titleMounts[id] : null;
    if (tm) {
      const wired = tm.form && Array.isArray(tm.form.regOrder)
        ? wiringForForm(tm.form)
        : { wiring: tm.wiring ?? new Map(), registryIndex: tm.registryIndex ?? new Map() };
      rt.form = tm.form; rt.wiring = wired.wiring; rt.registryIndex = wired.registryIndex;
      rt.layout = tm.layout; rt.spriteCtrls = tm.spriteCtrls; rt.idWordOf = rt.titleIdWordOf;
      rt.activeFormId = id;
      return;
    }
    if (id === rt.ROP5_INTRO_FORM_ID) {
      const introWiring = rt.introWiring ?? wiringForForm(rt.introForm);
      rt.form = rt.introForm; rt.wiring = introWiring.wiring; rt.registryIndex = introWiring.registryIndex;
      rt.layout = rt.introLayout; rt.spriteCtrls = rt.introSpriteCtrls; rt.idWordOf = rt.introIdWordOf;
      rt.activeFormId = rt.ROP5_INTRO_FORM_ID;
      return;
    }
    throw new Error(`rop5-form-unavailable (title hosts mount forms 53/54/44 only; got ${id})`);
  }

export function rop5TitleEnterForm(rt, id) {
    rt.activateTitleMount(id);
    rt.titleAdvancePending = false;
    rt.session = createUiSession(rt.form, {
      originX: rt.origin.x, originY: rt.origin.y, layout: rt.layout, wiring: rt.wiring, registryIndex: rt.registryIndex, idWordOf: rt.idWordOf,
    });
    rt.anims.clear();
    for (const control of rt.spriteCtrls) {
      rt.anims.set(control, { dataIdx: control.tail.spriteIndex, anim: freshRoP5Anim(control.tail.spriteIndex) });
    }
    rt.entered = true;
    rt.closing = null;
    rt.introCancelSfxPending = null;
    rt.dead = false;
    rt.rbbPressed = 0;
    rt.visOverride.clear();
    initPreTitleAppear(rt);
    if (isIntroFormId(rt, rt.activeFormId)) {
      seedIntroRuntimeAnims(rt);
      rt.introBgFadeAlpha = 100;
      rt.introFadeOutAlpha = 0;
    }
    const hiddenRegs = [];
    for (let i = 0; i < rt.form.regOrder.length; i += 1) {
      if ((rt.idWordOf(rt.form.regOrder[i]) & ROP5_ID_HIDDEN) !== 0) hiddenRegs.push(i);
    }
    return rt.freezeTitle({
      formId: rt.activeFormId,
      registered: rt.form.regOrder.length,
      shown: rt.form.regOrder.length - hiddenRegs.length,
      hidden: hiddenRegs,
      origin: { ...rt.origin },
    });
  }

/** [p5-S11] P5-C53 (TS-02): cGameMainMenuIntro::StartUp @0x159574's save-state bytes over the play loop's probe
   *  {chapter, existDg}: [0x224] = the SET_32 row (CreateForm @0x15b0d2); b22c = kind in {1,2,3} else 0 (@0x159582-96);
   *  b22d = b22c == 2 ? 0 (@0x1595b8) : ExistNonClearDGSaveFile(row.s16@0) (@0x1595a8-b2). b22e/b234/b235 keep the
   *  offline policy (server data @0x1595ec; every voice staged @0x1595c8). */
export function rop5TitleStartUp(rt, probe) {
    if (!probe || !Number.isInteger(probe.chapter) || typeof probe.existDg !== 'boolean') rt.fail('title startUp: probe {chapter, existDg} required');
    const row = rt.rop5RouteNodes(rt.tables).find((r) => r.index === probe.chapter && r.kind !== 0);
    if (!row) rt.fail(`title startUp: no SET_32 row with index ${probe.chapter} (MainMenuIntro::CreateForm takes a SUBCHAPTER row @0x15b0d2)`);
    const b22c = [1, 2, 3].includes(row.kind) ? row.kind : 0;
    const b22d = b22c === 2 ? 0 : (probe.existDg ? 1 : 0);
    rt.introRow = row;
    const cleared = introClearedListFor(rt, probe);
    const b22e = cleared ? (cleared.includes(row.index) ? 1 : 0) : (rt.menuBase?.b22e ?? 0);
    rt.menu = rt.rop5CheckMenu({ ...rt.menuBase, b22c, b22d, b22e });
    rt.introMeta = rop5IntroRowMeta(rt.tables, row.index) ?? rt.introMeta;
    // Optional probe rate: stored (default 0, drives the reg 38 text). Regs
    // 35/38 stay visible whenever kind === 1, including 0%.
    const probeRate = Number.isFinite(probe.completionRate) ? probe.completionRate : null;
    rt.completionRate = probeRate ?? 0;
    rt.activeRegs = rop5IntroActiveRegs(rt.menu, rt.introMeta);
    initIntroCancelAppear(rt);
    seedIntroRuntimeAnims(rt);
    if (!Number.isFinite(rt.introBgFadeAlpha)) rt.introBgFadeAlpha = 100;
    if (!Number.isFinite(rt.introFadeOutAlpha)) rt.introFadeOutAlpha = 0;
    for (const id of rop5IntroPanelSpriteIds(rt.introMeta)) {
      if (rt.spriteSets.has(id)) continue;
      // Non-blocking warm-up when startUp switches to a chapter beyond Ch0.
      void rt.preloadIntroSprite(id);
    }
    return rt.freezeTitle({ chapter: row.index, row: row.row, kind: row.kind, chapterArg: row.chapterArg, b22c, b22d });
  }

function introClearedListFrom(source) {
  if (!source) return null;
  if (Array.isArray(source) || source instanceof Set) return [...source];
  if (typeof source === 'function') {
    try { return introClearedListFrom(source()); } catch { return null; }
  }
  if (typeof source !== 'object') return null;
  if (typeof source.clearedChaptersOf === 'function') {
    try {
      const list = source.clearedChaptersOf();
      if (Array.isArray(list) || list instanceof Set) return [...list];
    } catch { return null; }
  }
  if (Array.isArray(source.clearedChapters)) return [...source.clearedChapters];
  if (source.clearedChapters instanceof Set) return [...source.clearedChapters];
  return null;
}

function introClearedListFor(rt, probe) {
  let play = rt?.play ?? rt?.playLoop ?? null;
  if (typeof rt?.getPlay === 'function') {
    try { play = rt.getPlay() ?? play; } catch { /* expected: optional play getter */ }
  }
  const candidates = [
    probe, probe?.play, probe?.clearedChapters, probe?.clearedChaptersOf, probe?.cleared, probe?.playCleared,
    play, rt?.getPlay, rt?.clearedChaptersOf, rt?.clearedChapters, rt?.vm?.getPlay, rt?.vm?.play,
  ];
  for (const candidate of candidates) {
    const list = introClearedListFrom(candidate);
    if (list) return list;
  }
  return null;
}

/** [w2] Sync Intro `b22e` (Replay) from the live play loop's cleared chapters. */
export function rop5TitleSyncIntroMenuFromPlay(rt, source = null) {
  const list = introClearedListFrom(source) ?? introClearedListFor(rt, source);
  if (!list) return rt.menu?.b22e ?? rt.menuBase?.b22e ?? 0;
  let chapter = null;
  if (Number.isInteger(rt?.introRow?.index)) chapter = rt.introRow.index;
  else if (Number.isInteger(rt?.introChapter)) chapter = rt.introChapter;
  else if (Number.isInteger(source?.chapter)) chapter = source.chapter;
  if (chapter === null) return rt.menu?.b22e ?? rt.menuBase?.b22e ?? 0;
  const b22e = list.includes(chapter) ? 1 : 0;
  if (rt.menu) rt.menu = { ...rt.menu, b22e };
  if (rt.menuBase) rt.menuBase = { ...rt.menuBase, b22e };
  return b22e;
}

export async function rop5TitlePreloadIntroSprite(rt, setId) {
    try {
      const bytes = await rt.rop5TitleBytes(rt.fetchBytes, `blobs/sprite.png/1_${setId}.bin`);
      const parsed = parseRoP5SpriteSet(bytes, setId, setId === 969 ? { allowTrailing: true } : undefined);
      rt.spriteSets.set(setId, parsed);
      const restIdx = (setId === rt.introMeta?.partNum || setId === rt.introMeta?.title)
        && parsed.spriteDatas.length > 1 ? 1 : 0;
      const cut = parsed.spriteDatas?.[restIdx]?.cuts?.[0];
      const frame = cut ? parsed.frames[cut.frame] : null;
      for (const part of frame?.parts ?? []) {
        const key = rt.rop5ImageKey(parsed.header.imageSetNo, part.image);
        if (rt.images.has(key)) continue;
        const img = await rt.assets.loadImage(parsed.header.imageSetNo, part.image);
        rt.images.set(key, img);
        if (rt.createDrawable && !rt.drawables.has(key)) {
          rt.drawables.set(key, await rt.createDrawable({ key, w: img.w, h: img.h, rgba: img.rgba }));
        }
      }
    } catch (err) {
      void err; // chapter preload miss degrades gracefully to missing-art skip
    }
  }

export function rop5TitleBeginClose(rt, arg) {
    const plan = rt.rop5IntroCloseVisibility(rt.menu, (reg) => (rt.idWordOf(rt.form.regOrder[reg]) & ROP5_ID_HIDDEN) === 0);
    for (const reg of plan.hidden) rt.visOverride.set(rt.form.regOrder[reg], false);
    for (const reg of plan.shown) rt.visOverride.set(rt.form.regOrder[reg], true);
    for (const reg of plan.firstCut) { // cflUiSprite::ToFirstCut @0x19ec8a
      const c = rt.form.regOrder[reg];
      if (rt.anims.has(c)) rt.anims.set(c, { dataIdx: c.tail.spriteIndex, anim: freshRoP5Anim(c.tail.spriteIndex) });
    }
    markIntroRuntimeClose(rt);
    rt.introFadeOutAlpha = 0;
    const configured = Number(rt.ROP5_INTRO_CLOSE_SPRITE_FRAMES);
    const baseFrames = Number.isFinite(configured) ? Math.max(0, Math.trunc(configured)) : 0;
    const commitSfx = rt.introCancelSfxPending ?? null;
    rt.introCancelSfxPending = null;
    // Handler order @0x15908c: __CloseForm (here, release tick) BEFORE
    // PlayUISoundFx(99). The sound rides the close commit in process():
    // the OnSpriteEnd_CloseProc leg cannot fire in the ProcessTick that
    // began the close (__CloseForm starts the close sprite; its end
    // ends it later), so a Cancel close floors at one tick — that tick
    // boundary is where form_close is observable before the commit
    // sound and CloseProc routing (golden frame3 req order:
    // form_close 44 -> ui_sound 99 -> form_open 43 -> bgm_stop/play).
    // Playing 99 inline on the release tick empirically lands it ahead
    // of form_close in the trace, against the golden. FRAMES stays 0
    // (boot.js approved plan): CloseProc opens Form 43 on the commit.
    const framesLeft = commitSfx ? Math.max(1, baseFrames) : baseFrames;
    rt.closing = { arg, framesLeft, records: plan.records, ...(commitSfx ? { commitSfx } : {}) }; // [0x22f] = arg @0x159090
  }

/** [p5-S11] the intro's sprite-end leg: the [0xd4] close sprite (g3 -> reg 20, @0x1590b2) ends -> OnSpriteEnd_CloseProc
   *  @0x158928 -> the [0x22f] arm -> SetDead(intro,1) @0x158a12. The world half runs in the bound play loop (§2.4). */
export function rop5TitleProcess(rt) {
    if (!rt.dead) {
      stepTitleFormAnims(rt);
      stepIntroFades(rt);
    }
    // [P5-G02] pre-title advance (drained by boot.tick in this same slot).
    // Guest/Kakao branching lands in `titleAdvancePending` ({to,dest,guest});
    // a legacy boolean pending (or a pending missing `to`) defaults to the
    // route destination cleanly instead of stranding on the title.
    if (rt.titleAdvancePending) {
      const pending = (rt.titleAdvancePending && typeof rt.titleAdvancePending === 'object')
        ? rt.titleAdvancePending : {};
      rt.titleAdvancePending = false;
      const advanceTitle = { to: 43, dest: 'route', guest: false, ...pending };
      if (!Number.isFinite(advanceTitle.to)) advanceTitle.to = 43;
      if (typeof advanceTitle.dest !== 'string' || !advanceTitle.dest) advanceTitle.dest = 'route';
      if (typeof advanceTitle.guest !== 'boolean') advanceTitle.guest = false;
      return rt.freezeTitle({ advanceTitle: { from: rt.activeFormId, ...advanceTitle } });
    }
    if (!rt.entered || rt.dead || !rt.closing) return null;
    if (rt.closing.framesLeft > 0) { rt.closing.framesLeft -= 1; return null; }
    const { arg, commitSfx } = rt.closing;
    rt.closing = null;
    rt.dead = true;
    // Close-commit sound (Cancel 99): plays here, after the close has
    // been observable in closing/dead state, before CloseProc routing.
    if (commitSfx) playTitleUiSfx(rt, commitSfx);
    return rt.freezeTitle({ closeProc: {
      arg,
      chapter: rt.introRow ? rt.introRow.index : null,
      chapterArg: rt.introRow ? rt.introRow.chapterArg : null,
      via: rt.ROP5_INTRO_CLOSEPROC_VIA[arg] ?? 'cGameMainMenuIntro::OnSpriteEnd_CloseProc: [0x22f] outside 0..2 -> SetDead only @0x158946-0x158a12',
    } });
  }

function isPreTitleFormId(rt, id) {
  const titleB = rt?.ROP5_TITLE_FORM_ID ?? 53;
  const titleS = rt?.ROP5_TITLE_FORM_S_ID ?? 54;
  return id === titleB || id === titleS || id === 53 || id === 54;
}

function introFormIdOf(rt) {
  return Number.isInteger(rt?.ROP5_INTRO_FORM_ID) ? rt.ROP5_INTRO_FORM_ID : 44;
}

function isIntroFormId(rt, id) {
  return id === introFormIdOf(rt) || id === 44;
}

function isIntroFormActive(rt) {
  if (!rt) return false;
  if (rt.activeFormId === undefined) return Boolean(rt.introMeta || rt.introRuntimeAnims);
  return isIntroFormId(rt, rt.activeFormId);
}

function setTitleRegVisible(rt, reg, visible) {
  const ctrl = rt.form?.regOrder?.[reg] ?? null;
  if (!ctrl) return;
  if (!rt.visOverride) rt.visOverride = new Map();
  rt.visOverride.set(ctrl, visible);
}

function preTitleRegVisible(rt, reg) {
  const ctrl = rt.form?.regOrder?.[reg] ?? null;
  if (!ctrl) return false;
  const idWord = typeof rt.idWordOf === 'function' ? rt.idWordOf(ctrl) : (ctrl.idWord ?? 0);
  return (idWord & ROP5_ID_HIDDEN) === 0;
}

function preTitleButtonsLoaded(rt) {
  if (!rt?.spriteSets || rt.spriteSets.size === 0) return false;
  const regs = rt.form?.regOrder;
  if (!Array.isArray(regs)) return false;
  return [1, 4, 7, 10, 14, 19, 25].every((reg) => {
    const control = regs[reg];
    return Boolean(control) && control.kind === 3 && rt.spriteSets.has(control.tail?.spriteSetId);
  });
}

function resetStagedAnimEntry(rt, control) {
  if (!control || typeof rt?.anims?.set !== 'function') return;
  const dataIdx = control.tail?.spriteIndex ?? 0;
  rt.anims.set(control, { dataIdx, anim: freshRoP5Anim(dataIdx) });
}

function applyPreTitleAppearVisibility(rt) {
  for (const reg of [0, 2, 3, 5, 6, 8, 9, 11, 13, 14, 15, 16, 18, 19, 20, 21, 24, 26]) {
    setTitleRegVisible(rt, reg, false);
  }
  for (const reg of ROP5_TITLE_MAIN_APPEAR_REGS) setTitleRegVisible(rt, reg, true);
}

function initPreTitleAppear(rt) {
  rt.titleAppearPhase = null;
  rt.titleKakaoAppearDone = false;
  rt.titleGuestAppearStarted = false;
  rt.titleGuestAppearDone = false;
  rt.titleKakaoIdlePending = 0;
  rt.titleKakaoIdleShown = false;
  if (!isPreTitleFormId(rt, rt.activeFormId)) return;
  const live = preTitleButtonsLoaded(rt);
  if (live) rt.titleAppearPhase = 'main';
  resetPreTitleSpriteVisibility(rt);
  if (live) applyPreTitleAppearVisibility(rt);
}

function applyPreTitleButtonVisual(rt, pressedButton) {
  const appear = rt.titleAppearPhase === 'main' || rt.titleAppearPhase === 'buttons';
  for (const button of [28, 29]) {
    const pair = ROP5_TITLE_REST_PRESSED_REGS[button];
    setTitleRegVisible(rt, pair[0], !appear && pressedButton !== button);
    setTitleRegVisible(rt, pair[1], pressedButton === button);
  }
  const showAppear = rt.titleAppearPhase === 'buttons' && pressedButton === null;
  // Native staging shows the Kakao appear sprite (reg 14) first; the Guest
  // appear sprite (reg 19) only starts once the Kakao idle sprite (reg 13)
  // wraps, so the tick-72 frame carries no Guest sprite (native
  // title_b_idle / event frame 1: 776:3 cut 12 and no 776:7).
  for (const reg of ROP5_TITLE_EXTRA_SPRITE_REGS) {
    const showReg = reg === 14
      ? showAppear && !rt.titleKakaoAppearDone
      : reg === 19
        ? showAppear && Boolean(rt.titleGuestAppearStarted) && !rt.titleGuestAppearDone
        : false;
    setTitleRegVisible(rt, reg, showReg);
  }
}

function resetPreTitleSpriteVisibility(rt) {
  applyPreTitleButtonVisual(rt, null);
}

/** Kakao idle (reg 13) wrapping starts the Guest appear leg (reg 19 was
 *  hidden until now; native tick 72 shows Kakao idle cut 12, no Guest). */
function maybeStartGuestAppear(rt, reg) {
  if (reg !== 13 || rt.titleAppearPhase !== 'buttons' || !rt.titleKakaoAppearDone
    || rt.titleGuestAppearStarted || !isPreTitleFormId(rt, rt.activeFormId)) return;
  rt.titleGuestAppearStarted = true;
  setTitleRegVisible(rt, 19, true);
  resetStagedAnimEntry(rt, rt.form?.regOrder?.[19]);
}

function handleStagedWrap(rt, control) {
  const reg = rt.registryIndex?.get?.(control);
  if (!Number.isInteger(reg)) return;
  maybeStartGuestAppear(rt, reg);
  let mode = ((control.idWord ?? 0) >>> 24) & 3;
  // Form 53/54 G4/G5 appear sprites (regs 14/19) carry mode bits 0 in the
  // record: ChangeMotSpr shows them and OnSpriteEnd swaps to idle 13/18.
  if (mode === 0 && isPreTitleFormId(rt, rt.activeFormId)
    && (reg === 14 || reg === 19)) mode = 2;
  if (mode !== 1 && mode !== 2) return;
  if (mode === 1) {
    setTitleRegVisible(rt, reg, false);
    return;
  }
  const idleReg = ROP5_TITLE_APPEAR_IDLE_REGS[reg] ?? (reg > 0 ? reg - 1 : -1);
  if (!Number.isInteger(idleReg) || idleReg < 0) return;
  setTitleRegVisible(rt, reg, false);
  // No reg-1 special case: the shared mode-2 swap below IS the ARM
  // OnSpriteEnd @0x101784ed (+0x8c) leg — the 777:1 wrap (tick 38)
  // hides reg 1 and immediately shows idle reg 0 (777:0,
  // ChangeMotSpr(0, reg0) @[r4,#0x88]); the tick-50 SetTitleState(1)
  // reset in updatePreTitleAppearPhase re-zeros it (steps 51..72 to
  // cut 22 in both goldens; 777:0 has 216 cuts).
  if (reg === 14 && isPreTitleFormId(rt, rt.activeFormId)) {
    // Kakao idle (reg 13) is shown on the tick AFTER the Kakao appear
    // (reg 14) ends (native ShowKakaoBut at tick 60): tick-72 lands
    // 776:3 at cut 12 (steps 61-72), consumed in updatePreTitleAppearPhase.
    rt.titleKakaoAppearDone = true;
    rt.titleKakaoIdlePending = 2;
    return;
  }
  setTitleRegVisible(rt, idleReg, true);
  resetStagedAnimEntry(rt, rt.form?.regOrder?.[idleReg]);
  if (reg === 19) rt.titleGuestAppearDone = true;
}

function stepStagedSpriteAnims(rt) {
  if (typeof rt?.anims?.get !== 'function' || !Array.isArray(rt.spriteCtrls)) return;
  for (const control of rt.spriteCtrls) {
    if (control?.kind !== 3) continue;
    const entry = rt.anims.get(control);
    if (!entry) continue;
    const idWord = typeof rt.idWordOf === 'function' ? rt.idWordOf(control) : (control.idWord ?? 0);
    if ((idWord & ROP5_ID_HIDDEN) !== 0) continue;
    const parsed = rt.spriteSets?.get?.(control.tail?.spriteSetId);
    const data = parsed?.spriteDatas?.[entry.dataIdx];
    const cuts = data?.cuts;
    if (!cuts || cuts.length === 0) continue;
    const stepped = describeRoP5NextCut({ cuts, cutCount: cuts.length }, entry.anim);
    entry.anim = stepped.state;
    if (stepped.wrapped) handleStagedWrap(rt, control);
  }
}

function updatePreTitleAppearPhase(rt) {
  if (!isPreTitleFormId(rt, rt.activeFormId)) return;
  if (rt.titleAppearPhase === 'main') {
    if (ROP5_TITLE_MAIN_APPEAR_REGS.some((reg) => preTitleRegVisible(rt, reg))) return;
    rt.titleAppearPhase = 'buttons';
    // Main-appear completion (tick 50, the 777:4 logo wrap):
    // cGameTitleState::SetTitleState(1) -> cFormTitle_B::SetTitleState
    // @0x10177ca9 re-zeros every settled idle sprite (ChangeMotSpr
    // resets anim to cut 0). Reg 0, shown at tick 38, restarts here
    // and steps 51..72 to cut 22; the 1-cut idles re-zero invisibly.
    // (Reg 1's own wrap at tick 38 already showed reg 0 — see
    // handleStagedWrap; this reset, not a deferral, lands cut 22.)
    for (const reg of ROP5_TITLE_SETTLED_IDLE_REGS) {
      resetStagedAnimEntry(rt, rt.form?.regOrder?.[reg]);
    }
    // Kakao appear first (reg 14); Guest appear (reg 19) starts only when
    // the Kakao idle sprite wraps (see handleStagedWrap reg 13).
    setTitleRegVisible(rt, 14, true);
  } else if (rt.titleAppearPhase === 'buttons') {
    // Kakao idle hand-off lands one tick after the appear wrap tick
    // (pending=2 at the wrap: this tick decrements, the next shows).
    if (rt.titleKakaoIdlePending > 0) {
      rt.titleKakaoIdlePending -= 1;
      if (rt.titleKakaoIdlePending === 0 && !rt.titleKakaoIdleShown) {
        rt.titleKakaoIdleShown = true;
        setTitleRegVisible(rt, 13, true);
        resetStagedAnimEntry(rt, rt.form?.regOrder?.[13]);
      }
    }
    if (!rt.titleGuestAppearStarted) return;
    if (ROP5_TITLE_BUTTON_APPEAR_REGS.some((reg) => preTitleRegVisible(rt, reg))) return;
    rt.titleAppearPhase = 'done';
  }
}

function introRbbBase(rt, slot) {
  const menu = rt.menu ?? {};
  if (slot === 'rbb1') {
    if ((menu.b22d ?? 0) !== 0) return 11;
    if ((menu.b22e ?? 0) !== 0) return 7;
    return 3;
  }
  return (menu.b22e ?? 0) !== 0 ? 7 : 3;
}

function introRuntimeSetId(rt, slot) {
  if (slot === 'rbb1' || slot === 'rbb2') return ROP5_INTRO_RBB_SPRITE_SET;
  return rt.introMeta?.[slot] ?? null;
}

function makeIntroRuntimeEntry(rt, slot) {
  const isRbb = slot === 'rbb1' || slot === 'rbb2';
  const base = isRbb ? introRbbBase(rt, slot) : null;
  const dataIdx = isRbb ? base + 1 : ROP5_INTRO_APPEAR_SEEDS[slot];
  const restDataIdx = isRbb ? base : ROP5_INTRO_REST_DATA[slot];
  return {
    slot,
    setId: introRuntimeSetId(rt, slot),
    dataIdx,
    restDataIdx,
    base,
    cutIdx: 0,
    phase: 'appear',
    anim: freshRoP5Anim(dataIdx),
  };
}

/** CancelBtn group (regs 14 rest / 15 appear `263:1`): StartUp shows the
 *  7-tick appear sprite first; its mode-2 wrap (`handleStagedWrap`) swaps
 *  to the rest sprite (reg 14), which then rests from cut 0. Seeding the
 *  rest sprite directly at tick 0 would rest-step it for the appear leg
 *  too long (tick 45 would land cut 0 after a wrap, not cut 18). */
function initIntroCancelAppear(rt) {
  if (!rt?.activeRegs || typeof rt.activeRegs.delete !== 'function' || typeof rt.activeRegs.add !== 'function') return;
  rt.activeRegs.delete(14);
  rt.activeRegs.add(15);
  const rest = rt.form?.regOrder?.[14] ?? null;
  const appear = rt.form?.regOrder?.[15] ?? null;
  if (rt.visOverride && rest) rt.visOverride.delete(rest);
  if (rt.visOverride && appear) rt.visOverride.delete(appear);
  resetStagedAnimEntry(rt, appear);
}

function seedIntroRuntimeAnims(rt) {
  const anims = {};
  for (const slot of ROP5_INTRO_RUNTIME_SLOTS) anims[slot] = makeIntroRuntimeEntry(rt, slot);
  Object.defineProperties(anims, {
    get: { value: (key) => anims[key] ?? null, enumerable: false },
    set: { value: (key, value) => { anims[key] = value; }, enumerable: false },
    has: { value: (key) => Object.prototype.hasOwnProperty.call(anims, key), enumerable: false },
  });
  rt.introRuntimeAnims = anims;
  if (!Number.isFinite(rt.introFadeOutAlpha)) rt.introFadeOutAlpha = 0;
  return anims;
}

function markIntroRuntimeClose(rt) {
  if (!rt.introRuntimeAnims) seedIntroRuntimeAnims(rt);
  for (const slot of ROP5_INTRO_RUNTIME_SLOTS) {
    const entry = rt.introRuntimeAnims[slot];
    if (!entry) continue;
    const dataIdx = slot === 'rbb1' || slot === 'rbb2'
      ? (Number.isInteger(entry.base) ? entry.base : introRbbBase(rt, slot)) + 2
      : ROP5_INTRO_CLOSE_DATA[slot];
    entry.dataIdx = dataIdx;
    entry.phase = 'disappear';
    entry.cutIdx = 0;
    entry.anim = freshRoP5Anim(dataIdx);
  }
  rt.introFadeOutAlpha = 0;
}

function stepIntroRuntimeAnims(rt) {
  if (!isIntroFormActive(rt) || !rt.introRuntimeAnims) return;
  for (const slot of ROP5_INTRO_RUNTIME_SLOTS) {
    const entry = rt.introRuntimeAnims[slot];
    if (!entry) continue;
    const parsed = rt.spriteSets?.get?.(entry.setId);
    const cuts = parsed?.spriteDatas?.[entry.dataIdx]?.cuts;
    if (!cuts || cuts.length === 0) continue;
    const stepped = describeRoP5NextCut({ cuts, cutCount: cuts.length }, entry.anim);
    entry.anim = stepped.state;
    entry.cutIdx = stepped.state.cutIdx;
    // OnDraw panel sprites hand off to rest as the final appear cut is
    // entered (one step before the wrap): native tick 45 rests `464:3`
    // for 37 steps at cut 17 after an 8-step `464:4` appear leg, while
    // the process-driven form sprite ctrls hand off on the wrap itself
    // (`263:1` 7 steps -> `263:0` 38 steps -> cut 18).
    const reachedFinalCut = cuts.length > 1 && stepped.state.cutIdx >= cuts.length - 1;
    if (entry.phase === 'appear' && (stepped.wrapped || reachedFinalCut)) {
      entry.phase = 'idle';
      entry.dataIdx = entry.restDataIdx;
      entry.cutIdx = 0;
      entry.anim = freshRoP5Anim(entry.restDataIdx);
    }
  }
}

function stepIntroFades(rt) {
  if (!isIntroFormActive(rt) || rt.dead) return;
  const bg = Number(rt.introBgFadeAlpha);
  if (Number.isFinite(bg) && bg > 0) rt.introBgFadeAlpha = Math.max(0, bg - 12);
  if (rt.closing) {
    const current = Number.isFinite(rt.introFadeOutAlpha) ? rt.introFadeOutAlpha : 0;
    rt.introFadeOutAlpha = Math.min(100, current + 13);
  }
}

/** Advance every visible staged sprite and live Intro runtime sprite by one tick. */
export function stepTitleFormAnims(rt) {
  stepStagedSpriteAnims(rt);
  updatePreTitleAppearPhase(rt);
  stepIntroRuntimeAnims(rt);
}

function playTitleUiSfx(rt, tableId) {
  try {
    // PlayUISoundFx @0x10f758 resolves its SET_31 index through the live
    // title-audio host (`rt.audio.playUiSound`, built in boot.js); the
    // legacy `playSfxByTableId` name exists on no host and must never
    // shadow the real lane.
    if (rt?.audio && typeof rt.audio.playUiSound === 'function') {
      rt.audio.playUiSound(tableId);
      return;
    }
    if (typeof rt?.playUiSfx === 'function') {
      rt.playUiSfx(tableId);
      return;
    }
    if (rt?.audio && typeof rt.audio.playSfxByTableId === 'function') rt.audio.playSfxByTableId(tableId);
  } catch { /* expected: optional audio hook is best-effort */ }
}

function titlePanelDrawCall(rt, reg, anchored, panelCtx) {
  if (isIntroFormId(rt, rt.activeFormId)) return rop5IntroPanelDrawCall(reg, anchored, panelCtx);
  if (isPreTitleFormId(rt, rt.activeFormId) && reg === 23) {
    const ox = Number.isFinite(rt.origin?.x) ? rt.origin.x : 0;
    const oy = Number.isFinite(rt.origin?.y) ? rt.origin.y : 0;
    const rect = { x: anchored.x + ox, y: anchored.y + oy, w: anchored.w, h: anchored.h };
    return rop5TitleVersionDrawCall(reg, rect, rt.tables);
  }
  return null;
}

function pushBgFadeRect(rt, calls, designSize, panelCtx) {
  const raw = Number(panelCtx.bgFadeAlpha);
  if (!Number.isFinite(raw) || raw <= 0) return;
  const ox = Number.isFinite(rt.origin?.x) ? rt.origin.x : 0;
  const oy = Number.isFinite(rt.origin?.y) ? rt.origin.y : 0;
  calls.push({
    kind: 'rect',
    reg: 0,
    role: 'pnlBGLayer',
    rect: { x: ox, y: oy, w: designSize.width, h: designSize.height },
    fill: '#000000',
    alpha: Math.min(1, Math.max(0, raw / 100)),
  });
}

function titleButtonOfVerdict(rt, verdict) {
  if (!verdict || verdict.status !== 'fire') return null;
  const regIndex = verdict.event?.regIndex;
  if (regIndex === 28 || regIndex === 29) return regIndex;
  const control = verdict.control ?? verdict.event?.sender ?? null;
  if (control && rt.registryIndex?.get) {
    const reg = rt.registryIndex.get(control);
    if (reg === 28 || reg === 29) return reg;
  }
  const handlerId = verdict.handlerId ?? (control ? rt.wiring?.get?.(control)?.handler : null);
  if (handlerId === 'OnKeypress/KakaoLogin') return 28;
  if (handlerId === 'OnKeypress/GuestStart') return 29;
  return null;
}

function syncPreTitlePressedVisual(rt, verdict, tPhase) {
  let pressed = null;
  if (tPhase === 'press' || tPhase === 'move') {
    const button = titleButtonOfVerdict(rt, verdict);
    const touchType = verdict?.event?.touchType;
    if (button !== null && (touchType === undefined || touchType === 1)) pressed = button;
  }
  applyPreTitleButtonVisual(rt, pressed);
}

function titleFallbackRect(rt, reg) {
  const formId = rt.form?.formId ?? rt.activeFormId;
  const table = ROP5_TITLE_BUTTON_FALLBACKS[formId] ?? ROP5_TITLE_BUTTON_FALLBACKS[53];
  return table[reg] ?? table[28];
}

/** Form 53/54 touch rects (`BeenHit` `[X,X+W) x [Y,Y+H)`); layout wins when present. */
function titleRegRect(rt, reg, fallback) {
  const ctrl = rt.form?.regOrder?.[reg] ?? null;
  let laid = null;
  try {
    laid = ctrl ? (rt.layout?.get?.(ctrl) ?? rt.layout?.get?.(reg) ?? null) : null;
  } catch { laid = null; }
  const authored = ctrl && Number.isFinite(ctrl.x) && Number.isFinite(ctrl.y)
    && Number.isFinite(ctrl.w) && Number.isFinite(ctrl.h)
    && ctrl.x >= 0 && ctrl.y >= 0 && ctrl.w > 0 && ctrl.h > 0 ? ctrl : null;
  const r = laid ?? authored ?? fallback;
  const num = (/** @type {any} */ v, /** @type {number} */ fb) => (Number.isFinite(v) ? v : fb);
  return {
    x: num(r.x, fallback.x), y: num(r.y, fallback.y),
    w: num(r.w, fallback.w), h: num(r.h, fallback.h),
  };
}

function pointInTitleRect(x, y, rect) {
  return Number.isFinite(x) && Number.isFinite(y)
    && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function isTitleConfirmKey(evt) {
  return evt?.kind === 'key' && evt.phase === 'press' && (evt.code === 13 || evt.code === 32);
}

function resolveTitleTouchPhase(rt, evt) {
  const phaseMap = rt.ROP5_TITLE_TOUCH_PHASE ?? { press: 'press', moved: 'move', release: 'release', cancelled: 'cancel' };
  const tPhase = phaseMap[evt.phase] ?? null;
  if (!tPhase) throw new Error(`rop5 title: unknown touch phase '${String(evt.phase)}' (want press/moved/release/cancelled)`);
  return tPhase;
}

function feedTitleSession(rt, evt, tPhase) {
  let verdict = null;
  if (tPhase === 'cancel') verdict = rt.session?.cancel?.() ?? null;
  else verdict = rt.session?.[tPhase]?.(evt.x, evt.y) ?? null;
  syncPreTitlePressedVisual(rt, verdict, tPhase);
  return verdict;
}

function titleAdvanceForPoint(rt, evt, fallbackRoute) {
  const ox = Number.isFinite(rt.origin?.x) ? rt.origin.x : 0;
  const oy = Number.isFinite(rt.origin?.y) ? rt.origin.y : 0;
  const x = evt.x - ox;
  const y = evt.y - oy;
  const guestRect = titleRegRect(rt, 29, titleFallbackRect(rt, 29));
  if (pointInTitleRect(x, y, guestRect)) return { to: 1, dest: 'guest-ep1', guest: true };
  const kakaoRect = titleRegRect(rt, 28, titleFallbackRect(rt, 28));
  if (pointInTitleRect(x, y, kakaoRect)) return { to: 43, dest: 'route', guest: false };
  return fallbackRoute ? { to: 43, dest: 'route', guest: false } : null;
}

function titleAdvanceFromVerdict(rt, evt, verdict) {
  if (!verdict || verdict.status !== 'fire') return null;
  if (verdict.event?.touchType !== 3) return null;
  const button = titleButtonOfVerdict(rt, verdict);
  if (button === 28) return { to: 43, dest: 'route', guest: false };
  if (button === 29) return { to: 1, dest: 'guest-ep1', guest: true };
  if (button !== null) return null;
  return titleAdvanceForPoint(rt, evt, false);
}

export function rop5TitleHandlePreTitleInput(rt, evt) { // [P5-G02] release-inside on regs 28/29 advances
    if (isTitleConfirmKey(evt)) {
      rt.titleAdvancePending = { to: 43, dest: 'route', guest: false };
      return rt.freezeTitle({ status: 'advance', formId: rt.activeFormId, seq: evt.seq ?? null });
    }
    if (evt?.kind !== 'touch') {
      return rt.freezeTitle({ status: 'ignored', reason: 'rop5-title-awaiting-tap', seq: evt?.seq ?? null });
    }
    const tPhase = resolveTitleTouchPhase(rt, evt);
    const verdict = feedTitleSession(rt, evt, tPhase);
    const legacy = verdict?.status === 'fire' && !verdict.event && !verdict.control;
    let advance = null;
    if (legacy) {
      if (tPhase === 'press' || tPhase === 'release') {
        rt.titleAdvancePending = titleAdvanceForPoint(rt, evt, true);
        if (tPhase === 'release') advance = rt.titleAdvancePending;
      }
    } else if (tPhase === 'release') {
      advance = titleAdvanceFromVerdict(rt, evt, verdict);
      if (advance) rt.titleAdvancePending = advance;
    }
    if (advance) {
      if (tPhase === 'release') playTitleUiSfx(rt, ROP5_TITLE_SFX_BUTTON);
      return rt.freezeTitle({ status: 'advance', formId: rt.activeFormId, seq: evt.seq });
    }
    return rt.freezeTitle({ status: tPhase, formId: rt.activeFormId, seq: evt.seq });
  }

export function rop5TitleNoteIntroKeypress(rt, fired) {
    if (fired.handlerId === 'OnKeypress/RightBottomBtn1') {
      rt.rbbPressed = fired.event.touchType === 1 ? 1 : 0;
      if (fired.event.touchType === 3) playTitleUiSfx(rt, ROP5_TITLE_SFX_RBB);
    } else if (fired.handlerId === 'OnKeypress/RightBottomBtn2') {
      rt.rbbPressed = fired.event.touchType === 1 ? 2 : 0;
      if (fired.event.touchType === 3) playTitleUiSfx(rt, ROP5_TITLE_SFX_RBB);
    } else if (fired.handlerId === 'OnKeypress/CancelBtn') {
      const pressed = fired.event.touchType === 1;
      rt.visOverride.set(rt.form.regOrder[14], !pressed);
      rt.visOverride.set(rt.form.regOrder[17], pressed);
      // Native handler order (@0x15908c): __CloseForm first, then
      // PlayUISoundFx(99) — the form_close req precedes ui_sound. The
      // sound is committed by beginClose/process (close-commit), not
      // played inline on the release tick (see rop5TitleBeginClose).
      if (fired.event.touchType === 3) rt.introCancelSfxPending = ROP5_TITLE_SFX_CANCEL;
    }
  }

export function rop5TitleHandleInput(rt, evt) {
    if (!rt.entered || !rt.session) throw new Error(`rop5 title: enterForm(${rt.activeFormId}) required before handleInput`);
    if (rt.dead) return rt.freezeTitle({ status: 'dead', seq: evt.seq });
    if (rt.closing) return rt.freezeTitle({ status: 'closing', seq: evt.seq });
    if (rt.activeFormId === rt.ROP5_TITLE_FORM_ID || rt.activeFormId === rt.ROP5_TITLE_FORM_S_ID) return rt.handlePreTitleInput(evt);
    if (!evt || evt.kind !== 'touch') {
      return rt.freezeTitle({
        status: 'ignored', reason: 'rop5-key-path-unknown', seq: evt?.seq ?? null,
        note: 'physical keys never reach forms through cflUi (@0x199576 returns 1 for codes 4/5); '
          + 'delivery path UNKNOWN (F-ui.md S8)',
      });
    }
    const phase = rt.ROP5_TITLE_TOUCH_PHASE[evt.phase] ?? null;
    if (!phase) throw new Error(`rop5 title: unknown touch phase '${String(evt.phase)}' (want press/moved/release/cancelled)`);
    if (phase === 'cancel') {
      rt.session.cancel?.();
      rt.rbbPressed = 0;
      return rt.freezeTitle({ status: 'cancelled', seq: evt.seq });
    }
    // Boot press/moved/release -> ui session press/move/release (engine
    // touch codes 6/7/10, `ProcTouchEvent` @0x19b0f4; `input.js` maps them).
    const out = rt.session[phase](evt.x, evt.y);
    if (out.status !== 'fire') return rt.freezeTitle({ ...out, seq: evt.seq });
    const fired = dispatchKeypress(rt.form, out, rt.handlers);
    const r = fired.result;
    rt.noteIntroKeypress(fired);
    if (r && r.closed === true) rt.beginClose(Number.isInteger(r.closeArg) ? r.closeArg : r.branch?.closeArg); // __CloseForm @0x15908c
    else if (rt.introCancelSfxPending) {
      // A Cancel release that did not close keeps its sound on the
      // release tick (the commit deferral only rides a real close).
      playTitleUiSfx(rt, rt.introCancelSfxPending);
      rt.introCancelSfxPending = null;
    }
    return rt.freezeTitle({ ...fired, seq: evt.seq });
  }

/** Current frame draw list (anchored layout; bit15 subtrees skipped; real OnDraw panel calls). */
export function rop5TitleDrawList(rt) {
    if (!rt.entered || !rt.session) throw new Error(`rop5 title: enterForm(${rt.activeFormId}) required before drawList`);
    const stats = {
      sprites: 0, spriteParts: 0, panels: 0, panelSprites: 0, panelTexts: 0,
      skippedHidden: 0, missingImages: 0, imageKeys: rt.images.size,
    };
    const designSize = { width: rt.surface.width, height: rt.surface.height };
    if (rt.dead) {
      return rt.freezeTitle({
        formId: rt.activeFormId, closed: true, dead: true, origin: { ...rt.origin }, designSize, calls: [], stats,
      });
    }
    const calls = [];
    const panelCtx = {
      origin: rt.origin, menu: rt.menu, introMeta: rt.introMeta, spriteSets: rt.spriteSets,
      images: rt.images, rbbPressed: rt.rbbPressed, completionRate: rt.completionRate ?? 0,
      surface: designSize, runtimeAnims: rt.introRuntimeAnims,
      bgFadeAlpha: rt.introBgFadeAlpha ?? 0, fadeOutAlpha: rt.introFadeOutAlpha ?? 0,
    };
    const visit = (control) => {
      // Container::Draw @0x19d074: a bit15 control skips its whole subtree.
      if ((rt.idWordOf(control) & ROP5_ID_HIDDEN) !== 0) {
        stats.skippedHidden += 1;
        return;
      }
      const anchored = rt.layout.get(control) ?? { x: control.x, y: control.y, w: control.w, h: control.h };
      if (control.kind === 3) {
        const parsed = rt.spriteSets.get(control.tail.spriteSetId);
        const state = rt.anims.get(control);
        const data = parsed.spriteDatas[state.dataIdx];
        const cut = data.cuts[state.anim.cutIdx];
        const pt = { x: rt.origin.x + anchored.x, y: rt.origin.y + anchored.y };
        const planned = describeRoP5Cut(parsed, pt, cut, { set: control.tail.spriteSetId, flipArg: 0 });
        if (!planned) {
          calls.push({ kind: 'sprite', skipped: 'cut-null', control: { offset: control.offset } });
          return;
        }
        const dims = {
          get: (i) => {
            const found = rt.images.get(rt.rop5ImageKey(parsed.header.imageSetNo, i));
            return found ? { w: found.w, h: found.h } : null;
          },
        };
        const framed = describeRoP5Frame(parsed, planned.frameIdx, {
          mode: 'fx', set: control.tail.spriteSetId, fx: planned.fx,
          flipXbit: planned.flipXbit, pt, extra: planned.cutExtra, images: dims,
        });
        const parts = framed.parts.map((part) => {
          const key = rt.rop5ImageKey(parsed.header.imageSetNo, part.image);
          if (!rt.images.has(key)) stats.missingImages += 1;
          return { ...part, image: key };
        });
        stats.sprites += 1;
        stats.spriteParts += parts.length;
        // The Form 44 Cancel group draws clipped to its anchored control
        // rect (`263:0` clipped to `[851, 0, 109, 110]`); other Form 44
        // sprite ctrls keep their unclipped draw (e.g. the `464:31`
        // mid-stripe, whose native clip spans the full width).
        const introClip = isIntroFormId(rt, rt.activeFormId) && control.tail.spriteSetId === 263
          ? { x: rt.origin.x + anchored.x, y: rt.origin.y + anchored.y, w: anchored.w, h: anchored.h }
          : null;
        calls.push({
          kind: 'sprite',
          reg: rt.registryIndex.get(control) ?? -1,
          control: { offset: control.offset, x: anchored.x, y: anchored.y, w: anchored.w, h: anchored.h },
          set: control.tail.spriteSetId, index: state.dataIdx,
          cut: state.anim.cutIdx, frame: planned.frameIdx, parts,
          ...(introClip ? { clip: introClip } : {}),
        });
        return;
      }
      const reg = rt.registryIndex.get(control);
      // Form 44 draws the Intro OnDraw panels; Forms 53/54 add their
      // DrawTitleGameVer version string (reg 23).
      const panelDraw = reg !== undefined ? titlePanelDrawCall(rt, reg, anchored, panelCtx) : null;
      if (panelDraw) {
        if (panelDraw.kind === 'panel-sprite') {
          stats.panelSprites += 1;
          stats.spriteParts += panelDraw.parts.length;
          stats.missingImages += panelDraw.missingImages ?? 0;
        } else if (panelDraw.kind === 'panel-text') {
          stats.panelTexts += 1;
        }
        calls.push(panelDraw);
        if (isIntroFormId(rt, rt.activeFormId) && reg === 0) {
          pushBgFadeRect(rt, calls, designSize, panelCtx);
        }
      } else {
        stats.panels += 1;
        calls.push({
          kind: 'panel',
          reg: reg ?? -1,
          control: { offset: control.offset, x: anchored.x, y: anchored.y, w: anchored.w, h: anchored.h },
        });
      }
      for (const child of control.children) visit(child);
    };
    for (const top of rt.form.children) visit(top);
    if (isIntroFormId(rt, rt.activeFormId) && Number(panelCtx.fadeOutAlpha) > 0
      && !calls.some((call) => call.role === 'pnlFadeOut')) {
      const fadeCall = rop5IntroPanelDrawCall(95, { x: 0, y: 0, w: designSize.width, h: designSize.height }, panelCtx);
      if (fadeCall) calls.push(fadeCall);
    }
    return rt.freezeTitle({
      formId: rt.activeFormId,
      closed: false,
      ...(rt.closing ? { closing: { arg: rt.closing.arg } } : {}),
      origin: { ...rt.origin },
      designSize,
      calls,
      stats,
    });
  }

export function rop5TitleReleaseAudioEl(_rt, el) {
    if (!el) return;
    try { el.pause?.(); } catch { /* expected: stub */ }
    try { el.onended = null; el.onerror = null; } catch { /* expected: stub */ }
    try { el.src = ''; } catch { /* expected: stub */ }
    try { el.removeAttribute?.('src'); } catch { /* expected: stub */ }
    try { el.load?.(); } catch { /* expected: stub */ }
    try { el.remove?.(); } catch { /* expected: stub */ }
  }

export function rop5TitleAudioFile(rt, id) {
    return getRoP5SoundFileName(rt.tables, id);
  }

/**
   * P5-M play mix (shell-side): the reducer's action `vol` (0..100, the
   * engine's per-channel event volume, `ChGetVol*` 0x10ea60/72/84) times the
   * option volume (`InitOptionData` 0x11b299 defaults 40/60/100) /100. The
   * `ChCalcOptVolAndRealVol` 0x10ea0d arithmetic is UNPROVEN (G-audio-save
   * §1.2: "likely event*opt/100 — UNCONFIRMED") — this is the labelled shell
   * model, never asserted as native. `mix=false` keeps the title's pinned
   * M2 fixed gains (BGM 0.40 / FX 0.60).
   */
export function rop5TitleBusOptVol(rt, bus) {
    return bus === 0 ? rt.reducer.opt.bg : bus === 1 ? rt.reducer.opt.eff : rt.reducer.opt.voice;
  }

export function rop5TitleOptGainOf(rt, bus) {
    return rt.busOptVol(bus) / 100;
  }

export function rop5TitlePlayGain(rt, action, mix) {
    if (!mix) {
      return action.bus === 0 ? rt.ROP5_BGM_MILESTONE_GAIN
        : action.bus === 1 ? rt.ROP5_FX_MILESTONE_GAIN : rt.optGainOf(2);
    }
    const ev = Number.isInteger(action.vol) ? Math.min(100, Math.max(0, action.vol)) : 100;
    return rop5MixVol(ev, rt.busOptVol(action.bus)) / 100;
  }

export function rop5TitleTryPlayEl(_rt, el) {
    if (!el || typeof el.play !== 'function') return;
    try {
      const back = el.play();
      if (back && typeof back.catch === 'function') back.catch(() => {});
    } catch { /* expected: : browser autoplay re-lock; next gesture replays via firstGesture() */ }
  }

export function rop5TitleApplyElementVolume(_rt, el, vol, optVal) {
    if (!el) return;
    const clamped = Math.min(100, Math.max(0, Number.isInteger(vol) ? vol : 0));
    el.volume = rop5MixVol(clamped, optVal) / 100;
  }

export function rop5TitleSyncOptVolumes(rt, which) {
    if (which === 'bg') {
      rt.applyElementVolume(rt.elements.get('bgm'), rt.reducer.ch[0]?.vol ?? 0, rt.reducer.opt.bg);
      return;
    }
    if (which === 'eff') {
      for (const [ch, fxEntry] of rt.fxEls) rt.applyElementVolume(fxEntry.el, rt.reducer.ch[1 + ch]?.vol ?? 0, rt.reducer.opt.eff);
      return;
    }
    for (const [ch, vEl] of rt.voiceEls) rt.applyElementVolume(vEl, rt.reducer.ch[4 + ch]?.vol ?? 0, rt.reducer.opt.voice);
  }

export function rop5TitleCleanupVoiceEl(rt, ch, el) {
    const key = `voice${ch}`;
    if (rt.voiceEls.get(ch) === el) rt.voiceEls.delete(ch);
    if (rt.elements.get(key) === el) rt.elements.delete(key);
    rt.releaseAudioEl(el);
  }

export function rop5TitlePlaySfxEl(rt, action, mix, src, file) {
    rt.rop5StopAndReleaseFxEntry(rt.fxEls, rt.elements, action.ch, rt.releaseAudioEl);
    rt.sfxSeq += 1;
    const key = `sfx:${rt.sfxSeq}`;
    const el = rt.createAudioElement({ key, domId: `rop5-sfx-${rt.sfxSeq}` });
    el.muted = rt.mutedState;
    rt.elements.set(key, el);
    rt.fxEls.set(action.ch, { key, el });
    el.loop = action.loop === ROP5_LOOP_INFINITE;
    let remainingLoops = Number.isInteger(action.loop) && action.loop > 1 ? action.loop - 1 : 0;
    el.volume = rt.playGain(action, mix);
    el.src = src;
    const rec = { id: action.id, file, key, lost: false };
    rt.sfxLog.push(rec);
    try {
      const played = el.play();
      if (played && typeof played.then === 'function') {
        played.then(() => {}, () => { rec.lost = true; });
      }
    } catch {
      rec.lost = true;
    }
    const clearFx = () => {
      if (rt.fxEls.get(action.ch)?.el === el) rt.rop5StopAndReleaseFxEntry(rt.fxEls, rt.elements, action.ch, rt.releaseAudioEl);
      else { rt.elements.delete(key); rt.releaseAudioEl(el); }
    };
    try {
      el.onended = () => {
        if (rt.fxEls.get(action.ch)?.el !== el) return;
        if (remainingLoops > 0) {
          remainingLoops -= 1;
          try { el.currentTime = 0; } catch { /* expected: stub audio element without writable currentTime */ }
          rt.tryPlayEl(el);
          return;
        }
        rt.dispatchAudio({ k: 'ended', bus: action.bus, ch: action.ch }, mix);
        clearFx();
      };
      el.onerror = clearFx;
    } catch { /* expected: : stub audio elements without onended free the channel on next play */ }
  }

export function rop5TitlePlayVoiceEl(rt, action, mix, src) {
    const key = `voice${action.ch}`;
    let el = rt.voiceEls.get(action.ch);
    if (!el) {
      el = rt.createAudioElement({ key, domId: `rop5-voice-${action.ch}` });
      rt.voiceEls.set(action.ch, el);
      rt.elements.set(key, el);
    }
    el.muted = rt.mutedState;
    el.loop = false;
    el.volume = rt.playGain(action, mix);
    el.src = src;
    rt.tryPlayEl(el);
    try {
      el.onended = () => {
        if (rt.voiceEls.get(action.ch) !== el) return;
        rt.dispatchAudio({ k: 'ended', bus: 2, ch: action.ch }, mix);
      };
      el.onerror = () => {
        const active = rt.voiceEls.get(action.ch) === el;
        rt.cleanupVoiceEl(action.ch, el);
        if (active) rt.dispatchAudio({ k: 'ended', bus: 2, ch: action.ch }, mix);
      };
    } catch { /* expected: : stub audio elements without onended resolve waits via timer/input */ }
  }

export function rop5TitleDispatchAudio(rt, event, mix = true, policyOverride = null) {
    const policy = policyOverride ?? event?.patchPolicy ?? rt.titlePatchPolicy;
    const r = audioHandle(rt.reducer, policy ? { ...event, patchPolicy: policy } : event);
    rt.reducer = r.state;
    rt.execActions(r.actions, mix);
    return r;
  }

export function rop5TitleExecPlay(rt, action, mix = false) {
    if (!rt.createAudioElement) throw new Error('rop5 audio: createAudioElement required to sound');
    const file = rt.audioFile(action.id);
    const src = `${rt.ROP5_DATA_BASE}audio/${file}`;
    if (action.bus === 0) {
      let el = rt.elements.get('bgm');
      if (!el) {
        el = rt.createAudioElement({ key: 'bgm', domId: 'rop5-bgm' });
        rt.elements.set('bgm', el);
      }
      el.muted = rt.mutedState;
      el.loop = action.loop === ROP5_LOOP_INFINITE; // -1 infinite @0x15e418/@0x178d48
      el.volume = rt.playGain(action, mix);
      el.src = src;
      rt.bgm = { id: action.id, file, state: 'starting', ducked: rt.bgm.ducked };
      let outcome = null;
      try {
        outcome = el.play();
      } catch (err) {
        rt.bgm = { ...rt.bgm, state: `refused:${err?.message ?? err}` };
        return;
      }
      if (outcome && typeof outcome.then === 'function') {
        outcome.then(
          () => { if (rt.bgm.id === action.id) rt.bgm = { ...rt.bgm, state: 'playing' }; },
          (err) => {
            if (rt.bgm.id === action.id) rt.bgm = { ...rt.bgm, state: `refused:${err?.name ?? err?.message ?? err}` };
          },
        );
      } else {
        rt.bgm = { ...rt.bgm, state: 'playing' };
      }
      return;
    }
    if (action.bus === 1) { rt.playSfxEl(action, mix, src, file); return; }
    if (action.bus === 2) { rt.playVoiceEl(action, mix, src); return; }
    throw new Error(`rop5 audio: unknown bus ${String(action.bus)} (want 0/1/2)`);
  }

export function rop5TitleExecStop(rt, action) {
    if (action.bus === 1) {
      rt.rop5StopAndReleaseFxEntry(rt.fxEls, rt.elements, action.ch, rt.releaseAudioEl);
      return;
    }
    const el = action.bus === 0 ? rt.elements.get('bgm') : rt.voiceEls.get(action.ch);
    if (el && typeof el.pause === 'function') {
      try {
        el.pause();
      } catch { /* expected: best-effort boundary failure is ignored here */ }
    }
    if (action.bus === 0) rt.bgm = { ...rt.bgm, state: 'stopped' };
  }

export function rop5TitleExecVol(rt, action) {
    const el = action.bus === 0 ? rt.elements.get('bgm')
      : action.bus === 1 ? rt.fxEls.get(action.ch)?.el : rt.voiceEls.get(action.ch);
    if (el) rt.applyElementVolume(el, action.vol, rt.busOptVol(action.bus));
  }

export function rop5TitleExecVibAction(rt, action) {
    // PlayVib 0x10e79d mirror: guarded platform call, recorded either way.
    rt.lastAudio = { ...action };
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.vibrate === 'function') {
        nav.vibrate(action.t === 'vibStop' ? 0 : [action.p0 ?? 0, action.p1 ?? 0]);
      }
    } catch { /* expected: : navigator.vibrate refusal on restricted host; lastAudio record stands */ }
  }

export function rop5TitleExecDuckAction(rt, action) {
    rt.bgm = { ...rt.bgm, ducked: action.on };
    const fallbackVol = action.on ? rop5DuckVol(rt.reducer.ch[0]?.vol ?? 0) : (rt.reducer.ch[0]?.vol ?? 0);
    const bgmVol = Number.isInteger(action.vol) ? action.vol : fallbackVol;
    rt.applyElementVolume(rt.elements.get('bgm'), bgmVol, rt.reducer.opt.bg);
  }

export function rop5TitleExecAudioAction(rt, action, mix) {
    switch (action.t) {
      case 'play': rt.execPlay(action, mix); return;
      case 'stop': rt.execStop(action); return;
      case 'vol': rt.execVol(action); return;
      case 'optVol':
        rt.lastAudio = { ...action };
        rt.syncOptVolumes(action.which);
        return;
      case 'denied':
        rt.lastAudio = { ...action };
        return;
      case 'vibStart':
      case 'vibStop':
        rt.execVibAction(action);
        return;
      case 'duck':
        rt.execDuckAction(action);
        return;
      default:
        throw new Error(`rop5 audio: unknown action '${String(action.t)}'`);
    }
  }

export function rop5TitleExecActions(rt, actions, mix = false) {
    for (const action of actions) rt.execAudioAction(action, mix);
  }

export function rop5BindTitleMethods(rt) {
  rt.buildHiddenSet = rop5TitleBuildHiddenSet.bind(null, rt);
  rt.introIdWordOf = rop5TitleIntroIdWordOf.bind(null, rt);
  rt.titleIdWordOf = rop5TitleTitleIdWordOf.bind(null, rt);
  rt.buildTitleHandlers = rop5TitleBuildTitleHandlers.bind(null, rt);
  rt.activateTitleMount = rop5TitleActivateTitleMount.bind(null, rt);
  rt.enterForm = rop5TitleEnterForm.bind(null, rt);
  rt.startUp = rop5TitleStartUp.bind(null, rt);
  rt.preloadIntroSprite = rop5TitlePreloadIntroSprite.bind(null, rt);
  rt.beginClose = rop5TitleBeginClose.bind(null, rt);
  rt.process = rop5TitleProcess.bind(null, rt);
  rt.handlePreTitleInput = rop5TitleHandlePreTitleInput.bind(null, rt);
  rt.syncIntroMenuFromPlay = rop5TitleSyncIntroMenuFromPlay.bind(null, rt);
  rt.noteIntroKeypress = rop5TitleNoteIntroKeypress.bind(null, rt);
  rt.handleInput = rop5TitleHandleInput.bind(null, rt);
  rt.drawList = rop5TitleDrawList.bind(null, rt);
  rt.releaseAudioEl = rop5TitleReleaseAudioEl.bind(null, rt);
  rt.audioFile = rop5TitleAudioFile.bind(null, rt);
  rt.busOptVol = rop5TitleBusOptVol.bind(null, rt);
  rt.optGainOf = rop5TitleOptGainOf.bind(null, rt);
  rt.playGain = rop5TitlePlayGain.bind(null, rt);
  rt.tryPlayEl = rop5TitleTryPlayEl.bind(null, rt);
  rt.applyElementVolume = rop5TitleApplyElementVolume.bind(null, rt);
  rt.syncOptVolumes = rop5TitleSyncOptVolumes.bind(null, rt);
  rt.cleanupVoiceEl = rop5TitleCleanupVoiceEl.bind(null, rt);
  rt.playSfxEl = rop5TitlePlaySfxEl.bind(null, rt);
  rt.playVoiceEl = rop5TitlePlayVoiceEl.bind(null, rt);
  rt.dispatchAudio = rop5TitleDispatchAudio.bind(null, rt);
  rt.execPlay = rop5TitleExecPlay.bind(null, rt);
  rt.execStop = rop5TitleExecStop.bind(null, rt);
  rt.execVol = rop5TitleExecVol.bind(null, rt);
  rt.execVibAction = rop5TitleExecVibAction.bind(null, rt);
  rt.execDuckAction = rop5TitleExecDuckAction.bind(null, rt);
  rt.execAudioAction = rop5TitleExecAudioAction.bind(null, rt);
  rt.execActions = rop5TitleExecActions.bind(null, rt);
}
