import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRop6TutorialPresenter } from '../../../src/packs/rop6/host/tutorial.js';
import {
  createRop6CashHelp,
  createRop6FirstCashHelp,
  rop6FirstCashHelpWarmSets,
} from '../../../src/packs/rop6/host/cash-help.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';

const frame = (done, data, cut, tagData, tagCut) => ({ done, data, cut, tagData, tagCut });
const AGE0 = frame(false, 0, 0, -1, -1);
const tut = (overrides = {}) => {
  const snapshot = { shown: true, source: 'op240', id: 23, formId: 36, step: 0, steps: [503, 1], ...overrides };
  if (Array.isArray(snapshot.steps)) snapshot.steps = [...snapshot.steps];
  return snapshot;
};
function fixture(parts = 1, overrides = {}) {
  const presenter = createRop6TutorialPresenter();
  const play = {};
  const draws = [];
  const draw = (drawn) => {
    draws.push(drawn === null ? null : { ...drawn });
    return typeof parts === 'function' ? parts(draws.length - 1) : parts;
  };
  const present = (tick, ov = overrides, owner = play) => presenter.present(owner, tut(ov), tick, draw);
  const release = (tick, ov = overrides, owner = play) => presenter.release(owner, tut(ov), tick);
  const phase = () => presenter.phase();
  const run = (first, last, ov = overrides, owner = play) => {
    let done = false;
    for (let tick = first; tick <= last; tick += 1) done = present(tick, ov, owner);
    return done;
  };
  return { presenter, play, draw, draws, present, release, phase, run };
}

function cashTables({ sprite = 562, tag = 3, switchId = 33, count = 39, extraStep = false } = {}) {
  const stride = 20;
  const rows = new Uint8Array(stride * Math.max(count, 0));
  if (count > 38) {
    const view = new DataView(rows.buffer);
    const base = 38 * stride;
    for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
    view.setInt16(base, sprite, true);
    view.setInt16(base + 2, tag, true);
    if (extraStep) view.setInt16(base + 4, 563, true);
    view.setInt32(base + 0x10, switchId, true);
  }
  return { sheets: { SET_08: { count, stride, rows } } };
}

function cashHost() {
  let bodyReady = true;
  let throwArt = false;
  const cut = { frame: 0, dx: 0, dy: 0, link: 0, duration: 0 };
  const parsed = {
    header: { imageSetNo: 7 },
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
    spriteDatas: [0, 1, 2].map(() => ({ cuts: Array.from({ length: 9 }, () => ({ ...cut })) })),
    links: [],
  };
  const ctx = {
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, setTransform() {}, beginPath() {}, rect() {}, clip() {},
    fillRect() {}, strokeRect() {}, drawImage() {},
  };
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: () => null,
    infoBytes: () => new Uint8Array(0),
    ensureSprite(set) {
      if (set === 562) {
        if (throwArt) throw new Error('art refused');
        return bodyReady ? { st: 'ready', parsed } : { st: 'loading' };
      }
      return set === 478 ? { st: 'ready', parsed } : { st: 'loading' };
    },
    ensureImage: () => ({ st: 'ready', im: { w: 20, h: 20, rgba: new Uint8Array(1600) } }),
    images: new Map([['7/0', { st: 'ready', im: { w: 20, h: 20, rgba: new Uint8Array(1600) } }]]),
    imageSetOfSprite: () => 7,
    spriteSetsToParsed: () => new Map([[562, parsed], [478, parsed]]),
    paintCtx: () => ctx,
  };
  host.setBodyReady = (ready) => { bodyReady = ready === true; };
  host.setThrowArt = (throwing) => { throwArt = throwing === true; };
  return host;
}

test('tutorial presenter latches first positive paint across fresh snapshots without release', () => {
  const host = fixture((call) => (call < 2 ? 0 : 1));
  assert.equal(host.phase(), '');
  assert.equal(host.present(100), false);
  assert.equal(host.phase(), 'entering');
  assert.equal(host.run(101, 131), false);
  assert.deepEqual(host.draws.slice(0, 3), [AGE0, AGE0, AGE0]);
  assert.deepEqual(host.draws[3], frame(false, 0, 1, -1, -1));
  assert.deepEqual(host.draws[10], frame(false, 0, 8, -1, -1));
  assert.deepEqual(host.draws[11], frame(false, 1, 0, -1, -1));
  assert.deepEqual(host.draws[30], frame(false, 1, 0, 1, 0));
  assert.deepEqual(host.draws[31], frame(false, 1, 0, 0, 0));
  assert.equal(host.phase(), 'ready');
});

test('tutorial presenter ignores cold releases before the first positive paint', () => {
  const host = fixture((call) => (call < 2 ? 0 : 1));
  assert.equal(host.phase(), '');
  assert.equal(host.release(200), true);
  assert.equal(host.present(200), false);
  assert.equal(host.phase(), 'entering');
  assert.equal(host.release(201), true);
  assert.equal(host.run(201, 231), false);
  assert.deepEqual(host.draws.slice(0, 3), [AGE0, AGE0, AGE0]);
  assert.deepEqual(host.draws[30], frame(false, 1, 0, 1, 0));
  assert.deepEqual(host.draws[31], frame(false, 1, 0, 0, 0));
  assert.equal(host.phase(), 'ready');
  assert.equal(host.release(232), true);
  assert.equal(host.phase(), 'closing');
  assert.equal(host.present(232), false);
  assert.deepEqual(host.draws[32], frame(false, 2, 0, 2, 1));
  assert.equal(host.release(233), true);
  assert.equal(host.present(233), false);
  assert.deepEqual(host.draws[33], frame(false, 2, 1, 2, 2));
  host.run(234, 235);
  assert.deepEqual(host.draws[35], frame(false, 2, 3, -1, -1));
  assert.equal(host.present(236), true);
  assert.equal(host.draws.length, 36);
  assert.equal(host.phase(), '');
  assert.equal(host.present(237), false);
  assert.equal(host.draws.length, 36);
});

test('tutorial presenter ignores a release at age 28 and accepts one at age 29', () => {
  const host = fixture();
  assert.equal(host.run(1000, 1028), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 1, 0, 1, 0));
  assert.equal(host.release(1028), true);
  assert.equal(host.phase(), 'entering');
  assert.equal(host.release(1029), true);
  assert.equal(host.phase(), 'closing');
  assert.equal(host.present(1029), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 0, 2, 1));
  assert.equal(host.run(1030, 1032), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 3, -1, -1));
  assert.equal(host.present(1033), true);
  assert.equal(host.phase(), '');
});

test('tutorial presenter duplicate after acceptance does not retime the exit', () => {
  const host = fixture();
  assert.equal(host.run(1000, 1053), false);
  assert.equal(host.release(1054), true);
  assert.equal(host.present(1054), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 0, 2, 1));
  assert.equal(host.release(1055), true);
  assert.equal(host.phase(), 'closing');
  assert.equal(host.present(1055), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 1, 2, 2));
  assert.equal(host.run(1056, 1057), false);
  assert.equal(host.present(1058), true);
  assert.equal(host.phase(), '');
});

test('tutorial presenter uses real source rows at contracted release ages and durations', () => {
  const rows = [
    ['op240', 23, [503, 1], 48, 4],
    ['timer', 22, [502, 1], 4, 4],
    ['talent', 15, [495, 3], 0, 4],
    ['talent', 16, [496, 1], 0, 4],
    ['op240', 45, [795, 3], 54, 9],
    ['cashshop-help', 38, [562, 3], 54, 9],
  ];
  for (const [source, id, steps, releaseAge, duration] of rows) {
    const host = fixture(1, { source, id, steps });
    const doneAge = Math.max(29, releaseAge) + duration;
    host.run(1000, 999 + releaseAge);
    assert.equal(host.release(1000 + releaseAge), true);
    assert.equal(host.present(1000 + releaseAge), false);
    if (releaseAge < 29) {
      assert.equal(host.phase(), 'entering');
      host.run(1001 + releaseAge, 1028);
      assert.equal(host.release(1029), true);
      assert.equal(host.present(1029), false);
      assert.equal(host.run(1030, 1000 + doneAge), true);
    } else {
      assert.equal(host.run(1001 + releaseAge, 1000 + doneAge), true);
    }
    assert.equal(host.draws.length, doneAge);
    assert.deepEqual(host.draws.at(-1), frame(false, 2, duration - 1, -1, -1));
    assert.equal(host.phase(), '');
  }
});

test('tutorial presenter closes on a fresh tap after the 60 tick missing art fallback', () => {
  const host = fixture(0);
  assert.equal(host.release(700), true);
  assert.equal(host.run(700, 759), false);
  assert.deepEqual(host.draws, Array.from({ length: 60 }, () => AGE0));
  assert.equal(host.present(760), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 1, 0, 0, 11));
  assert.equal(host.phase(), 'ready');
  assert.equal(host.release(761), true);
  assert.equal(host.phase(), 'closing');
  assert.equal(host.present(761), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 0, 2, 1));
  assert.equal(host.run(762, 764), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 2, 3, -1, -1));
  assert.equal(host.present(765), true);
  assert.equal(host.draws.length, 65);
  assert.equal(host.phase(), '');
  assert.equal(host.present(766), false);
  assert.equal(host.draws.length, 65);
});

test('tutorial presenter resets on play source id step and pair changes', () => {
  const host = fixture();
  const other = {};
  host.present(100);
  assert.equal(host.release(101), true);
  host.present(101);
  host.present(102, {}, other);
  host.present(103, { source: 'timer' }, other);
  host.present(104, { source: 'timer', id: 45 }, other);
  host.present(105, { source: 'timer', id: 45, step: 1 }, other);
  const changed = { source: 'timer', id: 45, step: 1, steps: [504, 2] };
  host.present(106, changed, other);
  assert.deepEqual(host.draws.slice(2), Array.from({ length: 5 }, () => AGE0));
  assert.equal(host.run(107, 135, changed, other), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 1, 0, 0, 0));
});

test('tutorial presenter resets on hide and on tick rewind', () => {
  const host = fixture();
  host.present(200);
  assert.equal(host.release(201), true);
  host.present(201);
  assert.equal(host.presenter.present(host.play, tut({ shown: false }), 202, host.draw), false);
  assert.equal(host.presenter.release(host.play, null, 203), false);
  assert.equal(host.presenter.present(host.play, null, 204, host.draw), false);
  assert.equal(host.draws.length, 2);
  assert.equal(host.phase(), '');
  assert.equal(host.present(205), false);
  assert.equal(host.release(206), true);
  assert.equal(host.present(206), false);
  assert.equal(host.present(150), false);
  assert.deepEqual(host.draws.at(-1), AGE0);
  assert.equal(host.run(151, 179), false);
  assert.deepEqual(host.draws.at(-1), frame(false, 1, 0, 0, 0));
});

test('tutorial presenter falls back through draw null for unsupported snapshots', () => {
  const invalid = [
    { formId: 35 }, { formId: null }, { id: 14 }, { id: 46 }, { id: null }, { id: '23' },
    { steps: null }, { steps: [] }, { steps: [503] }, { steps: [503, 1, 504, 2] },
    { steps: [-1, 1] }, { steps: [1.5, 1] }, { steps: ['503', 1] },
    { steps: [503, -1] }, { steps: [503, 4] }, { steps: [503, 1.5] }, { steps: [503, '1'] },
    { tags: [true, false, true, false] }, { visibleTags: [true, false, true, false] },
    { tagMask: 5 }, { hiddenTags: ['m_sgTouchTag1'] },
  ];
  for (const overrides of invalid) {
    const host = fixture(1, overrides);
    assert.equal(host.release(100), false);
    assert.equal(host.present(100), false);
    assert.deepEqual(host.draws, [null]);
    assert.equal(host.phase(), '');
  }
  const host = fixture();
  host.run(200, 201);
  assert.equal(host.present(202, { tagMask: 5 }), false);
  assert.equal(host.draws.at(-1), null);
  assert.equal(host.present(203), false);
  assert.deepEqual(host.draws.at(-1), AGE0);
});

test('independent tutorial presenters keep separate timing and done state', () => {
  const first = fixture();
  const second = fixture(1, { source: 'talent', id: 15, steps: [495, 3] });
  first.present(400);
  second.present(400);
  first.release(401);
  first.present(401);
  second.present(401);
  first.run(402, 429);
  second.run(402, 429);
  assert.deepEqual(first.draws.at(-1), frame(false, 1, 0, 0, 0));
  assert.deepEqual(second.draws.at(-1), frame(false, 1, 0, 0, 0));
  assert.equal(first.phase(), 'ready');
  assert.equal(first.release(430), true);
  assert.equal(first.present(430), false);
  assert.deepEqual(first.draws.at(-1), frame(false, 2, 0, 2, 1));
  assert.equal(second.present(430), false);
  assert.deepEqual(second.draws.at(-1), frame(false, 1, 0, 0, 1));
  assert.equal(first.run(431, 433), false);
  assert.equal(first.present(434), true);
  assert.equal(first.phase(), '');
  assert.equal(second.phase(), 'ready');
  assert.equal(second.present(431), false);
  assert.deepEqual(second.draws.at(-1), frame(false, 1, 0, 0, 2));
});

test('cash help controller paints row 38 and closes over 9 ticks after an age 54 release', () => {
  const ctrl = createRop6CashHelp(cashTables());
  assert.ok(ctrl);
  const host = cashHost();
  for (let tick = 2000; tick <= 2053; tick += 1) {
    const painted = ctrl.paint(host, tick);
    assert.equal(painted.status, tick < 2029 ? 'entering' : 'shown');
    assert.ok(painted.ink > 0);
    if (tick === 2008) assert.equal(ctrl.release(2008), true);
  }
  assert.equal(ctrl.release(2054), true);
  assert.equal(ctrl.release(2055), false);
  for (let tick = 2054; tick <= 2062; tick += 1) {
    const painted = ctrl.paint(host, tick);
    assert.equal(painted.status, 'closing');
    assert.ok(painted.ink > 0);
  }
  assert.deepEqual(ctrl.paint(host, 2063), { ink: 0, status: 'done' });
  assert.deepEqual(ctrl.paint(host, 2064), { ink: 0, status: 'done' });
  assert.equal(ctrl.release(2064), false);
});

test('cash help controller ignores cold and age 28 releases while warming', () => {
  const ctrl = createRop6CashHelp(cashTables());
  assert.ok(ctrl);
  const host = cashHost();
  host.setBodyReady(false);
  assert.deepEqual(ctrl.paint(host, 3000), { ink: 0, status: 'pending' });
  assert.equal(ctrl.release(3000), true);
  assert.equal(ctrl.release(3001), true);
  assert.deepEqual(ctrl.paint(host, 3001), { ink: 0, status: 'pending' });
  host.setBodyReady(true);
  const first = ctrl.paint(host, 3002);
  assert.equal(first.status, 'entering');
  assert.ok(first.ink > 0);
  assert.equal(ctrl.paint(host, 3029).status, 'entering');
  assert.equal(ctrl.release(3030), true);
  assert.equal(ctrl.paint(host, 3030).status, 'entering');
  assert.equal(ctrl.release(3031), true);
  assert.equal(ctrl.release(3031), false);
  for (let tick = 3031; tick <= 3039; tick += 1) {
    const painted = ctrl.paint(host, tick);
    assert.equal(painted.status, 'closing');
    assert.ok(painted.ink > 0);
  }
  assert.deepEqual(ctrl.paint(host, 3040), { ink: 0, status: 'done' });
  assert.equal(ctrl.release(3040), false);
});

test('cash help controller refuses missing or malformed row 38 tables', () => {
  const invalid = [
    null, undefined, {}, { sheets: {} }, { sheets: { SET_08: null } },
    cashTables({ count: 38 }), cashTables({ switchId: 32 }), cashTables({ sprite: 561 }),
    cashTables({ tag: 2 }), cashTables({ extraStep: true }),
    { sheets: { SET_08: { count: 39, stride: 20, rows: new Uint8Array(10) } } },
  ];
  for (const tables of invalid) assert.equal(createRop6CashHelp(tables), null);
  assert.ok(createRop6CashHelp(cashTables()));
});

test('cash help controller returns unavailable after 60 ticks with no positive body', () => {
  const expectUnavailable = (host) => {
    const ctrl = createRop6CashHelp(cashTables());
    assert.ok(ctrl);
    for (let tick = 4000; tick <= 4059; tick += 1) {
      assert.deepEqual(ctrl.paint(host, tick), { ink: 0, status: 'pending' });
    }
    assert.deepEqual(ctrl.paint(host, 4060), { ink: 0, status: 'unavailable' });
    assert.deepEqual(ctrl.paint(host, 4061), { ink: 0, status: 'unavailable' });
    assert.equal(ctrl.release(4061), false);
  };
  const loading = cashHost();
  loading.setBodyReady(false);
  expectUnavailable(loading);
  expectUnavailable(null);
  const throwing = cashHost();
  throwing.setThrowArt(true);
  expectUnavailable(throwing);
});

test('cash help controllers keep fresh independent state across opens', () => {
  const tables = cashTables();
  const first = createRop6CashHelp(tables);
  const second = createRop6CashHelp(tables);
  assert.ok(first && second);
  const host = cashHost();
  assert.equal(first.paint(host, 8000).status, 'entering');
  assert.equal(second.paint(host, 8000).status, 'entering');
  assert.equal(first.release(8054), true);
  assert.equal(first.paint(host, 8054).status, 'closing');
  assert.equal(second.paint(host, 8054).status, 'shown');
  assert.equal(second.release(8054), true);
  assert.equal(second.paint(host, 8062).status, 'closing');
  assert.deepEqual(second.paint(host, 8063), { ink: 0, status: 'done' });
  const reopened = createRop6CashHelp(tables);
  assert.ok(reopened);
  assert.equal(reopened.paint(host, 9000).status, 'entering');
  assert.equal(reopened.release(9000), true);
  assert.equal(reopened.paint(host, 9029).status, 'shown');
  assert.equal(reopened.release(9029), true);
  assert.equal(reopened.paint(host, 9029).status, 'closing');
  assert.equal(reopened.paint(host, 9037).status, 'closing');
  assert.deepEqual(reopened.paint(host, 9038), { ink: 0, status: 'done' });
  const viaContext = createRop6CashHelp(tables);
  assert.ok(viaContext);
  assert.equal(viaContext.paint({ rop6UiArtHost: () => host }, 9500).status, 'entering');
});

const FIRST_CASH_SWITCH = 33;

/**
 * Build a real game switch and offline net pair for the first cash guide.
 * Each persist record captures the tutorial state seen by the save leg.
 * @param {number} state
 * @returns {any}
 */
function firstCashPlay(state = 0) {
  const gs = createRoP6GameSwitch();
  if (state !== 0) gs.setSwitchTutorial(FIRST_CASH_SWITCH, state);
  const saves = [];
  const net = createRoP6Net({
    gs,
    persist: (saveCase) => {
      saves.push({ saveCase, state: gs.getSwitchTutorial(FIRST_CASH_SWITCH) });
    },
  });
  return { gs, net, play: { gameSwitch: () => gs, net }, saves };
}

/**
 * Paint a tick range and require pending paints with no ink.
 * @param {any} ctrl
 * @param {any} host
 * @param {number} first
 * @param {number} last
 * @returns {void}
 */
function paintPendingRange(ctrl, host, first, last) {
  for (let tick = first; tick <= last; tick += 1) {
    assert.deepEqual(ctrl.paint(host, tick), { ink: 0, status: 'pending' });
  }
}

test('first cash help gates states 0 1 and 3 and refuses invalid switches', () => {
  for (const state of [0, 1, 3]) {
    const { gs, play } = firstCashPlay(state);
    assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), state);
    if (state === 3) {
      assert.equal(gs.setSwitchTutorial(FIRST_CASH_SWITCH, 2), false);
      assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), 3);
    }
    const ctrl = createRop6FirstCashHelp(cashTables(), play);
    assert.ok(ctrl);
    const host = cashHost();
    paintPendingRange(ctrl, host, 0, 8);
    const first = ctrl.paint(host, 9);
    assert.equal(first.status, 'entering');
    assert.ok(first.ink > 0);
  }
  const seen = firstCashPlay(2);
  assert.equal(seen.gs.getSwitchTutorial(FIRST_CASH_SWITCH), 2);
  assert.equal(createRop6FirstCashHelp(cashTables(), seen.play), null);
  const valid = firstCashPlay(0);
  const invalidPlays = [
    null,
    {},
    { net: valid.net },
    { gameSwitch: () => null, net: valid.net },
    { gameSwitch: () => ({}), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => -1 }), net: valid.net },
  ];
  for (const play of invalidPlays) {
    assert.equal(createRop6FirstCashHelp(cashTables(), play), null);
  }
  assert.equal(createRop6FirstCashHelp(null, valid.play), null);
});

test('first cash help warm sets target row 38 for unseen states with a fresh array', () => {
  for (const state of [0, 1, 3]) {
    const { gs, play, saves } = firstCashPlay(state);
    const tables = cashTables();
    const rowsBefore = Uint8Array.from(tables.sheets.SET_08.rows);
    const sets = rop6FirstCashHelpWarmSets(tables, play);
    assert.deepEqual(sets, [562, 478]);
    const repeated = rop6FirstCashHelpWarmSets(tables, play);
    assert.notEqual(repeated, sets, 'each call returns a fresh array');
    sets[0] = 1;
    sets.push(999);
    assert.deepEqual(repeated, [562, 478], 'mutating one result leaves another result intact');
    assert.deepEqual(rop6FirstCashHelpWarmSets(tables, play), [562, 478]);
    assert.deepEqual(tables.sheets.SET_08.rows, rowsBefore, 'the warm lookup leaves table rows unchanged');
    assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), state, 'the warm lookup leaves switch 33 unchanged');
    assert.deepEqual(saves, [], 'the warm lookup writes no save');
  }
});

test('first cash help warm sets stay empty for seen unknown invalid getter and bad tables', () => {
  const tables = cashTables();
  const rowsBefore = Uint8Array.from(tables.sheets.SET_08.rows);
  const seen = firstCashPlay(2);
  const empty = rop6FirstCashHelpWarmSets(tables, seen.play);
  assert.deepEqual(empty, [], 'the seen state warms nothing');
  empty.push(562);
  assert.deepEqual(rop6FirstCashHelpWarmSets(tables, seen.play), [], 'an empty result is fresh on each call');
  const unknownPlays = [4, -1, null, undefined, '1', 1.5].map((state) => ({
    gameSwitch: () => ({ getSwitchTutorial: () => state }),
  }));
  const invalidPlays = [
    null,
    undefined,
    {},
    { gameSwitch: () => null },
    { gameSwitch: () => ({}) },
    {
      gameSwitch: () => ({
        getSwitchTutorial: () => { throw new Error('refused-by-test-switch'); },
      }),
    },
    { gameSwitch: () => { throw new Error('refused-by-test-play'); } },
    ...unknownPlays,
  ];
  for (const play of invalidPlays) {
    assert.deepEqual(rop6FirstCashHelpWarmSets(tables, play), []);
  }
  assert.deepEqual(tables.sheets.SET_08.rows, rowsBefore, 'refused lookups leave table rows unchanged');
  assert.equal(seen.gs.getSwitchTutorial(FIRST_CASH_SWITCH), 2, 'refused lookups leave switch 33 unchanged');
  assert.deepEqual(seen.saves, [], 'refused lookups write no save');

  const valid = firstCashPlay(0);
  const badTables = [
    null,
    undefined,
    {},
    { sheets: {} },
    { sheets: { SET_08: null } },
    cashTables({ count: 38 }),
    cashTables({ switchId: 32 }),
    cashTables({ sprite: 561 }),
    cashTables({ tag: 2 }),
    cashTables({ extraStep: true }),
    { sheets: { SET_08: { count: 39, stride: 20, rows: new Uint8Array(10) } } },
  ];
  for (const bad of badTables) {
    assert.deepEqual(rop6FirstCashHelpWarmSets(bad, valid.play), []);
  }
  assert.equal(valid.gs.getSwitchTutorial(FIRST_CASH_SWITCH), 0);
  assert.deepEqual(valid.saves, []);
});

test('first cash help keeps relative manual timing and records done once', () => {
  const { gs, net, play, saves } = firstCashPlay(0);
  const ctrl = createRop6FirstCashHelp(cashTables(), play);
  assert.ok(ctrl);
  const host = cashHost();
  const start = 5000;
  for (let tick = start; tick < start + 9; tick += 1) {
    assert.deepEqual(ctrl.paint(host, tick), { ink: 0, status: 'pending' });
    if (tick === start + 4) assert.equal(ctrl.release(tick), true);
  }
  const visible = ctrl.paint(host, start + 9);
  assert.equal(visible.status, 'entering');
  assert.ok(visible.ink > 0);
  assert.equal(ctrl.paint(host, start + 37).status, 'entering');
  assert.equal(ctrl.release(start + 37), true);
  assert.equal(ctrl.paint(host, start + 38).status, 'shown');
  for (let tick = start + 39; tick <= start + 60; tick += 1) {
    assert.equal(ctrl.paint(host, tick).status, 'shown');
  }
  assert.equal(ctrl.release(start + 63), true);
  for (let tick = start + 63; tick <= start + 71; tick += 1) {
    const painted = ctrl.paint(host, tick);
    assert.equal(painted.status, 'closing');
    assert.ok(painted.ink > 0);
  }
  assert.deepEqual(ctrl.paint(host, start + 72), { ink: 0, status: 'done' });
  assert.deepEqual(saves, [{ saveCase: 7, state: 2 }]);
  assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), 2);
  assert.deepEqual(net.sd.tutorialDone, [FIRST_CASH_SWITCH]);
  const task14 = net.exchanges.filter((rec) => rec.task === 14);
  assert.equal(task14.length, 1);
  assert.equal(task14[0].result, 0);
  assert.equal(task14[0].params, 'i=33');
  assert.deepEqual(ctrl.paint(host, start + 73), { ink: 0, status: 'done' });
  assert.deepEqual(ctrl.paint(host, start + 73), { ink: 0, status: 'done' });
  assert.equal(ctrl.release(start + 73), false);
  assert.equal(saves.length, 1);
  assert.equal(net.exchanges.filter((rec) => rec.task === 14).length, 1);
  assert.equal(createRop6FirstCashHelp(cashTables(), play), null);
  const manual = createRop6CashHelp(cashTables());
  assert.ok(manual);
  const manualStart = start + 1000;
  const manualFirst = manual.paint(host, manualStart);
  assert.equal(manualFirst.status, 'entering');
  assert.ok(manualFirst.ink > 0);
  assert.equal(manual.paint(host, manualStart + 28).status, 'entering');
  assert.equal(manual.release(manualStart + 29), true);
  assert.equal(manual.paint(host, manualStart + 29).status, 'closing');
  for (let tick = manualStart + 30; tick <= manualStart + 37; tick += 1) {
    assert.equal(manual.paint(host, tick).status, 'closing');
  }
  assert.deepEqual(manual.paint(host, manualStart + 38), { ink: 0, status: 'done' });
  assert.equal(saves.length, 1);
  assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), 2);
});

test('first cash help bounds missing art and still completes on late art', () => {
  const missing = firstCashPlay(0);
  const missingCtrl = createRop6FirstCashHelp(cashTables(), missing.play);
  assert.ok(missingCtrl);
  const missingHost = cashHost();
  missingHost.setBodyReady(false);
  paintPendingRange(missingCtrl, missingHost, 0, 68);
  assert.deepEqual(missingCtrl.paint(missingHost, 69), { ink: 0, status: 'unavailable' });
  missingHost.setBodyReady(true);
  assert.deepEqual(missingCtrl.paint(missingHost, 70), { ink: 0, status: 'unavailable' });
  assert.equal(missingCtrl.release(70), false);
  assert.deepEqual(missing.saves, []);
  assert.equal(missing.gs.getSwitchTutorial(FIRST_CASH_SWITCH), 0);
  assert.deepEqual(missing.net.sd.tutorialDone, []);
  assert.equal(missing.net.exchanges.filter((rec) => rec.task === 14).length, 0);
  const late = firstCashPlay(1);
  const lateCtrl = createRop6FirstCashHelp(cashTables(), late.play);
  assert.ok(lateCtrl);
  const lateHost = cashHost();
  lateHost.setBodyReady(false);
  paintPendingRange(lateCtrl, lateHost, 0, 19);
  lateHost.setBodyReady(true);
  const lateFirst = lateCtrl.paint(lateHost, 20);
  assert.equal(lateFirst.status, 'entering');
  assert.ok(lateFirst.ink > 0);
  assert.equal(lateCtrl.paint(lateHost, 48).status, 'entering');
  assert.equal(lateCtrl.release(49), true);
  for (let tick = 49; tick <= 57; tick += 1) {
    assert.equal(lateCtrl.paint(lateHost, tick).status, 'closing');
  }
  assert.deepEqual(lateCtrl.paint(lateHost, 58), { ink: 0, status: 'done' });
  assert.deepEqual(late.saves, [{ saveCase: 7, state: 2 }]);
  assert.equal(late.gs.getSwitchTutorial(FIRST_CASH_SWITCH), 2);
});

/**
 * Record body blits on a cash host context.
 * Each entry keeps drawable size and destination geometry only.
 * @param {any} host
 * @returns {any[]}
 */
function recordCashDraws(host) {
  const draws = [];
  host.ctx2d.drawImage = (drawable, ...rest) => {
    draws.push([drawable?.width, drawable?.height, ...rest]);
  };
  return draws;
}

test('first cash help redraws the same tick into a fresh host and restarts on rewind', () => {
  const { gs, play, saves } = firstCashPlay(0);
  const ctrl = createRop6FirstCashHelp(cashTables(), play);
  assert.ok(ctrl);
  const host = cashHost();
  const initialDraws = recordCashDraws(host);
  paintPendingRange(ctrl, host, 0, 8);
  assert.equal(ctrl.paint(host, 9).status, 'entering');
  assert.ok(initialDraws.length > 0);
  const redrawHost = cashHost();
  const redrawDraws = recordCashDraws(redrawHost);
  assert.equal(ctrl.paint(redrawHost, 9).status, 'entering');
  assert.deepEqual(redrawDraws, initialDraws);
  redrawDraws.length = 0;
  paintPendingRange(ctrl, redrawHost, 8, 16);
  assert.deepEqual(redrawDraws, []);
  assert.equal(ctrl.paint(redrawHost, 17).status, 'entering');
  assert.deepEqual(redrawDraws, initialDraws);
  assert.deepEqual(saves, []);
  assert.equal(gs.getSwitchTutorial(FIRST_CASH_SWITCH), 0);
});
