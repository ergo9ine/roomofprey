// Room of Prey 6 (rop6) BackLog dim / spine clip + Talk-2 & Banner-6 contrast
// regressions (P6-UI-09, P6-UI-24). Pure planners/painters only: no DOM, no
// Playwright, no staged blobs required.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  mountRoP6BacklogScreen,
  ROP6_BACKLOG_RECTS,
  ROP6_BACKLOG_SPINE_MIN_X,
  ROP6_BACKLOG_TEXT_LEFT,
  ROP6_BACKLOG_TEXT_PAD,
} from '../../../src/packs/rop6/ui/backlog.js';
import {
  paintRoP6Backlog,
  planRoP6Backlog,
} from '../../../src/packs/rop6/render/backlog-paint.js';
import {
  rop6ContrastRatio,
  ROP6_HUD_CONTRAST_MIN,
  ROP6_HUD_DARK_BG,
} from '../../../src/packs/rop6/render/hud-paint.js';
import {
  bannerOps,
  ROP6_BANNER_MAP_STYLE,
  ROP6_TALK_SKIP_LABEL,
  ROP6_TALK_SKIP_STYLE,
  rop6TalkSkipLabelOps,
} from '../../../src/packs/rop6/render/talk-extras-painter.js';
import {
  rop6PaintStandaloneOptionsArt,
  rop6PaintTalkControls,
} from '../../../src/packs/rop6/render/ui-art-host.js';

function backlogTables() {
  const rows = new Uint8Array(60 * 16);
  return {
    sheets: { SET_13: { index: 13, count: 60, stride: 16, rows } },
    pool: new TextEncoder().encode('정은창\0'),
  };
}

function backlogLines(count = 24) {
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    lines.push({
      speaker: i % 2 === 0 ? 0 : -1,
      voice: i % 3 === 0 ? 500 + i : -1,
      text: i % 2 === 0 ? '막 자정이다. 어떤 남자가 담배를 꺼내 물었다.' : '어두운 복도 끝에서 발소리가 들려왔다.',
    });
  }
  return lines;
}

function makeRasterCtx() {
  const calls = [];
  return {
    calls,
    fillStyle: '#000000',
    setFill(name) {
      this.fillStyle = name;
    },
    fillRect(x, y, w, h) {
      calls.push({ x, y, w, h, fill: this.fillStyle });
    },
    text() {},
    drawImage() {},
  };
}

function bottomOf(rect) {
  return rect ? rect.y + rect.h : 0;
}

test('P6-UI-09: BackLog emits and paints the full-screen modal dim first', () => {
  const screen = mountRoP6BacklogScreen({ tables: backlogTables(), lines: backlogLines() });
  const plan = planRoP6Backlog(screen);
  // Genuine FillAlphaRect veil: #120600 at alpha 230/255 (oracle-verified),
  // overriding the ui layer's generic 80% black constant.
  assert.equal(plan.dim.op, 'dim');
  assert.equal(plan.dim.alpha, 230 / 255);
  assert.equal(plan.dim.css, 'rgba(18,6,0,0.902)');
  assert.deepEqual(
    [plan.dim.x, plan.dim.y, plan.dim.w, plan.dim.h],
    [0, 0, 1280, 768],
    'the veil covers the whole design surface',
  );
  const ctx = makeRasterCtx();
  const out = paintRoP6Backlog(ctx, plan);
  assert.equal(out.dimPlanned, 1);
  assert.equal(out.dim, 1, 'a canvas-shaped sink receives the dim fill');
  assert.deepEqual(ctx.calls[0], { x: 0, y: 0, w: 1280, h: 768, fill: 'rgba(18,6,0,0.902)' });
  assert.ok(ctx.calls.slice(1).some((c) => c.fill === 'rule'), 'rules paint after the veil');
});

test('P6-UI-09: BackLog rows start right of the 지난글 spine and wrap inside the viewport', () => {
  const screen = mountRoP6BacklogScreen({ tables: backlogTables(), lines: backlogLines() });
  screen.scrollToBottom();
  const plan = planRoP6Backlog(screen);
  assert.ok(ROP6_BACKLOG_TEXT_LEFT > ROP6_BACKLOG_SPINE_MIN_X, 'paint-left is strictly right of the spine');
  assert.equal(ROP6_BACKLOG_TEXT_LEFT, ROP6_BACKLOG_SPINE_MIN_X + ROP6_BACKLOG_TEXT_PAD);
  assert.equal(ROP6_BACKLOG_RECTS.text.x, ROP6_BACKLOG_TEXT_LEFT);
  assert.ok(ROP6_BACKLOG_TEXT_LEFT >= 197, `spine clearance (${ROP6_BACKLOG_TEXT_LEFT})`);
  for (const row of plan.rows) {
    for (const rect of [row.nameRect, row.bodyRect]) {
      if (!rect) continue;
      assert.ok(rect.x > ROP6_BACKLOG_SPINE_MIN_X, `row x ${rect.x} clears the red spine`);
      assert.ok(rect.x >= ROP6_BACKLOG_TEXT_LEFT, `row x ${rect.x} keeps the gutter`);
      assert.ok(rect.x + rect.w <= ROP6_BACKLOG_RECTS.text.x + ROP6_BACKLOG_RECTS.text.w, 'row stays inside the text viewport');
    }
  }
  const clipped = plan.rows.find((r) => r.bodyRect && r.bodyRect.y >= 600);
  assert.ok(clipped && clipped.bodyRect.x >= ROP6_BACKLOG_TEXT_LEFT, 'the bottom "...자정이다." line also clears the spine');
});

test('P6-UI-09: BackLog rows and voice clones never reach the 닫기 bar', () => {
  const screen = mountRoP6BacklogScreen({ tables: backlogTables(), lines: backlogLines(40) });
  screen.scrollToBottom();
  const plan = planRoP6Backlog(screen);
  const contents = ROP6_BACKLOG_RECTS.contents;
  const viewBottom = contents.y + contents.h;
  assert.ok(ROP6_BACKLOG_RECTS.closeVisual.y > viewBottom, '닫기 sits below the contents viewport');
  for (const row of plan.rows) {
    assert.ok(bottomOf(row.nameRect) <= viewBottom, 'name rect is clamped to the viewport');
    assert.ok(bottomOf(row.bodyRect) <= viewBottom, 'body rect is clamped to the viewport');
    assert.ok(bottomOf(row.voiceRect) <= viewBottom, 'voice hit rect is clamped to the viewport');
    assert.ok(bottomOf(row.voiceSpriteRect) <= viewBottom, 'voice art is clamped to the viewport');
  }
  assert.ok(bottomOf(plan.rows.at(-1).bodyRect) <= ROP6_BACKLOG_RECTS.closeVisual.y, 'the last line stays clear of 닫기');
});

test('P6-UI-24: Banner 6 location ink clears the 4.5:1 floor on the dark strip', () => {
  const cells = {
    _pnlMissionName: { x: 400, y: 590, w: 480, h: 48 },
    _pnlMapName: { x: 400, y: 640, w: 480, h: 48 },
  };
  const ops = bannerOps({ state: 1, alpha: 100 }, cells, { label: '목표', mapName: '정은창의 숙소' });
  const map = ops.find((o) => o.t === 'text' && o.str === '정은창의 숙소');
  assert.ok(map, 'the location line is planned');
  assert.equal(map.color, ROP6_BANNER_MAP_STYLE.color);
  assert.notEqual(map.color, 0xff1c299c, 'the native dark indigo is replaced');
  assert.equal(map.shadow, ROP6_BANNER_MAP_STYLE.shadow);
  assert.ok(map.shadow !== 0, 'a dark halo keeps the light ink crisp');
  assert.ok(map.minContrast >= ROP6_HUD_CONTRAST_MIN);
  const ratio = rop6ContrastRatio(map.color, ROP6_BANNER_MAP_STYLE.background);
  assert.ok(ratio >= ROP6_HUD_CONTRAST_MIN, `location contrast ${ratio.toFixed(2)}:1`);
  assert.ok(rop6ContrastRatio(0xff1c299c, ROP6_HUD_DARK_BG) < ROP6_HUD_CONTRAST_MIN, 'the old indigo fails');
  assert.equal(ROP6_BANNER_MAP_STYLE.background, ROP6_HUD_DARK_BG);
});

test('P6-UI-24: Talk 2 건너뛰기 label uses high-contrast light ink on its button', () => {
  const cell = { x: 1190, y: 729, w: 90, h: 52 };
  const ops = rop6TalkSkipLabelOps({ _sgSkipBut: cell });
  assert.equal(ops.length, 1);
  const [op] = ops;
  assert.equal(op.t, 'text');
  assert.equal(op.str, ROP6_TALK_SKIP_LABEL);
  assert.equal(op.str, '건너뛰기');
  assert.equal(op.color, ROP6_TALK_SKIP_STYLE.color);
  assert.equal(op.background, ROP6_TALK_SKIP_STYLE.background);
  assert.equal(op.shadow, ROP6_TALK_SKIP_STYLE.shadow);
  assert.ok(op.shadow !== 0, 'the light label carries a dark shadow');
  assert.ok(op.minContrast >= ROP6_HUD_CONTRAST_MIN);
  // [wave-4b] The native cell runs to x=1306; the pill/label are clamped to
  // the 1272 safe edge so the final '기' never clips on the viewport.
  assert.deepEqual(op.pill, { x: 1156, y: 729, w: 116, h: 52 });
  assert.ok(op.pill.x + op.pill.w <= 1272, `pill right edge ${op.pill.x + op.pill.w}`);
  assert.deepEqual([op.x, op.y, op.maxW], [1214, 729 + 26, 104]);
  assert.ok(op.x + (op.maxW >> 1) <= 1272, 'label right edge stays inside 1272');
  assert.ok(op.x - (op.maxW >> 1) >= op.pill.x, 'label starts inside the pill');
  const ratio = rop6ContrastRatio(op.color, op.background);
  assert.ok(ratio >= ROP6_HUD_CONTRAST_MIN, `skip-label contrast ${ratio.toFixed(2)}:1`);
  assert.equal(rop6TalkSkipLabelOps({}).length, 0, 'no cell -> no phantom label');
});

test('P6-UI-24: rop6PaintTalkControls paints the skip plate and crisp 건너뛰기 ink', () => {
  const calls = [];
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '#000',
    save() {},
    restore() {},
    setTransform() {},
    fillRect(x, y, w, h) { calls.push({ x, y, w, h, fill: this.fillStyle }); },
  };
  const texts = [];
  const host = {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    fetchForm() { return { st: 'loading' }; },
    infoBytes() { return null; },
    ensureSprite() { return null; },
    ensureImage() { return null; },
    spriteSetsToParsed() { return []; },
    images: new Map(),
    paintCtx() { return ctx2d; },
    fontReady() { return false; },
    fallbackText(text, x, y, size, color, align) { texts.push({ text, x, y, size, color, align }); },
    drawText() {},
    fallbackRect() {},
    cssOf() { return '#ffffff'; },
  };
  const drawn = rop6PaintTalkControls(host, { mount: null, autoOn: false, tick: 0 });
  assert.equal(drawn, 0, 'loading sprite sets report no art');
  const skip = texts.find((t) => t.text === '건너뛰기');
  assert.ok(skip, 'skip label painted');
  assert.equal(skip.color, '#eef4f8', 'crisp light ink');
  assert.deepEqual([skip.x, skip.y, skip.align], [1214, 729 + 26, 'center']);
  assert.ok(skip.x + 52 <= 1272, 'label right edge clamped inside 1272');
  const plate = calls.find((c) => c.fill === 'rgba(10,14,20,0.82)');
  assert.ok(plate, 'subtle dark backing plate');
  assert.ok(plate.w < 90 && plate.h < 52, 'plate stays inside the skip cell');
  assert.ok(rop6ContrastRatio(0xffeef4f8, ROP6_HUD_DARK_BG) >= ROP6_HUD_CONTRAST_MIN, 'label clears 4.5:1');
});

test('P6-UI-08: Options left/right/center labels pass the host the matching anchor', () => {
  const runs = [];
  const ctx2d = {
    save() {}, restore() {}, setTransform() {}, fillRect() {},
  };
  const host = {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    fetchForm() { return { st: 'loading' }; },
    infoBytes() { return null; },
    ensureSprite() { return null; },
    ensureImage() { return null; },
    spriteSetsToParsed() { return []; },
    images: new Map(),
    paintCtx() { return ctx2d; },
    fontReady() { return true; },
    drawText(run) { runs.push(run); return { glyphs: 1 }; },
    fallbackText() {},
    fallbackRect() {},
    cssOf() { return '#ffffff'; },
  };
  rop6PaintStandaloneOptionsArt(host, {
    tab: 0,
    tick: 0,
    ops: [
      { t: 'text', slot: 1, str: '아이디', cx: 100, cy: 50, align: 'left', color: 0xffffffff },
      { t: 'text', slot: 1, str: '유저 ID', cx: 200, cy: 50, align: 'left', color: 0xffffffff },
      { t: 'text', slot: 1, str: '저장', cx: 300, cy: 50, align: 'right', color: 0xffffffff },
      { t: 'text', slot: 1, str: '기본', cx: 400, cy: 50, align: 'center', color: 0xffffffff },
    ],
  });
  assert.deepEqual(runs.map((r) => r.align), [0x11, 0x11, 0x14, 0x12], 'left labels no longer centre');
  assert.deepEqual(runs.map((r) => r.x), [100, 200, 300, 400]);
});
