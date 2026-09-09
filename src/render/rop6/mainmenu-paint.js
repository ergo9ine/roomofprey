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
import { ROP6_MAINMENU_BUTTONS, ROP6_MAINMENU_CONTENT, ROP6_MAINMENU_TEXT_COLORS } from '../../ui/rop6/mainmenu.js';

/** Button keys whose tail set ships staged pixels (measured; see census). */
export const ROP6_MAINMENU_PLACED_SETS = Object.freeze(new Set([232, 248, 564, 565, 566, 567, 568, 569, 570, 571, 572, 573, 676, 718, 722]));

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
        touch: touchA ? { ...touchA } : { ...art.rect },
        rect: rectA ? { ...rectA } : (el ? { ...el.rect } : { ...art.rect }),
        set: b.set,
        frame: b.frames[0],
        frames: [...b.frames],
        placed: ROP6_MAINMENU_PLACED_SETS.has(b.set),
      };
    });
  const charNew = Math.max(0, Math.trunc(counts.charNew ?? 0));
  const collNew = Math.max(0, Math.trunc(counts.collNew ?? 0));
  const postNew = Math.max(0, Math.trunc(counts.postNew ?? 0));
  const badges = [];
  if (visible.has('m_pnlTouch_CharacterBtn') && charNew > 0) badges.push({ key: 'character', count: charNew });
  if (visible.has('m_pnlTouch_CollectionBtn') && collNew > 0) badges.push({ key: 'collection', count: collNew });
  if (postNew > 0) badges.push({ key: 'postbox', count: postNew });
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
  return {
    formId: 25,
    bg: { set: sets.bg, epi: sets.epi, placed: ROP6_MAINMENU_PLACED_SETS.has(sets.bg) },
    contSpr: { set: sets.contSpr, epi: sets.epi, rect: anchRect('m_pnlContinueInfoSprArea', ROP6_MAINMENU_CONTENT.contSpr.rect), placed: ROP6_MAINMENU_PLACED_SETS.has(sets.contSpr) },
    buttons,
    texts: [
      // [p6-TXT] RC2-04: rate = slot 1 (MainMenu::m_pnlComplateRateBG__OnDraw theater @0x1e22a4: SetNOLFontColor(1, ..) @0x1e22b8-cc;
      // DrawString(w, h>>1, w, 0x14) right-aligned @0x1e22da-ee - the old 20 was that align byte); continue text = slot 1
      // (m_pnlContinueInfoTextArea__OnDraw @0x1e263c: SetNOLFontColor(1, 0xff747475) @0x1e2706-18).
      { role: 'rate', str: hub.rateText(counts.owned ?? 0, counts.total ?? 0), rect: anchRect('m_pnlComplateRateBG', ROP6_MAINMENU_CONTENT.rateText.rect), size: 28, slot: 1, deviceAlign: 0x14, color: ROP6_MAINMENU_TEXT_COLORS.rate },
      ...(hub.continueText() ? [{ role: 'continue', str: hub.continueText(), rect: anchRect('m_pnlContinueInfoTextArea', ROP6_MAINMENU_CONTENT.contText.rect), size: 28, slot: 1, color: ROP6_MAINMENU_TEXT_COLORS.contMain, shadow: ROP6_MAINMENU_TEXT_COLORS.contShadow }] : []),
      { role: 'point', str: t5.point, rect: anchRect('m_pnlPointArea', ROP6_MAINMENU_CONTENT.pointText.rect), size: null, color: null, cash: true },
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

function blit(ctx, img, r) {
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
      px[di] = Math.round((img.rgba[si] * ia + px[di] * (1 - ia)));
      px[di + 1] = Math.round((img.rgba[si + 1] * ia + px[di + 1] * (1 - ia)));
      px[di + 2] = Math.round((img.rgba[si + 2] * ia + px[di + 2] * (1 - ia)));
      px[di + 3] = 255;
      n += 1;
    }
  }
  ctx.putImageData(data, dx, dy);
  return n;
}

/**
 * Paint the hub plan on a 2d context.
 * `images` = {get(set, frame) -> {rgba,w,h}|null}.
 * Returns {bg, real, standin, texts, badges} (pixel/element counts).
 */
export function paintRoP6MainMenu(ctx, plan, images = { get: () => null }) {
  if (!plan || plan.refusal) return { refusal: plan?.refusal ?? 'rop6-mainmenu-paint-no-plan' };
  // [p6-VP] VP-F7: the live host calls this under setTransform(sx, sy), so the
  // fullscreen fills must span the DESIGN viewport (1280x768), not the backing
  // store: (0,0,W,H) in backing px under-cleared on scaled profiles (on phone
  // everything outside design (0..780, 0..468) kept previous-frame pixels).
  // Same design-space rule as rop6CiPaint (app.js); blit() stays for the
  // identity-transform fixture path (live images.get is null; the future
  // streaming lane must drawImage, not getImageData, under a transform).
  const W = 1280;
  const H = 768;
  fillRect(ctx, { x: 0, y: 0, w: W, h: H }, '#000000');
  const out = { bg: 0, real: 0, standin: 0, texts: 0, badges: 0 };
  // BG fullscreen (DrawBGSprite @0x191b49).
  const bgImg = images.get(plan.bg.set, 0);
  if (bgImg) {
    out.bg = blit(ctx, bgImg, { x: 0, y: 0, w: W, h: H });
  } else {
    fillRect(ctx, { x: 0, y: 0, w: W, h: H }, '#101018');
    out.bg = -1; // stand-in wash (set unplaced: 247 for epi 0)
  }
  // Buttons: real pixels where the set ships art, hatched stand-in elsewhere.
  for (const b of plan.buttons) {
    const img = images.get(b.set, b.frame);
    if (img) {
      out.real += blit(ctx, img, b.rect);
    } else {
      fillRect(ctx, b.rect, '#2a2a33');
      fillRect(ctx, { x: b.rect.x, y: b.rect.y, w: Math.min(b.rect.w, 8), h: b.rect.h }, '#4a4a55');
      out.standin += 1;
    }
  }
  // Continue sprite panel.
  const csImg = images.get(plan.contSpr.set, 0);
  if (csImg && plan.contSpr.placed) {
    out.real += blit(ctx, csImg, plan.contSpr.rect);
  }
  // Texts (the host renders Hangul through the shipped font; the plan
  // carries strings + proven colors; stubs record them for tests).
  for (const t of plan.texts) {
    if (typeof ctx.text === 'function') ctx.text(t.str, t.rect, { role: t.role, size: t.size, slot: t.slot, deviceAlign: t.deviceAlign, color: t.color }); // [p6-TXT] slot + align
    else fillRect(ctx, { x: t.rect.x, y: t.rect.y, w: Math.min(Math.trunc(t.rect.w), 64), h: Math.min(Math.trunc(t.rect.h), 12) }, '#808082');
    out.texts += 1;
  }
  for (const b of plan.badges) {
    if (typeof ctx.text === 'function') ctx.text(String(b.count), { x: 0, y: 0, w: 40, h: 24 }, { role: `badge-${b.key}` });
    out.badges += 1;
  }
  return out;
}

/** Load one hub art image through the real asset loader. */
export async function loadRoP6MainMenuArt(setId, frame, loadImage) {
  if (!Number.isInteger(setId) || setId < 0) return { refusal: `rop6-mainmenu-art-bad-set:${String(setId)}` };
  if (typeof loadImage !== 'function') return { refusal: 'rop6-mainmenu-art-no-loader' };
  try {
    const img = await loadImage(setId, frame);
    if (!img || !img.rgba) return { refusal: `rop6-mainmenu-art-empty:${setId}/${frame}` };
    let opaquePx = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaquePx += 1;
    return { set: setId, frame, w: img.w, h: img.h, opaquePx, img };
  } catch (err) {
    return { refusal: `rop6-mainmenu-art-missing:${setId}/${frame} (${err?.message ?? err})` };
  }
}
