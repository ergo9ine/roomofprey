// P3-G03 / ROP3-B25 — OptSndMenu close must restore a VALID bgm:0 / bgm:1
// from the Title, MainMenu and in-game Room, while the explicit script-release
// silence (setPlayBg(idx<0)) stays silent.
//
// Native evidence:
//   Title_SetElementFunc @0x3fb44        load clip 0 (no _iBgmIdx write)
//   MainMenu_OnMsgOpen @0x712fc          load clip 0 + SM_PlayBg(1)
//   OptSndMenu_KeyPressed @0x59c00/@0x59d70 (both arms, CLR)
//                                        SM_getPlayBgIdx -> SM_loadBgSoundClip
//                                        -> SM_PlayBg(1) restores _iBgIdx
//   EventMgr_setPlayBg @0x45188/0x451d8  _iBgmIdx := idx; idx < 0 -> release
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceRoP3Audio, createRoP3AudioAdapter, initialRoP3AudioState,
  validateRoP3AudioState,
} from '../../../src/packs/rop3/application/audio-policy.js';
import { createRoP3PatchPolicy } from '../../../src/packs/rop3/domain/patches/policy.js';

function policy(mode, fired = []) {
  return createRoP3PatchPolicy(mode, null, (event) => fired.push(event));
}

function run(events, active) {
  let state = initialRoP3AudioState();
  const trace = [];
  for (const event of events) {
    const step = advanceRoP3Audio(state, event, { policy: active });
    state = step.state;
    trace.push({ event, intents: step.intents });
  }
  return { state, intents: trace.flatMap((entry) => entry.intents), trace };
}

const titlePath = [
  { type: 'title', phase: 'enter' },
  { type: 'menu', menu: 'main', phase: 'open' },
  { type: 'menu', menu: 'options', phase: 'open' },
  { type: 'menu', menu: 'options', phase: 'close' },
];
const titleOnlyPath = [
  { type: 'title', phase: 'enter' },
  { type: 'menu', menu: 'options', phase: 'open' },
  { type: 'menu', menu: 'options', phase: 'close' },
];
const room1Path = [
  { type: 'map', music: 1 },
  { type: 'menu', menu: 'options', phase: 'open' },
  { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 }, // @0x59d70
  { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 }, // @0x59c00
];
const room0Path = [
  { type: 'map', music: 0 },
  { type: 'menu', menu: 'options', phase: 'open' },
  { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 },
];

test('P3-G03 patched: Title/MainMenu options close restores bgm:0 with _iBgmIdx still -1', () => {
  const fired = [];
  const main = run(titlePath, policy('patched', fired));
  assert.deepEqual(main.trace[3].intents, [{ play: 'bgm', id: 0, loop: 1 }],
    'MainMenu -> Sound options -> Escape restores clip 0 (@0x59c00 SM_PlayBg(1))');
  assert.equal(main.state.requestedBgmIdx, -1, '_iBgmIdx stays -1 (Title/MainMenu load clip 0 directly)');
  assert.equal(main.state.sceneBgmIdx, -1, 'out-of-game has no scene header BGM');
  assert.equal(main.state.loadedBgmIdx, 0, '_iBgIdx is the restore source @0x8a0ec');
  assert.equal(main.state.clipLoaded, true);
  assert.equal(main.state.bgmArmed, true);
  assert.equal(main.state.playingBgmIdx, 0);

  const title = run(titleOnlyPath, policy('patched'));
  assert.deepEqual(title.trace[2].intents, [{ play: 'bgm', id: 0, loop: 1 }],
    'Title -> Options -> Sound settings -> Escape also restores bgm:0');
  assert.equal(title.state.requestedBgmIdx, -1);
  assert.equal(title.state.playingBgmIdx, 0);

  assert.equal(fired.some((event) => event.id === 'ROP3-B25' && event.site === 'audio:optionsCloseSilent'), false,
    'a valid title/menu bgm:0 is not the S16-05 stale-latch silence arm');
});

test('P3-G03 patched: in-game Room bgm:1 restores once across the native double SM_PlayBg', () => {
  const fired = [];
  const { state, trace } = run(room1Path, policy('patched', fired));
  assert.deepEqual(trace[2].intents, [{ play: 'bgm', id: 1, loop: 1 }],
    'first close (OptSndMenu_KeyPressed @0x59d70) restores the loaded latch');
  assert.deepEqual(trace[3].intents, [],
    'second close (@0x59c00) coalesces instead of restarting the same track');
  assert.equal(trace.slice(2).flatMap((entry) => entry.intents).filter((intent) => intent.play === 'bgm').length, 1,
    'the two native Back calls yield exactly one play');
  assert.equal(state.requestedBgmIdx, 1);
  assert.equal(state.loadedBgmIdx, 1);
  assert.equal(state.clipLoaded, true);
  assert.equal(state.bgmArmed, true);
  assert.equal(state.playingBgmIdx, 1);
  assert.equal(state.bgmSilencedByScript, false);
  assert.equal(fired.filter((event) => event.id === 'ROP3-B25' && event.site === 'audio:coalesceOptSndClose').length, 1,
    'only the already-audible duplicate is coalesced');

  const room0 = run(room0Path, policy('patched'));
  assert.deepEqual(room0.trace[2].intents, [{ play: 'bgm', id: 0, loop: 1 }],
    'track id 0 is a valid in-game restore too (not a hard-coded title special case)');
  assert.equal(room0.state.requestedBgmIdx, 0);
  assert.equal(room0.state.playingBgmIdx, 0);
});

test('P3-G03 patched: an explicit op91(-1) release stays silent across options close', () => {
  const fired = [];
  const silence = [
    { type: 'map', music: 1 },
    { type: 'opcode', opcode: 91, operand: 0xff }, // setPlayBg(-1) @0x451d8
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 },
    { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 },
  ];
  const { state, trace } = run(silence, policy('patched', fired));
  assert.deepEqual(trace[3].intents, [], 'ROP3-B25 S16-05 keeps the scripted silence');
  assert.deepEqual(trace[4].intents, []);
  assert.equal(state.requestedBgmIdx, -1);
  assert.equal(state.loadedBgmIdx, 1, 'the stale loaded latch survives (SM_ReleaseBgSnd)');
  assert.equal(state.clipLoaded, false);
  assert.equal(state.playingBgmIdx, null);
  assert.equal(state.bgmSilencedByScript, true);
  assert.ok(fired.some((event) => event.id === 'ROP3-B25' && event.site === 'audio:optionsCloseSilent'),
    'the intentional-silence telemetry still fires');

  // A later explicit request is not silence: it reloads the freed same-ID clip
  // (ROP3-B25 S16-16) and re-arms the options-close restore.
  const requested = advanceRoP3Audio(state, { type: 'opcode', opcode: 91, operand: 1 }, { policy: policy('patched') });
  assert.deepEqual(requested.intents, [{ play: 'bgm', id: 1, loop: 1 }]);
  assert.equal(requested.state.bgmSilencedByScript, false);
});

test('P3-G03 patched: BGM gate OFF suppresses the close restore, re-enable restores', () => {
  let state = initialRoP3AudioState();
  const active = policy('patched');
  const step = (event) => { const next = advanceRoP3Audio(state, event, { policy: active }); state = next.state; return next; };

  step({ type: 'map', music: 1 });
  step({ type: 'menu', menu: 'options', phase: 'open' });
  step({ type: 'options', row: 1, value: 0 }); // SM_SetPlayBGM(0)
  assert.deepEqual(step({ type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 }).intents, [],
    'PlayBgmSound @0x8a4d8 gate keeps the track silent');
  assert.equal(state.playingBgmIdx, null);
  assert.equal(state.bgmSilencedByScript, false, 'the gate is not a script release');

  step({ type: 'menu', menu: 'options', phase: 'open' });
  step({ type: 'options', row: 1, value: 1 }); // re-enable
  assert.deepEqual(step({ type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 }).intents,
    [{ play: 'bgm', id: 1, loop: 1 }], 'the still-valid room track returns when the gate is back on');
});

test('P3-G03 strict-original keeps the verbatim native close arms', () => {
  const strict = policy('strict-original');
  const out = run(titlePath, strict);
  assert.deepEqual(out.trace[3].intents, [{ play: 'bgm', id: 0, loop: 1 }]);

  const room = run(room1Path, strict);
  assert.deepEqual(room.trace[2].intents, [{ play: 'bgm', id: 1, loop: 1 }]);
  assert.deepEqual(room.trace[3].intents, [{ stop: 'bgm' }, { play: 'bgm', id: 1, loop: 1 }],
    'strict keeps both SM_PlayBg calls (native double restart)');

  const silence = run([
    { type: 'map', music: 1 },
    { type: 'opcode', opcode: 91, operand: 0xff },
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 },
  ], strict);
  assert.deepEqual(silence.trace[3].intents, [{ play: 'bgm', id: 1, loop: 1 }],
    'strict-original still resurrects the stale latch (the bug ROP3-B25 patches)');
});

test('P3-G03 adapter: the BGM element is re-created after Options close', () => {
  const plays = [];
  const adapter = createRoP3AudioAdapter({
    policy: policy('patched'),
    publish: () => {},
    createPlayer: (src) => {
      const el = {
        src, volume: 1, loop: false,
        play() { plays.push(src); return Promise.resolve(); },
        pause() {}, load() {},
      };
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().bgmId, null, 'Sound options stops the title/menu element');
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(adapter.status().bgmId, 0, 'MainMenu bgm:0 is audible again');
  assert.equal(adapter.status().policy.playingBgmIdx, 0);

  adapter.handle({ type: 'map', music: 1 });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 });
  assert.equal(adapter.status().bgmId, 1, 'Room bgm:1 is audible again');
  assert.equal(adapter.status().policy.playingBgmIdx, 1);
  assert.equal(plays.length, 5, 'title + main + restore + room + restore (duplicate coalesced)');

  adapter.handle({ type: 'opcode', opcode: 91, operand: 0xff });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2 });
  assert.equal(adapter.status().bgmId, null, 'script silence survives the close');
  adapter.unmount();
});

test('P3-G03 state: the silence latch is a validated boolean cell', () => {
  const s = initialRoP3AudioState();
  assert.equal(s.bgmSilencedByScript, false);
  assert.throws(() => validateRoP3AudioState({ ...s, bgmSilencedByScript: undefined }),
    (error) => error?.code === 'ROP3_AUDIO');
  assert.throws(() => validateRoP3AudioState({ ...s, bgmSilencedByScript: 1 }),
    (error) => error?.code === 'ROP3_AUDIO');
});
