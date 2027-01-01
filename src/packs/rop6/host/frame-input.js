/**
 * Pack-6 frame + input host: the scene painters, the pointer routers, the fixed
 * guest tick body, the oracle publishers, the rAF presenter and the session
 * teardown. Everything here used to live inside `startRoP6` in
 * `src/packs/rop6/index.js`; the entrypoint now wires this factory with the
 * live `play`/`mode`/`titleHosts` getters and the other host modules.
 */

import { releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { roP6FieldTapResolve, roP6FieldSpriteAreas } from '../render/field.js';
import { roP6SlopTarget, roP6InRect } from '../ui/touch-slop.js';
import { layoutRoP6Text, paintRoP6Text, ROP6_FIELD_TAP_SLOP } from './boot.js';
import { parseRoP6SpriteSet } from '../render/sprite.js';
import { roP6SpriteSlots7 } from '../render/spritestate.js';
import {
  rop6PaintActionQteArt,
  rop6PaintTabQteArt,
  rop6PaintTalkBackdrop,
} from '../render/ui-art-host.js';
import {
  rop6EpisodeEntryHit,
  ROP6_EPISODE_ENTRY_RECTS,
  rop6EpCloseHit,
  rop6MapTitleMaskOps,
  ROP6_EP_LIST_AREA,
} from '../ui/screens.js';
import { paintRoP6Backlog, paintRoP6BacklogScrollbar } from '../render/backlog-paint.js';
import { roP6OnlySkipTap } from '../ui/talk-extras.js';
import { roP6HitChoice } from '../ui/dialogue.js';
import { roP6PrintAlign, roP6PrintAnchor } from '../render/text-painter.js';
import { rop6AdjustFormTree } from '../ui/summary.js';
import { ROP6_FRAME_PERIOD_MS } from '../core/stepper.js';
import {
  rop6HandlePlayModalUp,
  rop6DismissTutorialTap,
  rop6TutorialDatasetValue,
  rop6EpisodeIsTapGesture,
  rop6ResolveEpisodeTapTarget,
  rop6StepMenuTick,
  paintRop6TutorialOverlay,
  paintRop6ScenePortraits,
  paintRop6LiveSceneEffectsPrePortrait,
  paintRop6LiveSceneEffectsPostPortrait,
  paintRop6LiveSceneEff1,
  paintRop6LiveSceneEffectsAfterTalk,
} from '../render/play-overlay.js';
import { rop6FieldReshowStateGate } from './state.js';
import { createRop6TutorialPresenter } from './tutorial.js';
import {
  clearRop6EntryModal,
  hasRop6EntryModal,
  paintRop6EntryModal,
} from './entry-modal.js';
import { warmRop6UpcomingEntryGuide } from './entry-guide.js';
import { createRop6CollectionScrollController } from './collection-scroll.js';

/** [P0-09] Credits-skip hold restore: a held press (2x) always returns to
 *  1x staff speed on release/cancel, even when the finger left the panel. */
function rop6RestoreSkipUi(c) {
  const ov = c?.rop6HostState?.overlays;
  if (!ov?.skipuiHeld) return;
  ov.skipuiHeld = false;
  try { if (c.play && typeof c.play.setStaffWord === 'function') c.play.setStaffWord(5); } catch { /* expected: the restore never throws into a cancel */ }
}

/** [P0-09] Pointer press on the live skipui panel: hold 2x staff speed. */
function rop6SkipUiPress(c, p) {
  const ov = c?.rop6HostState?.overlays;
  if (!ov?.skipui || typeof c.rop6ToDesign !== 'function') return;
  if (!ov.skipui.mount && typeof c.rop6SkipUiEnsure === 'function') c.rop6SkipUiEnsure();
  const mount = c.rop6HostState.overlays.skipui?.mount;
  if (!mount) return;
  const dp = c.rop6ToDesign(p);
  let out = null;
  try { out = roP6OnlySkipTap(mount, dp.x, dp.y, 'press'); } catch { out = null; }
  if (out && out.k === 'skipui-staff') {
    ov.skipuiHeld = true;
    try { if (c.play && typeof c.play.setStaffWord === 'function') c.play.setStaffWord(out.value); } catch { /* expected: a refused staff word keeps the latch for release */ }
  }
}

/** [P0-09] Pointer release on the skipui lane (waitUp fallback when the
 *  overlay router did not consume it): held press or panel hit -> 1x. */
function rop6SkipUiRelease(c, dx, dy) {
  const ov = c?.rop6HostState?.overlays;
  if (!ov?.skipui) return null;
  const mount = ov.skipui.mount;
  let out = null;
  if (mount) {
    try { out = roP6OnlySkipTap(mount, dx, dy, 'release'); } catch { out = null; }
  }
  if (ov.skipuiHeld || (out && out.k === 'skipui-staff')) {
    ov.skipuiHeld = false;
    try { if (c.play && typeof c.play.setStaffWord === 'function') c.play.setStaffWord(5); } catch { /* expected: the restore never throws into a tap */ }
  }
  return out;
}

/** @param {any} c @param {string} tag */
function noteRop6PaintedOverlay(c, tag) {
  if (Array.isArray(c?.rop6PaintedOverlays)) c.rop6PaintedOverlays.push(tag);
}

/** @param {any} c */
function publishRop6PaintedOverlays(c) {
  const painted = Array.isArray(c?.rop6PaintedOverlays) ? [...c.rop6PaintedOverlays] : [];
  const ov = c?.rop6HostState?.overlays;
  if (ov?.popup) painted.push('popup');
  if (ov?.mono?.mono && ov.mono.mono.win !== -1 && ov.mono.mono.text && Array.isArray(ov.mono.mono.slots) && ov.mono.mono.slots.some((s6) => s6 !== -1)) painted.push('mono');
  if (ov?.itempop?.pop && ov.itempop.pop.state !== -1) painted.push('itempop');
  if (ov?.skipui && !painted.includes('skipui')) painted.push('skipui');
  c?.rop6DsSet?.('rop6PaintOverlay', painted.join(','));
}

/** @param {any} c */
function installFrameCore(c) {
  const { canvas, ctx2d, INSPECT } = c;
  const rop6DpSceneView = () => (INSPECT ? { w: c.rop6DpCss.w || canvas.width, h: c.rop6DpCss.h || canvas.height } : { w: 1280, h: 768 });
  const rop6DpSetCss = () => {
    if (ctx2d) ctx2d.setTransform(canvas.width / Math.max(1, c.rop6DpCss.w || canvas.width), 0, 0, canvas.height / Math.max(1, c.rop6DpCss.h || canvas.height), 0, 0);
  };
  const rop6DpSetScene = () => {
    const v = rop6DpSceneView();
    if (ctx2d) ctx2d.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
  };
  const clearFrame = () => {
    if (!ctx2d) return;
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.save();
    ctx2d.globalAlpha = 1;
    ctx2d.globalCompositeOperation = 'source-over';
    ctx2d.fillStyle = 'rgba(0,0,0,1)';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    ctx2d.restore();
  };
  Object.assign(c, { rop6DpSceneView, rop6DpSetCss, rop6DpSetScene, clearFrame });
}

/** @param {any} c */
function installTitleRaster(c) {
  const { canvas, INSPECT, rop6DsSet } = c;
  c.rop6DpTitleRaster = null;
  let rop6TitleArtReleased = false;
  const rop6ReleaseTitleArt = () => {
    if (c.rop6DpTitleRaster) {
      if (c.rop6DpTitleRaster.cv) releaseDrawable(c.rop6DpTitleRaster.cv);
      c.rop6DpTitleRaster = null;
    }
    if (!rop6TitleArtReleased) {
      rop6TitleArtReleased = true;
      try { c.titleHosts?.releaseDrawables?.(); } catch { /* expected: a hostless title never blocks the release */ }
    }
  };
  const rop6DpTitleKey = (list) => {
    let s = `${canvas.width}x${canvas.height}:${INSPECT ? 'i' : 'p'}`;
    for (const call of list.calls) {
      for (const p of call.parts) {
        const fx = p.fx ? `${p.fx.flags},${p.fx.alpha},${p.fx.scaleX},${p.fx.scaleY}` : '';
        s += `|${p.image}@${p.x},${p.y},${p.flip | 0},${fx}`;
      }
    }
    return s;
  };
  void rop6DsSet;
  Object.assign(c, { rop6ReleaseTitleArt, rop6DpTitleKey });
}

/** @param {any} c */
function installTitlePainter(c) {
  const { canvas, ctx2d, rop6DsSet } = c;
  const { clearFrame, rop6DpTitleKey, rop6DpSceneView } = c;
  const paintTitle = () => {
    clearFrame();
    const titleHosts = c.titleHosts;
    if (!titleHosts || !ctx2d) return null;
    // Title loops run on the title form's own age (first paint = age 0),
    // not the global run clock spent loading/booting before landing.
    if (c.vpfOpenedAt && c.vpfOpenedAt.title == null) c.vpfOpenedAt.title = c.tkRun;
    const titleTick = typeof c.rop6VpfTickFor === 'function' ? c.rop6VpfTickFor('title') : c.tkRun;
    const listAll = titleHosts.formHost.drawList(titleTick);
    c.rop6VpfTickNote();
    const list = { formId: listAll.formId, calls: listAll.calls.filter((call) => !call.live), stats: listAll.stats };
    const key = rop6DpTitleKey(list);
    if (!c.rop6DpTitleRaster || c.rop6DpTitleRaster.key !== key) {
      if (c.rop6DpTitleRaster?.cv) releaseDrawable(c.rop6DpTitleRaster.cv);
      const cv = document.createElement('canvas');
      cv.width = canvas.width;
      cv.height = canvas.height;
      const c2 = cv.getContext('2d');
      if (!c2) {
        c.rop6DpTitleRaster = { key, cv: null, pr: null, direct: true };
      } else {
        const v = rop6DpSceneView();
        c2.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
        c.rop6DpTitleRaster = { key, cv, pr: titleHosts.painters.paint(c2, list) };
      }
    }
    // Only the static layer uses the cache. Both paths must still draw the
    // animated vignette, logo and touch prompt on the main canvas every tick.
    const raster = c.rop6DpTitleRaster;
    let pr = raster.pr;
    if (raster.direct) {
      ctx2d.save();
      try {
        c.rop6DpSetScene();
        pr = titleHosts.painters.paint(ctx2d, list);
      } finally {
        ctx2d.restore();
      }
    } else {
      ctx2d.drawImage(raster.cv, 0, 0);
    }
    const liveCalls = listAll.calls.filter((call) => call.live);
    if (liveCalls.length) {
      const v = rop6DpSceneView();
      ctx2d.save();
      ctx2d.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
      try {
        const livePr = titleHosts.painters.paint(ctx2d, { formId: listAll.formId, calls: liveCalls });
        rop6DsSet('rop6PaintLive', `${livePr.painted}/${livePr.pixels}`);
      } catch { /* expected: live loops never break the scene */ } finally {
        ctx2d.restore();
      }
    }
    return pr;
  };
  Object.assign(c, { paintTitle });
}

/** @param {any} c */
function installPlayLayerHelpers(c) {
  const { canvas, ctx2d, boot, fetchBytes6, patchPolicy } = c;
  const rop6LiveFxDeps = () => ({
    ctx2d,
    canvas,
    patchPolicy,
    paintCtx: () => c.rop6PaintCtxOf(ctx2d),
    ensureSpriteSet: c.rop6FaSet,
    getSpriteSet: (setNo) => c.rop6SpriteMap.get(setNo) ?? null,
    ensureImage: (setNo, img) => c.rop6FaImgReq(`${setNo}:${img}`, setNo, img, false),
    getImage: (setNo, img) => c.rop6FaImg.get(`${setNo}:${img}`) ?? null });
  const rop6PaintMapTitleMask = (sv) => {
    const play = c.play;
    const isMap133 = play.fieldState?.()?.fieldNo === 133;
    if (!isMap133 || !(sv.portrait || (Array.isArray(sv.portraits) && sv.portraits.length > 0))) return;
    const mapMaskPlan = rop6MapTitleMaskOps({ x: 300, y: 310, w: 680, h: 120 }, [{ x: 320, y: 40, w: 640, h: 728 }]);
    const msx = canvas.width / 1280;
    const msy = canvas.height / 768;
    ctx2d.save();
    ctx2d.setTransform(msx, 0, 0, msy, 0, 0);
    try {
      for (const m of mapMaskPlan.ops) {
        if (m.op !== 'mask') continue;
        ctx2d.fillStyle = m.fill;
        ctx2d.fillRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h);
      }
    } finally {
      ctx2d.restore();
    }
  };
  const rop6EnsureBaseSet = (baseSet) => {
    if (!Number.isInteger(baseSet) || baseSet < 0 || c.rop6BaseSets.has(baseSet)) return;
    c.rop6BaseSets.set(baseSet, null);
    fetchBytes6(`blobs/sprite.png/1_${baseSet}.bin`).then((b) => {
      const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
      c.rop6BaseSets.set(baseSet, parseRoP6SpriteSet(u8, baseSet));
    }).catch(() => { /* expected: retry next frame */ c.rop6BaseSets.delete(baseSet); });
  };
  const rop6EnsurePortraitImage = (setNo, img) => {
    const k = `${setNo}:${img}`;
    if (c.rop6PortraitImgCache.has(k)) return;
    c.rop6PortraitImgCache.set(k, null);
    boot.assets.loadImage(setNo, img).then((im) => c.rop6PortraitImgCache.set(k, im)).catch(() => { /* expected: retry next frame */ c.rop6PortraitImgCache.delete(k); });
  };
  const rop6PaintScenePortraitLayer = (sv) => {
    const play = c.play;
    if (!play.costumeCatalogForPaint) return;
    const cat = play.costumeCatalogForPaint();
    paintRop6ScenePortraits(sv, {
      paintCtx: () => c.rop6PaintCtxOf(ctx2d),
      catalog: cat,
      tables: boot.tables,
      gameSwitch: boot.gameSwitch,
      dpView: c.rop6DpSceneView(),
      talkPlacement: (id) => (play.talkPlacement ? play.talkPlacement(id) : { slot: 2, motion: 2, flag: 2, y: 0 }),
      talkShakeOffset: (id) => (play.talkShakeOffset ? play.talkShakeOffset(id) : { dx: 0, dy: 0 }),
      ensureBaseSet: rop6EnsureBaseSet,
      ensureImage: rop6EnsurePortraitImage,
      getBaseSet: (baseSet) => c.rop6BaseSets.get(baseSet) ?? null,
      getImage: (setNo, img) => c.rop6PortraitImgCache.get(`${setNo}:${img}`) ?? null,
      dsSet: c.rop6DsSet });
  };
  const rop6PaintTalkLayer = (sv, talkLines, fontOpen) => {
    const play = c.play;
    let drawn = 0;
    const rop6TxtCss = { sx: Math.max(1, c.rop6DpCss.w || canvas.width) / 1280, sy: Math.max(1, c.rop6DpCss.h || canvas.height) / 768 };
    const rop6TalkTyping = typeof play.typingState === 'function' ? play.typingState() : null;
    let rop6TxtTalkDone = false;
    for (const t of talkLines) {
      const panel = c.rop6TxtFormRect(2, '_pnlText');
      if (!panel) { c.rop6DsSet('rop6TxtTalk', 'pending:form2'); rop6TxtTalkDone = true; continue; }
      const flags = roP6PrintAlign(t.alignType | 0);
      const at = roP6PrintAnchor(flags, panel);
      const r = c.rop6TxtDraw('rop6TxtTalk', { bytes: t.bytes, slot: 0, typing: rop6TalkTyping, x: at.x, y: at.y, w: panel.w, align: flags, fill: 0xffffffff, maxLines: t.maxLines || 2, ...rop6TxtCss }, panel);
      if (r) { drawn += r.lines; rop6TxtTalkDone = true; }
    }
    if (!rop6TxtTalkDone) c.rop6DsSet('rop6TxtTalk', '');
    const rop6TxtTag = fontOpen && sv.nameTag && sv.nameTag.text ? c.rop6TxtFormRect(2, '_pnlNameTag') : null;
    if (rop6TxtTag) {
      c.rop6TxtDraw('rop6TxtName', { text: sv.nameTag.text, slot: 0, x: rop6TxtTag.x, y: rop6TxtTag.y + (rop6TxtTag.h >> 1), w: rop6TxtTag.w, align: 0x11, fill: sv.nameTag.color, ...rop6TxtCss }, rop6TxtTag);
    } else c.rop6DsSet('rop6TxtName', sv.nameTag && sv.nameTag.refusal ? `refused:${sv.nameTag.refusal}`.slice(0, 120) : '');
    return drawn;
  };
  Object.assign(c, { rop6LiveFxDeps, rop6PaintMapTitleMask, rop6PaintScenePortraitLayer, rop6PaintTalkLayer });
}

/** @param {any} c */
function installPlayScenePainter(c) {
  const { ctx2d, measure } = c;
  const { clearFrame, rop6LiveFxDeps, rop6PaintMapTitleMask, rop6PaintScenePortraitLayer, rop6PaintTalkLayer } = c;
  const paintPlayScene = () => {
    clearFrame();
    if (!ctx2d) return 0;
    const play = c.play;
    const sv = play.sceneView();
    let drawn = 0;
    c.rop6FaPaintField(sv);
    const rop6TxtTalkLines = [];
    c.rop6DpSetCss();
    const rop6DpFontTextDue = sv.texts.length > 0 || !!(sv.nameTag && sv.nameTag.text);
    const rop6DpFontOpen = rop6DpFontTextDue ? c.rop6DpFontGate() : c.rop6DpFont.st !== 'pending';
    for (const t of (rop6DpFontOpen ? sv.texts : [])) {
      if (t.kind === 'talk' && c.rop6Txt) { rop6TxtTalkLines.push(t); continue; }
      const laid = layoutRoP6Text(t.bytes, t.x, t.y, t.align, t.font, measure, t.maxWidth, t.maxLines, t.opts);
      drawn += paintRoP6Text(ctx2d, laid, t.style);
    }
    c.rop6DpSetScene();
    const liveFxDeps = rop6LiveFxDeps();
    paintRop6LiveSceneEffectsPrePortrait(sv, liveFxDeps);
    rop6PaintMapTitleMask(sv);
    rop6PaintScenePortraitLayer(sv);
    paintRop6LiveSceneEffectsPostPortrait(sv, liveFxDeps);
    if (!c.rop6HostState.ingame.menu) {
      c.rop6DsSet('rop6SaveLoadCorner', play.menuCreateArg ? 'hidden:menu-closed' : 'refused:no-menuCreateArg');
    }
    rop6PaintTalkBackdrop(c.rop6UiArtHost(), {
      hasText: rop6TxtTalkLines.length > 0,
      hasNameTag: !!(rop6DpFontOpen && sv.nameTag && sv.nameTag.text),
      tick: c.tkRun });
    c.rop6DpSetCss();
    drawn += rop6PaintTalkLayer(sv, rop6TxtTalkLines, rop6DpFontOpen);
    c.rop6LastSceneEff1 = sv.eff1;
    c.rop6LastLiveFxDeps = liveFxDeps;
    paintRop6LiveSceneEffectsAfterTalk(sv, { ...liveFxDeps, deferEff1: true });
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    c.rop6FaPaintRing(sv);
    return drawn;
  };
  Object.assign(c, { paintPlayScene });
}

/** @param {any} c */
function installPointerSlop(c) {
  const { canvas, INSPECT } = c;
  const rop6DpSlopScale = () => ({ sx: Math.max(1, c.rop6DpCss.w || canvas.width) / 1280, sy: Math.max(1, c.rop6DpCss.h || canvas.height) / 768 });
  const rop6DpHudHits = () => {
    const st = c.rop6PpHudShow();
    return st && !st.refusal && Array.isArray(st.hits) ? st.hits : [];
  };
  const rop6DpObjectTargets = (fv) => {
    const targets = rop6DpHudHits().map((h) => ({ kind: 'hud', name: h.name || h.role || 'hud', rect: h }));
    for (const o of (Array.isArray(fv.objects) ? fv.objects : [])) {
      if (!o || !o.eventFlag || o.frameDraw || !o.visible) continue;
      let rects = [(o.real && Number.isFinite(o.real.x)) ? o.real : o];
      if (o.kind === 'sprite') {
        let areas = null;
        try { areas = roP6FieldSpriteAreas(o, c.rop6SpriteMap, fv.zoom); } catch { areas = null; /* expected: a sprite without areas cannot grow */ }
        if (!areas || !areas.rects || !areas.rects.length) continue;
        rects = areas.rects;
      }
      for (const r of rects) targets.push({ kind: 'field', uid: o.uid, rect: { x: r.x - fv.cam.x, y: r.y - fv.cam.y, w: r.w, h: r.h } });
    }
    return targets;
  };
  const rop6DpSlopAccept = (fv) => (t, x, y) => {
    if (t.kind === 'hud') return true;
    const q = roP6FieldTapResolve(fv, { x, y }, { armTouchEffect: false, sprites: c.rop6SpriteMap });
    return !!(q && q.resolved && q.resolved.uid === t.uid && q.fires);
  };
  const rop6DpSlopMoved = (dp) => {
    const hudHits = rop6DpHudHits();
    if (hudHits.some((h) => roP6InRect(h, dp.x, dp.y))) return dp;
    const fv = c.play.fieldView();
    if (!fv || !fv.cam) return dp;
    const probe = roP6FieldTapResolve(fv, dp, { armTouchEffect: false, sprites: c.rop6SpriteMap });
    if (probe && probe.resolved) return dp;
    const targets = rop6DpObjectTargets(fv);
    const pick = roP6SlopTarget(dp, targets, rop6DpSlopScale(), { accept: rop6DpSlopAccept(fv) });
    if (!pick) return dp;
    canvas.dataset.rop6Slop = `frontier:${pick.target.kind === 'hud' ? pick.target.name : `uid${pick.target.uid}`}:${pick.dist.toFixed(1)}`;
    return { x: pick.x, y: pick.y };
  };
  const rop6DpFrontierSlop = (dp) => {
    if (INSPECT) return dp;
    try { return rop6DpSlopMoved(dp); } catch { return dp; /* expected: slop is advisory; a broken probe keeps the faithful point */ }
  };
  Object.assign(c, { rop6DpSlopScale, rop6DpFrontierSlop });
}

/** @param {any} c */
function installPointerEpisode(c) {
  const { canvas } = c;
  const rop6HandleEpisodeTailUp = (dp) => {
    const w = c.rop6EpisodeRebuild();
    if (!w) { canvas.dataset.rop6Fire = 'tap:episode:forms-pending'; return; }
    const downDp = c.pointerDown ? c.rop6ToDesign(c.pointerDown) : null;
    const target = rop6ResolveEpisodeTapTarget({
      downDp, upDp: dp,
      entryHitFn: (x, y) => rop6EpisodeEntryHit(x, y, c.rop6EpState.ep.hasContinue),
      closeHitFn: rop6EpCloseHit,
    });
    if (target?.kind === 'entry') {
      const { entry: kind } = target;
      c.rop6UiSoundLinked(27, ROP6_EPISODE_ENTRY_RECTS[kind]?.name ?? null);
      const out = c.rop6PpTapEpisodeEntry(kind);
      canvas.dataset.rop6Fire = `tap:episode:entry:${kind}:${out.started ? 'started' : String(out.refusal ?? 'no')}`;
      return;
    }
    if (target?.kind === 'close') {
      c.rop6HubBack();
      c.rop6EnterMainMenu();
      canvas.dataset.rop6Fire = 'tap:episode:close:hub';
      return;
    }
    if (!rop6EpisodeIsTapGesture(downDp, dp)) { canvas.dataset.rop6Fire = 'tap:episode:drag'; return; }
    const ct = c.rop6CouponPanelTap(dp.x, dp.y);
    if (ct.hit && !ct.pending) { canvas.dataset.rop6Fire = `tap:episode:coupon:${ct.hit}`; return; }
    // Mission and side rows route exclusively through the active list.
    canvas.dataset.rop6Fire = 'tap:episode:none';
  };
  const rop6FieldTapLeg = (ft) => {
    if (ft && !ft.refusal && ft.fired !== null && ft.fired !== undefined) return `field:${ft.fired}`;
    const play = c.play;
    if (play && play.status === 'done') {
      const reshow = rop6FieldReshowStateGate(play.crossState ? play.crossState() : null);
      if (reshow === 5 || reshow === 6) {
        const mf = play.mapFirstScript();
        return (mf && mf.pending) ? `pending-art:${mf.map}` : (mf.refusal ? `refused:${String(mf.refusal).slice(0, 48)}` : `fire:${mf.fired}`);
      }
    }
    return `field:${String((ft && ft.refusal) || (ft && ft.noEvent ? 'noevent' : 'miss')).slice(0, 48)}`;
  };
  Object.assign(c, { rop6HandleEpisodeTailUp, rop6FieldTapLeg });
}

/** @param {any} c */
function installPointerDown(c) {
  const { canvasPoint, guestInputAllowed } = c;
  const legTitle = (p) => {
    if (c.titleHosts) c.titleHosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: p.x, y: p.y });
  };
  const legMainMenu = (p, ev) => {
    c.rop6CollectionScroll?.down(p, ev);
    const screen = c.rop6HostState.hub.screen;
    const ov = c.rop6HostState.overlays;
    // A press over cash help owns this pointer for its release
    // Pending and closing controllers both still count as owners
    if (screen?.kind === 'cashshop' && screen.cashHelp && !ov?.popup) {
      ov?.focusDown?.set(ev?.pointerId ?? 0, { cashHelp: screen.cashHelp });
    }
    if (!screen || screen.kind !== 'theater' || !screen.screen) return;
    if (c.rop6ToolsHost.consoleScreen?.view.showing) return;
    if (c.rop6ToolsHost.couponScreen && c.rop6ToolsHost.couponScreen.kind === 'recommend') return;
    const dp = c.rop6ToDesign(p);
    c.rop6TheaterHost.markDown();
    if (typeof screen.screen.touchDown === 'function') {
      const td = screen.screen.touchDown(dp.x, dp.y);
      if (td?.audio && c.play && c.play.audio) c.rop6TmAudio(td.audio);
    }
  };
  /**
   * Apply the ItemPop and blocking-goal press captures for one play pointer.
   * @param {any} p - canvas point for the press
   * @param {any} ev - pointer event carrying the pointer id
   * @param {Array<any>} w - play waits snapshot taken for this press
   */
  const legPlayPopGoalDown = (p, ev, w) => {
    const ov = c.rop6HostState?.overlays;
    if (!ov || ov.popup) return;
    const pid = ev?.pointerId ?? 0;
    const itemPop = ov.itempop;
    if (itemPop?.pop && typeof c.rop6ItemPopTap === 'function' && typeof c.rop6ToDesign === 'function') {
      const itemPopPoint = c.rop6ToDesign(p);
      const pressOut = c.rop6ItemPopTap(itemPopPoint.x, itemPopPoint.y, 'press');
      itemPop.pressId = pressOut && !pressOut.refusal ? pid : null;
      // Capture this pointer for the live pop even on a miss
      // A release after its removal must not fire behind it
      ov.focusDown?.set(pid, itemPop);
    }
    // A press during the blocking goal banner owns this pointer for its release
    if (w.includes('goal') && !itemPop?.pop) ov.focusDown?.set(pid, 'goal');
  };
  const legPlay = (p, ev) => {
    c.rop6CollectionScroll?.down(p, ev);
    // [P0-09] pointerdown routing for the two live overlay lanes: the
    // skipui panel press holds 2x staff speed, and a mono press reaches
    // the narration lane (its release leg dismisses/reveals).
    rop6SkipUiPress(c, p);
    if (c.rop6HostState?.overlays?.mono && typeof c.rop6NarrTap === 'function' && typeof c.rop6ToDesign === 'function') {
      const mdp = c.rop6ToDesign(p);
      c.rop6NarrTap(mdp.x, mdp.y, 'press');
    }
    const play = c.play;
    const w = play.waits();
    legPlayPopGoalDown(p, ev, w);
    if (!w.includes('choice')) { c.rop6HostState.ingame.choice.capture = null; return; }
    const ch = play.published && play.published.choice ? play.published.choice : null;
    if (!ch || !ch.open) { c.rop6HostState.ingame.choice.capture = null; return; }
    const dp = c.rop6ToDesign(p);
    const rows = c.rop6PpChoiceRows();
    const downIdx = rows ? roP6HitChoice(rows, dp.x, dp.y) : null;
    c.rop6HostState.ingame.choice.capture = { start: ch.start, row: downIdx, pointerId: ev.pointerId ?? 0 };
  };
  const legs = { title: legTitle, mainmenu: legMainMenu, play: legPlay };
  const onPointerDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) return;
    if (!guestInputAllowed()) return;
    const p = canvasPoint(ev);
    c.pointerDown = p;
    const leg = legs[c.mode];
    if (leg) leg(p, ev);
  };
  Object.assign(c, { onPointerDown });
}

/** @param {any} c */
function installPointerUpModes(c) {
  const { canvas, canvasPoint, guestInputAllowed, rop6OverlayTap } = c;
  const rop6TitleUp = (p) => {
    if (!c.titleHosts) return;
    const rel = c.titleHosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: p.x, y: p.y });
    canvas.dataset.rop6Fire = String(rel.status);
    if (rel && rel.status === 'fire' && rel.touchType === 3) {
      c.rop6UiSound('title_menu_screen_tap');
      c.rop6TitleStateCheck();
    }
  };
  const rop6ScreenRateUp = (p) => {
    if (!c.play) return;
    const dp = c.rop6ToDesign(p);
    const t = c.rop6ScreenRateTap(dp.x, dp.y);
    canvas.dataset.rop6Fire = `tap:screenrate:${(t && (t.k || t.refusal)) || 'none'}`;
  };
  const rop6OverlayUpFire = () => {
    canvas.dataset.rop6Fire = `tap:overlay:${canvas.dataset.rop6Popup || canvas.dataset.rop6Mono || canvas.dataset.rop6Banner || canvas.dataset.rop6ItemPop}`;
  };
  const rop6MainMenuModalTap = (dp) => {
    const tools = c.rop6ToolsHost;
    if (tools.consoleScreen && tools.consoleScreen.view.showing) {
      if (tools.couponInputs) tools.couponInputs.cmd.focus();
      canvas.dataset.rop6Fire = 'tap:console:focus';
      return true;
    }
    if (tools.couponScreen && tools.couponScreen.kind === 'recommend') {
      const rt = c.rop6RecommendTap(dp.x, dp.y);
      canvas.dataset.rop6Fire = `tap:recommend:${rt.hit ?? rt.refusal ?? 'none'}`;
      return true;
    }
    return false;
  };
  const rop6MainMenuUp = (p, ev) => {
    if (!c.play) return false;
    const dp = c.rop6ToDesign(p);
    if (typeof c.rop6HostState.overlays.upPointerId !== 'undefined') c.rop6HostState.overlays.upPointerId = ev.pointerId ?? 0;
    if (rop6OverlayTap(dp.x, dp.y)) { c.rop6CollectionScroll?.cancel(); rop6OverlayUpFire(); c.pointerDown = null; return true; }
    if (rop6MainMenuModalTap(dp)) return false;
    if (c.rop6CollectionScroll?.up(ev)) return false;
    const screen = c.rop6HostState.hub.screen;
    if (screen && screen.kind === 'theater') {
      const t = c.rop6TmTap(dp.x, dp.y, undefined, true);
      canvas.dataset.rop6Fire = `tap:hub:${t.button ?? t.hit ?? t.refusal ?? 'none'}`;
      return false;
    }
    const t = c.rop6HubTap(dp.x, dp.y);
    canvas.dataset.rop6Fire = `tap:hub:${t.button ?? t.hit ?? t.refusal ?? 'none'}`;
    return false;
  };
  const rop6EpisodeUp = (p, ev) => {
    if (!c.play) return false;
    const dp = c.rop6ToDesign(p);
    if (typeof c.rop6HostState.overlays.upPointerId !== 'undefined') c.rop6HostState.overlays.upPointerId = ev.pointerId ?? 0;
    if (rop6OverlayTap(dp.x, dp.y)) { rop6OverlayUpFire(); c.pointerDown = null; return true; }
    const tools = c.rop6ToolsHost;
    if (tools.consoleScreen && tools.consoleScreen.view.showing) {
      if (tools.couponInputs) tools.couponInputs.cmd.focus();
      canvas.dataset.rop6Fire = 'tap:console:focus';
      return false;
    }
    if (tools.couponScreen && tools.couponScreen.kind === 'recommend') {
      const rt = c.rop6RecommendTap(dp.x, dp.y);
      canvas.dataset.rop6Fire = `tap:recommend:${rt.hit ?? rt.refusal ?? 'none'}`;
      return false;
    }
    if (c.rop6EpWantsUp(dp)) { canvas.dataset.rop6Fire = c.rop6EpPointerUp(dp); return false; }
    c.rop6HandleEpisodeTailUp(dp);
    return false;
  };
  const onPointerUp = (ev) => {
    if (!c.gate.isCurrent(c.token)) return;
    if (!guestInputAllowed()) { c.pointerDown = null; c.rop6HostState.ingame.choice.capture = null; rop6RestoreSkipUi(c); return; }
    const p = canvasPoint(ev);
    if (c.mode === 'play' && c.rop6ScratchCtrl.isActive()) {
      c.rop6ScratchLift(ev, p);
      return;
    }
    let consumed = false;
    if (c.mode === 'title') rop6TitleUp(p);
    else if (c.mode === 'screenrate') rop6ScreenRateUp(p);
    else if (c.mode === 'mainmenu') consumed = rop6MainMenuUp(p, ev);
    else if (c.mode === 'episode') consumed = rop6EpisodeUp(p, ev);
    else if (c.mode === 'play') consumed = c.rop6PlayUp(p, ev);
    if (consumed) return;
    c.pointerDown = null;
    c.rop6HostState.ingame.choice.capture = null;
  };
  Object.assign(c, { onPointerUp });
}

/** @param {any} c */
function installPlayUpCore(c) {
  const { canvas, rop6ToDesign, rop6QtKinds, rop6QtLiveKind, rop6QtDesign } = c;
  const rop6PlayUpQteClaim = (p, ev) => {
    const qte = c.rop6HostState.ingame.qte;
    if (qte.claim == null) return false;
    if ((ev.pointerId ?? 0) !== qte.claim) return true;
    qte.claim = null;
    qte.point = null;
    const dq = rop6QtDesign(p);
    try { c.play.qteTouch('release', dq.x, dq.y); } catch { /* expected: the lift never breaks the scene */ }
    canvas.dataset.rop6Fire = 'tap:qte:timing:down';
    c.pointerDown = null;
    return true;
  };
  const rop6PlayUpOverlay = (dp, ev) => {
    if (typeof c.rop6HostState.overlays.upPointerId !== 'undefined') c.rop6HostState.overlays.upPointerId = ev.pointerId ?? 0;
    if (!c.rop6OverlayTap(dp.x, dp.y)) return false;
    c.rop6CollectionScroll?.cancel();
    canvas.dataset.rop6Fire = `tap:overlay:${canvas.dataset.rop6Popup || canvas.dataset.rop6Mono || canvas.dataset.rop6Banner || canvas.dataset.rop6ItemPop}`;
    c.pointerDown = null;
    return true;
  };
  const rop6PlayMenuUp = (dp, ev) => {
    if (c.rop6CollectionScroll?.up(ev)) { c.rop6PpTakeTrail(); c.pointerDown = null; return true; }
    const trail = c.rop6PpTakeTrail();
    c.rop6PpMenuTapAt(dp.x, dp.y);
    const menuMode = c.rop6HostState.ingame.menuMode;
    if (trail && trail.length > 1 && menuMode && menuMode.driver === 'MissionMenu') {
      try {
        const a = rop6ToDesign(trail[0]);
        const b = rop6ToDesign(trail[trail.length - 1]);
        if (Math.abs(b.y - a.y) > 24) {
          const r = menuMode.screen.drag(b.y - a.y);
          canvas.dataset.rop6MenuModeTap = `scroll:${r.scroll}`;
        }
      } catch { /* expected: a scroll never breaks the menu */ }
    }
    canvas.dataset.rop6Fire = `tap:menu:${canvas.dataset.rop6MenuRow || canvas.dataset.rop6MenuScreen || ''}`;
    c.pointerDown = null;
    return true;
  };
  const rop6TutorialReleaseClaim = (play) => {
    if (!c.rop6TutorialPresenter?.release(play, play?.tutorialState?.(), c.tkRun)) return false;
    c.pointerDown = null;
    c.rop6PpTakeTrail?.();
    return true;
  };
  const rop6PlayUpModal = (dp, ev) => {
    const play = c.play;
    if (rop6TutorialReleaseClaim(play)) return true;
    if (rop6HandlePlayModalUp({
      play,
      ov: c.rop6HostState.overlays.backlog,
      dp,
      takeTrail: () => c.rop6PpTakeTrail(),
      onVoice: (voice) => c.rop6BacklogVoice(voice),
      onCloseSound: () => c.rop6UiSoundLinked(28, 'm_pnlTouch_CloseBtn'),
      onDataset: (k, v) => { canvas.dataset[k] = v; } })) {
      c.pointerDown = null;
      return true;
    }
    if (c.rop6HostState.ingame.menu) return rop6PlayMenuUp(dp, ev);
    if (c.rop6HostState.ingame.inven) {
      c.rop6PpInvenTapAt(dp.x, dp.y);
      canvas.dataset.rop6Fire = `tap:inven:${canvas.dataset.rop6InvenTap || ''}`;
      c.pointerDown = null;
      return true;
    }
    if (play.status === 'refused' && play.refusal && play.refusal.name === 'rop6-talent-no-form') {
      c.rop6EnterMainMenu();
      canvas.dataset.rop6Fire = 'tap:refused-hub:rop6-talent-no-form';
      c.pointerDown = null;
      return true;
    }
    return false;
  };
  const rop6PlayUpTalent = (dp) => {
    const rop6TlLeg = c.rop6TlTapAt(dp.x, dp.y);
    if (!rop6TlLeg) return false;
    canvas.dataset.rop6TalentTap = rop6TlLeg;
    canvas.dataset.rop6Fire = `tap:talent:${rop6TlLeg}`;
    c.pointerDown = null;
    return true;
  };
  const rop6QteUpLeg = (p) => {
    const rop6PpTrailHere = c.rop6PpTakeTrail();
    let t = { status: 'no-qte' };
    if (rop6QtKinds.has(rop6QtLiveKind())) {
      t = { status: c.rop6HostState.ingame.qte.downFed ? 'down-fed' : 'down-unseen' };
      if (!c.rop6HostState.ingame.qte.downFed) {
        const dq = rop6QtDesign(p);
        canvas.dataset.rop6QteTouch = `up-unseen:${Math.round(dq.x)},${Math.round(dq.y)}`;
      }
    } else {
      void rop6PpTrailHere;
      const lk = rop6QtLiveKind();
      t = { status: lk === 'timing' ? 'down-unseen' : `live:${lk || 'none'}` };
    }
    return `qte:${JSON.stringify(t.verdicts ?? t.status)}`.slice(0, 96);
  };
  Object.assign(c, { rop6PlayUpQteClaim, rop6PlayUpOverlay, rop6PlayUpModal, rop6PlayUpTalent, rop6QteUpLeg });
}

/** @param {any} c */
function installPlayWaitUp(c) {
  const { canvas } = c;
  let textTap = 0;
  /**
   * Run the fallback item pop close unless a queued pop still awaits its form mount.
   * @param {any} play - the play loop facade for the fallback close
   */
  const rop6ItemPopFallbackClose = (play) => {
    const st = c.rop6FetchForm?.(14)?.st;
    const queuedPending = (c.rop6HostState?.overlays?.queue?.itempop?.length ?? 0) > 0
      && (st === 'loading' || st === 'ready');
    if (!queuedPending) play.closePopup();
  };
  const rop6PlayWaitUp = (dp, p, play, ev) => {
    const w = play.waits();
    let leg = 'advance';
    const finish = () => { canvas.dataset.rop6Fire = `tap:${w.join(',') || leg}`; };
    // [P0-09] narration + credits-skip waits route here when the overlay
    // router did not already consume the release (mocked/partial hosts).
    if (w.includes('mono')) {
      if (typeof c.rop6NarrTap === 'function') c.rop6NarrTap(dp.x, dp.y);
      leg = 'mono';
      finish();
      return false;
    }
    if (w.includes('staff')) {
      rop6SkipUiRelease(c, dp.x, dp.y);
      leg = 'staff';
      finish();
      return false;
    }
    if (w.includes('text')) {
      const tk = c.rop6PpTalkTapAt(dp.x, dp.y);
      if (tk === 'tap') {
        const result = c.rop6TapAdvanceText(play);
        canvas.dataset.rop6TextTap = `${++textTap}:${result ?? 'ignored'}`;
      } else leg = `talk:${canvas.dataset.rop6TalkTap || 'cell'}`;
      finish();
      return false;
    }
    if (w.includes('choice')) { c.rop6PpAnswerChoiceAt(dp.x, dp.y); finish(); return false; }
    if (w.includes('itempop')) {
      rop6ItemPopFallbackClose(play);
      finish();
      return false;
    }
    if (w.includes('printpopup')) { play.resolvePrintPopup(); finish(); return false; }
    if (w.includes('qte')) { leg = c.rop6QteUpLeg(p); finish(); return false; }
    if (w.includes('minigame')) { leg = rop6MinigameUpLeg(dp, leg, ev); finish(); return false; }
    if (c.rop6PlayFrontierDue(w, play)) {
      const out = c.rop6PlayFrontierUp(dp, play);
      if (out === null) return true;
      leg = out;
    } else if (play.status === 'done' && play.fieldState().loaded && rop6FieldReshowStateGate(play.crossState ? play.crossState() : null) !== null) {
      const mf = play.mapFirstScript();
      leg = (mf && mf.pending) ? `pending-art:${mf.map}` : (mf.refusal ? `refused:${String(mf.refusal).slice(0, 48)}` : `fire:${mf.fired}`);
    }
    finish();
    return false;
  };
  const rop6MinigameUpLeg = (dp, fallback, ev) => {
    try {
      if (typeof c.rop6MgLiveUp === 'function') {
        const liveLeg = c.rop6MgLiveUp(dp, (ev && ev.pointerId) ?? 0);
        if (liveLeg) {
          c.rop6PpTakeTrail();
          canvas.dataset.rop6MinigameTap = liveLeg;
          return liveLeg;
        }
      }
      const leg = c.rop6MgTapAt(dp.x, dp.y) || fallback;
      canvas.dataset.rop6MinigameTap = leg;
      return leg;
    } catch (err) { return `minigame:refused:${c.refusalOf(err)}`; }
  };
  const rop6PlayUp = (p, ev) => {
    if (c.rop6PlayUpQteClaim(p, ev)) return true;
    const dp = c.rop6ToDesign(p);
    if (c.rop6PlayUpOverlay(dp, ev)) return true;
    if (c.rop6PlayUpModal(dp, ev)) return true;
    if (c.rop6PlayUpTalent(dp)) return true;
    return rop6PlayWaitUp(dp, p, c.play, ev);
  };
  Object.assign(c, { rop6PlayUp, rop6PlayWaitUp });
}

/** @param {any} c */
function installFrontierUp(c) {
  const { canvas, rop6ToDesign, fetchBytes6 } = c;
  const rop6PlayFrontierDue = (w, play) => w.length === 0 && play.fieldState().loaded && (play.status === 'done' || c.rop6HostState.ingame.fieldIdle >= 30);
  const rop6FrontierPan = (play) => {
    const trail = c.rop6PpTakeTrail();
    if (!trail || trail.length <= 1) return false;
    const a = rop6ToDesign(trail[0]);
    const b = rop6ToDesign(trail[trail.length - 1]);
    if (Math.hypot(b.x - a.x, b.y - a.y) <= ROP6_FIELD_TAP_SLOP) return false;
    let cam = null;
    try {
      const pan = play.fieldPan(a.x - b.x, a.y - b.y);
      if (pan && !pan.refusal && pan.cam) cam = pan.cam;
    } catch { cam = null; /* expected: a refused pan keeps the tap */ }
    if (cam) {
      canvas.dataset.rop6Fire = `pan:${cam.x | 0},${cam.y | 0}`;
      canvas.dataset.rop6FieldCam = `${cam.x | 0},${cam.y | 0}`;
    } else {
      canvas.dataset.rop6Fire = 'pan:refused';
    }
    return true;
  };
  const rop6FieldHitRecord = (o, fsp6, fz6, play) => {
    let r = (o.real && Number.isFinite(o.real.x)) ? o.real : o;
    let pend = '';
    if (o.kind === 'sprite') {
      let areas = null;
      const ol = play.fieldLiveObject ? play.fieldLiveObject(o) : o;
      if (fsp6 && ol.visible) {
        try { areas = roP6FieldSpriteAreas(ol, fsp6, fz6); } catch { areas = null; /* expected: a sprite without areas cannot hit */ }
      }
      if (areas && areas.rects && areas.rects.length) r = areas.rects[0];
      else if (!ol.visible) pend = '@hidden';
      else if (Number.isInteger(o.setNo)) pend = `@set${o.setNo}`;
    }
    return `uid${o.uid}${pend}:${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`;
  };
  const rop6PublishFieldHits = (play) => {
    try {
      const fv6 = play.fieldView();
      const fz6 = fv6 && Number.isFinite(fv6.zoom) && fv6.zoom > 0 ? fv6.zoom : 100;
      const fsp6 = (fv6 && fv6.sprites) || null;
      canvas.dataset.rop6FieldHits = ((fv6 && Array.isArray(fv6.objects) ? fv6.objects : [])
        .filter((o) => o && o.eventFlag && !o.frameDraw).map((o) => rop6FieldHitRecord(o, fsp6, fz6, play)).join(';')) || 'none';
    } catch { canvas.dataset.rop6FieldHits = 'none'; /* expected: the probe publish never breaks the tap */ }
  };
  const rop6PublishFieldCam = (play) => {
    try {
      const fvC = play.fieldView();
      if (fvC && fvC.cam) canvas.dataset.rop6FieldCam = `${fvC.cam.x | 0},${fvC.cam.y | 0}`;
    } catch { /* expected: cam publish never breaks the tap */ }
  };
  const rop6PrefetchFieldSprites = (play) => {
    try {
      const fvP = play.fieldView();
      for (const o of (fvP && Array.isArray(fvP.objects) ? fvP.objects : [])) {
        if (!o || o.kind !== 'sprite' || !o.eventFlag || !Number.isInteger(o.setNo)) continue;
        if (c.rop6SpriteMap.has(o.setNo)) continue;
        c.rop6SpriteMap.set(o.setNo, null);
        fetchBytes6(`blobs/sprite.png/1_${o.setNo}.bin`).then((b) => {
          const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
          c.rop6SpriteMap.set(o.setNo, parseRoP6SpriteSet(u8, o.setNo));
        }).catch(() => { /* expected: retry the next frontier tap */ c.rop6SpriteMap.delete(o.setNo); });
      }
    } catch { /* expected: prefetch never breaks the tap */ }
  };
  const rop6PlayFrontierUp = (dp, play) => {
    if (rop6FrontierPan(play)) return null;
    rop6PublishFieldHits(play);
    rop6PublishFieldCam(play);
    rop6PrefetchFieldSprites(play);
    const dpF = c.rop6DpFrontierSlop(dp);
    const hud = c.rop6PpHudTapAt(dpF.x, dpF.y);
    if (hud) return `hud:${String(hud).slice(0, 48)}`;
    return c.rop6FieldTapLeg(play.fieldScreenTap(dpF.x, dpF.y));
  };
  Object.assign(c, { rop6PlayFrontierDue, rop6PlayFrontierUp });
}

/** @param {any} c */
function installPointerMoveCancel(c) {
  const { canvasPoint } = c;
  const onPointerMove = (ev) => {
    if (!c.gate.isCurrent(c.token) || !c.guestInputAllowed()) return;
    if (c.rop6CollectionScroll?.move(ev)) return;
    if (!c.rop6TheaterHost.isDown()) return;
    const screen = c.rop6HostState.hub.screen;
    if (c.mode !== 'mainmenu' || !screen || screen.kind !== 'theater' || !screen.screen) { c.rop6TheaterHost.clearDown(); return; }
    if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
    if (typeof screen.screen.touchMove !== 'function') return;
    const dp = c.rop6ToDesign(canvasPoint(ev));
    const tm = screen.screen.touchMove(dp.x, dp.y);
    if (tm?.audio && c.play && c.play.audio) c.rop6TmAudio(tm.audio);
  };
  const onWheel = (ev) => c.rop6CollectionScroll?.wheel(ev);
  const onPointerCancel = () => {
    c.rop6CollectionScroll?.cancel();
    c.pointerDown = null;
    c.rop6HostState.ingame.choice.capture = null;
    rop6RestoreSkipUi(c);
    c.rop6TheaterHost.clearDown();
  };
  Object.assign(c, { onPointerMove, onPointerCancel, onWheel });
}

/** @param {any} c */
function installTrailBacking(c) {
  const { canvas, ctx2d, surface, boot, window: win, rop6DpMount, rop6DpK } = c;
  const rop6TkKeepFrame = () => {
    let keep = null;
    try {
      keep = document.createElement('canvas');
      keep.width = canvas.width;
      keep.height = canvas.height;
      keep.getContext('2d').drawImage(canvas, 0, 0);
    } catch { keep = null; /* expected: a lost canvas keeps no frame */ }
    return keep;
  };
  const rop6PpSyncBacking = () => {
    if (!c.gate.isCurrent(c.token)) {
      win.removeEventListener('resize', c.rop6PpOnResize);
      win.removeEventListener('orientationchange', c.rop6PpOnResize);
      return false;
    }
    if (c.rop6OptRate.fullview === 0) {
      return c.rop6SyncLetterboxSurface(canvas, surface, boot?.surface, c.rop6DpCss, rop6DpK(), c.rop6ApplyFullView);
    }
    const r = canvas.getBoundingClientRect();
    const w = Math.floor(r.width);
    const h = Math.floor(r.height);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) return false;
    const kNow = rop6DpK();
    if (w === c.rop6DpCss.w && h === c.rop6DpCss.h && canvas.width === Math.ceil(w * kNow) && canvas.height === Math.ceil(h * kNow)) return false;
    const keep = rop6TkKeepFrame();
    const keepW = canvas.width;
    const keepH = canvas.height;
    rop6DpMount(w, h);
    try { if (keep && (canvas.width !== keepW || canvas.height !== keepH)) ctx2d.drawImage(keep, 0, 0, canvas.width, canvas.height); } catch { /* expected: the next tick repaints */ }
    try { surface.width = w; surface.height = h; } catch { /* expected: a frozen surface shape keeps its size */ }
    try { if (boot && boot.surface) { boot.surface.width = w; boot.surface.height = h; } } catch { /* expected: a hostless boot keeps its surface */ }
    canvas.dataset.rop6Surface = `${w}x${h}`;
    return true;
  };
  const rop6PpOnResize = () => { rop6PpSyncBacking(); };
  Object.assign(c, { rop6PpSyncBacking, rop6PpOnResize });
}

/** @param {any} c */
function installTrailFingers(c) {
  const { canvas, canvasPoint, guestInputAllowed } = c;
  const listArea = ROP6_EP_LIST_AREA;
  c.rop6PpTrail = null;
  const rop6PpDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) {
      canvas.removeEventListener('pointerdown', rop6PpDown);
      canvas.removeEventListener('pointermove', rop6PpMove);
      canvas.removeEventListener('pointercancel', rop6PpCancel);
      canvas.removeEventListener('pointerup', rop6PpUpClear);
      return;
    }
    if (!guestInputAllowed()) { c.rop6PpTrail = null; c.rop6HostState.ingame.qte.downFed = false; return; }
    c.rop6PpTrail = c.mode === 'play' && c.play ? [canvasPoint(ev)] : null;
    if (c.rop6PpTrail) c.rop6MgScratchDown(c.rop6ToDesign(c.rop6PpTrail[0]), ev.pointerId);
    if (c.rop6PpTrail && !c.rop6ScratchCtrl.isActive() && typeof c.rop6MgLiveDown === 'function') {
      c.rop6MgLiveDown(c.rop6ToDesign(c.rop6PpTrail[0]), ev.pointerId ?? 0);
    }
    c.rop6HostState.ingame.qte.downFed = false;
    if (!c.rop6PpTrail || !c.rop6QtKinds.has(c.rop6QtLiveKind())) return;
    // Tab dispatch precedes the shared pointer tracker on pointerdown.
    const qte = c.rop6HostState.ingame.qte;
    if (qte.finger != null || qte.claim != null) return;
    try {
      if (c.play.waits().includes('qte')) {
        const dq = c.rop6QtDesign(c.rop6PpTrail[0]);
        c.play.qteTouch('press', dq.x, dq.y);
        c.rop6HostState.ingame.qte.downFed = true;
        canvas.dataset.rop6QteTouch = `down:${Math.round(dq.x)},${Math.round(dq.y)}`;
      }
    } catch { c.rop6HostState.ingame.qte.downFed = false; /* expected: a refused press is not fed */ }
  };
  const rop6PpMove = (ev) => {
    if (!c.gate.isCurrent(c.token) || !c.rop6PpTrail || !c.guestInputAllowed()) return;
    if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
    if (c.rop6ScratchCtrl.isActive()) {
      c.rop6MgScratchMove(c.rop6ToDesign(canvasPoint(ev)), ev.pointerId);
      return;
    }
    if (typeof c.rop6MgLiveMove === 'function' && c.rop6MgLiveMove(c.rop6ToDesign(canvasPoint(ev)), ev.pointerId ?? 0)) return;
    if (c.rop6PpTrail.length < 128) c.rop6PpTrail.push(canvasPoint(ev));
  };
  const rop6PpCancel = (ev) => {
    c.rop6ScratchCtrl.cancel((ev && ev.pointerId) ?? 0);
    if (typeof c.rop6MgLiveCancel === 'function') c.rop6MgLiveCancel((ev && ev.pointerId) ?? 0);
    c.rop6PpTrail = null; c.rop6HostState.ingame.qte.downFed = false; c.rop6HostState.ingame.choice.capture = null;
  };
  const rop6PpUpClear = () => { c.rop6PpTrail = null; };
  const rop6PpTakeTrail = () => {
    const t = c.rop6PpTrail;
    c.rop6PpTrail = null;
    return t;
  };
  const rop6ScratchLift = (ev, p) => {
    const finger = c.rop6ScratchCtrl.getPointer();
    if (finger.id !== ev.pointerId) return;
    rop6PpTakeTrail();
    const leg = c.rop6MgTapScratch(finger.mount, finger.down, c.rop6ToDesign(p));
    canvas.dataset.rop6MinigameTap = leg;
    canvas.dataset.rop6Fire = `tap:${leg}`;
    c.pointerDown = null;
  };
  const rop6EpDown = (ev) => {
    if (!c.gate.isCurrent(c.token)) {
      canvas.removeEventListener('pointerdown', rop6EpDown);
      canvas.removeEventListener('pointermove', rop6EpMove);
      canvas.removeEventListener('pointercancel', rop6EpCancel);
      return;
    }
    c.rop6EpState.ep.gesture = null;
    if (!c.guestInputAllowed()) return;
    if (c.mode !== 'episode' || !c.play || !c.rop6EpListLive()) return;
    const tools = c.rop6ToolsHost;
    if ((tools.consoleScreen && tools.consoleScreen.view.showing) || (tools.couponScreen && tools.couponScreen.kind === 'recommend')) return;
    const dp = c.rop6ToDesign(canvasPoint(ev));
    if (!(dp.x >= listArea.x && dp.x < listArea.x + listArea.w && dp.y >= listArea.y && dp.y < listArea.y + listArea.h)) return;
    const w = c.rop6EpisodeRebuild();
    if (!w || !w.episode) return;
    const rows = c.rop6EpRowsOf(w);
    if (!rows.length) return;
    const r = c.rop6EpState.list.down(dp, rows, c.rop6EpListLive());
    c.rop6EpState.ep.gesture = { kind: r.kind, down: { x: dp.x, y: dp.y, t: c.rop6EpNow() } };
    c.rop6EpPublishScroll();
  };
  const rop6EpMove = (ev) => {
    if (!c.gate.isCurrent(c.token) || !c.rop6EpState.ep.gesture || c.mode !== 'episode') return;
    if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
    const r = c.rop6EpState.list.move(c.rop6ToDesign(canvasPoint(ev)), c.rop6EpListLive());
    if (r.kind === 'container') c.rop6EpPublishScroll();
  };
  const rop6EpCancel = () => {
    if (!c.rop6EpState.ep.gesture) return;
    c.rop6EpState.list.cancel();
    c.rop6EpState.ep.gesture = null;
    c.rop6EpPublishScroll();
  };
  Object.assign(c, { rop6PpDown, rop6PpMove, rop6PpCancel, rop6PpUpClear, rop6PpTakeTrail, rop6ScratchLift, rop6EpDown, rop6EpMove, rop6EpCancel });
}

/** @param {any} c */
function installGuestFault(c) {
  const rop6GuestFault = (err, where) => {
    c.rop6Rb.frameFault(err, where);
    c.latchGuestStop('frame-fault');
    if (c.rop6DcTransfer.fatal) return;
    try {
      c.rop6DcTransfer.reportFatal({ stack: String((err && err.stack) || err || where) });
      if (c.ctx2d) c.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      c.rop6DcPaintInto();
      c.rop6DcPublish();
    } catch { /* expected: the fatal paint never throws */ }
  };
  Object.assign(c, { rop6GuestFault });
}

/** @param {any} c */
function installGestureCancel(c) {
  const { canvas } = c;
  const rop6GestureCancel = () => {
    const state = c.rop6HostState;
    const fid = state.ingame.qte.finger;
    const claimed = state.ingame.qte.claim;
    const point = state.ingame.qte.point;
    const hadFinger = fid !== null || claimed !== null;
    state.ingame.qte.finger = null;
    state.ingame.qte.point = null;
    state.ingame.qte.claim = null;
    c.rop6PpTrail = null;
    state.ingame.qte.downFed = false;
    c.pointerDown = null;
    state.ingame.choice.capture = null;
    c.rop6CollectionScroll?.cancel();
    rop6RestoreSkipUi(c);
    state.ingame.talent.down = null;
    if (typeof state.overlays.focusDown !== 'undefined') state.overlays.focusDown.clear();
    if (typeof state.overlays.upPointerId !== 'undefined') state.overlays.upPointerId = null;
    if (c.rop6ScratchCtrl.isActive()) c.rop6ScratchCtrl.clear();
    try { c.rop6EpState.ep.gesture = null; } catch { /* expected: the episode finger is optional */ }
    if (hadFinger && point && c.play && !c.rop6GuestStopped()) {
      try { c.play.qteTouch('release', point.x, point.y); } catch { /* expected: a cancel never breaks the scene */ }
    }
    for (const id of new Set([fid, claimed])) {
      if (id === null) continue;
      try { canvas.releasePointerCapture(id); } catch { /* expected: capture is best-effort */ }
    }
  };
  Object.assign(c, { rop6GestureCancel });
}

/** @param {any} c */
function installSessionTeardown(c) {
  const { canvas } = c;
  c.rop6Disposed = false;
  const rop6StopSessionAudio = () => {
    try {
      const box = typeof document !== 'undefined' ? document.getElementById('rop6-audio') : null;
      if (box && typeof box.querySelectorAll === 'function') {
        for (const el of box.querySelectorAll('audio')) { try { el.pause(); } catch { /* expected: one dead element never blocks teardown */ } }
      }
    } catch { /* expected: a hostless teardown has no audio box */ }
  };
  const rop6DisposeStreams = () => {
    try { c.dpLoadingStop(); } catch { /* expected: the loading indicator may already be stopped */ }
    try { c.sessionAbort?.abort(); } catch { /* expected: the abort controller may already be aborted */ }
    try { c.rop6AudioHost?.hide?.(); } catch { /* expected: the audio host may already be torn down */ }
    try { c.audioDetach(); } catch { /* expected: the gesture listeners may already be gone */ }
    try { c.getRbLife()?.detach?.(); } catch { /* expected: the lifecycle may already be detached */ }
    try { c.getStorageNotice()?.stop?.(); } catch { /* expected: the notice may already be stopped */ }
    try { c.getPh2Profile()?.fetchRange?.dispose?.(); } catch { /* expected: the range gate may already be disposed */ }
    try { c.rop6AudioHost?.dispose?.(); } catch { /* expected: the audio host may already be disposed */ }
  };
  const rop6DisposeSessionOwners = () => {
    c.rop6ReleaseTitleArt();
    try { c.titleHosts?.dispose?.(); } catch { /* expected: the title may already be disposed */ }
    try { c.play?.dispose?.(); } catch { /* expected: the loop may already be disposed */ }
    try { c.boot?.dispose?.(); } catch { /* expected: the boot may already be disposed */ }
    try { c.getPh2Profile()?.store?.clear?.(); } catch { /* expected: the container store may already be cleared */ }
    c.assetsHost.clearIdCaches();
    c.assetsHost.clearUiCaches();
    c.rop6MgMounts.clear();
    c.rop6TqArt.images.clear();
  };
  const rop6SessionDispose = () => {
    if (c.rop6Disposed) return;
    c.rop6Disposed = true;
    clearRop6EntryModal(c.rop6HostState, canvas);
    rop6StopSessionAudio();
    c.releasePatchPolicy();
    c.onDisposed();
    if (c.raf) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.raf);
      c.raf = 0;
    }
    c.rop6ToolsHost.cleanupDom();
    c.rop6TheaterHost.cleanupInput();
    rop6DisposeStreams();
    rop6DisposeSessionOwners();
  };
  const rop6ExitToSelector = () => {
    canvas.dataset.rop6Exit = '1';
    rop6SessionDispose();
    c.navigateToSelector();
  };
  Object.assign(c, { rop6SessionDispose, rop6ExitToSelector });
}

/** @param {any} c */
function installBacklogPaint(c) {
  const { canvas, ctx2d } = c;
  // [P1-11] the chrome/voice art passes live inside `paintBacklogOverlay`
  // below so their Z-order (chrome under content, voices over) is one read.
  const rop6BacklogBctx = () => {
    const sxb = canvas.width / 1280;
    const syb = canvas.height / 768;
    return {
      setFill: (name) => { ctx2d.fillStyle = name === 'rule' ? '#8a93a6' : name === 'voice' ? '#7fd4a8' : '#454b58'; },
      fillRect: (x, y, w, h) => { ctx2d.fillRect(x * sxb, y * syb, Math.max(1, w * sxb), Math.max(1, h * syb)); },
      text: (str, x, y, w, h, ...rest) => {
        const [style, dev] = rest;
        if (c.rop6Txt && dev) {
          c.rop6TxtDraw(null, { text: str, slot: dev.slot, x, y: y + ((60 - 45) >> 1), w, align: dev.align, fill: dev.color }, null);
          return;
        }
        ctx2d.fillStyle = style === 'speaker' ? '#cfe3ff' : '#f2f4f8';
        ctx2d.font = `${Math.max(8, Math.round(34 * syb))}px sans-serif`;
        ctx2d.fillText(String(str).slice(0, 160), x * sxb, (y + 34) * syb);
      },
      drawImage: () => {} };
  };
  const rop6BacklogArt = () => {
    try {
      const f29 = c.rop6FetchForm(28);
      const setRec = c.rop6VpfSpriteEnsure(326);
      const imgSet = setRec.parsed ? setRec.parsed.header.imageSetNo : -1;
      const imRec = Number.isInteger(imgSet) && imgSet >= 0 ? c.rop6VpfImageEnsure(imgSet, 5) : null;
      if (f29 && f29.st === 'ready' && f29.form && setRec.st === 'ready' && imRec && imRec.st === 'ready') {
        return { f29, adj: rop6AdjustFormTree(f29.form, f29.bytes) };
      }
    } catch { return null; /* expected: unready template art paints fills only */ }
    return null;
  };
  const paintBacklogOverlay = () => {
    if (!c.rop6HostState.overlays.backlog.plan) return;
    ctx2d.fillStyle = 'rgba(0,0,0,0.80)';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    const backlogArt = rop6BacklogArt();
    let btick = 0;
    // Backlog art rests at state 1 on the backlog age: settle the appear ->
    // steady clock (same lane the trace painter settles).
    const blitBacklog = (/** @type {any} */ slots, /** @type {{x:number,y:number}} */ origin) => {
      (c.rop6VpfSettledBlit ?? c.rop6VpfSteadyBlit)(slots, 1, origin, btick);
    };
    // [P1-11] Form-29 chrome FIRST (`[464, 112]`: the red `지난글` spine +
    // close bar): the log content paints over it, so the spine/overlay
    // chrome can never cover the rows.
    if (backlogArt) {
      btick = c.rop6VpfTickFor('backlog');
      c.rop6VpfTickNote();
      const sxa = canvas.width / 1280;
      const sya = canvas.height / 768;
      ctx2d.save();
      ctx2d.setTransform(sxa, 0, 0, sya, 0, 0);
      try {
        for (const off of [464, 112]) {
          const o = backlogArt.adj.get(off);
          if (!o) continue;
          let slots = null;
          try { slots = roP6SpriteSlots7(backlogArt.f29.bytes, off); } catch { slots = null; /* expected: missing slots skip the blit */ }
          blitBacklog(slots, { x: o.x, y: o.y });
        }
      } catch { /* expected: art lags a frame; the content still paints */ } finally {
        ctx2d.restore();
      }
    }
    try {
      paintRoP6Backlog(rop6BacklogBctx(), c.rop6HostState.overlays.backlog.plan, { voice: () => (backlogArt ? {} : null) });
    } catch {
      canvas.dataset.rop6Backlog = 'paint-refused';
      c.rop6HostState.overlays.backlog.screen = null;
      c.rop6HostState.overlays.backlog.plan = null;
    }
    // [P1-11] voice icons over the content at the sprite rect (the 72px
    // art rect `voiceSpriteRect`, falling back to the touch `voiceRect`).
    const livePlan = c.rop6HostState.overlays.backlog.plan;
    if (backlogArt && livePlan) {
      const sxv = canvas.width / 1280;
      const syv = canvas.height / 768;
      ctx2d.save();
      ctx2d.setTransform(sxv, 0, 0, syv, 0, 0);
      try {
        let voiceSlots = null;
        try { voiceSlots = roP6SpriteSlots7(backlogArt.f29.bytes, 580); } catch { voiceSlots = null; /* expected: missing voice slots skip the blit */ }
        for (const r of livePlan.rows || []) {
          const voiceRect = r.voiceSpriteRect ?? r.voiceRect;
          if (!voiceRect) continue;
          blitBacklog(voiceSlots, { x: voiceRect.x, y: voiceRect.y });
        }
      } catch { /* expected: art lags a frame; the content already painted */ } finally {
        ctx2d.restore();
      }
    }
    // [P1-11] the scrollbar thumb is part of the overlay paint, not an
    // opt-in extra: draw it whenever the screen is live.
    const liveScreen = c.rop6HostState.overlays.backlog.screen;
    if (liveScreen) {
      try { paintRoP6BacklogScrollbar(rop6BacklogBctx(), liveScreen); } catch { /* expected: scrollbar art never breaks the log */ }
    }
  };
  Object.assign(c, { paintBacklogOverlay });
}

/** @param {any} c */
function installQtePainters(c) {
  const { canvas, ctx2d } = c;
  const paintTabQtePlan = (plan) => { rop6PaintTabQteArt(c.rop6UiArtHost(), plan, c.tkRun); };
  const paintActionQtePlan = (plan, qteState = null) => { rop6PaintActionQteArt(c.rop6UiArtHost(), plan, c.tkRun, qteState); };
  const rop6VerdictHint = (vv6p) => {
    if (vv6p.qte) return ({ slide: 'trace the dots in order', tab: 'tap the ring!', tabRush: 'tap every ring!', rush: 'tap fast!', release: 'press and hold', timing: 'tap in the window' })[vv6p.qte.kind] || vv6p.qte.kind;
    if (vv6p.talent) return 'answer yes / no';
    if (vv6p.minigame) return vv6p.minigame.game;
    return '';
  };
  const paintVerdictDimAndQte = () => {
    try {
      const vv6p = c.play.verdictState();
      const live = vv6p.qte || (vv6p.talent && !(c.play.talentView && c.play.talentView())) || vv6p.minigame;
      if (!live || (vv6p.qte && vv6p.qte.verdict !== 0)) return;
      noteRop6PaintedOverlay(c, 'verdict');
      ctx2d.fillStyle = 'rgba(0,0,0,0.80)';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      if (c.debugHud) {
        const hint = rop6VerdictHint(vv6p);
        if (hint) c.rop6PpText(hint, 640, 700, 34, '#ffd479');
      }
      if (!vv6p.qte || !Array.isArray(vv6p.qte.plan)) return;
      if (vv6p.qte.kind === 'tab' || vv6p.qte.kind === 'tabRush') paintTabQtePlan(vv6p.qte.plan);
      if (vv6p.qte.kind === 'rush' || vv6p.qte.kind === 'release' || vv6p.qte.kind === 'slide') paintActionQtePlan(vv6p.qte.plan, vv6p.qte.state);
    } catch { /* expected: verdict paint never breaks the scene */ }
  };
  Object.assign(c, { paintTabQtePlan, paintActionQtePlan, paintVerdictDimAndQte });
}

/** @param {any} c */
function installChallengeToast(c) {
  const { canvas, ctx2d, rop6ChallengeTitle } = c;
  const rop6ChallengeProgress = (last) => {
    if (!c.play.collectionSw) return '';
    try {
      const feeds = c.play.collectionSw();
      const cnt = feeds.getCounter(last.id);
      const tiers = feeds.tiers(last.id);
      const next = Array.isArray(tiers) ? tiers.find((t) => t > cnt) ?? tiers[tiers.length - 1] : null;
      return next === null || next === undefined ? `${cnt}` : `${cnt}/${next}`;
    } catch { return ''; /* expected: a missing counter paints the toast without progress */ }
  };
  const rop6ChallengeToastPaint = () => {
    const toast = c.rop6MgState.toast;
    if (!toast || c.play.frame > toast.until || !ctx2d) return;
    noteRop6PaintedOverlay(c, 'toast');
    const sxc = canvas.width / 1280;
    const syc = canvas.height / 768;
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(20,24,32,0.85)';
    const tw = Math.min(canvas.width - 40 * sxc, 560 * sxc);
    const th = 44 * syc;
    const tx = (canvas.width - tw) / 2;
    const ty = 12 * syc;
    ctx2d.fillRect(tx, ty, tw, th);
    ctx2d.fillStyle = '#ffd479';
    ctx2d.font = `${Math.max(10, Math.round(22 * syc))}px sans-serif`;
    ctx2d.textAlign = 'center';
    ctx2d.fillText(toast.text.slice(0, 80), canvas.width / 2, ty + 29 * syc);
    ctx2d.restore();
  };
  const tickChallengeToast = () => {
    try {
      const cq = c.play.challengeQueue ? c.play.challengeQueue() : null;
      if (cq && cq.pops && cq.pops.length) {
        const last = cq.pops[cq.pops.length - 1];
        const prog = rop6ChallengeProgress(last);
        c.rop6MgState.toast = { id: last.id, text: `도전 과제 ${rop6ChallengeTitle(last.id) || last.id}${prog ? ` (${prog})` : ''}`, until: c.play.frame + 150 };
        c.rop6DsSet('rop6ChallengePop', JSON.stringify(cq.pops.map((p) => p.id)));
      }
      if (cq && cq.posts && cq.posts.length) c.rop6DsSet('rop6ChallengePost', cq.posts.map((p) => `${p.id}:${p.posted === false ? 'offline' : 'sent'}`).join(','));
      if (c.rop6MgState.toast && c.play.frame <= c.rop6MgState.toast.until) rop6ChallengeToastPaint();
      else if (!c.rop6MgState.toast || c.play.frame > c.rop6MgState.toast.until) c.rop6DsSet('rop6ChallengePop', '');
    } catch { /* expected: the toast never breaks the scene */ }
  };
  Object.assign(c, { tickChallengeToast });
}

/** @param {any} c */
function installQtePublishers(c) {
  const { canvas } = c;
  const publishQteLive = (vv6) => {
    try {
      const qs6 = vv6.qte && vv6.qte.state ? vv6.qte.state : null;
      const qp6 = vv6.qte && Array.isArray(vv6.qte.plan) ? vv6.qte.plan.find((o) => o && o.op === 'sprite') : null;
      c.rop6DsSet('rop6QteLive', qs6
        ? `${vv6.qte.kind}:ph${qs6.phase}:bar${qs6.bar}:r${qs6.rate ?? 'null'}:pos${qs6.pos ?? '-'}:inw${qs6.inWindow ? 1 : 0}:win${qs6.window ? 1 : 0}:frm${qs6.frames}:tap${qs6.taps}:h${qs6.holding ? 1 : 0}:nd${qs6.nodesDone ?? '-'}:cx${qp6 ? qp6.x : '-'}:cy${qp6 ? qp6.y : '-'}` : '');
    } catch { c.rop6DsSet('rop6QteLive', ''); }
    try {
      if (vv6.qte && canvas.dataset.rop6QteLive) {
        c.rop6DsSet('rop6QteLive', canvas.dataset.rop6QteLive.replace(/:cx(-?[0-9]+):cy(-?[0-9]+)$/, (m, cxd, cyd) => `:cx${Math.round((Number(cxd) * canvas.width) / c.design.w)}:cy${Math.round((Number(cyd) * canvas.height) / c.design.h)}`));
      }
    } catch { /* expected: the legacy key never breaks the frame */ }
  };
  const publishQteNodes = (vv6) => {
    try {
      const qn6 = vv6.qte && (vv6.qte.kind === 'tab' || vv6.qte.kind === 'tabRush') && Array.isArray(vv6.qte.plan)
        ? vv6.qte.plan.filter((o) => o && o.op === 'sprite' && o.set === 29) : [];
      c.rop6DsSet('rop6QteNodes', qn6.map((o) => `${o.tag}:${o.x},${o.y},${o.radius},${o.state},${o.left ?? '-'}`).join(';'));
    } catch { c.rop6DsSet('rop6QteNodes', ''); }
  };
  const publishQteLiveAndNodes = (vv6) => {
    publishQteLive(vv6);
    publishQteNodes(vv6);
  };
  const publishQteFillAndSlide = (vv6) => {
    try {
      const q6x = vv6.qte;
      const st6x = q6x && q6x.state ? q6x.state : null;
      const fillOp = q6x && (q6x.kind === 'rush' || q6x.kind === 'release') && Array.isArray(q6x.plan) ? q6x.plan.find((o) => o && o.op === 'sprite') : null;
      c.rop6DsSet('rop6QteFill', fillOp && st6x
        ? `${q6x.kind}:${st6x.elName}:bar${st6x.bar}:left${st6x.left ?? '-'}/${st6x.budget}:c${fillOp.x},${fillOp.y},${fillOp.radius ?? '-'}:held${st6x.held}:frz${st6x.frozen}` : '');
      if (q6x && q6x.kind === 'slide' && st6x && Array.isArray(q6x.plan)) {
        const nodes6x = q6x.plan.filter((o) => o && o.op === 'slideNode');
        const g6x = q6x.plan.find((o) => o && o.op === 'slideGuide');
        const tm6x = st6x.timer || {};
        c.rop6DsSet('rop6QteSlide', `i${st6x.nodesDone}/${(st6x.nodes || []).length}:sub${st6x.sub}:${st6x.elName}:t${tm6x.state}.${tm6x.cut}/${st6x.budget}:g${g6x ? `${g6x.x},${g6x.y}` : '-'}|`
          + nodes6x.sort((a, b) => (a.order < 0) - (b.order < 0) || a.order - b.order).map((o) => `${o.x},${o.y},${Math.round(o.radius)},${o.role}`).join(';'));
      } else c.rop6DsSet('rop6QteSlide', '');
    } catch { c.rop6DsSet('rop6QteFill', ''); c.rop6DsSet('rop6QteSlide', ''); }
  };
  Object.assign(c, { publishQteLiveAndNodes, publishQteFillAndSlide });
}

/** @param {any} c */
function installPlayRecordPublishers(c) {
  const { canvas } = c;
  const publishPlayTalkRecord = () => {
    try {
      const w66 = c.play.waits();
      const tt6 = canvas.dataset.rop6TalkTap || '';
      if (!w66.includes('text')) { if (tt6) c.rop6DsSet('rop6TalkTap', ''); }
      else if (tt6.indexOf('skip:') === 0) c.rop6DsSet('rop6TalkTap', `skip:${c.play.published && c.play.published.skip ? 'on' : 'off'}`);
      else if (tt6.indexOf('auto:') === 0) c.rop6DsSet('rop6TalkTap', `auto:${c.play.published && c.play.published.auto ? 'on' : 'off'}`);
    } catch { /* expected: the talk record never breaks the frame */ }
  };
  const publishPlayChoiceRows = () => {
    try {
      const w67 = c.play.waits();
      if (!w67.includes('choice')) { c.rop6DsSet('rop6ChoiceHits', ''); c.rop6DsSet('rop6ChoiceSel', ''); return; }
      const rows67 = c.rop6PpChoiceRows();
      c.rop6DsSet('rop6ChoiceHits', rows67 ? rows67.map((row) => `row${row.index}:${row.rect.x},${row.rect.y},${row.rect.w},${row.rect.h}`).join(';') : 'none');
      const ch67 = c.play.published && c.play.published.choice ? c.play.published.choice : null;
      const cc67 = typeof c.play.choiceClose === 'function' ? c.play.choiceClose() : null;
      c.rop6DsSet('rop6ChoiceSel', ch67 ? `${ch67.highlighted}:${ch67.confirmLocked ? 'locked' : 'open'}:${cc67 ? c.play.frame - cc67.verbFrame : '-'}` : '');
    } catch { canvas.dataset.rop6ChoiceHits = 'none'; }
  };
  const publishPlayTalkAndChoiceDatasets = () => {
    publishPlayTalkRecord();
    publishPlayChoiceRows();
  };
  Object.assign(c, { publishPlayTalkAndChoiceDatasets });
}

/** @param {any} c */
function installFieldAudioPublishers(c) {
  const { canvas } = c;
  const publishPlaySaveAndSound = (play) => {
    if (play.lastSave && play.lastSave.saved) c.rop6DsSet('rop6Save', `saved:${play.lastSave.block}`);
    if (!c.titleHosts) return;
    const ps6 = c.titleHosts.audio.soundStatsSinceMark();
    if (ps6.count && ps6.count !== c.rop6HostState.play.soundLastCount) {
      c.rop6HostState.play.soundLastCount = ps6.count;
      c.rop6DsSet('rop6Sound', `${ps6.count}:${ps6.first.join(',')}`);
    }
  };
  const publishPlayEpiAndMaps = (play) => {
    c.rop6DsSet('rop6Epi', `${play.gameSwitch().epiNum}:${play.epiState(0)}`);
    for (const e6 of play.events()) {
      if (e6.k === 'map' && Number.isInteger(e6.args?.[0])) { c.rop6PreloadRecord(e6.args[0]); c.rop6FaPrefetchMap(e6.args[0]); }
    }
    const sw6 = play.fieldSwap();
    if (!sw6) return;
    const tag6 = `${sw6.fieldNo}:${sw6.band}`;
    c.rop6DsSet('rop6Swap', tag6);
    if ((c.rop6HostState.play.swapSeen || '').endsWith(`|${tag6}`)) return;
    c.rop6HostState.play.swapSeen = `${c.rop6HostState.play.swapSeen}|${tag6}`;
    canvas.dataset.rop6Swaps = c.rop6HostState.play.swapSeen.slice(0, 400);
    c.rop6CeFeedSlmNames();
  };
  const publishPlaySurfaceAndRing = (play, print, tickRes) => {
    c.rop6SurfacesFrame();
    c.rop6DsSet('rop6Menu', String(play.menuState().mot));
    const fv6 = play.fieldView();
    c.rop6DsSet('rop6Ring', fv6 && fv6.touchEffect ? `${fv6.touchEffect.kind}:${fv6.touchEffect.cut}/${fv6.touchEffect.life ?? '-'}` : '');
    if (print) {
      const tp6 = play.talkPortrait();
      c.rop6DsSet('rop6Portrait', tp6.portrait
        ? `${tp6.portrait.charId}:${tp6.portrait.modelIdx}:${tp6.portrait.layers.length}`
        : `refused:${String(tp6.refusal || 'none').slice(0, 60)}`);
    }
    if (tickRes.status === 'seam' || tickRes.status === 'refused') {
      c.lastRefusal = tickRes.refusal ? tickRes.refusal.name : tickRes.status;
      c.rop6DsSet('rop6Play', `${tickRes.status}:${c.lastRefusal}`);
    }
  };
  const publishPlayFieldAndAudioDatasets = (tickRes, print) => {
    const play = c.play;
    publishPlaySaveAndSound(play);
    publishPlayEpiAndMaps(play);
    publishPlaySurfaceAndRing(play, print, tickRes);
  };
  Object.assign(c, { publishPlayFieldAndAudioDatasets });
}

/** @param {any} c */
function installPlayDatasets(c) {
  const { canvas, rop6PreloadRecord } = c;
  const rop6VerdictDataset = (vv6) => {
    if (vv6.qte) return `qte:${vv6.qte.kind}:${vv6.qte.verdict}`;
    if (vv6.talent) return `talent:${vv6.talent.beat}:${vv6.talent.resolved ? 'answered' : 'live'}`;
    if (vv6.minigame) return `minigame:${vv6.minigame.game}:${vv6.minigame.done ? 'done' : 'live'}`;
    return '';
  };
  const publishPlayHold = (play) => {
    try {
      const hf6 = play.holdField ? play.holdField() : null;
      c.rop6DsSet('rop6Hold', hf6 ? `${hf6.map}:${hf6.art ? 'art' : 'record'}:${hf6.frames}` : '');
      if (hf6 && !hf6.art) rop6PreloadRecord(hf6.map);
    } catch { c.rop6DsSet('rop6Hold', ''); }
  };
  const publishPlayDatasets = (tickRes) => {
    const play = c.play;
    const print = play.published.print;
    canvas.dataset.rop6Play = `${tickRes.status}:${play.frame}`;
    c.rop6DsSet('rop6Block', String(play.block));
    const rop6RbCs = play.crossState();
    c.rop6DsSet('rop6Cross', rop6RbCs.path.join('>'));
    c.rop6DsSet('rop6CrossOwed', String(rop6RbCs.pending));
    c.rop6DsSet('rop6CrossN', `${rop6RbCs.crosses}:${rop6RbCs.chases}:${rop6RbCs.unattended}:${rop6RbCs.pathDropped}`);
    c.rop6DsSet('rop6Waits', play.waits().join(','));
    publishPlayHold(play);
    const vv6 = play.verdictState();
    c.rop6DsSet('rop6Verdict', rop6VerdictDataset(vv6));
    c.publishQteLiveAndNodes(vv6);
    c.publishQteFillAndSlide(vv6);
    c.publishPlayTalkAndChoiceDatasets();
    const tf6 = play.talentFinger();
    c.rop6DsSet('rop6TalentFinger', `${tf6.talentStage ?? 'null'},${tf6.talentPair ?? 'null'}`);
    c.rop6DsSet('rop6Text', print ? String(print.text).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) : '');
    c.rop6DsSet('rop6Tutorial', rop6TutorialDatasetValue(play));
    c.publishPlayFieldAndAudioDatasets(tickRes, print);
  };
  Object.assign(c, { publishPlayDatasets });
}

/** @param {any} c */
function installMinigameTick(c) {
  const tickMinigameFrame = () => {
    try {
      const vsMg = c.play.verdictState ? c.play.verdictState() : null;
      const mgLive = vsMg ? vsMg.minigame : null;
      if (!mgLive || !mgLive.game) {
        c.rop6MgState.wasLive = false;
        c.rop6DsSet('rop6MinigameLive', c.rop6MgState.terminal || '');
        c.rop6DsSet('rop6MinigameHits', '');
        return;
      }
      if (!c.rop6MgState.wasLive) { c.rop6MgState.wasLive = true; c.rop6MgState.terminal = null; c.rop6MgState.scratchRaster = null; }
      if (!mgLive.done && !mgLive.refused) {
        if (mgLive.game === 'scratch') c.rop6MgScratchFrame();
        try { c.rop6MgFeed('tick'); } catch { /* expected: a tick refusal never breaks the scene */ }
      }
      const snapMg = c.rop6MgSnapshot();
      if (snapMg) {
        if (snapMg.done && snapMg.verdictScp !== null && snapMg.verdictScp !== undefined && !c.rop6MgState.terminal) {
          c.rop6MgState.terminal = JSON.stringify({ game: snapMg.game, done: true, verdictScp: snapMg.verdictScp, terminal: true });
        }
        c.rop6MgPublish(snapMg);
        noteRop6PaintedOverlay(c, 'minigame');
        c.rop6MgPaint(snapMg);
      } else if (c.rop6MgState.terminal) {
        c.rop6DsSet('rop6MinigameLive', c.rop6MgState.terminal);
      }
    } catch { /* expected: the minigame frame never breaks the scene */ }
  };
  Object.assign(c, { tickMinigameFrame });
}

/** @param {any} c */
function installTalentTick(c) {
  const tickTalentFrame = () => {
    try {
      const tlv = c.play.talentView ? c.play.talentView() : null;
      if (tlv && tlv.alive) c.rop6MgMount(c.rop6TlFormId);
      c.rop6TlPublish(tlv);
      if (tlv && tlv.alive) { noteRop6PaintedOverlay(c, 'talent'); c.rop6TlPaint(tlv); }
      if (c.rop6IngTalentPaused()) { c.rop6PopupPaint(c.rop6HostState.overlays.popup); c.rop6DsSet('rop6PopupLayer', 'over-talent'); } else c.rop6DsSet('rop6PopupLayer', '');
      const tlg = c.play.talentGhost ? c.play.talentGhost() : null;
      if (tlg && tlg.count) c.rop6DsSet('rop6TalentGhost', `${tlg.count}:op${tlg.last.op}@${tlg.last.block}`);
    } catch { /* expected: the talent frame never breaks the scene */ }
  };
  Object.assign(c, { tickTalentFrame });
}

/** @param {any} c */
function installPlayTick(c) {
  const { canvas } = c;
  if (!c.rop6TutorialPresenter) c.rop6TutorialPresenter = createRop6TutorialPresenter();
  const rop6TutorialDismissReady = (play) => {
    const res = rop6DismissTutorialTap(play);
    if (res && res.dismissed !== false) c.rop6DsSet('rop6Fire', `tap:tutorial:dismiss:${res.source || 'tut'}:${res.id ?? ''}`);
  };
  const rop6PlayExitPush = (r) => {
    const play = c.play;
    const exArm = r && r.status === 'done' && play.crossState ? play.crossState().exitArm | 0 : 0;
    if (exArm === 2 || exArm === 4) {
      canvas.dataset.rop6ExitPush = `hub:${exArm}`;
      c.rop6EnterMainMenu();
    } else if (exArm === 3) {
      canvas.dataset.rop6ExitPush = 'title:3:unreachable-op78-cnt0';
    }
  };
  const rop6PlayOverlayPaint = () => {
    const play = c.play;
    const w6 = play.waits();
    if (c.rop6HostState.ingame.menu) { noteRop6PaintedOverlay(c, 'menu'); c.rop6PpMenuPaint(); }
    else if (c.rop6HostState.ingame.inven) { noteRop6PaintedOverlay(c, 'inven'); c.rop6PpInvenPaint(); }
    else if (w6.includes('choice')) c.rop6PpChoicePaint();
    else if (w6.includes('text') && !c.rop6HostState.overlays.backlog.screen) c.rop6PpTalkPaint();
    else if (w6.length === 0 && play.fieldState().loaded && (play.status === 'done' || c.rop6HostState.ingame.fieldIdle >= 30)) c.rop6PpHudPaint();
  };
  const rop6PlayMenuClose = () => {
    try { c.play?.clearIdlePrint?.(); } catch { /* expected: stale-print hygiene never blocks the close */ } // [P6-G21]
    c.rop6HostState.ingame.menu = null;
    c.rop6HostState.ingame.menuMode = null;
    canvas.dataset.rop6MenuScreen = 'closed';
    canvas.dataset.rop6MenuRow = '';
    canvas.dataset.rop6MenuMode = '';
    canvas.dataset.rop6MenuModeTap = '';
    canvas.dataset.rop6MenuModeRefused = '';
  };
  const rop6PlayMenuSaveLoad = (kind) => {
    if (kind === 'save' && c.play && typeof c.play.saveManual === 'function') {
      const res = c.play.saveManual();
      c.rop6DsSet('rop6SaveLoad', res && res.saved === true ? 'save:ok' : `save:fail:${res?.refusal || res?.note || 'failed'}`);
      if (typeof c.rop6ShowSaveResultPopup === 'function') {
        c.rop6ShowSaveResultPopup(res);
      } else if (typeof c.rop6PopupOpen === 'function') {
        const row = res?.popup?.row ?? (res?.saved ? 184 : 185);
        const short = res?.popup?.short ?? 0;
        const text = row === 184 ? '게임 저장이 완료되었습니다.' : '게임 저장에 실패했습니다.\n다시 시도해 주십시오.';
        try { c.rop6PopupOpen({ kind: 'only', text, title: null, short, hideCancel: true }); } catch { /* expected: a popup refusal never blocks the completed save */ }
      }
    } else if (kind === 'load') {
      c.rop6RequestSaveLoadConfirm();
    }
  };
  const tickPlayFrame = () => {
    const play = c.play;
    let r = null;
    try {
      r = play.tick({ eventPaused: c.rop6EventPaused() });
    } catch (err) { c.rop6GuestFault(err, 'tick'); return true; }
    try { rop6PlayExitPush(r); } catch { /* expected: the exit never breaks the scene */ }
    let lines = 0;
    c.rop6PaintedOverlays = [];
    try { lines = c.paintPlayScene(); } catch (err) { c.rop6GuestFault(err, 'paint'); return true; }
    c.rop6FetchForm(0); c.rop6FetchForm(1); c.rop6FetchForm(3); c.rop6FetchForm(4); c.rop6FetchForm(13); c.rop6FetchForm(16); c.rop6FetchForm(28);
    c.rop6FetchForm(2); c.rop6FetchForm(5); c.rop6FetchForm(14); c.rop6FetchForm(15);
    c.rop6PpFieldIdleTick();
    try { rop6PlayOverlayPaint(); } catch { /* expected: overlay paint never breaks the scene */ }
    if (c.rop6HostState.overlays.backlog.screen) noteRop6PaintedOverlay(c, 'backlog');
    if (c.rop6HostState.overlays.backlog.screen) c.paintBacklogOverlay();
    c.paintVerdictDimAndQte();
    try { c.rop6TqTimingPaint(); } catch { canvas.dataset.rop6TqTiming = 'paint-refused'; }
    paintRop6LiveSceneEff1(c.rop6LastSceneEff1, c.rop6LastLiveFxDeps);
    c.rop6CtTimerFrame();
    rop6StepMenuTick(c.rop6HostState.ingame.menu, play, { onClosed: rop6PlayMenuClose, onSaveLoad: rop6PlayMenuSaveLoad });
    // [P1-22] Credits-skip panel: paint through the overlays lane + publish.
    if (c.rop6HostState.overlays.skipui) {
      if (typeof c.rop6PaintSkipUiOverlay === 'function') c.rop6PaintSkipUiOverlay();
      noteRop6PaintedOverlay(c, 'skipui');
    }
    c.tickMinigameFrame();
    c.tickTalentFrame();
    const tut = play && typeof play.tutorialState === 'function' ? play.tutorialState() : null;
    const ready = c.rop6TutorialPresenter.present(play, tut, c.tkRun, (frame) => {
      noteRop6PaintedOverlay(c, 'tutorial');
      return paintRop6TutorialOverlay(c.rop6UiArtHost(), tut, c.tkRun, frame);
    });
    c.rop6DsSet('rop6TutorialPhase', c.rop6TutorialPresenter.phase?.() ?? '');
    if (ready) rop6TutorialDismissReady(play);
    c.tickChallengeToast();
    c.publishPlayDatasets(r);
    void lines;
    return false;
  };
  Object.assign(c, { tickPlayFrame });
}

/** @param {any} c */
function installTickBody(c) {
  const { canvas, gate, token, ctx2d, rop6Rb, rop6GuestStopped, rop6GuestFault, rop6CouponPaintFrame } = c;
  /**
   * Paint the active first entry guide once over the hub or the play scene.
   * Without an active guide only a relevant upcoming surface warms art.
   * A missing art host or a refused paint clears the guide.
   * @returns {void}
   */
  const rop6EntryGuidePaint = () => {
    const state = c.rop6HostState;
    if (!hasRop6EntryModal(state)) {
      warmRop6UpcomingEntryGuide(c.mode, state, c.play, c.rop6UiArtHost);
      return;
    }
    if (typeof c.rop6UiArtHost !== 'function') {
      clearRop6EntryModal(state, canvas);
      return;
    }
    try {
      paintRop6EntryModal(state, canvas, c.rop6UiArtHost(), c.tkRun, c.mode, c.play);
    } catch {
      /* expected: A refused paint clears the marker. */
      clearRop6EntryModal(state, canvas);
    }
  };
  const rop6TkTitleTick = () => {
    const pr = c.paintTitle();
    if (pr) { c.paintedPixels = pr.pixels; c.rop6DsSet('rop6Paint', `${pr.painted}/${c.paintedPixels}`); }
  };
  const rop6TkWorldTick = () => {
    c.rop6ReleaseTitleArt();
    if (c.mode === 'screenrate') c.rop6ScreenRateFrame();
    else if (c.mode === 'mainmenu') {
      c.rop6TickOptRateCountdown();
      c.rop6DsSet('rop6Opt', `${c.rop6OptRate.countdown}:${c.rop6OptRate.fullview}:${c.rop6OptRate.dirty ? 1 : 0}`);
      c.rop6TmTickTheater();
      c.rop6HubPaint();
    } else if (c.mode === 'episode') {
      c.rop6PpEpisodePaint();
    } else if (c.play) {
      c.tickPlayFrame();
    }
    c.rop6ModalPass();
    rop6EntryGuidePaint();
    if (c.mode !== 'screenrate' && c.mode !== 'mainmenu' && c.mode !== 'episode' && c.play) publishRop6PaintedOverlays(c);
  };
  const rop6TkTickBody = () => {
    if (!gate.isCurrent(token)) { canvas.removeEventListener('pointerdown', c.onPointerDown); canvas.removeEventListener('pointerup', c.onPointerUp); canvas.removeEventListener('pointercancel', c.onPointerCancel); canvas.removeEventListener('lostpointercapture', c.onPointerCancel); canvas.removeEventListener('wheel', c.onWheel); return false; }
    try { // [p6-RB] PH-11: the body is guarded (closed below, before the coupon paint) — one exception never ends the rAF chain
      if (rop6GuestStopped()) return true;
      c.assetsHost?.rop6VpfImages?.beginFrame?.();
      c.assetsHost?.rop6FaImg?.beginFrame?.();
      if (c.mode === 'title') rop6TkTitleTick();
      else rop6TkWorldTick();
    } catch (err) { rop6GuestFault(err, `frame:${c.mode}`); }
    if (rop6GuestStopped()) return true;
    try { if (ctx2d) ctx2d.setTransform(1, 0, 0, 1, 0, 0); rop6Rb.paint(ctx2d); } catch (err) { rop6GuestFault(err, 'notice'); }
    if (rop6GuestStopped()) return true;
    try { rop6CouponPaintFrame(); } catch (err) { rop6GuestFault(err, 'coupon'); }
    return true;
  };
  Object.assign(c, { rop6TkTickBody, rop6TkTitleTick, rop6TkWorldTick });
}

/** @param {any} c */
function installFramePresenter(c) {
  const { canvas } = c;
  c.raf = 0;
  const rop6FrameStale = () => {
    c.releasePatchPolicy();
    if (typeof c.audioDetach === 'function') c.audioDetach();
    canvas.removeEventListener('pointerdown', c.onPointerDown);
    canvas.removeEventListener('pointermove', c.onPointerMove);
    canvas.removeEventListener('pointerup', c.onPointerUp);
    canvas.removeEventListener('pointercancel', c.onPointerCancel);
    canvas.removeEventListener('lostpointercapture', c.onPointerCancel);
    canvas.removeEventListener('wheel', c.onWheel);
  };
  const rop6FrameStoppedPoll = () => {
    try { c.rop6DcPoll(); } catch (err) { c.rop6Rb.frameFault(err, 'dc-poll'); }
  };
  const rop6FrameGuest = (ts) => {
    const doc = c.document ?? (typeof document !== 'undefined' ? document : null);
    try { c.rop6PumpOwedEntryFire(); } catch (err) { c.rop6GuestFault(err, 'owed-fire'); }
    let due = 0;
    try {
      if (!c.rop6GuestStopped()) {
        if (doc && doc.hidden) c.rop6TkStepper.suspend();
        else c.rop6TkStepper.resume();
        due = c.rop6TkStepper.step(Number.isFinite(ts) ? ts : (typeof performance !== 'undefined' ? performance.now() : Date.now()));
      }
    } catch (err) { c.rop6GuestFault(err, 'stepper'); }
    for (let i = 0; i < due && !c.rop6GuestStopped(); i += 1) {
      try { c.rop6DcPoll(); } catch (err) { c.rop6GuestFault(err, 'dc-poll'); }
      if (c.rop6GuestStopped()) break;
      let live = true;
      try { live = c.rop6TkTickBody() !== false; } catch (err) { c.rop6GuestFault(err, 'tick-loop'); }
      if (!live) return false;
      if (c.rop6GuestStopped()) break;
      c.tkRun += 1;
      canvas.dataset.rop6Tick = `${c.tkRun}/${ROP6_FRAME_PERIOD_MS}/${c.rop6TkStepper.forgiven}/${c.rop6TkStepper.suspends}`;
    }
    return true;
  };
  const raf = c.requestAnimationFrame ?? requestAnimationFrame;
  const frame = (ts) => {
    if (!c.gate.isCurrent(c.token)) { rop6FrameStale(); return; }
    if (c.rop6GuestStopped()) rop6FrameStoppedPoll();
    else if (rop6FrameGuest(ts) === false) return;
    c.raf = raf(frame);
  };
  const start = () => { c.raf = raf(frame); };
  Object.assign(c, { frame, start });
}

/**
 * Build the Pack-6 frame/input host over the live session getters.
 * @param {any} deps
 * @returns {any}
 */
export function createRop6FrameInputHost(deps) {
  const c = { ...deps };
  Object.defineProperties(c, {
    play: { get: () => deps.getPlay(), set: (value) => { deps.setPlay(value); }, enumerable: true, configurable: true },
    mode: { get: () => deps.getMode(), set: (value) => { deps.setMode(value); }, enumerable: true, configurable: true },
    titleHosts: { get: () => deps.getTitleHosts(), enumerable: true, configurable: true },
    tkRun: { get: () => deps.getTkRun(), set: (value) => { deps.setTkRun(value); }, enumerable: true, configurable: true },
  });
  c.pointerDown = null;
  c.paintedPixels = 0;
  c.rop6PpTrail = null;
  c.rop6Disposed = false;
  c.lastRefusal = null;
  installFrameCore(c);
  installTitleRaster(c);
  installTitlePainter(c);
  installPlayLayerHelpers(c);
  installPlayScenePainter(c);
  installPointerSlop(c);
  installPointerEpisode(c);
  installTrailBacking(c);
  installTrailFingers(c);
  c.rop6CollectionScroll = createRop6CollectionScrollController(c);
  installPointerDown(c);
  installPointerUpModes(c);
  installPlayUpCore(c);
  installPlayWaitUp(c);
  installFrontierUp(c);
  installPointerMoveCancel(c);
  installGuestFault(c);
  installGestureCancel(c);
  installSessionTeardown(c);
  installBacklogPaint(c);
  installQtePainters(c);
  installChallengeToast(c);
  installQtePublishers(c);
  installPlayRecordPublishers(c);
  installFieldAudioPublishers(c);
  installPlayDatasets(c);
  installMinigameTick(c);
  installTalentTick(c);
  installPlayTick(c);
  installTickBody(c);
  installFramePresenter(c);
  return Object.freeze({
    onPointerDown: c.onPointerDown,
    onPointerUp: c.onPointerUp,
    onPointerMove: c.onPointerMove,
    onPointerCancel: c.onPointerCancel,
    onWheel: c.onWheel,
    rop6PpDown: c.rop6PpDown,
    rop6PpMove: c.rop6PpMove,
    rop6PpCancel: c.rop6PpCancel,
    rop6PpUpClear: c.rop6PpUpClear,
    rop6PpTakeTrail: c.rop6PpTakeTrail,
    rop6PpOnResize: c.rop6PpOnResize,
    rop6EpDown: c.rop6EpDown,
    rop6EpMove: c.rop6EpMove,
    rop6EpCancel: c.rop6EpCancel,
    rop6TkTickBody: c.rop6TkTickBody,
    frame: c.frame,
    start: c.start,
    tickPlayFrame: c.tickPlayFrame,
    paintTitle: c.paintTitle,
    paintPlayScene: c.paintPlayScene,
    paintVerdictDimAndQte: c.paintVerdictDimAndQte,
    paintBacklogOverlay: c.paintBacklogOverlay,
    rop6ReleaseTitleArt: c.rop6ReleaseTitleArt,
    rop6SessionDispose: c.rop6SessionDispose,
    rop6ExitToSelector: c.rop6ExitToSelector,
    rop6GestureCancel: c.rop6GestureCancel,
    get tkRun() { return c.tkRun; },
    get pixels() { return c.paintedPixels; },
    get lastRefusal() { return c.lastRefusal; },
  });
}

export { installFrameCore, installTitleRaster, installTitlePainter, installPlayLayerHelpers, installPlayScenePainter, installPointerSlop, installPointerEpisode, installPointerDown, installPointerUpModes, installPlayUpCore, installPlayWaitUp, installFrontierUp, installPointerMoveCancel, installTrailBacking, installTrailFingers, installGuestFault, installGestureCancel, installSessionTeardown, installBacklogPaint, installQtePainters, installChallengeToast, installQtePublishers, installPlayRecordPublishers, installFieldAudioPublishers, installPlayDatasets, installMinigameTick, installTalentTick, installPlayTick, installTickBody, installFramePresenter };
