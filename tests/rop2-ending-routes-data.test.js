/** RoP2 batch-1 ending-conversion data lock (no browser).
 *
 * Locks tests/headless/rop2-ending-routes-data.mjs byte-identical to the
 * frozen VERIFIED-MODEL routes in tests/fixtures/rop2-routes (tracked since
 * the oracle-circularity fix — this comparison FAILS, never skips, when the
 * fixtures are missing), asserts the
 * batch-1 action scope (opening / loader enter / dispatch only — no picks),
 * and guards the ending-id lane: every batch-1 conversion is an id > 17, so
 * RoP1's native ending-bank evidence contract (roomofprey.profile, ids
 * 0..17) can never be satisfied by a game-2 case.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP2_ENDING_ROUTES, ROP2_BATCH1_ENDINGS } from './headless/rop2-ending-routes-data.mjs';
import { ROP2_PROFILE_KEY } from './headless/rop2-ending-driver.mjs';
import { ROP2_PACK } from '../src/game/registry.js';
import { cases } from './headless/cases.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');

/** The pack timer block — the constants the VM's OWN expiry tail
 *  (GameFrame_drawTimer @0x457d4-0x457f4 -> _fireRoP2TimerExpiry) uses:
 *  event bit 44, TimerOff, then checkAndDoEvent(trigger 255, chunk 13). */
const EXPIRY = ROP2_PACK.timer;

test('batch-1 endings are RoP2-only ids (> 17) on the pack-2 storage key', () => {
  assert.deepEqual([...ROP2_BATCH1_ENDINGS], [21, 22, 24, 25, 26, 27]);
  assert.equal(ROP2_PROFILE_KEY, 'roomofprey2.profile');
  for (const id of ROP2_BATCH1_ENDINGS) {
    assert.ok(id > 17, `ending ${id} must not share RoP1's native bank lane`);
  }
});

test('embedded routes are frozen VERIFIED-MODEL plans within the legal verb scope', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const route = ROP2_ENDING_ROUTES[id];
    assert.ok(route, `ending ${id} embedded`);
    assert.equal(route.ending, id);
    assert.equal(route.status, 'VERIFIED-MODEL');
    // G6: batch-1 routes now WALK the proven hub-open prefix in-engine, so
    // they answer queued maze selects — picks are numbers or typed minigame
    // handoffs, exactly what the model replayer consumes.
    for (const p of route.picks) {
      assert.ok(Number.isInteger(p) || (p && typeof p === 'object' && ['success', 'failure', 'return'].includes(p.mg)),
        `ending ${id}: illegal pick ${JSON.stringify(p)}`);
    }
    assert.equal(route.steps[0].action.opening, true, `ending ${id}: step 0 is the opening drain`);
    for (const step of route.steps) {
      const keys = Object.keys(step.action).sort().join(',');
      // G1/G5/G6/G7: the frozen action vocabulary is the legal verb set —
      // opening, loader enter, dispatch, and the in-engine navigation verbs
      // (door/edge/mix/use/DISASSEMBLE). G7 adds the character-switch verb
      // `charMenu` = RoP2GameSession.charMenuSelect (src/game/rop2/vm-rop2.js),
      // the harness facade routeCharMenu (boot.js) driving the native CharSelMenu
      // OK @0x2ffdc -> GameData_setUseChar @0x400d0 (cond 6 reads the item-use
      // ACTOR _useData+3 @0xa1613). The timer pass adds the honest
      // chapter-clock verb `waitTimer` (validated below). Still REJECTS every
      // non-facade verb.
      assert.ok(
        keys === 'opening' || keys === 'enter' || keys === 'dispatch,trigger'
          || keys === 'door' || keys === 'edge' || keys === 'mix' || keys === 'use' || keys === 'disasm'
          || keys === 'charMenu' || keys === 'waitTimer',
        `ending ${id} step ${step.n}: unconverted action ${keys}`,
      );
      // The expiry chunk may NEVER ride another verb into the plain lane:
      // {door:13} is the boot.js-banned facade (inspect(13) dispatches the
      // time-gameover chunk with NO clock at all) and {dispatch:13} would be
      // the same lie through the raw dispatch console. The honest TIME-
      // GAMEOVER verb is {waitTimer:'expire'}: the VM accrues its OWN
      // chapter clock to zero and GameFrame_drawTimer @0x457d4-0x457f4 fires
      // the native tail (bit 44 + TimerOff + trigger-255 chunk-13 dispatch).
      assert.notEqual(step.action.door, EXPIRY.expiryChunk,
        `ending ${id} step ${step.n}: {door:${EXPIRY.expiryChunk}} is the timer-expiry facade — use {waitTimer:'expire'}`);
      if (step.action.dispatch === EXPIRY.expiryChunk) {
        // {dispatch:13,trigger:2} is the frozen hub OK-key hotspot beat (the
        // scene model audits it like every other dispatch verb); only the
        // trigger-255 ENTRY pair is the expiry tail itself and may NEVER ride
        // in as a verb — that lie is what {waitTimer:'expire'} replaces.
        assert.notEqual(step.action.trigger ?? 1, EXPIRY.expiryTrigger,
          `ending ${id} step ${step.n}: direct dispatch of the expiry tail (chunk ${EXPIRY.expiryChunk} @ trigger ${EXPIRY.expiryTrigger}) is banned — the clock must EXPIRE via {waitTimer:'expire'}`);
      }
      if (keys === 'waitTimer') {
        assert.equal(step.action.waitTimer, 'expire', `ending ${id} step ${step.n}: waitTimer only supports 'expire'`);
        assert.equal(step.n, route.steps.length - 1,
          `ending ${id}: the chapter-clock expiry must be the route's honest TAIL (step ${step.n} of ${route.steps.length})`);
        assert.equal(route.terminal.kind, 'gameover',
          `ending ${id}: only TIME-GAMEOVER routes may carry the clock verb`);
        assert.equal(step.bank.wait, 'gameover',
          `ending ${id} step ${step.n}: the frozen expiry step must land on the gameover wait`);
        // The native consequence frozen WITH the step: the VM clock reached
        // zero (bit 44 set in the bank) and chunk 13 was dispatched by
        // checkAndDoEvent at the ENTRY trigger (255) — from inside
        // GameFrame_drawTimer, never from a verb. The expiry proof must name
        // exactly the pack constants the live VM (_fireRoP2TimerExpiry,
        // src/game/rop2/vm-rop2.js) uses, so the plan can never re-fork into
        // a RoP1-style bit/chunk pair.
        assert.deepEqual(step.expiry, {
          chunk: EXPIRY.expiryChunk,
          trigger: EXPIRY.expiryTrigger,
          eventBit: EXPIRY.expiryEventBit,
        }, `ending ${id} step ${step.n}: expiry proof must match the pack timer constants`);
        const evBit = (step.bank.events[EXPIRY.expiryEventBit >> 3] ?? 0) >> (EXPIRY.expiryEventBit & 7) & 1;
        assert.equal(evBit, 1,
          `ending ${id} step ${step.n}: frozen bank must carry event bit ${EXPIRY.expiryEventBit} (expiry consequence)`);
      }
    }
    // Prefix shapes per the tracked freeze taxonomy (freeze.mjs): hub-walk
    // routes must record the walked in-engine prefix; the re-frozen
    // `timer-expiry` trigger-scene routes carry NO walk — they lock the
    // documented minimal honest shape instead of a fake transition count.
    if (String(route.prefix?.id ?? '') === 'timer-expiry') {
      assert.equal(route.steps.length, 3, `ending ${id}: timer-expiry shape is exactly opening -> loader enter -> clock expiry`);
      assert.equal(Object.keys(route.steps[1].action).join(','), 'enter', `ending ${id}: step 1 of the timer-expiry shape is the documented loader enter facade`);
      assert.equal(route.steps[1].action.enter, route.steps[2].beforeMap,
        `ending ${id}: the armed chapter clock must run at the entered scene`);
      assert.equal(route.steps[2].action.waitTimer, 'expire', `ending ${id}: the timer-expiry shape ends in the honest clock verb`);
      assert.equal(route.navigation?.facadeEnters, 1, `ending ${id}: timer-expiry documents exactly 1 loader enter facade`);
      assert.equal(route.navigation?.inEngineTransitions, 0, `ending ${id}: timer-expiry carries no walk prefix by design`);
    } else {
      // the walked prefix must be recorded as carrying in-engine transitions
      assert.ok((route.navigation?.inEngineTransitions ?? 0) >= 5, `ending ${id}: hub-walk prefix missing transitions`);
    }
    const t = route.terminal;
    assert.ok(['gameover', 'unlock'].includes(t.kind), `ending ${id}: terminal kind ${t.kind}`);
    assert.equal(t.profileEndings.length, 4, `ending ${id}: 4-byte pack-2 bank`);
    assert.equal((t.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: bank bit set in the frozen terminal`);
  }
});

test('embedded routes match the tracked analysis sources byte-identically', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    assert.deepEqual(ROP2_ENDING_ROUTES[id], file, `ending ${id} embed drifted from .analysis/rop2/routes`);
  }
});

test('all six fresh-chain-rop2-ending cases are registered browser-live with the 600s budget', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const c = cases.find((x) => x.id === `fresh-chain-rop2-ending${id}-native`);
    assert.ok(c, `case fresh-chain-rop2-ending${id}-native registered`);
    assert.equal(c.layer, 'browser-live');
    assert.equal(c.timeoutMs, 600_000);
    const haystack = `${c.id} ${c.title} ${(c.tags || []).join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
    assert.ok(c.tags.includes('rop2') && c.tags.includes(`ending${id}`), `tags name the pack and ending: ${haystack}`);
  }
});
