/** Focused canary for the ending-sighting dedup helper (pure, no browser).
 *
 * Guards the duplicate-suppression contract used by driveToGameoverBoundary:
 * pre-barrier and commit-branch captures of the same visible line must
 * record exactly once; real DOM observation stays in the driver.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTerminalGameoverKindReady,
  isTerminalGameoverReady,
  noteEnding2Sighting,
  noteEndingSighting,
  noteTerminalSighting,
} from './headless/routes.mjs';
import { CHAIN_TIMEOUT_MS } from './headless/fresh-ending2-route.mjs';

test('records the visible ending line sliced to 120 chars', () => {
  const seen = [];
  const key = noteEndingSighting(seen, '}엔딩1 [종극]& extra text here');
  assert.equal(key, '}엔딩1 [종극]& extra text here');
  assert.deepEqual(seen, ['}엔딩1 [종극]& extra text here']);
});

test('suppresses an identical second capture (pre-barrier + commit)', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), '}엔딩1 [종극]&');
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), null);
  assert.deepEqual(seen, ['}엔딩1 [종극]&']);
});

test('records distinct visible lines independently', () => {
  const seen = [];
  noteEndingSighting(seen, '}엔딩1 [종극]&');
  noteEndingSighting(seen, '엔딩1 이후 대사');
  assert.deepEqual(seen, ['}엔딩1 [종극]&', '엔딩1 이후 대사']);
});

test('ignores non-ending text and null safely', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '문을 세게 밀고 당겨 보았다.'), null);
  assert.equal(noteEndingSighting(seen, ''), null);
  assert.equal(noteEndingSighting(seen, null), null);
  assert.deepEqual(seen, []);
});

test('slices long lines to the 120-char evidence key', () => {
  const seen = [];
  const long = `엔딩1 ${'가'.repeat(200)}`;
  const key = noteEndingSighting(seen, long);
  assert.equal(key.length, 120);
  assert.deepEqual(seen, [long.slice(0, 120)]);
});

/** Canonical actually-ready terminal state (visible canvas + hidden panel + identity-bound receipt). */
const readyReceipt = (kind = 1, mapId = 109) => ({
  family: 'gameover', kind, nativeState: 3, revision: 7, generation: 7,
  sessionToken: 11, request: 5, occurrence: 2, paintSerial: 4,
  mapId, wait: 'gameover', pending: { type: 'gameover', id: kind },
  paintedAt: 1789035687350,
});
const readyIdentity = (kind = 1, mapId = 109) => ({
  family: 'gameover', kind, mapId, wait: 'gameover',
  pending: { type: 'gameover', id: kind },
  sessionToken: 11, request: 5, occurrence: 2,
  revision: 7, generation: 7, paintSerial: 4,
});
const readyTerminal = () => ({
  canvasVisible: true,
  panelVisible: false,
  heading: null,
  buttons: [],
  inspectorFull: '{"mapId": 109, "wait": "gameover"}',
  mapId: 109,
  wait: 'gameover',
  pending: { type: 'gameover', id: 1 },
  identity: readyIdentity(1, 109),
  receipt: readyReceipt(1, 109),
});

test('accepts the fully rendered terminal (visible canvas, hidden panel, identity-bound receipt)', () => {
  assert.equal(isTerminalGameoverReady(readyTerminal()), true);
});

test('delayed render: hidden text resolves only once actually visible', () => {
  // Mirrors the bounded poll: same snapshot must not pass until the
  // canvas is really shown with matching identity AND one actual
  // successful current paint receipt.
  const frames = [
    { ...readyTerminal(), canvasVisible: false, identity: null, receipt: null },
    { ...readyTerminal(), canvasVisible: true, identity: { ...readyIdentity(), paintSerial: 0 }, receipt: null },
    readyTerminal(),
  ];
  assert.deepEqual(frames.map(isTerminalGameoverReady), [false, false, true]);
});

test('rejects visible obsolete panel even with matching snapshot and receipt', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), panelVisible: true }), false);
});

test('rejects retired manual buttons and missing/stale/foreign receipts', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), buttons: ['새로운 시작 (2주차)'] }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: null }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), kind: 0 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), pending: { type: 'gameover', id: 3 } } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), pending: {} } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), revision: -1 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), generation: 999999 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), sessionToken: 999999 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: (() => { const r = { ...readyReceipt() }; delete r.paintedAt; return r; })() }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), receipt: { ...readyReceipt(), paintSerial: 3 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), identity: null }), false);
});

test('rejects hidden canvas and mismatched inspector', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), canvasVisible: false }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), mapId: 108 }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), wait: 'dialogue' }), false);
});

test('rejects missing/wrong pending request', () => {
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: null }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'gameover', id: 0 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'gameover', id: 2 } }), false);
  assert.equal(isTerminalGameoverReady({ ...readyTerminal(), pending: { type: 'minigame', id: 1 } }), false);
});

test('rejects null/non-object states', () => {
  assert.equal(isTerminalGameoverReady(null), false);
  assert.equal(isTerminalGameoverReady(undefined), false);
  assert.equal(isTerminalGameoverReady({}), false);
});

test('ending1 noter stays specific: ending2 text never records there', () => {
  const seen = [];
  assert.equal(noteEndingSighting(seen, '}엔딩2 [시작되는 악몽]&'), null);
  assert.deepEqual(seen, []);
  assert.equal(noteEndingSighting(seen, '}엔딩1 [종극]&'), '}엔딩1 [종극]&');
});

test('ending2 noter records only ending2 text with the same dedup contract', () => {
  const seen = [];
  const key = noteEnding2Sighting(seen, '}엔딩2 [시작되는 악몽]& extra');
  assert.equal(key, '}엔딩2 [시작되는 악몽]& extra');
  assert.equal(noteEnding2Sighting(seen, '}엔딩2 [시작되는 악몽]& extra'), null);
  assert.equal(noteEnding2Sighting(seen, '}엔딩1 [종극]&'), null);
  assert.equal(noteEnding2Sighting(seen, '문을 세게 밀고 당겨 보았다.'), null);
  assert.deepEqual(seen, ['}엔딩2 [시작되는 악몽]& extra']);
});

test('generic noter honors the caller pattern and the 120-char key', () => {
  const seen = [];
  const long = `엔딩2 ${'나'.repeat(200)}`;
  assert.equal(noteTerminalSighting(seen, long, /엔딩2/).length, 120);
  assert.equal(noteTerminalSighting(seen, long, /엔딩1/), null);
  assert.deepEqual(seen, [long.slice(0, 120)]);
});

/** Canonical kind-3 terminal state (visible canvas + hidden panel + identity-bound receipt). */
const readyKind3 = () => ({
  canvasVisible: true,
  panelVisible: false,
  heading: null,
  buttons: [],
  inspectorFull: '{"mapId": 110, "wait": "gameover"}',
  mapId: 110,
  wait: 'gameover',
  pending: { type: 'gameover', id: 3 },
  identity: readyIdentity(3, 110),
  receipt: readyReceipt(3, 110),
});

test('kind-3 readiness accepts the native canvas menu-return terminal', () => {
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 3, mapId: 110 }), true);
});

test('kind readiness rejects cross-kind/map/button/receipt mismatches', () => {
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 1, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(readyKind3(), { expectId: 3, mapId: 109 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), buttons: ['메뉴로'] }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), receipt: null }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), canvasVisible: false }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), panelVisible: true }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady({ ...readyKind3(), pending: { type: 'gameover', id: 1 } }, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(null, { expectId: 3, mapId: 110 }), false);
  assert.equal(isTerminalGameoverKindReady(readyKind3(), {}), false);
});

test('retired manual visibility fields never satisfy readiness', () => {
  const legacy = {
    canvasVisible: true, panelVisible: true, heading: '게임 오버', newcycleVisible: true,
    buttons: ['새로운 시작 (2주차)'],
    mapId: 109, wait: 'gameover', pending: { type: 'gameover', id: 1 },
    identity: readyIdentity(1, 109),
    receipt: readyReceipt(1, 109),
  };
  assert.equal(isTerminalGameoverKindReady(legacy, { expectId: 1, mapId: 109 }), false);
});

test('chained case budget is an explicit realistic 35min bound', () => {
  assert.equal(CHAIN_TIMEOUT_MS, 2_100_000);
});
