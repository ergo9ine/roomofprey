// @ts-check
/**
 * Pack-4 `Menu` (the cursor / paging helper behind every list frame: MenuFrame, GameStart,
 * NewLoad, Option, Help, SelSaveSlotFrame, Community, Inventory ...), a 0x16-byte struct of
 * eleven s16 cells, ported method by method from `Menu::*` 0xab5ec-0xabcdc and replayed
 * against the shipped methods under Unicorn (tools/rop-audit/rop4-ui-menu-cpu.py ->
 * tests/fixtures/rop4-parity-ui/menu-vectors.json, tests/rop4-parity-ui-menu.test.js).
 *
 * Cells: +0 cur, +2 count, +4 rows, +6 cols, +8 perPage, +0xa pages, +0xc lastRow, +0x10 row.
 * Division is C `__divsi3` 0xe09dc (truncating), remainder `__aeabi_idivmod` 0xe0ab8
 * (n - (n / d) * d); every store is a halfword (`strh`), so cells wrap to 16 bits.
 */

const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const div = (/** @type {any} */ a, /** @type {any} */ b) => (b === 0 ? 0 : Math.trunc(a / b));
const mod = (/** @type {any} */ a, /** @type {any} */ b) => a - div(a, b) * b;
const u16 = (/** @type {any} */ v) => v & 0xffff;

export const MENU_KEY = Object.freeze({ UP: 1, DOWN: 2, LEFT: 4, RIGHT: 8, OK: 0x10, OK2: 0x1000, CANCEL: 0x80000 });

export class Menu {
  constructor() { this.c = new Int16Array(11); } // Menu::Menu() @0xab620: every cell 0

  /** @this {any} */ get cur() { return this.c[0]; }
  /** @this {any} */ get count() { return this.c[1]; }
  /** @this {any} */ get cols() { return this.c[3]; }

  /** Menu::SetSelMenu(a1, a2, a3, a4) 0xab65c. */
  /** @this {any} */ setSelMenu(/** @type {any} */ a1, /** @type {any} */ a2, /** @type {any} */ a3, /** @type {any} */ a4) {
    const c = this.c;
    c[3] = a2; c[4] = (a3 << 24) >> 24; c[5] = 1; c[0] = a4; c[2] = a1; c[1] = a3;
    c[8] = div(a4, a2);
    const q = div(a3, a2);
    c[6] = mod(a3, a2) > 0 ? q : q - 1;
  }

  /** Menu::SetMenu(a1, a2, a3) 0xab6d4 = SetSelMenu(a1, a2, a3, 0). */
  /** @this {any} */ setMenu(/** @type {any} */ a1, /** @type {any} */ a2, /** @type {any} */ a3) { this.setSelMenu(a1, a2, a3, 0); }

  /** @this {any} */ closeMenu() { this.c[0] = 0; } // @0xab6f0

  /** Menu::SetCurSel(i) 0xab6fc: false (nothing stored) when i >= count; else true unless i == -1... (adds r0,r1,#1 -> r0 = i + 1 != 0). */
  /** @this {any} */ setCurSel(/** @type {any} */ i) {
    if (this.c[1] <= i) return 0;
    this.c[0] = i;
    return (i + 1) !== 0 ? 1 : (i + 1);
  }

  /** @this {any} */ setPage(/** @type {any} */ p) { // @0xab71c: perPage = p, pages = (count - 1) / p + 1
    this.c[4] = p;
    this.c[5] = div(this.c[1] - 1, p) + 1;
  }

  /** @this {any} */ getCurSel() { return this.c[0]; } // @0xab740
  /** @this {any} */ getMaxSel() { return this.c[1]; } // @0xab748

  /** Menu::GetCurPage 0xab750. */
  /** @this {any} */ getCurPage() {
    const per = this.c[4];
    if (per <= 1) return 1;
    return s16(div(this.c[0], per) + 1);
  }

  /** @this {any} */ getMaxPage() { return this.c[5]; } // @0xab784

  /** Menu::GetLinePerPage(page) 0xab78c. */
  /** @this {any} */ getLinePerPage(/** @type {any} */ page) {
    const c = this.c;
    let r0;
    if (c[5] > page) r0 = u16(c[4]);
    else r0 = u16(mod(c[1] - 1, c[4]) + 1);
    return s16(div(c[3] - 1 + s16(r0), c[3]));
  }

  /** @this {any} */ getMaxLine() { return s16(div(this.c[1] + this.c[3] - 1, this.c[3])); } // @0xab7e0

  /** Menu::GetLinePerRow(row) 0xab804. */
  /** @this {any} */ getLinePerRow(/** @type {any} */ row) {
    const c = this.c;
    let r4 = this.getMaxLine();
    const cols = c[3];
    const rem = mod(row, cols);
    const r6 = rem + 1;
    const rem2 = mod(c[1], cols);
    if (s16(r6) > rem2) r4 = s16(r4 - 1);
    return s16(r4);
  }

  /** @this {any} */ getStartIdxPage(/** @type {any} */ page) { return s16(u16(page - 1) * u16(this.c[4])); } // @0xab85c

  /** Menu::GetCountItemPerCurPage 0xab874. */
  /** @this {any} */ getCountItemPerCurPage() {
    const c = this.c;
    const page = this.getCurPage();
    const r3 = s16(Math.imul(s16(c[3]), s16(c[2])));
    if (page === 1) return s16(r3);
    if (c[5] === page) return s16(mod(c[1], s16(r3)));
    return s16(r3);
  }

  /** @this {any} */ static shiftCurSel3(/** @type {any} */ cur, /** @type {any} */ n, /** @type {any} */ dir) { // @0xab8e0
    if (dir === 0x2000 || dir === 8) return s16(mod(cur + 1, n));
    return s16(mod(cur - 1 + n, n));
  }

  /** @this {any} */ shiftCurSel2(/** @type {any} */ n, /** @type {any} */ dir) { this.c[0] = Menu.shiftCurSel3(this.c[0], n, dir); } // @0xab940
  /** @this {any} */ shiftCurSel(/** @type {any} */ dir) { this.c[0] = Menu.shiftCurSel3(this.c[0], this.c[1], dir); } // @0xab960

  /** Menu::KeyLeftRight(key) 0xab980. */
  /** @this {any} */ keyLeftRight(/** @type {any} */ key) {
    if (key === 8 || key === 0x2000) { this.shiftCurSel(8); return 1; }
    if (key === 4 || key === 0x800) { this.shiftCurSel(4); return 1; }
    return 0;
  }

  /** Menu::ShiftRow(dir) 0xab9d0 (dir 8 = down, else up). */
  /** @this {any} */ shiftRow(/** @type {any} */ dir) {
    const c = this.c;
    const cur = u16(c[0]);
    const maxLine = this.getMaxLine();
    if (maxLine <= 1) return;
    const cols = u16(c[3]);
    const count = u16(c[1]);
    if (dir === 8) {
      if (s16(count) - s16(cols) > s16(cur)) { c[0] = u16(cur + cols); return; }
      const r5 = s16(u16(Math.imul(cols, 1 - maxLine) + u16(c[0])));
      c[0] = r5 < 0 ? u16(count - 1) : r5;
      return;
    }
    if (s16(cur) >= s16(cols)) { c[0] = u16(cur - cols); return; }
    let r5 = s16(u16(Math.imul(cols, maxLine - 1) + u16(c[0])));
    if (r5 >= s16(count)) r5 = u16(count - 1);
    c[0] = r5;
  }

  /** Menu::KeyUpDownRow(key) 0xabaa8. */
  /** @this {any} */ keyUpDownRow(/** @type {any} */ key) {
    if (key === 2 || key === 0x8000) { this.shiftRow(8); return 1; }
    if (key === 1 || key === 0x200) { this.shiftRow(4); return 1; }
    return 0;
  }

  /** Menu::KeyUpDown(key) 0xabaf8 (void). */
  /** @this {any} */ keyUpDown(/** @type {any} */ key) {
    if (key === 2 || key === 0x8000) this.shiftRow(8);
    else if (key === 1 || key === 0x200) this.shiftRow(4);
  }

  /** Menu::ShiftRowNoLoop(dir) 0xabb2c. */
  /** @this {any} */ shiftRowNoLoop(/** @type {any} */ dir) {
    const c = this.c;
    const r8 = u16(c[0]);
    const r6 = this.getMaxLine();
    if (r6 <= 1) return;
    const r7 = c[3];
    c[8] = u16(div(c[0], r7));
    const row = s16(c[8]);
    if (row >= r6 - 1 && dir === 8) return; // cmp r3,r2 ; cmpge r5,#8 ; beq
    if (row <= 0 && dir === 4) return; // cmp r3,#0 ; cmple r5,#4 ; beq
    const down = dir === 8;
    let r2;
    const cols = u16(c[3]);
    const count = u16(c[1]);
    if (!down) {
      if (s16(r8) >= s16(cols)) r2 = u16(r8 - cols);
      else {
        r2 = u16(Math.imul(cols, r6 - 1) + u16(c[0]));
        if (s16(r2) >= s16(count)) r2 = u16(count - 1);
      }
    } else if (s16(count) - s16(cols) > s16(r8)) r2 = u16(r8 + cols);
    else {
      r2 = u16(Math.imul(cols, 1 - r6) + u16(c[0]));
      if (s16(r2) < 0) r2 = u16(count - 1);
    }
    c[0] = r2;
    c[8] = u16(div(s16(r2), r7));
  }

  /** Menu::KeyUpDownRowNoLoop(key) 0xabc68. */
  /** @this {any} */ keyUpDownRowNoLoop(/** @type {any} */ key) {
    if (key === -2 || key === 0x38) { this.shiftRowNoLoop(8); return 1; }
    if (key === 1 || key === 0x200) { this.shiftRowNoLoop(4); return 1; }
    return 0;
  }

  /** @this {any} */ static isOkKey(/** @type {any} */ key) { return key === 0x1000 || key === 0x10 ? 1 : 0; } // @0xabcb8
  /** @this {any} */ static isCancelKey(/** @type {any} */ key) { return key === 0x80000 ? 1 : 0; } // @0xabccc
}
