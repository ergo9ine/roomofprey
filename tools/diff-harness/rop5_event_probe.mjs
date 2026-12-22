// Reproduce the input scripts from run_event_* in pack5_ui_oracle.py.
// Initial mounts/explicit script switches belong here. Touch effects come
// from the actual hit control, form callbacks and the game's menu reducers.
import {
  createOptionState, optionPress, OPTION_WIRING, routeButtonPress, ROUTE_WIRING,
  gameMenuPress, GAMEMENU_WIRING, COMMON_INFO_WIRING,
  buildRoP5ExtraState, createRoP5ExtraView, rop5ExtraActivate,
  buildRoP5CollectionState, selectRoP5CollectionCategory, createRoP5CollectionView, roP5CollectionActivate,
} from '../../src/packs/rop5/ui/screens.js';
import { playWorldMapEntryMusic } from '../../src/packs/rop5/ui/router.js';
import { rop5BuildWorldMapModel } from '../../src/packs/rop5/host/boot.js';
import { ROP5_INQUIRY_NATIVE } from '../../src/packs/rop5/ui/inquiry.js';
import { insightAndSubs } from './rop5_insight_probe.mjs';
import { lockpick, minigames } from './rop5_minigame_probe.mjs';
import { openFormProbe, startScreenEffects } from './rop5_form_probe.mjs';

function panelFor(wiring, touch) {
  const row = wiring.find((w) => w.event === 1 && w.reg === touch.regIndex);
  if (!row) throw new Error('No key binding for ' + touch.formId + '/' + touch.regIndex);
  return row.panel;
}

function sound(p, action) {
  if (action.type === 'sound') p.surface.playSound(action.id);
  if (action.type === 'sound-option') p.surface.playOption(action.line, action.id);
}

async function initialPair(p, begin = true) {
  if (begin) p.begin();
  return [await p.frame(10, 10), await p.frame(45, 35)];
}

const options = {
  initialOptions: { vib: false, push: false, bg: 0, eff: 0, voice: 0, memberNo: '0', version: '1.0.0' },
};

async function optionsInteractions(p) {
  let state = createOptionState({ vib: 0, push: 0, vol: { bg: 0, eff: 0, voice: 0 } });
  await p.open(14, 'options', options);
  const frames = await initialPair(p);
  for (const [x, y, tick, count] of [[755, 227, 55, 10], [75, 579, 65, 10], [755, 262, 75, 10], [908, 49, 95, 20]]) {
    const action = optionPress(state, panelFor(OPTION_WIRING, p.tap(x, y)));
    state = action.state;
    for (const fx of action.fx) {
      if (fx.type === 'close') p.close(14);
      sound(p, fx);
    }
    if (action.fx.some((fx) => fx.type === 'close')) {
      p.advance(1);
      await p.open(13, 'systemMenu', { appear: true });
      frames.push(await p.frame(tick, count - 1));
    } else frames.push(await p.frame(tick, count));
  }
  return frames;
}

async function routeNav(p) {
  p.pump.present = false;
  await p.open(43, 'routeMap', { playAppear: true });
  p.begin();
  const frames = [await p.frame(10, 10)];
  p.surface.present();
  frames.push(await p.frame(45, 35));
  p.pump.present = true;
  const action = routeButtonPress(panelFor(ROUTE_WIRING, p.tap(894, 474)));
  const dest = action.fx.find((fx) => fx.type === 'close');
  if (!dest) throw new Error('Route did not open a subpage');
  p.close(43);
  for (const fx of action.fx) sound(p, fx);
  p.advance(8);
  await p.open(dest.formId, dest.screen, { ...options, fromMainMenu: dest.fromMainMenu });
  frames.push(await p.frame(75, 22));
  return frames;
}

async function gameMenu(p) {
  p.pump.foreground = true;
  await p.open(1, 'hud');
  await p.open(4, 'gameMenu', p.models.menu);
  const frames = await initialPair(p);
  const press = async (x, y) => {
    const action = gameMenuPress(panelFor(GAMEMENU_WIRING, p.tap(x, y)));
    for (const fx of action.fx) {
      if (fx.type === 'popup') await p.open(fx.formId, 'popup', {
        ...p.models.saved, onDismiss: ({ reason }) => { if (reason === 'touch') p.close(fx.formId); },
      });
      if (fx.type === 'menu-close') {
        p.advance(20);
        p.close(4);
      }
      sound(p, fx);
    }
  };
  await press(666, 46);
  frames.push(await p.frame(80, 35));
  p.tap(480, 320);
  frames.push(await p.frame(100, 20));
  await press(890, 70);
  frames.push(await p.frame(130, 10));
  return frames;
}

function menuMusic(p) {
  p.surface.playAudio({ k: 'chStopBgm', ch: 0 });
  p.surface.playAudio({ k: 'chPlayBgm', id: 1, ch: 0, loop: -1 });
}

async function titleToIntro(p) {
  const title = await p.open(53, 'title', p.models.title);
  p.begin();
  const frames = [await p.frame(10, 10)];
  p.advance(40);
  title.setTitleState('idle');
  await p.render();
  frames.push(await p.frame(72, 22));
  p.close(53);
  let cancelled = false;
  await p.open(44, 'intro', {
    ...p.models.intro, phase: 'appear', animatePanels: true,
    onCancel: () => { cancelled = true; },
  });
  frames.push(await p.frame(117, 45));
  p.tap(895, 65);
  if (!cancelled) throw new Error('Intro cancel not handled');
  p.advance(13);
  p.close(44);
  p.surface.playSound(99);
  await p.open(43, 'routeMap', { playAppear: true });
  menuMusic(p);
  frames.push(await p.frame(177, 47));
  return frames;
}

async function staging(p) {
  await p.open(1, 'hud', {}, { activateOnTick: true });
  p.begin();
  startScreenEffects(p);
  for (const name of ['EnableNegative', 'EnableFlashback']) {
    p.surface.enableEffect({ name, args: [1, 10] });
  }
  // Before the first Process, Draw only traverses already active layers.
  const frames = [await p.frame(0, 0)];
  // The effect manager advances on every draw, including the two sampled
  // draws. The UI advances on Process only.
  p.surface.stepEffects();
  p.surface.playAudio({ k: 'chPlayBgm', id: 1, ch: 0, loop: 1 });
  p.surface.playAudio({ k: 'evtPlaySound', args: [1, 0, 0, 100, 1, 0, 0] });
  p.surface.playAudio({ k: 'chPlayVoice', id: 0, ch: 0, loop: 1 });
  p.surface.playAudio({ k: 'chStopBgm', ch: 0 });
  p.surface.playAudio({ k: 'playVib', args: [1, 200, 0] });
  frames.push(await p.frame(15, 15));
  p.surface.stepEffects();
  frames.push(await p.frame(45, 30));
  return frames;
}

async function inquiry(p) {
  const statement = p.models.text(26, 0, 4);
  let submitted = false;
  const inquiry = await p.open(31, 'inquiry', {
    phase: 'start', statement, startText: statement, timerSec: 60,
    onSubmit: () => { submitted = true; },
  });
  p.begin();
  const frames = [await p.frame(10, 10)];
  inquiry.setState({ phase: 'answer' });
  frames.push(await p.frame(45, 35));
  p.tap(480, 410);
  if (!submitted) throw new Error('Inquiry submit not handled');
  p.surface.playSound(ROP5_INQUIRY_NATIVE.questButSound);
  inquiry.setState({ phase: 'confirm' });
  p.advance(11);
  p.pump.foreground = true;
  await p.open(8, 'popup', { mode: 'yesno', popupType: 2, playAppear: true });
  p.surface.playSound(0);
  frames.push(await p.frame(60, 4));
  return frames;
}

async function choices(p) {
  const show = async (id, answers) => {
    const form = await p.open(id, 'select', {
      ...p.models.select(2), choices: answers, stagger: true,
      onSelect: (idx) => {
        p.surface.playSound(6);
        form.setPressedIndex(idx);
      },
      onInfo: () => {
        p.surface.playSound(72);
        form.setState({ infoOpen: true });
      },
    });
    return form;
  };
  const { choices: answers } = p.models.select(2);
  await show(18, answers);
  const frames = await initialPair(p);
  p.tap(480, 197);
  frames.push(await p.frame(55, 10));
  p.tap(80, 40);
  frames.push(await p.frame(65, 10));
  p.close(18);
  await show(19, [...answers, '']);
  frames.push(await p.frame(100, 35));
  p.tap(66, 263);
  frames.push(await p.frame(115, 15));
  return frames;
}

async function inventory(p) {
  const open = () => p.open(3, 'inven', {
    tables: p.tables, items: [0, 1], selected: 1, passChars: [0, 1], passOpen: false,
    onClose: () => p.surface.playSound(15),
    onClosed: () => p.close(3),
  });
  await open();
  const frames = await initialPair(p);
  p.tap(905, 320);
  frames.push(await p.frame(55, 10));
  // As in _inven_ensure_live, a tap during dismissal can leave the next
  // sample without a form. Reopen through the normal form factory.
  async function ensureInventory() {
    if (p.adapters.has(3)) return false;
    await open();
    p.advance(45);
    return true;
  }
  p.tap(480, 117);
  p.advance(15);
  await ensureInventory();
  frames.push(await p.frame(65, 0));
  p.tap(480, 328);
  p.advance(10);
  if (!await ensureInventory()) p.advance(15);
  await ensureInventory();
  frames.push(await p.frame(95, 0));
  return frames;
}

function collectionState(p) {
  return buildRoP5CollectionState(p.tables, (_, i) => i < 64 && i % 4 !== 3, { nativeFilter: true });
}

async function collectionHome(p, onSelectTab, visited = null) {
  const overlay = visited !== null;
  await p.open(12, 'collection', { overlay });
  const tabCounts = [...p.models.tabs.tabCounts];
  // Detail navigation consumes the unread badges on both visited items.
  if (overlay) tabCounts[3] -= visited.size;
  const tabs = await p.open(58, 'collection', { tabCounts, onSelectTab, overlay });
  if (overlay) p.advance(1);
  await p.open(55, 'collection', {
    ...p.models.collection, hasTargetGoal: overlay, playAppear: !overlay,
    onReady: () => p.surface.playSound(110),
  });
  p.manager.showForm(tabs.form);
  return tabs;
}

async function collectionDetail(p) {
  p.pump.present = false;
  const state = selectRoP5CollectionCategory(collectionState(p), 3);
  let view = createRoP5CollectionView(state, { tab: 'detail', selected: 0 });
  const visited = new Set([view.selected]);
  let leaving = false;
  function onPage({ dir }) {
    const action = roP5CollectionActivate(view, { kind: dir > 0 ? 'detail-next' : 'detail-prev' });
    view = action.view;
    visited.add(view.selected);
    for (const fx of action.fx) {
      sound(p, fx);
      if (fx.type === 'collection-detail-page') page.slidePage(fx.dir, p.models.detail(fx.index));
    }
  }
  function onClose({ regIndex }) {
    const row = COMMON_INFO_WIRING.find((w) => w.reg === regIndex && w.role === 'cancel');
    p.surface.playSound(row.sound);
    leaving = true;
  }
  const open = () => p.open(15, 'collection', { ...p.models.detail(), onPage, onClose });
  let page = await open();
  const frames = await initialPair(p, false);
  for (const [x, tick] of [[910, 55], [50, 65]]) {
    p.tap(x, 370);
    p.advance(10);
    p.surface.present();
    frames.push(await p.frame(tick, 0));
  }
  p.tap(900, 40);
  if (leaving) {
    p.advance(9);
    p.close(15);
    await collectionHome(p, null, visited);
  }
  p.advance(leaving ? 5 : 15);
  p.pump.foreground = true;
  if (!p.adapters.has(15)) page = await open();
  frames.push(await p.frame(95, 15));
  return frames;
}

function extrasView(p) {
  return createRoP5ExtraView(buildRoP5ExtraState(p.tables, (_, i) => i < 2, { unread: (_, i) => i < 2 }));
}

async function enterExtra(p, id, model) {
  await p.open(43, 'routeMap');
  menuMusic(p);
  const adapter = await p.open(id, 'extra', model);
  p.close(43);
  return adapter;
}

async function extraEnding(p) {
  let view = rop5ExtraActivate(extrasView(p), { kind: 'medallion', id: 0 }).view;
  const model = () => ({ ...p.models.extra(49), items: view.categories[0].items });
  function onSelectItem({ index, item }) {
    const change = rop5ExtraActivate(view, { kind: 'item', id: index, unlocked: item.unlocked });
    view = change.view;
    for (const fx of change.fx) sound(p, fx);
    ending.setState({ ...model(), selectedIndex: view.previewIndex ?? view.selected });
  }
  const ending = await enterExtra(p, 49, { ...model(), onSelectItem });
  const frames = await initialPair(p, false);
  p.tap(722, 167);
  frames.push(await p.frame(65, 20));
  p.tap(552, 455);
  frames.push(await p.frame(85, 20));
  return frames;
}

async function extraCollection(p) {
  let extra = extrasView(p);
  let category;
  const onSelectCategory = (row) => { category = row.category; };
  await enterExtra(p, 48, { ...p.models.extra(48), onSelectCategory });
  const frames = await initialPair(p);
  p.tap(794, 295);
  const selection = rop5ExtraActivate(extra, { kind: 'medallion', id: category });
  extra = selection.view;
  const stop = () => p.surface.playAudio({ k: 'chStopBgm', ch: 0 });
  function onSelectItem({ index }) {
    const item = extra.categories[category].items[index];
    const change = rop5ExtraActivate(extra, { kind: 'item', id: index, unlocked: item.unlocked });
    extra = change.view;
    for (const fx of change.fx) {
      sound(p, fx);
      if (fx.type === 'extra-bgm-stop') stop();
      if (fx.type === 'extra-select' && extra.bgmPlaying) {
        p.surface.playAudio({ k: 'chPlayBgm', id: extra.bgmTrackId, ch: 0, loop: -1 });
      }
    }
    p.adapters.get(52).setState({ selectedIndex: extra.selected, playingIndex: extra.playingIndex, bgmPlaying: extra.bgmPlaying });
  }
  for (const fx of selection.fx) {
    if (fx.type === 'extra-category') p.close(48);
    sound(p, fx);
    if (fx.type === 'extra-page-open') {
      p.advance(8);
      await p.open(fx.formId, 'extra', { ...p.models.extra(fx.formId), onSelectItem });
    }
    if (fx.type === 'extra-bgm-stop') stop();
  }
  frames.push(await p.frame(90, 37));
  p.tap(687, 167, { process: false });
  frames.push(await p.frame(110, 20));
  p.close(52);

  let view = createRoP5CollectionView(collectionState(p), { tab: 'intro' });
  let nextTab;
  const tabs = await collectionHome(p, (row) => { nextTab = row.category; });
  frames.push(await p.frame(155, 45));
  for (const [y, tick] of [[302, 200], [398, 245]]) {
    p.tap(75, y);
    const change = roP5CollectionActivate(view, { kind: 'tab', id: nextTab });
    if (view.formId === 56) {
      const read = p.adapters.get(56).leave();
      const tabCounts = [...p.models.tabs.tabCounts];
      tabCounts[view.state.activeCategory] -= read.length;
      tabs.setState({ tabCounts });
    }
    p.manager.hideForm(p.adapters.get(view.formId).form);
    view = change.view;
    for (const fx of change.fx) {
      sound(p, fx);
      if (fx.type === 'collection-category') {
        p.advance(10);
        const page = fx.formId === 56 ? p.models.dossier('2card') : p.models.theater();
        await p.open(fx.formId, 'collection', { ...page, playAppear: true });
        tabs.setState({ activeTab: fx.category });
        p.manager.showForm(tabs.form);
      }
    }
    frames.push(await p.frame(tick, 35));
  }
  return frames;
}

async function worldMap(p) {
  const map = rop5BuildWorldMapModel(p.tables, 0);
  const entries = map.entries.filter((e) => e.loc >= 0).map((e) => ({
    ...e, current: e.loc === 0, goal: e.loc === map.cursor,
  }));
  await p.open(35, 'worldMap', {
    entries, pins: map.pins, cursor: entries.findIndex((e) => e.current),
    autoPan: true, destinationPrompt: p.models.label(114),
    onEntryMusic: () => playWorldMapEntryMusic({ playAudioEvent: p.surface.playAudio }),
    onSelectPin: () => p.surface.playSound(70), onConfirm: () => p.surface.playSound(71),
  });
  const frames = [];
  async function draw(tick, count) {
    p.advance(count);
    p.surface.present();
    frames.push(await p.frame(tick, 0));
  }
  p.pump.present = false;
  await draw(10, 10);
  p.pump.present = true;
  await draw(45, 35);
  // Both the before and after observations in _event_drag_draw_poll draw
  // the map. During automatic travel, the form owns the pointer.
  await p.sample();
  p.drag([[400, 320], [450, 320], [500, 320], [550, 320]]);
  p.advance(10);
  await p.sample();
  await draw(60, 0);
  await draw(115, 55);
  for (const tick of [135, 155]) {
    const ops = await p.sample();
    const pin = ops.filter((op) => op.kind === 'image' && op.setNo === 465)
      .map((op) => [op.x + (op.w >> 1), op.y + (op.h >> 1)])
      .find(([x, y]) => x >= 0 && x < 960 && y >= 60 && y < 580);
    if (!pin) throw new Error('No visible destination on the map');
    p.tap(pin[0], pin[1], { process: false });
    await draw(tick, 20);
  }
  return frames;
}

const scripts = {
  event_insight_22_and_subs_34: insightAndSubs,
  event_worldmap_35_select: worldMap,
  event_minigames_39_to_42_input: minigames,
  event_lockpick_play_and_sound: lockpick,
  event_extra_and_collection_nav: extraCollection,
  event_extra_ending_49_replay: extraEnding,
  event_collection_detail_15_nav: collectionDetail,
  event_inven_3_carousel_and_passchar: inventory,
  event_inquiry_lifecycle: inquiry,
  event_choice_select_18_19_info: choices,
  event_title_to_intro_close: titleToIntro,
  event_options_interactions: optionsInteractions,
  event_gamemenu_to_save_popup: gameMenu,
  event_routemap_nav_and_sound: routeNav,
  event_staging_timeline_and_audio: staging,
};

export async function runEventProbe(h, name) {
  if (!scripts[name]) throw new Error('No input script for ' + name);
  return scripts[name](await openFormProbe(h));
}
