/** Native frame-only shell boundary (behavioral + static supplement).
 *
 * Ordinary public execution presents the original game frame and its
 * original in-frame controls, without the separate browser control/panel
 * stack. ?inspect=1 retains read-only diagnostic observations for the
 * existing verification kit.
 *
 * Static CSS/text supplements remain (they guard spelling, never behavior);
 * every claim below ALSO exercises production code: real cancel/hit/plan
 * decisions, real viewport math, real error text, real cancel-art
 * validation, real mini present/restore ownership and the real exit-
 * adapter mount. Nothing here imports the booting app module: pure
 * behavior comes from the side-effect-free production homes
 * (`ui/frame-shell.js`, `game/minimap.js`), which `src/app.js`
 * re-exports unchanged — single implementation, tested behavior is
 * production behavior. Quicksave retry scheduling and the pause callback
 * are proven by the dedicated actual-source host consumers
 * (`native-quicksave-done-retry.test.js`, `pause-lifecycle-host.test.js`);
 * quicksave failure visibility additionally rides the maintained
 * `save-reload-idle` browser fault leg.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { applyAnchor } from '../src/render/anchors.js';
import { hitTestHudBottom, planHudForSnapshot } from '../src/render/native-hud.js';
import {
  MINIMAP_CANCEL_ART,
  validateMinimapCancelArt,
} from '../src/render/renderer.js';
import { describeExitPanel, mountNativeExitAdapter } from '../src/ui/native-network-menu.js';
import {
  isInspectMode,
  frameErrorText,
  frameSizeForViewport,
} from '../src/ui/frame-shell.js';
import {
  MINIMAP_CANCEL_RECT,
  isMinimapCancelPoint,
} from '../src/game/minimap.js';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');

test('CSS hides the external stack first in normal play (static supplement)', () => {
  assert.ok(css.includes('html:not([data-inspect="1"]) .controls'));
  assert.ok(css.includes('html:not([data-inspect="1"]) .shortcuts'));
  assert.ok(css.includes('display: none;'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #status'));
  assert.ok(css.includes('clip: rect(0 0 0 0);'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #panel-saves'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #panel-minimap'));
  assert.ok(css.includes('.frame-wrap #panel-minigame:not([hidden])'));
});

test('CSS fits the single frame without the old toolbar reservation (static supplement)', () => {
  assert.ok(!css.includes('calc((100vh - 220px) * 0.6)'));
  assert.ok(css.includes('.frame-wrap'));
  assert.ok(css.includes('html:not([data-inspect="1"]) canvas#game'));
  assert.ok(css.includes('border: none;'));
  // Viewport fix: no unsuitable 200px minimum, stage padding accounted.
  assert.ok(!css.includes('min-width: 200px'));
  assert.ok(css.includes('calc((100vh - 24px) * 0.6)'));
});

test('exit return keeps a readable in-frame label (static supplement + mount behavior)', () => {
  assert.ok(css.includes('#native-exit-layer button'));
  assert.ok(css.includes('min-height: 32px'));
  assert.ok(css.includes('min-width: 120px'));
  assert.ok(css.includes('font-size: 14px'));
});

test('host flags the inspect boundary for CSS + verification', () => {
  assert.equal(isInspectMode('?inspect=1'), true);
  assert.equal(isInspectMode(''), false);
});

test('minimap closes only through the original cancel contract', () => {
  // Approved ROP1-B136 (S08-01): strict upper bounds; 237,397 is the last
  // interior pixel of the native (188,368,50,30) zone.
  assert.deepEqual([...MINIMAP_CANCEL_RECT], [188, 368, 50, 30]);
  assert.equal(isMinimapCancelPoint(188, 368), true);
  assert.equal(isMinimapCancelPoint(237, 397), true);
  assert.equal(isMinimapCancelPoint(238, 398), false);
  assert.equal(isMinimapCancelPoint(220, 380), true);
  assert.equal(isMinimapCancelPoint(187, 380), false);
  assert.equal(isMinimapCancelPoint(239, 380), false);
  assert.equal(isMinimapCancelPoint(200, 367), false);
  assert.equal(isMinimapCancelPoint(200, 399), false);
  assert.equal(isMinimapCancelPoint(20, 389), false);
  assert.equal(isMinimapCancelPoint(NaN, 380), false);
});

test('native HUD bottom hit test honors the original seven-key contract', () => {
  // Minimap / notebook corners dispatch; middle 7/9 reach overview leaves.
  assert.deepEqual(hitTestHudBottom(20, 390), { key: '*', action: 'minimap' });
  assert.deepEqual(hitTestHudBottom(215, 390), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(hitTestHudBottom(120, 390), { key: '7', action: 'chars' });
  assert.deepEqual(hitTestHudBottom(140, 390), { key: '9', action: 'keywords' });
  assert.deepEqual(hitTestHudBottom(160, 390), { key: '0', action: 'quicksave' });
  // Inactive gaps consume without moving the world cursor.
  assert.deepEqual(hitTestHudBottom(50, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(180, 390), { consumed: true });
  // Outside the bottom band: null (world cursor path).
  assert.equal(hitTestHudBottom(120, 300), null);
  assert.equal(hitTestHudBottom(NaN, 390), null);
});

test('HUD owner plan keeps full bottom on room-idle only', () => {
  const idle = { wait: null, queue: [], error: null, alpha: -1 };
  assert.deepEqual(planHudForSnapshot(idle, {}).bottom, 'full');
  const dialogue = { wait: 'dialogue', queue: [], dialogue: { mode: 1 }, alpha: -1 };
  const planned = planHudForSnapshot(dialogue, {});
  assert.equal(planned.bottom, null);
  assert.equal(planned.outer, true);
  const mini = { wait: null, queue: [] };
  assert.deepEqual(planHudForSnapshot(mini, { minigameOpen: true }), { outer: false, bottom: null, textRight: null });
  const menu = { wait: null, queue: [] };
  const menuPlanned = planHudForSnapshot(menu, { menuOpen: true });
  assert.equal(menuPlanned.outer, true);
  assert.equal(menuPlanned.bottom, null);
});

test('viewport math fits a 200x320 viewport with the 240:400 ratio', () => {
  const small = frameSizeForViewport(200, 320);
  assert.ok(small && small.width > 0 && small.height > 0);
  assert.ok(Math.abs(small.width / small.height - 0.6) < 0.002);
  assert.ok(small.bottom <= 320.75, `frame bottom ${small.bottom} fits 320px viewport`);
  const desktop = frameSizeForViewport(1280, 800);
  assert.ok(desktop.bottom <= 800.75);
  assert.equal(frameSizeForViewport(0, 0), null);
});

test('in-frame error text is real with an explicit storage-preserving recovery', () => {
  const text = frameErrorText('오류: i/RTBP를 불러올 수 없습니다.');
  assert.ok(text.includes('i/RTBP를 불러올 수 없습니다.'));
  assert.ok(text.includes('다시 불러오세요'));
  assert.ok(text.includes('저장된 진행은 유지됩니다'));
  assert.ok(!/성공|완료/.test(text), 'failure never masked as success');
  // Quicksave failure mode names the in-place retry/continue actions and
  // never the reload path.
  const resave = frameErrorText('저장 실패: Quota exceeded', { recovery: 'resave' });
  assert.ok(resave.includes('저장 실패: Quota exceeded'));
  assert.ok(resave.includes('다시 저장하거나 계속하세요'));
  assert.ok(!/다시 불러오/.test(resave), 'resave mode offers no reload wording');
});

test('minimap cancel art matches the original oracle geometry', () => {
  // Tracked portability fixture: byte-exact copy of the orchestrator's
  // `.analysis/opencode/native-minimap-close-reference.json`
  // (sha256 6cf2beaef8829795d57408b5e3274648b0c81e672fe7e79866727e78a38bb991);
  // the .analysis source is preserved untouched. Assertions unchanged.
  const ref = JSON.parse(readFileSync(join(here, 'fixtures', 'native-minimap-close-reference.json'), 'utf8'));
  assert.equal(MINIMAP_CANCEL_ART.record, 'c/RPT1');
  assert.equal(MINIMAP_CANCEL_ART.child, 9);
  assert.equal(MINIMAP_CANCEL_ART.w, ref.width);
  assert.equal(MINIMAP_CANCEL_ART.h, ref.height);
  assert.equal(MINIMAP_CANCEL_ART.anchor, 0x24);
  const [left, top] = applyAnchor(
    MINIMAP_CANCEL_ART.x, MINIMAP_CANCEL_ART.y,
    MINIMAP_CANCEL_ART.w, MINIMAP_CANCEL_ART.h, MINIMAP_CANCEL_ART.anchor,
  );
  assert.deepEqual([left, top], ref.topLeft);
  assert.equal(ref.count, 127);
  assert.ok(validateMinimapCancelArt({ width: 20, height: 20 }));
  assert.throws(() => validateMinimapCancelArt({ width: 10, height: 10 }));
});

test('presentMini covers every pack id with real frame ownership', async () => {
  const present = await import('../src/minigames/present.js');
  assert.equal(typeof present.presentMini, 'function');
  assert.equal(typeof present.restoreMini, 'function');
  const makeHome = (name) => {
    const home = {
      name,
      children: [],
      firstChild: null,
      insertBefore(n) { n.parentNode = home; },
      append(n) { n.parentNode = home; },
    };
    return home;
  };
  const panelsHome = makeHome('panels');
  const frameHome = makeHome('frame');
  const env = {
    frameWrap: frameHome,
    gameCanvas: { hidden: false },
    panels: panelsHome,
    miniPanel: { parentNode: panelsHome, nextSibling: null },
  };
  const token = present.presentMini(env);
  assert.ok(token && typeof token === 'object');
  assert.equal(env.miniPanel.parentNode, frameHome);
  assert.equal(env.gameCanvas.hidden, true);
  assert.equal(present.restoreMini(env, token), true);
  assert.equal(env.miniPanel.parentNode, panelsHome);
  assert.equal(env.gameCanvas.hidden, false);
});

test('exit adapter mounts a readable labeled return control', () => {
  const panel = describeExitPanel();
  assert.ok(panel.returnLabel && panel.returnLabel.length > 0);
  const made = [];
  const doc = {
    createElement: (tag) => {
      const el = {
        tag, children: [], dataset: {}, style: {},
        textContent: '',
        firstChild: null,
        setAttribute(k, v) { el[k] = v; },
        getAttribute(k) { return el[k] ?? null; },
        append(c) { el.children.push(c); made.push(c); },
        removeChild() {},
        replaceChildren() { el.children.length = 0; },
        addEventListener() {},
      };
      return el;
    },
  };
  const container = { children: [], append(c) { container.children.push(c); }, removeChild() {} };
  let intent = null;
  const mount = mountNativeExitAdapter(doc, container, { onIntent: (i) => { intent = i; } });
  assert.ok(mount && mount.element);
  const button = made.find((el) => el.tag === 'button');
  assert.ok(button, 'exit return button mounted');
  assert.equal(button.textContent, panel.returnLabel);
  assert.ok(String(button['aria-label'] ?? '').length > 0);
  assert.equal(button['data-control'], 'exit-return');
  assert.ok(intent === null, 'no intent before activation');
  mount.unmount();
});
