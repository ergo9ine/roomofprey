// @ts-check

import assert from 'node:assert/strict';
import test from 'node:test';

import { pickRoP6Ui } from '../../../src/packs/rop6/host/ui-audit.js';
import { applyRoP6PauseVisibility, rop6PausePickLayer } from '../../../src/packs/rop6/host/ui-audit-pause.js';
import { ROP6_INGAMEMENU_CHROME_BLOBS, ROP6_INGAMEMENU_LINKS, ROP6_INGAMEMENU_MODE_SHOW } from '../../../src/packs/rop6/ui/menus.js';

const LINK_RECTS = { cancel: { x: -4, y: 0, w: 135, h: 106 }, save: { x: 1164, y: 0, w: 120, h: 120 }, load: { x: 1061, y: 0, w: 120, h: 120 } };
const RAIL = ROP6_INGAMEMENU_MODE_SHOW.filter((row) => [0, 1, 4].includes(row.mode)).map((row) => ({ mode: row.mode, name: row.names.touch, offset: row.touchOffset, rect: { x: -3, y: 108 + row.mode * 132, w: 132, h: 128 } }));
const LINKS = Object.entries(ROP6_INGAMEMENU_LINKS).map(([link, value]) => ({ link, name: value.twinName, offset: value.twin, rect: LINK_RECTS[link] }));
const ART = { name: 'm_pnlArtworkScreen', offset: ROP6_INGAMEMENU_CHROME_BLOBS.artworkScreen, rect: { x: 0, y: 0, w: 1281, h: 769 } };
const BUTTONS = [...RAIL, ...LINKS];
const MISSION = RAIL[0]; const SUMMERY = RAIL[1]; const CANCEL = LINKS[0]; const SAVE = LINKS[1]; const LOAD = LINKS[2];

function detached(button, source, over = {}) {
  return { key: `${source === 'router' ? 'router' : 'r'}17:o${button.offset}`, name: button.name, formId: 17, offset: button.offset, rect: { ...button.rect }, source, visible: true, touchable: true, ...over };
}

function fresh() {
  const nodes = [...BUTTONS.map((button) => detached(button, 'runtime')), detached(ART, 'runtime')];
  const targets = [...BUTTONS.map((button) => detached(button, 'router')), detached(ART, 'router')];
  return { nodes, targets };
}

function ingame({ modes = [0, 1, 4], links = {}, art = false, menuMode = null } = {}) {
  const deny = () => { throw new Error('mutating pause call'); };
  const shown = { cancel: true, save: true, load: true, ...links };
  const screen = {
    rows: RAIL.map((button) => ({ mode: button.mode, offset: button.offset, rect: { ...button.rect } })),
    misc: [...LINKS, ART].map((button) => ({ offset: button.offset, rect: { ...button.rect } })),
    cancel: { offset: CANCEL.offset, rect: { ...CANCEL.rect } },
    menu: { artworkScreen: art, rowTouchShown: (mode) => modes.includes(mode), linkTouchShown: (which) => shown[which] === true, press: deny, tapRow: deny, tick: deny, settle: deny, cancel: deny, backKey: deny, setArtworkScreen: deny },
  };
  return { menu: { screen }, menuMode };
}

const at = (rows, offset) => rows.find((row) => row.formId === 17 && row.offset === offset);
function assertState(data, button, shown) {
  assert.equal(at(data.nodes, button.offset)?.visible, shown, button.name);
  const targets = data.targets.filter((target) => target.formId === 17 && target.offset === button.offset);
  assert.ok(shown ? targets.length === 1 && targets[0].visible === true && targets[0].touchable === true : targets.length === 0 || targets[0].visible === false || targets[0].touchable === false, button.name);
}

function snap(stack, nodes, targets) { return { format: 'rop6-ui-audit-v1', surface: { width: 1280, height: 768 }, mode: 'play', screen: 'pause-mode', patchMode: null, stack, nodes, targets, issues: [] }; }
const pick = (snapshot, rect) => pickRoP6Ui(snapshot, rect.x + Math.floor(rect.w / 2), rect.y + Math.floor(rect.h / 2));
function childTarget(formId, name, rect, over = {}) { return { key: `router${formId}:${name}`, name, formId, offset: null, rect: { ...rect }, source: 'router', visible: true, touchable: true, ...over }; }

test('apply hides artwork by default and gates rail and links by shown state', () => {
  const cases = [
    { modes: [0, 1, 4], links: {} },
    { modes: [1], links: { save: false } },
    { modes: [], links: { cancel: false, load: false } },
  ];
  for (const entry of cases) {
    const data = fresh();
    applyRoP6PauseVisibility(ingame(entry), data.nodes, data.targets);
    assertState(data, ART, false);
    for (const button of RAIL) assertState(data, button, entry.modes.includes(button.mode));
    for (const button of LINKS) assertState(data, button, entry.links[button.link] !== false);
  }
});

test('apply under full artwork blocks rail and save load but keeps cancel', () => {
  const cases = [
    ingame({ menuMode: { driver: 'CollectionMenu', screen: { formId: 21, state: { artOpen: { age: 0 }, artFade: null } } } }),
    ingame({ art: true, menuMode: { driver: 'SummaryMenu', screen: { formId: 19, state: {} } } }),
  ];
  for (const given of cases) {
    const data = fresh();
    applyRoP6PauseVisibility(given, data.nodes, data.targets);
    assertState(data, ART, true);
    assertState(data, CANCEL, true);
    for (const button of [...RAIL, SAVE, LOAD]) assertState(data, button, false);
  }
});

test('pick layer boosts only qualifying router controls in the pause child gap', () => {
  const stack = (childFormId) => [{ formId: 1, source: 'play' }, { formId: 17, source: 'pause-menu' }, { formId: childFormId, source: 'pause-mode' }];
  for (const button of BUTTONS) assert.equal(rop6PausePickLayer(stack(21), 2, detached(button, 'router'), true, 1), 2.5, button.name);
  for (const childFormId of [18, 19, 20, 21, 22]) assert.equal(rop6PausePickLayer(stack(childFormId), 2, detached(MISSION, 'router'), true, 1), 2.5, `child ${childFormId}`);
  const rejected = [
    [stack(21), 2, detached(ART, 'router'), true, 1],
    [stack(21), 2, detached(MISSION, 'runtime'), false, 1],
    [stack(21), 2, detached(MISSION, 'router', { key: 'router17:o2804', name: 'm_pnlTouch_CloseBtn', offset: 2804 }), true, 1],
    [stack(21), 2, detached(MISSION, 'router', { visible: false }), true, 1],
    [stack(21), 2, detached(MISSION, 'router', { touchable: false }), true, 1],
    [stack(3), 2, detached(MISSION, 'router'), true, 1],
    [stack(23), 2, detached(MISSION, 'router'), true, 1],
    [[{ formId: 1, source: 'play' }, { formId: 17, source: 'runtime' }, { formId: 21, source: 'pause-mode' }], 2, detached(MISSION, 'router'), true, 1],
    [stack(21), 3, detached(MISSION, 'router'), true, 1],
    [stack(21), 2, null, true, 1],
    [stack(21), 2, detached(MISSION, 'router'), true, 99],
    [null, 1, detached(MISSION, 'router'), true, 1],
  ];
  for (const args of rejected) assert.equal(rop6PausePickLayer(...args), args[4]);
});

test('pick prioritizes visible cancel and rail over a pause mode child', () => {
  const data = fresh();
  applyRoP6PauseVisibility(ingame({ menuMode: { driver: 'SummaryMenu', screen: { formId: 19, state: {} } } }), data.nodes, data.targets);
  const targets = [...data.targets, childTarget(19, 'cancel', CANCEL.rect), childTarget(19, 'tab0', MISSION.rect), childTarget(19, 'scrollNext', SAVE.rect), childTarget(19, 'tab1', { x: 500, y: 300, w: 200, h: 100 })];
  const snapshot = snap([{ formId: 1, source: 'play' }, { formId: 17, source: 'pause-menu' }, { formId: 19, source: 'pause-mode' }], data.nodes, targets);
  assert.equal(pick(snapshot, CANCEL.rect)?.name, 'm_pnlTouch_CancelBtn');
  assert.equal(pick(snapshot, MISSION.rect)?.name, 'm_pnlTouch_MissionBtn');
  assert.equal(pick(snapshot, SAVE.rect)?.name, 'm_pnlTouch_SaveBtn');
  assert.equal(pick(snapshot, { x: 500, y: 300, w: 200, h: 100 })?.name, 'tab1');
  assert.equal(pickRoP6Ui(snapshot, 900, 500), null);
});

test('pick lets a form 3 modal block parent and child layers', () => {
  const data = fresh();
  applyRoP6PauseVisibility(ingame({ menuMode: { driver: 'SummaryMenu', screen: { formId: 19, state: {} } } }), data.nodes, data.targets);
  const targets = [...data.targets, childTarget(19, 'tab0', MISSION.rect), childTarget(19, 'tab1', { x: 500, y: 300, w: 200, h: 100 }), childTarget(3, 'confirm', CANCEL.rect)];
  const snapshot = snap([{ formId: 1, source: 'play' }, { formId: 17, source: 'pause-menu' }, { formId: 19, source: 'pause-mode' }, { formId: 3, source: 'popup' }], data.nodes, targets);
  assert.equal(pick(snapshot, CANCEL.rect)?.formId, 3);
  assert.equal(pick(snapshot, MISSION.rect), null);
  assert.equal(pick(snapshot, { x: 500, y: 300, w: 200, h: 100 }), null);
});

test('pick falls through gated rail and save to the child but keeps shown controls', () => {
  const data = fresh();
  applyRoP6PauseVisibility(ingame({ modes: [1, 4], links: { save: false }, menuMode: { driver: 'MissionMenu', screen: { formId: 18, state: {} } } }), data.nodes, data.targets);
  const targets = [...data.targets, childTarget(18, 'childCancel', CANCEL.rect), childTarget(18, 'childMission', MISSION.rect), childTarget(18, 'childSummery', SUMMERY.rect), childTarget(18, 'childSave', SAVE.rect), childTarget(18, 'childLoad', LOAD.rect)];
  const snapshot = snap([{ formId: 1, source: 'play' }, { formId: 17, source: 'pause-menu' }, { formId: 18, source: 'pause-mode' }], data.nodes, targets);
  assert.equal(pick(snapshot, MISSION.rect)?.name, 'childMission');
  assert.equal(pick(snapshot, SAVE.rect)?.name, 'childSave');
  assert.equal(pick(snapshot, SUMMERY.rect)?.name, 'm_pnlTouch_SummeryBtn');
  assert.equal(pick(snapshot, LOAD.rect)?.name, 'm_pnlTouch_LoadBtn');
  assert.equal(pick(snapshot, CANCEL.rect)?.name, 'm_pnlTouch_CancelBtn');
});

test('pick does not boost raw pause nodes or unapproved router controls', () => {
  const unapproved = detached(SUMMERY, 'router', { key: 'router17:o2804', name: 'm_pnlTouch_CloseBtn', offset: 2804 });
  const targets = [childTarget(20, 'childMission', MISSION.rect), unapproved, childTarget(20, 'childSummery', SUMMERY.rect)];
  const snapshot = snap([{ formId: 1, source: 'play' }, { formId: 17, source: 'pause-menu' }, { formId: 20, source: 'pause-mode' }], [detached(MISSION, 'runtime')], targets);
  assert.equal(pick(snapshot, MISSION.rect)?.name, 'childMission');
  assert.equal(pick(snapshot, SUMMERY.rect)?.name, 'childSummery');
});
test('apply keeps gated cancel true with a child menu mode and hides it without one', () => {
  for (const [menuMode, shown] of [[{ driver: 'MissionMenu', screen: {} }, true], [null, false]]) {
    const data = fresh(); applyRoP6PauseVisibility(ingame({ links: { cancel: false }, menuMode }), data.nodes, data.targets); assertState(data, CANCEL, shown);
  }
});
