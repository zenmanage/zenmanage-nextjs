// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { Zenmanage } from '@zenmanage/sdk';
import { useFlagsContext } from '@zenmanage/react';
import { NextFlagsProvider } from '../src/client';
import { buildBootstrapPayload } from '../src/bootstrap';
import { FlagOutput, VariantOutput } from './components';
import { flag, installFakeApi } from './fakeApi';
import { withoutLoadErrorReading } from './noLoadError';

const CLIENT_KEY = 'cli_test_client_key';

const out = (id = 'out'): string => document.getElementById(id)?.textContent ?? '';

/** Hands the provider's `refresh()` to the test. */
function Probe({ onRefresh }: { onRefresh: (refresh: () => Promise<void>) => void }): ReactElement {
  onRefresh(useFlagsContext().refresh);
  return <span id="probe" />;
}

function page(client?: Zenmanage): ReactElement {
  return (
    <NextFlagsProvider
      environmentToken={client ? undefined : CLIENT_KEY}
      client={client}
      bootstrapPayload={buildBootstrapPayload({ beta: true, plan: 'pro' })}
    >
      <FlagOutput flagKey="beta" fallback={false} />
      <VariantOutput flagKey="plan" fallback="free" />
    </NextFlagsProvider>
  );
}

/** A client whose managers have no `getLoadError()`, as a mock in an app's tests may be. */
function clientWithoutLoadError(): Zenmanage {
  const real = new Zenmanage({ environmentToken: CLIENT_KEY });
  return { flags: () => withoutLoadErrorReading(real.flags()) } as unknown as Zenmanage;
}

describe('the server value after the browser loads the rules', () => {
  it('gives way to the default when the rules load with no flags', async () => {
    const api = installFakeApi([]);

    render(page());

    // The server's values cover the wait for the rules.
    expect(out()).toBe('true|ready');
    expect(out('variant')).toBe('pro|ready');

    await waitFor(() => expect(out()).toBe('false|ready'));
    expect(out('variant')).toBe('free|ready');
    expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1);
  });

  it('keeps the server value when the load fails', async () => {
    const api = installFakeApi([flag('beta', false)]);
    api.goOffline();

    render(page());

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await act(async () => undefined);

    expect(out()).toBe('true|ready');
    expect(out('variant')).toBe('pro|ready');
  });

  it('keeps the server value when a manager cannot report a load failure', async () => {
    // Without `getLoadError()` an empty list may be a failed load, so it is not taken as loaded.
    const api = installFakeApi([]);

    render(page(clientWithoutLoadError()));

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await act(async () => undefined);

    expect(out()).toBe('true|ready');
    expect(out('variant')).toBe('pro|ready');
  });

  it('keeps the server value for a manager that cannot report a failure when the load fails', async () => {
    const api = installFakeApi([]);
    api.goOffline();

    render(page(clientWithoutLoadError()));

    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(1));
    await act(async () => undefined);

    expect(out()).toBe('true|ready');
  });

  it('still reads the live value when the rules hold the flag', async () => {
    installFakeApi([flag('beta', 'live-beta'), flag('plan', 'live-plan')]);

    render(page());

    await waitFor(() => expect(out('variant')).toBe('live-plan|ready'));
  });

  it('does not bring the server value back when a later load fails', async () => {
    const api = installFakeApi([]);
    let refresh: (() => Promise<void>) | undefined;

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
        <Probe onRefresh={(fn) => (refresh = fn)} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('false|ready'));

    api.goOffline();
    await act(async () => refresh?.().catch(() => undefined));

    expect(out()).toBe('false|ready');
  });

  it('starts over when the manager changes', async () => {
    // The rules that loaded belong to the manager they loaded for. A different environment
    // is a different manager: until its rules load, the server's value is the answer again.
    const api = installFakeApi([]);
    const tree = (token: string): ReactElement => (
      <NextFlagsProvider
        environmentToken={token}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    const { rerender } = render(tree(CLIENT_KEY));
    await waitFor(() => expect(out()).toBe('false|ready'));

    api.goOffline();
    const loadsBefore = api.rulesLoads().length;
    rerender(tree('cli_other_client_key'));

    // The new manager's load fails, and the first manager's rules don't stand in for it.
    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThan(loadsBefore));
    // Give the hooks time to take the failed load, so a wrongly kept "loaded" would show.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));

    expect(out()).toBe('true|ready');
  });
});
