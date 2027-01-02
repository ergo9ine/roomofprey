// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-s10-v01-notebook-a11y.test.js
import { resolve as __suiteResolve } from 'node:path';
import { createNativeMenu, mountNativeMenuLayer } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

/**
 * S10-V01: the pack-1 notebook layer carries no port-only sentence (pack 1).
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_KeyPressed
 * 0x37a04 ("cmn r6,#0x10") sends key -16 to GMenuFrame_OnMsgGameMenu
 * 0x3b2b8, and GMenuFrame_Render 0x3b484 paints the notebook overview with
 * drawMap / drawNoteBg (SS_DrawSprite, Gbm_DrawGbmImg, MI_DrawImage) plus
 * the five tab preview drawBg painters in the same frame. The notebook
 * overview draws no title of its own (no NAME / heading text payload);
 * each selected preview paints its text within that same render before the
 * preview call returns to the common cancel painter (0x3b4e0 ->
 * GMenuFrame_drawCancel 0x3acc0). Options (tab 3: 0x3b528 ->
 * OptionMenu_drawBg(0)) is one example: it fetches linked labels (0x5aca4
 * bl 0x5dc44) and draws them with HF_DrawText (0x5acbc bl 0x48ffc). The
 * game-menu tab (tab 4: 0x3b4dc -> QuitMenu_drawBg(0)) likewise fetches
 * four linked row labels (0x5bb54 bl 0x5dc44) and draws each with
 * HF_DrawText (0x5bb6c bl 0x48ffc), and the Keyword tab (tab 2: 0x3b51c ->
 * KeywordMenu_drawBg(0,1)) draws the linked RTGM 25 footer through
 * GMenuFrame_drawDscBoxFrameText either way (empty 0x4cde8 bl 0x5dc44 or
 * populated 0x4ce5c bl 0x5dc44 -> 0x4cd64 b 0x3ab90 -> HF_DrawText3 at
 * 0x3ac00). That same-frame preview text is not the notebook dialog's
 * name.
 * None of the port's removed sentences ('원작 수첩 메뉴', '원작 수첩 메뉴:
 * 개요.', '선택 탭 열기') occurs in the ELF, data.vfs.mp3 or classes.dex,
 * so the pack-1 accessible tree must not expose them: no dialog name, no
 * hidden heading, and the overview confirm target is named with the
 * selected tab.
 * Packs 2-6 keep the prior mount (out of scope).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(key, value) { this.attrs[key] = String(value); },
      removeAttribute(key) { delete this.attrs[key]; },
      getAttribute(key) { return this.attrs[key] ?? null; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-menu-action="([^"]+)"\](\[data-(slot|index|tab|row)="([^"]+)"\])?$/.exec(sel);
        if (!m) return null;
        const action = m[1];
        const key = m[3] ? `data-${m[3]}` : null;
        const val = m[4] ?? null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-menu-action'] === action
          && (key === null || c.attrs[key] === val)) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-menu-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-menu-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => makeEl(tag),
  };
  return { doc, container: makeEl('div') };
}

function mount(menu, pack1Now) {
  const { doc, container } = stubDoc();
  const handlers = { listSlots: () => [], isTransfer: () => false, pack1: () => pack1Now };
  const result = mountNativeMenuLayer(doc, container, menu, null, null, handlers);
  return { container, result };
}

// S10-V01: the pack-1 choice-ref overview exposes no port-only sentence.
test('S10-V01: pack-1 choice-ref overview has no dialog name, no heading, tab-named confirm', () => {
  const menu = createNativeMenu({});
  menu.open(1, { choiceRef: true });
  const { container } = mount(menu.snapshot(), true);
  assert.equal(container.getAttribute('role'), 'dialog');
  assert.equal(container.getAttribute('aria-label'), null, 'no port-only dialog name');
  assert.ok(!container.children.some((c) => c.attrs?.['data-menu'] === 'menu-heading'), 'no hidden heading paragraph');
  assert.ok(!container.children.some((c) => String(c.textContent).includes('원작 수첩')), 'no port-only sentence in children');
  const go = container.children.find((c) => c.attrs?.['data-menu-action'] === 'overview-confirm');
  assert.ok(go, 'preview-page target mounts');
  assert.equal(go.getAttribute('aria-label'), '인물 파일', 'preview target named with the selected tab');
});

// S10-V01: the pack-1 room bag leaf (real open->confirm path) likewise.
test('S10-V01: pack-1 bag leaf has no dialog name and no heading', () => {
  const menu = createNativeMenu({});
  menu.open(0, {});
  menu.confirm();
  const snap = menu.snapshot();
  assert.equal(snap.leaf, true, 'confirm enters the bag leaf');
  const { container } = mount(snap, true);
  assert.equal(container.getAttribute('aria-label'), null, 'no port-only dialog name in leaf');
  assert.ok(!container.children.some((c) => c.attrs?.['data-menu'] === 'menu-heading'), 'no hidden heading paragraph in leaf');
  assert.ok(!container.children.some((c) => String(c.textContent).includes('원작 수첩')), 'no port-only sentence in leaf children');
});

// S10-V01: packs 2-6 keep the prior mount (out of scope). The choice-ref
// overview never mounts overview-confirm outside Pack 1 (ROP1-B165), so
// the ordinary overview pins the packs 2-6 confirm label here.
test('S10-V01: packs 2-6 keep the prior dialog name, heading and confirm label', () => {
  const menu = createNativeMenu({});
  menu.open(1, {});
  const { container } = mount(menu.snapshot(), false);
  assert.equal(container.getAttribute('aria-label'), '원작 수첩 메뉴');
  const heading = container.children.find((c) => c.attrs?.['data-menu'] === 'menu-heading');
  assert.ok(heading, 'packs 2-6 keep the heading paragraph');
  assert.equal(heading.textContent, '원작 수첩 메뉴: 개요.');
  const go = container.children.find((c) => c.attrs?.['data-menu-action'] === 'overview-confirm');
  assert.equal(go.getAttribute('aria-label'), '선택 탭 열기');
});

// S10-V01: every changed site carries its marker.
test('S10-V01: markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/presentation/ui/native-menu.js'), 'utf8');
  const count = src.split('// S10-V01:').length - 1;
  assert.ok(count >= 3, `expected >=3 S10-V01 markers, found ${count}`);
});

// S10-V01 round 3: the source comments and test header describe the
// same-frame preview text (per GMenuFrame_Render 0x3b484), not a
// separately mounted page. Fails at base (old wording still present).
test('S10-V01: comments describe same-frame preview text', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/presentation/ui/native-menu.js'), 'utf8');
  assert.ok(!src.includes('on their own page'), 'no separately-mounted wording in source comments');
  assert.ok(!src.includes('on its own page'), 'no separately-mounted wording in source comments');
  assert.ok(src.includes('within that same render'), 'source comments use the same-frame wording');
  assert.ok(src.includes('0x3b528') && src.includes('0x5aca4') && src.includes('0x5acbc'), 'Options example call sites pinned');
  assert.ok(src.includes('0x3b4e0'), 'common cancel painter pinned');
  const header = fs.readFileSync(path.join(ROOT, "tests/unit/rop1/rop1-s10-v01-notebook-a11y.test.js"), 'utf8').split('\n').slice(0, 30).join('\n');
  assert.ok(header.includes('is one example'), 'test header names Options as one example');
  assert.ok(header.includes('within that same render'), 'test header uses the same-frame wording');
  assert.ok(header.includes('0x3b4dc') && header.includes('0x3b51c'), 'test header pins game-menu and Keyword previews');
  assert.ok(!header.includes('separately mounted preview page'), 'test header has no separately-mounted claim');
});
