// Wave 3 Stage 3B (`w3-integration`): the four Stage 3A painters wired
// into `form-paint.js`, native Form 59 offline modals for the offline
// route destinations, live `tables` + `route` progression in
// `session.js`, over the real parsed forms/tables (`public/assets5`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
  buildRop5FormPaintPlan,
  paintRoP5RouterStack,
} from '../../../src/packs/rop5/render/form-paint.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { rop5BuildWorldMapModel, rop5RouterForms } from '../../../src/packs/rop5/host/boot.js';
import { buildRoP5CollectionState, ROP5_EXTRA_CLOSE_TICKS } from '../../../src/packs/rop5/ui/screens.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const NAVY_FILL = 'rgba(22, 34, 54, 0.9)';

const readAsset = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));

let realCache = null;
async function loadReal() {
  if (!realCache) {
    const tables = parseRoP5Tables(
      new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
    );
    const forms = await rop5RouterForms(readAsset);
    realCache = { tables, forms };
  }
  return realCache;
}

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, strokes, texts, draws };
}

/** Fake live assets: every sprite set resolves and paints (scene draws). */
function recordingAssets(seen) {
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
      const proxied = new Proxy(datas, {
        get(target, prop, receiver) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) {
            seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    requestSet(setNo) {
      seen.push({ type: 'requestSet', setNo });
    },
    requestImage(setNo, idx) {
      seen.push({ type: 'requestImage', setNo, idx });
    },
    measure: () => 8,
  };
}

function assertNoWireframeOrHeader(rec, label) {
  assert.ok(!rec.fills.some((fill) => fill.style === NAVY_FILL), `${label}: zero navy wireframe fills`);
  assert.ok(!rec.fills.some((fill) => fill.style === '#162236'), `${label}: zero #162236 fills`);
  assert.ok(
    !rec.fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.w === 960 && fill.h === 50),
    `${label}: no fake 50px header bar`,
  );
  assert.ok(!rec.texts.some((entry) => entry.y === 25), `${label}: no fake header text at y=25`);
}

function requestedSetsOf(seen) {
  return new Set(seen.filter((entry) => entry.type === 'requestSet').map((entry) => entry.setNo));
}

function requestedImagesOf(seen) {
  return new Set(seen
    .filter((entry) => entry.type === 'requestImage')
    .map((entry) => `${entry.setNo}:${entry.idx}`));
}

function dataOf(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function assertSetsWarm(seen, sets, label) {
  const warm = requestedSetsOf(seen);
  for (const setNo of sets) {
    assert.ok(warm.has(setNo), `${label} warms SET_${setNo}`);
  }
}

function assertImagesWarm(seen, images, label) {
  const warm = requestedImagesOf(seen);
  for (const image of images) {
    assert.ok(warm.has(image), `${label} warms IMG ${image}`);
  }
}

const LIVE_CHECKS = Object.freeze({
  worldmap(seen) {
    assertSetsWarm(seen, [422, 423, ...Array.from({ length: 22 }, (_, i) => 424 + i)], 'worldmap live');
    assertImagesWarm(seen, Array.from({ length: 10 }, (_, i) => `465:${i}`), 'worldmap live');
    assert.ok(dataOf(seen, 423).includes(0), 'worldmap live paints SET_423:0 Seoul map');
    assert.ok(dataOf(seen, 422).includes(23), 'worldmap live paints the SET_422:23 vignette corner');
  },
  inquiry(seen) {
    assertSetsWarm(seen, [67, 201, 289, 564, 918], 'inquiry live');
    assertImagesWarm(seen, ['658:0', '1183:9', '1183:10'], 'inquiry live');
    assert.ok(dataOf(seen, 201).includes(18), 'inquiry live paints the 201:18 gauge overlay');
  },
  subs(seen) {
    assertSetsWarm(seen, [67, 297, 300, 564], 'subs live');
    assert.ok(dataOf(seen, 67).length > 0, 'subs live paints SET_67 title art');
  },
  insight(seen) {
    assertSetsWarm(seen, [31, 37, 67, 564], 'insight live');
    assert.ok(dataOf(seen, 31).includes(86), 'insight live paints the 31:86 통찰 button art');
  },
});

const HEADLESS_CHECKS = Object.freeze({
  inquiry(rec) {
    assert.ok(rec.texts.length > 0, 'inquiry headless paints real Korean text');
    assert.ok(
      rec.texts.some((entry) => entry.text.includes('심문 시작')),
      'inquiry headless paints 심문 시작 startText',
    );
  },
  subs(rec) {
    assert.ok(rec.texts.length > 0, 'subs headless paints real Korean text');
    assert.ok(rec.texts.some((entry) => entry.text.includes('질문')), 'subs headless paints 질문 title');
  },
  insight(rec) {
    assert.ok(rec.texts.length > 0, 'insight headless paints copy');
    assert.ok(
      rec.texts.some((entry) => entry.text.includes('단서 A'))
        && rec.texts.some((entry) => entry.text.includes('단서 B')),
      'insight headless paints select clue copy',
    );
  },
});

const SCREEN_MODELS = Object.freeze({
  inquiry: Object.freeze({ stage: 'start', startText: '심문 시작' }),
  subs: Object.freeze({}),
  insight: Object.freeze({
    stage: 'select',
    left: Object.freeze([Object.freeze({ text: '단서 A' })]),
    right: Object.freeze([Object.freeze({ text: '단서 B' })]),
  }),
});

function paintRouter(router, tables, assets) {
  const rec = recordingCtx();
  const painted = paintRoP5RouterStack(rec.ctx, router, assets, { surface: SURFACE, tables });
  return { ...rec, painted };
}

/** Fresh router with `screen` opened over the real parsed forms/tables. */
async function openedRouter(screen, modelOverride = null) {
  const { tables, forms } = await loadReal();
  const opts = { forms, tables, surface: SURFACE };
  if (screen === 'collection') opts.collection = buildRoP5CollectionState(tables, null);
  const router = createRoP5FormRouter(opts);
  let ctx = { origin: 'route' };
  if (screen === 'worldmap') ctx = { model: rop5BuildWorldMapModel(tables, 0) };
  if (modelOverride) ctx = { model: modelOverride };
  else if (screen in SCREEN_MODELS) ctx = { model: SCREEN_MODELS[screen] };
  const res = router.open(screen, ctx);
  assert.equal(res.opened, true, `${screen} opens over real forms (${res.refusal ?? 'ok'})`);
  return { router, tables, forms };
}

test('w3-integration 1: hydration + required sets cover every Wave 2/3 form', () => {
  // Forms 22 (Insight), 31 (Inquiry), and 34 (Subs) intentionally use
  // stage-driven empty 0x8000 hydration: the live stage tables own every
  // sprite, and coverage lives in ROP5_FORM_REQUIRED_SETS instead. Form 43
  // must reveal sprites generically here — never pin the hidden-at-rest
  // 1047:0 entry (parallel w4-j1 removes it from the rest table).
  const stageDrivenEmpty = new Set([22, 31, 34]);
  for (const formId of [4, 8, 12, 13, 14, 22, 28, 29, 31, 34, 35, 43, 48, 59]) {
    const bank = ROP5_FORM_HYDRATION[formId];
    assert.ok(bank, `form ${formId} hydration bank exists`);
    assert.ok(Array.isArray(bank.panels), `form ${formId} names panels`);
    assert.ok(Array.isArray(bank.sprites), `form ${formId} lists sprites`);
    if (stageDrivenEmpty.has(formId)) {
      assert.deepEqual([...bank.sprites], [], `form ${formId} stays stage-driven empty`);
    } else {
      assert.ok(bank.sprites.length > 0, `form ${formId} reveals sprites`);
    }
  }
  for (const formId of [12, 22, 31, 34, 35, 48, 62, 63, 64, 66, 67]) {
    const sets = ROP5_FORM_REQUIRED_SETS[formId];
    assert.ok(Array.isArray(sets) && sets.length > 0, `form ${formId} warms sprite sets`);
    assert.ok(sets.every((setNo) => Number.isInteger(setNo)), `form ${formId} sets are integers`);
  }
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[22]], [31, 37, 67, 564], 'insight required sets');
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[31]], [67, 201, 289, 564, 918], 'inquiry required sets');
  assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[34]], [67, 297, 300, 564], 'subs required sets');
  assert.ok(ROP5_FORM_REQUIRED_SETS[35].includes(423), 'worldmap warms the Seoul map set');
  assert.ok(ROP5_FORM_REQUIRED_SETS[48].includes(470), 'extra warms the vignette set');
});

test('w3-integration 2: extra opens on the Form 48 hub then enters the native Ending sub-form', async () => {
  const { router, tables } = await openedRouter('extra');
  const view = router.vmViewOf('extra');
  assert.equal(view.hub, true, 'Form 48 medallion hub opens first');
  assert.equal(view.formId, 48, 'hub form id is 48');
  assert.equal(view.menu, 'hub');
  assert.deepEqual(view.categories.map((cat) => cat.total), [55, 47, 113, 39], 'real sheet totals');

  const hubRows = router.rowsOf('extra') ?? [];
  assert.ok(hubRows.every((row) => row.kind !== 'tab' && row.kind !== 'item'),
    'hub exposes medallions, not category tabs or item rows');
  const medallionRows = hubRows.filter((row) => row.kind === 'medallion');
  assert.deepEqual(
    medallionRows.map((row) => row.label),
    ['엔딩 0/55', '도전과제 0/47', '아트워크 0/113', '사운드트랙 0/39'],
    'hub medallion labels carry the real sheet counts',
  );
  const endingRow = medallionRows.find((row) => row.category === 0);
  assert.ok(endingRow, 'Ending medallion row exists');

  for (const live of [true, false]) {
    const seen = [];
    const rec = paintRouter(router, tables, live ? recordingAssets(seen) : null);
    const mode = live ? 'live' : 'headless';
    assert.ok(rec.painted > 0, `extra hub paints (${mode})`);
    assertNoWireframeOrHeader(rec, `extra hub ${mode}`);
    // The medallion captions/counts are native sprite+bitmap art (SET_465 /
    // SET_507 digits live, nothing headless beyond the progress pair), so
    // the only fillText copy on the hub is the two-part 달성도 progress pair
    // (native Form 48 Slot 1 pair, unpadded). The medallion labels themselves
    // are pinned above via the router rows.
    assert.ok(
      rec.texts.some((entry) => entry.text === '엑스트라 달성도' && entry.style === '#0c84c8'),
      `hub paints the progress label '엑스트라 달성도' (${mode})`,
    );
    assert.ok(
      rec.texts.some((entry) => entry.text === '0% (0/254)' && entry.style === '#84e4f5'),
      `hub paints the progress value '0% (0/254)' (${mode})`,
    );
    assert.ok(!rec.texts.some((entry) => entry.text === '닫기'),
      `hub paints the native close X, not a bottom-bar label (${mode})`);
    if (live) {
      // Native Form 48 starts with 470:0 + #00436f wash (no SET_72 panorama).
      assert.ok(!seen.some((entry) => entry.type === 'data' && entry.setNo === 72 && entry.dataIdx === 0),
        'live hub never paints SET_72:0');
      assert.ok(seen.some((entry) => entry.type === 'data' && entry.setNo === 470 && entry.dataIdx === 0),
        'live hub paints 470:0');
      assert.ok(
        rec.fills.some((fill) => fill.style === '#00436f' && fill.x === 0 && fill.y === 0
          && fill.w === 960 && fill.h === 640
          && Math.abs((fill.alpha ?? 1) - 128 / 255) < 1e-9),
        'live hub paints the #00436f navy wash at alpha 128/255',
      );
      assert.ok(seen.some((entry) => entry.setNo === 465), 'live hub paints the SET_465 header/medallions');
    }
  }

  // Tap the Ending medallion -> Form 49 Ending sub-form.
  const tx = Math.round(endingRow.rect.x + endingRow.rect.w / 2);
  const ty = Math.round(endingRow.rect.y + endingRow.rect.h / 2);
  const pressed = router.press(tx, ty);
  assert.equal(pressed.handled, false, 'press arms release-inside activation');
  const released = router.release(tx, ty);
  assert.equal(released.handled, true, 'release-inside activates EndingBtn');
  assert.equal(released.panel, 'EndingBtn');

  for (let i = 0; i < ROP5_EXTRA_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.equal(router.vmViewOf('extra').hub, true, 'hub close transition still running one tick before Form 49 opens');
  router.tick();
  const endingView = router.vmViewOf('extra');
  assert.equal(endingView.hub, false, 'hub closes into the Ending sub-form');
  assert.equal(endingView.formId, 49, 'Form 49 Ending sub-form');
  assert.equal(endingView.menu, 'ending');
  assert.ok(
    router.logOf().some((entry) => entry.fx === 'extra-page-open' && entry.formId === 49),
    'Form 49 page-open log record',
  );
  const endingRows = router.rowsOf('extra') ?? [];
  assert.ok(endingRows.some((row) => row.kind === 'item' && row.panel === 'ExtraItem_0'),
    'Ending sub-form paints item rows');
  assert.ok(endingRows.every((row) => row.kind !== 'medallion' && row.kind !== 'tab'),
    'sub-form has no hub medallions or port tab rows');

  // Locked row refusal (no unlocks supplied): selection stays closed.
  const firstItem = endingRows.find((row) => row.kind === 'item');
  assert.ok(firstItem && firstItem.unlocked === false, 'Ending rows start locked without unlocks');
  const hit = firstItem.hitRect ?? firstItem.rect;
  const ix = Math.round(hit.x + hit.w / 2);
  const iy = Math.round(hit.y + hit.h / 2);
  router.press(ix, iy);
  const itemReleased = router.release(ix, iy);
  assert.equal(itemReleased.handled, true, 'locked item row still answers the touch');
  assert.ok(
    itemReleased.result?.fx?.some((fx) => fx.type === 'refusal' && fx.reason === 'rop5-extra-item-locked'),
    'locked Ending row returns the native refusal effect',
  );
  assert.ok(
    router.logOf().some((entry) => entry.fx === 'refusal' && entry.reason === 'rop5-extra-item-locked'),
    'locked Ending row logs the refusal',
  );
  assert.equal(router.vmViewOf('extra').selected, -1, 'locked item refusal leaves selection closed');

  for (const live of [true, false]) {
    const seen = [];
    const rec = paintRouter(router, tables, live ? recordingAssets(seen) : null);
    const mode = live ? 'live' : 'headless';
    assert.ok(rec.painted > 0, `Ending sub-form paints (${mode})`);
    assertNoWireframeOrHeader(rec, `extra ending ${mode}`);
    assert.ok(rec.texts.some((entry) => entry.text === '??????'), `Ending locked rows mask titles (${mode})`);
    // Native detail callout paints only once an item is selected; the
    // locked refusal above leaves selection closed, so no bubble text.
    assert.ok(
      !rec.texts.some((entry) => entry.text === '아직 입수하지 못한 항목입니다.'),
      `Ending paints no detail bubble before selection (${mode})`,
    );
    if (live) {
      assert.ok(
        seen.some((entry) => entry.type === 'data' && entry.setNo === 466),
        'live Ending paints SET_466 sub-form sprites',
      );
      assert.ok(
        seen.some((entry) => entry.type === 'data' && entry.setNo === 22 && entry.dataIdx === 23),
        'live Ending keeps the SET_22:23 close X',
      );
    }
  }
});

test('w3-integration 3: stack dispatches collection/worldmap/inquiry/subs/insight natively', async () => {
  for (const screen of ['collection', 'worldmap', 'inquiry', 'subs', 'insight']) {
    for (const live of [true, false]) {
      const { router, tables } = await openedRouter(screen);
      // Form 35 opens in its entry state (no backdrop until the
      // 36-tick fade-in settles); tick past it before painting.
      if (screen === 'worldmap') {
        for (let i = 0; i < 45; i += 1) router.tick();
      }
      const seen = [];
      const rec = paintRouter(router, tables, live ? recordingAssets(seen) : null);
      const mode = live ? 'live' : 'headless';
      assert.ok(rec.painted > 0, `${screen} paints (${mode})`);
      assertNoWireframeOrHeader(rec, `${screen} ${mode}`);
      // Live Inquiry/Subs paint bitmap digits + sprite art with no fillText
      // copy at all, so the copy evidence is mode-specific below; every
      // screen still leaves either text or bitmap draws on the surface.
      assert.ok(rec.texts.length > 0 || rec.draws.length > 0, `${screen} paints copy or bitmap (${mode})`);
      if (screen === 'worldmap') {
        assert.ok(
          rec.texts.some((entry) => entry.text === '양지 태권도장'),
          `worldmap paints the real SET_07 label (${mode})`,
        );
      }
      if (screen === 'collection') {
        const plan = buildRop5FormPaintPlan(router, { surface: SURFACE, tables });
        const frame = plan.frames[0];
        assert.ok(frame.collectionView, 'collection plan carries the live collection view');
        assert.equal(frame.collectionView.formId, 55, 'collection opens on Form 55 intro');
        assert.equal(frame.collectionView.tab, 'intro', 'collection opens on the intro tab');
        const tabs = (frame.buttons ?? []).filter((btn) => btn.kind === 'tab');
        assert.equal(tabs.length, 4, 'collection carries the four category tabs');
      }
      if (live) {
        assert.ok(seen.some((entry) => entry.type === 'data'), `${screen} resolves native sprites (live)`);
        const check = LIVE_CHECKS[screen];
        if (check) check(seen, rec);
      } else {
        const check = HEADLESS_CHECKS[screen];
        if (check) check(rec);
      }
    }
  }

  for (const live of [true, false]) {
    const { router, tables } = await openedRouter('insight', {
      stage: 'intro',
      text: '직감의 단서를 찾으십시오',
    });
    const seen = [];
    const rec = paintRouter(router, tables, live ? recordingAssets(seen) : null);
    const mode = live ? 'live' : 'headless';
    assert.ok(rec.painted > 0, `insight intro paints (${mode})`);
    assertNoWireframeOrHeader(rec, `insight intro ${mode}`);
    assert.ok(rec.texts.length > 0 || rec.draws.length > 0, `insight intro paints copy or bitmap (${mode})`);
    if (live) {
      assertSetsWarm(seen, [31, 37, 67, 564], 'insight intro live');
      assert.ok(dataOf(seen, 67).length > 0, 'insight intro live paints SET_67 title art');
    } else {
      assert.ok(rec.texts.length > 0, 'insight intro headless paints prompt text');
      assert.ok(
        rec.texts.some((entry) => entry.text.includes('직감의 단서를 찾으십시오')),
        'insight intro headless paints prompt copy',
      );
    }
  }
});

test('w3-integration 4: offline shop/invitation paint the native Form 59 modal with assets', async () => {
  for (const screen of ['shop', 'invitation']) {
    const { router, tables } = await openedRouter(screen);
    assert.equal(router.frameInfoOf(screen).offlineForm, true, `${screen} is an offline form`);
    const plan = buildRop5FormPaintPlan(router, { surface: SURFACE, tables });
    const frame = plan.frames[0];
    assert.equal(frame.offline, true, `${screen} plan frame is offline`);
    assert.equal(frame.card.y, 64, `${screen} offline card clears the header (headless rect)`);
    assert.ok(
      frame.buttons.some((btn) => btn.panel === 'CancelBtn'),
      `${screen} plan keeps the CancelBtn hit row`,
    );

    // Live assets: native Form 59 modal (SET_906) with one centred 확인 plate.
    const seen = [];
    const liveRec = paintRouter(router, tables, recordingAssets(seen));
    assert.ok(liveRec.painted > 0, `${screen} live modal paints`);
    assert.ok(seen.some((entry) => entry.setNo === 906), `${screen} live paint resolves SET_906`);
    assert.ok(liveRec.texts.some((entry) => entry.text === '확인'), `${screen} live modal paints 확인`);
    assert.ok(!liveRec.fills.some((fill) => fill.style === 'rgba(13, 21, 34, 0.94)'),
      `${screen} live modal draws no #0d1522 offline card`);
    assertNoWireframeOrHeader(liveRec, `${screen} live`);

    // Headless: the legacy offline card + localized notice keep working.
    const headlessRec = paintRouter(router, tables, null);
    assert.ok(headlessRec.painted > 0, `${screen} headless offline frame paints`);
    assert.ok(
      headlessRec.fills.some((fill) => fill.style === 'rgba(13, 21, 34, 0.94)'),
      `${screen} headless paintOfflineFrame card fill`,
    );
    assert.ok(headlessRec.texts.some((entry) => entry.text === '닫기'), `${screen} headless close label`);
    assert.ok(
      headlessRec.texts.some((entry) => entry.text.includes('오프라인')),
      `${screen} headless localized notice`,
    );
    assert.ok(
      !headlessRec.fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.w === 960 && fill.h === 50),
      `${screen} headless: no fake 50px header bar`,
    );
    assert.ok(!headlessRec.texts.some((entry) => entry.y === 25), `${screen} headless: no header text at y=25`);
  }
});

test('w3-integration 5: session passes live tables to the form router', () => {
  const sessionText = fs.readFileSync(path.join(ROOT, 'src/packs/rop5/host/session.js'), 'utf8');
  const mountIdx = sessionText.indexOf('createRoP5FormRouter({');
  assert.ok(mountIdx >= 0, 'session mounts the form router');
  const callText = sessionText.slice(mountIdx, sessionText.indexOf('state.routerRaw = raw', mountIdx));
  assert.ok(callText.includes('route: () => buildSessionRouteModel(state)'));
  const builder = sessionText.slice(sessionText.indexOf('function buildSessionRouteModel(state)'), mountIdx);
  assert.ok(callText.includes('tables: state.boot.tables'), 'router receives state.boot.tables');
  assert.ok(
    builder.includes('const play = state.play ?? null')
      && builder.includes('cleared: play?.clearedChaptersOf?.() ?? []')
      && builder.includes('rop5BuildRouteModel(state.boot.tables, opts)'),
    'router route getter carries live cleared chapters',
  );
});
