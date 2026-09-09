// S24-08: single declared pack-flag script for the normal HTML pins.
// The head carries one synchronous inline pack-flag script plus the module
// entry; saved fixtures with one script stay valid. The pin is the exact
// full <script>...</script> element text shipped in public/index.html
// (cited by the HTML comment immediately before it).
import assert from 'node:assert/strict';

export const S24_08_PACK_FLAG_SCRIPT = "<script>/* S24-08: pack-1 boot-loading visible from the first paint. The game\n   module cannot run before its ~160 imports finish, so the pack flag must\n   exist synchronously while parsing. Mirrors shouldShowFrontDoor\n   (src/ui/game-select.js) + parseGameSelection (src/game/registry.js):\n   set data-pack=\"1\" only when the URL boots pack 1 (?game=1, or\n   ?inspect=1 with no game or game=1); never on a bare URL, ?select=...,\n   or ?game=2..99. */\n(function(){try{var q=new URLSearchParams(location.search);if(q.has('select'))return;var g=q.get('game');var canon=g!==null&&/^[1-9][0-9]?$/.test(g);if(q.has('game')){if(!canon)return;}else{if(!q.has('inspect'))return;}var raw=g;var n=(raw===null||raw==='')?1:Number(raw);var id=(Number.isInteger(n)&&n>=1)?n:1;if(id===1)document.documentElement.setAttribute('data-pack','1');}catch(e){}})();</script>";
export const S24_08_PACK_FLAG_SHA256 = '6efecf6dfc82582845bb170f2753186de5dfc481cb41bd4f035b1389ff3dfc82';

/** Assert the script elements of a static HTML source.
 * Accepts exactly one module-entry script (saved fixtures) or exactly the
 * declared S24-08 pack-flag script followed by the module entry, in the head
 * before the stylesheet. Any edited or different inline script fails.
 */
export function assertNormalHtmlScripts(source) {
  assert.equal(typeof source, 'string', 'static HTML source required');
  const scriptTags = source.match(/<script\b[^>]*>/gi) ?? [];
  assert.ok(scriptTags.length === 1 || scriptTags.length === 2, 'At most the module entry plus the S24-08 pack-flag script');
  if (scriptTags.length === 1) {
    assert.match(scriptTags[0], /^<script type="module" src="src\/(?:app|entry)\.js">$/i, 'Sole script is the module entry');
    return;
  }
  assert.match(scriptTags[0], /^<script>$/i, 'S24-08 pack-flag is a classic script');
  assert.match(scriptTags[1], /^<script type="module" src="src\/(?:app|entry)\.js">$/i, 'Module entry is second');
  const firstStart = source.indexOf(scriptTags[0]);
  assert.ok(firstStart >= 0, 'Pack-flag opening found');
  const closeIdx = source.indexOf('</script>', firstStart);
  assert.ok(closeIdx >= 0, 'Pack-flag closing found');
  const full = source.slice(firstStart, closeIdx + '</script>'.length);
  assert.equal(full, S24_08_PACK_FLAG_SCRIPT, 'S24-08 pack-flag must equal the declared pinned script');
  const cssIdx = source.indexOf('<link rel="stylesheet"');
  assert.ok(cssIdx >= 0 && firstStart < cssIdx, 'Pack-flag runs before the stylesheet');
  const secondStart = source.indexOf(scriptTags[1], closeIdx + '</script>'.length);
  assert.ok(secondStart > firstStart, 'Module entry is second');
}
