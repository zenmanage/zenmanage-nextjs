import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import type { FlagManager, FlagValue } from '@zenmanage/sdk';
import { useFlagsContext } from '@zenmanage/react';
import { loadedFlags } from '../loaded-flags';
import { BootstrapContext } from './context';

interface BootstrapProviderProps {
  flags: Record<string, FlagValue> | null;
  children: ReactNode;
}

/**
 * Whether the manager's last load worked. `getLoadError()` returns `null` after a load that
 * succeeded, so an empty list is then an environment with no flags. A mock manager in an app's
 * tests may have no `getLoadError()`: it can't say, so there an empty list counts as not loaded.
 */
function loadSucceeded(manager: FlagManager): boolean {
  return typeof manager.getLoadError === 'function' && manager.getLoadError() === null;
}

/**
 * Sits inside `FlagsProvider`. Once the browser has tried to load the rules it records whether
 * they arrived, so `useFlag` can tell "the live value" from "the SDK fell back to the default
 * because nothing loaded".
 */
export function BootstrapProvider({ flags, children }: BootstrapProviderProps): ReactElement {
  const { manager, isReady, revision } = useFlagsContext();
  // The manager the rules loaded for: a different client or environment starts over.
  const [loadedManager, setLoadedManager] = useState<typeof manager | null>(null);
  const rulesLoaded = loadedManager === manager;

  useEffect(() => {
    if (!flags || !isReady) {
      return undefined;
    }

    let isCurrent = true;

    // The SDK doesn't throw when rules can't be loaded, so an empty list is what an unreachable
    // API looks like. It only counts as loaded when the SDK can say the load worked (an
    // environment with no flags); otherwise the server's values stay. The list never holds the
    // defaults the SDK serves then, which would look like rules that loaded. Once the rules have
    // arrived they stay arrived: a later refresh that fails must not bring the server's values
    // back.
    loadedFlags(manager).then(
      (loaded) => {
        if (isCurrent && (loaded.length > 0 || loadSucceeded(manager))) {
          setLoadedManager(manager);
        }
      },
      () => undefined
    );

    return () => {
      isCurrent = false;
    };
  }, [flags, isReady, manager, revision]);

  const value = useMemo(() => (flags ? { flags, rulesLoaded } : null), [flags, rulesLoaded]);

  return <BootstrapContext.Provider value={value}>{children}</BootstrapContext.Provider>;
}
