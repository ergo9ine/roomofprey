// @ts-check
/* GAME-PACK 2 (RoP2) VM interpreter — pack-scoped, reuses the shared engine.
 *
 * `Rop2GameSession extends GameSession`: it keeps every pack-neutral mechanic
 * (the FIFO pump, the tick/wait machine, camera/cursor/focus/animation, the
 * dialogue/popup/select host APIs, map release/entry, the deferred map, the
 * status latch, inventory, the persistent profile) and replaces ONLY the two
 * places RoP2 diverges from RoP1:
 *
 *   1. the condition stream — `evaluateAndQueue` parses with the RoP2 `ff`
 *      func-ref/skip + signed-branch model (`cond.js`) and `evaluateCondition`
 *      implements the reindexed 16 predicate codes (operand widths from the
 *      corrected `CONDITION_WIDTHS_ROP2`);
 *   2. the function stream — `execute` is the 78-opcode `EventMgr_onFunctions
 *      @0x3e9c0` route table. RoP2 renumbered the space, so each op is bound to
 *      its native callee (`dispatch-bodies.txt`); where that callee matches a
 *      RoP1 handler the shared body/behaviour is reused, the divergent ops are
 *      implemented from the RoP2 disasm with the function address cited.
 *
 * The class is honest about phase scope (`.analysis/rop2/PORT_PLAN.md` §5): the
 * opening DRAIN and first-room investigation run faithfully through the VM (the
 * two things this phase proves); the rest of the table is COMPLETE (every one of
 * the 78 opcodes is routed; bytes outside 0..77 take the native default arm —
 * a zero-width one-frame yield, or the `ff xx yy` skip marker) but its
 * per-op wait/visual nuance for text, camera, effect, sprite and minigame ops
 * is refined in the rendering/content phases (P2/P3/P4). The dialogue/popup/
 * select/minigame/gameover waits block on a host response; op21 is NOT one of
 * them (it is a park-and-dispatch of a condition chunk, resumed by `postDrain`,
 * not by the player).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. Composes the pure pack-neutral
 * `createEventVmCore()` (`src/platform/event-vm/vm-core.js`) directly.
 */
export { GAMEDATA_BSS, rop2GameDataByte, ROP2_FUNCTION_ROUTES, assertRouteWidths } from './vm/constants.js';
export { Rop2GameSession } from './vm/session.js';
export { ROP2_GEOMETRY } from '../domain/opcode.js';
