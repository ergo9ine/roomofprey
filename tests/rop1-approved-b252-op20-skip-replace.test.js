/**
 * Approved ROP1-B252 (S09-02): EventMgr_KeyPressed 0x379ac..0x379c0 accepts
 * '#' in the choice phase-0 frame (EventMgr_isSelectPopup 0x35554..0x35560
 * needs phase > 0) and in the one-frame opcode-20 yield (EventMgr_onFunctions
 * 0x38b2c..0x38b44), but the next EventMgr_tickEvent's opcode-20 branch
 * 0x3956c..0x395c4 calls endEvent(0) -> initTemp 0x37fbc..0x37fd0, which
 * clears _bSkipEvent before checkAndDoEvent(-1, id) starts the continuation.
 * The APK therefore drops that skip silently; the approved correction keeps
 * exactly a skip armed in those two frames across the replacement, like
 * Approved ROP1-B227. A skip that was already draining the replaced event
 * still ends with it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function realSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions });
}

function drive(session, stop, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

/** Map 31's choice is reached through inspect event 3 (chunk 7 select). */
function choiceFrame() {
  const session = realSession();
  session.enterMap(31);
  drive(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(3), true);
  drive(session, (snap) => snap.wait === 'select');
  assert.notEqual(session.snapshot().select, null);
  return session;
}

function synthetic(funcs, conds) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: conds.map((hex, id) => ({ id, hex })) },
    functions: { chunks: funcs.map((hex, id) => ({ id, hex })) },
    strings: { entries: [{ id: 2, text: 'two' }, { id: 3, text: 'three' }] },
  };
  const context = {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(900);
  return session;
}

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const entry = ast.body.map(node => node.declaration ?? node)
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'skipEntryAllows');
const skipEntry = pack => vm.runInNewContext(`(${source.slice(entry.start, entry.end)})`, {
  GAME_PACK: { id: pack }, isRoomIdle: snap => snap.wait === null && snap.queue.length === 0,
});

test('Approved ROP1-B252 (S09-02): the host admits # at choice phase 0 only, never during the 8 animation frames', () => {
  const allows = skipEntry(1);
  const snap = { wait: 'select', select: { id: 7 }, queue: [{}] };
  const choice = { id: 7, phase: 0, closed: false, detached: false };
  assert.equal(allows(snap, choice), true);
  for (const phase of [1, 2, 4, 8, 9]) assert.equal(allows(snap, { ...choice, phase }), false);
});

test('Approved ROP1-B252 (S09-02): a # in the choice phase-0 frame drains the opcode-20 continuation', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.setSkipEvent(true); // '#' in the phase-0 frame
  session.finishSelectResume(id); // host closes the choice at phase 0
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.snapshot().skipping, true);
  session.tick();
  const end = session.snapshot();
  assert.equal(end.skipping, false);
  assert.equal(session.wait, null);
  assert.equal(end.status, 'done');
});

test('Approved ROP1-B252 (S09-02): a # in the opcode-20 yield frame drains the continuation', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.yieldTo?.op, 20);
  session.setSkipEvent(true); // '#' in the one-frame yield
  session.tick();
  const end = session.snapshot();
  assert.equal(end.skipping, false);
  assert.equal(session.wait, null);
  assert.equal(end.status, 'done');
});

test('Approved ROP1-B252 (S09-02): the kept skip ends like a # at the follow-up first wait', () => {
  const control = choiceFrame();
  const controlId = control.snapshot().select.id;
  control.beginSelectConfirm(0, controlId);
  control.finishSelectResume(controlId);
  control.tick();
  assert.equal(control.wait, 'dialogue');
  assert.equal(control.snapshot().dialogue.textId, 110);
  control.setSkipEvent(true); // '#' one frame later: the native drain
  control.tick();
  const controlEnd = control.snapshot();

  const kept = choiceFrame();
  const keptId = kept.snapshot().select.id;
  kept.beginSelectConfirm(0, keptId);
  kept.setSkipEvent(true); // same intent, accepted one frame earlier
  kept.finishSelectResume(keptId);
  kept.tick();
  const keptEnd = kept.snapshot();

  assert.equal(keptEnd.skipping, controlEnd.skipping);
  assert.equal(kept.wait, control.wait);
  assert.equal(keptEnd.status, controlEnd.status);
});

test('Approved ROP1-B252 (S09-02): without # the continuation still waits for OK', () => {
  const session = choiceFrame();
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  session.tick();
  assert.equal(session.snapshot().skipping, false);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().dialogue.textId, 110);
});

test('Approved ROP1-B252 (S09-02): a skip already draining into opcode 20 still ends with the event', () => {
  // Function 1: textbox(255,2), opcode 20 -> event 10.
  // Event 10 (function 2): textbox(255,3), delay 2.
  const session = synthetic(['', '25ff02140a', '25ff030e02'], ['01', null, null, null, null, null, null, null, null, null, '02']);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().dialogue.textId, 2);
  session.setSkipEvent(true); // ordinary skip, not the choice/yield window
  session.tick();
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.snapshot().skipping, true);
  session.tick();
  const snap = session.snapshot();
  assert.equal(snap.skipping, false, 'the replacement ends the draining skip');
  assert.equal(session.wait, 'dialogue');
  assert.equal(snap.dialogue.textId, 3, 'the continuation waits for OK');
});
