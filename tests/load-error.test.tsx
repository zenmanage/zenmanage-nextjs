// @vitest-environment jsdom
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { Zenmanage, type FlagManager } from '@zenmanage/sdk';
import { useFlagsContext, type FlagsContextValue } from '@zenmanage/react';
import reactPackage from '@zenmanage/react/package.json';
import { NextFlagsProvider } from '../src/client';
import { buildBootstrapPayload } from '../src/bootstrap';
import type { BootstrapPayload } from '../src/types';
import { FlagOutput, HookErrorOutput } from './components';
import { flag, installFakeApi, type FakeApi } from './fakeApi';

const CLIENT_KEY = 'cli_test_client_key';

const out = (id = 'out'): string => document.getElementById(id)?.textContent ?? '';

/** Load error reporting comes from `@zenmanage/react` 3.2.0 and `@zenmanage/sdk` 5.2.0. */
const [major = 0, minor = 0] = reactPackage.version.split('.').map(Number);
const reactReportsLoadErrors = major > 3 || (major === 3 && minor >= 2);

/** Hands the provider's context to the test, so it can read `error` and call `refresh()`. */
function Probe({ onContext }: { onContext: (context: FlagsContextValue) => void }): ReactElement {
  onContext(useFlagsContext());
  return <span id="probe" />;
}

interface Mounted {
  api: FakeApi;
  onError: ReturnType<typeof vi.fn>;
  /** The provider's latest context. */
  context(): FlagsContextValue | undefined;
  /** Renders the same tree again, as a parent re-render would. */
  rerender(): void;
}

interface MountOptions {
  /** Take the environment offline before the first load. Default `true`. */
  offline?: boolean;
  bootstrapPayload?: BootstrapPayload;
  client?: Zenmanage;
  /** Renders in place of the default `beta` flag output. */
  children?: ReactNode;
}

/**
 * Renders `NextFlagsProvider` over a fake API holding the flag `beta` (true) with a probe for its
 * context and an `onError` spy. The scenario-specific assertions stay in each test.
 */
function mount(options: MountOptions = {}): Mounted {
  const { offline = true, bootstrapPayload, client, children } = options;
  const api = installFakeApi([flag('beta', true)]);
  if (offline) {
    api.goOffline();
  }

  const onError = vi.fn();
  let latest: FlagsContextValue | undefined;
  const tree = (): ReactElement => (
    <NextFlagsProvider
      environmentToken={client ? undefined : CLIENT_KEY}
      client={client}
      onError={onError}
      bootstrapPayload={bootstrapPayload}
    >
      {children ?? <FlagOutput flagKey="beta" fallback={false} />}
      <Probe onContext={(value) => (latest = value)} />
    </NextFlagsProvider>
  );

  const { rerender } = render(tree());

  return { api, onError, context: () => latest, rerender: () => rerender(tree()) };
}

/** A manager as `@zenmanage/sdk` 5.1.0 and earlier have it: nothing to read a load error from. */
function withoutLoadErrorReading(manager: FlagManager): FlagManager {
  return new Proxy(manager, {
    get(target, property) {
      if (property === 'getLoadError') {
        return undefined;
      }

      const value = Reflect.get(target, property, target);
      if (property === 'withContext' || property === 'withDefaults') {
        return (...args: unknown[]) =>
          withoutLoadErrorReading((value as (...a: unknown[]) => FlagManager).apply(target, args));
      }

      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

describe('NextFlagsProvider when the rules cannot be loaded', () => {
  it('ends loading, serves the default and does not throw', async () => {
    mount();

    await waitFor(() => expect(out()).toBe('false|ready'));
  });

  it('keeps the server value, with onError passed', async () => {
    const { api } = mount({ bootstrapPayload: buildBootstrapPayload({ beta: true }) });

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await act(async () => undefined);

    expect(out()).toBe('true|ready');
  });

  it("lets the manager's load error be read once the load has failed", async () => {
    const { context } = mount();

    await waitFor(() => expect(context()?.manager.getLoadError()).toBeInstanceOf(Error));
  });

  it('reports nothing when the SDK has no getLoadError, as before', async () => {
    // An SDK older than 5.2.0 has nothing to read a failed load from, so the provider keeps
    // serving the default and leaves `error` null and `onError` uncalled. A manager without the
    // method stands in for it. An older `@zenmanage/react` can't be exercised without installing
    // it: it never reads the load error whatever the SDK offers.
    const real = new Zenmanage({ environmentToken: CLIENT_KEY });
    const client = { flags: () => withoutLoadErrorReading(real.flags()) } as unknown as Zenmanage;
    const { api, onError, context } = mount({ client });

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(out()).toBe('false|ready'));
    await act(async () => undefined);

    expect(context()?.manager.getLoadError).toBeUndefined();
    expect(context()?.error).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe.skipIf(!reactReportsLoadErrors)(
  'NextFlagsProvider reports a failed load (needs @zenmanage/react 3.2.0)',
  () => {
    it('sets error and calls onError once, and still serves the default', async () => {
      const { onError, context } = mount();

      await waitFor(() => expect(context()?.error).toBeInstanceOf(Error));
      await act(async () => undefined);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(context()?.error);
      expect(out()).toBe('false|ready');
    });

    it('shows the failure on the hooks and calls onError once', async () => {
      const { onError, context } = mount({
        children: <HookErrorOutput flagKey="beta" fallback={false} />,
      });

      await waitFor(() => expect(context()?.error).toBeInstanceOf(Error));
      const message = context()?.error?.message ?? '';

      await waitFor(() => expect(out('hook-error')).toBe(`${message}|${message}`));
      expect(message).not.toBe('');
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it('does not call onError again when the page renders again', async () => {
      const { onError, context, rerender } = mount();

      await waitFor(() => expect(context()?.error).toBeInstanceOf(Error));
      rerender();
      rerender();
      await act(async () => undefined);

      expect(onError).toHaveBeenCalledTimes(1);
    });

    it('keeps the server value and reports the error when a payload was passed', async () => {
      const { onError, context } = mount({
        bootstrapPayload: buildBootstrapPayload({ beta: true }),
      });

      await waitFor(() => expect(context()?.error).toBeInstanceOf(Error));

      expect(onError).toHaveBeenCalledTimes(1);
      expect(out()).toBe('true|ready');
    });

    it('clears error once a later load succeeds', async () => {
      const { api, context } = mount();
      await waitFor(() => expect(context()?.error).toBeInstanceOf(Error));

      api.goOnline();
      await act(async () => context()?.refresh());

      await waitFor(() => expect(context()?.error).toBeNull());
      await waitFor(() => expect(out()).toBe('true|ready'));
    });

    it('reports a failed refresh once', async () => {
      const { api, onError, context } = mount({ offline: false });
      await waitFor(() => expect(out()).toBe('true|ready'));
      expect(onError).not.toHaveBeenCalled();

      api.goOffline();
      await act(async () =>
        context()
          ?.refresh()
          .catch(() => undefined)
      );

      expect(context()?.error).toBeInstanceOf(Error);
      expect(onError).toHaveBeenCalledTimes(1);
    });
  }
);
