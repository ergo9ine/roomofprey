/**
 * Test harness extracting and executing production RoP2 host functions from src/app.js.
 *
 * Provides real execution of:
 * - rop2GameSlice (the outer host frame loop)
 * - routeRoP2LogicalTap / runRoP2SoftkeyTap (canvas pointer routing and input-time latching)
 * - rop2EventTouchFrameHead / rop2EventTouchFrame (frame-head touch consumption)
 * - onKeydown (main host keydown listener in startRoP2)
 * - rop2Session acquisition popup seam (popupState, popupDismiss)
 * - ensureRoP2GameOverMount / ensureRoP2CreditsMount
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../../src/packs/rop2/ui/keys.js';
import { rop2SetTouchPoint as prodSetTouchPoint, rop2TakeTouchPoint as prodTakeTouchPoint } from '../../src/packs/rop2/ui/key-latch.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

export function extractFunction(src, name) {
  const asyncPrefix = `async function ${name}`;
  const syncPrefix = `function ${name}`;
  let start = src.indexOf(asyncPrefix);
  if (start < 0) start = src.indexOf(syncPrefix);
  if (start < 0) throw new Error(`Function ${name} not found`);

  const parenClose = src.indexOf(')', start);
  const braceStart = src.indexOf('{', parenClose);
  let depth = 1;
  let i = braceStart + 1;
  while (depth > 0 && i < src.length) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(start, i);
}

export function extractRoP2KeydownListener(src) {
  const marker = '// v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is';
  const lambdaIdx = src.indexOf(marker);
  const addEvt = src.lastIndexOf("document.addEventListener('keydown'", lambdaIdx);
  const arrowStart = src.indexOf('(event) => {', addEvt);
  const braceStart = src.indexOf('{', arrowStart);
  let depth = 1;
  let i = braceStart + 1;
  while (depth > 0 && i < src.length) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(arrowStart, i);
}

export function extractSeamMethods(src) {
  const start = src.indexOf('// ---- acquisition popup seam ----');
  const end = src.indexOf('// ---- game-over seam ----', start);
  return src.slice(start, end);
}

export function buildHostHarness(appSource = APP_SRC, {
  setTouchPoint = prodSetTouchPoint,
  takeTouchPoint = prodTakeTouchPoint,
} = {}) {
  const harnessCode = `
let rop2SessionTickedThisSlice = false;
let rop2GameStarted = true;
let rop2SoftkeyStarted = true;
let rop2OptOverlay = false;
let rop2MenuKeyConsumed = false;
let rop2Mini = null;
let currentSliceMs = 50;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2EventReturnFrame = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldNav = null;
let rop2CollectionHub = { status: () => ({ mounted: false }), tick: () => {} };
const document = { getElementById: () => null };

function getRoP2FrameSliceMs() { return currentSliceMs; }
function installRoP2DefaultFrameRate() { return currentSliceMs; }
function rop2InputLive() { return true; }
function isEditableKeyTarget() { return false; }
function rop2WorldSaveModalInput() { return false; }
function rop2QmClosedTapFrameHead() {}
function drainRoP2Audio() {}
function syncRoP2SurfaceTransitions() {}
function rop2PublishWaitState() {}
function rop2PollRoomTimerAfterInput() { return false; }
function rop2SaveTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
let rop2MenuTouchBusy = false;
async function rop2MenuTouchFrame() {}
function rop2AccrueInheritedMenuPlaytime() {}
function rop2StepMainFrameWord() { try { rop2VmFn('stepMainFrame').call(rop2.session); } catch { /* counter only */ } }
function rop2ResetWorldNav() {}
function rop2RunWorldOkDone() {}
function rop2QuickMenuTap() { return false; }
function rop2QmPublish() {}
function hitTestRoP2IdleBottom() { return null; }
function worldInputEnabledRoP2() { return false; }
function rop2WorldCameraState() { return null; }
function rop2PublishWorldGate() {}
function rop2AdvanceDialogueTap() { return 'advance'; }
function rop2WorldNavStale() { return false; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2FlushDeferredInputs() { return false; }
function rop2DrawBackStep() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2ConsumeMenuHandoff() {}
async function rop2RepaintAfterTap() { return rop2.session.snapshot(); }

function isPointInRoP2Zone(zone, x, y) {
  if (!zone) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}

function clampTouchToFrame(x, y) {
  return {
    x: Math.max(0, Math.min(239, Math.round(x))),
    y: Math.max(0, Math.min(399, Math.round(y))),
  };
}

function rop2NativeActionForEvent(event) {
  if (event.key === '#') return '#';
  if (event.key === 'Enter') return 'OK';
  return null;
}

function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSeamMethods(appSource)}
  gameoverId() {
    if (rop2.session.wait !== 'gameover' || rop2.session.pendingRequest?.type !== 'gameover') return null;
    return rop2.session.pendingRequest.id;
  },
  gameoverPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  gameoverChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
  creditsPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  creditsChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
};

${extractFunction(appSource, 'ensureRoP2GameOverMount')}
${extractFunction(appSource, 'ensureRoP2CreditsMount')}
${extractFunction(appSource, 'rop2GameFrameOwnsKeys')}
${extractFunction(appSource, 'rop2EventOwnsTouch')}
${extractFunction(appSource, 'rop2EventTouchFrame')}
${extractFunction(appSource, 'rop2EventTouchFrameHead')}
${extractFunction(appSource, 'routeRoP2LogicalTap')}
${extractFunction(appSource, 'rop2MovieSkipArm')}
${extractFunction(appSource, 'rop2GameSlice')}

const onKeydown = ${extractRoP2KeydownListener(appSource)};

return {
  rop2GameSlice,
  routeRoP2LogicalTap,
  rop2EventTouchFrameHead,
  onKeydown,
  ensureRoP2GameOverMount,
  ensureRoP2CreditsMount,
  rop2Session,
  get rop2SessionTickedThisSlice() { return rop2SessionTickedThisSlice; },
  set rop2SessionTickedThisSlice(v) { rop2SessionTickedThisSlice = v; },
  setSliceMs(ms) { currentSliceMs = ms; },
};
`;

  const fn = new Function(
    'rop2', 'canvas', 'rop2KeyLatch', 'rop2Host', 'rop2Hud',
    'rop2Menu', 'rop2Qm', 'rop2WorldSaveStep', 'rop2SkyIgnoresHash', 'gate', 'token',
    'rop2NativeKeyForBrowserKey', 'rop2KeyIntent',
    'rop2SetTouchPoint', 'rop2TakeTouchPoint',
    harnessCode
  );

  return function createHarness(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    rop2Menu, rop2Qm, rop2WorldSaveStep, rop2SkyIgnoresHash, gate, token,
    nativeKeyMap = rop2NativeKeyForBrowserKey, keyIntent = rop2KeyIntent,
    setTouch = setTouchPoint, takeTouch = takeTouchPoint
  ) {
    return fn(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      rop2Menu, rop2Qm, rop2WorldSaveStep, rop2SkyIgnoresHash, gate, token,
      nativeKeyMap, keyIntent,
      setTouch, takeTouch
    );
  };
}
