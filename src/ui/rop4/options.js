/** GAME-PACK 4 (RoP4) OPTIONS screen state — the tap -> byte ->
 *  `FS_Option_Setting @0x8cc94` arm model for the `15_OPTION` frame
 *  (Option, frame 2 sub 27, ctor @0xbff30). Pure decisions over the
 *  `src/game/rop4/titleflow.js` byte writers; persistence stays host-owned
 *  (`src/game/rop4/boot.js` adapter `getOptions/setOptions/saveOptionsProfile`
 *  @0xbe70c mirror -> FS+0x12+i -> record).
 *
 *  The live-apply dispatcher is an 8-case PC+8 table (sub r2,r2,#1 @0x8ccc0,
 *  cmp #7 @0x8ccd0, addls @0x8ccd4, base @0x8ccdc, DEFAULT @0x8ccd8 ->
 *  @0x8cd0c return). Selector = the byte index:
 *   - selector 0 (level, byte 0 / FS+0x12): lands on the table DEFAULT —
 *     DEAD natively (binary-wide sole-caller scan: SM_SetBgmVolume/@0xc9368
 *     and SM_SetEffectVolume/@0xc9350 are each called ONCE, from readers of
 *     FS+0x13 / FS+0x14, never FS+0x12). The port mirrors that: the level
 *     byte paints, persists and NEVER applies — no volume path is invented.
 *   - selectors 1/2 (BGM/SFX): preview SFX 1682 iff the new value is 1
 *     (`mov r1,#0x690 @0x8cd94; add #2 @0x8cd98` -> 0x692, tail
 *     b SoundMgr::PlaySound @0xc9574 @0x8cdb4, bool=0 UI path @0xbf3e8/@0xbf458).
 *   - selector 3 (vibration): SoundMgr::Vibrate @0xc969c 500 ms
 *     (`mov r1,#0x1f4 @0x8cd44`, tail b @0x8cd58) iff value 1.
 *   - selectors 4..6 (speed toggles): default-return arms @0x8cce8-0xf0 = SILENT.
 *   - selector 7 (LCD): tail b FS_Option_Lcd_Setting @0x8cc7c @0x8cd2c (bool=0
 *     only — All_Setting's bool=1 never applies it); the ROW's tap path is the
 *     SelectPop confirm @0xbf4b4, whose arm words are NOT in the pinned
 *     fixture, so the tap FAILS CLOSED BY NAME (a labelled fallback is not a
 *     decode).
 *   - selector 8 (speed_point): `and r2,r3,#0xff; cmp r2,#4 @0x8cd60` then the
 *     halfword-table lookup -> b SDKConfig::setMaxFPS @0x6215c @0x8cd8c
 *     (>4 falls to the `[sp,#8]` word @0x8cd74). THE only selector that
 *     survives the bool=1 boot pass (FS_Option_All_Setting @0x8cdc4, 11-byte
 *     loop @0x8cdec, bound cmp #0xb000000 @0x8ce04). The fps VALUES table is
 *     not in the words, so the arm names the callee and gate and applies
 *     nothing browser-side (the {0..4} wraps @0xbf2e0/@0xbf2d8/@0xbf318 keep
 *     the value in-domain anyway).
 *   - selectors 9/10 (reset/toggle): silent stores (@0xbf360/@0xbf01c, @0xbf33c).
 *
 *  Wraps (IMMEDIATE gates): {0..4} level/slider — UP at 4 -> 0
 *  (`lsl #0x18 @0xbf0b0`, `cmp r2,#0x3000000 @0xbf0b4`, gt->0 @0xbf0bc),
 *  DOWN at 0 -> 4 (`cmp r2,#0 @0xbf400`, `movle r2,#4 @0xbf408`); toggles
 *  invert-over-{0,1} (`rsbs r3,r3,#1; movlo r3,#0 @0xbf3d8-0xdc` and the
 *  compare-swap `cmp r3,#0; movne 0; moveq 1 @0xbf45c-64`): 0 -> 1, any
 *  nonzero -> 0.
 *
 *  Back: commit `Option::OptionDataSave @0xbe70c` (mirrors +0x90+i ->
 *  FS_OptSetValue @0x8ce1c -> FS_SaveOptionData @0x8e398, 11-byte record)
 *  then pop to the CALLER frame: close arm @0xbf070 `mov r0,#3; mov r1,#2;
 *  bl ChangeFrame @0x97bc8` (verb 3 ReturnFrame @0x4a138); the page-back
 *  arm @0xbefd8 saves, falls to sub-page 0 and plays SFX 0x656 (@0xbf00c).
 *
 *  Browser-safe: no DOM, no audio execution (the arms are pure descriptors;
 *  firing SFX 1682 / vibration through the browser audio host stays the
 *  documented defect in tests/rop4-options-gauges-hud-faithful — the boot
 *  adapter deliberately applies no volume and no preview bytes-side).
 */
import {
  setRoP4OptionByte, toggleRoP4SoundOption, ROP4_OPTION_BYTES,
  sanitizeRoP4OptionRow, ROP4_OPTION_ROW_COUNT,
} from '../../game/rop4/titleflow.js';
import { ROP4_OPTION_DEFAULTS } from '../../game/rop4/save4.js';

/** The 11-byte fresh-device row (FS_OptSetFirstValue @0x8e44c defaults,
 *  pinned equal to the native stores by rop4-options-gauges-hud-faithful). */
export const ROP4_OPTIONS_FRESH = Object.freeze([...ROP4_OPTION_DEFAULTS]);

/** Byte index -> FS_Option_Setting selector + live arm (null = silent/
 *  DEFAULT-return; `dead` marks the level byte's proven audio-deadness). */
export const ROP4_OPTIONS_ARMS = Object.freeze(ROP4_OPTION_BYTES.map((spec) => Object.freeze({
  index: spec.index,
  selector: spec.index,
  fs: spec.fs,
  range: spec.range,
  live: spec.live,
  arm: (() => {
    switch (spec.index) {
      case 0: return Object.freeze({
        kind: 'dead',
        via: 'FS_Option_Setting selector 0 -> table DEFAULT (@0x8ccd8 -> @0x8cd0c return)',
        note: 'level byte FS+0x12 has NO audio reader: SM_SetBgmVolume/@0xc9368 and SM_SetEffectVolume/@0xc9350 have exactly one caller each (@0xc94f0/@0xc9478) reading FS+0x13/FS+0x14 — painted + persisted, never heard; the port assigns no volume path',
      });
      case 1:
      case 2: return Object.freeze({
        kind: 'preview', sfx: 1682, iff: 'value == 1 (bool=0 UI path)',
        via: spec.index === 1 ? '@0xbf3ac frame0 -> bl @0xbf3ec (selector r8==1)' : '@0xbf430 frame1 -> mov r2,#2 @0xbf470 -> bl @0xbf474',
        arm: '@0x8cd90: mov #0x690 @0x8cd94 + add #2 @0x8cd98 = 1682, ldr r0,[r0,#0xb0], b SoundMgr::PlaySound @0xc9574 @0x8cdb4',
      });
      case 3: return Object.freeze({
        kind: 'vibrate', ms: 500, iff: 'bool==0 && value==1',
        via: '@0xbef84 -> mov r2,#3 @0xbefc8 -> bl @0xbefcc',
        arm: '@0x8cd30: mov r1,#0x1f4 @0x8cd44 = 500 ms, tail b SoundMgr::Vibrate @0xc969c @0x8cd58',
      });
      case 4:
      case 5:
      case 6: return Object.freeze({
        kind: 'silent',
        via: `selector ${spec.index} -> FS_Option_Setting default-return arms @0x8cce8-0xf0`,
      });
      case 7: return Object.freeze({
        kind: 'lcd-unconfirmed',
        via: 'SelectPop confirm @0xbf4b4 (compare-and-apply @0xbf544, bl @0xbf578, commit @0xbf6a8) — arm words not in the pinned fixture',
        arm: 'selector 7 slot @0x8ccf4 -> @0x8cd18: bool==0 -> tail b FS_Option_Lcd_Setting @0x8cc7c @0x8cd2c (bool=1 never applies it)',
        failClosed: 'LCD tap fails closed by name (a labelled fallback is not a decode)',
      });
      case 8: return Object.freeze({
        kind: 'maxfps',
        via: 'slider up @0xbf2d8 / down @0xbf318 -> selector 8',
        arm: '@0x8cd5c: and/cmp #4 @0x8cd60, halfword table ldrsh [r3,#-0xc] @0x8cd88, b SDKConfig::setMaxFPS @0x6215c @0x8cd8c (>4 fallback word @0x8cd74); the ONLY selector live under the bool=1 boot pass (All_Setting @0x8cdc4)',
        valueTable: 'fps halfwords @0x8cd80 pool not pinned in words.json — callee named, value unapplied browser-side',
      });
      default: return Object.freeze({
        kind: 'silent',
        via: `selector ${spec.index} -> FS_Option_Setting table DEFAULT @0x8cd0c (return)`,
      });
    }
  })(),
})));

/** Native release-frame map for the row components (Option::onReleasedComponent
 *  @0xbee4c arms; sound frames @0xbf08c-@0xbf0a8, speed @0xbf284, vibration
 *  @0xbef84, slider-page frames @0xbef5c dispatch slots 0..3). */
export const ROP4_OPTIONS_TAPS = Object.freeze({
  '8:0': Object.freeze({ action: 'bgm', byte: 1, wrap: 'toggle', via: '@0xbf3ac' }),
  '8:1': Object.freeze({ action: 'sfx', byte: 2, wrap: 'toggle', via: '@0xbf430' }),
  '8:2': Object.freeze({ action: 'level-down', byte: 0, wrap: '0..4-down', via: '@0xbf3f8 (cmp #0 @0xbf400, movle #4 @0xbf408)' }),
  '8:3': Object.freeze({ action: 'level-up', byte: 0, wrap: '0..4-up', via: '@0xbf0ac (cmp #0x3000000 @0xbf0b4)' }),
  '11:0': Object.freeze({ action: 'speed0', byte: 4, wrap: 'toggle', via: '@0xbf284 frame 0 -> byte idx 4' }),
  '11:1': Object.freeze({ action: 'speed1', byte: 5, wrap: 'toggle', via: '@0xbf284 frame 1 -> byte idx 5' }),
  '11:2': Object.freeze({ action: 'speed2', byte: 6, wrap: 'toggle', via: '@0xbf284 frame 2 -> byte idx 6' }),
  '12:0': Object.freeze({ action: 'vibrate', byte: 3, wrap: 'toggle', via: '@0xbef84' }),
  'slider:0': Object.freeze({ action: 'reset-off', byte: 9, wrap: 'set-0', via: '@0xbf360' }),
  'slider:1': Object.freeze({ action: 'toggle-flag', byte: 10, wrap: 'toggle', via: '@0xbf33c' }),
  'slider:2': Object.freeze({ action: 'slider-down', byte: 8, wrap: '0..4-down', via: '@0xbf318' }),
  'slider:3': Object.freeze({ action: 'slider-up', byte: 8, wrap: '0..4-up', via: '@0xbf2d8' }),
  'lcd:0': Object.freeze({ action: 'lcd', byte: 7, wrap: 'toggle', via: '@0xbf4b4 SelectPop confirm — FAILS CLOSED (arm words not pinned)' }),
});

const FAIL = 'rop4 options screen:';

function needBytes(bytes) {
  try {
    return sanitizeRoP4OptionRow(bytes);
  } catch {
    throw new RangeError(`${FAIL} taps take the native ${ROP4_OPTION_ROW_COUNT}-byte option row (FS+0x12 view)`);
  }
}

/** The native invert-over-{0,1} (`rsbs/movlo`, compare-swap form): 0 -> 1,
 *  any nonzero -> 0 (the {0,1} domain keeps that a strict flip). */
export function roP4OptionInvert(v) {
  return v === 0 ? 1 : 0;
}

/** {0..4} wrap gates, UP (`> 3 -> 0 @0xbf0b4/@0xbf0bc`) and DOWN
 *  (`== 0 -> 4 @0xbf400/@0xbf408`). */
export function roP4OptionWrapUp(v) {
  return v > 3 ? 0 : v + 1;
}
export function roP4OptionWrapDown(v) {
  return v === 0 ? 4 : v - 1;
}

/** Apply one named action to the row: returns the next row plus the selector
 *  arm the native FS_Option_Setting would run (pure — nothing is "applied"
 *  to audio here; the dead/silent arms apply nothing natively either). */
export function applyRoP4OptionAction(action, bytes) {
  const row = needBytes(bytes);
  const tap = Object.values(ROP4_OPTIONS_TAPS).find((t) => t.action === action) ?? null;
  if (!tap) throw new RangeError(`${FAIL} unknown option action ${String(action)} (fail closed — no labelled fallback)`);
  if (tap.action === 'lcd') {
    throw new Error(`${FAIL} the LCD row (byte 7, FS+0x19) rides the SelectPop confirm @0xbf4b4 — its arm words are not pinned in tests/fixtures/rop4-options-gauges-hud-faithful/words.json, so the tap FAILS CLOSED by name (selector 7's callee FS_Option_Lcd_Setting @0x8cc7c is documented, never guessed)`);
  }
  let next;
  switch (tap.wrap) {
    case 'toggle':
      next = tap.byte === 1 || tap.byte === 2
        ? toggleRoP4SoundOption(row, tap.byte === 1 ? 'bgm' : 'sfx')
        : setRoP4OptionByte(row, tap.byte, roP4OptionInvert(row[tap.byte]));
      break;
    case '0..4-up':
      next = setRoP4OptionByte(row, tap.byte, roP4OptionWrapUp(row[tap.byte]));
      break;
    case '0..4-down':
      next = setRoP4OptionByte(row, tap.byte, roP4OptionWrapDown(row[tap.byte]));
      break;
    case 'set-0':
      next = setRoP4OptionByte(row, tap.byte, 0);
      break;
    default:
      throw new RangeError(`${FAIL} action ${action} has no pinned wrap gate`);
  }
  const arm = ROP4_OPTIONS_ARMS[tap.byte];
  const fired = (() => {
    if (arm.arm.kind === 'preview') return next[tap.byte] === 1 ? { sfx: arm.arm.sfx, via: arm.arm.arm } : null;
    if (arm.arm.kind === 'vibrate') return next[tap.byte] === 1 ? { ms: arm.arm.ms, via: arm.arm.arm } : null;
    if (arm.arm.kind === 'dead' || arm.arm.kind === 'silent') return null;
    if (arm.arm.kind === 'maxfps') {
      return { callee: '@0x6215c', value: next[tap.byte], gate: '0..4 @0x8cd60', note: arm.arm.valueTable };
    }
    return null;
  })();
  return Object.freeze({
    action,
    byte: tap.byte,
    selector: tap.byte,
    via: tap.via,
    value: next[tap.byte],
    bytes: Object.freeze(next),
    arm: arm.arm,
    fired,
    persisted: true,
    persistVia: 'OptionDataSave @0xbe70c -> FS_OptSetValue @0x8ce1c -> FS_SaveOptionData @0x8e398 (port: the boot.js byte adapter + saveOptionsProfile)',
  });
}

/** Tap by the native (comp, frame) pair (the onReleasedComponent release
 *  dispatch). Unknown pairs and off-page taps return null — never a guess. */
export function roP4OptionsCompTap(comp, frame, bytes) {
  const tap = ROP4_OPTIONS_TAPS[`${comp}:${frame}`] ?? null;
  if (!tap) return null;
  return applyRoP4OptionAction(tap.action, bytes);
}

/** Back/close: commit the mirrors, pop to the CALLER frame (verb 3
 *  ReturnFrame @0x4a138 via `ChangeFrame(3,2) @0xbf070`). The caller rides
 *  the mount (title MenuFrame (1,0) or the in-game GameFrame menu). */
export function roP4OptionsBack(bytes, { caller = 'title-menu' } = {}) {
  const row = needBytes(bytes);
  return Object.freeze({
    action: 'back',
    bytes: Object.freeze([...row]),
    commit: { via: 'OptionDataSave @0xbe70c (loop i=0..10, @0xbe734/@0xbe744, tail b FS_SaveOptionData @0x8e398 @0xbe760)' },
    returnTo: caller === 'ingame-menu'
      ? { verb: 3, screen: 'GameFrame', via: 'ReturnFrame @0x4a138 pops to the caller frame (SelectSystemMenu @0x97204 pushed (2,27))' }
      : { verb: 3, screen: 'MenuFrame', frame: 1, sub: 0, via: 'close arm @0xbf070 ChangeFrame(3,2) -> ReturnFrame @0x4a138 pops to the title MenuFrame (1,0)' },
    sfx: 0x656,
    sfxVia: 'page-back arm @0xbefd8: mov r1,#0x650 @0xbf00c + add #6 (SFX 0x656)',
  });
}

/**
 * Options open/close audio intent — the `Option` frame's BGM silence/restore
 * arms as a host-consumable effect (feed it to the pack-4 audio host's
 * `consumeEffects`; the `app.js` mount is the sibling-owned seam, DIFF'd in
 * `.analysis/rop4/spec-content/audio-fix.md`).
 *
 *  - `phase:'open'`, caller `'ingame-menu'`: `Option::Init @0xbfca8` reads the
 *    in-game flag `ldrb r2,[r3,#0xa] @0xbfda0`; non-zero -> `bl
 *    SoundMgr::StopSound @0xc9570 @0xbfdb0` — the BGM is silenced while the
 *    screen is open. The title options screen has the flag 0 and keeps the
 *    title BGM.
 *  - `phase:'close'`, caller `'ingame-menu'`: `Option::onReleasedComponent
 *    @0xbee4c` close arms `@0xbf078`/`@0xbf5bc` tail to `GameFrame::
 *    PlayGameBgMusic @0x945ec`, which reads `[EventMgr+7]` (the last raw op108
 *    request, `ldrsb r1,[r0,#7] @0x94604`) and replays `id + 0x63c` from the
 *    start with loop 1. This is the LAST-REQUESTED track, unlike the op108
 *    `100` arm (this scene's default).
 *
 *  Same semantics as the pack-3 fix (stop on open, reload the last requested
 *  track from the start on close); the one difference is the restore source:
 *  pack 4 keys off the raw `[EventMgr+7]` s8 with no 100/negative special
 *  case, so a request of 100 or a negative value resolves out of the BGM
 *  namespace and is dropped, exactly as `IsBGSound @0xc90e0` does.
 */
export function roP4OptionsAudio({ phase, caller = 'title-menu' } = {}) {
  if (caller !== 'ingame-menu') return null;
  if (phase === 'open') {
    return Object.freeze({ type: 'soundStop', via: 'Option::Init @0xbfdb0 (in-game BGM silence)' });
  }
  if (phase === 'close') {
    return Object.freeze({ type: 'bgm', mode: 'lastRequested', bgmId: null, via: 'PlayGameBgMusic @0x945ec' });
  }
  throw new RangeError(`${FAIL} options audio phase must be 'open' or 'close', got ${String(phase)}`);
}
