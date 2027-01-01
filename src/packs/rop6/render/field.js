/** Pack-6 (회색도시 2) map/field layer: `slm.png` records + the `cSlm*` runtime.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/N-field.md`).
 * Everything below was re-derived THIS round from pack-6 bytes — pack-5 field
 * addresses (`cflSlmField @…`, 0x10c B, Construct @0x19690d) are NOT used: the
 * pack-6 classes are renamed (`cSlmObj_*`) and the record layout is NEW
 * (variable-stride children addressed by BYTE offsets, not fixed 16-byte
 * elements). `Map::Draw @0x1762f0` forwards to `cSlm::Update @0x1ae1e8`
 * (bl @0x1762fa) and tail-calls `cSlm::Draw @0x1ae208` (@0x176304).
 *
 * THE RECORD (`slm.png` child `1_<index>.bin` == stSlmData read IN PLACE; the
 * file is the container child INDEX, NOT the map id — [p6-ID] resolve a map
 * id through `createRoP6SlmResolver` below, never `1_<id>.bin`):
 * - `cSlm::CreateField @0x1ae9c9` looks the field up in the data map (cSlm+0x24,
 *   rb_tree node key @+0x10), news a `cSlmObj_Field` (0xa8, ctor @0x1ab5a0
 *   @0x1aea3a-42) and dispatches `InitSlmObject(0, self, data)` vtbl+8
 *   (@0x1aea52-56). The runtime objects read the record fields directly:
 * - common header — `cSlmObj_Base::__InitSlmObject_byResource @0x1acfc4`:
 *   +0x00 u32 flags (bit0 = HIDDEN: obj+0x10 = !bit0 @0x1acfd2-@0x1acfdc),
 *   +0x04 s16 x, +0x06 s16 y (@0x1acfe0/@0x1acfe4 -> obj+0x18/0x1c),
 *   +0x08 u16 w, +0x0a u16 h (@0x1acfea/@0x1acfee -> obj+0x20/0x24),
 *   +0x0c u16 TYPE (factory `ldrh r3,[r0,#0xc]; cmp #4; bhi; tbb [pc,r3]`
 *   @0x1acda6-@0x1acdb0), +0x0e u16 uid (read by `Map::ShowField @0x177a94`
 *   @0x177aa0 and `cSlm::HideInnerField @0x1ae300`@0x1aea92-96),
 *   +0x10 u32 element-zoom percent (ReflashRealAreaImp @0x1ad3f0, 100 = plain),
 *   +0x14 u32 childCount (`InitChildSlmObject @0x1acd78` @0x1acd84),
 *   +0x28 s32 name-offset / +0x2c s32 desc-offset, RELATIVE to the shared
 *   slm-index base `Singleton<cSLM_DataManager>`+0xc (`cSlmObj_Field::
 *   InitSlmObject @0x1ab161` @0x1ab16c-@0x1ab196; negative = none @0x1ab170).
 *   The base is set by `cSLM_DataManager::LoadResourceData @0x1af730`:
 *   mgr+0xc = blob + u32@4+count*4 (@0x1af78e-@0x1af79e) = 0.bin bytes 2176+
 *   (the Korean name region; `slm.png/0.bin @+4124` is a shipped name).
 * - CHILD TABLE — `InitChildSlmObject(u16* = data+0x30)` @0x1ab19a: walks
 *   childCount u16s; EACH u16 is a BYTE OFFSET from the record base —
 *   `__GetChildResourceData @0x1ab598` `ldr r0,[obj,#4]; adds r0,r0,r1`.
 *   So records are variable-size, positioned by the table, NOT a fixed stride
 *   (DIFFERS from pack 5). Shipped sizes: 104 B (type 3), 76 B (type 4).
 * - TYPE FACTORY (tbb @0x1acdb0, table bytes `37 30 29 22 03` @0x1acdb4;
 *   target = base + 2*entry): 0=Field-sub @0x1ace22 (new 0xa8, ctor @0x1ab5a0),
 *   1=ClipContainer @0x1ace14 (new 0x48, ctor @0x1acb64), 2=Base @0x1ace06
 *   (new 0x3c, ctor @0x1ad08c), 3=Sprite @0x1acdf8 (new 0x58, ctor @0x1adb9c),
 *   4=Trigger @0x1acdba (new 0x48, ctor @0x1ae0f4). Shipped census (this
 *   round, all 542 fields): children = 2451 x type-3 + 5119 x type-4; types
 *   0/1/2 ship ZERO children (the fields themselves are type 0).
 * - SPRITE (type 3) — `cSlmObj_Sprite::__InitSlmObject_byResource @0x1adbdc`:
 *   +0x4c u32 sprite-SET no (@0x1adc08 -> SetSprite table vtbl+8 @0x1adc40,
 *   cGameSprite new @0x1adc44/ctor @0x1c329c, SetSpriteSetInfo @0x1c3324),
 *   +0x50 u32 motion/action id (@0x1adc0a -> `SetAction @0x1c337c` @0x1adc90),
 *   +0x5c u16 (=100 shipped @0x1adc60 -> sprite byte+0x50 + flags 1/0/1).
 *
 * THE INDEX (`slm.png/0.bin`): u32 count(=542), u32 ids[count], u32
 * namesOff(=2176). [p6-ID] ids[] is NOT the identity: ids[i] = i for i < 312
 * and i + 1 for i >= 312 — map id 312 has NO record, the largest id is 542,
 * and every record's own uid u16@+0x0e equals its ids[] value (542/542). The
 * FILE `1_<i>.bin` is child INDEX i; the map ID it carries is ids[i].
 * Re-derived on the THEATER guest (libmyst2.theater.5579f076.arm32; the old
 * cites @0x1af730/@0x1af8d0/@0x1af8e8 are the original build's copies):
 * `cSLM_DataManager::LoadResourceData @0x205610` stores count (@0x205624),
 * pushes ids[] IN ORDER into the id vector mgr+0x10 (@0x20562c-@0x20566c),
 * sets the names base mgr+0xc = blob + u32@(4+4*count) (@0x20566e-@0x20567e)
 * and queues EVERY child index 0..count-1 (AddLoadSetNo @0x20569a-@0x2056aa);
 * each child arrives as SetReadData(i, blob) (LoadSetDataImpl @0x24b300,
 * vtbl+0x18 @0x24b394 -> @0x205814) -> `LoadFieldData(int i, uchar*)
 * @0x2057b0`: i < 0 (@0x2057b8) or i >= |ids| (@0x2057c0-@0x2057c4) FREES the
 * blob (@0x2057c8), an id already in the tree frees it too (@0x205800), else
 * the blob is inserted under key ids[i] (`ldr.w r4,[r4,r1,lsl #2]` @0x2057d6,
 * insert @0x205802-@0x20580e). The manager is embedded at cSlm+4 (`InitSlm
 * @0x203fe4`: adds r0,#4; bl InitSLMData), so `cSlm::CreateField(int id)
 * @0x2048a8` looks a map ID up in that same tree (cSlm+0x24/+0x28 =
 * mgr+0x20/+0x24, @0x2048e8-@0x204912) and returns NULL on a miss
 * (@0x20494a); `cSlm::ShowField @0x2049d4` stores it (@0x204a14) and calls
 * through it unchecked (@0x204a30) — the device never shows an id without a
 * record. `createRoP6SlmResolver` is the ONE port-side id -> file resolver; an
 * absent id refuses BY NAME (never a guessed file, never a throw).
 *
 * THE DRAW: `cSlm::Draw @0x1ae208` draws the prev field (slm+0x50) then the
 * current one (slm+0x54) via vtbl+0x14, then FlashLight (@0x154aa0, slm+0x74)
 * and CameraFocusWithShader (@0x14e990, slm+0x70). `cSlmObj_Field::Draw
 * @0x1ab244`: gate obj+0x10 (@0x1ab248), get the final draw offset —
 * `cSlm::GetFieldDrawFinalOffset @0x1ae354`: base = slm+0x80/+0x84, plus the
 * shake object (slm+0x78; byte +0xc gate, s32 +0x4/+0x8 offsets
 * @0x1ae364-@0x1ae3da) and plus a per-frame PAN list (slm+0x88 entries of
 * 8 bytes, step s16 +0x8e advances once per draw, count s16 +0x8c, freed on
 * end @0x1ae3b2-@0x1ae3c4; installed by `SetFieldDrawOffsetList @0x1ae304`) —
 * then pos = own real position + offset (`SetPosition @0x1acf5c`
 * @0x1ab27c-@0x1ab28e), `ContainerBase::Draw @0x1aaee0` walks the child vector
 * (+0x3c..+0x40, push at @0x1acdcd) skipping invisible children (@0x1aaef4),
 * then the position is restored (@0x1ab29e).
 * THE FOLD — PINNED THIS ROUND (P6-AH; `rop6-field-parent-fold-unpinned`
 * RETIRED). `cSlmObj_Base::ReflashRealAreaImp @0x1ad368` is entered from
 * `SetPosition @0x1acf5c` via vtbl+0x30 = `ContainerBase::ReflashRealArea
 * @0x1aaf95` (`_ZTV21cSlmObj_ContainerBase`+0x38 = word 0x1aaf95, .rel.dyn
 * addend at 0x933808), so a field position change re-scales and re-anchors
 * EVERY child from the parent's live REAL position (+0x28/+0x2c,
 * `GetPosition @0x1ad35c`). Per child Z = [[child+0xc]+0x70]: [child+0xc] is
 * the TOP FIELD object (InitChildSlmObject forwards `parent's +0xc` @0x1acde2;
 * `cSlmObj_Base::InitSlmObject @0x1ad06c` stores r1->[+8]=parent @0x1ad070,
 * r3->[+4]=data @0x1ad072, r2->[+0xc]=field @0x1ad074; `CreateField @0x1aea52`
 * gives the field (0, self, data) so [field+0xc] = self) and [field+0x70] is
 * the RUNTIME zoom — the field record's +0x10 is NEVER copied into it; the
 * ctor writes the constant 100 (@0x1ab5c6 `movs r2,#0x64; str r2,[r4,#0x70]`).
 * Z changes at runtime ONLY via `cSlmObj_Field::SetZoomValue` and
 * `SetZoomFactor(float)` — on the THEATER build (`libmyst2.theater.
 * 5579f076.arm32`, the build this pack boots) both are ZOOM-IN floors:
 * `SetZoomValue @0x201768` (v<=0 rejected @0x20176c `ble`; threshold
 * r3 = int(0.5f + [this+0x68]*100.0f) = 100 at the shipped min factor 1.0f,
 * then `subs r3,r1,r3; and r3,r3,r3,asr#31; subs r1,r1,r3` @0x201788-0x20178e
 * = max(v, 100); stores Z @+0x70 and Z/100 @+0x6c @0x201798-0x20179e, blx
 * vtbl+0x30 reflash @0x2017a2-0x2017a4) and `SetZoomFactor @0x20166c`
 * (f<=0 rejected @0x20167a `bls`; `vcmp.f32 s14,s15; it gt; vmov s15,s14`
 * @0x201680-0x201690 = max(f, [this+0x68]=1.0f); Z = int(0.5f + f*100.0f)
 * @0x201698-0x2016a4, [this+0x6c] = clamped f; `SetEvent_Zoom @0x201d04`
 * applies the same max(..., 1.0) leg) — so Z is [100, inf), ZOOM-IN ONLY,
 * and each setter ends with the vtbl+0x30 reflash. The arithmetic, exactly (all
 * /100 are the signed truncating smull 0x51eb851f pair — `roP6Div100`):
 *   - the FIELD itself: [field+8] == 0 -> `cmp r0,#0; beq @0x1ad41c`
 *     @0x1ad3aa-@0x1ad3ac — real.x/y = RAW desired (@0x1ad38e/@0x1ad390),
 *     real.w/h = div100(w*Z)/div100(h*Z) (@0x1ad3a2/@0x1ad3a8);
 *   - child, element zoom E ([data+0x10], cmp #0x64 @0x1ad3da) == 100:
 *     real.x = div100(x*Z) + field.real.x, real.y = div100(y*Z) +
 *     field.real.y (@0x1ad3ca/@0x1ad3d0 scale, @0x1ad422-@0x1ad42a add);
 *   - child, E != 100 (@0x1ad3de-@0x1ad41a): the X leg RE-ANCHORS about the
 *     parent's scaled origin — real.x = div100(x*Z) + div100(E *
 *     (field.real.x - div100(field.origin.x * Z))) @0x1ad400-@0x1ad412
 *     (origin = `GetOriginPosition @0x1ad314` = record +0x04/+0x06 s16,
 *     fetched @0x1ad3e4); the Y leg adds the parent's RAW real.y with NO
 *     re-anchor (@0x1ad414-@0x1ad41a `ldr r3,[sp,#4]; adds r3,r2,r3` — the
 *     engine's own asymmetry; trap #1 read-through: the shared tail is also
 *     the E==100 `b @0x1ad414` leg @0x1ad42a).
 * E NEVER scales a child's position or size — only that X residual — so with
 * the shipped population (header zoom 100 542/542, header x/y 0 542/542,
 * [field+0x70] 100 by ctor) EVERY child rect, including all 283 E!=100
 * children, equals its record box EXACTLY — `zoomApprox` retired at every row
 * (the general formula above is still implemented for runtime Z/origin).
 * CAMERA: `cSlmObj_Field::MoveField @0x1ab92c` reads own real (@0x1ab940),
 * desired = real - target (@0x1ab946/@0x1ab94c), per-axis clamp
 * max(desired, view-realSize) with the negative term zeroed
 * (@0x1ab96a-@0x1ab988 `and r,r,asr#31`), then vtbl+0x2c =
 * `cSlmObj_Field::SetPosition @0x1aafe8` — the field's clamping SetPosition
 * override. The engine scrolls a field by MOVING THE FIELD OBJECT, so the
 * tap axis (children folded from field.real) sees the shift;
 * `GetFieldDrawFinalOffset @0x1ae354` (base slm+0x80/84 + shake slm+0x78 +
 * pan list slm+0x88) is ADDITIVE AT DRAW ONLY — never read by
 * `__InputProc_Collision`. The port keeps `cam` as the host scroll
 * (port screen = origin - cam; 542/542 shipped headers carry x/y 0, fixture
 * `field2.json`), draws children at `real - cam`, taps at `screen + cam`.
 *
 * THE FIELD TAP (job rop6-ui2, `.analysis/rop6/audit/AD-ui2.md`):
 * `cSlmObj_Field::InputProc @0x1acad8` gates visibility ([obj+0x10]) then
 * tails `b.w __InputProc_Collision @0x1ac9ac`, which (1) fetches the touch
 * event ([inputMgr+0x80] vtbl+0x28, index 10 @0x1aca02-@0x1aca0c — the point
 * is the s16 pair at event+0x14/+0x16 @0x1aca14/@0x1aca18), (2) calls
 * `this->vtable+0x20 = cSlmObj_ContainerBase::HitTest @0x1aaf58` on the
 * field, (3) on r0 >= 0 resolves the uid through `FindChildObject @0x1ab7b0`
 * (a map keyed by record uid — node+0x10 key, node+0x14 value), gates
 * `IsHasEvent`, and fires `Event::RunEventScript(GetScriptNumber(hit), 0)`
 * @0x1aca80 -> @0x17799c.
 * `ContainerBase::HitTest @0x1aaf58` walks the child vector (+0x3c..+0x40,
 * TABLE order) and returns the FIRST child whose own vtbl+0x20 (HitTest)
 * returns >= 0 (@0x1aaf74-@0x1aaf82 `blt` continue, else return r0); empty
 * or invisible container -> -1 (@0x1aaf86/@0x1aaf8c).
 * THE TRIGGER CHILD TEST is `cSlmObj_EventableBase::HitTest @0x1ad67c`:
 * gate [obj+0x10] (record flag bit0, @0x1acfd2); the box
 * comes from `cSlmObj_Base::GetRect @0x1ad438` = the child's REAL rect —
 * runtime +0x28/+0x2c/+0x30/+0x34 — at the shipped zoom-100 census that is
 * `real = desired * zoom / 100` truncating (@0x1ad3ae-@0x1ad3ca), i.e. the
 * record x/y/w/h; the test PADS the box by 15 px on every axis:
  * `x-15 < x0+w AND x0 < x+15` (@0x1ad69e `sub.w r6,#0xf` / @0x1ad6aa
 * `adds r6,#0xf`, y at @0x1ad6b2/@0x1ad6be) — a finger, not a pixel; on hit
 * it returns `u16 [record+0x0e]` = the uid (@0x1ad6c4-@0x1ad6c6).
 * SPRITES DO NOT SHARE IT — `cSlmObj_Sprite::HitTest @0x1adfd4` overrides
 * vtbl+0x20 (P6-AH, retiring `rop6-field-sprite-hit-rect-approx`): visible
 * gate [obj+0x10] (@0x1adfe0); THEN `cSlmObj_Sprite::IsUseFrameDraw
 * @0x1adbd0` — `[data] flag bit8` (`ubfx r0,r0,#8,#1` @0x1adbd6) — and a
 * SET bit8 returns -1 outright (@0x1adfea `cmp r0,#0; bne @0x1ae056`;
 * shipped: bit8 on 0 of 2,451 sprite children, fixture `field2.json`);
 * then [obj+0x48] (the live `cGameSprite`, new'd at @0x1adc44) null -> -1
 * (@0x1adff0); then the point's ±15 pad band (@0x1adffe/@0x1ae002/
 * @0x1ae008/@0x1ae00c) is tested against `own real position + AREA RECT`,
 * the position from `GetPosition @0x1ad35c` (@0x1ae010) and the rect from
 * `__GetCollistionArea @0x1adf54` probing box INDEXES 0, 1, 2 (`mov r1, r4`
 * before `adds r4, #1`, loop ends at `cmp r4, #3` `@T 0x203e9c-@0x203ed2` /
 * `@O 0x1ae01c-@0x1ae054`; `GetAreaData @0x1c3654` rejects `idx > 2`, probing
 * cut bytes `+9/+10/+11` in order — see `roP6FieldSpriteAreas`). THE PRODUCER:
 * `cGameSprite::GetAreaData(int) @0x1c3648` resolves the CURRENT frame's
 * area table — `[sprite+4]>>15` set fails (@0x1c3650-5c; the field sprite's
 * motion is stored DIRECT as the data index via
 * `cSlmObj_Sprite::SetSpriteAction @0x1adcd1 -> SetActionIndex @0x1c337c`
 * @0x1adce4, no action-id lookup), `[sprite+6]` = cut < byte[data+4]
 * (@0x1c366c-@0x1c3678), cut record (16 B) byte +9+idx is the AREA SLOT
 * (@0x1c3682-@0x1c3688, 0xff = none), slot -> rect via
 * `cGameSpriteSetInfo::GetAreaDataOfSpriteSetInfo(int) @0x1c27c4` =
 * `[setInfo+0x1c] + 8*slot`, count-checked against u16 [setInfo+0x34]
 * (@0x1c27ca) — the blob's trailing 8-byte `areas` (4 s16 each) that
 * `parseRoP6SpriteSet` already walks; `__GetCollistionArea` scales each
 * component by Z/100 truncating (@0x1adf72-@0x1adfce, Z =
 * [[obj+0xc]+0x70] @0x1adf82, memset-0 box on miss @0x1adf5c-62). The cut
 * advances BY DRAWING (`cGameSprite::Draw @0x1c35f4 -> bl NextCut
 * @0x1c3640` @0x1c342d) — so multi-cut rows are runtime on the tap axis;
 * the port pins the SAME cut its painter draws (cut 0, the numeric sprite
 * path in scene.js) and flags those rows
 * `rectApprox:'runtime-frame'` (43/2,451 shipped; 302 rows single-cut-exact,
 * 2,106 ship NO cut-0 area and are NEVER hit — was: false record-box hits).
 * `IsHasEvent @0x1ad578`: record flags bit12 (@0x1ad57c `ands #0x1000`) AND
 * `script number != -1` (the mvns/lsrs leg @0x1ad582-@0x1ad586); the script
 * number is `GetScriptNumber @0x1ad58c` = **s32 [record+0x2c]** (Y-endings'
 * +0x2c trigger, verified against the collision proc's own chain). The fire
 * test `cmp r5,#0 / blt` @0x1aca70/@0x1aca88 is SIGNED — only scriptNum >= 0
 * fires (fires id + [ev+4] through RunEventScript, W-story).
 * THE TOUCH DISPATCH BY OBJECT TYPE (P6-BC; vtables read this round —
 * `.analysis/rop6/audit/BC-sprite-taps.md`): `ContainerBase::HitTest @0x1aaf58`
 * walks EVERY child in table order and calls its vtbl+0x20, but only the two
 * EventableBase kinds can ever fire. Type 2 (Base): vtbl+0x20 =
 * `cSlmObj_Base::HitTest @0x1acf54` = `mov.w r0,#-1; bx lr` (never hit), and
 * the Base event legs are constant stubs too (`IsHasEvent @0x1aaea1` = 0,
 * `GetScriptNumber @0x1aaea5` = -1). Types 0/1 (sub-Field/ClipContainer):
 * vtbl+0x20 = `ContainerBase::HitTest @0x1aaf59` (vtable words @0x933860/
 * @0x9338f0 index 10) — they RECURSE and never self-fire (the container leg
 * returns the descendant uid @0x1aaf74-@0x1aaf82). Types 3/4 (Sprite/Trigger):
 * their own HitTest legs above, and BOTH share EventableBase's event lane
 * verbatim (Sprite vtable @0x933b58 words 25/26 = 0x1ad579/0x1ad58d, Trigger
 * @0x933be0 words 25/26 identical = vtbl+0x5c/+0x60). Shipped: types 0/1/2 =
 * ZERO children on all 542 fields — the view still materialises them (the
 * device constructs them via the factory) with their proven never-fire legs,
 * so a future blob cannot silently gain a trigger-shaped hit.
 * Map/field fire-band pairing (Y-endings' `u32@+0x20`): `Map::ShowField
 * @0x177a94`, after the show, reads `u32 [field record +0x20]` @0x177ad2 and
 * calls `Event::SetScriptOffset(band, 0)` @0x177ad4 -> @0x176460 with bool 0
 * (the raw-leg argument), but only when the caller-armed flag [ev+8] is
 * clear @0x177ac4-@0x177ac6 (trap-1: the guard READS THROUGH, the armed flag
 * suppresses the re-band).
 * THE TOUCH-EFFECT RING — PINNED THIS ROUND (P6-AH, models `rop6-field-
 * touch-ring` formerly named-unmodelled). EVERY processed tap arms it:
 * `cSlmObj_Field::__SetTouchEffectParam(x, y, kind) @0x1ac920` — release the
 * previous [this+0x94] sprite (`blx [spr]+4` @0x1ac934-38), then
 * [this+0x8c] = __aeabi_idiv(100*(x - real.x), [this+0x70]) and
 * [this+0x90] = idiv(100*(y - real.y), Z) — position from
 * `GetPosition @0x1ad35c` @0x1ac948, the ×0x64 @0x1ac946/@0x1ac964, the
 * SIGNED idiv @0x770818 @0x1ac95e/@0x1ac96e (Z==100 restores `x` exactly);
 * then `GameUtilDraw::SetSprite @0x19fdc0` (the LoadEffSpr-family pool
 * allocator) with SET 0x87 = 135 (@0x1ac97e `movs r1,#0x87`), MOTION =
 * sxth(kind) (@0x1ac976) -> [this+0x94]. THE KIND from the collision legs:
 * hit && (child vtbl+0x40 = `IsDoorOpened @0x1ad544` — IsDoorObj
 * (vtbl+0x44 = @0x1ad559, u16 [rec+0x48] != 0 @0x1ad55a) AND runtime
 * [obj+0x3c]) && sound-config singleton gates (s8 [+0x2a] != -1 AND byte
 * [+0x29] @0x1aca56-@0x1aca62) -> kind 0 @0x1aca64-6c; !door && scriptNum
 * >= 0 -> kind 0 @0x1aca8e-94; !door && no event -> kind 1 @0x1aca9a;
 * sound gates fail -> kind 2 @0x1acaa8; MISS -> kind r7 == 1 @0x1acabc
 * (r7 is the phase gate [input+0x80] vtbl+0x60 == 1 @0x1ac9d6, read
 * through). DRAW: `cSlm::DrawTouchEffect @0x1ae250 -> b.w
 * cSlmObj_Field::DrawTouchEffect @0x1ab658`: gates visible && [this+0x94]
 * (@0x1ab662/@0x1ab66a); cut = `cGameSprite::GetCutCount @0x1c35c8` (byte
 * [data+4] of the CURRENT frame data @0x1c35d4-@0x1c35e4); screen =
 * real + div100(Z * [+0x8c]/...) — `GetTouchEffectPosition_ScreenBased
 * @0x1acb10` arithmetic @0x1ab688-@0x1ab6d4, then `DrawSprite @0x19ff10`
 * @0x1ab6de with the zero blit-fx struct; kind != 2 plays the cursor
 * sound/extra leg (`Item::DrawItemCursor @0x14ddbc` @0x1ab700,
 * (x, y, 100)); LIFE: after the draw `cmp cutCount-1, [spr+6]; bgt keep`
 * @0x1ab704-06, else RELEASE (`blx [spr]+4` @0x1ab70e-12) and
 * [this+0x94] = 0 @0x1ab716 — the cut advances each draw (NextCut inside
 * `cGameSprite::Draw @0x1c35f4`), duration 0 on all shipped set-135 cuts
 * (fixture) -> one cut per frame -> ring lifetime = cutCount frames per
 * kind: set 135 data[0]/[1]/[2] ship 12/12/24 cuts (real bytes), so kinds
 * 0/1 ring 12 frames, kind 2 rings 24.
 */

import { PackError } from '../../../platform/primitives/errors.js';

function rop6FieldError(kind, message, info) {
  return new PackError('ROP6_FIELD', `rop6-field/${kind}: ${message}`, {
    pack: 'rop6',
    kind,
    info: info || {},
    detail: info ?? null,
  });
}

// Record constants (offsets by address, sizes by the 542-blob walk).
export const ROP6_SLM_FIELD_COUNT = 542; // 0.bin u32@0 (LoadResourceData @0x1af740)
export const ROP6_SLM_NAMES_OFF = 2176; // 0.bin u32@4+count*4 -> mgr+0xc (@0x1af78e)
export const ROP6_FIELD_HEADER = 0x30; // child table lives at +0x30 (@0x1ab19a)
export const ROP6_FIELD_TYPE = { SubField: 0, ClipContainer: 1, Base: 2, Sprite: 3, Trigger: 4 };
const TYPE_NAMES = ['subfield', 'clipcontainer', 'base', 'sprite', 'trigger'];
export const ROP6_FIELD_FLAG_HIDDEN = 0x00000001; // bit0 -> obj+0x10 = !bit0 (@0x1acfd2)
export const ROP6_FIELD_FLAG_EVENT = 0x00001000; // bit12: IsHasEvent @0x1ad57c (ands #0x1000)
export const ROP6_FIELD_TAG = 0x9000; // u16 tag seen in flags high halves (@0x1ae300 gate uses bit0 only)
/** `cSlmObj_EventableBase::HitTest` pads the child box by this many px on
 *  every axis: x-15 < x0+w and x0 < x+15 (@0x1ad69e sub.w #0xf / @0x1ad6aa
 *  adds #0xf; y @0x1ad6b2/@0x1ad6be). A finger, not a pixel. */
export const ROP6_FIELD_HIT_PAD = 15;
/** The trigger's fire-script number is s32 [record+0x2c] — `GetScriptNumber
 *  @0x1ad58c` (`ldr r0,[data,#0x2c]`); -1 = none (the `mvns/lsrs` leg of
 *  `IsHasEvent @0x1ad578`). */
export const ROP6_FIELD_SCRIPTNUM_OFF = 0x2c;
/** The map record's fire band is u32 [field record+0x20] — `Map::ShowField`
 *  reads it @0x177ad2 and hands it to `Event::SetScriptOffset @0x176460`
 *  (bool 0 @0x177ad0) when the armed flag [ev+8] is clear (@0x177ac6). */
export const ROP6_FIELD_FIREBAND_OFF = 0x20;
/** `cSlmObj_Sprite::IsUseFrameDraw @0x1adbd0`: record flag bit8 (`ubfx #8,#1`
 *  @0x1adbd6) — a set bit makes `cSlmObj_Sprite::HitTest @0x1adfd4` return -1
 *  outright (@0x1adfea). Shipped: 0 of 2,451 sprite children (fixture). */
export const ROP6_FIELD_FLAG_FRAME_DRAW = 0x00000100;
/** Runtime field zoom ([field+0x70]) — ctor writes the CONSTANT 100
 *  (@0x1ab5c6); the record's +0x10 word is never copied into it. */
export const ROP6_FIELD_ZOOM_DEFAULT = 100;
/** Touch-effect ring art: `cSlmObj_Field::__SetTouchEffectParam @0x1ac920`
 *  allocates set 0x87 = 135 (@0x1ac97e) with motion = sxth(kind) (@0x1ac976). */
export const ROP6_FIELD_TOUCH_SET = 0x87;
/** Ring kinds from the collision legs (@0x1aca64-@0x1acabc): 0 object hit,
 *  1 miss/no-event, 2 door-opened-with-sound-gates-fail. */
export const ROP6_FIELD_TOUCH_KIND = Object.freeze({ Object: 0, Miss: 1, SoundlessDoor: 2 });

/** Signed division by 100 truncating toward zero — the engine's
 *  `smull 0x51eb851f / asr / rsb` pair everywhere it scales percents
 *  (`ReflashRealAreaImp @0x1ad392-@0x1ad3a8` and friends). */
export function roP6Div100(n) {
  return Math.trunc(n / 100);
}

/** One child's REAL rect, exactly `ReflashRealAreaImp @0x1ad368` computes it
 *  for a child of a field (see module header for the full leg map).
 *  @param {{x,y,w,h,zoom}} child record fields (origin + element zoom E)
 *  @param {{x,y}} fieldReal the field's live real position (@0x1ad35c reads)
 *  @param {{x,y}} fieldOrigin the field's record origin (`GetOriginPosition @0x1ad314`)
 *  @param {number} Z runtime field zoom ([field+0x70]) */
export function roP6FieldRealRect(child, fieldReal, fieldOrigin, Z) {
  const z = Z > 0 ? Z : ROP6_FIELD_ZOOM_DEFAULT;
  const scaled = { x: roP6Div100(child.x * z), y: roP6Div100(child.y * z), w: roP6Div100(child.w * z), h: roP6Div100(child.h * z) };
  if ((child.zoom | 0) === 100) {
    // @0x1ad3dc beq -> @0x1ad422/@0x1ad414: add the parent's REAL position raw.
    return { x: scaled.x + fieldReal.x, y: scaled.y + fieldReal.y, w: scaled.w, h: scaled.h };
  }
  // @0x1ad3de-@0x1ad41a: X re-anchors about the parent's SCALED origin,
  // Y adds the parent's raw real.y — the engine's own asymmetry (@0x1ad416).
  const resx = fieldReal.x - roP6Div100(fieldOrigin.x * z);
  return {
    x: scaled.x + roP6Div100((child.zoom | 0) * resx), // @0x1ad402 mul, @0x1ad406 /100
    y: scaled.y + fieldReal.y, // @0x1ad414-@0x1ad41a
    w: scaled.w,
    h: scaled.h,
  };
}

/** Recompute every object's REAL rect from the record + runtime zoom — the
 *  port's `ReflashRealArea` recursion (SetPosition -> vtbl+0x30 @0x1acf66;
 *  ContainerBase::ReflashRealArea @0x1aaf95 walks the child vector).
 *  The field's own real.x/y is the RAW desired value ([field+8] == 0
 *  beq-exit @0x1ad3aa; real.w/h are scaled @0x1ad3a2/@0x1ad3a8). */
export function roP6FieldReflash(view) {
  const z = view.zoom > 0 ? view.zoom : ROP6_FIELD_ZOOM_DEFAULT;
  const h = view.header;
  view.real = { x: h.x, y: h.y, w: roP6Div100(h.w * z), h: roP6Div100(h.h * z) };
  for (const o of view.objects) {
    o.real = roP6FieldRealRect(o, view.real, { x: h.x, y: h.y }, z);
  }
  return view;
}

/** `cSlmObj_Field::SetZoomValue @0x201768` (THEATER) — integer percent,
 *  rejected when v <= 0 (@0x20176c), floored to max(v, 100) (@0x201788-
 *  @0x20178e `subs/and asr#31/subs`; [this+0x6c] = Z/100 rides along
 *  @0x20179a-0x20179e), then vtbl+0x30 reflash (@0x2017a4). Zoom-IN only:
 *  Z stays in [100, inf). */
export function roP6FieldSetZoom(view, v) {
  const iv = v | 0;
  if (iv <= 0) return false;
  view.zoom = Math.max(iv, 100);
  roP6FieldReflash(view);
  return true;
}

/** `cSlmObj_Field::SetZoomFactor(float) @0x20166c` (THEATER) — rejects
 *  f <= 0 (@0x20167a), floored to max(f, [this+0x68] = 1.0f) (@0x201680-
 *  @0x201690 `vcmp/it gt`), Z = int(0.5f + f*100.0f) (@0x201698-@0x2016a4),
 *  reflash (@0x2016aa). The percent/factor sync keeps Z >= 100. */
export function roP6FieldSetZoomFactor(view, f) {
  if (!(f > 0)) return false;
  const clamped = f < 1 ? 1 : f;
  view.zoom = Math.trunc(0.5 + clamped * 100);
  roP6FieldReflash(view);
  return true;
}

function dvOf(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Parse the shared `slm.png` index child (`0.bin`). */
export function parseRoP6SlmIndex(bytes) {
  const dv = dvOf(bytes);
  const count = dv.getUint32(0, true);
  if (count * 4 + 8 > bytes.length) {
    throw rop6FieldError('index', `count ${count} overruns ${bytes.length} B`, { count });
  }
  const ids = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) ids[i] = dv.getUint32(4 + i * 4, true);
  const namesOff = dv.getUint32(4 + count * 4, true);
  if (namesOff > bytes.length) {
    throw rop6FieldError('index', `namesOff ${namesOff} past EOF ${bytes.length}`, { namesOff });
  }
  return { count, ids, namesOff, names: bytes.subarray(namesOff) };
}

/** [p6-ID] The staged directory of the slm container children (`0.bin` +
 *  `1_<index>.bin`), relative to an asset root. */
export const ROP6_SLM_DIR = 'blobs/slm.png';

/**
 * [p6-ID] THE map-id -> record-file resolver, built from the shipped index
 * `0.bin` (see THE INDEX above for the THEATER cites). Mirrors the device:
 * the blob of child index i is keyed by ids[i] (`LoadFieldData @0x2057b0`,
 * key @0x2057d6; the FIRST index of a repeated id wins — a later duplicate is
 * freed @0x205800), and a map id is found by key (`cSlm::CreateField
 * @0x2048a8`). Never guesses a file:
 *  - `fileOf(id)` -> `{ id, index, file: '1_<index>.bin', path:
 *    'blobs/slm.png/1_<index>.bin' }`, or `{ refusal: 'rop6-slm-id-absent:<id>',
 *    why, cite }` for an id no index carries (shipped: exactly 312 inside
 *    0..542 — CreateField returns NULL @0x20494a), or
 *    `rop6-slm-id-invalid:<v>` for a non-integer;
 *  - `indexOf(id)` -> the index or -1;
 *  - `idOf(index)` -> ids[index], or -1 for an index outside the table (the
 *    blob LoadFieldData frees @0x2057b8/@0x2057c4) or a duplicate that lost
 *    the key (@0x205800);
 *  - `bytes` -> the 0.bin image itself (shared by the H-CE10 feed's names read).
 * Throws RoP6FieldError('index') only for a malformed 0.bin (fail-closed at
 * construction, like parseRoP6SlmIndex); the lookups never throw.
 */
export function createRoP6SlmResolver(indexBytes) {
  if (!(indexBytes instanceof Uint8Array) || indexBytes.byteLength < 8) {
    throw rop6FieldError('index', `slm 0.bin needs a Uint8Array of >= 8 bytes (got ${indexBytes instanceof Uint8Array ? `${indexBytes.byteLength} B` : typeof indexBytes})`, {});
  }
  const idx = parseRoP6SlmIndex(indexBytes);
  const byId = new Map();
  for (let i = 0; i < idx.count; i += 1) {
    if (!byId.has(idx.ids[i])) byId.set(idx.ids[i], i); // insertion order 0..count-1; a repeated key is freed @0x205800
  }
  const indexOf = (id) => (Number.isInteger(id) && byId.has(id) ? byId.get(id) : -1);
  const idOf = (index) => {
    if (!Number.isInteger(index) || index < 0 || index >= idx.count) return -1; // freed @0x2057b8 / @0x2057c4
    const id = idx.ids[index];
    return byId.get(id) === index ? id : -1; // the losing duplicate never enters the tree (@0x205800)
  };
  const fileOf = (id) => {
    if (!Number.isInteger(id)) {
      return { id, refusal: `rop6-slm-id-invalid:${String(id)}`, why: 'a map id is an integer key (the data-tree key compare @0x2048f2-@0x2048f4)' };
    }
    const index = indexOf(id);
    if (index < 0) {
      return {
        id,
        refusal: `rop6-slm-id-absent:${id}`,
        why: `0.bin lists no child index carrying id ${id} (shipped: ids[i] = i below index 312 and i + 1 from it, so id 312 and every id outside 0..542 have no record); the device has no data node for it`,
        cite: 'cSlm::CreateField @0x2048a8 misses the key (@0x2048e8-@0x204914) and returns NULL (@0x20494a)',
      };
    }
    const file = `1_${index}.bin`;
    return { id, index, file, path: `${ROP6_SLM_DIR}/${file}` };
  };
  return Object.freeze({
    count: idx.count,
    ids: idx.ids,
    namesOff: idx.namesOff,
    bytes: indexBytes, // [p6-SFB] INT2(c): the shared 0.bin image (the H-CE10 feed reads its names pool off the SAME retrying lane, never a second one-shot fetch)
    indexOf,
    idOf,
    fileOf,
  });
}

/**
 * Parse one field record (`1_<index>.bin`; `fieldNo` is the MAP ID it is read
 * as — a label for errors; the caller resolved the file via createRoP6SlmResolver). Returns the header plus every
 * child record (variable size, located by the u16 byte-offset table). Throws
 * RoP6FieldError (never a partial lie) for: short blobs, out-of-order/duplicate
 * table offsets, unknown types, and children that read past EOF.
 */
export function parseRoP6Field(bytes, fieldNo = -1) {
  const dv = dvOf(bytes);
  const tag = (m) => ({ field: fieldNo, ...m });
  if (bytes.length < ROP6_FIELD_HEADER) {
    throw rop6FieldError('short', `field ${fieldNo}: ${bytes.length} B < header`, tag({}));
  }
  const header = {
    at: 0,
    flags: dv.getUint32(0, true),
    visible: (dv.getUint32(0, true) & ROP6_FIELD_FLAG_HIDDEN) === 0, // @0x1acfd2
    x: dv.getInt16(4, true),
    y: dv.getInt16(6, true),
    w: dv.getUint16(8, true),
    h: dv.getUint16(10, true),
    type: dv.getUint16(12, true),
    uid: dv.getUint16(14, true),
    zoom: dv.getUint32(16, true), // element zoom (field usually 100)
    childCount: dv.getUint32(20, true),
    parentOrClip: dv.getUint32(24, true),
    word1c: dv.getUint32(28, true),
    fireBand: dv.getUint32(32, true), // u32@+0x20: ShowField arms [ev+4] with it (@0x177ad2 -> @0x176460)
    nameOff: dv.getInt32(40, true), // s32: -1 = none (@0x1ab170)
    descOff: dv.getInt32(44, true),
    tableAt: 0x30,
  };
  if (header.type !== ROP6_FIELD_TYPE.SubField) {
    throw rop6FieldError('type', `field ${fieldNo} header type ${header.type} (want 0)`, tag({ type: header.type }));
  }
  const tableEnd = header.tableAt + header.childCount * 2;
  if (tableEnd > bytes.length) {
    throw rop6FieldError('table', `field ${fieldNo}: ${header.childCount} children overrun EOF`, tag({}));
  }
  const offs = [];
  for (let i = 0; i < header.childCount; i += 1) offs.push(dv.getUint16(header.tableAt + i * 2, true));
  const children = [];
  for (let i = 0; i < offs.length; i += 1) {
    const at = offs[i];
    const end = i + 1 < offs.length ? offs[i + 1] : bytes.length;
    if (at < ROP6_FIELD_HEADER || at > end || end - at < 16) {
      throw rop6FieldError('child', `field ${fieldNo} child ${i}: bad range [${at},${end})`, tag({ at }));
    }
    const type = dv.getUint16(at + 12, true);
    if (type > 4) {
      throw rop6FieldError('childtype', `field ${fieldNo} child ${i}@${at}: type ${type} outside factory 0..4 (@0x1acdae)`, tag({ at, type }));
    }
    const rec = {
      at,
      size: end - at,
      flags: dv.getUint32(at, true),
      visible: (dv.getUint32(at, true) & ROP6_FIELD_FLAG_HIDDEN) === 0,
      x: dv.getInt16(at + 4, true),
      y: dv.getInt16(at + 6, true),
      w: dv.getUint16(at + 8, true),
      h: dv.getUint16(at + 10, true),
      type,
      typeName: TYPE_NAMES[type],
      uid: dv.getUint16(at + 14, true),
      zoom: dv.getUint32(at + 16, true),
    };
    if (type === ROP6_FIELD_TYPE.Sprite) {
      if (at + 0x50 > end) {
        throw rop6FieldError('sprite', `field ${fieldNo} child ${i}@${at}: ${end - at} B < sprite tail`, tag({ at }));
      }
      rec.setNo = dv.getUint32(at + 0x4c, true); // @0x1adc08
      rec.motion = dv.getUint32(at + 0x50, true); // @0x1adc0a
      if (at + 0x5e <= end) rec.field5c = dv.getUint16(at + 0x5c, true); // @0x1adc60
    }
    if (type === ROP6_FIELD_TYPE.Sprite || type === ROP6_FIELD_TYPE.Trigger) {
      // cSlmObj_EventableBase lane: IsHasEvent @0x1ad578 (flags bit12 AND
      // scriptNum != -1) + GetScriptNumber @0x1ad58c (s32 record+0x2c).
      rec.eventFlag = (rec.flags & ROP6_FIELD_FLAG_EVENT) !== 0;
      rec.scriptNum = at + ROP6_FIELD_SCRIPTNUM_OFF + 4 <= end ? dv.getInt32(at + ROP6_FIELD_SCRIPTNUM_OFF, true) : null;
      rec.hasEvent = rec.scriptNum === null ? null : rec.eventFlag && rec.scriptNum !== -1;
      // IsDoorObj @0x1ad559: u16 [record+0x48] != 0 (the door lane of
      // __InputProc_Collision's ring-kind gate @0x1aca4c-@0x1aca6c).
      rec.doorId = at + 0x4a <= end ? dv.getUint16(at + 0x48, true) : null;
    }
    if (type === ROP6_FIELD_TYPE.Sprite) {
      // IsUseFrameDraw @0x1adbd0: record flags u32 bit8 @0x1adbd6 (`ubfx #8,#1`).
      rec.frameDraw = (rec.flags & ROP6_FIELD_FLAG_FRAME_DRAW) !== 0;
    }
    children.push(rec);
  }
  return { header, children, size: bytes.length };
}

/**
 * Live view model (the port's `cSlmObj_Field`): parsed record + camera + one
 * runtime object per child. `switchBits` (optional) is a bit-test callback
 * (GameSwitch lane): children can be additionally hidden by save state — the
 * engine applies that in SetSwitchData_bySelfInfo @0x1acfd4/@0x1ad7c5 via
 * vtbl+0x38; without a callback the raw record visibility stands.
 */
export function createRoP6FieldView(bytesOrParsed, opts = {}) {
  const parsed = bytesOrParsed instanceof Uint8Array ? parseRoP6Field(bytesOrParsed, opts.fieldNo ?? -1) : bytesOrParsed;
  const viewW = opts.viewW ?? 1280;
  const viewH = opts.viewH ?? 768;
  const objects = [];
  for (const c of parsed.children) {
    // [p6-BC] every factory kind materialises (the device constructs all five
    // via the tbb @0x1acdb0 and walks them all in ContainerBase::HitTest
    // @0x1aaf58) — but only the two EventableBase kinds carry the event lane.
    // Type 2 (Base): HitTest stub -1 @0x1acf54, event stubs @0x1aaea1/@0x1aaea5.
    // Types 0/1 (sub-Field/ClipContainer): container recurse @0x1aaf59, never
    // self-fire. Shipped: 0/0/0 children of these kinds on all 542 fields.
    const eventable = c.type === ROP6_FIELD_TYPE.Sprite || c.type === ROP6_FIELD_TYPE.Trigger;
    objects.push({
      uid: c.uid,
      type: c.type,
      kind: c.typeName,
      at: c.at,
      x: c.x,
      y: c.y,
      w: c.w,
      h: c.h,
      zoom: c.zoom, // record +0x10 element zoom E — child HitTest/fold only
      frameDraw: c.frameDraw === true, // sprite flag bit8 (@0x1adbd6) — never hittable
      doorId: c.doorId ?? null, // u16 rec+0x48 (IsDoorObj @0x1ad559)
      visible: c.visible,
      setNo: c.setNo ?? null,
      motion: c.motion ?? null,
      eventFlag: eventable && (c.flags & ROP6_FIELD_FLAG_EVENT) !== 0, // IsHasEvent bit @0x1ad57c (EventableBase only)
      scriptNum: eventable ? (c.scriptNum ?? null) : null, // s32 rec+0x2c, GetScriptNumber @0x1ad58c (Base stub = -1)
      dispatch: c.type === ROP6_FIELD_TYPE.Sprite
        ? 'sprite-area' // cSlmObj_Sprite::HitTest @0x1adfd4
        : c.type === ROP6_FIELD_TYPE.Trigger
          ? 'trigger-rect' // cSlmObj_EventableBase::HitTest @0x1ad67c
          : c.type === ROP6_FIELD_TYPE.Base
            ? 'never-base-stub' // cSlmObj_Base::HitTest @0x1acf54 = -1, proven
            : 'subfield-recurse-unmodelled', // vtbl+0x20 = ContainerBase::HitTest @0x1aaf59; zero shipped
      real: null, // filled by roP6FieldReflash below
    });
  }
  // Initial camera: MoveField semantics with target = screen centre
  // (@0x1ab940-@0x1ab988): desired = clamp(fieldW - viewW, 0, ...) style.
  const cam = {
    x: clampRoP6Cam(0, parsed.header.w, viewW),
    y: clampRoP6Cam(0, parsed.header.h, viewH),
  };
  const pan = { pts: [], count: 0, step: 0 }; // slm+0x88/0x8c/0x8e (@0x1ae304)
  const shake = { on: false, x: 0, y: 0 }; // slm+0x78 (+0xc gate, +0x4/+0x8 offsets)
  // [field+0x70]: the ctor constant 100 (@0x1ab5c6) — the field record's own
  // +0x10 is NEVER copied into it (cSlmObj_Field::InitSlmObject @0x1ab161 reads
  // +0x28/+0x2c and the +0x30 table only); headerZoom keeps the data word.
  const view = {
    parsed,
    header: parsed.header,
    headerZoom: parsed.header.zoom,
    objects,
    cam,
    pan,
    shake,
    zoom: ROP6_FIELD_ZOOM_DEFAULT,
    sprites: opts.sprites || null, // setNo -> parsed set (live sprite rects)
    lastTouch: null, // field+0x8c/0x90 remain valid after the sprite expires
    touchEffect: null, // field+0x94
    viewW,
    viewH,
  };
  roP6FieldReflash(view);
  return view;
}

function clampRoP6Cam(desired, fieldSize, viewSize) {
  // MoveField @0x1ab964-@0x1ab978: extra = size - screen; value clamped so the
  // window stays inside; when the field is smaller than the view the extra is
  // forced to 0 (`and r,r,asr#31` @0x1ab974/@0x1ab984).
  const extra = fieldSize > viewSize ? fieldSize - viewSize : 0;
  let v = desired;
  if (v < 0) v = 0;
  if (v > extra) v = extra;
  return v;
}

/** `cSlm::SetFieldDrawOffsetList @0x1ae304`: install a pan list (entries of
 *  8 bytes = {x,y} s32), one entry consumed per step; n<=0 or null = clear. */
export function roP6FieldSetPanList(view, pts, n) {
  if (!(n > 0) || !Array.isArray(pts)) {
    view.pan = { pts: [], count: 0, step: 0 };
    return false;
  }
  view.pan = { pts: pts.slice(0, n), count: n, step: 0 };
  return true;
}

/** Advance the pan list one DRAW (GetFieldDrawFinalOffset @0x1ae3a4: step++
 *  per frame; frees when step reaches count @0x1ae3b2). Returns {x,y} to add
 *  this frame. */
export function roP6FieldStepPan(view) {
  const { pan } = view;
  if (!pan.pts.length || !(pan.step < pan.count)) return { x: 0, y: 0 };
  const p = pan.pts[pan.step];
  pan.step += 1;
  if (!(pan.step < pan.count)) view.pan = { pts: [], count: 0, step: 0 };
  return { x: p[0] | 0, y: p[1] | 0 };
}

/** `cSlmObj_Field::MoveField`-style camera focus (clamped; @0x1ab92c,
 *  clamp window @0x1ab964-@0x1ab988): the camera centres the viewport on
 *  (tx,ty) and is kept inside [0, field - view] per axis (0 when the field is
 *  smaller than the viewport). MoveField reads the field's own REAL rect
 *  (@0x1ab940), so the clamp window is the SCALED `view.real.w/h` (the
 *  ReflashRealAreaImp fold at the runtime zoom >= 100), never the unscaled
 *  record header; a view without a flashed real rect (a bare {header, cam}
 *  probe) falls back to the header box, which is the real box at zoom 100. */
export function roP6FieldCameraFocus(view, tx, ty) {
  const fw = view.real && Number.isFinite(view.real.w) ? view.real.w : view.header.w;
  const fh = view.real && Number.isFinite(view.real.h) ? view.real.h : view.header.h;
  view.cam.x = clampRoP6Cam(tx - view.viewW / 2, fw, view.viewW);
  view.cam.y = clampRoP6Cam(ty - view.viewH / 2, fh, view.viewH);
  return { ...view.cam };
}

/** Deterministic shake injection (the engine's shake lives at slm+0x78, see
 *  the module header; the port models it as a host-supplied offset). */
export function roP6FieldSetShake(view, on, x = 0, y = 0) {
  view.shake = { on: !!on, x: x | 0, y: y | 0 };
}

/** Final per-draw camera = base + shake + pan (@0x1ae354). Pure. */
export function roP6FieldDrawOffset(view, panStep) {
  const p = panStep || { x: 0, y: 0 };
  return {
    x: view.cam.x + (view.shake.on ? view.shake.x : 0) + p.x,
    y: view.cam.y + (view.shake.on ? view.shake.y : 0) + p.y,
  };
}

/**
 * Project the field view into scene-composer ops (pure). `opts.sprites` (or
 * `view.sprites`) maps sprite-setNo -> the parsed set (parseRoP6SpriteSet);
 * image dims resolve via the composer deps. Children draw at their REAL
 * position (the pinned fold, `roP6FieldReflash`) minus the cam + the draw
 * pan, TABLE order (ContainerBase::Draw walks the vector, push order
 * @0x1acdcd == table order). Triggers never draw (their runtime has no
 * vtbl+0x14 art path; `cSlmObj_Base::Draw @0x1acf48` is the empty stub).
 * A live touch-effect ring (`view.touchEffect`, @0x1ac920) emits LAST —
 * screen-anchored, the cam NOT applied (DrawTouchEffect paints at the
 * stored screen point, @0x1ab6c8-@0x1ab6d4). Returns ops:
 *   {op:'field-sprite', setNo, imageSetNo, motion, x, y, uid, zoom}
 *   {op:'field-sprite', ring:true, set:135, motion:kind, x, y, cut, frames}
 */
export function roP6FieldSceneOps(view, opts = {}) {
  const ops = [];
  const off = opts.pan || { x: 0, y: 0 };
  const zoom = view.zoom > 0 ? view.zoom : ROP6_FIELD_ZOOM_DEFAULT;
  for (const o0 of view.objects) {
    if (o0.kind !== 'sprite') continue;
    const o = roP6FieldLiveObject(o0, opts.live); // [p6-FA] the runtime object (op122/123/124), not the record
    if (!o.visible) continue; // obj+0x10 gate @0x1aaef4
    if (typeof opts.isVisible === 'function' && !opts.isVisible(o)) continue;
    const set = opts.sprites ? opts.sprites.get(o.setNo) : (view.sprites ? view.sprites.get(o.setNo) : null);
    if (!set) continue; // silent skip (uncached set) — never a crash
    ops.push({
      op: 'field-sprite',
      uid: o.uid,
      at: o.at,
      set: o.setNo,
      setNo: o.setNo,
      imageSetNo: set.header.imageSetNo,
      motion: o.motion,
      cut: Number.isInteger(o.cut) ? o.cut : 0, // [p6-FAN] the live cut (cGameSprite::Draw paints [spr+6] @0x24de30); record path = 0
      alpha: Number.isFinite(o.alpha) ? o.alpha : 100, // [p6-FAN] the live [obj+0x50] alpha (100 = opaque)
      fade2: o.fade2 || null, // [p6-FAN] the in-flight kind-2 layer {motion,cut,alpha} or null
      // Draw anchor = the child's REAL position (ReflashRealAreaImp fold),
      // scrolled by the host cam; the field's draw offset is ADDITIVE
      // (@0x1ab288-@0x1ab28e GetPosition + offset via SetPosition vtbl+0x30).
      x: (o.real ? o.real.x : o.x) - view.cam.x + off.x,
      y: (o.real ? o.real.y : o.y) - view.cam.y + off.y,
      zoom,
    });
  }
  const ring = roP6FieldTouchRingOp(view);
  if (ring) ops.push(ring);
  return ops;
}

/**
 * [p6-FA] The child as the device holds it NOW. The record only SEEDS the
 * runtime object (the visible byte [obj+0x10] from flag bit0; the action index
 * from rec+0x50 through SetActionIndex @0x203b10 in __InitSlmObject_byResource
 * @0x203a5c, THEATER); script ops 122/123/124 then change it in place
 * (`cSlmObj_Sprite::ChangeMotion @0x203b70`: Show(0/1) = `strb r1,[r0,#0x10]`
 * in cSlmObj_Base::Show @0x200d00; SetSpriteAction(b) -> cGameSprite::
 * SetActionIndex @0x24db94). Draw and HitTest read that runtime object:
 * HitTest @0x203e54 gates on `ldrb r3,[r0,#0x10]` @0x203e5a and its areas come
 * from GetAreaData @0x24de60, which reads the LIVE action index `ldrh
 * [spr,#4]` @0x24de68. `live(o)` -> {visible?: boolean|null, motion?:
 * integer|null, cut?: integer|null, alpha?: number|null, fade2?: object|null}
 * | null — a null/absent field keeps the record value. [p6-FAN] `cut` is the
 * live [spr+6] (GetAreaData reads the CURRENT cut @0x24de80-@0x24de84; Draw
 * paints it @0x24de30), `alpha` the live [obj+0x50], `fade2` the in-flight
 * kind-2 layer {motion, cut, alpha} or null. Returns `o` itself when nothing
 * differs (pure).
 */
export function roP6FieldLiveObject(o, live) {
  const lv = typeof live === 'function' ? live(o) : null;
  if (!lv) return o;
  const visible = typeof lv.visible === 'boolean' ? lv.visible : o.visible;
  const motion = Number.isInteger(lv.motion) ? lv.motion : o.motion;
  const cut = Number.isInteger(lv.cut) ? lv.cut : o.cut;
  const alpha = Number.isFinite(lv.alpha) ? lv.alpha : o.alpha;
  const fade2 = lv.fade2 !== undefined ? lv.fade2 : o.fade2;
  return visible === o.visible && motion === o.motion && cut === o.cut && alpha === o.alpha && fade2 === o.fade2
    ? o
    : { ...o, visible, motion, cut, alpha, fade2 };
}

/**
 * The engine's live sprite hit boxes for one child, EXACTLY
 * `cSlmObj_Sprite::HitTest` will test (THEATER @0x203e54, original @0x1adfd4):
 * own REAL position plus the LIVE-cut area rects of `spriteDatas[motion]`
 * ([p6-FAN] the cut o.cut, default 0), each scaled by Z/100 truncating
 * (`__GetCollistionArea @0x203dd4`). [p6-FA]
 * CORRECTED probe order: HitTest calls __GetCollistionArea with idx 0, 1, 2
 * (`mov r4,r6` = 0 @0x203e7c, `mov r1,r4` @0x203e9c BEFORE `adds r4,#1`
 * @0x203ea2, `cmp r4,#3; bne` @0x203ed2; the original loop @0x1ae01c-@0x1ae054
 * is the same) and GetAreaData reads the area slot at cut byte +9+idx
 * (`adds r1,r2,r1; ldrb r1,[r1,#9]` @0x24de9a-@0x24de9c over the cut records
 * kept IN PLACE, SetSpriteDataInfo @0x24b822/@0x24b840; 0xff = none
 * @0x24de9e; idx > 2 fails @0x24de6c). So the slots are cut bytes +9, +10,
 * +11 in that order — the port used to probe only +10/+11 (byte +9 names an
 * area on 125 of 34,665 shipped cuts, 30 of them on eventable field children).
 * @param {{get(k)->parsed}} [sprites] setNo -> parseRoP6SpriteSet result
 * @returns {{rects: Array, approx: string|null, reason: string|null}}
 *   `rects` empty = the engine can never hit this row; `approx` explains a
 *   non-exact row ('set-unresolved' | 'runtime-frame' | 'frame-draw' | null).
 */
export function roP6FieldSpriteAreas(o, sprites, Z = ROP6_FIELD_ZOOM_DEFAULT) {
  if (o.kind !== 'sprite') return { rects: [], approx: null, reason: null }; // triggers: real rect
  if (o.frameDraw) {
    // @0x1adfea bne -> @0x1ae056: bit8 set => HitTest returns -1 outright.
    return { rects: [], approx: 'frame-draw', reason: 'rop6-field-sprite-framedraw-untouchable' };
  }
  const z = Z > 0 ? Z : ROP6_FIELD_ZOOM_DEFAULT;
  const set = sprites && typeof sprites.get === 'function' ? sprites.get(o.setNo) : null;
  if (!set || !Array.isArray(set.spriteDatas)) {
    return { rects: [], approx: 'set-unresolved', reason: 'rop6-field-sprite-set-unresolved' };
  }
  const m = (o.motion >>> 0);
  if ((m & 0x8000) !== 0) return { rects: [], approx: null, reason: 'rop6-field-sprite-frame-bit15' }; // @0x1c3652
  const data = set.spriteDatas[m];
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) {
    return { rects: [], approx: null, reason: 'rop6-field-sprite-no-cuts' }; // @0x1c3670/@0x1c3678 fail legs
  }
  const cN = data.cuts[Number.isInteger(o.cut) ? o.cut : 0]; // [p6-FAN] the LIVE cut (GetAreaData reads [spr+6] @0x24de80); record path = 0
  if (!cN) return { rects: [], approx: null, reason: 'rop6-field-sprite-cut-OOR' }; // cut >= cutCount -> return 0 (@0x24de84-@0x24de88)
  const areaCount = set.header && Number.isFinite(set.header.areaCount) ? set.header.areaCount : (set.areas || []).length;
  const rects = [];
  for (const slot of [cN.unknown9, cN.unknown10, cN.unknown11]) { // [p6-FA] cut bytes +9/+10/+11 = GetAreaData idx 0/1/2 (@0x24de9c), probed in that order
    if (slot === 0xff || slot >= areaCount || !set.areas || !set.areas[slot]) continue;
    const raw = set.areas[slot].raw;
    if (!raw || raw.length < 8) continue;
    const s16 = (i) => { const v = raw[i * 2] | (raw[i * 2 + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
    const base = o.real || { x: o.x, y: o.y };
    rects.push({
      x: base.x + roP6Div100(s16(0) * z),
      y: base.y + roP6Div100(s16(1) * z),
      w: roP6Div100(s16(2) * z),
      h: roP6Div100(s16(3) * z),
    });
  }
  // The engine's cut advances BY DRAWING (cGameSprite::Draw -> NextCut
  // @0x1c3640). [p6-FAN] the painter draws the LIVE cut (o.cut) and these
  // rects use it too, so the row is EXACT whenever the animator runs; only the
  // cut-less record path (static composites) keeps the runtime-frame flag.
  const approx = data.cuts.length > 1 && !Number.isInteger(o.cut) ? 'runtime-frame' : null;
  return { rects, approx, reason: rects.length ? null : 'rop6-field-sprite-no-area-rects' };
}

/** `cSlmObj_EventableBase::HitTest @0x1ad67c` per-axis band test: the point is
 *  inside when `p-15 < lo` and `lo < p+15` (the adds/sub.w #0xf legs; trap #1
 *  sweep: there is NO cmp+remap here — the comparisons are plain signed, the
 *  `blt` returns are the engine's own miss legs). Exact box + 15 px pad. */
export function roP6FieldHitBand(x, y, rect, pad = ROP6_FIELD_HIT_PAD) {
  return x - pad < rect.x + rect.w && rect.x < x + pad
    && y - pad < rect.y + rect.h && rect.y < y + pad;
}

/**
 * Field-canvas point -> object, exactly the way `__InputProc_Collision
 * @0x1ac9ac` resolves one: `ContainerBase::HitTest @0x1aaf58` walks the child
 * vector in TABLE ORDER (push order @0x1acdcd == record-table order) and the
 * FIRST child whose own vtbl+0x20 HitTest returns >= 0 wins (@0x1aaf74-0x1aaf82);
 * the returned handle is the record uid `u16[rec+0x0e]` (@0x1ad6c6/@0x1ae062)
 * — NOT an index; `FindChildObject @0x1ab7b0` then maps uid -> runtime object.
 * THE LEAF TESTS differ by kind (P6-AH; P6-BC dispatch table):
 *   - TRIGGER: `EventableBase::HitTest @0x1ad67c` — the child's REAL rect
 *     (GetRect @0x1ad438 reads runtime +0x28..0x34 — `roP6FieldReflash`
 *     computes it from the record + the field's real position + runtime zoom,
 *     `rop6-field-parent-fold-unpinned` retired), 15 px pad per axis.
 *   - SPRITE: `cSlmObj_Sprite::HitTest @0x1adfd4` — visible, NOT frame-draw
 *     (flag bit8 @0x1adbd6, 0 shipped hits), sprite live, then box idx 0, 1,
 *     2 of the live-cut AREA rect (`@T 0x203e9c` probe order, `roP6FieldSpriteAreas`),
 *     same pad. A sprite whose set is not supplied resolves to no-rects with
 *     `rectApprox:'set-unresolved'` — the port then NEVER reports it (an
 *     unproven box is not a hit; a refusal must not crash its caller).
 *   - BASE (type 2): `cSlmObj_Base::HitTest @0x1acf54` is the -1 stub — the
 *     port skips it exactly as the device misses it (P6-BC).
 *   - SUBFIELD/CLIPCONTAINER (types 0/1): vtbl+0x20 is the container recurse
 *     (@0x1aaf59) — never self-fire; the port skips them as
 *     `subfield-recurse-unmodelled` (P6-BC; zero ship on all 542 fields).
 * Visibility gate: [obj+0x10] == record flag bit0 (@0x1acfd2-@0x1acfdc);
 * `opts.isVisible(obj)` layers the save-switch lane (@0x1ad046). [p6-FA]
 * `opts.live(obj)` (roP6FieldLiveObject) applies the op122/123/124 runtime
 * state to a SPRITE child first: its visible byte and the action index whose
 * cut-0 areas the leaf test reads.
 * Returns the FIRST geometrically hit object (event or not — the engine
 * tests geometry first, THEN gates `IsHasEvent @0x1ad578`), or null.
 */
export function roP6FieldHitTest(view, fx, fy, opts = {}) {
  const x = Math.trunc(fx);
  const y = Math.trunc(fy);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const sprites = opts.sprites || view.sprites || null;
  for (const o0 of view.objects) {
    const o = o0.kind === 'sprite' ? roP6FieldLiveObject(o0, opts.live) : o0; // [p6-FA] HitTest @0x203e54 reads the runtime object
    if (!o.visible) continue; // [obj+0x10] @0x1aaf5c-@0x1aaf60 (Container + Eventable both gate it)
    if (typeof opts.isVisible === 'function' && !opts.isVisible(o)) continue;
    if (o.kind === 'sprite') {
      const areas = roP6FieldSpriteAreas(o, sprites, view.zoom);
      if (!areas.rects.length) continue; // engine returns -1 for this child
      let hitRect = null;
      for (const r of areas.rects) { // box idx 0, 1, 2 (@T 0x203e9c / @O 0x1ae01c order)
        if (roP6FieldHitBand(x, y, r)) { hitRect = r; break; }
      }
      if (!hitRect) continue;
      return {
        uid: o.uid,
        at: o.at,
        kind: o.kind,
        rect: { ...hitRect }, // the engine rect that hit (real + scaled area)
        real: { ...o.real }, // own real position/size (@0x1ad35c reads)
        eventFlag: o.eventFlag, // flags bit12 @0x1ad57c
        scriptNum: o.scriptNum, // s32 rec+0x2c @0x1ad58c
        fires: o.eventFlag && o.scriptNum !== null && (o.scriptNum | 0) >= 0 && o.scriptNum !== -1,
        rectApprox: areas.approx, // null | 'runtime-frame' | 'set-unresolved'
      };
    }
    // [p6-BC] the EventableBase rect leg runs for TRIGGERS only: type 2 is the
    // Base::HitTest -1 stub (@0x1acf54) and types 0/1 recurse (@0x1aaf59) —
    // none of them self-fire, so none of them take the rect test.
    if (o.kind !== 'trigger') continue; // dispatch never-base-stub / subfield-recurse-unmodelled
    if (!roP6FieldHitBand(x, y, o.real || o)) continue; // trigger: GetRect @0x1ad438 = real (record box at ctor zoom)
    return {
      uid: o.uid,
      at: o.at,
      kind: o.kind,
      rect: { ...(o.real || o) }, // REAL rect (fold-pinned; == record box shipped)
      real: { ...(o.real || o) },
      eventFlag: o.eventFlag, // flags bit12 @0x1ad57c
      scriptNum: o.scriptNum, // s32 rec+0x2c @0x1ad58c
      fires: o.eventFlag && o.scriptNum !== null && (o.scriptNum | 0) >= 0 && o.scriptNum !== -1,
      rectApprox: null, // trigger: the real rect IS the tested rect, exact
    };
  }
  return null;
}

/**
 * `cSlmObj_Field::__SetTouchEffectParam(x, y, kind) @0x1ac920` — releases the
 * previous ring ([this+0x94] `blx [spr]+4` @0x1ac934-38), stores the arm point
 * in ZOOM-RESTORED FIELD UNITS ([+0x8c] = idiv(100*(x - real.x), Z) @0x1ac948-
 * @0x1ac968, SIGNED __aeabi_idiv @0x770818), and allocates the pool sprite
 * `SetSprite @0x19fdc0 (0x87=135, motion=kind)` @0x1ac976-@0x1ac990.
 * @param {number[]|null} cutCounts life per kind from set 135 data[k].cutCount
 *   (12/12/24 shipped); null = life unknown, the ring persists until re-armed
 *   (named: rop6-field-ring-life-unknown-without-art).
 */
export function roP6FieldSetTouchEffect(view, x, y, kind, cutCounts = null) {
  const z = view.zoom > 0 ? view.zoom : ROP6_FIELD_ZOOM_DEFAULT;
  const real = view.real || { x: 0, y: 0 };
  const ox = (real.x | 0) - (view.cam ? (view.cam.x | 0) : 0);
  const oy = (real.y | 0) - (view.cam ? (view.cam.y | 0) : 0);
  const k = kind | 0;
  const counts = Array.isArray(cutCounts) ? cutCounts : (view.touchArt && Array.isArray(view.touchArt) ? view.touchArt : null);
  const life = counts && Number.isFinite(counts[k]) ? counts[k] | 0 : null;
  view.touchEffect = {
    kind: k, // motion into set 135 (@0x1ac976)
    px: z > 0 ? Math.trunc((100 * ((x | 0) - ox)) / z) : 0, // @0x1ac95e idiv
    py: z > 0 ? Math.trunc((100 * ((y | 0) - oy)) / z) : 0, // @0x1ac96e
    cut: 0, // [spr+6] at arm (SetActionIndex zeroes it @0x1c339c)
    life, // null -> released only by the next arm (@0x1ac92e-38)
  };
  // DrawTouchEffect @T 0x20159e clears only the sprite. Positioning
  // commands with uid -1 still use the last touch in unscaled field units.
  view.lastTouch = { px: view.touchEffect.px, py: view.touchEffect.py };
  return view.touchEffect;
}

/** `cSlmObj_Field::GetTouchEffectPosition_ScreenBased @0x1acb10`: screen =
 *  field.real + div100(Z * [+0x8c|0x90]) (@0x1acb22-@0x1acb5c; DrawTouchEffect
 *  repeats the same arithmetic @0x1ab688-@0x1ab6d4). */
export function roP6FieldTouchScreenPos(view) {
  if (!view.touchEffect) return null;
  const z = view.zoom > 0 ? view.zoom : ROP6_FIELD_ZOOM_DEFAULT;
  const real = view.real || { x: 0, y: 0 };
  const ox = (real.x | 0) - (view.cam ? (view.cam.x | 0) : 0);
  const oy = (real.y | 0) - (view.cam ? (view.cam.y | 0) : 0);
  return {
    x: (ox + roP6Div100(z * view.touchEffect.px)) | 0,
    y: (oy + roP6Div100(z * view.touchEffect.py)) | 0,
  };
}

/** The ring's scene op (drawn by `cSlm::DrawTouchEffect @0x1ae250 ->
 *  @0x1ab658` AFTER the field — screen-anchored, NOT cam-shifted). */
export function roP6FieldTouchRingOp(view) {
  const t = view.touchEffect;
  if (!t) return null;
  const p = roP6FieldTouchScreenPos(view);
  const art = view.sprites ? view.sprites.get(ROP6_FIELD_TOUCH_SET) : null;
  return {
    op: 'field-sprite',
    ring: true, // marker: touch-effect ring, not a map object
    uid: 'touch-ring',
    at: -1,
    set: ROP6_FIELD_TOUCH_SET, // @0x1ac97e
    setNo: ROP6_FIELD_TOUCH_SET,
    imageSetNo: art && art.header ? art.header.imageSetNo : 150, // blob 1_135.bin u32@4 (fixture)
    motion: t.kind, // @0x1ac976 sxth(kind)
    x: p.x,
    y: p.y,
    cut: t.cut,
    frames: t.life,
    zoom: ROP6_FIELD_ZOOM_DEFAULT,
  };
}

/**
 * One DRAW tick of the ring: the engine draws it, THEN releases
 * (`cSlmObj_Field::DrawTouchEffect @0x1ab704`: keep while `cutCount-1 >
 * [spr+6]`; else `blx [spr]+4` release + [this+0x94] = 0 @0x1ab708-@0x1ab716).
 * The cut advances each draw (NextCut inside cGameSprite::Draw @0x1c3640,
 * duration 0 on every shipped set-135 cut -> exactly one cut per frame).
 * @returns the op drawn THIS frame (the release check runs after drawing), or
 *   null when no ring is live.
 */
export function roP6FieldStepTouchEffect(view) {
  const t = view.touchEffect;
  if (!t) return null;
  const op = roP6FieldTouchRingOp(view); // this frame paints
  if (t.life != null && t.cut >= t.life - 1) view.touchEffect = null; // @0x1ab704/@0x1ab716
  else t.cut += 1; // the draw's NextCut tick (@0x1c3640)
  return op;
}

/** cutCounts per kind from the REAL set-135 parse (data[k].cutCount) —
 *  the GetCutCount producer byte [data+4] (@0x1c35e4). null-safe. */
export function roP6FieldTouchCutCounts(set135) {
  if (!set135 || !Array.isArray(set135.spriteDatas)) return null;
  return set135.spriteDatas.map((d) => (d && Number.isFinite(d.cutCount) ? d.cutCount : 0));
}

/** The tap->ring kind mapping of `__InputProc_Collision` (module header).
 *  @param {boolean} doorOpened the runtime `IsDoorOpened @0x1ad544` leg
 *    (u16 rec+0x48 @0x1ad55a && byte [obj+0x3c]) — the port supplies it via
 *    opts.isDoorOpened; default FALSE (the door open-state is game runtime).
 *  @param {boolean} soundEnabled the singleton gates @0x1aca56-@0x1aca62
 *    (s8 [+0x2a] != -1 AND byte [+0x29]) — default TRUE. */
function roP6FieldTouchKind(hit, doorOpened, soundEnabled) {
  if (!hit) return ROP6_FIELD_TOUCH_KIND.Miss; // @0x1acabc kind r7 == 1
  if (doorOpened) {
    // @0x1aca4c-@0x1acaae: doors answer 0 when the sound-config gates pass,
    // else kind 2 (visual-only).
    return soundEnabled ? ROP6_FIELD_TOUCH_KIND.Object : ROP6_FIELD_TOUCH_KIND.SoundlessDoor;
  }
  // !door: scriptNum >= 0 -> kind 0 (@0x1aca8e-94), else kind 1 (@0x1aca9a).
  return hit.fires ? ROP6_FIELD_TOUCH_KIND.Object : ROP6_FIELD_TOUCH_KIND.Miss;
}

/**
 * A screen tap -> the object the engine's collision proc would resolve, with
 * the camera applied the way the port models it (`screen = origin - cam`, the
 * MoveField lane folds field.real into every child's REAL rect — pinned this
 * round, `rop6-field-parent-fold-unpinned` retired): field point = screen +
 * cam. Pan/shake are DRAW-time only (`GetFieldDrawFinalOffset` is never read
 * by `__InputProc_Collision` — it hits the child's REAL rect), so this matches
 * the engine by ignoring them on the tap axis. EVERY processed tap arms the
 * touch-effect ring exactly like the engine does (@0x1aca6c/@0x1aca94/
 * @0x1aca9a/@0x1acaa8/@0x1acabc) — in SCREEN coordinates, which is what the
 * event carries (@0x1aca14/@0x1aca18).
 */
export function roP6FieldTapResolve(view, pt, opts = {}) {
  const screen = { x: (pt.x | 0), y: (pt.y | 0) };
  const hit = roP6FieldHitTest(view, screen.x + view.cam.x, screen.y + view.cam.y, opts);
  if (!hit) {
    if (opts.armTouchEffect !== false) {
      roP6FieldSetTouchEffect(view, screen.x, screen.y, ROP6_FIELD_TOUCH_KIND.Miss,
        opts.touchCutCounts || (view.sprites ? roP6FieldTouchCutCounts(view.sprites.get(ROP6_FIELD_TOUCH_SET)) : null));
    }
    return { resolved: null, refusal: 'rop6-field-tap-miss' };
  }
  const doorOpened = typeof opts.isDoorOpened === 'function' ? !!opts.isDoorOpened(hit) : false;
  const soundEnabled = opts.touchSoundEnabled !== false;
  const counts = opts.touchCutCounts || (view.sprites ? roP6FieldTouchCutCounts(view.sprites.get(ROP6_FIELD_TOUCH_SET)) : null);
  const kind = roP6FieldTouchKind(hit, doorOpened, soundEnabled);
  if (opts.armTouchEffect !== false) roP6FieldSetTouchEffect(view, screen.x, screen.y, kind, counts);
  if (!hit.fires) {
    return {
      resolved: hit,
      fires: false,
      refusal: hit.kind === 'sprite' ? 'rop6-field-tap-sprite-no-event' : 'rop6-field-tap-object-has-no-event',
      cite: 'IsHasEvent @0x1ad578 (record flags bit12 AND scriptNum != -1); RunEventScript leg @0x1aca70-@0x1aca80 requires scriptNum >= 0 (signed)',
    };
  }
  return { resolved: hit, fires: true, scriptId: hit.scriptNum };
}
