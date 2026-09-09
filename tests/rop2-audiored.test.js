/** RoP2 audio-red pin: why pack 2's latest sweep reads 70/71 (no browser).
 *
 * Ownership: rop2-audio-red job. Static registry asserts plus a deterministic
 * drive of the REAL audio adapter (deferred play() promise, no browser, no
 * sweep). Never touches src/**, tests/headless/**, or any sibling-owned lane
 * file. Backs `.analysis/packs23/rop2-audio-red.md`.
 *
 * What this pins:
 *  1. `rop2-title-audio-bgm` is registered, browser-live, tagged rop2/audio.
 *  2. Its title-BGM poll is gated on the autoplay-block marker (`0`/`1`) as
 *     well as `bgm:0` + intents — the case-side ordered-read fix (eb6d9e5).
 *     If anyone re-introduces the eager read (poll BGM, assert blocked
 *     synchronously), this test fails first.
 *  3. The mechanism that bit the frozen sweep, proved against the real
 *     adapter: `playBgm` publishes `rop2AudioBgm` SYNCHRONOUSLY while
 *     `rop2AudioBlocked` only publishes on the play()-promise settle — so a
 *     BGM-then-blocked synchronous read races the settle under load.
 *  4. Title BGM id 0 resolves to a served asset (not a missing sound; the
 *     44/44 byte-identity audit in tests/audio-audit.test.js agrees).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { cases } from './headless/cases.mjs';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

const byId = (id) => cases.find((c) => c.id === id);

test('rop2-title-audio-bgm is registered as a pack-2 browser-live audio case', () => {
  const c = byId('rop2-title-audio-bgm');
  assert.ok(c, 'case present in the committed registry');
  assert.equal(c.layer, 'browser-live', 'browser-live layer');
  assert.ok(c.tags.includes('rop2'), 'rop2 tag');
  assert.ok(c.tags.includes('audio'), 'audio tag');
});

test('the title-BGM poll is gated on the autoplay-block marker (ordered read)', () => {
  const c = byId('rop2-title-audio-bgm');
  const src = String(c.run);
  // The poll predicate must require the settle marker, not just BGM+intents:
  // audio.js publishes rop2AudioBgm synchronously but rop2AudioBlocked only
  // on the play()-promise settle, so polling BGM then asserting blocked
  // synchronously is the eager-read race that failed the frozen 70/71 sweep.
  assert.ok(src.includes("st.audioBgm === 'bgm:0'"), 'poll still requires bgm:0');
  assert.ok(
    src.includes("st.audioBlocked === '0'") && src.includes("st.audioBlocked === '1'"),
    'poll is gated on the blocked marker settling either way',
  );
  assert.ok(
    src.includes('the autoplay-block marker is published either way'),
    'post-poll assert message intact (must still fail if BGM never starts: '
    + 'with no intent the poll times out loudly instead of passing)',
  );
});

test('adapter publishes BGM synchronously but blocked only on promise settle', async () => {
  const published = Object.create(null);
  let settle;
  const gate = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, play: () => gate, pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(published.rop2AudioBgm, 'bgm:0', 'title enter publishes bgm:0 synchronously');
  assert.ok(
    String(published.rop2AudioIntents).includes('"play":"bgm"'),
    `intents carry the bgm play (${published.rop2AudioIntents})`,
  );
  assert.equal(
    published.rop2AudioBlocked ?? null, null,
    'blocked is NOT published synchronously — this gap is the race window',
  );
  settle.resolve();
  await gate.then(() => null, () => null);
  await new Promise((r) => { setTimeout(r, 0); });
  assert.equal(published.rop2AudioBlocked, '0', 'promise resolve settles the marker to 0');
});

test('a rejected play() settles the marker to 1 (still gated, still loud)', async () => {
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({
      loop: false,
      play: () => Promise.reject(new DOMException('play() failed', 'NotAllowedError')),
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(published.rop2AudioBgm, 'bgm:0', 'bgm intent published even when blocked');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop2AudioBlocked, '1', 'autoplay block settles the marker to 1');
});

test('title BGM id 0 resolves to a served asset (not a missing sound)', () => {
  assert.ok(bgmSrc(0), 'bgmSrc(0) resolves');
});
