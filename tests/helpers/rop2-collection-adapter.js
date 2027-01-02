/** RoP2 host ADAPTER — COLLECTION REWARDS (the grant seam, no visuals).
 *
 * Native arms the collection key-rewards passively (Collection_checkCompPercent
 * @0x740ec, folded into src/game/rop2/collection.js) and DELIVERS them from the
 * Collection screen's frame proc (Collection_Proc @0x7491c), which the port has
 * no wired surface for. This adapter is therefore deliberately thin: it is NOT a
 * menu — it is the callable grant the wiring job fires from the save / continue
 * flow (native calls checkCompPercent(0) inside GameData_SaveGame @0x41830), so
 * the keyword/profile/ending keys (130/131/132) actually enter the bag and arm
 * the 3층 계단방 cond-11/op46 bonus-scene path. All numbers / thresholds /
 * gating / insertion live in the pure module; nothing is re-derived here.
 *
 * ctx.session SEAM (both optional, guarded — same objects saves.js already uses):
 *  saveGameState()  -> the live `game` (itemSlots / collSwitch / compPercent /
 *                      keywordBytes / profileSwitchBytes), mutated in place.
 *  saveProfileState() -> { endings: [4 bytes] } — the persistent ending bank.
 *
 * Dataset keys: rop2CollSwitch, rop2CollPercent, rop2CollGranted, rop2CollError.
 */
import {
  applyCollectionRewards, countOpenEndings, countOpenProfiles, countOpenKeywords,
} from '../../src/packs/rop2/application/collection.js';
import { makePublisher, callSeam, jsonCap } from '../../src/platform/shell/surface-contract.js';

export function createRoP2CollectionAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, last: null };

  /** Run one native-faithful check+grant cycle over the live session state.
   *  Returns the pure module's plan, or null when no session state is reachable. */
  function checkAndGrant() {
    const game = callSeam(ctx.session, 'saveGameState');
    if (!game || !Array.isArray(game.itemSlots)) {
      publish('rop2CollError', 'rop2 collection: saveGameState seam missing/no itemSlots');
      return null;
    }
    try {
      const profile = callSeam(ctx.session, 'saveProfileState');
      const endings = profile && Array.isArray(profile.endings) ? profile.endings : undefined;
      const result = applyCollectionRewards(game, { endings });
      state.last = result;
      publish('rop2CollSwitch', String(result.collSwitch));
      publish('rop2CollPercent', String(result.percent));
      publish('rop2CollGranted', jsonCap(result.granted.map((g) => g.type), 200));
      publish('rop2CollError', '');
      return result;
    } catch (error) {
      publish('rop2CollError', String(error?.message ?? error));
      return null;
    }
  }

  /** Read-only count mirror (drives nothing; harness/preview only). */
  function counts() {
    const game = callSeam(ctx.session, 'saveGameState');
    if (!game) return null;
    const profile = callSeam(ctx.session, 'saveProfileState');
    const endings = profile && Array.isArray(profile.endings) ? profile.endings : [];
    return {
      endCnt: countOpenEndings(endings),
      profileCnt: countOpenProfiles(game),
      keywordCnt: countOpenKeywords(game),
    };
  }

  function status() {
    const l = state.last;
    return {
      mounted: state.mounted,
      collSwitch: l ? l.collSwitch : (callSeam(ctx.session, 'saveGameState')?.collSwitch ?? 0),
      percent: l ? l.percent : null,
      granted: l ? l.granted.map((g) => g.type) : [],
    };
  }

  return Object.freeze({
    surface: 'collection',
    mount() { state.mounted = true; return true; },
    // No visual surface: the grant is a step, not a screen.
    tick() { return 0; },
    paint() { return null; },
    handlePointer() { return null; },
    handleClientPointer() { return null; },
    handleKey() { return null; },
    dismiss() { return false; },
    unmount() { state.mounted = false; return true; },
    checkAndGrant,
    counts,
    status,
    json() { return jsonCap(status()); },
  });
}
