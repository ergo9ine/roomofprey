import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { EVENT_END_MAPS, eventEndCommands, eventEndNativeFrames } from '../tools/rop-audit/rop1-event-end-cpu-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);

function make(command, candidate = host) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37, command });
  const c = h.ctx, paints = [], minis = [], tracks = [];
  c.quickSaveOwnsInput = () => false;
  c.frameErrorOwnsGameplay = () => false;
  c.miniLoaderOwner = null;
  vm.runInContext(extractHostFunctions(source, ['pauseTimer']).source, c);
  c.resumeTimer = () => { c.timerRun.running = true; };
  c.ensureTrack = (...args) => tracks.push(args);
  c.mountMinigame = id => { minis.push(id); c.mg = {}; };
  c.syncChrome = () => {};
  c.renderGame = () => {
    if (c.lastSnap.skipping || ['gameover', 'credits'].includes(c.lastSnap.wait)) return;
    paints.push({ frame: c.gameFrame, wait: c.lastSnap.wait });
    h.session.didRender();
  };
  return { ...h, paints, minis, tracks };
}

test('native event end resets textbox state and EventMgr_Render returns without any replacement paint', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const target = va => { const w = n.read(va, 4).readUInt32LE(); return va + 8 + ((w << 8) >> 8) * 4; };
  assert.equal(target(0x38014), 0x37f64, 'endEvent calls initTemp');
  assert.equal(target(0x37f70), 0x36000, 'initTemp calls initTextBox');
  assert.equal(n.read(0x360b4, 4).readUInt32LE(), 0xe5805000, 'initTextBox writes zero MainFrame');
  assert.equal(target(0x396a8), 0x39510, 'EventMgr_Render services tickEvent');
  assert.equal(n.read(0x396ac, 4).readUInt32LE(), 0xe3500000);
  assert.equal(target(0x396b0), 0x396c8, 'zero result branches directly to return');
  assert.equal(n.read(0x396cc, 4).readUInt32LE(), 0xe8bd8010);
});

test('actual event-to-idle tick holds pixels and acknowledgement once, then idle resumes at phase1', () => {
  const h = make([14, 2]);
  h.ctx.gameFrame = 29;
  h.step(); assert.deepEqual(h.paints, [{ frame: 30, wait: 'delay' }]);
  h.step(); assert.equal(h.session.wait, null); assert.equal(h.ctx.gameFrame, 0);
  assert.equal(h.paints.length, 1);
  assert.equal(h.ctx.lastSnap.status, 'done', 'logic is fresh even though the prior frame stays visible');
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 1, wait: null });
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 2, wait: null });
});

test('negative control omitting event retirement reproduces the early idle paint and wrong phase', () => {
  const needle = "const eventAtTickStart = snap.status === 'waiting' ? snap.mapId : null;";
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle, 'const eventAtTickStart = null;') };
  const h = make([14, 2], bad); h.step(); h.step();
  assert.deepEqual(h.paints, [{ frame: 1, wait: 'delay' }, { frame: 2, wait: null }]);
});

test('retiring under skip holds the prior frame after the VM clears its skip flag', () => {
  const h = make([37, 255, 7]); h.session.setSkipEvent(true); h.step();
  assert.equal(h.session.wait, null); assert.equal(h.session.isSkipping(), false);
  assert.equal(h.ctx.gameFrame, 0); assert.equal(h.paints.length, 0);
  h.step(); assert.deepEqual(h.paints, [{ frame: 1, wait: null }]);
});

test('EventMgr retirement keeps gas paused until the following GameFrame Process', () => {
  const h = make([14, 1]); h.ctx.timerRun = { running: false, remainingMs: 1000 };
  h.step(); assert.equal(h.ctx.timerRun.running, false); assert.equal(h.paints.length, 0);
  h.step(); assert.equal(h.ctx.timerRun.running, true); assert.equal(h.paints.length, 1);
});

test('the held scheduled frame is not a global input lock: the cursor route only queues and never paints outside the scheduled Render', () => {
  const h = make([14, 1]);
  h.ctx.request = 1;
  h.ctx.runAction = (_name, run) => run(0);
  h.ctx.paintOwner = { busy: () => false };
  vm.runInContext(extractHostFunctions(source, ['moveSessionCursor']).source, h.ctx);
  h.step(); assert.equal(h.paints.length, 0);
  h.ctx.moveSessionCursor(1, 0, false);
  // Pack1 queue-and-schedule: the host input callback reserves the key on the room's
  // NativeCursorInput owner; only the scheduled Process/Render consumes it.
  assert.deepEqual(h.paints, []);
  assert.equal(h.ctx.session.nativeCursorInput.key.kind, 'direction');
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 1, wait: null });
  // The held scheduled frame still paints on its own cadence; this does not claim full native input-order parity.
});

test('event-end CPU commands never write guest state and observe all15 original entries', () => {
  const commands = eventEndCommands(EVENT_END_MAPS);
  assert.deepEqual(commands.filter(c => c.call === 'onMsgLoadMap').map(c => c.args[0]), EVENT_END_MAPS);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Process').length, 180);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Render').length, 180);
  assert.equal(commands.filter(c => c.frame).length, 180);
  assert.ok(commands.every(c => ['call', 'watch', 'clock_ms', 'read', 'frame'].some(k => k in c)));
  assert.ok(commands.every(c => !('write' in c) && !('read_heap' in c)));
});

test('event-end observation parser fails closed on missing counters and misordered frame labels', () => {
  const observed_calls = [{ name: 'onMsgLoadMap', args: [35] }, ...Array.from({length:12},()=>({name:'MainFrame_Render'}))];
  const observations = Array.from({length:12}, (_,i)=>[{read:{symbol:'mainFrame'},hex:'00000000'}, {frame:`entry-35-${i}`,sha256:String(i)}]).flat();
  const good = { observed_calls, observations };
  assert.equal(eventEndNativeFrames(good, [35]).length, 12);
  assert.throws(()=>eventEndNativeFrames({...good,observations:observations.slice(1)},[35]));
  assert.throws(()=>eventEndNativeFrames({...good,observations:observations.map(o=>o.frame==='entry-35-1'?{...o,frame:'entry-35-2'}:o)},[35]));
});

test('continuing text and choices keep their paint owner; neither is mistaken for room idle', () => {
  for (const command of [[14, 1, 37, 255, 7], [14, 1, 51, 7, 8, 9, 3, 4]]) {
    const h = make(command); h.step();
    assert.ok(['dialogue', 'select'].includes(h.session.wait));
    assert.equal(h.paints.length, 1); assert.equal(h.ctx.gameFrame, 1);
    h.step(); assert.equal(h.paints.length, 2); assert.equal(h.ctx.gameFrame, 2);
  }
});

test('minigame handoff holds exactly one loader retirement frame before mounting its exclusive owner', () => {
  const h = make([14, 1, 19, 1]); h.step(); h.step();
  assert.equal(h.session.wait, 'loader'); assert.deepEqual(h.minis, []);
  const paints = h.paints.length; h.step();
  assert.equal(h.session.wait, 'minigame'); assert.deepEqual(h.minis, [1]);
  assert.equal(h.ctx.gameFrame, 1); assert.equal(h.paints.length, paints);
  assert.ok(h.paints.every(p => p.wait !== 'minigame'));
});

test('retirement predicate excludes a loader changing maps and terminal owners', () => {
  // The real gameStep is exercised with a bounded session handoff double;
  // map/terminal semantics are not inferred from a render-state-only rule.
  for (const after of [
    { mapId: 901, status: 'done', wait: null, queue: [], error: null },
    { mapId: 900, status: 'waiting', wait: 'credits', queue: [], error: null },
    { mapId: 900, status: 'waiting', wait: 'gameover', queue: [], error: null },
  ]) {
    const h = make([14, 1]), before = h.session.snapshot();
    let stepped = false;
    h.session.tick = () => { stepped = true; };
    h.session.snapshot = () => stepped ? { ...before, ...after } : before;
    h.step(); assert.equal(h.ctx.gameFrame, 1);
    if (after.wait === null) assert.equal(h.paints.length, 1);
    else assert.equal(h.paints.length, 0);
  }
});
