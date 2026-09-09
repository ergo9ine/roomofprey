import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';
import { audioFrameHost } from './helpers/s18-audio-host.js';
import { nativeS18R3 } from './helpers/s18-r3-native.js';

// timerCB 0x568c8/cc -> AfterPaint 0x56780 also governs EventMgr choices.
// OptionMenu_SetValue(3,1) 0x5af84 selects 10fps; OnMsgEvent 0x377f0
// retains that rate, so period100 here comes from normal native setup.
for (const closing of [false, true]) {
  test(`S10-R3-03: ${closing ? 'closing' : 'unanswered'} choice charges its BGM check before rearming`, async () => {
    const native = nativeS18R3('audio_frame', 0, 30, 10);
    assert.equal(native.period, 100);
    assert.deepEqual(native.reads, [1000, 1040, 1040]);
    assert.equal(native.deadline, 1100);
    const h = audioFrameHost({ owner: 'choice', period: native.period, paintMs: 30, bgmMs: 10 });
    const session = new GameSession({ mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 1, hex: '330708090304' }] },
      strings: { entries: [{ id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' }] },
    }] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
    session.loadMap(900);
    assert.equal(session.wait, 'select');
    const choice = createNativeChoice(choiceRequestFor(session.snapshot()));
    if (closing) { session.beginSelectConfirm(0); choice.handleKey('Enter'); }
    assert.equal(session.select.confirmed, closing);
    h.c.session = session; h.c.lastSnap = session.snapshot();
    const paint = h.c.gameStep;
    h.c.gameStep = token => { choice.onPaintSuccess(); return paint(token); };
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'play']);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.deepEqual(h.time.reads.slice(-2), [1040, 1040]);
  });
}
