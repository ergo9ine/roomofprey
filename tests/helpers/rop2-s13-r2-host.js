/** Shared host harness for the pack-2 S13 round-2 minigame lifecycle tests.
 *
 *  It builds the real modular `src/packs/rop2/host/*.js` lane stack through
 *  `createRealRoP2HostContext` (tests/helpers/rop2-mini-host.js) with only the
 *  frame sinks stubbed; the tests assert guest rules on it.
 */
import { Rop2GameSession } from '../../src/packs/rop2/application/vm.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import { createRealRoP2HostContext } from './rop2-mini-host.js';

export const flush = async () => { for (let i = 0; i < 24; i += 1) await Promise.resolve(); };

export function newSession(slot) {
  const session = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.pendingRequest = { type: 'minigame', slot };
  session.wait = 'minigame';
  return session;
}

export async function makeHost(slot, { artDelivery = 'immediate' } = {}) {
  const session = newSession(slot);
  const events = { resolved: [] };
  const h = createRealRoP2HostContext({
    session,
    artDelivery,
  });
  h.events = events;
  return h;
}

export async function pumpAt(h, t) {
  h.setNow(t);
  h.sandbox.rop2Pump();
  await flush();
}

export async function drive(h, frames) {
  // frames: [absolute ms, optional native key latched just before it]
  for (const [t, key] of frames) {
    if (key !== undefined) h.key(key);
    await pumpAt(h, t);
  }
}
