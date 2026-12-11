import { useContext, useMemo } from 'react';
import type { FlagValue } from '@zenmanage/sdk';
import {
  useFlag as useReactFlag,
  useVariant as useReactVariant,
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
 * Lays the server's value over a live read. `live` is what the React hook returned; `typeDefault`
 * only says which type to read the seed as (a string for `useVariant`), it is never reported as
 * the code default. Returns `null` when there is nothing to lay over it: no bootstrap value for
 * the key, or the browser's rules have loaded.
 */
function useSeededValue(
  key: string,
  live: { isLoading: boolean },
  typeDefault: FlagValue
): { value: FlagValue; isLoading: false } | null {
  const bootstrap = useContext(BootstrapContext);

  // Own keys only: a flag called `constructor` or `toString` that the payload doesn't hold must
  // not pick up what every object inherits.
  const seed = Object.getOwnPropertyDescriptor(bootstrap?.flags ?? {}, key)?.value as
    FlagValue | undefined;
  const wantsArray = Array.isArray(typeDefault);
  // Memoized so it stays the same one across renders: a new one each time would re-run every
  // effect that depends on the value.
  const empty = useMemo<FlagValue>(() => (wantsArray ? [] : {}), [wantsArray]);

  if (seed === undefined) {
    return null;
  }

  // Once the browser's rules have loaded they decide: a key they hold has its live value, and a
  // key they lack reads as the default. The server's answer was for the user it rendered for, so
  // it must not outlive the rules. Until then (or when they never load) it stays.
  if (bootstrap?.rulesLoaded && !live.isLoading) {
    return null;
  }

  return { value: readSeed(seed, typeDefault, empty), isLoading: false };
}

/**
 * Like `useFlag` from `@zenmanage/react`, but it serves the value the server evaluated until
 * the browser has a live evaluation to replace it. Both the server render and the first client
 * render use that value, with `isLoading` false, so the page hydrates without a mismatch or a
 * flash of the default. Once the browser's rules load, the live value takes over, and a flag the
 * rules don't hold reads as your default. If they never load (a blocked CDN, no network), the
 * server's value stays rather than the page switching to the code default. The server's value
 * also stops applying when the `context` you pass differs from the one it was evaluated for.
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
  // The hook's own default stays the fallback for the live evaluation: reporting the server's
  // value as the code default would corrupt the default-value usage the API records.
  const result = useReactFlag(key, defaultValue);
  const seeded = useSeededValue(key, result, defaultValue);

  return seeded
    ? { ...result, value: seeded.value as WidenFlagValue<T>, isLoading: false }
    : result;
}

/**
 * Like `useVariant` from `@zenmanage/react`, with the same bootstrap behavior as {@link useFlag}.
 *
 * A default you name always wins. A read that names none uses the `defaults` you gave
 * `NextFlagsProvider` for the key, else `'control'`, while the flags load and after. The server's
 * bootstrapped values are not part of those defaults: they only fill in until the browser's
 * rules load.
 */
export function useVariant(key: string, defaultVariant?: string): UseVariantResult {
  // Passed on as it is: `undefined` is what tells React to look the key up in the provider's
  // `defaults`. React 2.x and 3.0 default it to `'control'` themselves.
  const result = useReactVariant(key, defaultVariant);
  const seeded = useSeededValue(key, result, '');

  return seeded ? { ...result, variant: seeded.value as string, isLoading: false } : result;
}
