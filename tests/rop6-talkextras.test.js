/** RoP6 (회색도시 2) G10 talk-extras proofs: skip/auto/backlog cells, the
 * narration window, the credits skip UI, the map-mission banner and the
 * item-get popup — driven on the REAL form blobs, the REAL sheets and the
 * REAL script bytes through the real modules.
 *
 * Guest cites: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_BANNER_CELLS,
  ROP6_COMMON_CELLS,
  ROP6_INGAME_BUTTON_SOUNDS,
  ROP6_ITEMPOP_CELLS,
  ROP6_ITEM_LAYOUT,
  ROP6_NARR_CELLS,
  ROP6_SKIPUI_CELLS,
  ROP6_TALKEXTRAS_FORMS,
  ROP6_TALK_CELLS,
  createRoP6ItemPop,
  createRoP6MapBanner,
  createRoP6Mono,
  createRoP6SkipAuto,
  mountRoP6TalkextrasForm,
  roP6BannerTap,
  roP6CommonTap,
  roP6ItemIconFromRowBytes,
  roP6ItemPopTap,
  roP6NarrTap,
  roP6OnlySkipTap,
  roP6TalkAutoToggle,
  roP6TalkTap,
  roP6TalkextrasCell,
  roP6TalkextrasHit,
} from '../src/ui/rop6/talkextras.js';
import {
  ROP6_BANNER_MAP_STYLE,
  ROP6_BANNER_MISSION_STYLE,
  ROP6_ITEMPOP_DESC_STYLE,
  ROP6_ITEMPOP_NAME_STYLE,
  ROP6_MONO_STYLE,
  bannerOps,
  blitRoP6ImageOps,
  countRoP6RasterPx,
  createRoP6Raster,
  itemPopOps,
  monoOps,
  talkIndicatorOps,
} from '../src/render/rop6/talkextras-paint.js';
import { getRoP6Cell, getRoP6Text, parseRoP6Tables } from '../src/game/rop6/tables.js';
import { parseRoP6ScriptFile, resolveRoP6Text } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', `1_${n}.bin`)));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(
  path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'),
)));

const countFFFD = (s) => (s.match(/�/g) || []).length;

test('G10 forms mount with their named cells at blob-exact rects', () => {
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, ROP6_TALKEXTRAS_FORMS.TALK);
  assert.ok(!m2.refusal, m2.refusal);
  // Device runtime geometry (1_1.bin through `fnUiAdjustAreaByAnchor
  // @0x1b387c` + the trunc(v+0.5) zoom scale): the skip/auto/backlog
  // sprites ride their right/bottom-aligned twins; taps land on the twins.
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.skip).rect, { x: 1190, y: 729, w: 116, h: 49 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.auto).rect, { x: 44, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.backlog).rect, { x: 301, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.autoTap).rect, { x: 46, y: 715, w: 236, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.skipTap).rect, { x: 1180, y: 715, w: 100, h: 53 });
  assert.deepEqual(roP6TalkextrasCell(m2, ROP6_TALK_CELLS.backlogTap).rect, { x: 303, y: 715, w: 236, h: 53 });

  const m16 = mountRoP6TalkextrasForm(blob(15), INFO, ROP6_TALKEXTRAS_FORMS.NARR);
  assert.ok(!m16.refusal, m16.refusal);
  assert.deepEqual(roP6TalkextrasCell(m16, ROP6_NARR_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });

  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, ROP6_TALKEXTRAS_FORMS.SKIPUI);
  assert.ok(!m40.refusal, m40.refusal);
  assert.deepEqual(roP6TalkextrasCell(m40, ROP6_SKIPUI_CELLS.tap).rect, { x: 0, y: 0, w: 1280, h: 768 });

  const m6 = mountRoP6TalkextrasForm(blob(5), INFO, ROP6_TALKEXTRAS_FORMS.MAPMISSION);
  assert.ok(!m6.refusal, m6.refusal);
  assert.deepEqual(roP6TalkextrasCell(m6, ROP6_BANNER_CELLS.mapName).rect, { x: 0, y: 427, w: 1280, h: 35 });
  assert.deepEqual(roP6TalkextrasCell(m6, ROP6_BANNER_CELLS.missionName).rect, { x: 0, y: 369, w: 1280, h: 45 });

  const m15 = mountRoP6TalkextrasForm(blob(14), INFO, ROP6_TALKEXTRAS_FORMS.ITEMPOP);
  assert.ok(!m15.refusal, m15.refusal);
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.name).rect, { x: 400, y: 365, w: 723, h: 45 });
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.desc).rect, { x: 400, y: 419, w: 720, h: 80 });
  assert.deepEqual(roP6TalkextrasCell(m15, ROP6_ITEMPOP_CELLS.icon).rect, { x: 1146, y: 371, w: 120, h: 120 });

  const m7 = mountRoP6TalkextrasForm(blob(6), INFO, ROP6_TALKEXTRAS_FORMS.COMMONEVENT);
  assert.ok(!m7.refusal, m7.refusal);
  assert.deepEqual(roP6TalkextrasCell(m7, ROP6_COMMON_CELLS.skip).rect, { x: 1190, y: 729, w: 116, h: 49 });

  // Foreign forms refuse; unknown cells refuse; nothing throws.
  assert.match(mountRoP6TalkextrasForm(blob(1), INFO, 31).refusal, /rop6-talkextras-bad-form/);
  assert.match(roP6TalkextrasCell(m2, '_sgNope').refusal, /rop6-talkextras-no-cell/);
});

test('talk cells: skip arms, auto toggles with 30 frames, backlog kills auto', () => {
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, 2);
  const sa = createRoP6SkipAuto();

  // Skip twin release → SetSkip(1) (`@0x15f380`); press-only arms nothing.
  assert.deepEqual(roP6TalkTap(m2, sa, 1230, 740, 'press'), { k: 'talk-skip-press' });
  assert.equal(sa.skip, 0);
  const skip = roP6TalkTap(m2, sa, 1230, 740, 'release');
  assert.equal(skip.k, 'talk-skip');
  assert.equal(sa.skip, 1);
  // `SetSkip(1) @0x15f380`: the by-name leg ("event_press_skip_btn"
  // @0x7b1404) is silent (SET_03 rec13 id -1 → `blt @0x13dca8`); the
  // audible half is the `ChStopSound(2,0)` voice cut (`@0x15f38a-94`).
  const sk = createRoP6SkipAuto();
  assert.deepEqual(sk.setSkip(1), { sound: null, stop: { bus: 2, slot: 0 } });
  assert.equal(sk.skip, 1);
  assert.deepEqual(sk.setSkip(0), { sound: null, stop: null });
  assert.equal(sk.skip, 0);

  // Auto twin: press arms sprite state 3 (`@0x15f134`); release-inside
  // arms 5 (`@0x15f126`); the state-5 sprite-end toggles with sound.
  assert.deepEqual(roP6TalkTap(m2, sa, 150, 740, 'press'), { k: 'talk-auto-press', armState: 3 });
  assert.deepEqual(roP6TalkTap(m2, sa, 150, 740, 'release'), { k: 'talk-auto', armState: 5 });
  const tog = roP6TalkAutoToggle(sa);
  assert.deepEqual([tog.auto, tog.sound], [1, 'event_press_auto_btn']);
  assert.equal(sa.autoFrames, 0);
  sa.armAutoFrames();
  assert.equal(sa.autoFrames, 30);
  // `IsAutoModeEndFrm @0x15f694`: end when the pre-decrement hits <= 1 —
  // a fresh budget ends on exactly the 30th tick.
  for (let i = 0; i < 29; i += 1) assert.equal(sa.tickAuto().end, false);
  assert.equal(sa.tickAuto().end, true);

  // Backlog twin release → GUARDED auto-off + open + the UI sound
  // (`StartBacklog @0x15f624`: `ldrb+cbz @0x15f62e-30` skips the store
  // when already off; the tail `@0x15f64c` plays the press sound).
  const bl = roP6TalkTap(m2, sa, 400, 740, 'release');
  assert.deepEqual(bl, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
  assert.equal(sa.auto, 0);
  // Already off → stays off (never toggles on); the sound still plays.
  const bl2 = roP6TalkTap(m2, sa, 400, 740, 'release');
  assert.deepEqual(bl2, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
  assert.equal(sa.auto, 0);
  assert.equal(sa.autoFrames, 0);

  // Window tap → advance (`UIKeyPress @0x160d5c`); the rest visual with
  // auto off is 1 on every cell (`@0x15f118/@0x15f5e8/@0x15f60e`).
  assert.equal(roP6TalkTap(m2, sa, 640, 700, 'release').k, 'talk-tap');
  const inds = talkIndicatorOps(sa);
  assert.deepEqual(inds.map((o) => [o.cell, o.state]), [
    ['_sgAutoBut', 1],
    ['_sgSkipBut', 1],
    ['_sgBacklogBut', 1],
  ]);
  sa.changeAutoMode(0); // toggle on, silently
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [4, 4, 4]);

  // Misses and dead cells refuse; bad phases refuse.
  assert.match(roP6TalkTap(m2, sa, 2000, 2000, 'release').refusal, /rop6-talkextras-miss/);
  assert.match(roP6TalkTap(m2, sa, 1230, 740, 'hover').refusal, /rop6-talkextras-bad-phase/);
});

test('common wrapper + credits UI: wrapper skip works, credits skip is a no-op', () => {
  const m7 = mountRoP6TalkextrasForm(blob(6), INFO, 7);
  const sa = createRoP6SkipAuto();
  assert.equal(roP6CommonTap(m7, sa, 1230, 740, 'release').k, 'talk-skip');
  assert.equal(sa.skip, 1);
  assert.match(roP6CommonTap(m7, sa, 640, 400, 'release').refusal, /rop6-talkextras-miss/);

  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, 40);
  // The skip button is a 4-byte no-op (`@0x15e970`); the panel drives the
  // staff speed (`sub/adc @0x163546` → `PressStaff @0x16352c`: press 10,
  // release 5).
  assert.deepEqual(roP6OnlySkipTap(m40, 640, 400, 'press'), { k: 'skipui-staff', value: 10 });
  assert.deepEqual(roP6OnlySkipTap(m40, 640, 400, 'release'), { k: 'skipui-staff', value: 5 });
  // Sprites never hit (no id-bit14), so the no-op branch routes through
  // the twin when a host shows it (the device never does on form 40).
  const shown = mountRoP6TalkextrasForm(blob(39), INFO, 40, { shown: ['_pnlTSkip'] });
  assert.deepEqual(roP6OnlySkipTap(shown, 1230, 740, 'release'), { k: 'skipui-skip-noop' });
});

test('narration: real mono text shows, taps walk the fade, skip clears', () => {
  // The loop hunk's text claim, end to end on real bytes: chunk 3, block
  // 2006's op70 carries u32@8 = 0 → bank+0 = the "2일 전" narration run.
  const BYTES = fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin'));
  const F = parseRoP6ScriptFile(new Uint8Array(BYTES), { decompress: (p) => decompressLzmaAlone(p) });
  const c3 = F.chunks[3];
  const r = resolveRoP6Text(c3.stream, c3.hdrA - 8, 0);
  assert.ok(r.text.includes('2일 전'), JSON.stringify(r).slice(0, 120));

  const m16 = mountRoP6TalkextrasForm(blob(15), INFO, 16);
  const mono = createRoP6Mono();
  // op69 passes SetMono a=0 (`@0x14a4aa`) → win 0 (typing reveal).
  mono.show(r.text, [0, 10, 30, 10], 0);
  assert.deepEqual([mono.win, mono.slots], [0, [0, -1]]);

  // Reveal leg: taps hold (`KeypressMonoFade @0x161234`); the paint op is
  // the typing reveal, white, align 0xa.
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false, reveal: true });
  const ops0 = monoOps(mono, { w: 1280, h: 768 });
  assert.equal(ops0.length, 1);
  assert.equal(ops0[0].typing, true);
  assert.equal(ops0[0].color, ROP6_MONO_STYLE.color);
  assert.equal(ops0[0].align, ROP6_MONO_STYLE.align);
  assert.match(ops0[0].posRefusal, /rop6-talkextras-mono-pos/);

  // Fade leg: `NextMonoState @0x160f60` walks 0→2→1→done over taps.
  mono.revealDone();
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono.slots[0], 2);
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono.slots[0], 1);
  assert.deepEqual(roP6NarrTap(m16, mono, 640, 400, 'release'), { k: 'mono-tap', done: true });

  // Skip clears both slots at once (`ProcMonoFade @0x160fb0`).
  mono.show(r.text);
  assert.deepEqual(mono.skipClear(), { cleared: true, done: true });
  assert.deepEqual(monoOps(mono, { w: 1280, h: 768 }), []);

  // op70 passes SetMono a=1 (`@0x14a474`) → win 1: the full string, no
  // reveal leg — the first tap already walks the fade.
  const mono70 = createRoP6Mono();
  mono70.show(r.text, [445, 10, 60, 10], 1);
  assert.equal(mono70.win, 1);
  assert.equal(monoOps(mono70, { w: 1280, h: 768 })[0].typing, false);
  assert.deepEqual(roP6NarrTap(m16, mono70, 640, 400, 'release'), { k: 'mono-tap', done: false });
  assert.equal(mono70.slots[0], 2);
  // With win in {0,1} the slot-1 leg is dead (it reads [mono+4] == 2
  // `@0x16126c`, not slot 0).
  assert.equal(mono70.slots[1], -1);

  // A tap with no window is an idle no-op (the device just returns).
  const idle = createRoP6Mono();
  assert.deepEqual(roP6NarrTap(m16, idle, 640, 400, 'release'), { k: 'mono-tap', done: false, idle: true });
});

test('MAJOR pin AV12: auto press arms 3, release arms 5, sprite-end toggles', () => {
  // Gate AV12(a)(b): TBB bytes `18 02 11 02 @0x15f100` over the
  // `@0x1be48c` states (press/6→1, release-inside/10→3); ChangeAutoMode
  // toggles via `eor @0x15f5a0`, arg = sound only.
  const m2 = mountRoP6TalkextrasForm(blob(1), INFO, 2);
  const sa = createRoP6SkipAuto();
  assert.equal(roP6TalkTap(m2, sa, 150, 740, 'press').armState, 3);
  assert.equal(sa.auto, 0);
  assert.equal(roP6TalkTap(m2, sa, 150, 740, 'release').armState, 5);
  assert.equal(sa.auto, 0);
  assert.deepEqual(roP6TalkAutoToggle(sa), { auto: 1, sound: 'event_press_auto_btn' });
  assert.deepEqual(roP6TalkAutoToggle(sa), { auto: 0, sound: 'event_press_auto_btn' });
  // Toggle, never set: the argument only gates the sound, never frames.
  assert.deepEqual(sa.changeAutoMode(0), { auto: 1, sound: null });
  assert.equal(sa.autoFrames, 0);
  assert.deepEqual(sa.changeAutoMode(99), { auto: 0, sound: 'event_press_auto_btn' });
  assert.equal(sa.autoFrames, 0);
});

test('MAJOR pin AV12: staff press writes 10, release writes 5', () => {
  // Gate AV12(e): `r1 = (state == 1)` (`sub/adc @0x163546`) into
  // `PressStaff @0x16352c` (`ite eq`: 0→5, nonzero→10).
  const m40 = mountRoP6TalkextrasForm(blob(39), INFO, 40);
  assert.equal(roP6OnlySkipTap(m40, 640, 400, 'press').value, 10);
  assert.equal(roP6OnlySkipTap(m40, 640, 400, 'release').value, 5);
});

test('MAJOR pin AV12: rest visual off→1 on→4; frames end on tick 30', () => {
  // Gate AV12(c)(d): three `ite eq` witnesses (`@0x15f118/@0x15f5e8/
  // @0x15f60e`); end at pre-dec ≤ 1 (`ite gt @0x15f69c`).
  const sa = createRoP6SkipAuto();
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [1, 1, 1]);
  sa.changeAutoMode(0);
  assert.deepEqual(talkIndicatorOps(sa).map((o) => o.state), [4, 4, 4]);
  sa.armAutoFrames();
  for (let i = 0; i < 29; i += 1) assert.equal(sa.tickAuto().end, false);
  assert.equal(sa.tickAuto().end, true);
  // arming with auto off is a no-op (`cbz @0x15f3fa` in SetAutoModeFrm).
  const off = createRoP6SkipAuto();
  off.armAutoFrames();
  assert.equal(off.autoFrames, 0);
});

test('banner: states, 40-tick hold, swallowed taps, real SET_16 label', () => {
  const m6 = mountRoP6TalkextrasForm(blob(5), INFO, 6);
  const banner = createRoP6MapBanner();
  // Goal 0 is type-0 (byte@+4 == 0) with a real Korean label.
  const label = getRoP6Text(TABLES, getRoP6Cell(TABLES, 16, 0, 0));
  assert.equal(label, '핸들이 올 때까지 대기하라');
  assert.equal(countFFFD(label), 0);

  // `StartMapMission @0x164f38` plays the open sound by flag
  // (`@0x164f86/98`); state 0 intros from alpha 0 (`@0x1631b0`).
  assert.deepEqual(banner.show(0, 0), { state: 0, sound: 'mission_show_normal' });
  assert.deepEqual([banner.state, banner.alpha, banner.ticks], [0, 0, 0]);
  assert.deepEqual(banner.tick(), { advanced: false });
  assert.equal(banner.alpha, 10);
  // Intro ends on the sprite-end (`@0x163240` states 0/2 only);
  // `SetState(1) @0x16317a` snaps ticks 0 / alpha 100 with NO sound.
  assert.deepEqual(banner.spriteEnd(1), { advanced: false });
  const s1 = banner.spriteEnd(0);
  assert.deepEqual(s1, { advanced: true });
  assert.deepEqual([banner.state, banner.alpha, banner.ticks], [1, 100, 0]);
  // Hold: taps swallowed, auto-advance past 40 ticks (`> 0x27`).
  assert.deepEqual(roP6BannerTap(m6, banner, 640, 400, 'release'), { k: 'banner-swallowed' });
  for (let i = 0; i < 39; i += 1) assert.equal(banner.tick().advanced, false);
  assert.equal(banner.tick().advanced, true);
  assert.equal(banner.state, 2);
  // Outro fades 10/tick with NO auto-advance at 0; a tap walks
  // `NextState` into state 3 = `SetDead(this,1) @0x16318c`.
  banner.tick();
  assert.equal(banner.alpha, 90);
  const tap = roP6BannerTap(m6, banner, 640, 400, 'release');
  assert.equal(tap.k, 'banner-tap');
  assert.equal(tap.done, true);
  assert.equal(tap.dead, true);

  // Flag 1: the complete sound + the comp sprite in states 0..2 only.
  const comp = createRoP6MapBanner();
  assert.deepEqual(comp.show(0, 1), { state: 0, sound: 'mission_show_complete' });
  assert.equal(comp.compShown(), true);
  comp.state = 2;
  assert.equal(comp.compShown(), true);
  assert.deepEqual(comp.next(), { advanced: true, done: true, dead: true });
  assert.equal(comp.compShown(), false);

  // Paint: the two centred DrawString registers + colours + alpha.
  const cells = Object.fromEntries([...m6.byName].map(([k, v]) => [k, v.rect]));
  const ops = bannerOps(banner, cells, { label, mapName: '테스트맵' });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 2);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align], [label, ROP6_BANNER_MISSION_STYLE.color, 0x12]);
  assert.deepEqual([texts[0].x, texts[0].y, texts[0].maxW], [0 + (1281 >> 1), 370 + (45 >> 1), 1281]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], ['테스트맵', ROP6_BANNER_MAP_STYLE.color, 0x12]);
  assert.deepEqual([texts[1].x, texts[1].y, texts[1].maxW], [0 + (1281 >> 1), 428 + (35 >> 1), 1281]);
  // The fullscreen `_pnlTAll` covers every point (labels unreachable).
  assert.match(roP6BannerTap(m6, banner, 640, 50, 'release').k ?? '', /banner-tap/);
});

test('itempop: variant backs, fade, close legs, real item + real icon pixels', async () => {
  const m15 = mountRoP6TalkextrasForm(blob(14), INFO, 15);
  const pop = createRoP6ItemPop();
  // Item 1 from the real SET_11 bytes: name/desc + icon halfwords.
  const row = TABLES.sheets.SET_11.rows.subarray(1 * ROP6_ITEM_LAYOUT.stride, 2 * ROP6_ITEM_LAYOUT.stride);
  const name = getRoP6Text(TABLES, getRoP6Cell(TABLES, 11, 1, 0));
  const desc = getRoP6Text(TABLES, getRoP6Cell(TABLES, 11, 1, 1));
  assert.equal(name, '열쇠');
  assert.equal(desc, '구리로 만든 작은 열쇠');
  assert.equal(countFFFD(name + desc), 0);
  const icon = roP6ItemIconFromRowBytes(row);
  assert.deepEqual(icon, { set: 51, img: 0 });
  assert.match(roP6ItemIconFromRowBytes(row.subarray(0, 8)).refusal, /rop6-talkextras-item-short/);

  // op108 shows variant 0; the fade runs 10/tick to the hold state.
  // `StartPop @0x18ef48` tail PLAYS `popup_item_show` (pool 0x62338a
  // @0x18ef7c + pc 0x18ef66 = 0x7b22f0; SET_03 rec0 id 449 → s449.mp3).
  assert.deepEqual(pop.show(1, 0), { state: 0, sound: 'popup_item_show' });
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 0, 0)), 'popup_item_show');
  assert.deepEqual([pop.state, pop.variant, pop.alpha], [0, 0, 0]);
  for (let i = 0; i < 10; i += 1) pop.tick();
  assert.deepEqual([pop.state, pop.alpha], [1, 100]);
  // Release on the fullscreen tap closes (`SetState(2)`); the inventory
  // leg (`[0xd4] != 0`) routes back instead.
  assert.deepEqual(roP6ItemPopTap(m15, pop, 640, 400, 'release'), { k: 'itempop-close' });
  assert.equal(pop.state, 2);
  const inven = createRoP6ItemPop();
  assert.deepEqual(inven.show(1, 0, { fromInven: true }), { state: 0, sound: 'popup_item_show' });
  assert.deepEqual(roP6ItemPopTap(m15, inven, 640, 400, 'release'), { k: 'itempop-inven' });

  // Paint: name/desc DrawString registers + the icon blit op.
  pop.show(1, 0);
  for (let i = 0; i < 10; i += 1) pop.tick();
  const cells = Object.fromEntries([...m15.byName].map(([k, v]) => [k, v.rect]));
  const ops = itemPopOps(pop, cells, { name, desc, ...icon });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 2);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align], [name, ROP6_ITEMPOP_NAME_STYLE.color, 0x14]);
  assert.deepEqual([texts[0].x, texts[0].y], [157 + 724, 366 + (45 >> 1)]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], [desc, ROP6_ITEMPOP_DESC_STYLE.color, 0x14]);
  const imgs = ops.filter((o) => o.t === 'img');
  assert.equal(imgs.length, 1);
  assert.deepEqual([imgs[0].set, imgs[0].img], [51, 0]);

  // Real pixels: the icon blits real set-51 art; a null image refuses
  // with zero pixels (a blank buffer fails this test).
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel))),
  });
  const art = await loader.loadImage(51, 0);
  assert.deepEqual([art.w, art.h], [120, 120]);
  const deps = { image: (set, img) => (set === 51 && img === 0 ? art : null) };
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ImageOps(ops, deps, raster);
  assert.ok(out.imgPx > 0, 'icon pixels must land');
  assert.equal(out.refused.length, 0);
  assert.equal(countRoP6RasterPx(raster) > 0, true);
  const blank = createRoP6Raster(1280, 768);
  const outNull = blitRoP6ImageOps(ops, { image: () => null }, blank);
  assert.equal(outNull.imgPx, 0);
  assert.equal(countRoP6RasterPx(blank), outNull.markerPx);
  assert.match(outNull.refused.join(';'), /rop6-talkextras-img-null/);
});

test('ingame-button press sounds: SetIngameCloseMot modes + item-toggle play', () => {
  // Gate AV38: THUMB `add r1,pc` = insn+4 (the round-10 +2 read faked
  // four stale pools here). All four legs PLAY one-shot @vol 100; each
  // pinned literal round-trips against its REAL SET_03 name cell.
  assert.equal(ROP6_INGAME_BUTTON_SOUNDS.length, 4);
  const want = [
    ['SetIngameCloseMot', 0x15e5fc, 0, 'ingame_press_inven_btn', 7, 450],
    ['SetIngameCloseMot', 0x15e666, 2, 'ingame_press_talk_btn', 6, 450],
    ['SetIngameCloseMot', 0x15e5e2, 4, 'ingame_press_menu_btn', 9, 450],
    ['ChangeItemToggleBut', 0x15e49a, 0, 'ingame_press_item_tog_btn', 8, 446],
  ];
  for (const [i, [fn, site, mode, sound, rec, id]] of want.entries()) {
    assert.deepEqual(ROP6_INGAME_BUTTON_SOUNDS[i], { fn, site, mode, sound, rec, id });
    assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, rec, 0)), sound, `SET_03 rec${rec} names ${sound}`);
  }
});
