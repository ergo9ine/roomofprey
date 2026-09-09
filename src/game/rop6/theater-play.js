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

/** Create a player over one scene's scripts (in vec order). step()
 *  runs until the next wait or end; tap() releases a print wait.
 *  Events are plain { t, ci, args, ri } for the host to render. */
export function createRoP6TheaterPlay(scripts) {
  const rows = scripts.slice();
  let pc = 0;
  let wait = null; // { kind: 'print', ri } | { kind: 'ticks', n, ri } | null
  let done = false;
  return {
    get pc() { return pc; },
    get waiting() { return wait ? { ...wait } : null; },
    get finished() { return done; },
    tap() {
      if (wait && wait.kind === 'print') {
        const ev = { t: 'printAdvance', ci: wait.ci, args: [], ri: wait.ri };
        wait = null;
        return [ev];
      }
      return [];
    },
    step() {
      const out = [];
      if (done) return out;
      if (wait && wait.kind === 'ticks') {
        wait.n -= 1;
        if (wait.n <= 0) wait = null;
        else return out;
      }
      if (wait && wait.kind === 'print') return out;
      while (pc < rows.length) {
        const row = rows[pc];
        pc += 1;
        const r = roP6TheaterPlayExpand(row);
        if (r.refusal) {
          out.push({ t: 'refusal', ci: row.ci, args: [], ri: row.ri, refusal: r.refusal });
          continue;
        }
        out.push(r.event);
        const op = roP6TheaterPlayOp(row.ci);
        if (op.wait === 'print') {
          wait = { kind: 'print', ci: row.ci, ri: row.ri };
          break;
        }
        if (op.wait === 'ticks') {
          let n = Number(row.params[0]);
          if (!Number.isFinite(n) || n < 0) n = 0;
          n = Math.trunc(op.event === 'delaySec' ? n * ROP6_THEATER_TICKS_PER_SECOND : n);
          if (n > 0) {
            wait = { kind: 'ticks', n, ci: row.ci, ri: row.ri };
            break;
          }
        }
      }
      if (pc >= rows.length && !wait) done = true;
      return out;
    },
  };
}
