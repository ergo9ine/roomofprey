// @ts-check
/* Offline machine states + the 50 s timeout (0xc300+0x50 @0x7fd14). */
export const ROP3_NET_ERROR_STATE = 2;
export const ROP3_NET_SMS_ERROR_STATE = 23;

/**
 * @param {any} list
 */
const freezeCalls = (list) => Object.freeze(list.map(/** @param {any} c */ (c) => Object.freeze(c)));

/* Network_Error @0x7f740: serverType low-byte==4 -> state 23 else state 2,
 *  then MyTimer_setFrameRateMenu + Network_Close. `viaCallback` only records
 *  the entry path for the host log. */
/**
 * @param {any} serverType
 * @param {any} viaCallback
 */
export function rop3NetErrorOutcome(serverType, viaCallback = false) {
  const to = ((serverType ?? 0) & 0xff) === 4 ? ROP3_NET_SMS_ERROR_STATE : ROP3_NET_ERROR_STATE;
  return Object.freeze({
    kind: 'error', to, viaCallback,
    calls: freezeCalls([
      ['NetMenu_changeNetState', 0, to], ['MyTimer_setFrameRateMenu'], ['Network_Close'],
    ]),
  });
}
