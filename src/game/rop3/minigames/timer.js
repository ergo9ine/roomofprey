/** RoP3 ctx countdown — VERBATIM REUSE of the RoP2 model.
 *  MiniGame_TimerSet @0x79180 / MiniGame_TimerPause @0x790f8 are byte-for-byte
 *  the same protocol as RoP2's @0x64d54/@0x64ccc (u64 duration/start/accum +
 *  paused byte; TimerSet ENDS PAUSED — the first popup close starts it via
 *  PopKeyProc @0x7d6b0 → MiniGame_TimerPause(0)), so the pure-logic factory is
 *  imported from the RoP2 pack (read-and-reuse; RoP2 is never modified). */
export { createCtxTimer } from '../../rop2/minigames/timer.js';
