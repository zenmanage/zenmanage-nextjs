import { useContext, useMemo } from 'react';
import type { FlagValue } from '@zenmanage/sdk';
import {
  useFlag as useReactFlag,
  type UseFlagResult,
  type UseVariantResult,
  type WidenFlagValue,
} from '@zenmanage/react';
import { BootstrapContext } from './context';

function isJson(value: FlagValue): boolean {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads a bootstrapped value the way the server helpers and the React hooks read the flag it
 * came from, so a flag of another type than the default never shows the default (which may be
 * `true`) before the live value arrives, or for good when it never does. `empty` is the `[]`
 * or `{}` an array or object default reads from a value that can't stand in for it.
 */
function readSeed(seed: FlagValue, defaultValue: FlagValue, empty: FlagValue): FlagValue {
  if (typeof defaultValue === 'boolean') {
    return seed === true;
  }

  if (typeof defaultValue === 'number') {
    return typeof seed === 'number' ? seed : 0;
  }

  if (typeof defaultValue === 'string') {
    return typeof seed === 'string' ? seed : '';
  }

  if (Array.isArray(defaultValue)) {
    return Array.isArray(seed) ? seed : empty;
  }

  // An array counts: `asJson()` returns whatever a JSON flag holds.
  return isJson(seed) ? seed : empty;
}

/**
 * Like `useFlag` from `@zenmanage/react`, but it serves the value the server evaluated until
 * the browser has a live evaluation to replace it. Both the server render and the first client
 * render use that value, with `isLoading` false, so the page hydrates without a mismatch or a
 * flash of the default. Once the browser's rules load, the live value takes over. If they
 * never load (a blocked CDN, no network), the server's value stays rather than the page
 * switching to the code default.
 *
 * A bootstrapped flag of another type than `defaultValue` reads as it does on the server:
 * `false`, `''`, `0`, `{}` or `[]`. An array default always gives an array, and an object
 * default gives whatever a JSON flag holds, an array included.
 *
 * Without a bootstrap value for the key it behaves exactly like the React hook.
 */
export function useFlag<T extends FlagValue>(
  key: string,
  defaultValue: T
): UseFlagResult<WidenFlagValue<T>> {
  const bootstrap = useContext(BootstrapContext);
  // The hook's own default stays the fallback for the live evaluation: reporting the server's
  // value as the code default would corrupt the default-value usage the API records.
  const result = useReactFlag(key, defaultValue);

  // Own keys only: a flag called `constructor` or `toString` that the payload doesn't hold must
  // not pick up what every object inherits.
  const seed =
    bootstrap && Object.prototype.hasOwnProperty.call(bootstrap.flags, key)
      ? bootstrap.flags[key]
      : undefined;
  const wantsArray = Array.isArray(defaultValue);
  // Memoized so it stays the same one across renders: a new one each time would re-run every
  // effect that depends on the value.
  const empty = useMemo<FlagValue>(() => (wantsArray ? [] : {}), [wantsArray]);

  if (seed === undefined) {
    return result;
  }

  const hasLiveValue = bootstrap?.live?.has(key) === true;
  if (hasLiveValue && !result.isLoading) {
    return result;
  }

  const value = readSeed(seed, defaultValue, empty);

  return { ...result, value: value as WidenFlagValue<T>, isLoading: false };
}

export function useVariant(key: string, defaultVariant = 'control'): UseVariantResult {
  const result = useFlag<string>(key, defaultVariant);

  return {
    key,
    variant: result.value,
    flag: result.flag,
    isLoading: result.isLoading,
    error: result.error,
    refresh: result.refresh,
  };
}
