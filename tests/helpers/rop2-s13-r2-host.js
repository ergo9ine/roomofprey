/** Shared host harness for the pack-2 S13 round-2 minigame lifecycle tests.
 *
 *  It slices the real src/app.js functions (rop2Pump, rop2FrameOwnerOnce,
 *  rop2GameSlice, rop2MiniStep, resolveRoP2Minigame, mountRoP2Minigame,
 *  rop2OnAppHide/Show, routeRoP2LogicalTap, rop2KeyReleaseRoute and the
 *  pack-2 keydown listener) into a vm context (tests/helpers/rop2-mini-host.js)
 *  with only the frame sinks stubbed; the tests assert guest rules on it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { RoP2GameSession } from '../../src/packs/rop2/core/vm.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import { disposeMiniGame } from '../../src/packs/rop2/core/minigames/index.js';
import { rop2NativeKeyForBrowserKey } from '../../src/packs/rop2/ui/keys.js';
import { rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint } from '../../src/packs/rop2/ui/key-latch.js';
import { createRealRoP2HostContext } from './rop2-mini-host.js';

export const appSrc = fs.readFileSync(new URL('../../src/packs/rop2/index.js', import.meta.url), 'utf8');
export const flush = async () => { for (let i = 0; i < 24; i += 1) await Promise.resolve(); };

export function newSession(slot) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.pendingRequest = { type: 'minigame', slot };
  session.wait = 'minigame';
  return session;
}

export function listenerSource(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      const text = src.slice(node.arguments[1].start, node.arguments[1].end);
      if (text.includes('minigame-load:null-key')) found = text;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(found, 'the pack-2 keydown listener is present');
  return found;
}

export async function makeHost(slot, { artDelivery = 'immediate', src = appSrc } = {}) {
  const session = newSession(slot);
  const events = { resolved: [] };
  const h = createRealRoP2HostContext({
    src,
    session,
    artDelivery,
    extraFunctions: ['rop2FrameOwnerOnce', 'resolveRoP2Minigame', 'rop2MiniKeyForEvent', 'routeRoP2LogicalTap', 'rop2KeyReleaseRoute'],
    extraScope: {
      rop2MiniGameKeyReleased,
      rop2FrameBusy: false,
      rop2RepaintChain: Promise.resolve(),
      disposeMiniGame,
      getSwitchEvent: () => 0,
      ROP2_MG_SUC_SWITCH: {},
      ROP2_MG_FAIL_SWITCH: {},
      rop2Status: () => {},
      publishRoP2BandAudit: () => {},
      rop2ResetWorldNav: () => {},
      rop2NativeKeyForBrowserKey,
      rop2SetTouchPoint,
      rop2InputLive: () => true,
      rop2MenuKeyConsumed: false,
      isEditableKeyTarget: () => false,
      rop2WorldSaveModalInput: () => false,
      rop2QuickMenuArtBlocked: () => false,
      rop2Hud: { eventZonesOf: () => ({ left: { x0: 0, y0: 383, x1: 40, y1: 398 }, right: { x0: 198, y0: 383, x1: 238, y1: 398 } }) },
      document: { getElementById: () => null },
    },
  });
  // rop2MiniGameKeyPressed is the production latch the listener calls.
  h.sandbox.rop2MiniGameKeyPressed = rop2MiniGameKeyPressed;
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

