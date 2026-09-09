/** Browser-native linked-text banks (t/_T_L load menu, t/_T_S credits).
 *
 * Native framing (ARM, this APK): [u16LE totalSize][u16LE count]
 * [u16LE offsets[count]] then NUL-terminated CP949 strings to exact EOF
 * (`getLinkedText` 0x5dc44 reads a signed i16 offset per string id;
 * `getLinkedTextSize` 0x5dc70 scans to NUL capped at 1000 bytes).
 *
 * Proven content (scripts/extract_linked_text.mjs, exact bytes + SHA256):
 * - `load` (t/_T_L, 9 entries): new-data/continue/overwrite-confirm
 *   menu strings. Entry 8 is six literal '?' bytes, preserved verbatim.
 * - `credits` (t/_T_S, 2 entries): the original GameOver kind-2
 *   happy-ending roll — full Cast/Credit staff roll, then "THE END".
 *
 * Browser-safe: plain JSON traversal only, never Buffer, process, fs.
 * Lookups never fabricate content and throw RangeError/TypeError on
 * missing banks/entries.
 */

export const LINKED_TEXT_FORMAT = 'roomofprey-linked-text-v1';

function assertBank(linked, bank) {
  if (!linked || linked.format !== LINKED_TEXT_FORMAT || linked.schemaVersion !== 1) {
    throw new TypeError('linked-text: unexpected schema');
  }
  const group = linked.banks?.[bank];
  if (!group || !Array.isArray(group.entries)) {
    throw new RangeError(`linked-text: missing bank ${String(bank)}`);
  }
  return group;
}

/** Generic linked-text lookup by native bank/entry IDs. */
export function getLinkedEntry(linked, bank, id) {
  const group = assertBank(linked, bank);
  if (!Number.isInteger(id) || id < 0 || id >= group.entries.length) {
    throw new RangeError(`linked-text: bank ${bank} has no entry ${String(id)}`);
  }
  const entry = group.entries[id];
  if (!entry || entry.id !== id || typeof entry.text !== 'string') {
    throw new RangeError(`linked-text: bank ${bank} entry ${id} mismatch`);
  }
  return entry;
}

/** Entry text (never invented; missing entries throw). */
export function getLinkedText(linked, bank, id) {
  if (bank === 'rti') {
    if (!Number.isInteger(id) || id < 0 || id >= TRTI_BANK.length) {
      throw new RangeError(`linked-text: bank rti has no entry ${String(id)}`);
    }
    return TRTI_BANK[id];
  }
  return getLinkedEntry(linked, bank, id).text;
}

/** Entry count for a native linked-text bank. */
export function getLinkedCount(linked, bank) {
  if (bank === 'rti') return TRTI_BANK.length;
  return assertBank(linked, bank).entries.length;
}

/** Load-menu strings (t/_T_L) are served verbatim via getLinkedText(linked, 'load', id). */

/** Original credits roll lines (t/_T_S entry 0, ';'-separated). */
export function getCreditsLines(linked) {
  return getLinkedText(linked, 'credits', 0).split(';');
}

/** Original credits closer (t/_T_S entry 1: "THE END"). */
export function getCreditsCloser(linked) {
  return getLinkedText(linked, 'credits', 1);
}

/** Native bank 4 (t/RTI, record 469, 143 bytes, 9 entries): customer support & info strings. */
export const TRTI_BANK = Object.freeze([
  '게임문의',
  '일렉트로닉아츠',
  '코리아(유)',
  '02-565-8062',
  'www.eamobile.co.kr',
  'surpport@eamobile.co.kr',
  '버전:V.1.0.0',
  '선물하기',
  '껨존가기',
]);

/** Info-menu customer support strings (t/RTI). */
export function getTrtiText(id) {
  if (!Number.isInteger(id) || id < 0 || id >= TRTI_BANK.length) {
    throw new RangeError(`linked-text: bank rti has no entry ${String(id)}`);
  }
  return TRTI_BANK[id];
}

/** Validate + freeze a linked-text JSON payload; immutable handle. */
export function loadLinkedText(json) {
  if (!json || json.format !== LINKED_TEXT_FORMAT || json.schemaVersion !== 1) {
    throw new Error('linked-text: unexpected schema');
  }
  for (const bank of ['load', 'credits']) {
    const group = json.banks?.[bank];
    if (!group || !Array.isArray(group.entries)) throw new Error(`linked-text: bank ${bank} malformed`);
    group.entries.forEach((entry, index) => {
      if (!entry || entry.id !== index || typeof entry.text !== 'string') {
        throw new Error(`linked-text: bank ${bank} entry ${index} malformed`);
      }
      if (!Number.isInteger(entry.byteOffset) || entry.byteOffset < 0
        || !Number.isInteger(entry.size) || entry.size <= 0) {
        throw new Error(`linked-text: bank ${bank} entry ${index} offset mismatch`);
      }
    });
  }
  return Object.freeze({
    format: json.format,
    schemaVersion: json.schemaVersion,
    sources: Object.freeze({ ...(json.sources || {}) }),
    banks: Object.freeze(Object.fromEntries(
      Object.entries(json.banks).map(([key, group]) => [
        key,
        Object.freeze({ ...group, entries: Object.freeze(group.entries.map((entry) => Object.freeze({ ...entry }))) }),
      ]),
    )),
    diagnostics: Object.freeze({ ...(json.diagnostics || {}) }),
  });
}

/** Alias matching other resource loaders; identical strict validation. */
export function createLinkedText(json) {
  return loadLinkedText(json);
}
