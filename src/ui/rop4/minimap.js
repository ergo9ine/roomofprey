/** RoP4 (game pack 4) MINIMAP touch — the MiniMap frame (2,15).
 *
 *  Pure host-side controller over the paint plan; no DOM, no VM import, no
 *  image handling. Every verb mirrors one native arm:
 *
 *  - `MiniMap::onReleasedComponent @0xb4290`: `cmp r1,#0xc @0xb4298` —
 *    ONLY comp 12 (`00_c_close`, runtime rect (310,0,28,30) at 400x240) is
 *    armed; every other released component falls through the pop-return
 *    `@0xb42ac` and is SILENTLY DROPPED. Rooms are not tappable (no move,
 *    no event); floors are not tappable (no map switch) — tapping a room or
 *    the floor strip is a no-op here exactly as on the guest.
 *  - Comp-12 arm @0xb42b0: `UI_SetComponentActivated(9,0)` / `(11,0)` /
 *    `(12,0)` (hides the map chrome + close while the motion runs),
 *    `UI_SetComponentAction(8, 0xe)` @0xb42b0-@0xb42ec (close motion on the
 *    `06_map_bg` comp), then `SoundMgr::PlaySound(0x652)` @0xb42f4-@0xb430c
 *    (mov r1,#0x650 / add #2 -> 1618), then a TAIL branch to the common
 *    touch-reset @0x97d98 — NO ChangeFrame in the release itself.
 *  - `MiniMap::UI_OnSpriteEndFrame @0xb4214`: gates on comp 8
 *    (`cmp r1,#8 @0xb4214`); motion 0xd (show) activates comps 9/11/12 and
 *    transitions comp 8 action 0xd -> 1 (which OPENs PostRender @0xb438c);
 *    motion 0xe (close) sets r0=3/r1=2 and branches to
 *    `GameImpl::ChangeFrame @0x97bc8 @0xb4248` — `ChangeFrame(3, 2)` is
 *    verb 3 `BaseFrame::ReturnFrame` POP @0x4a138 (framemgr frame-1 = 2),
 *    the same verb as Inventory's CloseInven, NOT the hub's verb 4.
 *  - The show/stamp pair lives in Init (open), not here: the visited stamp
 *    `SetMiniMapSwitch(curRoomId, 1) @0x92dfc` @0xb4804 and its mission-19
 *    tail are VM/host wiring (.analysis/rop4/spec-content/minimap-build.md
 *    §6) — this module never touches the bank.
 */

import {
  buildRoP4MinimapPage,
  hitRoP4Minimap,
} from '../../render/rop4/minimap.js';

/** Close SFX 0x652 (`mov r1,#0x650 @0xb42f4` / `add r1,r1,#2 @0xb42f8`),
 *  = 1618 — the same id the submenu press tail @0x946cc plays. */
export const ROP4_MINIMAP_SFX = Object.freeze({
  close: 1618,
  closeAddr: 'SoundMgr::PlaySound @0xc9574 (@0xb430c)',
});

/** Motions on comp 8 (`06_map_bg`): 0xd show (Init @0xb48b0), 0xe close
 *  (release arm @0xb42e4). Sprite-end @0xb4214 consumes both. */
export const ROP4_MINIMAP_MOTIONS = Object.freeze({ show: 0xd, close: 0xe });

/** POP verb pair: ChangeFrame(3, 2) — verb 3 ReturnFrame @0x4a138. */
export const ROP4_MINIMAP_POP = Object.freeze({
  verb: 3,
  sub: 2,
  via: 'UI_OnSpriteEndFrame (8, 0xe): mov r0,#3 @0xb423c / mov r1,#2 @0xb4240 / b ChangeFrame @0x97bc8 @0xb4248',
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 minimap controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the minimap machine. `tables` = { table9, table10 } parses (paint
 * plan input; the controller never reads the visited bank — effect, not
 * state); `sfx(id)` / `changeFrame(verb, sub)` = host seams (absent seams
 * still return the record, they just do not play/switch); `comp8Action`
 * starts at the Init-armed 0xd (show) — the host flips it when the motion
 * end fires.
 */
export function createRoP4MinimapController({ roomId, saveByte4 = 0, tables, sfx = null, changeFrame = null, comp8Action = 0xd } = {}) {
  if (!Number.isInteger(roomId) || roomId < 0 || roomId > 74) {
    throw new RangeError(`rop4 minimap controller: roomId ${String(roomId)} outside 0..74 (curRoomId [g_pGame+4] @0xb47d4)`);
  }
  if (!tables || !tables.table9 || !tables.table10) {
    throw new RangeError('rop4 minimap controller: tables {table9, table10} required (the staged df1591_0/df1592_0 parses) — the plan never runs on invented data');
  }
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  let action = comp8Action; // comp 8 action register (@0x492b0/@0x492e4 on the native)
  const state = { activated: { 9: true, 11: true, 12: true }, popping: false };

  const driver = {
    comp8Action: () => action,
    snapshot() {
      return Object.freeze({
        roomId, saveByte4, comp8Action: action, popping: state.popping,
        activated: Object.freeze({ ...state.activated }),
      });
    },
    plan(display) {
      return buildRoP4MinimapPage({ w: display?.w, h: display?.h, roomId, saveByte4, tables, comp8Action: action });
    },

    /** One tap: only comp 12 answers; everything else is the @0xb42ac
     *  pop-return drop (rooms/floors are not tappable — a NO-OP record). */
    tap(x, y, display) {
      const hit = hitRoP4Minimap(driver.plan(display), x, y);
      if (!hit) {
        return {
          action: 'none',
          hit: null,
          via: 'onReleasedComponent @0xb4290: cmp r1,#0xc @0xb4298 fails -> pop-return @0xb42ac silently drops (rooms do NOT move the player, floors do NOT switch maps)',
        };
      }
      // Native two-step: the release arms motion 0xe; the pop fires at the
      // sprite end (8, 0xe). The port drives both in one tap so the host
      // sees the net effect — { action: 'pop' } — through the seams.
      const armed = driver.close();
      const pop = driver.spriteEnd(8, ROP4_MINIMAP_MOTIONS.close);
      return Object.freeze({ ...pop, armed: Object.freeze({ ...armed, sfx: undefined }), sfx: armed.sfx });
    },

    /** Comp 12 arm @0xb42b0: hide 9/11/12, action(8, 0xe), SFX 0x652. No
     *  ChangeFrame here (the POP waits for the motion, @0xb4214). */
    close() {
      state.activated[9] = false; // UI_SetComponentActivated(9,0) @0xb42b8
      state.activated[11] = false; // (11,0) @0xb42c8
      state.activated[12] = false; // (12,0) @0xb42d8
      action = ROP4_MINIMAP_MOTIONS.close; // UI_SetComponentAction(8, 0xe) @0xb42e0-@0xb42ec
      play?.(ROP4_MINIMAP_SFX.close); // 0x652 @0xb42f4-@0xb430c
      return {
        action: 'close-motion',
        comp: 12,
        motion: ROP4_MINIMAP_MOTIONS.close,
        sfx: ROP4_MINIMAP_SFX.close,
        via: 'MiniMap::onReleasedComponent comp 12 @0xb42b0: Activated(9/11/12,0) + Action(8,0xe) @0xb42ec + SFX 0x652 @0xb430c, tails @0x97d98 (touch reset) with NO ChangeFrame',
      };
    },

    /** `MiniMap::UI_OnSpriteEndFrame @0xb4214`: (8,0xd) show-complete ->
     *  activate 9/11/12 and flip the action to 1 (opens PostRender);
     *  (8,0xe) close-complete -> ChangeFrame(3,2) = verb-3 POP. */
    spriteEnd(comp, motion) {
      if (comp !== 8) return { action: 'none', via: 'UI_OnSpriteEndFrame @0xb4214 cmp r1,#8 fails -> ignore' };
      if (motion === ROP4_MINIMAP_MOTIONS.show) {
        state.activated[9] = true;
        state.activated[11] = true;
        state.activated[12] = true;
        action = 1; // the PostRender gate input @0xb438c becomes open
        return { action: 'shown', comp: 8, motion, comp8Action: action, via: 'UI_OnSpriteEndFrame (8,0xd) @0xb422c-@0xb4238: activate 9/11/12, action 0xd -> 1' };
      }
      if (motion === ROP4_MINIMAP_MOTIONS.close) {
        state.popping = true;
        change?.(ROP4_MINIMAP_POP.verb, ROP4_MINIMAP_POP.sub);
        return {
          action: 'pop',
          verb: ROP4_MINIMAP_POP.verb,
          sub: ROP4_MINIMAP_POP.sub,
          semantics: 'pop (ReturnFrame @0x4a138 to the pushing parent — the room)',
          via: ROP4_MINIMAP_POP.via,
        };
      }
      return { action: 'none', via: `UI_OnSpriteEndFrame: motion ${String(motion)} is neither 0xd nor 0xe -> ignore` };
    },
  };
  return driver;
}
