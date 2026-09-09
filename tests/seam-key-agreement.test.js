/** Seam key-agreement pins: producer-supplied keys vs consumer-read keys.
 *
 * A correct component plus a caller handing it the wrong object is invisible
 * to every test of that component (pack-3 save: byte-exact codec, all-zero
 * record; pack-3 dialogue paint: skipped here). So these tests assert the
 * SEAMS themselves: the keys one module hands another that reads named
 * fields off them. A future divergence fails loudly instead of defaulting
 * to zero/undefined.
 *
 * SCOPE (per job brief):
 * - SKIPPED (pinned elsewhere, queued): pack-3 save wiring
 *   (src/ui/rop3/saves.js:125 + src/app.js saveGameState profile half) and
 *   pack-3 dialogue paint (src/game/rop3/boot.js paintRawText + app.js
 *   advance verdict). tests/saves-faithful-13.test.js and
 *   tests/packs23-dialogue-faithful.test.js are the worked examples.
 * - SKIPPED (sibling-owned): the pack-2 save seam
 *   (src/game/rop2/saves.js + src/ui/rop2/host/saves.js + the app.js
 *   rop2Session save and installRunSave methods).
 * - DEFECT-green below: assertions that document a live defect and stay
 *   green until the defect is fixed (they fail on any silent change).
 *
 * Full enumerated seam list (30 checked): .analysis/seam-audit.md.
 * No image is opened anywhere (hard rule). No browser run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { callSeam } from '../src/ui/rop2/host/contract.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';
import { createRoP3HostAdapters } from '../src/ui/rop3/index.js';
import {
  RUN_SAVE_FIELDS,
  encodeItemSave,
  ITEM_SAVE_BYTES,
  ROP3_SAVED_LANES,
} from '../src/game/rop3/saves3.js';
import {
  ROP4_SAVED_LANES,
  saveRoP4Profile,
  loadRoP4Profile,
} from '../src/game/rop4/save4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { layoutRoP4Dialogue } from '../src/render/rop4/dialogue.js';
import { CHECKPOINT_VERSION, GameSession } from '../src/game/vm.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');
const TABLES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'seam-key-agreement', 'key-tables.json'), 'utf8'),
);

/* ---------------- fixture integrity: tables match live contracts -------- */

test('fixture key tables match the live consumer contracts', () => {
  assert.deepEqual([...TABLES.rop3RunFields], RUN_SAVE_FIELDS.map((f) => f.name));
  assert.deepEqual([...TABLES.rop4SavedLanes], [...ROP4_SAVED_LANES]);
});

/* ---------------- pack-3 run projection: 30/30 keys agree --------------- */

function projectRoP3Block() {
  const app = src('app.js');
  const start = app.indexOf('function projectRoP3RunRecord() {');
  const end = app.indexOf('function importRoP3RunRecord', start);
  assert.ok(start !== -1 && end > start, 'projection block found');
  return app.slice(start, end);
}

test('p3 run seam: projection supplies every RUN_SAVE_FIELDS key', () => {
  const block = projectRoP3Block();
  const supplied = [...block.matchAll(/^\s{8}([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
  assert.deepEqual([...supplied].sort(), [...TABLES.rop3RunFields].sort());
});

test('p3 item seam: saveGameState supplies item.itemSlots; codec reads exactly that', () => {
  const app = src('app.js');
  assert.ok(app.includes('item: { itemSlots: rop3.session.game.itemSlots }'), 'producer supplies item.itemSlots');
  const adapter = src('ui/rop3/saves.js');
  assert.ok(adapter.includes('encodeItemSave(bundle.item ?? bundle.game)'), 'consumer encodes the item half');
  // The miss defaults silently (?? [] -> 16 empty-sentinel slots, 0xFF per
  // byte: the native empty mark, not zeros): documented here so a future
  // fallback to the itemSlots-less projection fails no test quietly.
  assert.deepEqual([...encodeItemSave({})], new Array(ITEM_SAVE_BYTES).fill(0xff));
});

/* ---------------- pack-1 checkpoint: reads ⊆ writes -------------------- */

test('p1 checkpoint seam: importCheckpoint reads exactly what exportCheckpoint writes', () => {
  const vm = src('game/vm.js');
  const expStart = vm.indexOf('exportCheckpoint({ timerRemainingMs');
  const impStart = vm.indexOf('static importCheckpoint(');
  const tail = vm.indexOf('// ---- internals', impStart);
  assert.ok(expStart !== -1 && impStart > expStart && tail > impStart);
  const expRegion = vm.slice(expStart, impStart);
  const retStart = expRegion.indexOf('return {');
  // Direct keys sit at six spaces. The approved ROP1-B30 FIFO field is an
  // optional spread (`...(cond ? { pendingAcquisitions: [...] } : {})`), so
  // its key sits on the eight-space `? { key:` branch. Both are writes.
  const written = [...expRegion.slice(retStart).matchAll(
    /^(?: {6}([A-Za-z0-9_]+)\s*[:,]| {8}\?\s*\{\s*([A-Za-z0-9_]+)\s*:)/gm,
  )].map((m) => m[1] ?? m[2]);
  const impRegion = vm.slice(impStart, tail);
  const read = [...new Set([...impRegion.matchAll(/\bdata\??\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))];
  assert.deepEqual([...read].sort(), [...written].sort());
});

/* ---- p1 checkpoint: optional FIFO field roundtrips empty and nonempty ---- */

const seamMap = (id) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0005' }] },
  strings: { entries: [] },
});
const SEAM_CTX = {
  mapsJson: { maps: [seamMap(19)] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } },
};

function idleSeamSession() {
  const session = new GameSession({ ...SEAM_CTX, clearCount: 0 });
  session.enterMap(19);
  for (let n = 0; session.wait !== null && n < 100; n += 1) session.tick();
  assert.equal(session.wait, null, 'seam map reaches room idle');
  return session;
}

function holdThroughProductionPath(session, packed) {
  session.funcQueue = [{
    id: 1,
    pc: 0,
    instructions: [{ opcode: 23, operands: Uint8Array.of(packed), offset: 0 }],
  }];
  session.tick();
  session.tick();
  assert.equal(session.wait, null);
}

test('p1 checkpoint FIFO: absent field roundtrips to an empty hold', () => {
  const source = idleSeamSession();
  const checkpoint = source.exportCheckpoint();
  assert.equal(Object.hasOwn(checkpoint, 'pendingAcquisitions'), false, 'idle export omits the empty FIFO');
  const restored = GameSession.importCheckpoint(checkpoint, SEAM_CTX);
  assert.deepEqual(restored.pendingAcquisitions, []);
});

test('p1 checkpoint FIFO: held acquisitions export and import in FIFO order', () => {
  const source = idleSeamSession();
  // Full bag: each opcode-23 acquisition is held (ROP1-B30) instead of lost.
  source.game.itemSlots = Array(15).fill(0);
  holdThroughProductionPath(source, 16);
  holdThroughProductionPath(source, 17);
  assert.deepEqual(source.pendingAcquisitions, [16, 17]);

  const checkpoint = source.exportCheckpoint();
  assert.deepEqual(checkpoint.pendingAcquisitions, [16, 17]);
  const restored = GameSession.importCheckpoint(checkpoint, SEAM_CTX);
  assert.deepEqual(restored.pendingAcquisitions, [16, 17]);
  assert.notEqual(restored.pendingAcquisitions, checkpoint.pendingAcquisitions, 'import copies the FIFO');
  // The destination entry starts a fade; once idle the full bag still keeps
  // the restored FIFO held, and a second export carries it unchanged.
  for (let n = 0; restored.wait !== null && n < 100; n += 1) restored.tick();
  assert.equal(restored.wait, null);
  assert.deepEqual(restored.pendingAcquisitions, [16, 17]);
  assert.deepEqual(restored.exportCheckpoint().pendingAcquisitions, [16, 17]);
});

test('p1 checkpoint edge: absent timerRemainingMs throws (fail-closed), not silent', () => {
  const data = {
    version: CHECKPOINT_VERSION,
    kind: 'room-checkpoint',
    route: 0,
    inventory: [],
    timer: { minutes: 0, running: false },
    // timerRemainingMs key ABSENT (undefined): the guard treats it as a
    // present-but-invalid value and throws before any session is built.
  };
  assert.throws(() => GameSession.importCheckpoint(data, {}), RangeError);
});

/* ---------------- pack-2 select/popup shapes agree ---------------------- */

test('p2 select seam: session projects the 7 keys the adapter reads', () => {
  const app = src('app.js');
  const start = app.indexOf('selectState() {');
  const end = app.indexOf('selectMove(row)', start);
  assert.ok(start !== -1 && end > start, 'rop2 selectState block found');
  const body = app.slice(start, end);
  for (const key of TABLES.rop2SelectKeys) {
    assert.match(body, new RegExp(`\\b${key}\\s*:`), `producer supplies ${key}`);
  }
  const adapter = src('ui/rop2/host/select.js');
  for (const key of TABLES.rop2SelectKeys) {
    assert.ok(adapter.includes(`sel.${key}`) || adapter.includes(`sel?.${key}`), `consumer reads ${key}`);
  }
});

test('p2 popup seam: creation sites set the keys the painter reads', () => {
  const reader = src('render/rop2/acquisition.js');
  for (const key of ['type', 'itemId', 'characterRow', 'keywordId', 'profileId']) {
    assert.ok(reader.includes(key), `painter reads ${key}`);
  }
  const vmPaint = src('game/rop2/vm-rop2.js');
  assert.ok(vmPaint.includes('{itemId}') || vmPaint.includes('itemId'), 'type-0 sets itemId');
  assert.ok(vmPaint.includes('characterRow'), 'type-1/3 set characterRow');
  assert.ok(vmPaint.includes('keywordId'), 'type-2 sets keywordId');
  assert.ok(vmPaint.includes('profileId'), 'type-3 sets profileId');
});

/* ---------------- callSeam silence contract ----------------------------- */

test('callSeam: a missing method returns null (the silent leg every seam inherits)', () => {
  assert.equal(callSeam(undefined, 'selectState'), null);
  assert.equal(callSeam({}, 'selectState'), null);
  assert.equal(callSeam({ selectState: 42 }, 'selectState'), null);
});

test('callSeam: a present method that throws propagates (loud leg)', () => {
  const boom = new Error('rop2 host seam MISSING: title action "options" has no wired surface');
  assert.throws(() => callSeam({ titleActivate() { throw boom; } }, 'titleActivate', 'options'), /no wired surface/);
});

/* ---------------- DEFECT (silent, latent): rop4 lane-name drift --------- */

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshRoP4() {
  const session = new RoP4GameSession({
    maps: [synthMap(7)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  return session;
}

test('FIXED p4 lanes: table and wire both say situBBytes', () => {
  // The ROP4_SAVED_LANES table (save4.js, the documented "VM seam contract")
  // names the situ-B lane 'situBBytes4', but exportRoP4Checkpoint emits it
  // as 'situBBytes' (and importRoP4Checkpoint reads 'situBBytes'). Any
  // generic lane-reader using the table name reads undefined SILENTLY
  // (no throw anywhere on this path). Latent today: the envelope carries
  // the checkpoint verbatim and diffRoP4Checkpoint tolerates both spellings.
  // Was a DEFECT pin: the table said situBBytes4 while the wire said
  // situBBytes, so a generic lane-reader would have read undefined SILENTLY.
  // Renamed in save4.js. A move back re-opens the silent drop.
  assert.ok(ROP4_SAVED_LANES.includes('situBBytes'), 'table spells situBBytes');
  assert.ok(!ROP4_SAVED_LANES.includes('situBBytes4'), 'the typo is gone');
  const checkpoint = freshRoP4().exportRoP4Checkpoint();
  assert.ok(Object.hasOwn(checkpoint, 'situBBytes'), 'wire key is situBBytes');
  assert.ok(!Object.hasOwn(checkpoint, 'situBBytes4'), 'wire never carries situBBytes4');
  assert.deepEqual([...TABLES.rop4WireKeys].sort(), Object.keys(checkpoint).filter((k) => k !== 'version' && k !== 'kind').sort());
});

/* ---------------- DEFECT (silent, latent): rop3 select unmounted -------- */

test('FIXED p3 lanes: ROP3_SAVED_LANES names equal the checkpoint wire keys', () => {
  // The pack-4 key-symmetry pattern applied to the pack-3 save lanes: the
  // table (saves3.js, derived from the codec) and the wire
  // (exportRoP3Checkpoint) must name the same 49 lanes, or a generic
  // lane-reader drops state SILENTLY (the p4 situBBytes-class defect).
  // Was uncovered: no ROP3_SAVED_LANES table and no checkpoint pair existed.
  const session = new RoP3GameSession({
    maps: [{
      id: 5, imageId: 0, doors: [],
      functions: { count: 0, chunks: [] },
      conditions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  session.enterMap(5);
  const checkpoint = session.exportRoP3Checkpoint();
  const wire = Object.keys(checkpoint).filter((k) => k !== 'kind' && k !== 'version' && k !== 'unsourced');
  assert.deepEqual([...wire].sort(), ROP3_SAVED_LANES.map((l) => l.name).sort());
  assert.equal(ROP3_SAVED_LANES.length, 49);
});

test('FIXED p3 select: adapter wired in composition root and exercises live select seams', () => {
  // Commit aca4d95c2 intentionally wired createRoP3SelectAdapter into createRoP3HostAdapters.
  const adapters = createRoP3HostAdapters({}, { only: ['select'] });
  assert.ok(adapters.select, 'select adapter registered in composition root');
  assert.deepEqual(Object.keys(adapters), ['select']);

  // Missing seam methods default to silent closed (preserves missing-seam controls)
  const published = {};
  const unmounted = createRoP3HostAdapters({ session: {}, publish: (k, v) => { published[k] = v; } }, { only: ['select'] });
  const missingAdapter = unmounted.select;
  assert.equal(missingAdapter.mount(), true);
  assert.equal(missingAdapter.paint(), null, 'silent: no select painted, no throw');
  assert.equal(published.rop3Select, 'closed', 'silent: publishes closed');
  assert.equal(missingAdapter.handlePointer(10, 10), null, 'silent: taps swallowed');
  assert.equal(missingAdapter.handleKey('OK'), null, 'silent: keys swallowed');

  // Live select seams exercise the wired adapter
  const live = { id: 3, options: [{ labelText: 'first' }, { labelText: 'second' }], selected: 2, closePhase: 0 };
  const calls = [];
  const liveRoot = createRoP3HostAdapters({ session: {
    selectState: () => live,
    selectShift: delta => { calls.push(['shift', delta]); live.selected += delta; },
    selectConfirm: (row, id) => { calls.push(['confirm', row, id]); live.closePhase = 1; },
    selectBack: () => calls.push(['back']),
  } }, { only: ['select'], autoMount: true });
  assert.equal(liveRoot.select.handleKey('OK'), 'ignored');
  assert.equal(liveRoot.select.handleKey('down'), 'shift:first');
  assert.equal(liveRoot.select.handleKey('OK'), 'confirm');
  assert.equal(liveRoot.select.handleKey('CLR'), 'answered');
  assert.deepEqual(calls, [['shift', -2], ['confirm', 0, 3]]);
});

/* ---------------- DEFECT (silent, latent): stats.hasQuestion ------------ */

test('DEFECT p4 dialogue: documented stats.hasQuestion is never emitted', () => {
  // The layoutRoP4Dialogue docstring promises
  // stats {lineCount, pageCount, nonEmptyPages, pauseCount, hasQuestion}
  // but the emitted stats literal has no hasQuestion: any reader gets
  // undefined SILENTLY. Latent: no reader exists today.
  const doc = src('render/rop4/dialogue.js');
  assert.ok(doc.includes('hasQuestion'), 'docstring promises hasQuestion');
  const laid = layoutRoP4Dialogue([{ t: 'text', s: 'hi' }], 'probe');
  assert.deepEqual(Object.keys(laid.stats).sort(), ['lineCount', 'nonEmptyPages', 'pageCount', 'pauseCount']);
  assert.equal(laid.stats.hasQuestion, undefined, 'silent undefined, no throw');
});

/* ---------------- throw-class pins (loud, self-correcting) -------------- */

test('p4 profile: loader output cannot feed the importer (throws, loud, latent)', () => {
  // boot saveOptionsProfile hands saveRoP4Profile a version-less
  // {endings, options} (accepted: the envelope adds its own version), but
  // loadRoP4Profile RETURNS a version-less {options, endings, via} while
  // importRoP4Profile demands PROFILE_VERSION. No caller feeds one into
  // the other today (boot applies stored options via
  // applyStoredOptionsToAudio), so a future mis-wire throws instead of
  // defaulting.
  const session = freshRoP4();
  assert.throws(() => session.importRoP4Profile({ endings: [], options: [] }), /unsupported profile version/);
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: (k) => { store.delete(String(k)); },
  };
  assert.equal(saveRoP4Profile(storage, { endings: new Array(11).fill(0), options: [1] }), true);
  const loaded = loadRoP4Profile(storage);
  assert.ok(!('version' in loaded), 'loader output carries no version');
  assert.throws(() => session.importRoP4Profile(loaded), /unsupported profile version/);
});

test('p2 title: unwired menu targets throw out of the seam (loud)', () => {
  // menuActivate/startActivate forward options/help/network/cash-shop/quit
  // to session.titleActivate, and the app seam throws `MISSING` for them:
  // the tap dies LOUDLY (no silent default). Sibling-owned surfaces may
  // wire them later; until then the throw is the contract.
  const app = src('app.js');
  assert.ok(app.includes('title action "${String(target)}" has no wired surface'), 'app seam throws for unwired targets');
  const title = src('ui/rop2/host/title.js');
  assert.ok(title.includes("callSeam(ctx.session, 'titleActivate', target, row)"), 'adapter forwards raw (throw propagates)');
});

/* Move-back-means: this is the flip of the old "relies on boot defaults, no
 * silent caller override" pin. D3 of sweep-dialogue-select (host integration)
 * threaded the live dialogue.opcode + mode + the LIVE canvas width into
 * rop2DialoguePageView exactly so the page walk matches the painter's +0xa8
 * budget / +0xa0 wrap ladder — the boot default (unknown-op arms) is now the
 * documented FALLBACK, not the live agreement, and pinning the 2-arg call
 * shape back would resurrect the extra OK taps on 4+-line op37/41 boxes
 * (49 opening lines incl. text 88). */
test('rop2 dialogue paging threads the live opcode/mode/width from the VM wait (D3)', () => {
  const app = src('app.js');
  assert.match(app, /rop2DialoguePageView\(snap\.dialogue\.rawText, rop2DialoguePaging\.pageIndex, \{/,
    'the one live caller passes the opts object (boot default is only the fallback)');
  assert.match(app, /op: snap\.dialogue\.opcode/, 'opcode rides the snapshot into the page budget');
  assert.match(app, /rop2TextBoxWrapWidth\(snap\.dialogue\.opcode, \{ mode: snap\.dialogue\.mode, lcdW: canvas\.width \}\)/,
    'wrap width resolves through the ladder with the LIVE canvas width (never a bake)');
});
