/** Title-phase options/help no-game notebook (R23).
 *
 * Native evidence: HelpMenu_Render 0x49d84 / OptionMenu call
 * GMenuFrame_drawNote(4|3); drawNoteBg 0x3ae88-0x3aed8 no-game path
 * draws SS_DrawSprite _sprNote seq2 dir1 at (120,200) plus MI_DrawImage
 * p/RMMT[arg] at (182,125) anchor 0x21 (p/RMMT children 3='option',
 * 4='help' per .analysis/native-menu-reference/README.md). While the
 * leaf owns the element MenuFrame_Render 0x5208c — the only
 * label-counter advancer (0x52170-0x52178) — is not called, so the
 * retained main frame stays frozen (no commitPaint).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSprites } from '../src/resources/sprites.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import {
  createHelpMenu,
  createMenuOwner,
  createOptionsMenu,
} from '../src/ui/native-secondary-menu.js';
import {
  HEADING_CONFIRM,
  NOTEBOOK_CONFIRM,
  mainMenuPlan,
  nogameNotebookOps,
  paintMenuPlan,
  paintMenuPlanGuarded,
} from '../src/render/native-title-menu.js';
import { helpPlan, optionsPlan } from '../src/render/native-secondary-menu.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sprites = loadSprites(JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'),
));
const rcno = sprites.get('s/RCNO');
const rtcmTexts = Array.from({ length: 15 }, (_, id) => getRtcm(id));

function stubRenderer(calls) {
  return {
    clear: () => { calls.push('clear'); },
    drawSpriteParts: (images, parts, x, y, alpha) => { calls.push(['sprite', x, y, alpha]); },
    drawAnchored: (image, x, y, anchor, alpha) => { calls.push(['icon', x, y, anchor]); },
    drawRunText: (text, x, y, color, align) => { calls.push(['run', text, x, y]); },
  };
}

const stubAssets = () => ({
  background: {},
  rmm: Array.from({ length: 32 }, () => ({})),
  rmno: Array.from({ length: 20 }, () => ({})),
  rmmt: Array.from({ length: 8 }, () => ({})),
});

function mainState() {
  // Handoff long past (injected clock past the gate): dismissal reaches
  // the retained main menu whose counter must then stay frozen.
  const controller = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'main');
  return controller;
}

function nogameLeaf(kind) {
  const owner = createMenuOwner(`nogame-${kind}`);
  if (kind === 'options') {
    return createOptionsMenu({
      options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 0, owner,
    });
  }
  return createHelpMenu({ topic: 0, page: 1, phase: 'nogame', revision: 1 });
}

for (const kind of ['options', 'help']) {
  test(`R23: nogame ${kind} composes note paper + heading before labels, counter frozen`, () => {
    const controller = mainState();
    const headingChild = kind === 'options' ? 3 : 4;
    const main = mainMenuPlan(controller.state, {
      rcm: sprites.get('s/RCM'),
      rcno,
    });
    const noteOps = nogameNotebookOps(rcno, headingChild);
    // Exact native geometry (drawNoteBg 0x3ae88-0x3aed8), reusing the
    // confirmation notebook constants verbatim.
    assert.deepEqual(
      { seq: noteOps[0].seq, direction: noteOps[0].direction, frame: noteOps[0].frame, x: noteOps[0].x, y: noteOps[0].y },
      { ...NOTEBOOK_CONFIRM },
    );
    assert.deepEqual(
      { child: noteOps[1].child, x: noteOps[1].x, y: noteOps[1].y, anchor: noteOps[1].anchor },
      { child: headingChild, ...HEADING_CONFIRM },
    );
    const leaf = nogameLeaf(kind);
    const secondaryPlan = kind === 'options' ? optionsPlan(leaf, rtcmTexts) : helpPlan(leaf);
    // Composed paint order: retained main frame, notebook paper +
    // heading, then the secondary labels/body and cancel glyph.
    const composed = [...main.ops, ...noteOps, ...secondaryPlan.ops];
    const noteIndex = composed.findIndex((op) => op.op === 'sprite' && op.group === 'rmno');
    const labelIndex = composed.findIndex((op) => op.op === 'text' || op.op === 'body-lines');
    assert.ok(noteIndex >= 0, 'note sprite op present');
    assert.ok(labelIndex >= 0, 'secondary label ops present');
    assert.ok(noteIndex < labelIndex, 'note paper paints before the option/help labels');
    const headingIndex = composed.findIndex((op) => op.op === 'icon' && op.group === 'rmmt');
    assert.ok(headingIndex > noteIndex && headingIndex < labelIndex, 'heading paints between note and labels');
    // Host paint sequence: main plan paints guarded, note ops paint
    // over it, and the label counter is NEVER committed while the
    // nogame leaf is open (MenuFrame_Render 0x5208c not called).
    let commits = 0;
    const origCommit = controller.commitPaint.bind(controller);
    controller.commitPaint = (plan) => { commits += 1; return origCommit(plan); };
    const calls = [];
    const renderer = stubRenderer(calls);
    const assets = stubAssets();
    assert.equal(paintMenuPlanGuarded(renderer, assets, main, controller.state), 'painted');
    paintMenuPlan(renderer, assets, { ops: noteOps });
    assert.equal(commits, 0, 'no commitPaint while the nogame leaf is open');
    assert.equal(controller.state.anim, 0, 'label counter frozen');
    assert.equal(controller.isCurrentPlan(main), true, 'main plan still current (nothing advanced)');
    assert.ok(calls.some((call) => call[0] === 'sprite' && call[1] === 120 && call[2] === 200), 'note drawn at (120,200)');
    assert.ok(calls.some((call) => call[0] === 'icon' && call[1] === 182 && call[2] === 125), 'heading drawn at (182,125)');
  });
}

test('R23: nogameNotebookOps rejects non-option/help headings', () => {
  assert.throws(() => nogameNotebookOps(rcno, 0), RangeError);
  assert.throws(() => nogameNotebookOps(rcno, 5), RangeError);
  assert.throws(() => nogameNotebookOps(null, 3), TypeError);
});
