// @ts-check
import { withRevision, withOwner } from './owner.js';
import { requireCharStates } from './character.js';
import { requireKeywordStates } from './keyword-state.js';
import { OPTION_DEFAULTS, requireOptions, requireEndings, requireRtcm } from './options.js';

/**
 * Build a frozen immutable source snapshot for one menu opening.
 * The model copies every array so later VM mutation cannot move a menu.
 */
export function createSourceSnapshot(/** @type {any} */ { charStates, keywordStates, options, endings, catalogs, rtcmTexts, revision = 0, owner = null }) {
  requireCharStates(charStates);
  requireKeywordStates(keywordStates);
  requireOptions(options ?? [...OPTION_DEFAULTS]);
  requireEndings(endings ?? [0, 0, 0]);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  requireRtcm(rtcmTexts);
  if (!Number.isInteger(revision)) throw new TypeError('secondary-menu: revision must be an integer');
  const base = Object.freeze({
    charStates: Object.freeze([...charStates]),
    keywordStates: Object.freeze([...keywordStates]),
    options: Object.freeze([...(options ?? [...OPTION_DEFAULTS])]),
    endings: Object.freeze([...(endings ?? [0, 0, 0])]),
    catalogs,
    rtcmTexts: Object.freeze([...rtcmTexts]),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}
