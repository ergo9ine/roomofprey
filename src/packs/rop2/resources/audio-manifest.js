// @ts-check
/** GAME-PACK 2 (RoP2) served-audio lookup — pure table, no I/O.
 *
 * id -> `/assets2/audio/<hash>.ogg` for the 16 BGM + 28 SFX tracks, derived
 * from `public/assets2/manifest.json` `audio[]` (recordIndex 811..826 =
 * snd/S_BG_00..15.ogg, 827..854 = snd/S_EFF_00..27.ogg; extraction verified
 * [ok] in `.analysis/rop2/spec-port/audio.md` §Current port state). The
 * record-name templates themselves are cited in `src/game/rop2/audio.js`
 * (str 0x86670 'snd/S_BG_%02d.ogg', str 0x86648 'snd/S_EFF_%02d.ogg' — NO
 * leading underscore, unlike RoP1's `snd/_S_BG_`).
 *
 * tests/rop2-audio.test.js re-derives this table from the manifest on every
 * run and checks every `file` exists under public/assets2/audio/.
 */

import { currentSiteBase, resolveAssetSrc } from '../../../resources/assets.js';

/**
 * @typedef {object} AudioRecord
 * @property {number} id
 * @property {string} recordName
 * @property {string} src
 * @property {string} file
 * @property {number} size
 * @property {string} sha256
 * @property {number} recordIndex
 */

/** @type {ReadonlyArray<AudioRecord>} */
const bgm = Object.freeze([
  { id: 0, recordName: 'snd/S_BG_00.ogg', src: '/assets2/audio/b547cbbe.ogg', file: 'b547cbbe.ogg', size: 812602, sha256: '547a7907754cf191167543970e69fc858d855d2455e3e53d015c9d52783b5310', recordIndex: 811 },
  { id: 1, recordName: 'snd/S_BG_01.ogg', src: '/assets2/audio/b559e43f.ogg', file: 'b559e43f.ogg', size: 599700, sha256: '460bdc748053dc8af38e853096f8d48f3d6efbd1c8c74e6b59d6d4a02d24bce2', recordIndex: 812 },
  { id: 2, recordName: 'snd/S_BG_02.ogg', src: '/assets2/audio/b56bfcc0.ogg', file: 'b56bfcc0.ogg', size: 264020, sha256: 'd3e9b395661459902ad19b5756f842c0b2f67ca14708bf0fffb58d793029a45d', recordIndex: 813 },
  { id: 3, recordName: 'snd/S_BG_03.ogg', src: '/assets2/audio/b57e1541.ogg', file: 'b57e1541.ogg', size: 623605, sha256: 'c3e5ed732ed5417e3a381cf96aba3a61f8e5d603a586aeadefc91f2b3f0d498f', recordIndex: 814 },
  { id: 4, recordName: 'snd/S_BG_04.ogg', src: '/assets2/audio/b5902dc2.ogg', file: 'b5902dc2.ogg', size: 421102, sha256: 'f64c9329b9076bb2cca021c5e86fcab1c75249f4bc7d1eb3e7f439e0ce89b3e4', recordIndex: 815 },
  { id: 5, recordName: 'snd/S_BG_05.ogg', src: '/assets2/audio/b5a24643.ogg', file: 'b5a24643.ogg', size: 146736, sha256: '85561382a576bfea65bf01ec573264026c3a1d4dbdbc1ccda7ef6285ae128bcd', recordIndex: 816 },
  { id: 6, recordName: 'snd/S_BG_06.ogg', src: '/assets2/audio/b5b45ec4.ogg', file: 'b5b45ec4.ogg', size: 160674, sha256: 'c7349e152e1af81c649303bf94cbed4fd503340c0bb095d5eb058798c857bbd0', recordIndex: 817 },
  { id: 7, recordName: 'snd/S_BG_07.ogg', src: '/assets2/audio/b5c67745.ogg', file: 'b5c67745.ogg', size: 201890, sha256: 'ea3b08210a09bb2e6d33202f7e7009f51e1869e4e4a5c19f74a7ce9044446792', recordIndex: 818 },
  { id: 8, recordName: 'snd/S_BG_08.ogg', src: '/assets2/audio/b5d88fc6.ogg', file: 'b5d88fc6.ogg', size: 170321, sha256: '274a277a7ca77393d176547f507dd073fad6b54bf5807ed953ba2d32679afa62', recordIndex: 819 },
  { id: 9, recordName: 'snd/S_BG_09.ogg', src: '/assets2/audio/b5eaa847.ogg', file: 'b5eaa847.ogg', size: 124164, sha256: '930832754909505b6c4ddfd7ad85727ec297ad304dabb484554b1f5770234a92', recordIndex: 820 },
  { id: 10, recordName: 'snd/S_BG_10.ogg', src: '/assets2/audio/b79cf45f.ogg', file: 'b79cf45f.ogg', size: 155296, sha256: '2d6099386dd6871c5cde8bbe103e1319879e6cb8566513eef9b43dc23d2a9351', recordIndex: 821 },
  { id: 11, recordName: 'snd/S_BG_11.ogg', src: '/assets2/audio/b7af0ce0.ogg', file: 'b7af0ce0.ogg', size: 138563, sha256: '307d4398a6ca010265ee5a25bd1b4c8c083d9b072ffdc8791da7d59bb0699e1d', recordIndex: 822 },
  { id: 12, recordName: 'snd/S_BG_12.ogg', src: '/assets2/audio/b7c12561.ogg', file: 'b7c12561.ogg', size: 455376, sha256: 'e197fa8761e5baf29b505ce88d87c9a00e4778276c6e4589156409b46bc7fab3', recordIndex: 823 },
  { id: 13, recordName: 'snd/S_BG_13.ogg', src: '/assets2/audio/b7d33de2.ogg', file: 'b7d33de2.ogg', size: 338321, sha256: 'b77d1ead9d73d101adff38102d2b71c3b5291262c55f5776171957f6c6c239cc', recordIndex: 824 },
  { id: 14, recordName: 'snd/S_BG_14.ogg', src: '/assets2/audio/b7e55663.ogg', file: 'b7e55663.ogg', size: 166520, sha256: 'e42762d4075bebf3f7a98dc8639f3bf2186f3bdb827945039525f72ac44ebfcb', recordIndex: 825 },
  { id: 15, recordName: 'snd/S_BG_15.ogg', src: '/assets2/audio/b7f76ee4.ogg', file: 'b7f76ee4.ogg', size: 160599, sha256: 'c2e192badaa2b859cbea2957710a5e62b72645e5313a8de29440ad12c1a278cd', recordIndex: 826 },
]);

/** @type {ReadonlyArray<AudioRecord>} */
const sfx = Object.freeze([
  { id: 0, recordName: 'snd/S_EFF_00.ogg', src: '/assets2/audio/05689226.ogg', file: '05689226.ogg', size: 5286, sha256: 'bd1d3f4f3449d306f9c961d7a3c4adb7d045e8b899c06e7066945ac4916235a0', recordIndex: 827 },
  { id: 1, recordName: 'snd/S_EFF_01.ogg', src: '/assets2/audio/057aaaa7.ogg', file: '057aaaa7.ogg', size: 8496, sha256: 'c78daa9f7c42f9b4d848d0a8a0dd7704193d8eb5e70a06eff0a6434d5dbaf530', recordIndex: 828 },
  { id: 2, recordName: 'snd/S_EFF_02.ogg', src: '/assets2/audio/058cc328.ogg', file: '058cc328.ogg', size: 9623, sha256: '816d9a45f7343dc051b109c6dc7b872c3f175fd4b48ef94cd22214ff71dc7ac0', recordIndex: 829 },
  { id: 3, recordName: 'snd/S_EFF_03.ogg', src: '/assets2/audio/059edba9.ogg', file: '059edba9.ogg', size: 13773, sha256: 'd2c923ff39dbda13430fa417038ecd5961c97c1d80b52973365bf1bba3e4ac84', recordIndex: 830 },
  { id: 4, recordName: 'snd/S_EFF_04.ogg', src: '/assets2/audio/05b0f42a.ogg', file: '05b0f42a.ogg', size: 4052, sha256: '0e1d12dc1ab2db8c4026cb204c482c2fad912d1384a5a3af808bb9a9dda83d8d', recordIndex: 831 },
  { id: 5, recordName: 'snd/S_EFF_05.ogg', src: '/assets2/audio/05c30cab.ogg', file: '05c30cab.ogg', size: 4433, sha256: '6d0de8c02786b6ead415c9e345f38a2eeca7633bcfd418318a53af1075ae22f7', recordIndex: 832 },
  { id: 6, recordName: 'snd/S_EFF_06.ogg', src: '/assets2/audio/05d5252c.ogg', file: '05d5252c.ogg', size: 4085, sha256: '9197509e257a31acf967c78cfa5b01d3a1df961100596d859fd6682f2c7c715a', recordIndex: 833 },
  { id: 7, recordName: 'snd/S_EFF_07.ogg', src: '/assets2/audio/05e73dad.ogg', file: '05e73dad.ogg', size: 5991, sha256: 'f7e7951378a1764db00f1073d629b9e6a20e041f603f1e5ded9112055f34262c', recordIndex: 834 },
  { id: 8, recordName: 'snd/S_EFF_08.ogg', src: '/assets2/audio/05f9562e.ogg', file: '05f9562e.ogg', size: 4192, sha256: '24f64087b2914d0116dfaef8bae2e7a2648b77343714070b4b17756d69a8eaa5', recordIndex: 835 },
  { id: 9, recordName: 'snd/S_EFF_09.ogg', src: '/assets2/audio/060b6eaf.ogg', file: '060b6eaf.ogg', size: 11300, sha256: '74f11b901e0dddd21782cbf93e7d3e0fa136a751643af973082287ec5b343f5b', recordIndex: 836 },
  { id: 10, recordName: 'snd/S_EFF_10.ogg', src: '/assets2/audio/07bdbac7.ogg', file: '07bdbac7.ogg', size: 9555, sha256: 'e51ae3db1add323002a6183474a697bbd36f99bca508f3aecfafc2419b45fa25', recordIndex: 837 },
  { id: 11, recordName: 'snd/S_EFF_11.ogg', src: '/assets2/audio/07cfd348.ogg', file: '07cfd348.ogg', size: 18092, sha256: '9000f0afacff1229e0423d91bc95e975987b0d916925d933300aeef26e9193c5', recordIndex: 838 },
  { id: 12, recordName: 'snd/S_EFF_12.ogg', src: '/assets2/audio/07e1ebc9.ogg', file: '07e1ebc9.ogg', size: 15384, sha256: 'a8ff27fb7d4ed1ee8797f0c7c47f644792f36ee8518142ae897228b454c3b697', recordIndex: 839 },
  { id: 13, recordName: 'snd/S_EFF_13.ogg', src: '/assets2/audio/07f4044a.ogg', file: '07f4044a.ogg', size: 15384, sha256: 'a8ff27fb7d4ed1ee8797f0c7c47f644792f36ee8518142ae897228b454c3b697', recordIndex: 840 },
  { id: 14, recordName: 'snd/S_EFF_14.ogg', src: '/assets2/audio/08061ccb.ogg', file: '08061ccb.ogg', size: 10626, sha256: 'aca16ee7721f8ade27668ff748e3e3360279f1bd1d9bd12ff2daa0d240dd9207', recordIndex: 841 },
  { id: 15, recordName: 'snd/S_EFF_15.ogg', src: '/assets2/audio/0818354c.ogg', file: '0818354c.ogg', size: 17313, sha256: '4c277442bf904f55ab498f93b922e841fadaaab6576af620339e7c72c5781f08', recordIndex: 842 },
  { id: 16, recordName: 'snd/S_EFF_16.ogg', src: '/assets2/audio/082a4dcd.ogg', file: '082a4dcd.ogg', size: 11256, sha256: '4c1cd67639558fb86f41f895daf537fcabb0ebba96f6b12c0c478226ccda16e7', recordIndex: 843 },
  { id: 17, recordName: 'snd/S_EFF_17.ogg', src: '/assets2/audio/083c664e.ogg', file: '083c664e.ogg', size: 11548, sha256: '95d0a4b59c8b1337fae0141af63a672caee77e711fb641dbb8556b34b967af92', recordIndex: 844 },
  { id: 18, recordName: 'snd/S_EFF_18.ogg', src: '/assets2/audio/084e7ecf.ogg', file: '084e7ecf.ogg', size: 8488, sha256: '206bc1a8b7724a4188be62897159b13c8d4ccec7b8a00dc04be62b289ee96d4c', recordIndex: 845 },
  { id: 19, recordName: 'snd/S_EFF_19.ogg', src: '/assets2/audio/08609750.ogg', file: '08609750.ogg', size: 7259, sha256: 'c831a979e2db38ddeacfed908a6e44f69acfe38c1a20cf1ec361a1ccfdf33d38', recordIndex: 846 },
  { id: 20, recordName: 'snd/S_EFF_20.ogg', src: '/assets2/audio/0a12e368.ogg', file: '0a12e368.ogg', size: 13348, sha256: '7851928fc432fc2acc0308032a90e12b59ea0e3f8feb0d20a66c8777b1c21414', recordIndex: 847 },
  { id: 21, recordName: 'snd/S_EFF_21.ogg', src: '/assets2/audio/0a24fbe9.ogg', file: '0a24fbe9.ogg', size: 9233, sha256: '11052681952fcd8479dd1ef2aeb3b7241c7a86c58ddd470c3ace17579c175570', recordIndex: 848 },
  { id: 22, recordName: 'snd/S_EFF_22.ogg', src: '/assets2/audio/0a37146a.ogg', file: '0a37146a.ogg', size: 13173, sha256: '6e26de635613428809d82dc5da82061ef36f603e852be3af52519977079f3840', recordIndex: 849 },
  { id: 23, recordName: 'snd/S_EFF_23.ogg', src: '/assets2/audio/0a492ceb.ogg', file: '0a492ceb.ogg', size: 10566, sha256: 'f5c5b395b235e269d83e468f0aab81780cfa92ebba1ecf7125eafee56e2f5276', recordIndex: 850 },
  { id: 24, recordName: 'snd/S_EFF_24.ogg', src: '/assets2/audio/0a5b456c.ogg', file: '0a5b456c.ogg', size: 4928, sha256: 'b896a8426d0641adfc86e07f6c64de5e50c87835a36e468d48f9d57b0ce19cbe', recordIndex: 851 },
  { id: 25, recordName: 'snd/S_EFF_25.ogg', src: '/assets2/audio/0a6d5ded.ogg', file: '0a6d5ded.ogg', size: 13203, sha256: 'c84a18668e62f4e1fef726b394f49ec75a531582e7ed48f94c19089e49637db3', recordIndex: 852 },
  { id: 26, recordName: 'snd/S_EFF_26.ogg', src: '/assets2/audio/0a7f766e.ogg', file: '0a7f766e.ogg', size: 3686, sha256: '689ecae59549beea19cfc2e750ccbbe2640838093df9de2503ddaa1ac5e126ca', recordIndex: 853 },
  { id: 27, recordName: 'snd/S_EFF_27.ogg', src: '/assets2/audio/0a918eef.ogg', file: '0a918eef.ogg', size: 6068, sha256: '12c5cec9f4585af2d4c9ac7156a840e51f808a9d1bdade1a93780ce5a8466d29', recordIndex: 854 },
]);

export const AUDIO_ASSETS_ROP2 = Object.freeze({ bgm, sfx });

/** 'snd/S_BG_00.ogg' -> the served-src record (both kinds, keyed by record name). */
/** @type {Readonly<Record<string, AudioRecord>>} */
export const AUDIO_BY_RECORD_NAME_ROP2 = Object.freeze(
  Object.fromEntries([...bgm, ...sfx].map((r) => [r.recordName, Object.freeze(r)])),
);

/**
 * @param {string} kind
 * @param {number} id
 * @returns {AudioRecord}
 */
export function audioRecordFor(kind, id) {
  const list = kind === 'bgm' ? bgm : kind === 'sfx' ? sfx : null;
  if (!list) throw new RangeError(`audio-manifest: kind must be 'bgm' or 'sfx', got ${kind}`);
  const rec = list[id];
  if (!rec) throw new RangeError(`audio-manifest: no ${kind} id ${id} (bgm 0..15, sfx 0..27)`);
  return rec;
}

/**
 * The served audio URL resolved against `base` (defaults to `currentSiteBase()`).
 * @param {string} kind
 * @param {number} id
 * @param {string} [base]
 * @returns {string}
 */
export function audioSrc(kind, id, base = currentSiteBase()) {
  return resolveAssetSrc(audioRecordFor(kind, id).src, base);
}
/** @type {(id: number, base?: string) => string} */
export const bgmSrc = (id, base = currentSiteBase()) => audioSrc('bgm', id, base);
/** @type {(id: number, base?: string) => string} */
export const sfxSrc = (id, base = currentSiteBase()) => audioSrc('sfx', id, base);
