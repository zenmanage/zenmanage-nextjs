import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import type { FlagValue } from '@zenmanage/sdk';
import { useFlagsContext } from '@zenmanage/react';
import { BootstrapContext } from './context';

interface BootstrapProviderProps {
  flags: Record<string, FlagValue> | null;
  children: ReactNode;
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

    // The SDK serves defaults instead of throwing when rules can't be loaded, so an empty list
    // is what an unreachable API looks like, and a project whose rules are truly empty can't be
    // told from it, so neither counts as loaded. Once the rules have arrived they stay arrived:
    // a later refresh that fails must not bring the server's values back.
    manager.all().then(
      (loaded) => {
        if (isCurrent && loaded.length > 0) {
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
