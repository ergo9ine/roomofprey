"""rop4_battle_guest.py - a Unicorn host for the pack-4 EventMgr battle lane
(.analysis/rop4/native/libroomofprey4.arm32).

Everything inside the battle lane runs as the shipped ARM code on a 0x1000-byte EventMgr block:
EventMgr::BattleStart @0x83320, BattleEnd @0x898ac, ReleaseBattle @0x80c88, CalcBattleParam @0x89b44,
SetBattleGaugeMot @0x7ec98, InitBattleTextBox @0x81d2c, LoadFace @0x82e10, ReleaseAllFaceData @0x80bc8,
ReleaseFace @0x80b80, ChangeFaceData @0x7e5ec, IsTalkState @0x7e6c4, the per-frame EventMgr::PostRender @0x8a464
(its battle arm @0x8a690 -> DrawBattle @0x89604 / DrawBattleFace @0x811ac / DrawBattleGauge @0x7f318 /
DrawBattleNameTag @0x7f200 / DrawBattleComponent @0x7f28c / DrawBattleBack @0x802c4), the op 25 compare card (LoadEyePlay
@0x80fbc, DrawEyePlay @0x819e8, FreeEyePlay @0x809f0) and the battle arm of UI_OnSpriteEndFrame @0x8992c.

Stubbed leaves (every call appended to `self.log` as a normalised tuple the JS port reproduces):
  GrpMgr::DrawFillRectAlphaRGB ('F'), SpriteMgr::SP_DrawSprite_Res ('D', with the native frame clamp
  @0xc9f88-0xc9fa0), SP_LoadCharSprite ('L'), SP_FreeAll ('X'), BaseFrame::UI_* ('u*'), GameData::SetMissionSwitch
  ('M'), SoundMgr / EventMgr leaves that are not part of the battle lane ('E'); the compare card's SP_LoadSpriteRes ('L2'),
  SP_GetMaxFrame ('Mx') and SP_DrawSpriteEff ('DE'). ChangeFaceData's stale-stack tail (callers pass 11 halfwords of a 6-halfword
  template) is modelled as zeros: it is host-pointer garbage natively.
Scripted inputs: the UI component states (UI_GetComponentSingle), UI_GetSceneIndex, _cVar +0xc (the text counter),
the camera view struct, GameData param cell 0 (gd + 0x2fa) and the EFont byte +0xd (the text pause state).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_mini_guest import MiniGuest, s8, s16, s32  # noqa: E402,F401

EM_SIZE = 0x1000
PARAM0 = 0x2fa


class BattleGuest(MiniGuest):
    def __init__(self, lcd=(400, 240)):
        super().__init__(lcd)
        cG = self.cG
        self.em = self.alloc(EM_SIZE)
        self.w32(cG + 0x88, self.em)
        self.cam = self.alloc(0x40)
        self.w32(cG + 0x98, self.cam)
        self.sel = self.alloc(0x100)
        self.w32(cG + 0x8c, self.sel)
        self.call('EvtPopup::EvtPopup()', self.sel)   # the shipped constructor (IsEvtPopup / state cells)
        self.comp = {}          # UI_GetComponentSingle(comp) -> 0/1
        self.scene_index = 2    # BaseFrame::UI_GetSceneIndex
        self.max_frame = {}     # (action, sub) -> SP_GetMaxFrame (scripted)
        self.sound = []
        self._install_battle()

    # ------------------------------------------------------------- world
    def set_view(self, x, y, w, h):
        """Camera view struct the battle code reads through _cGVar + 0x98: s16 +2 x, +4 y, +6 w, +8 h."""
        self.w16(self.cam + 2, x)
        self.w16(self.cam + 4, y)
        self.w16(self.cam + 6, w)
        self.w16(self.cam + 8, h)

    def set_cvar_c(self, v):
        self.w32(self.cVar + 0xc, v)

    def set_param0(self, v):
        self.w8(self.gd + PARAM0, v)

    def param0(self):
        return self.r8(self.gd + PARAM0)

    # ------------------------------------------------------------- stubs
    def _install_battle(self):
        g = self
        L = self.log
        stub = self.stub

        def sp_load_char(gs):
            # (this, res, a, b, c | d, e)
            res = g.reg(1)
            L.append(('L', res - g.em, s16(g.reg(2)), s16(g.reg(3)), s16(g.stack_arg(0)), s16(g.stack_arg(1)), s16(g.stack_arg(2))))
            g.w32(res + 0x14, 1)   # tag_Sprite_Resource +0x14 (!= 0 once loaded: SP_GetMaxFrame / SP_DrawSprite core)
            g.w32(res + 0x44, 1)   # the images pointer SP_DrawSprite_Res hands the core (host cell)
        stub('SpriteMgr::SP_LoadCharSprite(tag_Sprite_Resource*, short, short, short, short, short)', sp_load_char)

        def sp_free(gs):
            res = g.reg(1)
            L.append(('X', res - g.em))
            g.w32(res + 0x14, 0)
            g.w32(res + 0x44, 0)
        stub('SpriteMgr::SP_FreeAll(tag_Sprite_Resource*)', sp_free)

        def sp_draw_res(gs):
            # (this, g, res, action | sub, frame*, x, y, anchor, sA, sB); the core @0xc9f2c clamps the frame:
            # `if (gbm != 0 && sub >= 0 && res[+0x14] != 0 && frame > SP_GetMaxFrame(res, action, sub)) frame = 0`
            res, action = g.reg(2), s8(g.reg(3))
            sub = s8(g.stack_arg(0))
            fp = g.stack_arg(1)
            f_in = s8(g.r8(fp))
            mx = None
            if g.r32(res + 0x44) != 0 and sub >= 0 and g.r32(res + 0x14) != 0:
                mx = g.max_frame.get((action, sub), 0)
                if f_in > mx:
                    g.w8(fp, 0)
            L.append(('D', res - g.em, action, sub, f_in, s8(g.r8(fp)), s32(g.stack_arg(2)), s32(g.stack_arg(3)),
                      s32(g.stack_arg(4)), s16(g.stack_arg(5)), s16(g.stack_arg(6)), mx))
        stub('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)', sp_draw_res)

        # the op 25 compare card (BattleCheck @0x80fbc loads its sprite, DrawEyePlay @0x819e8 draws it): SpriteMgr leaves recorded
        def sp_load_res(gs):
            res = g.reg(1)
            if g.r32(res + 0x44) != 0:   # SP_LoadSpriteRes @0xcb094: `ldr r5,[r1,#0x44]; cmp r5,#0; bne return`
                return
            L.append(('L2', res - g.em, s16(g.reg(2)), s16(g.reg(3))))
            g.w32(res + 0x14, 1)
            g.w32(res + 0x44, 1)
        stub('SpriteMgr::SP_LoadSpriteRes(tag_Sprite_Resource*, short, short)', sp_load_res)

        def sp_max(gs):
            res, action, sub = g.reg(1), s8(g.reg(2)), s8(g.reg(3))
            v = 0 if g.r32(res + 0x14) == 0 else g.max_frame.get((action, sub), 0)
            L.append(('Mx', res - g.em, action, sub, v))
            return v & 0xffffffff
        stub('SpriteMgr::SP_GetMaxFrame(tag_Sprite*, signed char, signed char)', sp_max)

        def sp_draw_eff(gs):
            # (this, g, res, gbm | action, sub, frame*, x, y, anchor, sA, sB, flip): the core clamps frame > max to 0
            res, gbm = g.reg(2), g.reg(3)
            action, sub = s8(g.stack_arg(0)), s8(g.stack_arg(1))
            fp = g.stack_arg(2)
            f_in = s8(g.r8(fp))
            mx = None
            if gbm != 0 and sub >= 0 and g.r32(res + 0x14) != 0:
                mx = g.max_frame.get((action, sub), 0)
                if f_in > mx:
                    g.w8(fp, 0)
            L.append(('DE', res - g.em, action, sub, f_in, s8(g.r8(fp)), s32(g.stack_arg(3)), s32(g.stack_arg(4)), s32(g.stack_arg(5)),
                      s16(g.stack_arg(6)), s16(g.stack_arg(7)), g.stack_arg(8) & 0xff, mx))
        stub('SpriteMgr::SP_DrawSpriteEff(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int, short, short, bool)', sp_draw_eff)

        # closed-form stand-ins for the SpriteMgr / GameData table lookups LoadFace performs (their results are
        # inputs of the lane; the port env implements the same closed forms)
        stub('SpriteMgr::SP_GetCharSprIdx(signed char)', lambda gs: (s8(g.reg(1)) * 5 + 1) & 0xffff)
        stub('SpriteMgr::SP_GetCharGbmIdx(signed char, signed char)',
             lambda gs: (s8(g.reg(1)) * 11 + s8(g.reg(2)) * 3 + 2) & 0xffff)
        stub('GameData::GetCostume(bool, signed char, signed char)',
             lambda gs: (g.reg(1) * 3 + s8(g.reg(2)) * 7 + s8(g.reg(3))) & 0xff)

        def u_get(gs):
            c = s16(g.reg(1))
            v = g.comp.get(c, 0)
            L.append(('ug', c, v))
            return v
        stub('BaseFrame::UI_GetComponentSingle(short)', u_get)
        stub('BaseFrame::UI_GetSceneIndex()', lambda gs: g.scene_index & 0xffff)
        stub('BaseFrame::UI_SetComponentSingle(short, bool)', lambda gs: L.append(('us', s16(g.reg(1)), g.reg(2) & 0xff)))
        stub('BaseFrame::UI_SetComponentAction(short, signed char, bool)',
             lambda gs: L.append(('ua', s16(g.reg(1)), s8(g.reg(2)), g.reg(3) & 0xff)))
        stub('BaseFrame::UI_SetComponentActivated(short, bool)', lambda gs: L.append(('uv', s16(g.reg(1)), g.reg(2) & 0xff)))
        stub('BaseFrame::UI_DrawSingleComponent(SDKGraphics*, short)', lambda gs: L.append(('ud', s16(g.reg(2)))))
        stub('GameData::SetMissionSwitch(short, signed char)', lambda gs: L.append(('M', s16(g.reg(1)), s8(g.reg(2)))))

        for name, tag in (('EventMgr::SetDefSkip()', 'skip'), ('EventMgr::StopScript()', 'stop'),
                          ('EventMgr::DrawTextBackGround(SDKGraphics*)', 'tbg'),
                          ('EventMgr::DrawAlphaLine(SDKGraphics*)', 'aline'),
                          ('EventMgr::DrawParEff()', 'par'),
                          ('EventMgr::DrawPostRouteSelect(SDKGraphics*)', 'prs'),
                          ('EventMgr::DrawText(SDKGraphics*)', 'text'),
                          ('EventMgr::DrawSelect(SDKGraphics*)', 'sel'),
                          ('QTE::draw(SDKGraphics*)', 'qte')):
            stub(name, lambda gs, tag=tag: L.append(('E', tag)))

        stub('EventMgr::CheckAndDoEvent(signed char, short)',
             lambda gs: L.append(('E', 'cde', s8(g.reg(1)), s16(g.reg(2)))))
        stub('Camera::SetEffShake(unsigned char)', lambda gs: L.append(('K', g.reg(1) & 0xff)))
        stub('Camera::SetMapDelete(bool, int)', lambda gs: L.append(('Mdel', g.reg(1) & 0xff, s32(g.reg(2)))))
        stub('EventMgr::SetTextBox(short, short)', lambda gs: L.append(('stb', s16(g.reg(1)), s16(g.reg(2)))))

        def free_close(gs):
            L.append(('fci',))
            g.w32(g.reg(0) + 0x74c, 0)
        stub('EventMgr::FreeCloseImage()', free_close)

        # EventMgr::ChangeFaceData @0x7e5ec copies `n` halfwords from the caller's 12-byte template: the callers pass n = 11
        # (22 bytes) so the last 5 halfwords are stale stack of the caller (unspecified, host-pointer garbage). The oracle
        # models that stale part as zeros.
        def change_face(gs):
            dst, src, n = g.reg(1), g.reg(2), s8(g.reg(3))
            if n > 0:
                raw = g.rbytes(src, 12)[:2 * n] + bytes(max(0, 2 * n - 12))
                g.wbytes(dst, raw[:2 * n])
        stub('EventMgr::ChangeFaceData(short*, short*, signed char)', change_face)
        stub('SoundMgr::PlaySound(short, int, int)', lambda gs: L.append(('S', s16(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)))))

    # ------------------------------------------------------------- state
    def em_bytes(self, off, n):
        return self.rbytes(self.em + off, n)

    def boot_em(self):
        """The EventMgr as the game holds it at a scene start: the shipped constructor + InitValue @0x87350, then the
        EvtPopup (InitValue frees it; the next scene start allocates a fresh one)."""
        self.wbytes(self.em, bytes(EM_SIZE))
        self.call('EventMgr::EventMgr()', self.em)
        self.call('EventMgr::InitValue()', self.em)
        self.w32(self.cG + 0x8c, self.sel)
        self.wbytes(self.sel, bytes(0x100))
        self.call('EvtPopup::EvtPopup()', self.sel)
        self.log.clear()

    def set_env(self, view, cvar, scene, comps, sel, efont, maxf):
        x, y, w, h, s10, s14 = view
        for off, v in ((2, x), (4, y), (6, w), (8, h), (0xa, s10), (0xe, s14)):
            self.w16(self.cam + off, v)
        self.set_cvar_c(cvar)
        self.scene_index = scene
        self.comp = {int(k): v for k, v in comps.items()}
        self.w8(self.sel + 0x16, sel[0])
        self.w16(self.sel + 0x18, sel[1])
        self.w32(self.sel + 0x1c, sel[2])
        self.w8(self.efont + 0xd, efont)
        self.max_frame = {(int(k.split(',')[0]), int(k.split(',')[1])): v for k, v in maxf.items()}

    WIN = ((0xc0, 0x100), (0x310, 0x740), (0x741, 0x742), (0x751, 0x752), (0x7c5, 0x7c6))

    def snapshot(self):
        em = self.rbytes(self.em, EM_SIZE)
        out = b''.join(em[a:b] for a, b in self.WIN)
        return out + self.rbytes(self.gd + 0x2f0, 0x10)
