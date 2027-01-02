// @ts-check
/* Rop2 saves adapter — profile module (split from saves.js; the saves.js facade is the public entrypoint). */
import { encodeOptionSave } from '../../../domain/saves.js';
import { NATIVE_OPTION_FORMAT, toHex } from './shared.js';

/**
 * @param {any} env
 * @param {string} profileFormat
 * @returns {any}
 */
export function parseValidProfileEnvelope(env, profileFormat) {
  if (!env || env.corrupt || env.format !== profileFormat) return null;
  if (!Array.isArray(env.options) || env.options.length !== 7) return null;
  if (!Array.isArray(env.endings) || env.endings.length !== 4) return null;
  for (let i = 0; i < 7; i += 1) {
    if (!Number.isInteger(env.options[i]) || env.options[i] < 0 || env.options[i] > 255) return null;
  }
  for (let i = 0; i < 4; i += 1) {
    if (!Number.isInteger(env.endings[i]) || env.endings[i] < 0 || env.endings[i] > 255) return null;
  }
  const rawSms = env.smsAgreeCount ?? env.didAgreeSmsCnt;
  const hasSms = Number.isInteger(rawSms);
  return {
    options: [...env.options],
    endings: [...env.endings],
    smsAgreeCount: hasSms ? ((rawSms | 0) & 0xff) : null,
    hasSms,
  };
}

/**
 * @param {any} options
 * @param {any} endings
 * @param {number} smsAgreeCount
 * @param {string} profileFormat
 * @returns {any}
 */
export function buildProfileEnvelopes(options, endings, smsAgreeCount, profileFormat) {
  const sms = (smsAgreeCount | 0) & 0xff;
  const sob = encodeOptionSave({ options, endings, smsAgreeCount: sms });
  return {
    sobEnv: { format: NATIVE_OPTION_FORMAT, sob: toHex(sob) },
    profileEnv: {
      format: profileFormat, version: 1,
      options: [...options], endings: [...endings],
      smsAgreeCount: sms, didAgreeSmsCnt: sms,
    },
  };
}

/**
 * @param {any} decoded
 * @returns {any}
 */
export function formatLoadedSob(decoded) {
  const smsAgreeCount = (decoded.smsAgreeCount | 0) & 0xff;
  return {
    ...decoded,
    options: [...decoded.options],
    endings: [...decoded.endings],
    smsAgreeCount,
    didAgreeSmsCnt: smsAgreeCount,
    via: 'sob',
  };
}

/**
 * @param {any} profileState
 * @param {any} fallbackOptions
 * @returns {any[]}
 */
export function resolveStoredOptions(profileState, fallbackOptions) {
  if (profileState.sob) return [...profileState.sob.options];
  if (profileState.profile) return [...profileState.profile.options];
  return fallbackOptions;
}

/**
 * @param {any} profileState
 * @param {any} profile
 * @returns {any[]}
 */
export function resolveStoredEndings(profileState, profile) {
  if (profileState.sob) return [...profileState.sob.endings];
  if (profileState.profile) return [...profileState.profile.endings];
  if (Array.isArray(profile?.endings)) return [...profile.endings];
  return [0, 0, 0, 0];
}

/**
 * @param {any} profileState
 * @param {any} profile
 * @param {any} liveProfile
 * @returns {number}
 */
export function endSwitchSmsAgreeCount(profileState, profile, liveProfile) {
  const fallbackSms = profile?.smsAgreeCount ?? profile?.didAgreeSmsCnt
    ?? liveProfile?.smsAgreeCount ?? liveProfile?.didAgreeSmsCnt ?? 0;
  if (profileState.sob) return profileState.sob.smsAgreeCount & 0xff;
  if (profileState.profile?.hasSms) return profileState.profile.smsAgreeCount;
  return (fallbackSms | 0) & 0xff;
}

/**
 * @param {any} profileState
 * @returns {number}
 */
export function storedSmsOrZero(profileState) {
  if (profileState.sob) return profileState.sob.smsAgreeCount;
  if (profileState.profile?.hasSms) return profileState.profile.smsAgreeCount;
  return 0;
}
