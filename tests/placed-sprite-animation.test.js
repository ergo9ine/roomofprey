/** Native placed-sprite draw-phase lifecycle (bounded followup).
 *
 * Native evidence (direct APK disassembly, not executed): bounded native
 * addendum in `.analysis/opencode/headless-visual-audit.md`.
 * - drawAniObj 0x3a21c reads local visibility (0x3a23c, hidden exits at
 *   0x3a248 with no call and no advance), local motion+0x24 / direction+0x28
 *   (0x3a2f0/2f4), calls SS_DrawSpriteColl (0x3a304), stores the returned
 *   normalized frame at resource+0xc (0x3a30c), then increments it (0x3a31c..324).
 * - SS_DrawSpriteColl 0x5cf64..94 normalizes a negative or out-of-range
 *   stored frame to 0 against the CURRENT sequence, draws it, and returns
 *   the rendered frame. No portrait modulo-3 applies here.
 * - AniObject_SetMotion 0x39a58 writes motion only: sequence changes keep
 *   the resource phase until draw-time normalization.
 * - loadEvtObj 0x3a540..57c (calloc) installs a zeroed frame bank on every
 *   room load, including same-room reloads.
 * - The phase lives on the loaded resource (resource-keyed); the corpus
 *   has no room with a duplicate global sprite id, so instance-keying
 *   coincides here, but the resource-key contract is explicit.
 *
 * Seeded visual vector (NOT a full-route claim): map 2 / placed index 0 /
 * global resource 6 (`os/_SPR_ANI_06`), sequence 0 with 19 frames:
 * rendered frames 0/1/2/3 draw children 0/2/3/1 at (-3,-6), frames 4..18
 * are empty yet still count as rendered draws, and the next draw wraps to
 * 0. Sequence 1 holds a single empty frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadSprites, directionParts, safeDirectionParts } from '../src/resources/sprites.js';

// ---- Minimal DOM stub: importing src/app.js runs module top-level code
// (canvas lookup, boot fetch). Boot is parked on a pending promise so it
// stays silent; only the pure placed-sprite exports are exercised here. ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  addEventListener() {},
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently
const app = await import('../src/app.js');

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const defs = loadSprites(spritesJson);
const ani06 = defs.get('os/_SPR_ANI_06');

test('normalizePlacedFrame: native SS_DrawSpriteColl wrap rule (0x5cf64..94)', () => {
  assert.equal(app.normalizePlacedFrame(0, 19), 0);
  assert.equal(app.normalizePlacedFrame(18, 19), 18);
  assert.equal(app.normalizePlacedFrame(19, 19), 0); // stored N after the N-1 draw wraps
  assert.equal(app.normalizePlacedFrame(40, 19), 0);
  assert.equal(app.normalizePlacedFrame(-1, 19), 0);
  assert.equal(app.normalizePlacedFrame('x', 19), 0);
  assert.equal(app.normalizePlacedFrame(0, 0), null); // empty sequence: no native call
  assert.equal(app.normalizePlacedFrame(0, -2), null);
});

test('seeded vector ties to real corpus art (map 2 / index 0 / resource 6)', () => {
  const map2 = mapsJson.maps.find((m) => m.id === 2);
  assert.ok(map2);
  assert.equal(map2.sprites[0].resourceId, 6);
  assert.deepEqual([map2.sprites[0].x, map2.sprites[0].y], [104, 160]);
  const seqs = ani06.parsed.sequences;
  assert.equal(seqs[0].frameCount, 19);
  assert.equal(seqs[1].frameCount, 1);
  // Rendered frames 0..3 use children 0/2/3/1 at (-3,-6), direction 1.
  const childOf = (frame) => directionParts(ani06, 0, frame, 1);
  assert.deepEqual(childOf(0), [{ index: 0, flags: 0, image: 0, x: -3, y: -6, hex: '0000fdfa' }]);
  assert.deepEqual(childOf(1), [{ index: 0, flags: 0, image: 2, x: -3, y: -6, hex: '0002fdfa' }]);
  assert.deepEqual(childOf(2), [{ index: 0, flags: 0, image: 3, x: -3, y: -6, hex: '0003fdfa' }]);
  assert.deepEqual(childOf(3), [{ index: 0, flags: 0, image: 1, x: -3, y: -6, hex: '0001fdfa' }]);
  // Frames 4..18 are empty yet still count as rendered native calls.
  for (let frame = 4; frame <= 18; frame++) {
    assert.deepEqual(childOf(frame), [], `seq0 frame ${frame} must be empty`);
  }
  // Sequence 1 holds one empty frame: it resolves (not a zero-frame
  // sequence) and draws empty, still counting as a rendered draw.
  assert.deepEqual(safeDirectionParts(ani06, 1, 0, 1), []);
  assert.deepEqual(directionParts(ani06, 1, 0, 1), []);
});

test('full 20 successful draws: 0..18 then wrap to 0, empty frames advance', () => {
  const tracker = app.createPlacedSpriteTracker();
  const expectedChild = [0, 2, 3, 1];
  for (let draw = 0; draw < 20; draw++) {
    const rendered = tracker.renderedFor(6, 19);
    assert.equal(rendered, draw % 19, `draw ${draw} renders ${(draw % 19)}`);
    const parts = directionParts(ani06, 0, rendered, 1);
    if (rendered <= 3) {
      assert.equal(parts[0].image, expectedChild[rendered]);
      assert.deepEqual([parts[0].x, parts[0].y], [-3, -6]);
    } else {
      assert.deepEqual(parts, [], `frame ${rendered} is empty but still drawn`);
    }
    // One commit per successful owned paint (draw current, store rendered+1).
    tracker.commit(6, rendered);
    assert.equal(tracker.storedFor(6), rendered + 1);
  }
  // After 20 draws the bank holds 1 (no portrait modulo-3 anywhere).
  assert.equal(tracker.storedFor(6), 1);
  assert.equal(tracker.renderedFor(6, 19), 1);
});

test('repeated builds without commit are stable (stale-paint safe plan)', () => {
  const tracker = app.createPlacedSpriteTracker();
  assert.equal(tracker.renderedFor(6, 19), 0);
  assert.equal(tracker.renderedFor(6, 19), 0);
  assert.equal(tracker.storedFor(6), 0);
  tracker.commit(6, 0);
  assert.equal(tracker.renderedFor(6, 19), 1);
  assert.equal(tracker.renderedFor(6, 19), 1); // still stable until the next commit
});

test('hidden sprites hold phase (0x3a248: no call, no advance)', () => {
  const tracker = app.createPlacedSpriteTracker();
  tracker.commit(6, tracker.renderedFor(6, 19)); // draw 0 -> stored 1
  tracker.commit(6, tracker.renderedFor(6, 19)); // draw 1 -> stored 2
  // Hidden paint: the host skips the draw, so it plans and commits nothing.
  assert.equal(tracker.storedFor(6), 2);
  // Next visible draw continues at 2, not 0.
  assert.equal(tracker.renderedFor(6, 19), 2);
  tracker.commit(6, 2);
  assert.equal(tracker.storedFor(6), 3);
});

test('sequence change retains phase until draw-time normalization (0x39a58)', () => {
  const tracker = app.createPlacedSpriteTracker();
  for (let i = 0; i < 4; i++) tracker.commit(6, tracker.renderedFor(6, 19)); // stored 4
  // Same resource on a wider sequence keeps the phase (motion never resets it).
  assert.equal(tracker.renderedFor(6, 7), 4);
  // A narrower sequence normalizes at draw time only; the stored phase is
  // untouched until the draw commits rendered+1.
  assert.equal(tracker.renderedFor(6, 3), 0);
  assert.equal(tracker.storedFor(6), 4); // normalization did not reset the bank
  tracker.commit(6, 0); // the narrowed draw stores 0+1
  assert.equal(tracker.storedFor(6), 1);
  // Back on the original sequence the retained phase (1) draws frame 1.
  assert.equal(tracker.renderedFor(6, 19), 1);
});

test('same-room reload resets the bank (loadEvtObj calloc 0x3a540..57c)', () => {
  const tracker = app.createPlacedSpriteTracker();
  for (let i = 0; i < 7; i++) tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 7);
  tracker.reset(); // fresh room load, even for the same room
  assert.equal(tracker.storedFor(6), 0);
  assert.equal(tracker.renderedFor(6, 19), 0);
});

test('stale/cancelled paints commit nothing; shared resources chain in draw order', () => {
  const tracker = app.createPlacedSpriteTracker();
  // Plan-then-discard: a superseded/cancelled/stale build never commits.
  const planned = tracker.renderedFor(6, 19);
  assert.equal(planned, 0);
  assert.equal(tracker.storedFor(6), 0); // discarded plan leaves the bank alone
  // The live paint then draws frame 0 for real.
  tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 1);
  // Old-session completion must not advance the current bank either: only
  // the owned paint's own advance log commits (here: nothing further).
  assert.equal(tracker.storedFor(6), 1);
  // Resource-keyed order: two draws sharing one resource in a single paint
  // see rendered, rendered+1 (corpus has no such duplicate; contract only).
  const first = tracker.renderedFor(9, 5);
  tracker.commit(9, first);
  const second = tracker.renderedFor(9, 5);
  assert.equal(second, first + 1);
});

test('no global-frame skipping and no portrait cadence leak into placed phases', () => {
  const tracker = app.createPlacedSpriteTracker();
  // Three commits advance to exactly 3: never wrapped by a modulo-3 rule.
  for (let i = 0; i < 3; i++) tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 3);
  assert.equal(tracker.renderedFor(6, 19), 3);
  // Phases advance once per owned paint only: no wall-clock or gameFrame
  // input exists on this path.
  assert.equal(tracker.renderedFor(6, 19), 3);
});
