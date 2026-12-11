import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import { FlagsProvider } from '@zenmanage/react';
import { contextFromBootstrapPayload, deserializeBootstrapPayload } from '../bootstrap';
import {
  DEFAULT_BOOTSTRAP_ELEMENT_ID,
  type BootstrapPayload,
  type NextFlagsProviderProps,
} from '../types';
import { BootstrapProvider } from './BootstrapProvider';
import { contextKey } from './contextKey';
import { createProviderClient } from './createClient';

const subscribeToNothing = (): (() => void) => () => undefined;

/**
 * Reads the payload from a `<script>` tag. `useSyncExternalStore` serves `null` while
 * hydrating and the real payload right after, so the first client render matches the server
 * render instead of reading the DOM mid-render.
 */
function useDocumentPayload(elementId: string, enabled: boolean): BootstrapPayload | null {
  const cache = useRef<{ text: string | null; payload: BootstrapPayload | null }>({
    text: null,
    payload: null,
  });

  const getSnapshot = useCallback((): BootstrapPayload | null => {
    if (!enabled || typeof document === 'undefined') {
      return null;
    }

    const text = document.getElementById(elementId)?.textContent ?? null;
    if (text !== cache.current.text) {
      cache.current = { text, payload: text === null ? null : deserializeBootstrapPayload(text) };
    }

    return cache.current.payload;
  }, [elementId, enabled]);

  return useSyncExternalStore(subscribeToNothing, getSnapshot, () => null);
}

/**
 * The key of the context the payload's values belong to: the one it carries, else the one the
 * app had when the payload arrived. A payload is told apart by what it holds, not by its object
 * identity or its timestamp alone, so an app that builds a new copy on every render doesn't
 * start over each time, and a different payload with the same timestamp does.
 */
function useSeedContextKey(payload: BootstrapPayload | null, currentKey: string): string | null {
  const payloadKey = useMemo(
    () => (payload?.context ? contextKey(contextFromBootstrapPayload(payload)) : null),
    [payload]
  );
  const identity = payload ? JSON.stringify(payload) : null;
  const [arrived, setArrived] = useState({ identity, key: currentKey });

  if (arrived.identity !== identity) {
    setArrived({ identity, key: currentKey });
  }

  if (!payload) {
    return null;
  }

  return payloadKey ?? (arrived.identity === identity ? arrived.key : currentKey);
}

export function NextFlagsProvider({
  client,
  environmentToken,
  apiEndpoint,
  cacheTtl,
  enableUsageReporting,
  context,
  defaults,
  bootstrapPayload,
  bootstrapElementId = DEFAULT_BOOTSTRAP_ELEMENT_ID,
  children,
  ...providerProps
}: NextFlagsProviderProps): ReactElement {
  const documentPayload = useDocumentPayload(bootstrapElementId, !bootstrapPayload);
  const payload = bootstrapPayload ?? documentPayload;

  const resolvedClient = useMemo(
    () =>
      client ??
      createProviderClient({ environmentToken, apiEndpoint, cacheTtl, enableUsageReporting }),
    [client, environmentToken, apiEndpoint, cacheTtl, enableUsageReporting]
  );

  // `defaults` goes to React as given. The payload holds the server's answers for the user it
  // rendered for, so as a default it would outlive the rules (a key they don't hold) and reach
  // other users (a `context` that differs or changes). It only seeds what shows before the
  // rules load, through `useFlag` and `useVariant` here, and only for the context it was
  // evaluated for.

  // Without an explicit context the browser evaluates for the user the server evaluated for.
  const resolvedContext = useMemo(
    () => context ?? contextFromBootstrapPayload(payload),
    [context, payload]
  );

  // The server evaluated for one user. Once the context is another one, or changes later, its
  // values are not this user's, so they stop applying and the hooks read the browser's rules.
  const currentContextKey = useMemo(() => contextKey(resolvedContext), [resolvedContext]);
  const seedContextKey = useSeedContextKey(payload, currentContextKey);
  const seedFlags = payload && seedContextKey === currentContextKey ? payload.flags : null;

  return (
    <FlagsProvider
      {...providerProps}
      client={resolvedClient}
      context={resolvedContext}
      defaults={defaults}
    >
      <BootstrapProvider flags={seedFlags}>{children}</BootstrapProvider>
    </FlagsProvider>
  );
}
