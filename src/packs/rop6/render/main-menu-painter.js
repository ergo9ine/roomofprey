/** RoP6 MainMenu hub paint (gap G9): plan + software-raster paint.
 *
 * NATIVE GROUND (main binary; see `src/ui/rop6/mainmenu.js` for the hub):
 * - BG: `MainMenuState::DrawBGSprite @0x191b49` draws the SetSprite handle
 *   `SetBGSprite(SET_15[epi]+8) @0x191239` fullscreen (fade [state+0x258]).
 * - Banner images: `UIHelper_ImageBanner::Draw @0x19e7e8` per banner slot
 *   (idx = [el+0x30] = 0/1/2 @0x1911ae-@0x1911b2); offline the web images
 *   (SET_07 rows 140/141/142) never arrive, so banners draw nothing.
 * - Point: `UIHelper_CashPointViewer::Draw @0x19ee80` (server cash;
 *   the port paints the bridge cash, server+0x40, saturating at 1,000,000,000
 *   (w9 @0x2253c8/@0x2253cc, cmp @0x2253d8 + csel @0x2253dc).
 * - Rate: [0x2cc] "%d%%", size 20, color 0xff808082, centered @0x190589.
 * - Continue art: the [0x2e0] handle (SET_15 s16@+4) @0x19012d; continue
 *   text [0x2d0] in 0xff747475 over 0xff232327 @0x19095d.
 * - Badges: ImageFont::Draw @0x19ddc4 (postbox/event) and
 *   UIHelper_UpdateCnt::Draw @0x19d318 (character/collection); the event
 *   badge is fed count 0 @0x1914fc and never Shown.
 * - Buttons: each sprite's state-0 entry (ChangeState(0) steady state;
 *   entry order = state order is inferred-from-order, flagged per frame).
 *
 * ART CENSUS (measured through the real loader; missing = the set's chunk
 * carries 0 placements, e.g. set 247 img 0 in image24.png /7): placed =
 * 232(x3) 248(x17) 564-568 569-573 676 718(x3) 722; unplaced (stand-in
 * fill, flagged) = 233 234 235 236 237 238 239 240 241 242 247.
 *
 * Record: `.analysis/rop6/audit/CI-mainmenu.md`.
 * @module render/rop6/mainmenu-paint
 */
import { ROP6_MAINMENU_BUTTONS, ROP6_MAINMENU_CONTENT, ROP6_MAINMENU_TEXT_COLORS } from '../ui/main-menu.js';

/** Sprite set -> image set map (verified from staged `blobs/sprite.png/1_<set>.bin` headers). */
export const ROP6_MAINMENU_IMAGE_SETS = Object.freeze({
  78: 90,
  232: 301,
  233: 302,
  234: 303,
  235: 304,
  236: 305,
  237: 306,
  238: 307,
  239: 308,
  240: 309,
  241: 310,
  242: 311,
  247: 316,
  248: 317,
  564: 736,
  565: 737,
  566: 738,
  567: 739,
  568: 740,
  569: 741,
  570: 742,
  571: 743,
  572: 744,
  573: 745,
  676: 870,
  718: 1048,
  722: 1052,
});

/** Every Form 25 sprite set ships staged pixels under its own `header.imageSetNo`. */
export const ROP6_MAINMENU_PLACED_SETS = Object.freeze(new Set(Object.keys(ROP6_MAINMENU_IMAGE_SETS).map(Number)));

/** Form 25 static chrome sprites (resting state-1 slot data). */
export const ROP6_MAINMENU_CHROME = Object.freeze([
  Object.freeze({ key: 'bottomBg', name: 'm_sgBottomBG', set: 235, data: 0, layer: 'bottomBg', rect: Object.freeze({ x: 0, y: 694, w: 1280, h: 74 }) }),
  Object.freeze({ key: 'pointAreaBg', name: 'm_sgPointAreaBG', set: 235, data: 3, layer: 'bottomChrome', rect: Object.freeze({ x: 748, y: 707, w: 206, h: 52 }) }),
  Object.freeze({ key: 'rateAreaBg', name: 'm_sgComplateRateBG', set: 235, data: 10, layer: 'bottomChrome', rect: Object.freeze({ x: 967, y: 707, w: 297, h: 53 }) }),
]);

const ROP6_MAINMENU_BOTTOM_KEYS = new Set(['invite', 'postbox', 'collabo', 'pointbuy']);

/** Form 25 anchored unread-badge frame rects by badge key and digit tier (0: 1-digit, 1: 2-digit, 2: 3-digit `99+`). */
const ROP6_MAINMENU_BADGE_PANELS = Object.freeze({
  character: Object.freeze([
    Object.freeze({ name: 'm_pnlUpdateCount_Character0', rect: Object.freeze({ x: 1045, y: 504, w: 22, h: 35 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_Character1', rect: Object.freeze({ x: 1030, y: 504, w: 37, h: 35 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_Character2', rect: Object.freeze({ x: 1016, y: 504, w: 51, h: 35 }) }),
  ]),
  collection: Object.freeze([
    Object.freeze({ name: 'm_pnlUpdateCount_Collection0', rect: Object.freeze({ x: 1234, y: 504, w: 22, h: 35 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_Collection1', rect: Object.freeze({ x: 1219, y: 504, w: 37, h: 35 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_Collection2', rect: Object.freeze({ x: 1205, y: 504, w: 51, h: 35 }) }),
  ]),
  postbox: Object.freeze([
    Object.freeze({ name: 'm_pnlUpdateCount_PostBox0', rect: Object.freeze({ x: 189, y: 723, w: 17, h: 22 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_PostBox1', rect: Object.freeze({ x: 185, y: 723, w: 24, h: 22 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_PostBox2', rect: Object.freeze({ x: 177, y: 723, w: 39, h: 22 }) }),
  ]),
  event: Object.freeze([
    Object.freeze({ name: 'm_pnlUpdateCount_EventBtn0', rect: Object.freeze({ x: 152, y: 170, w: 17, h: 22 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_EventBtn1', rect: Object.freeze({ x: 148, y: 170, w: 24, h: 22 }) }),
    Object.freeze({ name: 'm_pnlUpdateCount_EventBtn2', rect: Object.freeze({ x: 140, y: 170, w: 39, h: 22 }) }),
  ]),
});

function resolveMainMenuBadgeRect(hub, key, count) {
  const tiers = ROP6_MAINMENU_BADGE_PANELS[key];
  if (!tiers) return { x: 0, y: 0, w: 40, h: 24 };
  const tier = count > 99 ? 2 : (count >= 10 ? 1 : 0);
  const spec = tiers[tier];
  const anchored = hub && hub.anchoredByName ? hub.anchoredByName.get(spec.name) : null;
  if (anchored) return { x: anchored.x, y: anchored.y, w: anchored.w, h: anchored.h };
  const raw = hub && hub.byName ? hub.byName.get(spec.name)?.rect : null;
  return raw ? { x: raw.x, y: raw.y, w: raw.w, h: raw.h } : { ...spec.rect };
}

/**
 * Build the hub paint plan from a mounted hub.
 * `counts` = {charNew, collNew, postNew, point, owned, total, shopEvent,
 * newEpisode, inviteNew, theaterOn} (badge + rate + T5 inputs). postNew
 * rides T5 post_count / T38 (bridge: 0); point is the bridge cash string
 * (server+0x40). T5 badge fields default to the round-9 inferred view
 * (dcTag shown, no new-marks) and only override when provided.
 */
export function planRoP6MainMenu(hub, counts = {}) {
  if (!hub || hub.refusal) return { refusal: hub?.refusal ?? 'rop6-mainmenu-paint-no-hub' };
  const sets = hub.artSets();
  if (sets.refusal) return { refusal: sets.refusal };
  const visible = new Set(hub.visible);
  // [p6-VPF] F1: paint at the ANCHORED rects (device running view), never
  // the folded authored ones (authored fallback only when the mount
  // predates the anchor pass — production mounts always anchor).
  const anch = (name) => (hub.anchoredByName ? hub.anchoredByName.get(name) : null);
  const buttons = ROP6_MAINMENU_BUTTONS
    .filter((b) => visible.has(b.cell))
    .map((b) => {
      const el = hub.byName.get(b.sprite);
      const art = hub.byName.get(b.cell);
      const touchA = anch(b.cell);
      const rectA = anch(b.sprite);
      return {
        key: b.key,
        sprite: b.sprite,
        touch: touchA ? { ...touchA } : { ...art.rect },
        rect: rectA ? { ...rectA } : (el ? { ...el.rect } : { ...art.rect }),
        set: b.set,
        frame: b.frames[1] ?? b.frames[0],
        data: b.frames[1] ?? b.frames[0],
        frames: [...b.frames],
        placed: ROP6_MAINMENU_PLACED_SETS.has(b.set),
      };
    });
  const charNew = Math.max(0, Math.trunc(counts.charNew ?? 0));
  const collNew = Math.max(0, Math.trunc(counts.collNew ?? 0));
  const postNew = Math.max(0, Math.trunc(counts.postNew ?? 0));
  const badges = [];
  if (visible.has('m_pnlTouch_CharacterBtn') && charNew > 0) {
    badges.push({ key: 'character', count: charNew, rect: resolveMainMenuBadgeRect(hub, 'character', charNew) });
  }
  if (visible.has('m_pnlTouch_CollectionBtn') && collNew > 0) {
    badges.push({ key: 'collection', count: collNew, rect: resolveMainMenuBadgeRect(hub, 'collection', collNew) });
  }
  if (postNew > 0) {
    badges.push({ key: 'postbox', count: postNew, rect: resolveMainMenuBadgeRect(hub, 'postbox', postNew) });
  }
  // The event badge is fed count 0 and never Shown — never planned.
  // T5 badge fields (bridge: all 0): dcTag follows shop_event_onoff when
  // the host provides it, else the round-9 inferred shown.
  const t5 = {
    shopEvent: counts.shopEvent ?? null,
    newEpisode: Number(counts.newEpisode ?? 0) > 0,
    inviteNew: Number(counts.inviteNew ?? 0) > 0,
    theaterOn: Number(counts.theaterOn ?? 0) > 0,
    point: String(counts.point ?? '0'),
  };
  // [p6-VPF] F1: content + banner rects ride the same anchor pass
  // (authored fallbacks = the pinned ROP6_MAINMENU_CONTENT rects).
  const anchRect = (name, fb) => {
    const a = anch(name);
    return a ? { ...a } : { ...fb };
  };
  const chrome = ROP6_MAINMENU_CHROME.map((c) => ({
    ...c,
    rect: anchRect(c.name, c.rect),
    placed: ROP6_MAINMENU_PLACED_SETS.has(c.set),
  }));
  return {
    formId: 25,
    hasSave: hub.flags?.hasSave === true,
    bg: { set: sets.bg, data: 0, epi: sets.epi, placed: ROP6_MAINMENU_PLACED_SETS.has(sets.bg) },
    contSpr: { set: sets.contSpr, data: 0, epi: sets.epi, rect: anchRect('m_pnlContinueInfoSprArea', ROP6_MAINMENU_CONTENT.contSpr.rect), placed: ROP6_MAINMENU_PLACED_SETS.has(sets.contSpr) },
    chrome,
    buttons,
    texts: [
      // [p6-TXT] RC2-04: rate = slot 1 (MainMenu::m_pnlComplateRateBG__OnDraw theater @0x1e22a4: SetNOLFontColor(1, ..) @0x1e22b8-cc;
      // DrawString(w, h>>1, w, 0x14) right-aligned @0x1e22da-ee - the old 20 was that align byte); continue text = slot 1
      // (m_pnlContinueInfoTextArea__OnDraw @0x1e263c: SetNOLFontColor(1, 0xff747475) @0x1e2706-18).
      { role: 'rate', str: hub.rateText(counts.owned ?? 0, counts.total ?? 0), rect: anchRect('m_pnlComplateRateBG', ROP6_MAINMENU_CONTENT.rateText.rect), size: 28, slot: 1, deviceAlign: 0x14, color: ROP6_MAINMENU_TEXT_COLORS.rate },
      ...(hub.continueText() ? [{ role: 'continue', str: hub.continueText(), rect: anchRect('m_pnlContinueInfoTextArea', ROP6_MAINMENU_CONTENT.contText.rect), size: 28, slot: 1, color: ROP6_MAINMENU_TEXT_COLORS.contMain, shadow: ROP6_MAINMENU_TEXT_COLORS.contShadow }] : []),
      { role: 'point', str: t5.point, rect: anchRect('m_pnlPointArea', ROP6_MAINMENU_CONTENT.pointText.rect), size: 28, slot: 1, deviceAlign: 0x14, color: 0xffffffff, cash: true },
    ],
    badges,
    t5,
    banners: ROP6_MAINMENU_CONTENT.banners.map((b) => ({ idx: b.idx, rect: anchRect(b.name, b.rect), offline: true })),
  };
}

function fillRect(ctx, r, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.trunc(r.x), Math.trunc(r.y), Math.trunc(r.w), Math.trunc(r.h));
}

function blitSoftware(ctx, img, r) {
  if (!img || !img.rgba || !img.w || !img.h) return 0;
  const dw = Math.trunc(r.w);
  const dh = Math.trunc(r.h);
  const dx = Math.trunc(r.x);
  const dy = Math.trunc(r.y);
  const data = ctx.getImageData(dx, dy, dw, dh);
  const px = data.data;
  let n = 0;
  for (let y = 0; y < dh; y += 1) {
    const sy = Math.min(img.h - 1, Math.floor((y * img.h) / dh));
    for (let x = 0; x < dw; x += 1) {
      const sx = Math.min(img.w - 1, Math.floor((x * img.w) / dw));
      const si = (sy * img.w + sx) * 4;
      const a = img.rgba[si + 3];
      if (a === 0) continue;
      const di = (y * dw + x) * 4;
      const ia = a / 255;
      px[di] = Math.round(img.rgba[si] * ia + px[di] * (1 - ia));
      px[di + 1] = Math.round(img.rgba[si + 1] * ia + px[di + 1] * (1 - ia));
      px[di + 2] = Math.round(img.rgba[si + 2] * ia + px[di + 2] * (1 - ia));
      px[di + 3] = 255;
      n += 1;
    }
  }
  ctx.putImageData(data, dx, dy);
  return n;
}

function drawMainMenuImage(ctx, img, r) {
  if (!img) return 0;
  if (typeof ctx.drawImage === 'function') {
    const w = img.w ?? img.width ?? r.w;
    const h = img.h ?? img.height ?? r.h;
    if (w > 0 && h > 0) {
      ctx.drawImage(img, Math.trunc(r.x), Math.trunc(r.y), Math.trunc(r.w), Math.trunc(r.h));
      return Math.trunc(r.w) * Math.trunc(r.h);
    }
  }
  return blitSoftware(ctx, img, r);
}

function paintMainMenuSprite(ctx, images, item, opts = {}) {
  const dataIdx = item.data ?? item.frame ?? 0;
  if (typeof images?.drawSprite === 'function') {
    return images.drawSprite({ set: item.set, data: dataIdx, rect: item.rect, centered: opts.centered === true, role: opts.role || item.key || '' });
  }
  const img = typeof images?.get === 'function' ? (images.get(item.set, dataIdx) ?? images.get(item.set, 0)) : null;
  return img ? drawMainMenuImage(ctx, img, item.rect) : 0;
}

function paintMainMenuButton(ctx, images, b, out) {
  const px = paintMainMenuSprite(ctx, images, b, { role: b.key });
  if (px > 0) {
    out.real += px;
    return;
  }
  fillRect(ctx, b.rect, '#2a2a33');
  fillRect(ctx, { x: b.rect.x, y: b.rect.y, w: Math.min(b.rect.w, 8), h: b.rect.h }, '#4a4a55');
  out.standin += 1;
}

function paintMainMenuDock(ctx, plan, images, out) {
  const chromeList = Array.isArray(plan.chrome) ? plan.chrome : [];
  for (const c of chromeList) {
    if (c.layer === 'bottomBg') out.real += paintMainMenuSprite(ctx, images, c, { role: c.key });
  }
  for (const b of plan.buttons) {
    if (ROP6_MAINMENU_BOTTOM_KEYS.has(b.key) && b.key !== 'pointbuy') paintMainMenuButton(ctx, images, b, out);
  }
  for (const c of chromeList) {
    if (c.layer === 'bottomChrome') out.real += paintMainMenuSprite(ctx, images, c, { role: c.key });
  }
  for (const b of plan.buttons) {
    if (b.key === 'pointbuy') paintMainMenuButton(ctx, images, b, out);
  }
}

function paintMainMenuTextsAndBadges(ctx, plan, out) {
  for (const t of plan.texts) {
    if (typeof ctx.text === 'function') ctx.text(t.str, t.rect, { role: t.role, size: t.size, slot: t.slot, deviceAlign: t.deviceAlign, color: t.color });
    else fillRect(ctx, { x: t.rect.x, y: t.rect.y, w: Math.min(Math.trunc(t.rect.w), 64), h: Math.min(Math.trunc(t.rect.h), 12) }, '#808082');
    out.texts += 1;
  }
  for (const b of plan.badges) {
    const rect = b.rect || resolveMainMenuBadgeRect(null, b.key, b.count);
    if (typeof ctx.text === 'function') ctx.text(String(b.count), rect, { role: `badge-${b.key}` });
    out.badges += 1;
  }
}

/**
 * Paint the hub plan on a 2d context.
 * `images` = `{ drawSprite(spec)->px }` (live sprite painter under setTransform)
 * or `{ get(set, frame) -> {rgba,w,h}|null }` (software raster tests).
 * Returns {bg, real, standin, texts, badges} (pixel/element counts).
 */
export function paintRoP6MainMenu(ctx, plan, images = { get: () => null }) {
  if (!plan || plan.refusal) return { refusal: plan?.refusal ?? 'rop6-mainmenu-paint-no-plan' };
  const W = 1280;
  const H = 768;
  fillRect(ctx, { x: 0, y: 0, w: W, h: H }, '#000000');
  const out = { bg: 0, real: 0, standin: 0, texts: 0, badges: 0 };
  const bgPx = paintMainMenuSprite(ctx, images, { set: plan.bg.set, data: plan.bg.data ?? 0, rect: { x: 0, y: 0, w: W, h: H } }, { centered: true, role: 'bg' });
  if (bgPx > 0) {
    out.bg = bgPx;
  } else {
    fillRect(ctx, { x: 0, y: 0, w: W, h: H }, '#101018');
    out.bg = -1;
  }
  for (const b of plan.buttons) {
    if (!ROP6_MAINMENU_BOTTOM_KEYS.has(b.key)) paintMainMenuButton(ctx, images, b, out);
  }
  paintMainMenuDock(ctx, plan, images, out);
  if (plan.hasSave !== false && plan.contSpr && plan.contSpr.set >= 0) {
    out.real += paintMainMenuSprite(ctx, images, { set: plan.contSpr.set, data: 0, rect: plan.contSpr.rect }, { role: 'contSpr' });
  }
  paintMainMenuTextsAndBadges(ctx, plan, out);
  return out;
}

/** Resolve sprite set id -> its staged image set id when known. */
export function rop6MainMenuImageSetOf(setId) {
  return Object.hasOwn(ROP6_MAINMENU_IMAGE_SETS, setId) ? ROP6_MAINMENU_IMAGE_SETS[setId] : setId;
}

/** Load one hub art image through the real asset loader (resolves sprite set -> imageSetNo). */
export async function loadRoP6MainMenuArt(setId, frame, loadImage) {
  if (!Number.isInteger(setId) || setId < 0) return { refusal: `rop6-mainmenu-art-bad-set:${String(setId)}` };
  if (typeof loadImage !== 'function') return { refusal: 'rop6-mainmenu-art-no-loader' };
  const imageSet = rop6MainMenuImageSetOf(setId);
  try {
    const img = await loadImage(imageSet, frame);
    if (!img || !img.rgba) return { refusal: `rop6-mainmenu-art-empty:${setId}/${frame}` };
    let opaquePx = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaquePx += 1;
    return { set: setId, imageSet, frame, w: img.w, h: img.h, opaquePx, img };
  } catch (err) {
    return { refusal: `rop6-mainmenu-art-missing:${setId}/${frame} (${err?.message ?? err})` };
  }
}
