import test from 'node:test';
import assert from 'node:assert/strict';
import { titleReturnHost } from './helpers/approved-title-host.js';

// TitleFrame_SetElementFunc 0x5dd44 and MenuFrame_SetElementFunc 0x51ee4
// omit a rate install; LoadFrame_Finalize nextFrame2 0x4d688 inherits it.
// ROP1-B67 explicitly installs MyTimer_setFrameRateMenu 0x56760's 50ms.
test('ROP1-B67: production title and loader5 menu entry install 50ms for every game speed', () => {
  for (const period of [45, 55, 166]) for (const mainMenu of [false, true]) {
    const h = titleReturnHost(1, period);
    h.c.backToTitle({ mainMenu, scheduledLoader: true });
    assert.equal(h.c.screen, 'title');
    assert.equal(h.c.frameLoop.nativeTimer.period, 50, `${period}/${mainMenu}`);
  }
});

test('ROP1-B67: title return leaves packs 2-6 timer periods unchanged', () => {
  for (let pack = 2; pack <= 6; pack += 1) {
    const h = titleReturnHost(pack, 166);
    h.c.backToTitle({ scheduledLoader: true });
    assert.equal(h.c.frameLoop.nativeTimer.period, 166);
  }
});
