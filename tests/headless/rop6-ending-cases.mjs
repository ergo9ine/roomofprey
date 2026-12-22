/** Extra phone walks for the six staff rolls outside the existing New Game
 *  and s30 replays. Each starts with an unlocked mission or the offline
 *  console's clear-all save. Only real gestures follow the menu entry.
 *  Run explicitly via QA_HEADLESS_CASES=tests/headless/rop6-ending-cases.mjs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ENDING_ACTION_PLANS, ROP6_ENDING_CLIMB_SPECS } from '../../scripts/rop6-route-verify.mjs';
import { decompressLzmaAlone } from '../../src/platform/primitives/lzma.js';
import { parseRoP6Script, parseRoP6ScriptFile, resolveRoP6Text } from '../../src/packs/rop6/core/script.js';
import {
  createToucher, installAssets6Shim, MOBILE_CONTEXT_OPTIONS, crossOf, hitCenter, mapOf, parseHits, popupOf, waitsOf,
} from './lib/rop6-touch.mjs';
import { mintLadderStore } from './rop6-replay-cases.mjs';

export { MOBILE_CONTEXT_OPTIONS };

const entryMaps = new Map([[112150, 108], [224003, 223], [311003, 307], [393010, 378], [394004, 378]]);
const needsTap = (ds) => popupOf(ds) || waitsOf(ds).some((w) => ['text', 'printpopup', 'itempop'].includes(w));
const describe = (ds) => [ds.rop6State, ds.rop6Block, ds.rop6Waits, ds.rop6Timer, ds.rop6Fire].join('/');

function movesFor({ bullets, planKind }) {
  if (!bullets) return ENDING_ACTION_PLANS[planKind];
  return [
    { a: 'tap', uid: 7 },
    ...Array.from({ length: bullets }, (_, i) => ({ a: 'tap', uid: i + 2 })),
    ...Array.from({ length: bullets }, (_, i) => ({ a: 'merge', x: 239, y: 240 + i })),
    { a: 'pass', item: 240 + bullets, char: 0 },
  ];
}

// On map 378 the timer and patrols keep moving while the inventory is closed.
// Wait for the early part of a safe interval. A patrol can also start a line.
async function waitForPatrol(T, move) {
  await T.poll(async () => {
    const ds = await T.ds();
    assert.equal(ds.rop6State, 'play', describe(ds));
    if (needsTap(ds)) {
      await T.execStep({ a: 'advance' });
      return { ok: false, detail: describe(ds) };
    }
    const timer = /^1:R\+:(\d+):(\d+)/.exec(ds.rop6Timer || '');
    const safe = timer && (move.a === 'merge' || Number(timer[2]) === 378010) && Number(timer[1]) >= 1550;
    return { ok: safe && !waitsOf(ds).length, detail: describe(ds) };
  }, 100000, 'safe interval between patrols on map 378', 55);
}

async function walkMission(ctx, T, spec) {
  const { episode, row, id } = spec;
  const moves = movesFor(spec);
  await T.neutralPage();
  const minted = await mintLadderStore(ctx.page, null, row, episode, entryMaps.get(id));
  assert.deepEqual(minted.skipped, []);
  await T.bootPage('');
  await T.titleToHub();
  await T.hubToEpisode();
  await T.switchEpisodeTab(episode);
  const start = await T.startMissionRow(row);
  ctx.record({ episode, row, entry: start.rop6Block });
  T.state.strict = true;

  const maps = new Set();
  let next = 0, idle = 0, block;
  for (let i = 0; i < 1800; i += 1) {
    const { ds, state, waits } = await T.settlePlayerWait({ quietMs: 285 });
    const map = mapOf(ds)?.map;
    if (Number.isInteger(map)) maps.add(map);
    if (ds.rop6Block !== block) {
      block = ds.rop6Block;
      ctx.record({ block, map, next });
    }
    if (state === 'quiet' && Number(block) === id && ds.rop6State === 'mainmenu') {
      assert.equal(next, moves.length, 'all planned gestures ran');
      assert.ok(maps.has(entryMaps.get(id)), 'visited the expected mission map');
      return { maps: [...maps], moves: next, source: 'unlocked mission', row };
    }
    assert.notEqual(state, 'stuck', describe(ds));
    if (needsTap(ds)) {
      await T.execStep({ a: 'advance' });
    } else {
      const move = moves[next];
      if (waits.includes('choice')) {
        assert.equal(move?.a, 'choice', describe(ds));
      } else if (state === 'quiet' && (!move || move.a === 'choice')) {
        assert.ok(++idle <= 16, 'no progress ' + describe(ds));
        await T.sleep(650);
        continue;
      } else {
        assert.equal(state, 'quiet', describe(ds));
      }
      if (map === 378) await waitForPatrol(T, move);
      ctx.record({ next, move });
      await T.execStep(move);
      next += 1;
    }
    idle = 0;
  }
  throw new Error('mission did not finish at ' + id);
}

// The canvas reports the calling block 395000 through the subroutine. Check
// each displayed line against op64 in the subroutine, in order, including
// repetitions. Do not assume that the parent block proves this ending.
function hiddenEndingLines(id) {
  const bytes = fs.readFileSync(new URL('../../public/assets6/blobs/script000.png/container.bin', import.meta.url));
  const { chunks } = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  for (const c of chunks) {
    if (c.index === 0 || !c.stream) continue;
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
    const target = blocks.find((b) => b.id === id);
    if (!target) continue;
    return target.commands.filter((v) => v.op === 64).map((v) => {
      const offset = Buffer.from(v.args).readUInt32LE(4);
      return resolveRoP6Text(c.stream, bank, offset).text.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
    });
  }
  throw new Error('missing ending block ' + id);
}

async function walkHiddenEnding(ctx, T, spec) {
  const lines = hiddenEndingLines(spec.id);
  assert.equal(lines.length, 44);
  const save = await T.consoleClearAll();
  await T.restoreStorage(save);
  await T.bootPage('');
  await T.titleToHub();
  await T.hubToEpisode();
  await T.switchEpisodeTab(spec.episode);
  const hits = parseHits((await T.ds()).rop6EpisodeHits);
  assert.ok(hits.some((h) => h.name === 'down0'), 'mission list available');
  const button = hits.find((h) => h.name === 'new');
  assert.ok(button, 'New Game remains available when missions are unlocked');
  const p = hitCenter(button);
  await T.tap(p.x, p.y);
  await T.poll(async () => {
    const ds = await T.ds();
    return { ok: ds.rop6State === 'play' && Number(ds.rop6Block) === spec.head, detail: describe(ds) };
  }, 30000, 'episode six opening choice');
  T.state.strict = true;
  await T.execStep({ a: 'choice', row: 1 });
  const first = await T.ds();
  assert.ok(crossOf(first).includes('select-answer:322006'));
  assert.equal(mapOf(first).map, 395);
  ctx.record({ choice: 322006, parent: first.rop6Block, subroutine: spec.id });
  for (const [index, line] of lines.entries()) {
    const { ds, waits } = await T.settlePlayerWait();
    assert.equal(ds.rop6Block, '395000');
    assert.ok(waits.includes('text'), describe(ds));
    assert.equal(ds.rop6Text, line, 'hidden ending line ' + (index + 1));
    await T.execStep({ a: 'advance' });
  }
  return { maps: [322, 395], lines: lines.length, source: 'offline clear all' };
}

function endingCase(spec) {
  const hidden = spec.mode === 'bridge-clear-all';
  const target = hidden ? 395000 : spec.id;
  const id = 'rop6-ending-' + spec.id;
  return {
    id, title: 'Pack 6 staff roll ' + spec.id + (hidden ? ' via the offline clear-all save' : ' via mission ' + spec.row),
    layer: 'browser-live', tags: ['mobile', 'touch', 'rop6', 'game6', 'ending'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS }, timeoutMs: 3600000,
    run: async (ctx) => {
      await installAssets6Shim(ctx.page);
      const T = createToucher(ctx.page, { base: ctx.baseUrl });
      const route = await (hidden ? walkHiddenEnding : walkMission)(ctx, T, spec);
      const ds = await T.ds();
      assert.equal(Number(ds.rop6Block), target);
      assert.equal(ds.rop6Save, 'saved:' + target);
      assert.match(ds.rop6Play, /^done:/);
      assert.equal(ds.rop6State, 'mainmenu');
      assert.deepEqual(waitsOf(ds), []);
      assert.deepEqual(T.errors, []);
      ctx.record({ id: spec.id, save: ds.rop6Save, state: ds.rop6State, play: ds.rop6Play, taps: T.stats.taps });
      // These walks start with prepared progress, outside the runner's
      // unseeded New Game ending evidence contract.
      return { coverage: { maps: route.maps, endings: [], features: [id] }, ...route, target, staff: spec.id, taps: T.stats.taps };
    },
  };
}

export const cases = ROP6_ENDING_CLIMB_SPECS.filter((s) => entryMaps.has(s.id) || s.id === 395002).map(endingCase);
