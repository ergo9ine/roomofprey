// @ts-check

/** Condition-patch entries, chunk 1 of 3 (verbatim apply logic). */

import { conditionNode, branchTableMatches } from './shared.js';
import { SYNTHETIC_CABINET_FUNC_ID } from './table.js';

export const CONDITION_PATCHES_1 = Object.freeze([
  {
    mapId: 32,
    chunkId: 7,
    approvedId: 'ROP1-B167',
    // Approved ROP1-B167 (S02-01): the APK's Muyeol (profile 8) and Seonho
    // (profile 2) screwdriver branches omit COND 11(18,19,20) and reach
    // Ending 14 with the panels still screwed shut; the port requires all
    // three chips like the sibling branches, falling through to fn 2/fn 40.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f34',
        'c6[1] c11[9,10,11] c11[18,19,20] c14[52] c9[5] f35',
        'c6[1] c11[18,19,20] c14[52] c9[5] f36',
        'c6[1] c9[8] c14[52] f37',
        'c6[1] c9[2] c14[52] f38',
        'c6[1] c11[18,19,20] c14[52] f39',
        'c6[1] c11[21,255,255] c14[52] f40',
        'c6[1] f2',
        'c11[21,255,255] f41',
        'c11[18,19,20] f42',
        'c11[23,255,255] f43',
        'f44',
      ])) return;
      table.branches[3].splice(1, 0, conditionNode(11, [18, 19, 20]));
      table.branches[4].splice(1, 0, conditionNode(11, [18, 19, 20]));
    },
  },
  {
    mapId: 31,
    chunkId: 7,
    approvedId: 'ROP1-B168',
    // Approved ROP1-B168 (S02-02): the APK's post-repair sensor branch sub[2]
    // lacks the item-cursor guard COND 6(1) and calls the examine chunk 13,
    // so wrong-item uses and every bare-hand examine hit fn 13 while sub[10]
    // and sub[11] became unreachable; the port guards it and returns fn 3.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[4,255,255] c14[50] f11',
        'c6[1] c11[3,255,255] c14[50] f12',
        'c11[3,255,255] f13',
        'c6[1] c11[1,2,255] c9[5] c14[53] f14',
        'c6[1] c11[1,2,255] c14[53] f15',
        'c6[1] c11[1,2,255] c9[5] c14[52] f16',
        'c6[1] c11[1,2,255] c14[52] f15',
        'c6[1] c11[2,255,255] c14[50] f17',
        'c6[1] c14[50] f18',
        'c6[1] f3',
        'c11[4,255,255] f11',
        'c11[3,255,255] f11',
        'c11[2,255,255] f17',
        'f19',
      ])) return;
      const target = table.branches[2][1];
      table.branches[2] = [conditionNode(6, [1]), conditionNode(11, [3, 255, 255]),
        { kind: 'func', id: 3, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 19,
    chunkId: 6,
    approvedId: 'ROP1-B169',
    // Approved ROP1-B169 (S02-03): the APK's post-steam mirror branch sub[1]
    // lacks COND 6(1) and plays the examine chunk 16 instead of the
    // wrong-item chunk 7 whenever switch 80 is on; the port guards it and
    // keeps cursorType 0 falling through to the unconditional fn 16.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[80,255,255] c14[35] f15',
        'c11[80,255,255] f16',
        'c6[1] c11[79,255,255] c14[32] c8[32] f17',
        'c6[1] c14[32] f18',
        'c6[1] c14[30] f18',
        'c6[1] f7',
        'f16',
      ])) return;
      const target = table.branches[1][1];
      table.branches[1] = [conditionNode(6, [1]), conditionNode(11, [80, 255, 255]),
        { kind: 'func', id: 7, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 4,
    chunkId: 16,
    approvedId: 'ROP1-B170',
    // Approved ROP1-B170 (S02-04): the APK's post-rod examine branch sub[3]
    // (COND 11(25) -> fn 25) sits above the COND 6(1) wrong-item fallback
    // sub[6], so wrong-item uses on the lever replay the examine monologue;
    // the port moves sub[3] after sub[6], matching companion event 9.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c11[25,255,255] f25',
        'c6[1] c14[15] c9[7] f31',
        'c6[1] c14[15] f32',
        'c6[1] f10',
        'f33',
      ])) return;
      const [moved] = table.branches.splice(3, 1);
      table.branches.splice(6, 0, moved);
    },
  },
  {
    mapId: 19,
    chunkId: 0,
    approvedId: 'ROP1-B171',
    // Approved ROP1-B171 (S02-V01): orphaned Map 19 event 10 kept the
    // cycle >= 1 COND 7(1) -> fn 28 arm that room entry event 0 dropped;
    // the port inserts it before sub[2] so cycle >= 1 says Muyeol's line.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[84,255,255] f0',
        'c11[80,255,255] f1',
        'c11[76,105,255] f2',
        'c11[75,255,255] f3',
        'c7[1] f4',
        'f5',
      ])) return;
      table.branches.splice(2, 0, [conditionNode(7, [1]), conditionNode(11, [76, 105, 255]),
        { kind: 'func', id: 28 }]);
    },
  },
  {
    mapId: 22,
    chunkId: 0,
    approvedId: 'ROP1-B172',
    // Approved ROP1-B172 (S02-V02): the APK split Map 22's entry into two
    // top-level tables (COND 11(108) -> fn 0, then 103/98/7/4 -> fn 1..4),
    // dropping the cycle >= 1 fn 25 arm and queueing fn 2 after fn 0 (second
    // fade flash + room-title banner); the port merges them into one table
    // headed by the cycle >= 1 arm COND 7(1) & COND 11(108) -> fn 25 and
    // COND 11(108) -> fn 0.
/** @param {any} nodes */ apply(nodes) {
      const table0 = nodes[0];
      const table1 = nodes[1];
      if (!branchTableMatches(table0, ['c11[108,255,255] f0'])) return;
      if (!branchTableMatches(table1, [
        'c11[103,255,255] f1',
        'c11[98,255,255] f2',
        'c7[1] f3',
        'f4',
      ])) return;
      const fn0 = table0.branches[0][1];
      table1.branches = [
        [conditionNode(7, [1]), conditionNode(11, [108, 255, 255]), { kind: 'func', id: 25 }],
        [conditionNode(11, [108, 255, 255]), fn0],
        ...table1.branches,
      ];
      table1.count = 6;
      table1.branchCount = 6;
      nodes.splice(0, 1);
    },
  },
  {
    mapId: 32,
    chunkId: 4,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): the APK's occupied-panel branches in
    // table 0 lack COND 6(1), so any item use on panel 0 extracts the chip;
    // the port inserts the wrong-item guard -> fn 2 and keeps examine
    // (cursorType 0) extracting the chip through the shipped branches.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[18,13,255] f6',
        'c11[18,12,255] f7',
        'c11[18,9,255] f8',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [18, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 32,
    chunkId: 5,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): same occupied-panel guard for panel 1 (switch 19).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[19,15,255] f16',
        'c11[19,14,255] f17',
        'c11[19,10,255] f18',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [19, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 32,
    chunkId: 6,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): same occupied-panel guard for panel 2 (switch 20).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[20,17,255] f25',
        'c11[20,16,255] f26',
        'c11[20,11,255] f27',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [20, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 2,
    approvedId: 'ROP1-B174',
    // Approved ROP1-B174 (S02-V04): Map 0's locked-room door event 2 omitted
    // the COND 6(1) -> fn 11 wrong-item fallback that all ten sibling object
    // events carry, so item 13/DNA or any wrong item replayed the bare
    // examine branch; the port inserts it before sub[4].
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[4,255,255] f4',
        'c11[1,2,3] c6[1] c14[0] c9[1] f5',
        'c7[1] c11[1,2,3] c6[1] c14[0] f6',
        'c11[1,2,3] c6[1] c14[0] f7',
        'c11[2,255,255] f8',
        'c7[1] f9',
        'f10',
      ])) return;
      table.branches.splice(4, 0, [conditionNode(6, [1]), { kind: 'func', id: 11 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 3,
    approvedId: 'ROP1-B175',
    // Approved ROP1-B175 (S02-V05): Map 1's barricaded door event 3 omitted
    // the COND 6(1) -> fn 10 wrong-item fallback that ten sibling object
    // events carry, so any non-handsaw item replayed the examine dialogue;
    // the port inserts it between the handsaw branch and the examine fallback.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[9,10,11] f7',
        'c6[1] c14[7] f8',
        'f9',
      ])) return;
      table.branches.splice(2, 0, [conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 2,
    chunkId: 3,
    approvedId: 'ROP1-B176',
    // Approved ROP1-B176 (S02-V06): Map 2's corridor door event 3 omitted the
    // COND 6(1) -> fn 20 wrong-item fallback that sibling door event 8 has,
    // so a wrong item ran the bare-examine camera/shake; the port inserts it
    // before the bare-examine fallback fn 10.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[16,255,255] f7',
        'c6[1] c7[1] c14[8] f8',
        'c6[1] c14[8] f9',
        'f10',
      ])) return;
      table.branches.splice(3, 0, [conditionNode(6, [1]), { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 16,
    approvedId: 'ROP1-B177',
    // Approved ROP1-B177 (S02-V07): Map 5's cassette-player antenna event 16
    // omitted the COND 6(1) & COND 13(1) -> fn 7 wrong-item fallback present
    // on the 13 sibling object/prop events; a wrong item replayed the
    // antenna examine line fn 36. The port inserts it before sub[1].
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c13[1] c14[12] f35',
        'c13[1] f36',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(13, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 22,
    chunkId: 2,
    approvedId: 'ROP1-B178',
    // Approved ROP1-B178 (S02-V08): Map 22's shutter event 2 omitted the
    // COND 6(1) -> fn 13 wrong-item fallback present on the other 11 object
    // events; wrong items played the dark/examine branches. The port inserts
    // it after the unlit-flashlight branch and before the examine branches.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[129,255,255] c14[41] f5',
        'c6[1] c7[1] c11[103,255,255] c14[41] f6',
        'c6[1] c11[103,255,255] c14[41] f7',
        'c6[1] c14[39] f8',
        'c7[1] c11[103,255,255] f9',
        'c11[103,255,255] f10',
        'f11',
      ])) return;
      table.branches.splice(4, 0, [conditionNode(6, [1]), { kind: 'func', id: 13 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 2,
    approvedId: 'ROP1-B180',
    // Approved ROP1-B180 (S02-W01): the APK's unlocked-door branch sub[0]
    // COND 11(4) -> fn 4 has no COND 6(1) and answers before item handling,
    // so any held item walks through the open door; the port inserts the
    // wrong-item guard COND 11(4) & COND 6(1) -> fn 11 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[4,255,255] f4',
        'c11[1,2,3] c6[1] c14[0] c9[1] f5',
        'c7[1] c11[1,2,3] c6[1] c14[0] f6',
        'c11[1,2,3] c6[1] c14[0] f7',
        'c6[1] f11',
        'c11[2,255,255] f8',
        'c7[1] f9',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [4, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 11 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 3,
    approvedId: 'ROP1-B181',
    // Approved ROP1-B181 (S02-W02): the APK's opened-door branch sub[0]
    // COND 11(9,10,11) -> fn 7 has no COND 6(1), so any held item walks
    // through the open door; the port inserts the wrong-item guard
    // COND 11(9,10,11) & COND 6(1) -> fn 10 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[9,10,11] f7',
        'c6[1] c14[7] f8',
        'c6[1] f10',
        'f9',
      ])) return;
      table.branches.unshift([conditionNode(11, [9, 10, 11]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 9,
    approvedId: 'ROP1-B182 + ROP1-B277',
    // Approved ROP1-B182 (S02-W03): the APK's completed-state branch sub[0]
    // COND 11(10) -> fn 16 has no COND 6(1), so any held item plays the
    // examine line; the port inserts the wrong-item guard COND 11(10) &
    // COND 6(1) -> fn 10 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[10,255,255] f16',
        'c6[1] c7[1] c9[1] c14[6] f17',
        'c6[1] c9[1] c14[6] f18',
        'c6[1] c14[6] f19',
        'c6[1] c7[1] c9[1] c14[5] f20',
        'c6[1] c9[1] c14[5] f21',
        'c6[1] c14[5] f22',
        'c6[1] f10',
        'f23',
      ])) return;
      table.branches.unshift([conditionNode(11, [10, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
      // Approved ROP1-B277 (S02-02): the APK's completed-cabinet arm plays the
      // bookshelf function 16 (camera to the bookshelf, x 9), so the port plays
      // the synthetic equivalent with the cabinet target (x 0) instead.
      const target = table.branches[1][1];
      table.branches[1] = [conditionNode(11, [10, 255, 255]),
        { kind: 'func', id: SYNTHETIC_CABINET_FUNC_ID, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 2,
    chunkId: 3,
    approvedId: 'ROP1-B183',
    // Approved ROP1-B183 (S02-W04): the APK's opened-door branch sub[0]
    // COND 11(16) -> fn 7 has no COND 6(1), so any held item walks through
    // the open door; the port inserts the wrong-item guard COND 11(16) &
    // COND 6(1) -> fn 20 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[16,255,255] f7',
        'c6[1] c7[1] c14[8] f8',
        'c6[1] c14[8] f9',
        'c6[1] f20',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [16, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 6,
    approvedId: 'ROP1-B184',
    // Approved ROP1-B184 (S02-W05): the APK's flushed-sink branch sub[0]
    // COND 11(18) -> fn 10 has no COND 6(1), so any held item plays the
    // number-4 examine line; the port inserts the wrong-item guard
    // COND 11(18) & COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[18,255,255] f10',
        'c6[1] c7[1] c11[17,20,255] c14[12] f11',
        'c6[1] c11[17,20,255] c14[12] f12',
        'c6[1] c14[12] f13',
        'c6[1] f7',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(11, [18, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 17,
    approvedId: 'ROP1-B185',
    // Approved ROP1-B185 (S02-W06): the APK's wall-writing branch sub[0]
    // COND 11(17) -> fn 26 has no COND 6(1), so any held item plays the
    // riddle line; the port inserts the wrong-item guard COND 11(17) &
    // COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[17,255,255] f26',
        'c6[1] c14[11] c9[2] f27',
        'c6[1] c14[11] f28',
        'c6[1] f7',
        'f29',
      ])) return;
      table.branches.unshift([conditionNode(11, [17, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 18,
    approvedId: 'ROP1-B186',
    // Approved ROP1-B186 (S02-W07): the APK's pressed-button branch sub[0]
    // COND 13(1) & COND 11(18,19) -> fn 30 has no COND 6(1), so any held
    // item replays the no-reaction line; the port inserts the wrong-item
    // guard COND 13(1) & COND 11(18,19) & COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[18,19,255] f30',
        'c13[1] c6[1] f7',
        'c13[1] c11[18,255,255] f31',
      ])) return;
      table.branches.unshift([conditionNode(13, [1]), conditionNode(11, [18, 19, 255]),
        conditionNode(6, [1]), { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 4,
    chunkId: 9,
    approvedId: 'ROP1-B187',
    // Approved ROP1-B187 (S02-W08): the APK's completed-state branch sub[0]
    // COND 11(26) -> fn 22 has no COND 6(1), so any held item plays the
    // examine line; the port inserts the wrong-item guard COND 11(26) &
    // COND 6(1) -> fn 10 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c6[1] f10',
        'f25',
      ])) return;
      table.branches.unshift([conditionNode(11, [26, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 4,
    chunkId: 16,
    approvedId: 'ROP1-B188 + ROP1-B170',
    // Approved ROP1-B188 (S02-W09): the APK's opened-door branch sub[0]
    // COND 11(26) -> fn 22 has no COND 6(1), so any held item walks through
    // the open door; the port inserts the wrong-item guard COND 11(26) &
    // COND 6(1) -> fn 10 before it (on top of Approved ROP1-B170).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c6[1] c14[15] c9[7] f31',
        'c6[1] c14[15] f32',
        'c6[1] f10',
        'c11[25,255,255] f25',
        'f33',
      ])) return;
      table.branches.unshift([conditionNode(11, [26, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 12,
    approvedId: 'ROP1-B189',
    // Approved ROP1-B189 (S02-W10): the APK's opened-gap branch sub[0]
    // COND 11(36) -> fn 27 has no COND 6(1), so any held item plays the
    // empty-gap line; the port inserts the wrong-item guard COND 11(36) &
    // COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[36,255,255] f27',
        'c6[1] c14[17] f28',
        'c6[1] f7',
        'c11[34,255,255] f29',
      ])) return;
      table.branches.unshift([conditionNode(11, [36, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 7,
    chunkId: 10,
    approvedId: 'ROP1-B190',
    // Approved ROP1-B190 (S02-W11): the APK's re-examined cabinet branch
    // sub[0] COND 11(41) -> fn 21 has no COND 6(1), so any held item plays
    // the empty-cabinet line; the port inserts the wrong-item guard
    // COND 11(41) & COND 6(1) -> fn 18 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[41,255,255] f21',
        'c6[1] c14[12] f22',
        'c6[1] f18',
        'f23',
      ])) return;
      table.branches.unshift([conditionNode(11, [41, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 18 }]);
    },
  },
  {
    mapId: 8,
    chunkId: 4,
    approvedId: 'ROP1-B191',
    // Approved ROP1-B191 (S02-W12): the APK's stuck-rod table branch sub[0]
    // COND 11(42) -> fn 8 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(42) & COND 6(1) -> fn 5 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[42,255,255] f8',
        'c6[1] c14[19] f4',
        'c6[1] f9',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [42, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 5 }]);
    },
  },
  {
    mapId: 9,
    chunkId: 4,
    approvedId: 'ROP1-B192',
    // Approved ROP1-B192 (S02-W13): the APK's stuck-rod table branch sub[0]
    // COND 11(43) -> fn 10 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(43) & COND 6(1) -> fn 8 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[43,255,255] f10',
        'c6[1] c14[21] f7',
        'c6[1] f11',
        'f12',
      ])) return;
      table.branches.unshift([conditionNode(11, [43, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 10,
    chunkId: 4,
    approvedId: 'ROP1-B193',
    // Approved ROP1-B193 (S02-W14): the APK's stuck-rod table branch sub[0]
    // COND 11(44) -> fn 9 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(44) & COND 6(1) -> fn 6 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[44,255,255] f9',
        'c6[1] c14[23] f5',
        'c6[1] f10',
        'f11',
      ])) return;
      table.branches.unshift([conditionNode(11, [44, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 6 }]);
    },
  },
  {
    mapId: 11,
    chunkId: 4,
    approvedId: 'ROP1-B194',
    // Approved ROP1-B194 (S02-W15): the APK's stuck-rod table branch sub[0]
    // COND 11(45) -> fn 6 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(45) & COND 6(1) -> fn 4 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[45,255,255] f6',
        'c6[1] c14[22] f3',
        'c6[1] f7',
        'f8',
      ])) return;
      table.branches.unshift([conditionNode(11, [45, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 4 }]);
    },
  },
  {
    mapId: 12,
    chunkId: 4,
    approvedId: 'ROP1-B195',
    // Approved ROP1-B195 (S02-W16): the APK's stuck-rod table branch sub[0]
    // COND 11(46) -> fn 10 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(46) & COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[46,255,255] f10',
        'c6[1] c14[20] f6',
        'c6[1] f11',
        'f12',
      ])) return;
      table.branches.unshift([conditionNode(11, [46, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 19,
    chunkId: 8,
    approvedId: 'ROP1-B196',
    // Approved ROP1-B196 (S02-W17): the APK's narrow-duct branch sub[0]
    // COND 11(83) -> fn 21 has no COND 6(1), so any held item plays the
    // narrow-duct line; the port inserts the wrong-item guard
    // COND 11(83) & COND 6(1) -> fn 7 before it.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[83,255,255] f21',
        'c6[1] c11[82,255,255] c9[5] c14[31] f22',
        'c6[1] c11[82,255,255] c14[31] f23',
        'c6[1] c11[81,255,255] c7[1] c14[33] f24',
        'c6[1] c11[81,255,255] c14[33] f25',
        'c6[1] f7',
        'c11[82,255,255] f21',
        'c11[80,81,255] f26',
      ])) return;
      table.branches.unshift([conditionNode(11, [83, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
]);
