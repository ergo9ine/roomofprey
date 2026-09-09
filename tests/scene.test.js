/** Opening-scene geometry tests over real data + live font/text APIs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyAnchor } from '../src/render/anchors.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { createBitmapFont } from '../src/render/font.js';
import { centerLineOffset, layoutText } from '../src/render/text.js';
import {
  KEYWORD_SUBJECTS,
  NAMEBOX_FILL_ALPHA,
  NAMEBOX_LEFT,
  NAMEBOX_RIGHT,
  NAMEBOX_SLANT_LEFT,
  NAMEBOX_SLANT_RIGHT,
  NAME_TEXT_LEFT,
  NAME_TEXT_RIGHT,
  POPUP_HEADING,
  PROFILE_NAMES,
  RENDER_ORDER,
  STANDARD_FRAME,
  STANDARD_TEXT,
  bgmKeyForSnapshot,
  centerLaidOutPage,
  createGate,
  dialogueLayout,
  effectImagePlacement,
  exactIconAdvances,
  faceY,
  overlayForSnapshot,
  popupNotice,
  portraitPlacement,
  speakerInfo,
} from '../src/render/scene.js';
import { OpeningSession } from '../src/game/opening.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8'));
const font = createBitmapFont(fontJson);
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordImage = (name) => {
  const record = manifest.records.find((r) => r.name === name);
  return imageById.get(record.imageIds[0]);
};
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));
// Exact map-image dimensions for the session camera geometry (live opening-api.md).
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const record = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (record) {
    const first = imageById.get(record.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const freshSession = () => {
  const session = new OpeningSession({ mapsJson, spritesJson, imageDimensions });
  session.startNewGame();
  return session;
};
const mapString = (mapId, textId) => mapsJson.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const layOut = (snap) => {
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const laidOut = layoutText(snap.dialogue.rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  // Centered boxes shift via the scene adapter (text.js center is broken
  // upstream); left boxes pass through untouched.
  const pages = layout.align === 'center'
    ? laidOut.pages.map((page) => centerLaidOutPage(page, layout.wrapWidth))
    : laidOut.pages;
  return { layout, laidOut: { ...laidOut, pages } };
};

test('state-effect alpha is inverse opacity; alpha<0 disables', () => {
  // Re-baselined for the native RGB overlay (EventMgr_drawAlpha 0x35844
  // fills the stored EventMgr_setColor 0x35594 RGB, not black/white-only):
  // color is now the canvas-ready rgb() string; alpha>=255 also disables.
  assert.deepEqual(overlayForSnapshot({ alpha: 0, black: true }), { color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0 });
  const mid = overlayForSnapshot({ alpha: 105, black: true });
  assert.equal(mid.opacity, (255 - 105) / 255);
  assert.equal(overlayForSnapshot({ alpha: -1, black: false }), null);
  assert.equal(overlayForSnapshot({ alpha: 255 }), null);
  assert.equal(overlayForSnapshot(null), null);
  assert.equal(overlayForSnapshot({ alpha: 0, screenColor: { r: 255, g: 255, b: 255 } }).color, 'rgb(255,255,255)');
  assert.equal(overlayForSnapshot({ alpha: 0, screenColor: { r: 160, g: 0, b: 0 } }).color, 'rgb(160,0,0)');
});

test('native render order covers map/overlay/effects/face/text', () => {
  assert.deepEqual([...RENDER_ORDER], ['clear', 'map', 'alpha', 'effectSprite', 'effectImage', 'face', 'textFrame', 'text', 'popup']);
  assert.ok(RENDER_ORDER.indexOf('alpha') < RENDER_ORDER.indexOf('effectSprite'));
  assert.ok(RENDER_ORDER.indexOf('effectImage') < RENDER_ORDER.indexOf('text'));
});

test('real effect-image positions: RPE8 (0,212), RPE9 (133,202), RPE10 (86,171)', () => {
  const show = { x: 0, y: 52, w: 240 }; // viewport-origin shape; concrete maps use geometry below
  const rpe8 = recordImage('u/RPE8');
  const rpe9 = recordImage('u/RPE9');
  const rpe10 = recordImage('u/RPE10');
  assert.deepEqual([rpe8.width, rpe8.height], [82, 164]);
  assert.deepEqual([rpe9.width, rpe9.height], [107, 174]);
  assert.deepEqual([rpe10.width, rpe10.height], [68, 58]);
  // Anchor-point placements per native mode rules (faceY 301 -> bottom 376).
  assert.deepEqual(effectImagePlacement(2, 82, 164, show), { x: 0, y: 376, anchor: 0x0c });
  assert.deepEqual(effectImagePlacement(3, 107, 174, show), { x: 133, y: 376, anchor: 0x0c });
  assert.deepEqual(effectImagePlacement(4, 68, 58, show), { x: 120, y: 200, anchor: 0x12 });
  // Painted top-left corners after the native anchor rule.
  assert.deepEqual(applyAnchor(0, 376, 82, 164, 0x0c), [0, 212]);
  assert.deepEqual(applyAnchor(133, 376, 107, 174, 0x0c), [133, 202]);
  assert.deepEqual(applyAnchor(120, 200, 68, 58, 0x12), [86, 171]);
});

test('mode<=0/mode1 placements use the viewport origin, not camera world', () => {
  // Map 105 background is really 275x206: default scroll (17, 0).
  const geometry = viewportGeometry(275, 206, undefined, undefined);
  assert.deepEqual([geometry.camX, geometry.camY], [17, 0]);
  const show = { x: geometry.originX, y: geometry.originY, w: geometry.displayedW };
  assert.deepEqual(effectImagePlacement(0, 10, 10, show), { x: show.x, y: show.y, anchor: 9 });
  assert.deepEqual(effectImagePlacement(1, 10, 10, show), { x: show.x + show.w - 10, y: show.y, anchor: 9 });
});

test('verified speaker labels; 255 suppressed; 110 is right-side ???', () => {
  assert.deepEqual(PROFILE_NAMES, ['류태현', '김주환', '임선호', '박다희', '정은영', '여승아', '윤지애', '허강민', '하무열', '류태현', '???']);
  assert.deepEqual(speakerInfo(110), { name: '???', side: 'right', index: 10 });
  // Profile 10 is itself the 11th table row ('???'), shown left (10 <= 99).
  assert.deepEqual(speakerInfo(10), { name: '???', side: 'left', index: 10 });
  assert.deepEqual(speakerInfo(1), { name: '김주환', side: 'left', index: 1 });
  assert.equal(speakerInfo(255), null);
  assert.equal(speakerInfo(null), null);
});

test('standard textbox geometry matches the native frame contract', () => {
  assert.deepEqual({ ...STANDARD_FRAME }, { x: 1, y: 328, w: 238, h: 57 });
  assert.deepEqual([STANDARD_TEXT.x, STANDARD_TEXT.y, STANDARD_TEXT.wrapWidth, STANDARD_TEXT.maxLines, STANDARD_TEXT.lineHeight],
    [11, 337, 218, 3, 15]);
  const layout = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.equal(layout.kind, 'standard');
  assert.deepEqual(layout.frame, { x: 1, y: 328, w: 238, h: 57 });
  assert.equal(layout.skipMap, false);
  assert.equal(layout.name.text, '???');
  assert.equal(layout.name.side, 'left');
  const right = dialogueLayout({ dialogue: { mode: 0, profileId: 110 } }, false);
  assert.equal(right.name.text, '???');
  assert.equal(right.name.side, 'right');
  const suppressed = dialogueLayout({ dialogue: { mode: 0, profileId: 255 } }, false);
  assert.equal(suppressed.name, null);
});

test('exact native namebox: white 180/255 rect + slants, black text', () => {
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255);
  assert.deepEqual({ ...NAMEBOX_LEFT }, { x: 1, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAMEBOX_RIGHT }, { x: 196, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAME_TEXT_LEFT }, { x: 6, y: 315 });
  assert.deepEqual({ ...NAME_TEXT_RIGHT }, { x: 201, y: 315 });
  assert.deepEqual(NAMEBOX_SLANT_LEFT.map((s) => ({ ...s })), [
    { x: 44, y: 314, w: 2, h: 14 },
    { x: 46, y: 315, w: 1, h: 13 },
    { x: 47, y: 316, w: 1, h: 12 },
    { x: 48, y: 318, w: 1, h: 10 },
  ]);
  assert.deepEqual(NAMEBOX_SLANT_RIGHT.map((s) => ({ ...s })), [
    { x: 194, y: 314, w: 2, h: 14 },
    { x: 193, y: 315, w: 1, h: 13 },
    { x: 192, y: 316, w: 1, h: 12 },
    { x: 191, y: 318, w: 1, h: 10 },
  ]);
  const left = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.deepEqual([left.name.x, left.name.y], [6, 315]);
  assert.equal(left.name.color, '#000');
  assert.deepEqual(left.name.box, { x: 1, y: 313, w: 43, h: 15 });
  assert.equal(left.name.slants.length, 4);
  const right = dialogueLayout({ dialogue: { mode: 0, profileId: 110 } }, false);
  assert.deepEqual([right.name.x, right.name.y], [201, 315]);
  assert.equal(right.name.color, '#000');
  assert.deepEqual(right.name.box, { x: 196, y: 313, w: 43, h: 15 });
  assert.equal(right.name.slants.length, 4);
});

test('centered mode-2 text: no map/frame/name; y 190 idle, 228 with effects', () => {
  const idle = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, false);
  assert.equal(idle.kind, 'centered');
  assert.equal(idle.skipMap, true);
  assert.equal(idle.frame, null);
  assert.equal(idle.name, null);
  // Box (11, 218 wide) centers on screen x 120: 11 + 218/2.
  assert.deepEqual([idle.origin.x, idle.origin.y], [11, 190]);
  assert.equal(idle.wrapWidth, 218);
  assert.equal(idle.maxLines, 2);
  assert.equal(idle.lineHeight, 15);
  const active = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, true);
  assert.deepEqual([active.origin.x, active.origin.y], [11, 228]);
  assert.equal(active.wrapWidth, 218);
  assert.equal(active.maxLines, 2);
});

test('mode-2 absolute screen goldens: native center minus floor(widthAcc/2)', () => {
  // Native HF_GetWidth2 accumulates from 1, so widthAcc = advance + 1 and
  // screen x = 120 - floor(widthAcc / 2). Scene contract (origin.x 11 +
  // centerLineOffset floor((218 - advance) / 2)) agrees exactly.
  const layCentered = (rawText) => {
    const layout = dialogueLayout({ dialogue: { mode: 2, profileId: null } }, false);
    const laidOut = layoutText(rawText, {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    });
    const page = centerLaidOutPage(laidOut.pages[0], layout.wrapWidth);
    return { layout, page };
  };
  // Single Korean glyph: advance 11, acc 12 -> x 114, y 190.
  {
    const { layout, page } = layCentered('가');
    assert.equal(page.lines[0].width, 11);
    const [item] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + item.x, layout.origin.y + item.y], [114, 190]);
  }
  // Single ASCII: advance 7, acc 8 -> x 116, y 190.
  {
    const { layout, page } = layCentered('?');
    assert.equal(page.lines[0].width, 7);
    const [item] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + item.x, layout.origin.y + item.y], [116, 190]);
  }
  // Two-Korean line: advance 22, acc 23 -> first glyph x 109.
  {
    const { layout, page } = layCentered('가가');
    assert.equal(page.lines[0].width, 22);
    const [first] = page.lines[0].items;
    assert.deepEqual([layout.origin.x + first.x, layout.origin.y + first.y], [109, 190]);
  }
  // Centered icon: draw width 23 (exact c/RPT1 child 0), off 97;
  // glyph pen x abs 108, art drawX abs 105 (native -3 lives in text.js).
  {
    const { layout, page } = layCentered('a');
    assert.equal(page.lines[0].width, 23);
    const [icon] = page.lines[0].items;
    assert.equal(icon.kind, 'icon');
    assert.deepEqual([layout.origin.x + icon.x, layout.origin.y + (icon.y ?? 0)], [108, 190]);
    assert.equal(layout.origin.x + (icon.drawX ?? icon.x), 105);
  }
});

test('keyword popup subjects verified; unknown ids diagnose, never blank', () => {
  assert.equal(POPUP_HEADING, '키워드 입수');
  assert.deepEqual({ ...KEYWORD_SUBJECTS }, { 0: '의문의 초대', 1: '각자의 사연', 2: '키워드 파일', 79: '퀵세이브' });
  assert.deepEqual(popupNotice(0), { heading: '키워드 입수', subject: '의문의 초대', known: true });
  assert.deepEqual(popupNotice(79), { heading: '키워드 입수', subject: '퀵세이브', known: true });
  const unknown = popupNotice(99);
  assert.equal(unknown.known, false);
  assert.ok(unknown.subject.includes('99'));
  // Explicit app-supplied subject always wins (exact label passthrough).
  assert.equal(popupNotice(1, '키워드 입수', '각자의 사연').subject, '각자의 사연');
});

test('fullscreen mode-1 frame: (1,2) height 385, maxlines floor(385/17)', () => {
  const layout = dialogueLayout({ dialogue: { mode: 1, profileId: null } }, false);
  assert.equal(layout.kind, 'fullscreen');
  assert.deepEqual([layout.frame.x, layout.frame.y, layout.frame.h], [1, 2, 385]);
  assert.equal(layout.maxLines, 22);
  assert.equal(layout.name, null);
});

test('portraits: y 301, x 0 left / 240-w right', () => {
  assert.equal(faceY(400), 301);
  assert.deepEqual(portraitPlacement('left', 60), { x: 0, y: 301 });
  assert.deepEqual(portraitPlacement('right', 60), { x: 180, y: 301 });
});

test('icon advances are exact c/RPT1 widths, validated, never guessed', () => {
  assert.deepEqual([...iconWidths], [23, 30, 28, 9, 10, 10, 8, 10, 10]);
  assert.throws(() => exactIconAdvances([1, 2, 3]), TypeError);
  assert.throws(() => exactIconAdvances([1, 2, 3, 4, 5, 6, 7, 8, -1]), RangeError);
});

test('recovered font covers every map-105 dialogue glyph (no fallback boxes)', () => {
  const entries = mapsJson.maps.find((m) => m.id === 105).strings.entries;
  const missing = new Set();
  for (const entry of entries) {
    for (const ch of entry.text) {
      if ('&|{}$\\;'.includes(ch)) continue; // zero-width controls, not glyphs
      if (ch >= 'a' && ch <= 'i') continue; // none in 105, but icons are art, not font
      if (!font.hasChar(ch)) missing.add(ch);
    }
  }
  assert.deepEqual([...missing], []);
});

test('real dialogue layout preserves colors and never drops overflow', () => {
  const raw = mapString(105, 30); // '}너희는;살아있을 자격이 없다.&'
  const { laidOut } = layOut({ dialogue: { mode: 0, profileId: 10, rawText: raw }, effectSprite: null });
  assert.equal(laidOut.pages.length, 1);
  assert.equal(laidOut.pages[0].lines.length, 2); // ';' newline
  for (const line of laidOut.pages[0].lines) {
    assert.ok(line.items.length > 0);
    assert.ok(line.items.every((item) => item.color === '#d6b082')); // '}' color kept
  }
  // Mixed colors survive per glyph (string 32: '{파티&를 시작할 시간이다.').
  const mixed = layOut({ dialogue: { mode: 0, profileId: 10, rawText: mapString(105, 32) }, effectSprite: null });
  const colors = new Set(mixed.laidOut.pages.flatMap((p) => p.lines).flatMap((l) => l.items).map((i) => i.color));
  assert.ok(colors.has('#ddc566'));
  assert.ok(colors.has('#ffffff'));
  // Overflow paginates without loss: every raw glyph lands on exactly one page.
  const long = `${mapString(105, 6)};${mapString(105, 6)};${mapString(105, 6)};${mapString(105, 6)}`;
  const over = layOut({ dialogue: { mode: 0, profileId: 10, rawText: long }, effectSprite: null });
  assert.ok(over.laidOut.pages.length > 1);
  for (const page of over.laidOut.pages) assert.ok(page.lines.length <= 3);
  const glyphs = over.laidOut.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'glyph').map((i) => i.char).join('');
  const printable = [...long].filter((ch) => ch !== ';').join('');
  // Wrapped-line leading spaces are skipped natively; all other glyphs survive in order.
  assert.equal(glyphs.replace(/ /g, ''), printable.replace(/ /g, ''));
});

test('generation gate rejects stale commits (reviewer stale-geometry defect)', () => {
  const gate = createGate();
  const stale = gate.issue();
  const live = gate.issue();
  assert.equal(gate.isCurrent(stale), false);
  assert.equal(gate.isCurrent(live), true);
  assert.equal(gate.isCurrent(9999), false);
  // The fixed discipline: only non-null geometry on the live token commits.
  let committed = 'newest';
  const maybeCommit = (token, geometry) => { if (gate.isCurrent(token) && geometry !== null) committed = geometry; };
  maybeCommit(stale, null); // stale earlier render: nothing to commit
  assert.equal(committed, 'newest');
  maybeCommit(stale, 'stale-geometry'); // stale late resolve: rejected
  assert.equal(committed, 'newest');
  maybeCommit(live, 'live-geometry');
  assert.equal(committed, 'live-geometry');
});

test('audio keys avoid per-click restarts and honor stop', () => {
  assert.equal(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 1 } }), 'bgm:7');
  assert.equal(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 0 } }), 'stop');
  assert.equal(bgmKeyForSnapshot({ bgm: null }), null);
  assert.equal(bgmKeyForSnapshot(null), null);
});

test('live opening composition: first dialogue is right-side ??? over RPE9', () => {
  const session = freshSession();
  for (let i = 0; i < 10; i++) session.tick(); // two 5-tick waits, sprite + image
  session.tick(); // image wait clears -> first dialogue
  const snap = session.snapshot();
  // Live camera contract: session scroll is already (17, 0) for 275x206.
  assert.deepEqual(snap.camera, { x: 17, y: 0 });
  assert.equal(snap.mapId, 105);
  assert.equal(snap.dialogue.profileId, 110);
  assert.deepEqual(snap.effectImage, { id: 9, mode: 3, resource: 'u/RPE9' });
  const { layout, laidOut } = layOut(snap);
  assert.equal(layout.kind, 'standard');
  assert.equal(layout.name.text, '???');
  const rpe9 = recordImage('u/RPE9');
  const placement = effectImagePlacement(snap.effectImage.mode, rpe9.width, rpe9.height, { x: 0, y: 52, w: 240 });
  assert.deepEqual(applyAnchor(placement.x, placement.y, rpe9.width, rpe9.height, placement.anchor), [133, 202]);
  // Re-baselined: native RGB overlay (EventMgr_drawAlpha 0x35844).
  assert.deepEqual(overlayForSnapshot(snap), { color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0 });
  assert.ok(laidOut.pages.length >= 1);
  assert.ok(laidOut.pages[0].lines.length >= 1);
});

test('center adapter offsets lines around x 120 without touching text.js center', () => {
  const { layout, laidOut } = layOut({ dialogue: { mode: 2, profileId: null, rawText: mapString(105, 27) }, effectSprite: null });
  assert.equal(layout.align, 'center');
  assert.equal(layout.origin.y, 190);
  assert.equal(layout.wrapWidth, 218);
  const raw = layoutText(mapString(105, 27), { font, width: 218, maxLines: 2, align: 'left', iconAdvance: iconWidths });
  laidOut.pages[0].lines.forEach((line, li) => {
    const plain = raw.pages[0].lines[li];
    const off = centerLineOffset(line.width, 218);
    assert.equal(Math.min(...line.items.map((i) => i.x)), off); // centered on 120
    // Both pens shift by exactly the center offset; nothing else changes.
    line.items.forEach((item, k) => {
      assert.equal(item.x - plain.items[k].x, off);
      assert.equal((item.drawX ?? item.x) - (plain.items[k].drawX ?? plain.items[k].x), off);
      assert.equal(item.char, plain.items[k].char);
      assert.equal(item.color, plain.items[k].color);
    });
  });
});
