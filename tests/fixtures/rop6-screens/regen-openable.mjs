/** Regenerate `openable.json` — the P6-X screens-census fixture (round-6 job
 *  rop6-screens2). Everything is MEASURED from shipped bytes, never typed:
 *   - per-form shown-view touchable counts (gameui.png through the SAME
 *     ftt.js/forms.js pipeline the runtime uses);
 *   - the SET_15 episode table snapshot (xlsx.png through the real decoder)
 *     — the row list `EpisodeMenu::__Init @0x18bc44` reads locally.
 * Run: node tests/fixtures/rop6-screens/regen-openable.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { parseRoP6Tables, getRoP6Text } from '../../../src/packs/rop6/core/tables.js';
import { parseFttContainer, decodeFttEntry } from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP6Forms, ROP6_ID_HIDDEN } from '../../../src/packs/rop6/ui/forms.js';
import {
  rop6ShownIdWord,
  roP6EpisodeRowsModel,
  ROP6_EPISODE_SET,
  ROP6_EPISODE_RECORD_SIZE,
  ROP6_EPISODE_GOAL_SET,
  ROP6_EPISODE_GOAL_RECORD_SIZE,
} from '../../../src/packs/rop6/ui/screens.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..', '..', '..');
const A6 = path.join(ROOT, 'public', 'assets6');

function loadForms() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  return parseRoP6Forms(dec.get('/0'), blobs).forms;
}

const forms = loadForms();
const touchable = forms.map((f) => {
  const shown = (c) => ((rop6ShownIdWord(c) & 0x1c000) === 0x4000);
  return { formId: f.formId, registered: f.regOrder.length, shownTouchable: f.regOrder.filter(shown).length, authoredHidden: f.regOrder.filter((c) => (c.idWord & ROP6_ID_HIDDEN) !== 0).length };
});

const xbytes = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
const tables = parseRoP6Tables(new Uint8Array(xbytes.buffer, xbytes.byteOffset, xbytes.byteLength), { decompress: decompressLzmaAlone });
const sheet = tables.sheets[`SET_${String(ROP6_EPISODE_SET).padStart(2, '0')}`];
const goalSheet = tables.sheets[`SET_${String(ROP6_EPISODE_GOAL_SET).padStart(2, '0')}`];
const model = roP6EpisodeRowsModel({
  records: sheet.rows,
  count: sheet.count,
  textAt: (o) => getRoP6Text(tables, o),
  goalRecords: goalSheet.rows,
  goalCount: goalSheet.count,
});
if (model.rows.some((r) => r.summary.length > 80)) { /* summaries are kept truncated below */ }

const episode = {
  set: ROP6_EPISODE_SET,
  recordSize: ROP6_EPISODE_RECORD_SIZE,
  count: sheet.count,
  stride: sheet.stride,
  goalSet: ROP6_EPISODE_GOAL_SET,
  goalRecordSize: ROP6_EPISODE_GOAL_RECORD_SIZE,
  goalCount: goalSheet.count,
  // P6-AP row->goal bind, the WHOLE SET_16 scan in device order
  // (@0x18bd50-@0x18bdd0: s32@+0xc = row, s16@+4 == 0 -> main vector).
  goalRows: model.rows.map((r) => ({ index: r.index, goalIdx: r.goalIdx, goalList: r.goalList })),
  rows: model.rows.map((r) => ({ ...r, summary: r.summary.slice(0, 40) })),
};

const out = {
  generatedBy: 'tests/fixtures/rop6-screens/regen-openable.mjs',
  sources: {
    gameui: 'public/assets6/containers/gameui.png (ftt decode -> parseRoP6Forms, shown view = Show clears bit15 @0x1ba4a0)',
    xlsx: 'public/assets6/blobs/xlsx.png/container.bin (parseRoP6Tables, SET_15 = enum 0xf @0x18bc4e)',
  },
  touchable,
  episode,
};
const target = path.join(here, 'openable.json');
fs.writeFileSync(target, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
const zero = touchable.filter((t) => t.shownTouchable === 0).map((t) => t.formId);
console.log(`wrote ${path.relative(ROOT, target)}: 56 forms, zero-touchable ${JSON.stringify(zero)}, episode rows ${episode.count}`);
