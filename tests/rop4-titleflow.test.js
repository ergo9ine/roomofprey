/** RoP4 title & boot flow (titleflow job, own file only).
 *
 * Reversal: `.analysis/rop4/spec-scene/titleflow.md` + fixtures
 * `tests/fixtures/rop4-titleflow/**` (ChangeFrame catalogue, boot steps,
 * menu tables, df1882_0 UI-scene subset, scene-0 entry decode).
 * Proves the NEW module `src/game/rop4/titleflow.js` (imports no VM):
 * catalogue pins against fixtures, then three drives — New Game to the
 * scene-0 handoff, Continue from the specified minimal save, gallery and
 * back — asserting transitions, handoffs and label sources from the
 * committed catalogs (`public/assets4/content.json`) and save layout
 * (`tests/fixtures/rop4-save/minimal.json`).
 *
 * No image is opened anywhere (hard rule): asserts run on frame ids,
 * sequences, menu entries and state writes only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_FRAME_CLASSES,
  ROP4_VERBS,
  ROP4_MENUFRAME_ENTRIES,
  ROP4_GAMESTART_BUTTONS,
  ROP4_NEWLOAD_SLOTS,
  ROP4_OPTION_ROWS,
  ROP4_OPTION_BYTES,
  ROP4_OPTION_BGM_INDEX,
  ROP4_OPTION_SFX_INDEX,
  ROP4_OPTION_ROW_COUNT,
  sanitizeRoP4OptionRow,
  setRoP4OptionByte,
  toggleRoP4SoundOption,
  ROP4_GALLERY_TABS,
  ROP4_GALLERY_CELLS,
  ROP4_SYSTEM_MENU,
  evalScene0Entry,
  enterGameFromSave,
  createTitleFlow,
} from '../src/game/rop4/titleflow.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fx = (n) => JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-titleflow', n), 'utf8'));
const framesFx = fx('frames.json');
const transFx = fx('transitions.json');
const menusFx = fx('menus.json');
const uiFx = fx('uiscenes.json');
const bootFx = fx('boot.json');
const s0Fx = fx('scene0entry.json');
const content = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'content.json'), 'utf8'));
const minimal = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save', 'minimal.json'), 'utf8'));

/* ---------------- catalogue pins ---------------- */

test('rop4 titleflow: 31-frame catalogue is closed (0..30, no gap)', () => {
  assert.equal(Object.keys(ROP4_FRAME_CLASSES).length, 31);
  assert.equal(framesFx.frames.length, 31);
  for (let id = 0; id <= 30; id += 1) {
    assert.ok(ROP4_FRAME_CLASSES[id], `frame ${id} catalogued`);
    assert.equal(framesFx.frames[id].id, id);
    assert.equal(ROP4_FRAME_CLASSES[id].cls, framesFx.frames[id].class);
  }
  // Spot pins against the CreateFrame stubs (re-read this session).
  assert.deepEqual(ROP4_FRAME_CLASSES[1], { cls: 'TitleFrame', ctor: '0xce40c', uiScene: '25_TITLE' });
  assert.deepEqual(ROP4_FRAME_CLASSES[8], { cls: 'ColEnd', ctor: '0xd511c', uiScene: '8_COLLEC_END', note: 'ending gallery' });
  assert.equal(ROP4_FRAME_CLASSES[11].ctor, ROP4_FRAME_CLASSES[12].ctor, 'NewLoad 11/12 share stub 0x98578');
  assert.equal(ROP4_FRAME_CLASSES[20].ctor, ROP4_FRAME_CLASSES[22].ctor, 'BuyCollection 20/21/22 share a stub');
});

test('rop4 titleflow: 5 navigator verbs with addresses', () => {
  assert.deepEqual(Object.keys(ROP4_VERBS).map(Number), [1, 2, 3, 4, 5]);
  assert.equal(ROP4_VERBS[1].addr, '0x49a38');
  assert.equal(ROP4_VERBS[2].addr, '0x4a728');
  assert.equal(framesFx.verbs.length, 5);
});

test('rop4 titleflow: quicksave/gallery/boot transitions pinned', () => {
  const byPair = new Map(transFx.transitions.map((t) => [`${t.frame},${t.sub}`, t]));
  // op42 + op23 + DoSaveSlot all ChangeFrame(2,0xd).
  assert.deepEqual(byPair.get('2,13').sites, ['0x8b17c', '0x8b6b0', '0xc8180']);
  // Boot enters TitleFrame; splash exits to MenuFrame.
  assert.deepEqual(byPair.get('1,1').sites, ['0x98b94']);
  // Gallery sibling path exists and names the ColEnd readers.
  const gal = byPair.get('5,8');
  assert.ok(gal.sites.length >= 4, 'gallery (5,8) has collection-hub writers');
  assert.deepEqual(gal.sites, ['0x52034', '0x54298', '0xa4f18', '0xc3c48', '0xd45a8'],
    'gallery (5,8) writers: Mission/CollectDetail/Keyword/ProfileBase/ColEnd onReleased (whole-text bl scan)');
  // No frame id outside 0..30 anywhere in the scan.
  assert.equal(transFx.frameRange, 'no frame id outside 0..30 observed at any of the 158 call sites');
});

test('rop4 titleflow: UI scenes carry the title button geometry', () => {
  const byName = Object.fromEntries(uiFx.scenes.map((s) => [s.name, s]));
  assert.equal(byName['25_TITLE'].components.length, 1);
  const main = byName['12_MAIN'];
  assert.equal(main.components[0].name, 'bg');
  assert.equal(main.components[0].frames.length, 7, 'main menu bg has 7 hit frames = 7 entries');
  const gs = byName['13_GAMESTART'].components.find((c) => c.name === 'gamestart_bg');
  assert.equal(gs.frames.length, 4, 'GameStart bg has 4 button frames');
  assert.equal(byName['14_NEW_LOAD'].components.filter((c) => c.name.startsWith('newload_')).length, 3);
  assert.equal(byName['8_COLLEC_END'].components.filter((c) => /^04_c_end\d/.test(c.name)).length, 12);
  assert.equal(ROP4_GALLERY_CELLS, 12);
});

test('rop4 titleflow: scene-0 entry fixture matches the committed scenario', () => {
  const sc = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-scenario', 'scenario.json'), 'utf8'));
  const s0 = sc.scenes.find((s) => s.id === 0);
  assert.deepEqual(s0.header, s0Fx.header);
  assert.equal(s0.conditions.chunks[0].hex, s0Fx.entry.hex);
  assert.equal(s0.functions.chunks[0].hex, s0Fx.funcs.F0.hex);
  assert.equal(s0.functions.chunks[1].hex, s0Fx.funcs.F1.hex);
});

/* ---------------- drive 1: New Game → scene-0 handoff ---------------- */

test('rop4 titleflow drive: New Game reaches the scene-0 handoff', () => {
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  const t0 = flow.boot();
  assert.deepEqual({ frame: t0.verb, sub: t0.frame }, { frame: 1, sub: 1 });
  assert.equal(t0.screen, 'TitleFrame');
  const t1 = flow.tapTitle();
  assert.deepEqual({ frame: t1.verb, sub: t1.frame }, { frame: 1, sub: 0 });
  const t2 = flow.selectMenuEntry(0);
  assert.deepEqual({ frame: t2.verb, sub: t2.frame }, { frame: 1, sub: 10 });
  assert.equal(t2.screen, 'GameStart');
  const t3 = flow.gameStartButton(0, { saveExists: false });
  assert.deepEqual({ frame: t3.verb, sub: t3.frame }, { frame: 2, sub: 11 });
  assert.equal(flow.snapshot().newLoadMode, 'new');
  const handoff = flow.newLoadSlot(0, { occupied: false, locked: false });
  assert.equal(handoff.kind, 'enterGame');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
  assert.equal(handoff.screen, 'GameFrame');
  assert.equal(handoff.saveMode, 'new');
  // Fresh player owns no episode: default F0 → scene 163.
  const gate = evalScene0Entry({ buy1: false, buy2: false });
  assert.deepEqual(gate, { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' });
});

test('rop4 titleflow drive: buy-guarded arms route to scene 48', () => {
  assert.equal(evalScene0Entry({ buy2: true }).scene, 48);
  assert.equal(evalScene0Entry({ buy1: true, buy2: false }).scene, 48);
  assert.equal(evalScene0Entry({ buy1: true, buy2: false }).chunk, 'F1');
  assert.equal(evalScene0Entry({ buy1: true, buy2: true }).arm, 'cond0(2)', 'slot-2 arm wins (C0 order)');
});

/* ---------------- drive 2: Continue from the minimal save ---------------- */

test('rop4 titleflow drive: Continue loads the minimal save and hands off', () => {
  // Minimal-save shape per save.md §6 (DGame 0x1582 zero base + lanes).
  assert.equal(minimal.sizeHex, '0x1582');
  assert.ok(minimal.dgame['+0x46'].includes('15 param'), 'param lane documented');
  assert.ok(minimal.common['+0x01'].includes('ending'), 'ending lane documented');
  assert.match(minimal.notCovered, /run-only/, 'select bank absent by design');
  const entered = enterGameFromSave({
    paramBytes: [0, 10, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eventBytes: new Array(0xa3).fill(0),
    situBytes: new Array(8).fill(0),
    endingBytes: new Array(11).fill(0),
  });
  assert.equal(entered.kind, 'enterGame');
  assert.deepEqual({ frame: entered.frame, sub: entered.sub }, { frame: 1, sub: 2 });
  assert.equal(entered.saveMode, 'load');
  assert.equal(entered.banks.param[1], 10, 'cond-8 param cell armed (max corpus threshold 10)');
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(0);
  const t = flow.gameStartButton(1, { saveExists: false });
  assert.deepEqual({ frame: t.verb, sub: t.frame }, { frame: 2, sub: 12 }, 'Continue opens NewLoad/load');
  const handoff = flow.newLoadSlot(1, { occupied: true, locked: false });
  assert.equal(handoff.saveMode, 'load');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
  // The scene-0 buy gate stays live after a load (purchase flags are FS-side).
  assert.equal(evalScene0Entry({ buy1: false, buy2: false }).scene, 163);
});

test('rop4 titleflow: save seam fails closed on bad lanes', () => {
  assert.throws(() => enterGameFromSave({ paramBytes: [0, 0] }), /paramBytes must be 15 bytes/);
  assert.throws(() => enterGameFromSave({ endingBytes: new Array(5).fill(0) }), /endingBytes must be 11 bytes/);
});

/* ---------------- drive 3: gallery and back ---------------- */

test('rop4 titleflow drive: gallery from the collection hub and back', () => {
  assert.equal(content.endings.length, 40, 'df1588 serves 40 ending rows');
  for (const e of content.endings) {
    assert.ok('title' in e && 'categoryLabel' in e && 'dsc' in e, 'CollectDetail content keys (cells are sprite-only @0xd2eb0 — titles never label a cell)');
  }
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(1, { savePresent: true });
  assert.equal(flow.snapshot().screen, 'CharMenu');
  const g = flow.openGallery(2); // CE_TabInit mode 2 = cat{2,3} special
  assert.equal(g.screen, 'ColEnd');
  assert.equal(g.tab, 'e03');
  assert.equal(g.button, 12);
  assert.equal(g.sfx, 201);
  assert.equal(g.cells, 12);
  assert.equal(g.page, 0);
  assert.equal(g.labels, undefined, 'no per-cell titles: the native pages the FILTERED UNLOCKED list ([this,#0x80]), sprites only');
  const all = flow.back();
  assert.equal(all.verb, 3, 'pop returns to the collection hub (ReturnFrame @0x4a138)');
  assert.equal(flow.snapshot().screen, 'CharMenu');
  assert.equal(flow.openGallery(3).tab, 'tep_all', 'mode 3 = the button-9 all-40 tab');
  const ep = flow.galleryEpisodeTab('04_c_tep_e01');
  assert.equal(ep.tab, '04_c_tep_e01');
  const back = flow.back({ toRoot: true });
  assert.equal(back.verb, 4, 'pop-to-root via TopState');
  assert.equal(flow.snapshot().screen, 'MenuFrame');
  assert.deepEqual(flow.snapshot().stack, []);
  // Move BACK means: `g.tab === 'endings'` + `g.labels[0] === endings[0].title`
  // were the pins of the INVENTED tabs/labels (roles profiles/keywords/
  // endings/missions over the CE_GetAttainmentCnt filter arms). ROP4_GALLERY_TABS
  // is now the CE_TabInit contract (button 9..12 -> mode 3/0/1/2, SFX 198..201)
  // and openGallery carries no labels — reviving either re-creates the pack-2
  // relapse the hub-faithful audit named.
});

test('rop4 titleflow: menu guards fail closed', () => {
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  flow.tapTitle();
  assert.throws(() => flow.selectMenuEntry(1), /needs a save file/, 'collection hub gated without save');
  assert.throws(() => flow.selectMenuEntry(3), /excluded/, 'shop surface excluded');
  assert.throws(() => flow.selectMenuEntry(9), /unknown entry/, 'no 8th menu entry');
  flow.selectMenuEntry(0);
  assert.throws(() => flow.gameStartButton(2), /excluded/, 'gift/redeem excluded');
  const pop = flow.gameStartButton(3);
  assert.equal(pop.popup, 'confirm-delete');
  const wiped = flow.gameStartConfirm(true);
  assert.equal(wiped.action, 'wipe-profile');
  assert.equal(flow.snapshot().wiped, true);
});

test('rop4 titleflow: system menu quit-to-title and option rows', () => {
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  flow.boot();
  const q = flow.systemMenuEntry(3);
  assert.deepEqual({ frame: q.verb, sub: q.frame }, { frame: 1, sub: 0 });
  assert.throws(() => flow.systemMenuEntry(0), /save slots/);
  assert.throws(() => flow.systemMenuEntry(7), /unknown entry/);
  assert.equal(ROP4_SYSTEM_MENU.length, 5);
  assert.equal(ROP4_OPTION_ROWS.length, 5);
  assert.equal(ROP4_MENUFRAME_ENTRIES.length, 7);
  assert.equal(ROP4_GAMESTART_BUTTONS.length, 4);
  assert.equal(ROP4_NEWLOAD_SLOTS.length, 3);
  assert.equal(ROP4_GALLERY_TABS.length, 4);
  assert.equal(bootFx.steps.length, 8, 'boot sequence has 8 pinned steps');
});

test('rop4 titleflow: Option row->byte map is reversed (11 bytes, sound rows proven)', () => {
  // Reversal: `.analysis/rop4/spec-content/options.md` — FileSystem option
  // struct `FS+0x12+i` == Option record `+i` == `Option+0x90+i` mirror.
  assert.equal(ROP4_OPTION_BYTES.length, 11);
  const byFs = new Map(ROP4_OPTION_BYTES.map((b) => [b.fs, b]));
  // BGM/SFX on-off bytes: range {0,1}, default 1, separate writers.
  assert.deepEqual(
    [byFs.get(0x13).rec, byFs.get(0x13).def, byFs.get(0x13).range],
    [0x01, 1, [0, 1]],
  );
  assert.deepEqual(
    [byFs.get(0x14).rec, byFs.get(0x14).def, byFs.get(0x14).range],
    [0x02, 1, [0, 1]],
  );
  assert.match(byFs.get(0x13).writer, /check01_sound_bg/);
  assert.match(byFs.get(0x14).writer, /check07_sound_ef/);
  // Row linkage: sound/vibration/speed rows proven by the comp dispatch;
  // graphic/screen share the SelectPop path (row split flagged UNKNOWN).
  assert.deepEqual(ROP4_OPTION_ROWS[0].bytes, [0x12, 0x13, 0x14]);
  assert.equal(ROP4_OPTION_ROWS[0].bytesProven, true);
  assert.deepEqual(ROP4_OPTION_ROWS[3].bytes, [0x15]);
  assert.equal(ROP4_OPTION_ROWS[3].bytesProven, true);
  assert.equal(ROP4_OPTION_ROWS[1].bytesProven, false);
  assert.equal(ROP4_OPTION_ROWS[4].bytesProven, false);
  // optionRow carries the record + handler cite.
  const flow = createTitleFlow({ content, uiscenes: uiFx });
  const row = flow.optionRow(0);
  assert.deepEqual(row.bytes, [0x12, 0x13, 0x14]);
  assert.match(row.via, /0xbee4c/);
  assert.throws(() => flow.optionRow(5), /unknown row/);
});

test('rop4 titleflow: sound-row toggle writes record bytes 1/2 with the native {0,1} gate', async () => {
  const { ROP4_OPTION_DEFAULTS } = await import('../src/game/rop4/save4.js');
  const { ROP4_OPTION_BGM_REC_OFFSET, ROP4_OPTION_SFX_REC_OFFSET } = await import('../src/render/rop4/audio-host.js');
  // Three spellings of the same lanes stay pinned together.
  assert.equal(ROP4_OPTION_BGM_INDEX, 0x01);
  assert.equal(ROP4_OPTION_SFX_INDEX, 0x02);
  assert.equal(ROP4_OPTION_ROW_COUNT, 11);
  assert.equal(ROP4_OPTION_BGM_INDEX, ROP4_OPTION_BGM_REC_OFFSET);
  assert.equal(ROP4_OPTION_SFX_INDEX, ROP4_OPTION_SFX_REC_OFFSET);
  assert.equal(ROP4_OPTION_DEFAULTS[ROP4_OPTION_BGM_INDEX], 1);
  assert.equal(ROP4_OPTION_DEFAULTS[ROP4_OPTION_SFX_INDEX], 1);

  const muted = toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'bgm');
  assert.equal(muted[ROP4_OPTION_BGM_INDEX], 0, 'BGM toggle flips record byte 1 (comp-8 frame 0 @0xbf3ac)');
  assert.equal(muted[ROP4_OPTION_SFX_INDEX], 1, 'SFX byte untouched by the BGM toggle');
  const back = toggleRoP4SoundOption(muted, 'bgm');
  assert.deepEqual(back, [...ROP4_OPTION_DEFAULTS], 'toggle twice restores the row');
  const sfxMuted = toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'sfx');
  assert.equal(sfxMuted[ROP4_OPTION_SFX_INDEX], 0, 'SFX toggle flips record byte 2 (comp-8 frame 1 @0xbf430)');

  // Range gates: the writers only produce {0,1}, so anything else throws.
  assert.throws(() => toggleRoP4SoundOption([...ROP4_OPTION_DEFAULTS], 'level'), /bgm.*sfx/);
  assert.throws(() => toggleRoP4SoundOption([2, 5, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'bgm'), /native \{0,1\}/);
  assert.throws(() => toggleRoP4SoundOption([1, 1], 'bgm'), /11-byte/);
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 1, 2), /native range 0\.\.1/);
  assert.deepEqual(
    setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 0, 4).slice(0, 1),
    [4],
    'level byte keeps its native 0..4 range (writer caps @0xbf0ac/@0xbf3f8)',
  );
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 0, 5), /native range 0\.\.4/);
  assert.throws(() => setRoP4OptionByte([...ROP4_OPTION_DEFAULTS], 11, 1), /unknown option index/);
  assert.deepEqual(sanitizeRoP4OptionRow([...ROP4_OPTION_DEFAULTS]), [...ROP4_OPTION_DEFAULTS]);
});
