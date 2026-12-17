# Pack 1 `ROP1-B*` Restoration Plan (Wave 0 inventory)

> [홈](../../README.md) · [문서 허브](../README.md) · [아키텍처](../ARCHITECTURE.md) · [6팩 총람](../PACKS_OVERVIEW.md) · [개발·운영](../DEVELOPMENT.md) · [QA·검증](../QA_AND_VERIFICATION.md) · [자산·KB](../EXTRACTED_ASSETS.md)

> **Execution Complete Banner (Wave 3.5 `cd6af6eb3` & Wave 4 `d47a9d04c`) — both waves COMPLETE**
>
> - **Wave 3.5 (`cd6af6eb3`) COMPLETE**: all **88** `ungated_non_app_js` IDs gated under `PatchPolicy`.
> - **Wave 4 Option A (`d47a9d04c`) COMPLETE**: all **126** `ungated_app_js` IDs extracted and gated. `src/app.js` has been retired and removed; the sites now live in `src/packs/rop1/{descriptor.js,index.js}` + 19 modular host modules in `src/packs/rop1/host/*.js`. `src/resources/vfs.js` moved to `scripts/lib/vfs.js`.
> - **Verification**: [`rop1-wave4-policy-gating.test.js`](../../tests/unit/rop1/rop1-wave4-policy-gating.test.js) verifies 100% policy gating (403/403 catalog integrity, 88/88 + 126/126) and zero lingering `app.js` runtime state leaks (`src/app.js` must not exist on disk). The §6 catalog verification command now observes `0` occurrences in `src/app.js` (the file is deleted; the scan still observes 403/403 IDs across `src/` vs [`rop1-b-catalog.json`](./rop1-b-catalog.json)).
> - **Historical record preserved**: §1–§4 below are the verified Wave 0 baseline census (`403` catalog entries, subsystem/file distribution tables as the Wave 0 snapshot, `29` hardware-constrained IDs) and are kept intact so the historical audit math remains exact. Cross-checks: [Pack 1 original-bug fixes](../rop1-original-bug-fixes.md) · [QA·검증](../QA_AND_VERIFICATION.md) · [아키텍처](../ARCHITECTURE.md).

Generated: 2026-12-09 · Catalog: [`rop1-b-catalog.json`](./rop1-b-catalog.json) · Source scan: `src/**/*.js` · Pattern: `/ROP1-B[0-9A-Za-z_-]+/`

## 1. Verified counts

- **Unique `ROP1-B*` IDs in `src/`: 403** (literal regex scan, including non-canonical tokens).
- **Catalog entries: 403** — `uniqueIdsInSrc === catalogEntries.length` is **true**.
- Canonical IDs (`ROP1-B<digits>`): **401**. Non-canonical scanner tokens: **2** (`ROP1-B342-only`, `ROP1-Bxx`).
- Documented rows in `docs/rop1-original-bug-fixes.md`: **402** unique IDs (`ROP1-B01..ROP1-B410` with 8 numeric gaps). `ROP1-B153` is documented but has **zero** `src/` occurrences (no gameplay change); it is intentionally not a catalog entry.

| Category | Count | Meaning |
|---|---:|---|
| `already_gated_overlay_or_vm` | **189** | Every behavioral site is under `PatchPolicy`/overlay lookup, or is a gated VM branch. |
| `ungated_app_js` | **126** | An ungated site exists in `src/app.js`; Wave 4 extracts and gates it. |
| `ungated_non_app_js` | **88** | An ungated site exists outside `src/app.js`; Wave 3.5 adds policy branches. |
| **Total** | **403** | |

Partially gated IDs (**5**): `ROP1-B17`, `ROP1-B30`, `ROP1-B282`, `ROP1-B318`, `ROP1-B319`. Each has both a gated overlay/VM site and an ungated implementation; they are counted in their ungated category (`ungated_app_js` for `ROP1-B282`, `ungated_non_app_js` for the rest) and flagged with `partialGating: true` plus `gatingNotes` in the catalog.

**Method notes.** A site counts as gated only when it is an overlay/data record consumed through `lookupDialogueOverlay`/`lookupCatalogOverlay`/`lookupHelpOverlay`/`lookupChoiceLabelOverlay`, a `patchEnabled(...)`/`isEnabled(...)` branch, or a VM path that is skipped by `isStrictOriginal`. A comment alone is not gating: in `app.js`, `minigames/`, `ui/` and `render/` the comment normally documents the unconditional code directly below it. Two scanner tokens are not real approvals: `ROP1-B342-only` is prose in `player-actions.js:787` describing the `B342` override, and `ROP1-Bxx` is the `PatchPolicy` JSDoc placeholder. Both are kept in the catalog so the literal scan and the entry list agree exactly.

## 2. Subsystem distribution

| Subsystem | IDs |
|---|---:|
| `ui` | 140 |
| `vm` | 94 |
| `host` | 53 |
| `minigames` | 39 |
| `render` | 37 |
| `save` | 24 |
| `audio` | 16 |
| **Total** | **403** |

## 3. File distribution

Counts are IDs with at least one literal occurrence in the file (a single ID may appear in several files).

| File / area | IDs |
|---|---:|
| `src/app.js` | 136 |
| `src/game/vm.js` | 49 |
| `src/ui/native-secondary-menu.js` | 20 |
| `src/minigames/controller.js` | 19 |
| `src/ui/native-menu.js` | 17 |
| `src/game/player-actions.js` | 15 |
| `src/render/renderer.js` | 15 |
| `src/ui/native-title-menu.js` | 12 |
| `src/render/native-secondary-menu.js` | 11 |
| `src/minigames/view.js` | 10 |
| `src/render/native-network-menu.js` | 8 |
| `src/game/native-direction-key.js` | 6 |
| `src/minigames/session.js` | 6 |
| `src/ui/native-network-menu.js` | 6 |
| `src/minigames/puzzle.js` | 5 |
| `src/minigames/wall.js` | 5 |
| `src/render/native-title-menu.js` | 5 |
| `src/minigames/steam.js` | 4 |
| `src/game/native-choice-host.js` | 3 |
| `src/minigames/constants.js` | 3 |
| `src/minigames/lock.js` | 3 |
| `src/ui/native-credits.js` | 3 |
| `src/game/cursor-geometry.js` | 2 |
| `src/game/profile.js` | 2 |
| `src/platform/contracts/patch-policy.js` | 2 |
| `src/render/native-cursor.js` | 2 |
| `src/render/native-hud.js` | 2 |
| `src/render/rop1-display.js` | 2 |
| `src/resources/assets.js` | 2 |
| `src/storage/profile.js` | 2 |
| `src/ui/busy-frame.js` | 2 |
| `src/ui/native-gameover.js` | 2 |
| `src/ui/native-title-transaction.js` | 2 |
| `src/game/minimap.js` | 1 |
| `src/minigames/index.js` | 1 |
| `src/minigames/slate.js` | 1 |
| `src/platform/adapters/nearest-presenter.js` | 1 |
| `src/render/native-choice.js` | 1 |
| `src/render/native-common-notice.js` | 1 |
| `src/render/native-gameover.js` | 1 |
| `src/render/native-mask.js` | 1 |
| `src/render/text.js` | 1 |
| `src/render/title.js` | 1 |
| `src/ui/native-acquisition.js` | 1 |
| `src/ui/native-choice.js` | 1 |
| `src/ui/native-overlay-scale.js` | 1 |
| `src/ui/panels.js` | 1 |
| `src/packs/rop1/core/patches/` | 156 |
| `src/packs/rop2/` (documentation-only analogs) | 3 |

Area roll-up: `src/app.js` 136 · `src/game/` 72 · `src/ui/` 55 · `src/minigames/` 41 · `src/render/` 50 · `src/resources/` 2 · `src/storage/` 2 · `patches/` 156.

## 4. Hardware-constrained IDs

`hardwareConstraintNote !== null` for **29** IDs. These need explicit handling even under `strict-original`; the catalog records `restorationStrategy: "hardware-guard-exception"` where the native behavior cannot be replayed literally.

| ID | Constraint |
|---|---|
| `ROP1-B10` | Write failures are asynchronous/quota-driven in localStorage/IndexedDB; strict-original must await the settled write before choosing the native success path. |
| `ROP1-B11` | Deletion failures are asynchronous/quota-driven in browser storage; strict-original must await delete settlement instead of assuming synchronous UM_FileDelete. |
| `ROP1-B52` | Profile bytes live in browser storage with quota/eviction semantics; native synchronous file replacement is not observable. |
| `ROP1-B57` | Rank-file probing is synchronous in the APK but async under browser storage; strict-original needs a settled probe result. |
| `ROP1-B58` | HTMLMediaElement/WebAudio restart requires a user gesture after stop/release; native BGM restart is unconditional. |
| `ROP1-B59` | Enabling BGM later can be blocked by autoplay policy; the native LoadBGMSound path has no gesture requirement. |
| `ROP1-B66` | performance.now() is monotonic; reproducing the native ftime wall-clock (including backward corrections) requires Date.now() explicitly. |
| `ROP1-B70` | Browser high-resolution clocks are monotonic; signed wall-clock deltas from Date.now() must be used to reproduce native negative accumulation. |
| `ROP1-B73` | Checkpoint completion depends on async browser storage settlement; native GameData_SaveGame is synchronous. |
| `ROP1-B75` | Same-index BGM continuity relies on a live media element; autoplay policy can reject restart after release. |
| `ROP1-B81` | Page Visibility does not guarantee keyup delivery while hidden; strict-original needs a visibilitychange synthetic clear. |
| `ROP1-B83` | playtime/minigame hold use wall-clock currentTime in the APK; browser monotonic clocks cannot move backward, so Date.now() must be explicit. |
| `ROP1-B84` | Visibility transitions do not deliver matched key/frame events; the gas clock pause needs an explicit visibilitychange hook. |
| `ROP1-B85` | Canvas/CSS devicePixelRatio scaling re-quantizes coordinates; exact native float32->FCVTZU truncation requires a DPR-aware transform. |
| `ROP1-B86` | Touch coordinates are CSS-scaled by the browser; native fixed 240x400 geometry needs an explicit inverse viewport transform. |
| `ROP1-B87` | devicePixelRatio and viewport scaling change hit-box mapping; native integer touch geometry must be reconstructed explicitly. |
| `ROP1-B94` | BG08 replay after menu return is subject to autoplay policy; native reload+play is unconditional. |
| `ROP1-B95` | Stop/release on hide and 0:00 restart on return can be blocked without a gesture; the port pause/resume is the browser-safe choice. |
| `ROP1-B96` | Options frees and later reloads the BGM clip; browser autoplay policy may reject the reload. |
| `ROP1-B97` | Physical key ghosting/overlap cannot be observed from DOM key events; the native same-frame multi-key latch is not directly reproducible. |
| `ROP1-B110` | Minigame entry BGM continuity depends on a live media element; autoplay policy controls restart. |
| `ROP1-B111` | Background-tab timer clamping and rAF throttling prevent exact 166-45 ms cadence; strict-original parity requires a foreground harness. |
| `ROP1-B133` | Display-refresh-driven cadence cannot be reproduced while the tab is throttled; strict-original needs foreground rAF/timer conditions. |
| `ROP1-B146` | Keeping the BGM clip across Options avoids an autoplay-blocked reload; native reload is unconditional. |
| `ROP1-B198` | Acquisition/save settlement is async in browser storage; native synchronous file state is not observable. |
| `ROP1-B239` | Rank/playtime persistence uses browser storage with async settlement; native file writes are synchronous. |
| `ROP1-B245` | Room clip retention across map load depends on media element reuse; autoplay policy governs restart after release. |
| `ROP1-B246` | Room clip retention across minigame load depends on media element reuse; autoplay policy governs restart after release. |
| `ROP1-B266` | Background-tab clamping prevents exact long-run pacing; strict-original timing checks must run in the foreground. |

## 5. Execution sequencing

### Wave 3.5 — `ungated_non_app_js` (88 IDs) — COMPLETE (`cd6af6eb3`)

1. **Freeze and baseline (0.5 day).** Record the SHA-256 of `src/` and run the patched-mode suites. Add a policy parameter to each touched module (`policy = null` → `getActivePatchPolicy()`); no behavior changes in this step.
2. **3.5a — minigames (36 IDs).** B01/B02/B03/B04/B05/B42/B43/B44/B45/B46/B47/B48/B84/B97/B101/B102/B103/B107/B113/B127/B130/B131/B142/B143/B158/B179/B257/B258/B290/B314/B318/B319/B326/B329/B379/B392. Gate the site-local clamps/geometry in `src/minigames/{controller,session,view,wall,puzzle,steam,slate,lock,constants,index}.js`. Convert `APPROVED_POPUP_TEXT_OVERRIDES` (constants.js) to a policy-aware lookup so `B318/B319` are no longer half-gated. `B179` is a declaration-only constant; keep it for audits and gate its consumers.
3. **3.5b — shared render (24 IDs).** B13/B26/B36/B61/B86/B87/B152/B155/B156/B161/B211/B212/B214/B219/B236/B238/B268/B274/B285/B286/B343/B344/B347/B360. Add policy branches in `src/render/{renderer,native-hud,native-choice,native-cursor,native-mask,native-title-menu,native-secondary-menu,native-network-menu,native-gameover,native-common-notice,rop1-display,title}.js`. Pay special attention to `B156` (cover-wipe spread) which currently keys on `packId === 1`, not policy.
4. **3.5c — game/player actions + host (9 IDs).** B16/B31/B71/B230/B341/B342/B342-only / B17/B30. Gate `nativeContactOverlap`/`cursorRect` (`B17`, `B342`), full-bag disassembly (`B30`), key-latch paths, and `B230` door-entry latch completion. These are the highest-risk partials because both gated VM paths and ungated host paths exist today.
5. **3.5d — UI menus (16 IDs).** B07/B09/B28/B29/B34/B35/B39/B62/B72/B125/B213/B218/B229/B243/B260/B291. Gate notice text fallbacks, menu layout/softkey geometry, credits/gameover, title transaction, and secondary-menu label/row fixes. Also audit the already-gated `B381` fallback literals: in `strict-original` they must not leak patched spacing when catalogs are present.
6. **3.5e — save/resources/storage/platform (3 IDs).** B49/B52/B57. Gate profile/rank probes and nearest-presenter geometry; `B142/B143` image-bank selection is shared by assets/render/minigames and must be converted at the source, not at each caller.
7. **Validation.** Run patched suite (expect unchanged), then `?patch=strict-original` scene/menu/minigame smoke. For every converted ID emit `patchFired` only in patched mode and assert 0 events in strict-original.

### Wave 4 Option A — `ungated_app_js` (126 IDs) — COMPLETE (`d47a9d04c`)

1. **Scaffold `src/packs/rop1/`.** Create `host/`, `ui/`, `render/`, `minigames/` and a `PackRuntime` that owns the session policy (`effectivePatchPolicy()`), so extracted modules receive `policy` instead of importing globals. Do not keep a second copy in `src/app.js`.
2. **Extraction order (lowest risk first).** (a) save/profile/load (B08/B10/B11/B25/B53/B54/B55/B56/B63/B73/B122/B124/B137/B149/B237/B239/B255/B273/B289); (b) audio (B23/B51/B58/B59/B60/B75/B94/B95/B96/B109/B110/B146/B159/B245/B246) with the autoplay notes from §4; (c) timers/lifecycle/host (B06/B14/B18/B19/B27/B65/B66/B67/B68/B69/B70/B76/B77/B79/B80/B81/B82/B83/B85/B88/B89/B90/B91/B92/B93/B106/B108/B111/B112/B118/B120/B121/B123/B132/B133/B231/B233/B253/B261/B262/B266/B282/B330/B340); (d) input/cursor is folded into host above; (e) menus/UI (B21/B32/B33/B37/B38/B41/B78/B98/B104/B105/B114/B128/B135/B136/B139/B145/B147/B148/B157/B165/B166/B198/B209/B210/B215/B216/B217/B220/B221/B226/B235/B259/B287/B298/B312); (f) scene/render handoff (B50/B134/B234/B240/B242/B299/B325/B380); (g) VM-facing host glue (B228/B267); (h) minigame host glue (B20/B224/B256).
3. **Gate at extraction.** Each extracted site gets `if (!policy.isEnabled('ROP1-Bxx')) return <native path>`; keep the native branch byte-identical to the ARM32 behavior. `ROP1-B410` already shows the pattern (`approvedB410` + policy passed into the renderer). `ROP1-B282` is the one partial in this group: gate the app.js key-1 passable-door toggle in addition to the existing `vm.setCursorType` branch.
4. **Remove app.js duplicates immediately.** For each batch, delete the old app.js branch in the same commit. No dual implementation, no throwaway edits.
5. **PackRuntime contract tests.** Assert: patched mode fires the same `patchFired` IDs as before; strict-original fires zero; no module reaches into `app.js` state; every `ROP1-B*` literal in `src/app.js` is gone (grep gate).
6. **Parity gate.** Run the ARM32 differential harness (`tools/diff-harness/pack1_adapter.py`) plus the browser smoke matrix at 1280x800 and 390x844. Exit criteria: 0 missing IDs vs this catalog, 0 ungated `ROP1-B*` sites outside `src/packs/rop1/core/patches/`, and strict-original zero `patchFired`.

## 6. Verification command

```bash
node - <<'NODE'
const fs=require('fs'),path=require('path');
const cat=JSON.parse(fs.readFileSync('docs/rewrite/rop1-b-catalog.json','utf8'));
const ids=new Set();(function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);if(e.isDirectory())w(f);else if(e.name.endsWith('.js')){for(const m of fs.readFileSync(f,'utf8').matchAll(/ROP1-B[0-9A-Za-z_-]+/g))ids.add(m[0]);}}})('src');
const catIds=new Set(cat.entries.map(e=>e.id));
const missing=[...ids].filter(i=>!catIds.has(i));const extra=[...catIds].filter(i=>!ids.has(i));
console.log({uniqueIdsInSrc:ids.size,catalogEntries:cat.entries.length,missing,extra,ok:ids.size===cat.entries.length&&missing.length===0&&extra.length===0});
NODE
```

Expected output: `uniqueIdsInSrc: 403`, `catalogEntries: 403`, `missing: []`, `extra: []`, `ok: true`.

Post-Wave-4 note: `src/app.js` has been deleted (Wave 4 `d47a9d04c`), so the §6 catalog verification command now observes `0` occurrences in `src/app.js`; the 126 former `app.js` sites are gated in the 19 modules under `src/packs/rop1/host/*.js` and verified 126/126 by [`rop1-wave4-policy-gating.test.js`](../../tests/unit/rop1/rop1-wave4-policy-gating.test.js). Runtime divergence (`patched` fires `patchFired`, `strict-original` fires zero) is asserted per host lane in that suite — zero lingering `app.js` runtime state leaks.
