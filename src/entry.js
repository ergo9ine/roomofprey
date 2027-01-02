// @ts-check
/** Page entry (public/index.html's only script; docs/MULTI_GAME.md §5).
 *
 * Front door of the 검은방 series: a URL that carries no canonical game
 * choice (bare URL, `?select=...`, or a `game` value that is not 1..99 -
 * see shouldShowFrontDoor) shows the series chooser. The chooser's whole
 * module graph is this file, src/ui/game-select.js and the import-free
 * display list src/game/series-list.js: no engine module, no registry, no
 * game data; at run time it uses no fetch, XHR, IndexedDB or game storage
 * (its only storage access is getItem('roomofprey.series.last')).
 *
 * Lazy per-pack dispatch (Phase 2C): static-literal dynamic `import()` arms
 * allow `esbuild --splitting` to emit 6 independent per-pack chunks, one per
 * canonical `./packs/rop{1..6}/index.js` entrypoint. Pack 1 boots through
 * its `bootPack1` launcher like Packs 2–6 (Wave 4 Option A Stage 4B-2b).
 * Unregistered canonical `?game=7..99` mounts the coming-soon page directly
 * without loading any pack.
 *
 * Timing: the chosen pack/host is loaded with a dynamic import after this
 * module runs, so DOMContentLoaded fires BEFORE the game boots; the
 * data-inspect / data-pack attributes and the game's DOM appear when that
 * import has finished. Automation must poll for them rather than read them
 * at DOMContentLoaded.
 */
import { SERIES_LIST } from './game/series-list.js';
import { mountComingSoon, mountSeriesSelector, shouldShowFrontDoor } from './ui/game-select.js';

function parseCanonicalGameId(search) {
  try {
    const raw = new URLSearchParams(typeof search === 'string' ? search : '').get('game');
    if (raw === null) return null;
    const id = Number(raw);
    return Number.isInteger(id) && id >= 1 && id <= 99 ? id : null;
  } catch {
    return null;
  }
}

if (shouldShowFrontDoor(location.search)) {
  mountSeriesSelector({ packs: SERIES_LIST, search: location.search });
} else {
  const gameId = parseCanonicalGameId(location.search);
  if (gameId === 2) {
    const { bootPack2 } = await import('./packs/rop2/index.js');
    await bootPack2();
  } else if (gameId === 3) {
    const { bootPack3 } = await import('./packs/rop3/index.js');
    try {
      await bootPack3();
    } catch (error) {
      // The pack has already offered a reload. Keep all other boot failures visible.
      if (!(error instanceof Error && error.cause instanceof Error
        && error.cause.name === 'RoP3ContentError' && document.getElementById('frame-error')?.hidden === false)) throw error;
    }
  } else if (gameId === 4) {
    const { bootPack4 } = await import('./packs/rop4/index.js');
    await bootPack4();
  } else if (gameId === 5) {
    const { bootPack5 } = await import('./packs/rop5/index.js');
    await bootPack5();
  } else if (gameId === 6) {
    const { bootPack6 } = await import('./packs/rop6/index.js');
    await bootPack6();
  } else if (gameId !== null && gameId > 6) {
    mountComingSoon({
      statusEl: document.getElementById('status'),
      pack: { id: gameId, title: `검은방 ${gameId}`, subtitle: '준비 중', playable: false },
      search: location.search,
    });
  } else {
    // Boot the canonical Pack-1 host on the shared runtime kernel.
    const [{ resolvePackSelection }, policy, , { bootPack1 }] = await Promise.all([
      import('./runtime/runtime.js'),
      import('./packs/rop1/domain/patches/policy.js'),
      import('./packs/rop1/domain/patches/index.js'),
      import('./packs/rop1/index.js'),
    ]);
    const { patchMode } = resolvePackSelection(location.search);
    policy.setActivePatchPolicy(
      patchMode === 'strict-original' ? policy.STRICT_ORIGINAL_POLICY : policy.DEFAULT_PATCH_POLICY,
    );
    await bootPack1({ search: location.search, patchMode });
  }
}
