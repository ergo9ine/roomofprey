// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` golden parity probe (Wave 3C-2b / Wave 6A).
 *
 * Pure read-only Node probe loading real shipped `gameui.png` form blobs,
 * real `sprite.png` sprite sets, real image dimensions from
 * `containers/image.png`, and `ROP5_FONT_METRICS`, then stepping animated
 * forms honestly through `adapter.form.processTick(REAL_ASSETS.spriteSet)`
 * and drawing all 21 hub/popup/extra/collection goldens through `drawCflUiForm`
 * (or `drawCflUiManager` for composed Form 12 + 55/56/57 + 58 stacks) with
 * a `traceSink`.
 *
 * Enforces strict `rop5-draw-trace-v1` schema compliance, zero duplicate
 * text ops, zero text box/clip mismatches, exact `totalDiagnostics === 0`
 * on converged scenarios, and tight upper-bound ratchets elsewhere. Passes
 * raw unfiltered ops into `compareTraces` in strict zero-tolerance mode
 * and emits one compact diagnostic JSON line per scenario.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  decodeFttEntry,
  findFttEntry,
  parseFttContainer,
  parseImageInfos,
  parseImageMappings,
} from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import {
  createCflUiManager,
  drawCflUiForm,
  drawCflUiManager,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiCollectionForm,
  createCflUiExtraForm,
  createCflUiGameMenuForm,
  createCflUiIntroForm,
  createCflUiOptionsForm,
  createCflUiPopupForm,
  createCflUiRouteMapForm,
  createCflUiTitleForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { compareTraces, TRACE_FORMAT } from '../../../tools/diff-harness/rop5_ui_diff.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const CANONICAL_OP_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);

afterEach(() => {
  setRop5FontMetrics(null);
});

/** Run `fn` with real FreeType metrics installed, always cleared in finally. */
function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

/** Load and parse one real shipped `gameui.png` form blob (`1_<id-1>.bin`). */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

/** Load one checked-in native golden fixture trace. */
function loadGolden(scenario) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${scenario}.json`), 'utf8'));
}

/** Load all shipped image dimensions (`setIndex -> [{ w, h }, ...]`) from `containers/image.png`. */
function loadRealImageSets() {
  const containerBytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'containers', 'image.png')));
  const parsed = parseFttContainer(containerBytes, { name: 'image.png' });
  const mapEntry = findFttEntry(parsed, '/0');
  const infoEntry = findFttEntry(parsed, '/1');
  if (!mapEntry || !infoEntry) {
    throw new Error('image.png container missing /0 mapping or /1 info blob');
  }
  const mapBlob = decodeFttEntry(containerBytes, mapEntry, { name: 'image.png' }).data;
  const infoBlob = decodeFttEntry(containerBytes, infoEntry, { name: 'image.png' }).data;
  const mappings = parseImageMappings(mapBlob);
  const { sets } = parseImageInfos(infoBlob, mappings.count);
  const bySet = new Map();
  for (const setInfo of sets) bySet.set(setInfo.index, setInfo.images);
  return bySet;
}

/** Create a read-only asset adapter backed by real `sprite.png` blobs and `image.png` dims. */
function createRealAssets() {
  const imageSets = loadRealImageSets();
  const spriteCache = new Map();
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');

  const spriteSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!spriteCache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      if (!fs.existsSync(filePath)) {
        spriteCache.set(setNo, null);
      } else {
        const bytes = new Uint8Array(fs.readFileSync(filePath));
        spriteCache.set(setNo, parseRoP5SpriteSet(bytes, setNo, { allowTrailing: true }));
      }
    }
    return spriteCache.get(setNo);
  };

  const imageDims = (imgSetNo, imgNo) => {
    const images = imageSets.get(imgSetNo);
    const info = images?.[imgNo];
    if (!info || !Number.isFinite(info.w) || !Number.isFinite(info.h)) return null;
    return { width: info.w, height: info.h };
  };

  return {
    spriteSet,
    spriteImage(setNo, imgNo) {
      const imgSetNo = spriteSet(setNo)?.header?.imageSetNo;
      if (!Number.isInteger(imgSetNo)) return null;
      return imageDims(imgSetNo, imgNo);
    },
    imageAt(setNo, imgNo) {
      const dims = imageDims(setNo, imgNo);
      return dims ? { drawable: dims, w: dims.width, h: dims.height } : null;
    },
  };
}

/** Minimal non-DOM recording 2D context for pure draw probing. */
function recordingCtx() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() {},
    fillRect() {},
    fillText() {},
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
}

/** Assert a value is a 4-element integer array `[x, y, w, h]`. */
function assertIntRect(value, label) {
  assert.ok(Array.isArray(value) && value.length === 4, `${label} must be a 4-element array`);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Number.isInteger(value[i]), `${label}[${i}] must be integer, got ${String(value[i])}`);
  }
}

/** Assert strict `rop5-draw-trace-v1` schema compliance on every emitted op. */
function assertStrictSchema(ops, scenario) {
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const where = `${scenario} ops[${i}]`;
    assert.ok(CANONICAL_OP_KINDS.has(op.kind), `${where} non-canonical kind '${String(op.kind)}'`);
    assert.ok(
      Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255,
      `${where} alpha must be integer 0..255, got ${String(op.alpha)}`,
    );
    assert.ok(
      typeof op.blend === 'string' && op.blend.length > 0,
      `${where} blend must be non-empty string, got ${String(op.blend)}`,
    );
    assertIntRect(op.clip, `${where}.clip`);
    if (op.kind === 'text' || op.kind === 'rect' || op.kind === 'number') {
      assertIntRect(op.box, `${where}.box`);
    }
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.equal(typeof op.flip, 'boolean', `${where} flip must be boolean`);
      assertIntRect(op.srcRect, `${where}.srcRect`);
    }
  }
}

/** Assert zero duplicate text ops within one draw. */
function assertNoDuplicateTexts(ops, scenario) {
  const seen = new Set();
  for (const op of ops) {
    if (op.kind !== 'text') continue;
    const key = `${op.panel ?? ''}|${op.role ?? ''}|${op.text ?? ''}|${Array.isArray(op.box) ? op.box.join(',') : ''}`;
    assert.equal(seen.has(key), false, `${scenario} duplicate text op: ${key}`);
    seen.add(key);
  }
}

/** Compare emitted text `(text, fontSlot)` sequence against the golden fixture. */
function textSignaturesOf(ops) {
  return ops
    .filter((op) => op.kind === 'text')
    .map((op) => ({ text: op.text, fontSlot: op.fontSlot }));
}

const REAL_ASSETS = createRealAssets();

const SCENARIOS = [
  {
    scenario: 'title_b_idle',
    formId: 53,
    ticks: 22,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiTitleForm(realParsedForm(53), {
      surface: SURFACE,
      versionText: '1.0.0',
    }),
  },
  {
    scenario: 'title_s_54',
    formId: 54,
    ticks: 22,
    expectTextMatched: true,
    // All 20/20 Form 54 ops match strictly; remaining 4 diagnostics are the
    // unadapted Form 76 overlay (3 missing ops + frames[0].forms [54,76] vs [54]).
    maxDiagnostics: 4,
    maxMissingNativeOps: 3,
    create: () => createCflUiTitleForm(realParsedForm(54), {
      surface: SURFACE,
      versionText: '1.0.0',
      showButtons: false,
    }),
  },
  {
    scenario: 'options_menu_default',
    formId: 14,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiOptionsForm(realParsedForm(14), {
      surface: SURFACE,
      fromMainMenu: false,
      initialOptions: {
        vib: false,
        push: false,
        bg: 5,
        eff: 5,
        voice: 5,
        memberNo: '0',
        version: '1.0.0',
      },
    }),
  },
  {
    scenario: 'ingame_menus_popups',
    formId: 4,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiGameMenuForm(realParsedForm(4), {
      surface: SURFACE,
      mainGoal: '공사현장에서 나가라',
      subGoals: [
        '공사현장에서 나가라',
        '공사현장에서 나가라',
        '공사현장에서 나가라',
      ],
      location: ['폐쇄된 공사장', '서대문구 북아현동'],
      unreadCount: 0,
    }),
  },
  {
    scenario: 'common_popup_yesno_08',
    formId: 8,
    ticks: 0,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiPopupForm(realParsedForm(8), {
      surface: SURFACE,
      mode: 'yesno',
      popupType: 1,
      intuitionCount: 109,
      bodyText: '\n이 실마리를 대입하시겠습니까?',
      yesLabel: '예',
      noLabel: '아니오',
    }),
  },
  {
    scenario: 'common_popup_variants',
    formId: 8,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiPopupForm(realParsedForm(8), {
      surface: SURFACE,
      mode: 'notice',
      popupType: 0,
      playAppear: true,
      bodyText: '\x072게임 저장\x0b이 완료되었습니다.',
    }),
  },
  {
    scenario: 'ingame_smallpopup_59',
    formId: 59,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiPopupForm(realParsedForm(59), {
      surface: SURFACE,
      mode: 'yesno',
      bodyText: '확인',
      yesLabel: '예',
      noLabel: '아니오',
    }),
  },
  {
    scenario: 'extra_main_48',
    formId: 48,
    ticks: 0,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiExtraForm(realParsedForm(48), {
      surface: SURFACE,
      unlocked: 8,
      total: 254,
    }),
  },
  {
    scenario: 'extra_ending_49',
    formId: 49,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiExtraForm(realParsedForm(49), {
      surface: SURFACE,
      unlocked: 2,
      total: 55,
      items: [
        { title: '빗나간 추궁', unlocked: true },
        { title: '잃어버린 표적', unlocked: true },
        { title: 'x', unlocked: false },
        { title: 'x', unlocked: false },
        { title: 'x', unlocked: false },
      ],
    }),
  },
  {
    scenario: 'extra_achievement_50',
    formId: 50,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiExtraForm(realParsedForm(50), {
      surface: SURFACE,
      unlocked: 2,
      total: 47,
      items: [
        { title: '위기의 남자', unlocked: true },
        { title: '단독 순찰', unlocked: true },
        { title: 'x', unlocked: false },
        { title: 'x', unlocked: false },
        { title: 'x', unlocked: false },
      ],
    }),
  },
  {
    scenario: 'extra_artwork_51',
    formId: 51,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiExtraForm(realParsedForm(51), {
      surface: SURFACE,
      unlocked: 2,
      total: 113,
      folders: [
        {
          title: '스토리',
          unlocked: 2,
          total: 27,
          unread: true,
          items: [
            { title: '관장님의 기억', unlocked: true },
            { title: '인연의 시작', unlocked: true },
            { title: 'x', unlocked: false },
            { title: 'x', unlocked: false },
            { title: 'x', unlocked: false },
          ],
        },
        { title: '보너스', unlocked: 0, total: 4, unread: false, items: [] },
        { title: '프로필', unlocked: 0, total: 82, unread: false, items: [] },
      ],
    }),
  },
  {
    scenario: 'extra_sound_52',
    formId: 52,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiExtraForm(realParsedForm(52), {
      surface: SURFACE,
      unlocked: 2,
      total: 39,
      folders: [
        {
          title: 'BGM',
          unlocked: 2,
          total: 24,
          unread: true,
          items: [
            { title: 'Twilight City', unlocked: true },
            { title: '방황', unlocked: true },
            { title: 'x', unlocked: false },
            { title: 'x', unlocked: false },
            { title: 'x', unlocked: false },
          ],
        },
        { title: '보너스', unlocked: 0, total: 15, unread: false, items: [] },
      ],
    }),
  },
  {
    scenario: 'collection_main_55',
    forms: [12, 55, 58],
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
      createCflUiCollectionForm(realParsedForm(55), {
        surface: SURFACE,
        unlocked: 173,
        total: 544,
      }),
      createCflUiCollectionForm(realParsedForm(58), {
        surface: SURFACE,
        tabCounts: [48, 48, 48, 42],
      }),
    ],
  },
  {
    scenario: 'collection_character_58',
    forms: [12, 58],
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
      createCflUiCollectionForm(realParsedForm(58), {
        surface: SURFACE,
        tabCounts: [48, 48, 48, 42],
      }),
    ],
  },
  {
    scenario: 'collection_detail_56_1card',
    forms: [12, 56, 58],
    ticks: 45,
    expectTextMatched: true,
    // 59/61 ops match strictly; 3 remaining field diagnostics are Form 56
    // toggle sprite 1128:8 animation phase (cutIdx 9 vs 15, alpha 92 vs 51).
    maxDiagnostics: 3,
    createMany: () => [
      createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
      createCflUiCollectionForm(realParsedForm(56), {
        surface: SURFACE,
        viewMode: '1card',
        charIndex: 0,
        characters: [
          { name: '양시백', unread: true },
          { name: '권혜연', unread: true },
          { name: '배준혁', unread: true },
          { name: 'c4' }, { name: 'c5' }, { name: 'c6' },
          { name: 'c7' }, { name: 'c8' }, { name: 'c9' },
        ],
        notes: [
          { label: '성별', value: '남' },
          { label: '연령', value: '27' },
          { label: '생일', value: '12월 12일' },
          { label: '신장', value: '182cm' },
          { label: '체중', value: '76kg' },
          { label: '혈액형', value: 'A' },
          { label: '직업', value: '태권도 사범' },
        ],
        notesUnlocked: 12,
        notesTotal: 15,
      }),
      createCflUiCollectionForm(realParsedForm(58), {
        surface: SURFACE,
        activeTab: 0,
        tabCounts: [48, 48, 48, 42],
      }),
    ],
  },
  {
    scenario: 'collection_detail_56_2card',
    forms: [12, 56, 58],
    ticks: 45,
    expectTextMatched: true,
    // 61/63 ops match strictly; 3 remaining field diagnostics are Form 56
    // toggle sprite 1128:5 animation phase (cutIdx 8 vs 16, alpha 82 vs 41).
    maxDiagnostics: 3,
    createMany: () => [
      createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
      createCflUiCollectionForm(realParsedForm(56), {
        surface: SURFACE,
        viewMode: '2card',
        charIndex: 0,
        characters: [
          { name: '양시백', unread: true },
          { name: '권혜연', unread: true },
          { name: '배준혁', unread: true },
          { name: 'c4' }, { name: 'c5' }, { name: 'c6' },
          { name: 'c7' }, { name: 'c8' }, { name: 'c9' },
        ],
        cards: [
          { text: '아이들을 지켜보면서 사라진 하태성을 찾아내겠다고 결심했다.', unread: true, indexValue: 15 },
          { text: '김주황, 허건오를 죽인 자를 찾지 못했다며 하태성을 만류했다.', unread: true, indexValue: 14 },
        ],
        notesUnlocked: 12,
        notesTotal: 15,
      }),
      createCflUiCollectionForm(realParsedForm(58), {
        surface: SURFACE,
        activeTab: 0,
        tabCounts: [48, 48, 48, 42],
      }),
    ],
  },
  {
    scenario: 'collection_theater_57',
    forms: [12, 57, 58],
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiCollectionForm(realParsedForm(12), { surface: SURFACE }),
      createCflUiCollectionForm(realParsedForm(57), {
        surface: SURFACE,
        activeTab: 1,
        totalFolders: 16,
        folderIndex: 0,
        folders: [
          { title: '메인스트림', unlocked: 48, total: 137, unread: true },
          { title: '?', unlocked: 0, total: 5, locked: true },
          { title: '?', unlocked: 0, total: 11, locked: true },
        ],
        rows: [
          { title: '억울한 채무', unlocked: true },
          { title: '관장님의 기억', unlocked: true },
          { title: '유상일과 홍설희', unlocked: true },
          { title: 'x', unlocked: false },
          { title: '바운티 헌터', unlocked: true },
        ],
        listUnlocked: 48,
        listTotal: 137,
      }),
      createCflUiCollectionForm(realParsedForm(58), {
        surface: SURFACE,
        activeTab: 1,
        tabCounts: [48, 48, 48, 42],
      }),
    ],
  },
  {
    scenario: 'collection_detail_15',
    formId: 15,
    ticks: 45,
    expectTextMatched: true,
    // 39/40 ops match strictly; sole remaining diagnostic is comma line-break
    // placement in wrappedLines on detailBody text op.
    maxDiagnostics: 1,
    create: () => createCflUiCollectionForm(realParsedForm(15), {
      surface: SURFACE,
      title: '빡빡이',
      categoryLabel: '문화',
      bodyText: '머리숱이 적은 사람을 막되게 부르는 말.\n현대 사회에서는 다양한 이유로 탈모 인구가 증가 중이며, 탈모치료는 3조원대의 시장으로 자라났다는 관측도 있다.\n이러한 상황 속에서 주변의 머리숱 적은 친구들에게 이러한 막되먹은 말을 던지는 일은 반드시 삼가하도록 하자.\n이 글을 쓴 사람과 관련이 있기 때문에 이런식으로 적은 것은 아니다. 정말이다. 믿어달라.',
      itemIndex: 1,
      itemTotal: 20,
      imageSetNo: 1670,
      imageNo: 0,
    }),
  },
  {
    scenario: 'routemap_hub_rest',
    formId: 43,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiRouteMapForm(realParsedForm(43), {
      surface: SURFACE,
    }),
  },
  {
    scenario: 'routemap_hub_keys99plus',
    formId: 43,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiRouteMapForm(realParsedForm(43), {
      surface: SURFACE,
      keyCount: 57,
      film: 9,
      maxFilm: 9,
      token: 105,
      cash: 105,
      extraCount: 64,
      collectionCount: 186,
    }),
  },
  {
    scenario: 'episode_intro_startup',
    formId: 44,
    ticks: 45,
    expectTextMatched: true,
    maxDiagnostics: 0,
    create: () => createCflUiIntroForm(realParsedForm(44), {
      surface: SURFACE,
      chapter: 1,
      chapterKind: 1,
      hasContinue: false,
      summaryText: '태권도장 사범으로 일하던 양시백.\n앞이 보이지 않는 위기에 처한 그 앞에 뜻밖의 해결책이 나타난다.',
      completionPct: 0,
      voiceStatus: '음성 적용중',
    }),
  },
];

for (const entry of SCENARIOS) {
  const formLabel = entry.forms ? `Forms ${entry.forms.join('+')}` : `Form ${entry.formId}`;
  test(`golden probe: ${entry.scenario} (${formLabel})`, (t) => {
    withFontMetrics(() => {
      const golden = loadGolden(entry.scenario);
      const ops = [];
      let forms = [];
      if (entry.createMany && entry.forms) {
        const manager = createCflUiManager({ surface: SURFACE });
        const adapters = entry.createMany();
        for (const adapter of adapters) manager.showForm(adapter.form);
        for (let tick = 0; tick < entry.ticks; tick += 1) {
          for (const adapter of adapters) adapter.form.processTick(REAL_ASSETS.spriteSet);
        }
        drawCflUiManager(recordingCtx(), manager, REAL_ASSETS, {
          traceSink: (op) => ops.push(op),
        });
        forms = [...entry.forms];
      } else {
        const adapter = entry.create();
        for (let tick = 0; tick < entry.ticks; tick += 1) {
          adapter.form.processTick(REAL_ASSETS.spriteSet);
        }
        drawCflUiForm(recordingCtx(), adapter.form, REAL_ASSETS, {
          traceSink: (op) => ops.push(op),
        });
        forms = [entry.formId];
      }

      assertStrictSchema(ops, entry.scenario);
      assertNoDuplicateTexts(ops, entry.scenario);

      const expectedTexts = textSignaturesOf(golden.frames[0].ops);
      const actualTexts = textSignaturesOf(ops);
      const textMatched = JSON.stringify(actualTexts) === JSON.stringify(expectedTexts);

      const webTrace = {
        format: TRACE_FORMAT,
        scenario: entry.scenario,
        viewport: [SURFACE.width, SURFACE.height],
        source: 'web-cfl-ui',
        status: 'ok',
        fontMetrics: true,
        frames: [{ tick: entry.ticks, forms, ops, reqs: [] }],
      };

      const cmp = compareTraces(golden, webTrace, {
        strict: true,
        coordTol: 0,
        alphaTol: 0,
      });
      const s = cmp.summary;
      t.diagnostic(JSON.stringify({
        scenario: entry.scenario,
        nativeOps: s.opsNative,
        webOps: s.opsWeb,
        matchedOps: s.matchedOps,
        fieldMismatches: s.fieldMismatches,
        missingNativeOps: s.missingNativeOps,
        extraWebOps: s.extraWebOps,
        zOrderSwaps: s.zOrderSwaps,
        totalDiagnostics: s.totalDiagnostics,
        textMatched,
      }));

      if (entry.expectTextMatched) {
        assert.equal(textMatched, true, `${entry.scenario} textMatched must be true`);
        assert.deepEqual(actualTexts, expectedTexts, `${entry.scenario} text copy/fontSlots must match golden`);
      }

      const textBoxClipMismatches = cmp.diagnostics.filter(
        (diag) => diag.kind === 'text' && (diag.field === 'box' || diag.field === 'clip'),
      );
      assert.equal(
        textBoxClipMismatches.length,
        0,
        `${entry.scenario} must have zero text box/clip mismatches, got ${JSON.stringify(textBoxClipMismatches)}`,
      );

      assert.equal(s.extraWebOps, 0, `${entry.scenario} must have zero extraWebOps, got ${s.extraWebOps}`);
      assert.equal(s.zOrderSwaps, 0, `${entry.scenario} must have zero zOrderSwaps, got ${s.zOrderSwaps}`);

      if (entry.maxDiagnostics === 0) {
        assert.equal(s.totalDiagnostics, 0, `${entry.scenario} must remain at exact zero diagnostics`);
        assert.equal(s.matchedOps, s.opsNative, `${entry.scenario} must match all native ops (${s.matchedOps}/${s.opsNative})`);
        assert.equal(s.missingNativeOps, 0, `${entry.scenario} must have zero missingNativeOps, got ${s.missingNativeOps}`);
      } else {
        const maxMissing = entry.maxMissingNativeOps ?? 0;
        assert.ok(
          s.missingNativeOps <= maxMissing,
          `${entry.scenario} missingNativeOps ${s.missingNativeOps} exceeded ratchet ${maxMissing}`,
        );
        assert.ok(
          s.totalDiagnostics <= entry.maxDiagnostics,
          `${entry.scenario} totalDiagnostics ${s.totalDiagnostics} exceeded ratchet ${entry.maxDiagnostics}`,
        );
      }
    });
  });
}
