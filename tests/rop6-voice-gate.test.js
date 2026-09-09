/** [p6-SF2] XS-G5 pins: the dialogue-voice offline gate IsPlayableVoice
 *  @0x18dad8 says OPEN offline (record SF2-save-script.md §1), so the
 *  port's unconditional-open bus-2 path matches the device. No behaviour
 *  change — the pure gate below is the hook the aua voice path consults.
 *
 *  BY NAME ONLY: node --test tests/rop6-voice-gate.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as audio from '../src/game/rop6/audio.js';
import { createRoP6OfflineServer } from '../src/game/rop6/offline-server.js';

test('sf2-voice: IsPlayableVoice @0x18dad9 truth table (theater / skip / store / epi / +0x12)', () => {
  assert.equal(typeof audio.rop6IsPlayableVoice, 'function', 'audio.js exports the gate');
  const g = audio.rop6IsPlayableVoice;
  assert.equal(g({ theater: true }), true, 'TheaterPlay live -> 1 (@0x18dae0-84)');
  assert.equal(g({ theater: true, skip: 1, store: false }), true, 'theater wins over everything');
  assert.equal(g({ ingame: true, skip: 1, store: true, epi: 3, bought: 1 }), false, 'IngameEvent+[5] (skip) -> 0 (@0x18daf0-04)');
  assert.equal(g({ ingame: false, skip: 1, store: true, epi: 3, bought: 1 }), true, 'no IngameEvent -> the skip byte is unread, falls through');
  assert.equal(g({ store: false, epi: 3, bought: 1 }), false, 'ItemPriceInfo null -> 0 (@0x18db08)');
  assert.equal(g({ store: true, epi: -1, bought: 1 }), false, '[GS+4] == -1 -> 0 (@0x18db0a-0c)');
  assert.equal(g({ store: true, epi: 3, bought: null }), false, 'no record (pre-T19 count 0) -> 0 (@0x18db12)');
  assert.equal(g({ store: true, epi: 3, bought: 0 }), false, '+0x12 == 0 -> 0 (a SetVoicePrice reset)');
  assert.equal(g({ store: true, epi: 3, bought: 1 }), true, '+0x12 == 1 -> 1 (@0x18db0e-20)');
  assert.equal(g({ store: true, epi: 3, bought: 2 }), false, 'the ADC idiom: exactly 1 (no remap)');
});

test('sf2-voice: the offline bridge builds +0x12 = 1 records and resets none (gate OPEN in story)', () => {
  const srv = createRoP6OfflineServer();
  const r = srv.request('/episode/status', '');
  assert.equal(r.code, 200);
  const body = JSON.parse(r.body);
  assert.ok(body.result_code === 0, 'the offline leg succeeds');
  const items = body.episode_status.episode_items;
  assert.ok(Array.isArray(items) && items.length > 0, 'episode_items is non-empty (Make(0,n>0) runs @0x1ec444)');
  for (const it of items) assert.equal(it.cv_purchased_flag, 1, 'cv_purchased_flag = 1 -> +0x12 = 1 (SetPurchaseItemInfo @0x1a03d1)');
  assert.deepEqual(body.episode_status.episode_voices, [], 'episode_voices:[] -> zero SetVoicePrice resets (@0x1edf96 never runs)');
  assert.equal(typeof audio.rop6OfflineVoiceInputs, 'function', 'audio.js exports the offline inputs');
  assert.equal(audio.rop6IsPlayableVoice(audio.rop6OfflineVoiceInputs(3)), true, 'in-story, listed episode, no skip: OPEN — the port ships open, matching the device');
});
