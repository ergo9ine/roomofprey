// @ts-check

/** Condition-patch entries, chunk 3 of 3 (verbatim apply logic). */

import {
  conditionNode,
  conditionSignature,
  branchTableMatches,
  wrapBareStreamWithItemGuard,
  prependItemGuard,
} from './shared.js';
import { SYNTHETIC_WRONG_ITEM_FUNC_ID, SYNTHETIC_ZONE_HIDE_FUNC_ID } from './table.js';

export const CONDITION_PATCHES_3 = Object.freeze([
  {
    mapId: 3,
    chunkId: 0,
    approvedId: 'ROP1-B270',
    // Approved ROP1-B270 (S02-04): the APK's re-entry resurrects zone 4 until switch 19, so the port hides it whenever switch 18 is on (APK zone back, port hidden). The shipped 4-arm table (F0/F1/F2 door[0].state and NG+ o55/o56) stays native: the re-hide is a separate trailing node the interpreter reaches only after the table and its always-succeeding setup commands, so it never diverts F0/F1/F2 (EventMgr_doInterpreteSubEvent 0x391a0..0x39290 first-queued-wins).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[17,18,19] f0',
        'c7[1] c11[159,255,255] f1',
        'c7[1] f2',
        'f1',
      ])) return;
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 1,
        branchCount: 1,
        branches: [
          [conditionNode(11, [18, 255, 255]), { kind: 'func', id: SYNTHETIC_ZONE_HIDE_FUNC_ID }],
        ],
      });
    },
  },
  {
    mapId: 1,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M1 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 2,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M2 edge f6 walks with an armed item, so the port answers f20 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 20); },
  },
  {
    mapId: 3,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M3 edge f3 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 4,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M4 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 7,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M7 edge f9 walks with an armed item, so the port answers f18 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f9') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 8,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M8 edge f3 walks with an armed item, so the port answers f5 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 5); },
  },
  {
    mapId: 9,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M9 edge f6 walks with an armed item, so the port answers f8 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 8); },
  },
  {
    mapId: 10,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M10 edge f4 walks with an armed item, so the port answers f6 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, 6); },
  },
  {
    mapId: 11,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M11 edge f2 walks with an armed item, so the port answers f4 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 4); },
  },
  {
    mapId: 12,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M12 edge f5 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 13,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M13 edge f8 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f8') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 14,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M14 edge f2 walks with an armed item, so the port answers f3 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 3); },
  },
  {
    mapId: 22,
    chunkId: 3,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M22 edge f12 walks with an armed item, so the port answers f13 (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 13); },
  },
  {
    mapId: 33,
    chunkId: 3,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M33 edge f4/f5 walks with an armed item, so the port answers f8 (APK exit/line, port wrong-item line).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[153,255,255] f4',
        'f5',
      ])) return;
      prependItemGuard(table, 8);
    },
  },
  {
    mapId: 34,
    chunkId: 5,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M34 edge f5 walks with an armed item, so the port answers f1 (APK exit/line, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 1); },
  },
  {
    mapId: 18,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 door 0 f4 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 18,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 zone f5/f6 plays with an armed item, so the port answers the synthetic wrong-item line (APK shipped arms, port wrong-item line).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c7[1] f5', 'f6'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 18,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 zone f7/f8 plays with an armed item, so the port answers the synthetic wrong-item line (APK shipped arms, port wrong-item line).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c7[1] f7', 'f8'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 23,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M23 door 0 f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M45 sprite 3 f3 picks up the note with an armed item, so the port answers the synthetic wrong-item line (APK pickup, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 35,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M35 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M36 door 0 f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M37 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M38 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M39 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M40 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M41 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M42 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M47 door 0 password scene plays with an armed item, so the port answers the synthetic wrong-item line (APK scene, port wrong-item line).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c12[1,255,255] f2', 'c12[2,255,255] f3', 'f4'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 35,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M35 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 5,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M36 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M37 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M38 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M39 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M40 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 5,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M41 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M42 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 43,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M43 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 44,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M44 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M45 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 46,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M46 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M47 bottom edge f5 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 48,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M48 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 49,
    chunkId: 2,
    approvedId: 'ROP1-B272 + ROP1-B283',
    // Approved ROP1-B272 (S02-06): M49 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 7,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f11 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f11') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 5,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f12 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 6,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f13 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f13') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 7,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door BR(c11[53] f14 | f15) walks with an armed item on both arms, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c11[53,255,255] f14', 'f15'])) return;
      prependItemGuard(table, 18);
    },
  },
  {
    mapId: 19,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M19 door f10 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f10') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 35,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M35 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 2,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M36 door f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M36 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M37 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M38 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M39 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M41 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M41 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 3,
    approvedId: 'ROP1-B283 + ROP1-B284 + ROP1-B183',
    // Approved ROP1-B283 (S02-V01): M42 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
/** @param {any} nodes */ apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 2,
    chunkId: 8,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(39) -> fn 18 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(39) & COND 6(1) -> fn 20 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[39,255,255] f18',
        'c6[1] c14[18] f19',
        'c6[1] f20',
        'f21',
      ])) return;
      table.branches.unshift([conditionNode(11, [39, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 7,
    chunkId: 8,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(50) -> fn 16 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(50) & COND 6(1) -> fn 18 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[50,255,255] f16',
        'c6[1] c14[24] f17',
        'c6[1] f18',
        'f19',
      ])) return;
      table.branches.unshift([conditionNode(11, [50, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 18 }]);
    },
  },
  {
    mapId: 21,
    chunkId: 3,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(97) -> fn 6 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(97) & COND 6(1) -> fn 8 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[97,255,255] f6',
        'c6[1] c14[38] f7',
        'c6[1] f8',
        'f9',
      ])) return;
      table.branches.unshift([conditionNode(11, [97, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 13,
    approvedId: 'ROP1-B328',
    // Approved ROP1-B328 (S02-01): the APK replays the box-opening scene on the already opened box because the two cutter arms omit the switch-3 test; the port answers COND 11(3) & COND 6(1) -> fn 11 (the generic wrong-item line) instead, so the storage-room cutter stays and the wallpaper can be cut.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c14[13] c7[1] f21',
        'c6[1] c14[13] f22',
        'c6[1] f11',
        'c13[1] c11[1,2,3] f23',
        'c11[151,255,255] f24',
        'c13[1] c7[1] c11[2,255,255] f25',
        'c13[1] c11[2,255,255] f26',
        'c13[1] f27',
      ])) return;
      table.branches.unshift(
        [conditionNode(11, [3, 255, 255]), conditionNode(6, [1]), { kind: 'func', id: 11 }],
      );
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
]);
