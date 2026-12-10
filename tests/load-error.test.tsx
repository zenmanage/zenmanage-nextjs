// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { useFlagsContext, type FlagsContextValue } from '@zenmanage/react';
import reactPackage from '@zenmanage/react/package.json';
import { NextFlagsProvider } from '../src/client';
import { buildBootstrapPayload } from '../src/bootstrap';
import { FlagOutput } from './components';
import { flag, installFakeApi } from './fakeApi';

const CLIENT_KEY = 'cli_test_client_key';

const out = (id = 'out'): string => document.getElementById(id)?.textContent ?? '';

/** Load error reporting comes from `@zenmanage/react` 3.2.0 and `@zenmanage/sdk` 5.2.0. */
const [major = 0, minor = 0] = reactPackage.version.split('.').map(Number);
const reactReportsLoadErrors = major > 3 || (major === 3 && minor >= 2);

/** Hands the provider's context to the test, so it can read `error` and call `refresh()`. */
function Probe({ onContext }: { onContext: (context: FlagsContextValue) => void }): ReactElement {
  const context = useFlagsContext();
  onContext(context);
  return <span id="probe" />;
}

describe('NextFlagsProvider when the rules cannot be loaded', () => {
  it('ends loading, serves the default and does not throw', async () => {
    installFakeApi([flag('beta', true)]).goOffline();

    render(
      <NextFlagsProvider environmentToken={CLIENT_KEY}>
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('false|ready'));
  });

  it('keeps the server value, with onError passed', async () => {
    const api = installFakeApi([flag('beta', true)]);
    api.goOffline();
    const onError = vi.fn();

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        onError={onError}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await act(async () => undefined);

    expect(out()).toBe('true|ready');
  });

  it("lets the manager's load error be read once the load has failed", async () => {
    installFakeApi([flag('beta', true)]).goOffline();
    let context: FlagsContextValue | undefined;

    render(
      <NextFlagsProvider environmentToken={CLIENT_KEY}>
        <Probe onContext={(value) => (context = value)} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(context?.manager.getLoadError()).toBeInstanceOf(Error));
  });
});

describe.skipIf(!reactReportsLoadErrors)(
  'NextFlagsProvider reports a failed load (needs @zenmanage/react 3.2.0)',
  () => {
    it('sets error and calls onError once, and still serves the default', async () => {
      installFakeApi([flag('beta', true)]).goOffline();
      const onError = vi.fn();
      let context: FlagsContextValue | undefined;

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY} onError={onError}>
          <FlagOutput flagKey="beta" fallback={false} />
          <Probe onContext={(value) => (context = value)} />
        </NextFlagsProvider>
      );

      await waitFor(() => expect(context?.error).toBeInstanceOf(Error));
      await act(async () => undefined);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(context?.error);
      expect(out()).toBe('false|ready');
    });

    it('does not call onError again when the page renders again', async () => {
      installFakeApi([flag('beta', true)]).goOffline();
      const onError = vi.fn();
      let context: FlagsContextValue | undefined;
      const tree = (): ReactElement => (
        <NextFlagsProvider environmentToken={CLIENT_KEY} onError={onError}>
          <FlagOutput flagKey="beta" fallback={false} />
          <Probe onContext={(value) => (context = value)} />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree());
      await waitFor(() => expect(context?.error).toBeInstanceOf(Error));
      rerender(tree());
      rerender(tree());
      await act(async () => undefined);

      expect(onError).toHaveBeenCalledTimes(1);
    });

    it('keeps the server value and reports the error when a payload was passed', async () => {
      installFakeApi([flag('beta', true)]).goOffline();
      const onError = vi.fn();
      let context: FlagsContextValue | undefined;

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          onError={onError}
          bootstrapPayload={buildBootstrapPayload({ beta: true })}
        >
          <FlagOutput flagKey="beta" fallback={false} />
          <Probe onContext={(value) => (context = value)} />
        </NextFlagsProvider>
      );

      await waitFor(() => expect(context?.error).toBeInstanceOf(Error));

      expect(onError).toHaveBeenCalledTimes(1);
      expect(out()).toBe('true|ready');
    });

    it('clears error once a later load succeeds', async () => {
      const api = installFakeApi([flag('beta', true)]);
      api.goOffline();
      let context: FlagsContextValue | undefined;

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY}>
          <FlagOutput flagKey="beta" fallback={false} />
          <Probe onContext={(value) => (context = value)} />
        </NextFlagsProvider>
      );
      await waitFor(() => expect(context?.error).toBeInstanceOf(Error));

      api.goOnline();
      await act(async () => context?.refresh());

      await waitFor(() => expect(context?.error).toBeNull());
      await waitFor(() => expect(out()).toBe('true|ready'));
    });

    it('reports a failed refresh once', async () => {
      const api = installFakeApi([flag('beta', true)]);
      const onError = vi.fn();
      let context: FlagsContextValue | undefined;

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY} onError={onError}>
          <FlagOutput flagKey="beta" fallback={false} />
          <Probe onContext={(value) => (context = value)} />
        </NextFlagsProvider>
      );
      await waitFor(() => expect(out()).toBe('true|ready'));
      expect(onError).not.toHaveBeenCalled();

      api.goOffline();
      await act(async () => context?.refresh().catch(() => undefined));

      expect(context?.error).toBeInstanceOf(Error);
      expect(onError).toHaveBeenCalledTimes(1);
    });
  }
);
