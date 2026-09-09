import { makeS05Host } from './s05-input-host.js';
import { loadFunctions, pointer } from './host-input-source.js';
import { hitTestHudBottom } from '../../src/render/native-hud.js';
import { viewportGeometry } from '../../src/render/viewport.js';
import { createNativeChoice, pointInRowInclusive } from '../../src/ui/native-choice.js';
import { choiceRequestFor, isChoiceSoftkeyPoint } from '../../src/game/native-choice-host.js';

export function makeS05TouchHost({ choice = false, pack = 1 } = {}) {
  const h = makeS05Host({ w: 275, h: 206, pack,
    ...(choice ? { script: '330708090304', strings: [
      { id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' },
    ] } : {}) });
  const { c, session } = h;
  Object.assign(c, {
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick() {},
    backGestureInstalled: false, backGestureScreen: null, isFrameErrorVisible: () => false,
    eventZoneTapDecision: () => null, hitTestHudBottom, viewportGeometry,
    isChoiceSoftkeyPoint, pointInRowInclusive, INSPECT: false,
    runAction: (_label, run) => run(c.request),
  });
  if (choice) c.choiceOwner = { session, id: session.select.id,
    controller: createNativeChoice(choiceRequestFor(session.snapshot())), pendingPoint: null };
  loadFunctions(c, ['routeCanvasPointer', 'dispatchHudAction', 'queueNativeWorldPoint',
    'consumeNativeWorldPoint', 'queueNativeChoicePoint', 'consumeNativeChoicePoint',
    'choiceOwnerLive', 'choiceTapRow', 'choiceConfirmRow']);
  let finger = 0;
  return { ...h,
    tap(x, y) { c.routeCanvasPointer({ x, y }, pointer(++finger, x, y)); },
    renderPoint() { if (choice) c.consumeNativeChoicePoint(); else c.consumeNativeWorldPoint(); },
    frame() { h.step(); if (!choice) c.consumeNativeWorldPoint(); },
  };
}
