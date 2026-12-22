// Exercise the shipped script, field and save codecs through the play loop.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { rop5PlayGameMenuMeta } from '../../../src/packs/rop5/host/boot.js';
import {
  buildRouteNodes, buildRoP5ExtraState, createRoP5ExtraView, rop5ExtraRows, rop5ExtraActivate,
} from '../../../src/packs/rop5/ui/screens.js';
import { buildDeps } from '../../../scripts/rop5-route-verify.mjs';
import { readRoP5Dg, writeRoP5Dg } from '../../../src/packs/rop5/core/save.js';

const { boot, forms, mapEdge, createRoP5FormRouter, createRoP5PlayLoop } = await buildDeps();
const surface = { width: 960, height: 640 };
const bytes = (kind, n) => new Uint8Array(fs.readFileSync(
  new URL(`../../../public/assets5/blobs/${kind}.png/1_${n}.bin`, import.meta.url),
));
const loadField = (n) => bytes('slm', n);

function memory() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

function makePlay(storage = memory(), loader = loadField) {
  let now = 1000;
  let seq = 0;
  const router = createRoP5FormRouter({ forms, surface });
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, surface, storage, mapEdge, loadField: loader,
    router,
    art: { loadSetBytes: (n) => bytes('sprite', n) },
    audio: {
      playAudioEvent() {}, tickSound() {}, setOption() {},
      snapshot: () => ({
        ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })),
        opt: { vib: 1, bg: 60, eff: 60, voice: 60 },
      }),
    },
    measure: (_b, _p, len) => len === 3 ? 14 : 7,
    now: () => now,
  });
  function tap(x, y) {
    play.handleTouch({ seq: ++seq, kind: 'touch', phase: 'press', x, y });
    return play.handleTouch({ seq: ++seq, kind: 'touch', phase: 'release', x, y });
  }
  function run(count = 720) {
    let frame;
    for (let i = 0; i < count; i++) {
      now += 50;
      frame = play.frame();
      if (frame.refusal || frame.phase === 'done') break;
      if (frame.waits.some((w) => ['text', 'mono', 'popup'].includes(w))) tap(480, 321);
    }
    return frame;
  }
  return { play, run, tap, storage, router };
}

test('receipt #16: a fast drop uses the release point and clears all twelve pieces', () => {
  const { play, run } = makePlay();
  assert.equal(play.enterChapter(11, 108016).status, 'fired');
  assert.deepEqual(run(42).waits, ['minigame-jigsow']);
  const game = play.jigsowOf();
  assert.equal(game.order.length, 12);
  let seq = 120;
  const touch = (phase, x, y) => play.handleTouch({ seq: ++seq, kind: 'touch', phase, x, y });
  const { board, cols, pieceW, pieceH } = game;
  const x = board.x + Math.floor(pieceW / 2);
  const y = board.y + Math.floor(pieceH / 2);
  const first = game.pieces[game.order.at(-1)];
  touch('press', x + first.x, y + first.y);
  run(1);
  touch('cancelled', x, y);
  assert.equal(game.drag, null);
  assert.equal(game.order.length, 12);
  for (let left = 12; left > 0; left--) {
    const id = game.order.at(-1);
    const piece = game.pieces[id];
    const endX = x + (id % cols) * pieceW;
    const endY = y + Math.trunc(id / cols) * pieceH;
    touch('press', x + piece.x, y + piece.y);
    // A browser may send down, move and up between two game frames.
    if (left % 2 === 0) run(1);
    touch('moved', endX - 40, endY - 40);
    touch('release', endX, endY);
    run(1);
    if (left % 2 !== 0) {
      assert.equal(game.drag?.id, id, 'press wins the first frame');
      assert.equal(game.order.length, left);
      run(1);
    }
    assert.equal(game.order.length, left - 1);
    assert.equal(piece.state, 2);
  }
  assert.equal(run(100).block, 108013, 'success returns to the receipt script');
  assert.ok(play.status().events.includes('jigsow:13'));
});

// Starting at a specific event bypasses the preceding field transition.
// Supply that one missing map number using the real Dg codec.
function setMap(storage, chapter, key, map) {
  const { ed, stamp } = readRoP5Dg(storage, chapter).rec;
  ed[key] = map;
  assert.ok(writeRoP5Dg(storage, chapter, stamp, ed).ok);
}

for (const [chapter, event, items, entry] of [
  [0, 2034, [2], 2000], [9, 85033, [79, 80], 85000], [11, 108015, [89], 108000],
]) {
  test(`checkpoint #02: ${event} resumes the field without replaying an inventory mutation`, () => {
    const initial = makePlay();
    initial.play.enterChapter(chapter, event);
    assert.equal(initial.run().phase, 'done');
    const { storage } = initial;
    const pos = initial.play.positionOf();
    assert.equal(pos.block, event);
    assert.equal(pos.afterItem, true);
    const saved = storage.getItem('roomofprey5.dg.' + chapter);
    const check = (resume) => {
      const next = makePlay(storage);
      const result = resume ? next.play.resumePosition() : next.play.continueChapter({ chapter });
      assert.equal(result.block, entry);
      assert.equal(next.run(180).refusal, null);
      assert.deepEqual(next.play.status().item.slots.filter((id) => id >= 0), items);
    };
    setMap(storage, chapter, 'state_0x14', mapEdge.slotsOfBand(entry)[0]);
    const dg = storage.getItem('roomofprey5.dg.' + chapter);
    check(false);
    // Saves made before the fix have no afterItem flag.
    const legacy = { ...pos };
    delete legacy.afterItem;
    storage.setItem('roomofprey5.pos', JSON.stringify(legacy));
    storage.setItem('roomofprey5.dg.' + chapter, dg);
    check(true);
    storage.setItem('roomofprey5.pos', JSON.stringify(legacy));
    storage.setItem('roomofprey5.dg.' + chapter, saved);
    check(false);
  });
}

test('route #03: the centred first episode takes a tap at both design sizes', () => {
  const sheet = boot.tables.sheets.SET_32;
  const completion = { [-1]: 0 };
  const records = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let i = 0; i < sheet.count; i++) completion[records.getInt16(i * sheet.stride, true)] = 0;
  const route = buildRouteNodes(boot.tables, { curChapter: 0, clear: [], open: [0], completion });
  for (const width of [960, 480]) {
    const height = width * 2 / 3;
    const router = createRoP5FormRouter({ forms, surface: { width, height }, tables: boot.tables, route });
    router.open('route');
    const first = router.rowsOf('route').find((r) => r.kind === 'route-node' && r.chapter === 0);
    assert.ok(Math.abs(first.rect.x + first.rect.w / 2 - width / 2) <= 1);
    router.press(width / 2, height / 2);
    router.release(width / 2, height / 2);
    assert.ok(router.logOf().some((e) => e.fx === 'enter-game' && e.node === 0));
  }
});

test('pause #08: the mounted dojo wins over a stale construction site in the transition state', () => {
  const rt = { tables: boot.tables, gameSwitch: { getSwitchGoalIdx: () => -1 }, session: { mapState: () => ({ cur: 0 }) } };
  assert.equal(rop5PlayGameMenuMeta({ ...rt, fieldMap: 3 }).fieldMap, 3);
  assert.equal(rop5PlayGameMenuMeta(rt).fieldMap, 0);
});

for (const [chapter, head] of [[1, 1002], [5, 1116], [10, 1130]]) {
  test(`game over #05/#09: ${head} keeps the offline choice actionable and leaves once`, () => {
    const { play, run, router, tap, storage } = makePlay();
    play.setChapter(chapter);
    play.startBlock(head);
    assert.deepEqual(run(470).waits, ['retry']);
    assert.equal(tap(368, 432).panel, 'pnlTouch_LeftBtn');
    assert.deepEqual(run(10).waits, ['retry']);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameover']);
    tap(579, 429);
    assert.equal(run(90).world, 'mainmenu');
    for (let i = 0; i < 120; i++) assert.equal(play.frame().world, 'mainmenu');
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['route']);
    assert.equal(play.status().events.filter((e) => e === 'gameover-retry:giveup').length, 1);
    if (head === 1002) {
      assert.equal(play.extraOf(0, 0), 1);
      assert.equal(play.markEndingRead(1), false, 'a locked ending is not granted');
      assert.equal(play.markEndingRead(0), true);
      const reloaded = makePlay(storage).play;
      reloaded.restoreSave();
      assert.equal(reloaded.extraOf(0, 0), 2);
      assert.equal(reloaded.extraOf(0, 1), 0);
    }
  });
}

test('Extra #12/#15: arrows, all 55 icon mappings and unread status use the chosen row', () => {
  const extra = buildRoP5ExtraState(boot.tables, true, { unread: true });
  const items = extra.categories[0].items;
  assert.equal(items.length, 55);
  for (const [i, item] of items.entries()) {
    assert.equal(item.endingIcon, i === 54 ? 27 : i === 52 ? 28 : 29);
  }
  let view = createRoP5ExtraView(extra, { activeCategory: 0 });
  const select = (x, y) => {
    const row = rop5ExtraRows(view, 960, 640).find(({ rect: r }) => (
      x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
    ));
    assert.ok(row);
    view = rop5ExtraActivate(view, row).view;
  };
  for (let page = 1; page <= 10; page++) {
    select(644, 494);
    assert.equal(view.page, page);
  }
  select(545, 453);
  assert.equal(view.selected, 54);
  assert.equal(view.categories[0].items[54].unread, false);
  assert.equal(view.categories[0].items[52].unread, true);
  assert.equal(view.categories[0].unread, 54);
  select(642, 119);
  assert.equal(view.page, 9);
});

test('subfield #04: all twelve op250 sites mount their own field and leave the wait', () => {
  const sites = boot.script.decoded.chunks.flatMap((chunk) => chunk.blocks)
    .flatMap((block) => block.commands.filter((c) => c.op === 250)
      .map((c) => [block.id, c.args.argv[0].raw]));
  assert.equal(sites.length, 12);
  for (const [id, child] of sites) {
    const maps = [];
    const { play, run } = makePlay(undefined, (n) => {
      maps.push(n);
      return loadField(n);
    });
    play.enterChapter(0, id);
    const frame = run();
    assert.equal(frame.phase, 'done', `${id}: ${frame.refusal || frame.waits}`);
    assert.deepEqual(maps, [child]);
    assert.ok(play.status().events.includes('250:subfield'));
  }
});

test('subfield #04: delayed refrigerator loads, takes a child hit and closes through op251', async () => {
  let finish;
  const { play, run, tap } = makePlay(undefined, () => new Promise((resolve) => { finish = resolve; }));
  play.enterChapter(8, 74022);
  assert.deepEqual(run(90).waits, ['subfield']);
  finish(loadField(81));
  await new Promise(setImmediate);
  assert.equal(run().phase, 'done');
  assert.equal(tap(504, 161).event, 40);
  assert.equal(run().block, 81041);
  assert.equal(play.sceneView().print, null, 'dismissed fridge text leaves the arrow visible');
  assert.equal(tap(320, 614).panel, 'backBtn');
  assert.equal(run().block, 74004);
  assert.ok(play.status().events.includes('251:subfield'));
});

test('subfield #04: Continue remounts the saved office child, including hit testing', async () => {
  const initial = makePlay();
  initial.play.enterChapter(0, 4022);
  assert.equal(initial.run().phase, 'done');
  setMap(initial.storage, 0, 'state_loadNextMap', 3);
  const loads = new Map();
  const next = makePlay(initial.storage, (n) => new Promise((resolve) => loads.set(n, resolve)));
  assert.equal(next.play.continueChapter({ chapter: 0 }).status, 'pending');
  loads.get(4)(loadField(4));
  await new Promise(setImmediate);
  assert.equal(next.run(4).block, null);
  loads.get(3)(loadField(3));
  await new Promise(setImmediate);
  assert.equal(next.run().block, 5003);
  const restored = next.play.sceneView();
  assert.ok(restored.field && restored.subField, 'the outer field and the saved child both paint');
  assert.equal(restored.fade0?.alpha ?? 0, 0, 'the entry cover cannot obscure the restored office');
  assert.equal(next.tap(504, 161).event, 110);
  assert.equal(next.run().block, 5111);
  assert.equal(next.play.sceneView().print, null, 'dismissed window text leaves the arrow visible');
  assert.match(next.play.sessionOf().vmPrintState().backlog.at(-1).text, /창문/);
  for (let i = 0; i < 120 && !next.play.status().hud.live; i++) next.run(1);
  assert.equal(next.tap(320, 614).panel, 'backBtn', 'tap the center of the painted arrow');
  assert.equal(next.run().block, 5004);
  assert.equal(next.play.sceneView().subField ?? null, null);
});

test('subfield #04: missing child reports the map and terminates the wait', async () => {
  const { play, run } = makePlay(undefined, async () => { throw new Error('missing map'); });
  play.enterChapter(0, 4022);
  assert.deepEqual(run(35).waits, ['subfield']);
  await new Promise(setImmediate);
  const frame = run();
  assert.equal(frame.phase, 'refused');
  assert.equal(frame.refusal, 'rop5-play-subfield-load:4');
});
