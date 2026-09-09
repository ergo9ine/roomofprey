/** RoP4 (game pack 4) SYSTEM MENU touch + state — GameFrame state 4
 *  (`SelectSystemMenu @0x97128`, the `06_system` rows + `03_i_btn_back`).
 *
 *  Pure host-side controller over the committed plan (render/rop4/systemmenu.js):
 *  no DOM, no VM import, no image handling. Every verb mirrors one PC+8 arm of
 *  `SelectSystemMenu` (table base `0x9714c`); the host owns mounting (the
 *  app.js DIFF routes each action to its frame), SFX playback through the
 *  `sfx` seam and the `gates` cells read live from the session (`menuByte4`
 *  == gd+0x187B, the fourth checkpoint menuBytes byte — read, never baked).
 *
 *  Tap table (all addresses `libroomofprey4.arm32`):
 *  - row 0 (frame 0, @0x9714c->@0x971d0): Save — gate [gd+0x187b]==0 @0x971e4;
 *    pass -> ChangeFrame(2,28) @0x97258 (SelSaveSlotFrame); CLOSED -> @0x971f8
 *    SetMenuLockPop @0x95228 (false-arg: custom text slot GetText(0x10)
 *    @0x952f8 -> [r4+0xd4] @0x95310, pool texts GetText(0x15) '저장 불가능'
 *    @0x9529c / GetText(0xc) '사용 불가능 메뉴' @0x952e8, drawn @0x950ec via
 *    @0x7c6d8, freed @0x94bec) -> action 'lock-popup'.
 *  - row 1 (@0x97150->@0x971fc): Option -> ChangeFrame(2,27) @0x97204 +
 *    [GameApp+9]:=0. The port mount is showOptionsScreen('ingame-menu') —
 *    the options screen's committed in-game source (ui/rop4/options.js
 *    roP4OptionsBack caller==='ingame-menu' return-to-GameFrame arm @0x97204).
 *  - row 2 (@0x97154->@0x9721c): Help -> ChangeFrame(2,25) @0x97228.
 *  - row 3 (@0x97158->@0x9722c): Title -> StopSound @0xc9570 @0x97238 +
 *    ChangeFrame(1,0) @0x97244 (MenuFrame / the title flow).
 *  - comp 17 (@0x9715c->@0x97160): Back -> SetGFState(3) @0x97190 + SFX 1622
 *    @0x975b8 + BGM resume. PORT NOTE: the port has no room-tap state-3 exit
 *    (the host latch owns overlay close), so the mount maps back to PLAY
 *    through CHARMENU_CLOSE_DISPATCH_ROP4 (app.js DIFF, §6) — action 'back'.
 *  - Release sounds: rows SFX 1618 @0x97578, back SFX 1622 @0x975b8 (the
 *    press-table 0x652 highlight belongs to the host chrome pass).
 */

import {
  buildRoP4SystemMenuPage,
  hitRoP4SystemMenu,
  SYSTEM_MENU_BACK_ROP4,
  SYSTEM_MENU_SFX_ROP4,
  SYSTEM_MENU_ROWS_ROP4,
} from '../../render/rop4/systemmenu.js';

/** Per-action dispatch words (the tap publication the host routes on). */
export const ROP4_SYSTEM_MENU_DISPATCH = Object.freeze({
  save: 'system-menu:save',
  options: 'system-menu:options',
  help: 'system-menu:help',
  title: 'system-menu:title',
  back: 'system-menu:back',
  lock: 'system-menu:lock-popup',
  miss: 'parked:system-menu',
});

/** Menu-lock popup text ids (t_ko bank strings staged at data/t_ko.json). */
export const ROP4_SYSTEM_MENU_LOCK_TEXT_ROP4 = Object.freeze({
  save: 0x15, // '저장 불가능' (GetText @0x9529c)
  generic: 0xc, // '사용 불가능 메뉴' (GetText @0x952e8)
  custom: 0x10, // false-arg custom slot -> [r4+0xd4] (@0x952f8/@0x95310)
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 system menu controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the state-4 machine. `gates` carries the LIVE cells
 * (`{ menuByte4 }`); `sfx(id)` / `changeFrame(verb, sub)` are host seams.
 */
export function createRoP4SystemMenuController({ gates = null, sfx = null, changeFrame = null, audio = null } = {}) {
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  const emitAudio = isSeam(audio, 'audio');

  const driver = {
    /** Plan at the LIVE display halves (render module owns geometry). */
    plan(display) {
      return buildRoP4SystemMenuPage({ w: display?.w, h: display?.h, gates });
    },

    snapshot() {
      return Object.freeze({ state: 4, gates: gates ? { ...gates } : null });
    },

    /** One tap at the live halves: resolve the comp under (x,y), dispatch. */
    tap(x, y, display) {
      const plan = driver.plan(display);
      const hit = hitRoP4SystemMenu(plan, x, y);
      if (!hit) return { action: 'miss', dispatch: ROP4_SYSTEM_MENU_DISPATCH.miss, hit: null };
      if (hit.kind === 'back') return driver.tapBack();
      return driver.tapRow(hit.row);
    },

    /** Row arm. Save with a CLOSED gate raises the lock popup (@0x971f8 ->
     *  SetMenuLockPop @0x95228) instead of opening the frame. */
    tapRow(row) {
      const spec = SYSTEM_MENU_ROWS_ROP4[row];
      if (!spec) throw new RangeError(`tapRow: row ${String(row)} outside SelectSystemMenu 0..3`);
      if (spec.gate) {
        const v = gates && Number.isInteger(gates[spec.gate.lane]) ? gates[spec.gate.lane] : null;
        const closed = v !== null && !(spec.gate.passWhen === 'zero' ? v === 0 : v !== 0);
        if (closed) {
          play?.(SYSTEM_MENU_SFX_ROP4.row);
          return {
            action: 'lock-popup',
            row: spec.row,
            comp: 13,
            dispatch: ROP4_SYSTEM_MENU_DISPATCH.lock,
            gate: { cell: spec.gate.cell, lane: spec.gate.lane, value: v, readAddr: spec.gate.readAddr },
            textIds: ROP4_SYSTEM_MENU_LOCK_TEXT_ROP4,
            popup: 'SetMenuLockPop @0x95228 @0x971f8 (draw @0x950ec via @0x7c6d8, free @0x94bec; [frame+0xa9]:=1 @0x95248)',
            sfx: SYSTEM_MENU_SFX_ROP4.row,
            via: `SelectSystemMenu(0) gate fail @0x971e4 -> @0x971f8 (frame stays state 4)`,
          };
        }
      }
      play?.(SYSTEM_MENU_SFX_ROP4.row); // SFX 1618 @0x97578 (row release)
      change?.(spec.changeFrame[0], spec.changeFrame[1]);
      const record = {
        action: ['save', 'options', 'help', 'title'][spec.row],
        row: spec.row,
        comp: 13,
        label: spec.label,
        verb: spec.changeFrame[0],
        frame: spec.changeFrame[1],
        dispatch: {
          [0]: ROP4_SYSTEM_MENU_DISPATCH.save,
          [1]: ROP4_SYSTEM_MENU_DISPATCH.options,
          [2]: ROP4_SYSTEM_MENU_DISPATCH.help,
          [3]: ROP4_SYSTEM_MENU_DISPATCH.title,
        }[spec.row],
        sfx: SYSTEM_MENU_SFX_ROP4.row,
        via: `SelectSystemMenu(${spec.selIndex}) @${spec.target.toString(16)} -> ChangeFrame(${spec.changeFrame}) @${spec.changeAddr.toString(16)} (SFX 0x652 @0x97578)`,
      };
      if (spec.row === 1) record.optionsSource = 'ingame-menu'; // showOptionsScreen('ingame-menu') — roP4OptionsBack caller arm
      if (spec.row === 3) record.stopSound = 'SoundMgr::StopSound @0xc9570 @0x97238';
      if (spec.extra) record.extra = spec.extra;
      return record;
    },

    /** Comp 17 -> SelectSystemMenu(4): SetGFState(3) @0x97190, SFX 1622
     *  @0x975b8 + `GameFrame::PlayGameBgMusic @0x945ec` (@0x975d8). The port
     *  mount finishes the overlay to PLAY (no native room-tap exit exists in
     *  the port latch — app DIFF). The row arms (@0x97578) play SFX 1618 but
     *  do NOT restore — they land on @0x97d98; only the back arm restores. */
    tapBack() {
      play?.(SYSTEM_MENU_SFX_ROP4.back);
      // `@0x975d8 bl GameFrame::PlayGameBgMusic @0x945ec`: replay the last
      // requested BGM (`[EventMgr+7] + 0x63c`) from the start, loop 1.
      emitAudio?.(Object.freeze({ type: 'bgm', mode: 'lastRequested', bgmId: null, via: 'PlayGameBgMusic @0x945ec' }));
      return {
        action: 'back',
        comp: SYSTEM_MENU_BACK_ROP4.comp,
        selIndex: SYSTEM_MENU_BACK_ROP4.selIndex,
        dispatch: ROP4_SYSTEM_MENU_DISPATCH.back,
        nativeState: 'SetGFState(3) @0x97190 (back to the in-game HUD strip)',
        portHost: 'the host maps back to PLAY: overlay latch closes via CHARMENU_CLOSE_DISPATCH_ROP4 (app.js DIFF — the port HUD has no separate state-3 stay-open; dismissing the chrome IS the visible exit)',
        sfx: SYSTEM_MENU_SFX_ROP4.back,
        restore: { type: 'bgm', mode: 'lastRequested', via: 'GameFrame::PlayGameBgMusic @0x945ec @0x975d8' },
        via: SYSTEM_MENU_BACK_ROP4.via,
      };
    },
  };
  return driver;
}
