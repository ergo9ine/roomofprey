/** Account controls belong to the browser, including during a paused game. */
export function isAccountPanelEvent(event) {
  const nodes = typeof event?.composedPath === 'function' ? event.composedPath() : [event?.target];
  return nodes.some(node => node?.closest?.('.rop-account'));
}
