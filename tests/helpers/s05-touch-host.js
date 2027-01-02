import { makeS05Host } from './s05-input-host.js';
import { pointer } from './rop1-host-test-harness.js';
import { hitTestHudBottom } from '../../src/platform/classic/native-hud.js';
import { viewportGeometry } from '../../src/platform/classic/viewport.js';
import { createNativeChoice, pointInRowInclusive } from '../../src/packs/rop1/presentation/ui/native-choice.js';
import { choiceRequestFor, isChoiceSoftkeyPoint } from '../../src/packs/rop1/domain/native-choice-state.js';

/**
 * Real Pack-1 touch fixture: `makeS05Host` already installs the modular
 * pointer routes (`routeCanvasPointer`, `dispatchHudAction`,
 * `queueNativeWorldPoint`, `consumeNativeWorldPoint`, the native choice point
 * pair and the choice row helpers) on the live host context.
 * @param {{ choice?: boolean, pack?: number }} [options]
 * @returns {any}
 */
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
  let finger = 0;
  return { ...h,
    tap(x, y) { c.routeCanvasPointer({ x, y }, pointer(++finger, x, y)); },
    renderPoint() { if (choice) c.consumeNativeChoicePoint(); else c.consumeNativeWorldPoint(); },
    frame() { h.step(); if (!choice) c.consumeNativeWorldPoint(); },
  };
}
