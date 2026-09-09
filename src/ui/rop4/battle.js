// SUPERSEDED (not used by the app any more): comps 0x14 / 0x15 / 0x16 of the TALK_QUARRAL page are the page-turn / info / popup buttons of the
// event frame (src/ui/rop4/eventmgr.js onReleasedComponent), not battle select / OK zones; battle input rides the event frame (battlehost.js).
/** RoP4 battle INPUT routing — onReleasedComponent @0x86480 comps
 *  0x14/0x15/0x16 -> the model's ONE select/key path (never a verdict).
 *
 *  Native ground (`libroomofprey4.arm32`, pinned by
 *  `tests/rop4-battle-draw-faithful.test.js`):
 *  - comp 0x14 (20) and comp 0x15 (21): battle select via `@0x82d60`;
 *  - comp 0x16 (22): key release 0x10 via `KeyReleased @0x861f0`;
 *  - `CalcBattleParam @0x89b44` + `BattleEnd(evm, 20) @0x898ac` is the
 *    verdict path, owned by the VM (`session.resolveBattle`) — this module
 *    NEVER calls it (no second verdict). The VM does not yet model the
 *    per-component battle input path, so a release with no host
 *    `releaseComponent` fails closed BY NAME (a vm-rop4.js DIFF), not by a
 *    guessed outcome.
 */

function fail(msg) {
  throw new RangeError(`rop4 battle ui: ${msg}`);
}

/** comp id -> native route. */
export const ROP4_BATTLE_COMPONENT_ROUTES = Object.freeze({
  0x14: Object.freeze({ comp: 0x14, action: 'select', via: '@0x82d60', native: 'onReleasedComponent @0x86480' }),
  0x15: Object.freeze({ comp: 0x15, action: 'select', via: '@0x82d60', native: 'onReleasedComponent @0x86480' }),
  0x16: Object.freeze({ comp: 0x16, action: 'key', key: 0x10, via: '@0x861f0', native: 'onReleasedComponent @0x86480' }),
});

/** Classify one released component. Unknown ids return null (not a battle
 *  input). Non-integer input fails closed. */
export function classifyRoP4BattleComponent(comp) {
  if (!Number.isInteger(comp)) fail(`component id ${String(comp)} is not an integer (onReleasedComponent @0x86480)`);
  const c = comp & 0xffff;
  return ROP4_BATTLE_COMPONENT_ROUTES[c] ?? null;
}

/**
 * Route one release into the model's existing path. `hosts.releaseComponent
 * (route)` is the SINGLE host entry (the boot/app wiring that carries the
 * native battle select @0x82d60 / key release 0x10 @0x861f0 into the VM);
 * `hosts.resolveBattle` is deliberately NOT consulted. `hosts.select` /
 * `hosts.key` are optional named sinks for the two arms. Returns a frozen
 * routing record; never a verdict.
 */
export function releaseRoP4BattleComponent(comp, hosts = {}) {
  const route = classifyRoP4BattleComponent(comp);
  if (route === null) return Object.freeze({ handled: false, reason: 'unmapped-component', comp });
  if (typeof hosts.releaseComponent === 'function') {
    const out = hosts.releaseComponent(route);
    return Object.freeze({ handled: true, route, out: out ?? null });
  }
  if (route.action === 'select' && typeof hosts.select === 'function') {
    return Object.freeze({ handled: true, route, out: hosts.select(route) ?? null });
  }
  if (route.action === 'key' && typeof hosts.key === 'function') {
    return Object.freeze({ handled: true, route, out: hosts.key(route) ?? null });
  }
  fail(`no battle input host for comp 0x${route.comp.toString(16)} (${route.native}: select @0x82d60 / key 0x10 @0x861f0 unmodelled in the VM — releaseComponent host required; the presentation never calls resolveBattle)`);
  return null;
}