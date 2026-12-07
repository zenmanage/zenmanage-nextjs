import { createContext } from 'react';
import type { FlagValue } from '@zenmanage/sdk';

export interface BootstrapState {
  /** The flag values the server evaluated. */
  flags: Record<string, FlagValue>;
  /**
   * Whether the browser's own rules have loaded and hold at least one flag. Once they have, a
   * flag the rules lack has no live value and the hook's default is the answer, not the
   * server's. An unreachable API looks like an empty ruleset (the SDK serves defaults instead of
   * throwing), so an empty list counts as "didn't load" and the server's value stays.
   */
  rulesLoaded: boolean;
}

/** `null` when the provider wasn't given a bootstrap payload. */
export const BootstrapContext = createContext<BootstrapState | null>(null);
