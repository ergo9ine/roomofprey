// @ts-check
/**
 * Pack-4 collect popup (the "획득" cards): `GameFrame::SetCollectPopup 0x95d6c` / `DrawCollectPopup 0x9544c` /
 * `SkipCollectPopup 0x953f4` / `FreeCollectPopup 0x95320` / `InitCollectPopup 0x93df0`, ported from the shipped routines and
 * replayed against them under Unicorn (tools/rop-audit/rop4-ui-hud2-cpu.py -> tests/fixtures/rop4-parity-ui/hud2-collect_*.json,
 * tests/rop4-parity-ui-hud2.test.js).
 *
 * The card is NOT a modal: the script ops that raise it (op 48 `SetItemScript(0x30) 0x886fc`, `EventMgr::SetSwitch` tails
 * 0x87df4 / 0x87e98 / 0x87f40 for the profile / keyword / character switches and `GameData::SetMissionSwitch 0x92b14`) only queue it
 * and go on; the card runs its own frame counters inside GameFrame::PostRender (every GameFrame state) and frees itself.
 *
 * Two channels of 0x10 bytes of GameFrame cells: channel 0 [+0xac..+0xb4] takes the kinds 0..3 (0 item, 1 profile, 2 keyword,
 * 3 character; the card sits at the top left, class [+0xad] = 0), channel 1 [+0xbc..+0xc4] the kind 4 (a mission; bottom right, class
 * [+0xbd] = 1). Per channel: [+0] active, [+1] class, [+3] action of the card sprite (def 2134, images 2121), [+4] its frame counter,
 * [+5] unused, [+6] text frame counter, [+7] queue read index, [+8] queue count, [+0xc] the queue (10 entries of { kind u8, id s16 }).
 *
 * The strings come from the CSV tables through `host.gf.collectStrings(kind, id)` (`{ name, profile }` CP949 bytes: items
 * [csv+0x24] + 16 * id + 8, profile [csv+0x1c] + 0x18 * (id / 10) + 0xc and [csv+0x20] + 16 * id + 4, keywords [csv+0x34] + 16 * id + 8,
 * characters [csv+0x1c] + 0x18 * id + 0xc, missions [csv+0x40] + 12 * id).
 */
import { spriteResource, spDrawEff, spMaxFrame } from '../../render/ui-sprite.js';

export const CP_DEF = 0x856; // SP_LoadSpriteRes(+0xe8, 0x856, 0x849) 0x95e5c
export const CP_IMG = 0x849;
export const CP_MERGER = 'df2124_0'; // GrpMgr::LoadGbmMerGer(+0x130, 0x84c) 0x95e48
export const CP_CONTAINERS = ['df2121_0', 'df2124_0', 'df483_0']; // df2121_0 = SP_LoadSpriteRes image 0x849 (the card sprite), df2124_0 the merger
export const CP_DEFS = [CP_DEF];
export const CP_ITEM_CONTAINER = 'df483_0'; // Item::CreateImage 0xa44d0: LoadGbmMerGer(Item + 0x50, 0x1e3)
const TEXT_FRAMES = 0x1d; // cmp #0x1d000000 0x9579c / 0x95cf8
const STR_ITEM = 4;
const STR_PROFILE = 7;
const STR_KEYWORD = 6;
const STR_CHAR = 5;
const STR_MISSION = 8;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

/** Item::DrawItemIcon(g, x, y, idx, alpha) 0xa3f1c: GrpMgr::getGbm(Item + 0x50, idx) drawn with GrpMgr::DrawEffect(100, 100, 0, alpha, 0, 0, 0x12) unless idx < 0. */
export function drawItemIcon(/** @type {any} */ host, /** @type {any} */ g, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ idx, /** @type {any} */ alpha) {
  if (((idx & 0xffff) ^ 0x8000) - 0x8000 < 0) return;
  g.drawEffect(host.images.handle(CP_ITEM_CONTAINER, idx), x, y, 100, 100, 0, alpha & 0xff, 0, 0, 0x12);
}

function newChannel() {
  return { active: 0, cls: 0, action: 0, counter: 0, f1: 0, textCtr: 0, idx: 0, count: 0, queue: null };
}

export class CollectPopup {
  /** @param {any} host frame host (images, strings, text, gfx) */
  constructor(host) {
    this.host = host;
    this.ch = [newChannel(), newChannel()];
    this.res = /** @type {any} */ (null); // tag_Sprite_Resource at +0xe8 ([+0xfc] = loaded)
    this.merger = false; // GbmMergeData at +0x130 ([+0x130] != 0)
    this.frameRef = { value: 0 }; // [+0x128]
    this.view = { x: 0, y: 0, w: 360, h: 240 }; // [+0x7c] / [+0x80] / [+0x8c] / [+0x90] (GameFrame::InitValue 0x968c8)
    this.init();
  }

  get active() { return this.ch[0].active !== 0 || this.ch[1].active !== 0; }

  /** GameFrame::InitCollectPopup 0x93df0 (from GameFrame::Init 0x9779c). */
  init() {
    this.ch[1].action = -1; // [+0xbf]
    this.ch[1].active = 0; // [+0xbc]
    this.ch[0].counter = -1; // [+0xb0]
    this.ch[0].active = 0; // [+0xac]
    this.ch[0].action = -1; // [+0xaf]
    this.ch[1].counter = -1; // [+0xc0]
  }

  /** GameFrame::SetCollectPopup(kind, id) 0x95d6c. */
  set(/** @type {any} */ kind, /** @type {any} */ id) {
    const { images } = this.host;
    if (!this.res) this.res = spriteResource(images.def(CP_DEF), CP_IMG); // 0x95e5c
    this.merger = true; // 0x95e48
    const k = s8(kind);
    if (k < 0) return;
    if (k <= 3) {
      const c = this.ch[0];
      c.action = 1; c.counter = 0; c.active = 1; c.cls = 0; // 0x95db4-0x95dc8
      this.enqueue(c, k, id);
    } else if (k === 4) {
      const c = this.ch[1];
      c.cls = 1; c.action = 4; c.counter = 0; c.active = 1; // 0x95dfc-0x95e18
      this.enqueue(c, 4, id);
    }
  }

  enqueue(/** @type {any} */ c, /** @type {any} */ kind, /** @type {any} */ id) {
    if (!c.queue) c.queue = []; // newArrFunc(0x28) 0x95e84
    c.queue[s8(c.count)] = { kind, id: ((id & 0xffff) ^ 0x8000) - 0x8000 };
    c.count = (c.count + 1) & 0xff;
  }

  /** GameFrame::FreeCollectPopup(channel) 0x95320. */
  free(/** @type {any} */ k) {
    const c = this.ch[s8(k)];
    if (!c) return;
    c.action = -1; c.counter = -1; c.active = 0; c.textCtr = 0; c.idx = 0; c.count = 0; c.queue = null;
    if (this.ch[0].active === 0 && this.ch[1].active === 0) {
      this.res = /** @type {any} */ (null); // SP_FreeAll(+0xe8) 0x953cc
      this.merger = false; // GrpMgr::DestroyGbmMerGer(+0x130) 0x953e4
    }
  }

  /** GameFrame::SkipCollectPopup 0x953f4 (GameFrame::Process state 2 while the script skips). */
  skip() {
    if (this.ch[0].active !== 0) this.free(this.ch[0].cls);
    if (this.ch[1].active !== 0) this.free(this.ch[1].cls);
  }

  /** GameFrame::DrawCollectPopup(g) 0x9544c. */
  draw(/** @type {any} */ g) {
    const { images } = this.host;
    if (this.ch[0].active === 0 && this.ch[1].active === 0) return;
    const res = this.res;
    const S = this.view;
    // ---- the card sprites (0x954c4-0x95554)
    for (let k = 0; k < 2; k += 1) {
      const c = this.ch[k];
      if (c.active === 0) continue;
      this.frameRef.value = s8(c.counter); // [+0x128] := [ch+0xb0] 0x954d0
      if (c.cls === 0 || c.cls === 1) {
        const x = c.cls === 0 ? S.x : S.x + S.w; // 0x95874 / 0x95ae0
        const y = c.cls === 0 ? S.y + 0x1b : S.h + S.y - 0x8b; // 0x95888 / 0x95afc
        spDrawEff(g, res.def, (/** @type {any} */ child, /** @type {any} */ idx) => images.handle(res.containers[child], idx), s8(c.action), 0, this.frameRef, x, y, -1, -1, false);
      }
      c.counter = (c.counter + 1) & 0xff;
      const max = spMaxFrame(res.def, s8(c.action), 0);
      if (s8(c.counter) >= max) { // 0x9582c: the action table
        switch (s8(c.action)) {
          case 1: c.action = 0; c.counter = 0; break; // 0x95aa0
          case 2: c.action = 1; c.counter = 0; this.free(c.cls); break; // 0x95a80
          case 4: c.action = 3; c.counter = 0; break; // 0x95a6c
          case 5: c.action = 4; c.counter = 0; this.free(c.cls); break; // 0x95a80
          default: break; // 3 and out of range: stays
        }
      }
    }
    // ---- the text of the steady card (0x9556c-0x95d54)
    for (let k = 0; k < 2; k += 1) {
      const c = this.ch[k];
      if ((c.action & 0xff) !== 0) { // 0x95570: only the steady action 0 shows the queue entry; action 3 is the mission card (0x95534)
        if ((c.action & 0xff) === 3) this.drawKind4(g, c);
        continue;
      }
      if (!c.queue) continue;
      this.drawEntry(g, c);
    }
  }

  /** The three lines every kind 0..3 card draws: icon, header (UI string), name. 0x958f0-0x95d54 */
  drawEntry(/** @type {any} */ g, /** @type {any} */ c) {
    const { images, text, strings } = this.host;
    const gf = this.host.gf;
    const S = this.view;
    const e = c.queue[s8(c.idx)];
    const ix = S.x + 0x14;
    const iy = S.y + 0x37;
    const id = e.id & 0xff;
    let head;
    let name;
    let child = 0;
    switch (e.kind) {
      case 0: head = strings.get(STR_ITEM); name = gf.collectStrings(0, id).name; break; // 0x958f0
      case 1: { // 0x95968: "<character>: <profile name>"
        const s = gf.collectStrings(1, id);
        head = strings.get(STR_PROFILE);
        name = Uint8Array.from([...s.char, 0x3a, 0x20, ...s.profile]);
        child = 1;
        break;
      }
      case 2: head = strings.get(STR_KEYWORD); name = gf.collectStrings(2, id).name; child = 2; break; // 0x95a3c
      case 3: head = strings.get(STR_CHAR); name = gf.collectStrings(3, id).name; child = 3; break; // 0x955ac
      default: return; // 0x95618 with garbage: not reachable (SetCollectPopup stores 0..4 only)
    }
    if (e.kind === 0) {
      drawItemIcon(this.host, g, ix, iy, e.id, 0xff); // 0x95824
    } else {
      const img = images.handle(CP_MERGER, child);
      g.drawEffectClip(img, ix, iy, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12); // GrpMgr::DrawEffectClip 0x9e63c
    }
    text.drawSDKString(S.x + 0x5a, S.y + 0x28, 0x8c, head, 0, 0, head.n, 1, 0x948b7f, 0x222222, 1, 0, 0); // 0x9571c
    text.setColor(0x948b7f);
    text.drawTextAnchorH(S.x + 0x5a, S.y + 0x3a, name, name.length, 1, g.width); // 0x95790
    if (c.textCtr <= TEXT_FRAMES) { c.textCtr = (c.textCtr + 1) & 0xff; return; } // 0x9579c
    c.idx = (c.idx + 1) & 0xff; // 0x957ac
    if (s8(c.count) <= s8(c.idx)) { c.counter = 0xff; c.action = 2; } else { c.textCtr = 0; c.f1 = 0; }
  }

  /** The mission card of channel 1 (action 3, 0x95b14-0x95d54). */
  drawKind4(/** @type {any} */ g, /** @type {any} */ c) {
    const { images, text, strings } = this.host;
    const gf = this.host.gf;
    const S = this.view;
    const e = c.queue[s8(c.idx)];
    const img = images.handle(CP_MERGER, 4);
    const x = S.x + S.w;
    const y = S.y + S.h;
    g.drawEffectClip(img, x - 0x88, y - 0x7c, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9); // 0x95bc4 (anchor 9)
    const head = strings.get(STR_MISSION);
    const name = gf.collectStrings(4, e.id & 0xff).name;
    text.drawSDKString(x - 0x37, y - 0x7a, 0x8c, head, 0, 0, head.n, 1, 0x948b7f, 0x222222, 1, 0, 0); // 0x95c84
    text.setColor(0x948b7f);
    text.drawTextAnchorH(x - 0x37, y - 0x68, name, name.length, 1, g.width); // 0x95cec
    if (c.textCtr <= TEXT_FRAMES) { c.textCtr = (c.textCtr + 1) & 0xff; return; } // 0x95cf8
    c.idx = (c.idx + 1) & 0xff; // 0x95d14
    if (s8(c.count) <= s8(c.idx)) { c.counter = 0xff; c.action = 5; } else c.textCtr = 0;
  }
}
