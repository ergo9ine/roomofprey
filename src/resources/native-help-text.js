/**
 * Exact original help bank3 extraction (t/RTH_TOUCH, touch variant).
 *
 * Read-only APK evidence: VFS record 468, payload offset 3797871,
 * 1692 bytes, SHA256
 * 0baac5849d6d918ec231c4265bd3d26b6218e917d4edc4abb9eb52c06d684870.
 * Framing is the shared linked-text schema: u16LE total, u16LE count 16,
 * 16 absolute u16LE offsets, NUL-terminated CP949 strings.
 *
 * Titles are entries 0..7, bodies are entries 8..15 (body id = topic + 8).
 * `RAW_ENTRIES` stores the exact verbatim VFS record 468 decodings —
 * including original `;` breaks, `\\`/`$`/`&` bitmap controls, `인물파일파일`,
 * `KET`, and legacy contact/product wording. Approved Pack 1 text overlays
 * live declaratively in the Pack 1 help-overlay provider (registered via
 * `src/platform/contracts/patch-overlays.js`) and apply only under
 * `PatchPolicy` (`'patched'` mode); `'strict-original'`
 * serves `RAW_ENTRIES` verbatim. The help renderer must never create
 * actionable phone/network links from this text.
 *
 * Browser-safe/pure: no DOM, Audio, Buffer, process, or fs. All lookups
 * throw RangeError on out-of-range topics/ids instead of fabricating
 * content. Frozen on load.
 */

import {
  DEFAULT_PATCH_POLICY,
  getActivePatchPolicy,
} from '../platform/contracts/patch-policy.js';
import { lookupHelpOverlay } from '../platform/contracts/patch-overlays.js';

export const HELP_BANK_NAME = 't/RTH_TOUCH';
export const HELP_BANK_RECORD = 468;
export const HELP_BANK_OFFSET = 3797871;
export const HELP_BANK_SIZE = 1692;
export const HELP_BANK_SHA256 = '0baac5849d6d918ec231c4265bd3d26b6218e917d4edc4abb9eb52c06d684870';
export const HELP_TOPIC_COUNT = 8;
export const HELP_BODY_BASE_ID = 8;

const RAW_ENTRIES = Object.freeze([
  Object.freeze({ id: 0, byteOffset: 36, text: '검은 방' }),
  Object.freeze({ id: 1, byteOffset: 44, text: '기본 조작' }),
  Object.freeze({ id: 2, byteOffset: 54, text: '인벤토리' }),
  Object.freeze({ id: 3, byteOffset: 63, text: '게임진행방식' }),
  Object.freeze({ id: 4, byteOffset: 76, text: '멀티태스킹' }),
  Object.freeze({ id: 5, byteOffset: 87, text: '게임 문의' }),
  Object.freeze({ id: 6, byteOffset: 97, text: '제품 정보' }),
  Object.freeze({ id: 7, byteOffset: 107, text: '기타' }),
  Object.freeze({ id: 8, byteOffset: 112, text: '밀실을 조사하여 아이템과 힌트를 얻어 탈출하는 게임입니다.;모두를 초대한 범인의 정체와 사건의 전모를 밝혀내는 것이 최종 목표입니다.' }),
  Object.freeze({ id: 9, byteOffset: 243, text: '\\아이콘1번째$: 일반/아이템커서변경;\\아이콘2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘3번째$: 인물파일파일;\\아이콘4번째$: 키워드파일;\\아이콘5번째$: 게임저장;\\맵터치$:커서 이동/선택/조사/사용;\\MAP아이콘$: 미니맵보기;\\MENU아이콘$: 메뉴열기' }),
  Object.freeze({ id: 10, byteOffset: 486, text: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.' }),
  Object.freeze({ id: 11, byteOffset: 836, text: '-커서를 이동하며 방 안을 조사합니다.;-아이템과 키워드를 입수합니다.;-입수한 내용은 게임 내 메뉴에서 확인 가능합니다.;-지정된 장소에 적절한 아이템을 사용하여 조건이 만족되면 다음 이벤트가 발생합니다.;[진행의 힌트];-인물들과의 대화에서 단서가 나오기도 합니다.;-키워드에 유의하세요.;-아이템의 분해와 조합을 2회 이상 해야 하는 경우도 있습니다.' }),
  Object.freeze({ id: 12, byteOffset: 1176, text: '멀티태스킹 지원 단말기에서는 통화 중  또는 멀티태스킹 KET 구동 시 어플리케이션이 일시 정지되지 않을 수 있습니다.' }),
  Object.freeze({ id: 13, byteOffset: 1289, text: '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787' }),
  Object.freeze({ id: 14, byteOffset: 1372, text: '제명:;검은방-밀실탈출;이용등급:;전체이용가;등급분류일자:;2008.7.18;상호:일렉트로닉;아츠코리아(유);등급분류번호:;MO-080718-027;제작,배급업신고번호:1999-00001' }),
  Object.freeze({ id: 15, byteOffset: 1529, text: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제종료를 하시면 세이브 데이터의 손실 등 여러가지 문제가 발생 할 수 있습니다.' }),
]);

/** Memoized patched bank, computed lazily so a provider registered after
 * this module loads is still picked up (never frozen to raw fallbacks). */
let patchedEntriesCache = null;
function patchedEntries() {
  if (patchedEntriesCache === null) {
    patchedEntriesCache = Object.freeze(RAW_ENTRIES.map((raw) => {
      const text = lookupHelpOverlay(raw.text, { id: raw.id, policy: DEFAULT_PATCH_POLICY });
      return text === raw.text ? raw : Object.freeze({ id: raw.id, byteOffset: raw.byteOffset, text });
    }));
  }
  return patchedEntriesCache;
}

function requireTopic(topic) {
  if (!Number.isInteger(topic) || topic < 0 || topic >= HELP_TOPIC_COUNT) {
    throw new RangeError(`native-help-text: bad topic ${String(topic)}`);
  }
  return topic;
}

function requireEntryId(id) {
  if (!Number.isInteger(id) || id < 0 || id >= RAW_ENTRIES.length) {
    throw new RangeError(`native-help-text: bad entry ${String(id)}`);
  }
  return id;
}

function resolvePolicy(opts) {
  return opts?.policy ?? getActivePatchPolicy();
}

function resolveEntry(id, policy) {
  const raw = RAW_ENTRIES[id];
  if (policy.isStrictOriginal) return raw;
  if (policy === DEFAULT_PATCH_POLICY) return patchedEntries()[id];
  const text = lookupHelpOverlay(raw.text, { id, policy });
  return text === raw.text ? raw : Object.freeze({ id: raw.id, byteOffset: raw.byteOffset, text });
}

/** Bank entry by native id 0..15 (titles 0..7, bodies 8..15), respecting `PatchPolicy`. */
export function getHelpEntry(id, opts) {
  requireEntryId(id);
  return resolveEntry(id, resolvePolicy(opts));
}

/** Title for topic 0..7 (bank id = topic), respecting `PatchPolicy`. */
export function getHelpTitle(topic, opts) {
  requireTopic(topic);
  return resolveEntry(topic, resolvePolicy(opts)).text;
}

/** Body for topic 0..7 (bank id = topic + 8), respecting `PatchPolicy`. */
export function getHelpBody(topic, opts) {
  requireTopic(topic);
  return resolveEntry(topic + HELP_BODY_BASE_ID, resolvePolicy(opts)).text;
}

/** Topic title/body pair with native bank ids and byte offsets, respecting `PatchPolicy`. */
export function getHelpTopic(topic, opts) {
  requireTopic(topic);
  const policy = resolvePolicy(opts);
  const title = resolveEntry(topic, policy);
  const body = resolveEntry(topic + HELP_BODY_BASE_ID, policy);
  return Object.freeze({ topic, titleId: title.id, bodyId: body.id, title: title.text, body: body.text });
}

/** Full frozen bank (16 entries, provenance-checked shape), respecting `PatchPolicy`. */
export function getHelpBank(opts) {
  const policy = resolvePolicy(opts);
  if (policy.isStrictOriginal) return RAW_ENTRIES;
  if (policy === DEFAULT_PATCH_POLICY) return patchedEntries();
  return Object.freeze(RAW_ENTRIES.map((raw) => resolveEntry(raw.id, policy)));
}
