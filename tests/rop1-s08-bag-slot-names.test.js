/**
 * S08-01: pack-1 bag slot accessible names carry no index and no '빈슬롯'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemMenu_drawBg 0x4af40
 * draws a frame for each of the 15 bag slots via Gbm_DrawGbmImg (calls
 * 0x4b004/0x4b094), looks up the item via Item_getItem 0x4a20c at call
 * 0x4b00c, and draws an icon via ItemData_DrawItemIcon 0x4a5d4 at call
 * 0x4b030 for nonnegative IDs (a negative item ID skips the icon at
 * 0x4b020); the selected item's name is drawn separately after the loop
 * through drawItemNameBox 0x4ae60 (call 0x4b070); the loop formats no slot
 * index, and the guest ELF contains no '슬롯'/'빈슬롯' byte sequence at
 * all (the strings live in data.vfs.mp3 and are fetched for the detail box,
 * not for a slot number). GMenuFrame_Render
 * 0x3b484 likewise draws no port-only sentence. The pack-1 notebook layer
 * therefore names a filled slot with the drawn item name only and leaves an
 * empty slot with no accessible name; packs 2-6 keep the indexed labels.
 * Packs 2-6 keep the prior mount (out of scope).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeMenu, mountNativeMenuLayer } from '../src/ui/native-menu.js';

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

function mountSlots(pack1Now) {
  const menu = createNativeMenu({});
  menu.open(0, {});
  menu.confirm();
  const snap = menu.snapshot();
  assert.equal(snap.leaf, true, 'confirm enters the bag leaf');
  const { doc, container } = stubDoc();
  mountNativeMenuLayer(doc, container, snap, null, null, {
    listSlots: () => [{ slot: 2, name: '열쇠' }],
    isTransfer: () => false,
    pack1: () => pack1Now,
  });
  const slots = container.children.filter((c) => c.attrs?.['data-menu-action'] === 'slot');
  assert.equal(slots.length, 15, '15 bag slots mount');
  const bySlot = new Map(slots.map((c) => [c.attrs?.['data-slot'], c]));
  return { container, bySlot };
}

// S08-01 (fix): pack-1 filled slot is named with the drawn item name only; an
// empty slot gets no port sentence (no '빈슬롯', no number).
test('S08-01: pack-1 bag slot names carry no index and no 빈슬롯', () => {
  const { container, bySlot } = mountSlots(true);
  assert.equal(container.getAttribute('aria-label'), null, 'no port-only dialog name');
  assert.ok(!container.children.some((c) => c.attrs?.['data-menu'] === 'menu-heading'), 'no hidden heading');
  assert.equal(bySlot.get('2')?.getAttribute('aria-label'), '열쇠', 'filled slot named with the drawn item name only');
  for (let s = 0; s < 15; s++) {
    if (s === 2) continue;
    assert.equal(bySlot.get(String(s))?.getAttribute('aria-label'), null, `empty slot ${s} has no accessible name`);
  }
});

// S08-01: the data-* selectors the headless tests use stay intact.
test('S08-01: pack-1 slots keep data-menu-action/data-slot selectors', () => {
  const { bySlot } = mountSlots(true);
  for (let s = 0; s < 15; s++) {
    const btn = bySlot.get(String(s));
    assert.ok(btn, `slot ${s} mounts`);
    assert.equal(btn.attrs['data-menu-action'], 'slot');
    assert.equal(btn.attrs['data-slot'], String(s));
  }
});

// S08-01: packs 2-6 keep the indexed labels.
test('S08-01: packs 2-6 keep the indexed slot labels', () => {
  const { bySlot } = mountSlots(false);
  assert.equal(bySlot.get('2')?.getAttribute('aria-label'), '슬롯 2: 열쇠', 'packs 2-6 filled slot keeps the indexed label');
  assert.equal(bySlot.get('5')?.getAttribute('aria-label'), '빈슬롯 5', 'packs 2-6 empty slot keeps the indexed label');
});
