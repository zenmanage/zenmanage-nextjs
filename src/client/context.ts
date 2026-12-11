import { createContext } from 'react';
import type { FlagValue } from '@zenmanage/sdk';

export interface BootstrapState {
  /** The flag values the server evaluated. */
  flags: Record<string, FlagValue>;
  /**
   * Whether the browser's own rules have loaded. Once they have, a flag the rules lack has no
   * live value and the hook's default is the answer, not the server's. An unreachable API looks
   * like an empty ruleset (the SDK serves defaults instead of throwing), so an empty list only
   * counts as loaded when the SDK can say the load worked (`getLoadError()` is `null`,
   * `@zenmanage/sdk` 5.2.0). Otherwise it counts as "didn't load" and the server's value stays.
   */
  rulesLoaded: boolean;
}

/** `null` when the provider wasn't given a bootstrap payload. */
export const BootstrapContext = createContext<BootstrapState | null>(null);
