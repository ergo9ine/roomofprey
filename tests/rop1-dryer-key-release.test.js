import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MiniGameSession } from '../src/minigames/session.js';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { miniActionCases, miniIdleCases, miniActionCommands, dispatchMiniPanelKey, verifyNativeCommands }
  from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitDom, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const enter = { key: 'Enter', code: 'Enter' };
async function mounted(run) {
  const m = await loadMiniExitModules(root), env = createMiniExitDom(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const h = createMiniExitHost(host, m, env, 1);
  try { await run(h); } finally { h.close(); env.restore(); }
}

test('original keyup checks OK but not prior holding or popup; grace uses selected rendered stage', () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  const native = readReviewedNative(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x53f6c, 0xebffa142], [0x53f84, 0xe1d460d0], [0x53f94, 0xe1c406f8],
    [0x53f98, 0xe1d320d0], [0x53fa0, 0xe1d119de], [0x53fa4, 0xe3510002], [0x53fbc, 0xe1c303f8],
    [0x3c47c, 0xe3700005], [0x3c480, 0x13500035]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
  }
});

test('mounted instruction Enter keydown/frame/keyup records grace without a phantom heat hold or paint ack', async () => {
  await mounted(async h => {
    const s = h.mounted.session; h.advanceFrame(0);
    let acks = 0; const didRender = s.didRender.bind(s); s.didRender = () => { acks++; return didRender(); };
    dispatchMiniPanelKey(h, enter, 'keydown');
    assert.equal(s.popup, 0, 'keydown reserves the native key without closing the instruction popup');
    assert.equal(s.holding, null);
    assert.equal(acks, 0, 'input callback does not acknowledge a paint');
    h.advanceFrame(55);
    assert.equal(s.popup, -1, 'the next scheduled Render consumes the instruction key');
    assert.equal(s.holding, null);
    assert.equal(acks, 1);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(acks, 1, 'key-up repaint does not advance the native render stage');
    assert.equal(s.releasedAt[0], null); assert.equal(s.decayDelay[0], 0);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0]);
    const unchanged = s.snapshot(); dispatchMiniPanelKey(h, { key: 'ArrowRight', code: 'ArrowRight' }, 'keyup');
    assert.deepEqual(s.snapshot(), unchanged, 'non-OK releases cannot refresh dryer grace');
    h.advanceFrame(55); dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(s.releasedAt[0], null, 'a repeated OK key-up with no hold still does not stamp');
  });
});

test('native keyboard release is distinct from pointer cancel and uses the last painted stage', () => {
  const s = new MiniGameSession({ id: 1 });
  s.didRender();
  s.dispatch({ type: 'release', keyRelease: true, atMs: 1000 });
  // Approved ROP1-B42 (S13-R5-03): release without active hold does not stamp grace
  assert.equal(s.popup, 0); assert.equal(s.decayDelay[0], 0);
  s.onConfirm(); s.onPress({ atMs: 2000 }); s.tick(3500);
  assert.equal(s.heat[0], 1500); assert.equal(s.stages[0], -1);
  s.onRelease({ keyRelease: true, atMs: 3500 }); assert.equal(s.decayDelay[0], 3000);
  // Approved ROP1-B42 (S13-R5-03): release after holding ended does not re-stamp grace
  s.didRender(); s.onRelease({ keyRelease: true, atMs: 3501 }); assert.equal(s.decayDelay[0], 3000);
  const before = s.snapshot(); s.onRelease({ atMs: 3502 }); assert.deepEqual(s.snapshot(), before, 'stray pointer release remains a no-op');
  s.onPress({ atMs: 3600 }); s.onCancelPress();
  assert.equal(s.releasedAt[0], 3500); assert.equal(s.decayDelay[0], 3000);
});

test('instruction OK key-up with no hold does not stamp grace at the panel seam', async () => {
  await mounted(async h => {
    const s = h.mounted.session;
    h.advanceFrame(0); dispatchMiniPanelKey(h, enter, 'keydown'); h.advanceFrame(55);
    dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(s.decayDelay[0], 0);
    assert.equal(s.releasedAt[0], null);
  });
});

test('ID1 cold preparation uses neutral release and old OK-release artifacts fail exact command validation', () => {
  for (const plan of [...miniActionCases(), ...miniIdleCases()]) {
    const commands = miniActionCommands(plan), first = commands.find(c => c.call === 'MiniGame_KeyReleased');
    assert.deepEqual(first.args, [plan.id === 1 ? -3 : 53]);
  }
  const commands = [{ call: 'MiniGame_KeyReleased', args: [-3] }];
  const old = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
    observations: [{ call: 'MiniGame_KeyReleased', r0: 0 }], calls: [{ name: 'MiniGame_KeyReleased', args: [53], at_ms: 100000 }] };
  assert.throws(() => verifyNativeCommands(old, commands));
});

// EventMgr_Render 0x39694..0x396a4 -> 0x39744 dispatches EventMgr_checkTouchPoint
// 0x35788 before EventMgr_tickEvent 0x39510; GameSurface.onTouchEvent (DEX 0x3c878)
// shares pack1Gesture with mountMiniGame; and LoadFrame_Process 0x4d7ec -> Finalize
// 0x4d69c mounts synchronously in non-raster hosts while invoking consumeNativeChoicePoint
// and attachRop1Display when bound.
test('minigame host slice guards consumeNativeChoicePoint and mounts cleanly in non-raster hosts while invoking bound hooks', async () => {
  const m = await loadMiniExitModules(root), env = createMiniExitDom(root);
  const appSrc = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  const baseHost = extractHostFunctions(appSrc, HOST_NAMES);
  const hostWithBindings = {
    ...baseHost,
    source: `${baseHost.source}
function consumeNativeChoicePoint() { session.__l23cChoiceChecks = (session.__l23cChoiceChecks ?? 0) + 1; }
function attachRop1Display(target) { session.__l23cAttachedCanvas = target; }
`,
  };
  const h = createMiniExitHost(hostWithBindings, m, env, 1);
  try {
    assert.equal(h.mounted.controller.ready, true, 'non-raster host slice starts ready without createImageBitmap deadlock');
    assert.equal(h.mounted.controller._gesture?.accepting, false, 'mountMinigame forwards pack1Gesture when bound');
    assert.ok((h.session.__l23cChoiceChecks ?? 0) >= 1, 'pack-1 gameStep invokes consumeNativeChoicePoint when bound');
    assert.equal(h.session.__l23cAttachedCanvas, h.mounted.currentCanvas(), 'commitPresentation forwards minigame canvas to attachRop1Display when bound');
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, enter, 'keydown');
    h.advanceFrame(55);
    assert.equal(h.mounted.session.popup, -1);
  } finally {
    h.close();
    env.restore();
  }
});
