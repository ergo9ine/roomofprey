/** S01-06 — the pack-3 default UM_Rand stream.
 *
 *  Native rule (re-derived from scratch/apk/assets/guest/libroomofprey3.arm32):
 *    UM_Random @0x8f608: ldr the two saved cursors 0xa82b0 (= index 3) and
 *      0xa82b4 (= index 0) into the 31-word additive state table
 *      [0xa8234,0xa82b0); 0x8f638 add the two words (32-bit wrap), 0x8f63c
 *      store the sum back at the first cursor, 0x8f644 return sum >>> 1,
 *      0x8f640-0x8f678 advance both cursors and wrap at the table end.
 *    UM_Rand @0x8f698: UM_Abs (0x8f68c; a no-op for sum>>>1) then the
 *      inclusive remainder lo + value % (hi - lo + 1) through 0x9bad0.
 *    No UM_srand exists in the ELF: the cold .data image is the sequence
 *      start.
 *    MiniGame_Ana_CreateNumber @0x7a194 asks UM_Rand(0,1), (0,2)/(1,9),
 *      (0,2)/(0,8) and (0,9) with the native distinctness re-rolls.
 *    EventMgr_randCurSeeTime @0x44558 (op35 clock scramble state 11) asks
 *      UM_Rand(0,12), (0,59), (0,59).
 *  The expected values below were executed on the original function from the
 *  cold ELF state (UM_Rand 0x8f698 under Unicorn).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { createMiniGame as createRoP3MiniGame } from '../src/game/rop3/minigames/index.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { ROP3_PACK } from '../src/game/registry.js';

const root = fileURLToPath(new URL('../', import.meta.url));

const mkMap = (id) => ({
  id, imageId: 0,
  doors: [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: false })),
  conditions: { count: 0, chunks: [] },
  functions: { count: 0, chunks: [] },
  strings: { count: 0, entries: [] },
  objects: { top: [], bottom: [], default: [] },
  sprites: [], imageResources: [],
});
function session() {
  return new RoP3GameSession({
    maps: [mkMap(0)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}
const execOne = (g, op, operands) => g.execute({ id: 0, pc: 0, instructions: [] }, { opcode: op, operands, offset: 0 });

test('S01-06: the default UM_Rand starts from the cold additive state (op96 id-50 lock code)', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 96, [50, 0, 1]); // GameData_setSwitchEvent tail -> MiniGame_Ana_CreateNumber @0x7a194
  assert.deepEqual([...g.game.analogKey0], [1, 0, 2, 8],
    'UM_Rand cold draws: 0..1 -> 1, 0..2 -> 0, forced k2=2, 0..9 -> 8');
});

test('S01-06: the op35 clock scramble draws the native cold hour/minute/second', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 35, [3, 4, 5, 6]); // setEvtEffWrapTime: state 10 -> 11 after 48 frames
  let frame = null;
  for (let i = 0; i < 200 && frame === null; i += 1) {
    g.tick(50);
    const f = g.snapshot().seeTimeFrame;
    if (f && f.state === 11) frame = f;
  }
  assert.ok(frame, 'the clock reached EventMgr_randCurSeeTime state 11');
  assert.deepEqual([frame.hour, frame.min, frame.sec], [5, 54, 7],
    'UM_Rand(0,12)=5, UM_Rand(0,59)=54, UM_Rand(0,59)=7 from the cold state');
});

/* ---- the shared production call order: minigame launch and title variant ---- */

/** The REAL pack-3 host method (src/app.js rop3.minigameCreateCtx), extracted
 *  verbatim. It owns the ctx handed to MiniGame_LoadRes/Initialize. */
function rop3MinigameCreateCtx(sessionObj) {
  const src = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const a = src.indexOf('      minigameCreateCtx(slot) {\n');
  assert.ok(a > 0, 'src/app.js carries the pack-3 minigameCreateCtx host method');
  const b = src.indexOf('      minigameResolve(pack)', a);
  assert.ok(b > a, 'the host method ends before minigameResolve');
  const make = new Function('rop3', `return ({\n${src.slice(a, b)}\n}).minigameCreateCtx;`);
  return make({ session: sessionObj });
}

function clockScramble(g) {
  execOne(g, 35, [3, 4, 5, 6]); // setEvtEffWrapTime: state 10 -> 11 after 48 frames
  for (let i = 0; i < 200; i += 1) {
    g.tick(50);
    const f = g.snapshot().seeTimeFrame;
    if (f && f.state === 11) return f;
  }
  return null;
}

test('S01-06: a Light launch consumes the session UM_Rand stream before the next clock draw', () => {
  const g = session();
  g.enterMap(0);
  const ctx = rop3MinigameCreateCtx(g)(2);
  // MiniGame_Initialize @0x7e52c: slot 2 draws UM_Rand(0,1); the cold additive
  // state's first draw is 1. This is the SAME global UM_Random state the VM's
  // op35 EventMgr_randCurSeeTime @0x44558 draws from.
  assert.equal(createRoP3MiniGame(2, ctx).variant, 1,
    'MiniGame_Initialize @0x7e52c UM_Rand(0,1) = 1 from the cold state');
  const frame = clockScramble(g);
  assert.ok(frame, 'the clock reached EventMgr_randCurSeeTime state 11');
  // Native UM_Rand sequence after the single 0..1 draw: (0,12)=1, (0,59)=7,
  // (0,59)=2 (executed from the cold ELF state). Zero or two prior draws would
  // give the cold [5,54,7] or a later triplet instead.
  assert.deepEqual([frame.hour, frame.min, frame.sec], [1, 7, 2],
    'the host Light launch consumed exactly one draw from the shared stream');
});

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

async function createTitleBoot() {
  const base = path.join(root, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect() {}, drawImage() {}, fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3' });
}

test('S01-06: Title_Render draws UM_Rand(2,4) lazily from the session stream after startup initializer', async () => {
  const boot = await createTitleBoot();
  // onStartApp @0x84eb4 -> AndroidInit_initGlobal @0x31e48 ->
  // GameData_initGlobal @0x4dae8 -> GameData_initDGameData @0x4d87c ->
  // MiniGame_Ana_CreateNumber @0x4d8b0: startup key generated before Title paints.
  assert.deepEqual([...boot.session.game.analogKey0], [1, 0, 2, 8],
    'onStartApp complete global initializer consumes (0,1),(0,2),(0,8),(0,8) and stores [1,0,2,8]');

  // One plain Title_Render frame must not draw: UM_Rand(2,4) @0x40310-@0x40318
  // sits only on the mot0/mot1 overrun arms (@0x402f4-@0x40324).
  let frames = 0;
  while (boot.titleStatus().motion === 0 && frames < 200) {
    assert.equal(await boot.paintTitle(), 'title');
    frames += 1;
  }
  assert.ok(frames < 200, 'the SPR_TITLE motion-0 intro overran');
  // After the 4 startup draws, the 5th UM_Rand draw (the first title overrun draw)
  // selects 3 (UM_Rand(2,4) @0x40318).
  assert.equal(boot.titleStatus().motion, 3, 'the overrun variant is UM_Rand(2,4) = 3 after startup initializer');
  assert.deepEqual([boot.session.rng(2, 4), boot.session.rng(2, 4)], [2, 2],
    'exactly one title draw hit the shared stream; subsequent draws match native stream');
});

test('S01-06: startup-then-new-game sequence generates second native key [1,0,2,7] (with or without title overrun)', async () => {
  // Scenario A: startup with no intervening draws before new game
  const bootA = await createTitleBoot();
  assert.deepEqual([...bootA.session.game.analogKey0], [1, 0, 2, 8], 'initial startup key');
  bootA.session.resetRoP3Run(); // GameData_initDGameData @0x4d8b0 separate new-game generation
  assert.deepEqual([...bootA.session.game.analogKey0], [1, 0, 2, 7],
    'second native new-game key with no intervening draws is [1,0,2,7]');

  // Scenario B: startup -> title overrun -> new game
  const bootB = await createTitleBoot();
  while (bootB.titleStatus().motion === 0) {
    await bootB.paintTitle();
  }
  assert.equal(bootB.titleStatus().motion, 3, 'title overrun selects 3');
  bootB.session.resetRoP3Run(); // GameData_initDGameData @0x4d8b0
  assert.deepEqual([...bootB.session.game.analogKey0], [1, 0, 2, 7],
    'second native new-game key after title overrun is [1,0,2,7]');
});
