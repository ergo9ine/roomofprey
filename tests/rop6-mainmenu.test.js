/**
 * RoP6 (grey-city 2) MainMenu hub (gap G9) — form 25, the post-title hub.
 * Real form-25 bytes, real SET_07/SET_15/SOUND rows, real staged audio and
 * art; every behaviour cites the guest binary (see src/ui/rop6/mainmenu.js
 * + the CI record).
 * Run: node --test tests/rop6-mainmenu.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import {
  mountRoP6MainMenuHub, roP6MainMenuRate, roP6MainMenuContinueText, roP6MainMenuVoiceMissing,
  ROP6_MAINMENU_FORM, ROP6_MAINMENU_BUTTONS, ROP6_MAINMENU_ARMS, ROP6_MAINMENU_SET07,
  ROP6_MAINMENU_BGM, ROP6_MAINMENU_TEXT_COLORS, ROP6_MAINMENU_CONTENT, ROP6_MAINMENU_REFUSALS,
} from '../src/ui/rop6/mainmenu.js';
import { planRoP6MainMenu, paintRoP6MainMenu, loadRoP6MainMenuArt } from '../src/render/rop6/mainmenu-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const FORM = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_24.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

const ffds = (s) => [...s].filter((ch) => ch === '�').length; // decode-based: compare the real char, count must be exact

function makeCtx(w = 1280, h = 768) {
  const buf = new Uint8ClampedArray(w * h * 4);
  return {
    canvas: { width: w, height: h },
    buf,
    texts: [],
    fillStyle: '#000000',
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * w + xx) * 4;
          buf[i] = 128; buf[i + 1] = 128; buf[i + 2] = 128; buf[i + 3] = 255;
        }
      }
    },
    getImageData(x, y, rw, rh) {
      const out = new Uint8ClampedArray(rw * rh * 4);
      for (let yy = 0; yy < rh; yy += 1) {
        for (let xx = 0; xx < rw; xx += 1) {
          const sx = x + xx;
          const sy = y + yy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const si = (sy * w + sx) * 4;
          const di = (yy * rw + xx) * 4;
          out[di] = buf[si]; out[di + 1] = buf[si + 1]; out[di + 2] = buf[si + 2]; out[di + 3] = buf[si + 3];
        }
      }
      return { data: out, width: rw, height: rh };
    },
    putImageData(img, x, y) {
      const { data, width: rw, height: rh } = img;
      for (let yy = 0; yy < rh; yy += 1) {
        for (let xx = 0; xx < rw; xx += 1) {
          const sx = x + xx;
          const sy = y + yy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const si = (yy * rw + xx) * 4;
          const di = (sy * w + sx) * 4;
          buf[di] = data[si]; buf[di + 1] = data[si + 1]; buf[di + 2] = data[si + 2]; buf[di + 3] = data[si + 3];
        }
      }
    },
    text(str, rect) { this.texts.push(String(str)); void rect; },
  };
}
const inkPx = (ctx) => {
  let n = 0;
  for (let i = 3; i < ctx.buf.length; i += 4) if (ctx.buf[i] !== 0) n += 1;
  return n;
};

test('rop6 mainmenu: form 25 is 105 controls / 55 named; the 14 touch twins match blob bytes', () => {
  assert.equal(ROP6_MAINMENU_FORM, 25);
  assert.equal(FORM.length, 3932);
  const form = parseRoP6Form(FORM, { formIndex: 24 });
  const els = rop6UiFormElements(FORM, INFO, form);
  assert.equal(els.length, 55);
  const byName = new Map(els.map((el) => [el.name, el]));
  assert.equal(ROP6_MAINMENU_BUTTONS.length, 14);
  for (const b of ROP6_MAINMENU_BUTTONS) {
    const twin = byName.get(b.cell);
    assert.ok(twin, `twin ${b.cell} resolves from the pool`);
    assert.equal(twin.offset, b.blob);
    assert.deepEqual(twin.rect, b.rect);
    const spr = byName.get(b.sprite);
    assert.ok(spr, `sprite ${b.sprite} resolves from the pool`);
  }
  // Spot z: the event twin sits above the continue twin (blob order).
  assert.ok(byName.get('m_pnlTouch_EventBtn').offset > byName.get('m_pnlTouch_ContinueBtn').offset);
});

test('rop6 mainmenu: [p6-VPF] F1 — the 14 twins + content anchor to the device running view', () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  assert.ok(!hub.refusal, hub.refusal);
  // Anchored twin rects from the OnResize cascade (base cflUiForm::OnResize
  // @0x243f9c; align bytes + blob offsets pinned here).
  const want = new Map([
    ['m_pnlTouch_OptionBtn', [0, 0, 116, 116]], // @3484 al=0x0
    ['m_pnlTouch_EpisodeSelectBtn', [20, 228, 453, 224]], // @3516 al=0x0
    ['m_pnlTouch_ShopBtn', [20, 459, 453, 224]], // @3548 al=0x0
    ['m_pnlTouch_PurchaseRestoreBtn', [702, 321, 554, 70]], // @3580 al=0x80
    ['m_pnlTouch_SummaryBtn', [700, 499, 185, 184]], // @3612 al=0x80
    ['m_pnlTouch_CharacterBtn', [888, 499, 185, 184]], // @3644 al=0x80
    ['m_pnlTouch_CollectionBtn', [1075, 499, 185, 184]], // @3676 al=0x80
    ['m_pnlTouch_MistTheaterBtn', [704, 396, 551, 99]], // @3708 al=0x80
    ['m_pnlTouch_InviteBtn', [212, 696, 202, 72]], // @3740 al=0x8
    ['m_pnlTouch_PostBoxBtn', [0, 696, 212, 72]], // @3772 al=0x8
    ['m_pnlTouch_PointBuyBtn', [746, 696, 223, 72]], // @3804 al=0x88
    ['m_pnlTouch_ContinueBtn', [1019, 151, 261, 88]], // @3836 al=0x80
    ['m_pnlTouch_EventBtn', [6, 143, 199, 79]], // @3868 al=0x0
    ['m_pnlTouch_CollaboBtn', [475, 696, 229, 72]], // @3900 al=0x8
  ]);
  for (const [name, [x, y, w, h]] of want) {
    assert.deepEqual(hub.anchoredByName.get(name), { x, y, w, h }, `anchored ${name}`);
  }
  // Anchored art rects ride their parents (sprites never anchor themselves).
  assert.deepEqual(hub.anchoredByName.get('m_sgPostBoxBtn'), { x: 10, y: 700, w: 208, h: 69 });
  assert.deepEqual(hub.anchoredByName.get('m_sgBottomBG'), { x: 0, y: 694, w: 1280, h: 74 });
  // Anchored content (texts paint here, not at the authored rects).
  assert.deepEqual(hub.anchoredByName.get('m_pnlComplateRateBG'), { x: 1122, y: 715, w: 119, h: 35 });
  assert.deepEqual(hub.anchoredByName.get('m_pnlContinueInfoTextArea'), { x: 487, y: 120, w: 768, h: 41 });
  assert.deepEqual(hub.anchoredByName.get('m_pnlPointArea'), { x: 801, y: 720, w: 114, h: 24 });
  // The anchored layout is clean: 14/14 twins pairwise disjoint.
  const rects = [...want.values()].map(([x, y, w, h]) => ({ x, y, w, h }));
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `twins ${i}/${j} disjoint`);
    }
  }
  // The plan paints the anchored geometry.
  const plan = planRoP6MainMenu(hub, {});
  const pb = plan.buttons.find((b) => b.key === 'postbox');
  assert.deepEqual(pb.touch, { x: 0, y: 696, w: 212, h: 72 });
  assert.deepEqual(pb.rect, { x: 10, y: 700, w: 208, h: 69 });
  assert.deepEqual(plan.texts.find((t) => t.role === 'rate').rect, { x: 1122, y: 715, w: 119, h: 35 });
});

test('rop6 mainmenu: SET_07 hub rows decode exact (formats, BGM, web, theater)', () => {
  const s7 = T.sheets.SET_07;
  assert.equal(s7.stride, 4);
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const row = (r) => getRoP6Text(T, dv.getUint32(r * s7.stride, true));
  assert.equal(ROP6_MAINMENU_SET07.contFmt, 76);
  assert.equal(row(76), '%d부 진행중 | %s');
  assert.equal(row(126), '음성 데이터 다운로드');
  assert.ok(row(127).startsWith('음성 데이터를 받으시겠습니까?'));
  assert.equal(row(130), '472');
  assert.deepEqual(ROP6_MAINMENU_BGM, { id: 472, file: 's472.mp3' });
  assert.ok(fs.existsSync(path.join(A6, 'audio', 's472.mp3')), 'menu BGM ships staged');
  assert.equal(row(140), 'epi_%d.png');
  assert.equal(row(141), 'shop_%d.png');
  assert.equal(row(142), 'movie_%d.png');
  assert.equal(row(205), '회색 극장에 대하여');
  assert.ok(row(206).includes('iOS 검수'));
  for (const r of [76, 126, 127, 130, 140, 141, 142, 205, 206]) assert.equal(ffds(row(r)), 0, `row ${r} UTF-8 clean`);
});

test('rop6 mainmenu: SET_15 mains carry BG/sprite/hub/epi; CheckClose arms cite the table', () => {
  const s15 = T.sheets.SET_15;
  assert.equal(s15.count, 24);
  assert.equal(s15.stride, 28);
  const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength);
  const mains = [];
  for (let r = 0; r < 6; r += 1) {
    const b = r * s15.stride;
    mains.push([dv.getInt16(b + 4, true), dv.getUint32(b + 8, true), dv.getInt16(b + 20, true), dv.getInt16(b + 24, true)]);
  }
  assert.deepEqual(mains, [
    [248, 247, 1, 0],
    [564, 569, 31, 1],
    [565, 570, 69, 2],
    [566, 571, 170, 3],
    [567, 572, 245, 4],
    [568, 573, 322, 5],
  ]);
  assert.deepEqual(Object.keys(ROP6_MAINMENU_ARMS).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 8]);
  assert.equal(ROP6_MAINMENU_ARMS[1].create, 0x17b8f0);
  assert.equal(ROP6_MAINMENU_ARMS[2].create, 0x189e30);
  assert.equal(ROP6_MAINMENU_ARMS[3].create, 0x175f0c, '[p6-CI round 10] arm 3 = ShopMenu screen');
  assert.equal(ROP6_MAINMENU_ARMS[8].create, 0x177784);
  assert.ok(!('7' in ROP6_MAINMENU_ARMS), 'arm 7 = silent no-op @0x191024: no local leg');
});

test('rop6 mainmenu: visibility — fresh device shows 5 buttons; save+valids show 9', () => {
  const fresh = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  assert.ok(!fresh.refusal, fresh.refusal);
  assert.deepEqual(fresh.visible, [
    'm_pnlTouch_OptionBtn',
    'm_pnlTouch_EpisodeSelectBtn',
    'm_pnlTouch_ShopBtn',
    'm_pnlTouch_PostBoxBtn',
    'm_pnlTouch_PointBuyBtn',
  ]);
  assert.equal(fresh.bgEpi(), 0, 'no save -> episode-0 BG fallback @0x1918e8');
  assert.equal(fresh.continueText(), null);
  const full = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 2, stamp: '26.01.02 X 03:04' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  assert.ok(!full.refusal, full.refusal);
  assert.deepEqual(full.visible, [
    'm_pnlTouch_OptionBtn',
    'm_pnlTouch_EpisodeSelectBtn',
    'm_pnlTouch_ShopBtn',
    'm_pnlTouch_SummaryBtn',
    'm_pnlTouch_CharacterBtn',
    'm_pnlTouch_CollectionBtn',
    'm_pnlTouch_PostBoxBtn',
    'm_pnlTouch_PointBuyBtn',
    'm_pnlTouch_ContinueBtn',
  ]);
  assert.equal(full.bgEpi(), 2);
  assert.equal(full.continueText(), '3부 진행중 | 26.01.02 X 03:04');
  assert.deepEqual(full.artSets(), { epi: 2, bg: 570, contSpr: 565 });
  // Server inputs stay off by default; the theater popup needs tables + visibility.
  const srv = mountRoP6MainMenuHub(FORM, INFO, { tables: T, server: { mist: 1, events: 2, collabo: 'https://x' } });
  assert.ok(srv.visible.includes('m_pnlTouch_MistTheaterBtn'));
  assert.ok(srv.visible.includes('m_pnlTouch_EventBtn'));
  assert.ok(srv.visible.includes('m_pnlTouch_CollaboBtn'));
  assert.ok(!srv.visible.includes('m_pnlTouch_InviteBtn'), 'invite needs its own count');
});

test('rop6 mainmenu: taps — every visible button yields the device intent; z + busy exact', () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 0, stamp: '' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  const tap = (x, y) => hub.tap(x, y);
  assert.deepEqual(tap(60, 100).intents, [{ type: 'mainmenu-open', screen: 'options', arm: 1, cite: 'arm 1 @1910b6 -> Create @17b8f0' }]);
  const epi = tap(100, 300).intents;
  assert.equal(epi[0].type, 'mainmenu-open');
  assert.equal(epi[0].screen, 'episode');
  assert.equal(epi[0].epi, 0, 'EpisodeMenu::Create([0x2dc]) @0x1910a8');
  // [p6-CI round 10] the bridge premise: shop/postbox/pointbuy open
  // shipped screens (shop.js arm 3 @0x1910a2, postbox.js @0x1904de,
  // cashshop.js @0x1904c2) instead of refusing.
  const shop = tap(100, 480).intents[0]; // the shop twin is unmoved by the cascade (al=0x0)
  assert.equal(shop.type, 'mainmenu-open');
  assert.equal(shop.screen, 'shop');
  assert.equal(shop.arm, 3);
  // [p6-VPF] F1: taps land on the ANCHORED twins (device running view).
  assert.equal(tap(790, 590).intents[0].screen, 'summary'); // (700,499,185,184) al=0x80
  assert.equal(tap(980, 590).intents[0].screen, 'character'); // (888,499,185,184) al=0x80
  assert.equal(tap(1165, 590).intents[0].screen, 'collection'); // (1075,499,185,184) al=0x80
  assert.equal(tap(100, 730).intents[0].screen, 'postbox'); // (0,696,212,72) al=0x8
  assert.equal(tap(850, 730).intents[0].screen, 'cashshop'); // (746,696,223,72) al=0x88
  assert.deepEqual(tap(100, 730).rect, { x: 0, y: 696, w: 212, h: 72 }, 'tap reports the anchored twin rect');
  // H-AS7a: bit15-hidden twins never win (Touchable @0x10f2f4); the tap
  // falls through to the twin behind (ProcTouchEvent @0x1b831e path) — the
  // anchored layout is clean, so gated taps hit nothing at all.
  for (const b of ROP6_MAINMENU_BUTTONS) {
    if (hub.visible.includes(b.cell)) continue;
    const a = hub.anchoredByName.get(b.cell);
    const t = hub.tap(a.x + 2, a.y + 2);
    assert.notEqual(t.button, b.key, `hidden ${b.key} twin never wins formHitAt`);
  }
  // [p6-VPF] F1: the authored postbox-over-option overlap is gone — the
  // device anchors postbox to the bottom strip, so the corner is option's.
  assert.equal(tap(10, 10).button, 'option');
  assert.equal(tap(10, 730).button, 'postbox');
  // ... and the event twin no longer covers continue (continue anchors to
  // the right column); the event rect is its own, hidden offline.
  assert.equal(tap(1100, 195).button, 'continue'); // (1019,151,261,88) al=0x80
  assert.deepEqual(tap(1100, 195).intents, [{ type: 'mainmenu-continue', epiNum: 0, cite: 'mode 8 @0x19102c -> StartGame(0,0,s16[GS+6],-1) @0x177784 -> Load @0x177808' }]);
  assert.equal(tap(100, 170).button, undefined, 'event twin hidden offline; nothing behind at its rect');
  assert.equal(tap(100, 170).hit, null);
  // Bare-sprite areas are dead (base stub @0x10f328): the episode right half.
  assert.deepEqual(tap(800, 300).intents, []);
  assert.equal(tap(800, 300).hit, null);
  // The busy gate [0x2e8] swallows every tap with no effect.
  const busyHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 0 }, busy: true });
  const bt = busyHub.tap(1100, 195);
  assert.equal(bt.button, 'continue');
  assert.equal(bt.busy, true);
  assert.deepEqual(bt.intents, []);
  // Event answers its own rect only when the server shows it.
  const evHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 1 }, server: { events: 1 } });
  assert.equal(evHub.tap(100, 170).button, 'event');
  assert.equal(evHub.tap(100, 170).intents[0].type, 'mainmenu-event');
  // Theater popup carries the shipped strings verbatim.
  const thHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, server: { mist: 3 } });
  const pop = thHub.tap(980, 445).intents[0]; // (704,396,551,99) al=0x80
  assert.equal(pop.kind, 'onlytext');
  assert.equal(pop.title, '회색 극장에 대하여');
  assert.ok(pop.body.includes('iOS 검수'));
});

test('rop6 mainmenu: [p6-HUB] G2 — the SW probe points land on the small twins once the gates open', () => {
  const open = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 0, stamp: '' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  // [p6-VPF] F1: probe centres ride the OnResize cascade (device running
  // view — the authored SW1 §3a points moved with their twins).
  assert.equal(open.tap(792, 591).button, 'summary'); // (700,499,185,184)
  assert.equal(open.tap(980, 591).button, 'character'); // (888,499,185,184)
  assert.equal(open.tap(1167, 591).button, 'collection'); // (1075,499,185,184)
  assert.equal(open.tap(1167, 591).intents[0].screen, 'collection');
  assert.equal(open.tap(250, 571).button, 'shop', 'the shop twin is unmoved (al=0x0)');
  const fresh = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  // Fresh (gates shut, device-exact): the anchored layout is clean — no
  // twin sits behind the gated ones, so all three gated taps hit nothing
  // (the authored shop fall-through is retired with the overlap).
  assert.equal(fresh.tap(792, 591).button, undefined);
  assert.equal(fresh.tap(980, 591).button, undefined);
  assert.equal(fresh.tap(1167, 591).button, undefined);
  assert.equal(fresh.tap(1167, 591).hit, null);
  assert.equal(fresh.tap(250, 571).button, 'shop', 'shop still opens fresh by its own twin');
  assert.equal(fresh.tap(60, 146).button, undefined);
});

test('rop6 mainmenu: voice gate is 0 for every episode offline; the popup leg still answers', () => {
  const audioHas = (name) => fs.existsSync(path.join(A6, 'audio', name));
  const s1 = T.sheets.SET_01;
  const dv = new DataView(s1.rows.buffer, s1.rows.byteOffset, s1.rows.byteLength);
  let epiRows = 0;
  for (let i = 0; i < s1.count; i += 1) if (dv.getInt32(i * s1.stride + 8, true) >= 0) epiRows += 1;
  assert.ok(epiRows > 12000, `${epiRows} epi-tagged SOUND rows walk the gate`);
  for (let epi = 0; epi <= 5; epi += 1) {
    assert.equal(roP6MainMenuVoiceMissing(T, epi, audioHas), 0, `gate(epi ${epi}) = 0 with staged audio`);
  }
  // The popup leg is reachable only past a positive gate: force one.
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 1 },
    audioHas: () => false,
    episodeInfo: () => ({ type: 1 }),
  });
  assert.equal(hub.voiceGate(1), 1);
  const ask = hub.tap(1100, 195).intents[0]; // [p6-VPF] F1: anchored continue twin
  assert.equal(ask.kind, 'voice-ask');
  assert.equal(ask.title, '음성 데이터 다운로드');
  assert.equal(ffds(ask.title + ask.body), 0);
  assert.equal(hub.answerVoiceAsk(false)[0].type, 'mainmenu-continue', 'NO -> __Disappear(8) @0x190eba');
  assert.equal(hub.answerVoiceAsk(true)[0].name, 'mainmenu-voice-download-server', 'YES -> server form @0x16f654');
  // The default (offline) ItemPriceInfo is NULL -> arm 8, no popup, no audio walk.
  const off = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 1 }, audioHas: () => false });
  assert.equal(off.tap(1100, 195).intents[0].type, 'mainmenu-continue');
});

test('rop6 mainmenu: rate text is idiv + the sub-1% clamp; continue fmt is exact', () => {
  assert.equal(roP6MainMenuRate(0, 100).text, '0%');
  assert.equal(roP6MainMenuRate(1, 200).text, '1%', 'owned>0, truncated 0 -> 1% @0x1918f4');
  assert.equal(roP6MainMenuRate(1, 100).text, '1%');
  assert.equal(roP6MainMenuRate(99, 100).text, '99%');
  assert.equal(roP6MainMenuRate(5, 0).note, 'mainmenu-rate-zero-total');
  assert.equal(roP6MainMenuContinueText(T, 0, 'S'), '1부 진행중 | S');
  assert.equal(roP6MainMenuContinueText(T, 5, ''), '6부 진행중 | ');
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.rate, 0xff808082);
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.contMain, 0xff747475);
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.contShadow, 0xff232327);
});

test('rop6 mainmenu: refusals are named and never throw', async () => {
  assert.equal(ROP6_MAINMENU_REFUSALS.length, 6); // [p6-EB §S7] invite/coupon wired (form 37); [p6-CI round 10] shop/postbox/pointbuy are shipped screens (T21/T27/T28/T38) — no longer refused
  for (const r of ROP6_MAINMENU_REFUSALS) assert.ok(r.name.startsWith('mainmenu-') && r.cite.length > 10);
  assert.ok(mountRoP6MainMenuHub(new Uint8Array(8), INFO).refusal.startsWith('rop6-mainmenu-bad-blob'));
  assert.ok(mountRoP6MainMenuHub(FORM, INFO.slice(0, 64)).refusal.startsWith('rop6-mainmenu-cell-absent'));
  assert.ok(mountRoP6MainMenuHub(FORM, null).refusal.startsWith('rop6-mainmenu-bad-names'));
  const hub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 0 } });
  assert.deepEqual(hub.intentsFor('nope'), []);
  assert.deepEqual(hub.intentsFor('event'), [], 'hidden button: no intent even by key');
  const noTables = mountRoP6MainMenuHub(FORM, INFO, {});
  assert.equal(noTables.artSets().refusal, 'rop6-mainmenu-no-tables (artSets needs xlsx)');
  assert.equal(noTables.continueText(), null);
  assert.deepEqual(planRoP6MainMenu({ refusal: 'x' }).refusal, 'x');
  assert.deepEqual(paintRoP6MainMenu(makeCtx(), { refusal: 'x' }).refusal, 'x');
  assert.deepEqual(await loadRoP6MainMenuArt(-1, 0, async () => null), { refusal: 'rop6-mainmenu-art-bad-set:-1' });
  assert.deepEqual(await loadRoP6MainMenuArt(232, 1, null), { refusal: 'rop6-mainmenu-art-no-loader' });
});

test('rop6 mainmenu: paint lands real pixels for placed sets, stand-ins elsewhere', async () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 1, stamp: 'S' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
    charNew: 2,
    collNew: 1,
  });
  const plan = planRoP6MainMenu(hub, { charNew: 2, collNew: 1, owned: 3, total: 100 });
  assert.equal(plan.bg.set, 569, 'epi-1 BG = SET_15[1]+8');
  assert.equal(plan.buttons.length, 9);
  assert.deepEqual(plan.texts.map((t) => t.role), ['rate', 'continue', 'point']);
  assert.equal(plan.texts[0].str, '3%');
  assert.equal(plan.texts[1].str, '2부 진행중 | S');
  assert.equal(plan.texts[2].str, '0', 'point defaults to 0 without bridge cash');
  assert.deepEqual(plan.badges, [{ key: 'character', count: 2 }, { key: 'collection', count: 1 }]);
  // [p6-CI round 10] T5 fields + bridge cash ride the paint counts.
  const t5 = planRoP6MainMenu(hub, { point: '12345', postNew: 0, shopEvent: 1, newEpisode: 1, inviteNew: 0, theaterOn: 0 });
  assert.equal(t5.texts.find((t) => t.role === 'point').str, '12345', 'point area = bridge cash (server+0x40)');
  assert.equal(t5.t5.shopEvent, 1);
  assert.equal(t5.t5.newEpisode, true);
  assert.equal(t5.t5.theaterOn, false);
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const cache = new Map();
  const images = {
    get(set, frame) {
      const k = `${set}/${frame}`;
      if (!cache.has(k)) cache.set(k, null);
      return cache.get(k);
    },
  };
  for (const set of [569, 232, 718, 565, 676, 722]) {
    for (const frame of [0, 1]) {
      const art = await loadRoP6MainMenuArt(set, frame, loader.loadImage);
      if (!art.refusal) cache.set(`${set}/${frame}`, art.img);
    }
  }
  const epi = await loadRoP6MainMenuArt(232, 1, loader.loadImage);
  assert.ok(!epi.refusal && epi.opaquePx > 1000, `episode art ships pixels (${epi.opaquePx})`);
  const miss = await loadRoP6MainMenuArt(242, 1, loader.loadImage);
  assert.ok(miss.refusal.includes('rop6-mainmenu-art-missing'), 'unplaced set 242 refuses by name');
  const ctx = makeCtx();
  const res = paintRoP6MainMenu(ctx, plan, images);
  assert.ok(!res.refusal, res.refusal);
  assert.ok(res.real > 50000, `real pixels landed (${res.real})`);
  assert.ok(res.standin >= 7, `unplaced buttons stand in (${res.standin})`);
  assert.equal(res.texts, 3);
  assert.equal(res.badges, 2);
  assert.ok(inkPx(ctx) > 100000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.includes('3%') && ctx.texts.some((s) => s.includes('진행중')));
  // A blank buffer must fail: no art anywhere still inks the wash + stand-ins.
  const bare = makeCtx();
  const bres = paintRoP6MainMenu(bare, plan, { get: () => null });
  assert.equal(bres.bg, -1, 'epi-1 BG without art = flagged wash');
  assert.equal(bres.real, 0, 'no art anywhere = zero real pixels');
  assert.equal(bres.standin, plan.buttons.length, 'every button stands in');
  assert.ok(inkPx(bare) > 10000, 'stand-ins alone still ink');
  assert.ok(res.real > bres.real, 'real art lands strictly more real pixels than stand-ins');
});
