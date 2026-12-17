/** Harness for the S04 round-2 review pins: executes the EXACT production
 *  host functions that continue an input-only repaint.
 *
 *  The reviewed defect lives in the host continuation after a player key:
 *  `rop3WaitKeySync` / `routeRoP3LogicalTap` call `rop3AdvanceDialogueTap`
 *  (EventMgr_keyPressedInTextBox @0x48c0c state mutation only) and then
 *  `rop3RepaintAfterTap`, which paints the room through
 *  `rop3PaintRoomAndDialogue`. Native @0x48c88-@0x48c90 (reveal) and
 *  @0x48c84 (close -> EventMgr_initTextBox @0x48b8c) do not call Render,
 *  Map_procMovingCamera (@0x4c018/@0x4c250) or Map_drawMap's object step
 *  (@0x83c1c-@0x83c48); those belong to the next timer frame.
 *
 *  This helper installs the real modular Pack-3 host stack
 *  (`installRop3HostStack`) over the caller's live boot facade, so the
 *  continuation is the production lane (`host/input-router.js` +
 *  `host/room-paint.js` + `host/world-input.js`), never a re-typed or
 *  source-sliced copy. Pixel/observer seams the review does not cover
 *  (HUD band art, VM/room-stat publishing, catalog strings) are no-ops so the
 *  repaint pin stays isolated.
 */

import { createRop3HostContext } from './rop3-host-test-harness.js';

/**
 * @param {any} boot live `createRoP3Boot` facade (`rop3.session` is the VM)
 * @returns {any}
 */
export function createRoP3RepaintHost(boot) {
  const { c } = createRop3HostContext({
    rop3: boot,
    cOverrides: {
      // The repaint suites assert pixels/session state only: the HUD band art
      // pipeline, VM/room-stat publication and catalog labels stay inert.
      ensureRoP3HostArt: async () => null,
      paintRoP3HudBandFromLoop: async () => {},
      publishRoP3RoomStats: () => {},
      publishRoP3VmState: () => {},
      rop3ShellCatalog: () => null,
      rop3ShellText: () => '',
      syncRoP3SelectMount: () => {},
      drainRoP3Audio: () => {},
    },
  });

  const rawPaint = c.rop3PaintRoomAndDialogue;
  /**
   * Preserve the committed harness contract around the production paint:
   * one `_hostFrameSeq` per animated frame, and an `elapsedMs` override that
   * reaches boot's held-frame clock exactly once.
   * @param {string} text
   * @param {any} opts
   * @returns {Promise<void>}
   */
  const rop3PaintRoomAndDialogue = async (text, opts) => {
    const session = c.rop3?.session;
    if (opts?.animate !== false && session) {
      session._hostFrameSeq = (session._hostFrameSeq ?? 0) + 1;
    }
    if (opts?.elapsedMs !== undefined && session) {
      const origHeld = session.heldRenderFrame;
      if (typeof origHeld === 'function') session.heldRenderFrame = () => origHeld.call(session, opts.elapsedMs);
      try {
        return await rawPaint(text, opts);
      } finally {
        session.heldRenderFrame = origHeld;
      }
    }
    return rawPaint(text, opts);
  };

  return {
    rop3PaintRoomAndDialogue,
    rop3RepaintAfterTap: c.rop3RepaintAfterTap,
    rop3AdvanceDialogueTap: c.rop3AdvanceDialogueTap,
    syncRoP3DialoguePaging: c.syncRoP3DialoguePaging,
    getPaging: () => c.state.dialogue,
    context: c,
    canvas: c.canvas,
  };
}
