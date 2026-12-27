// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { DefaultsCollection, Zenmanage } from '@zenmanage/sdk';
import { useFlagsContext, type FlagsContextValue } from '@zenmanage/react';
import { NextFlagsProvider } from '../src/client';
import { buildBootstrapPayload } from '../src/bootstrap';
import { FlagOutput, VariantOutput } from './components';
import { flag, installFakeApi } from './fakeApi';
import { serveDefaultsFromAll } from './fixedSdk';

/**
 * When the rules can't be loaded, the SDK's `all()` lists the provider's `defaults`. That list
 * must not pass for rules that loaded: the server's values would give way to the defaults in the
 * page. After a failed preload `@zenmanage/react` 3.2.0 and later never get that far, because they
 * aren't ready then. Earlier versions are, and so is every version with `preload` off.
 */

const CLIENT_KEY = 'cli_test_client_key';

const out = (id = 'out'): string => document.getElementById(id)?.textContent ?? '';
const shown = () => ({ beta: out('beta'), limit: out('limit'), plan: out('variant') });

const SERVER = { beta: 'true|ready', limit: '9|ready', plan: 'pro|ready' };

interface Mounted {
  /** The provider's latest context. */
  context(): FlagsContextValue | undefined;
}

function mount({ preload, client }: { preload: boolean; client?: Zenmanage }): Mounted {
  let latest: FlagsContextValue | undefined;

  function Probe(): ReactElement {
    latest = useFlagsContext();
    return <span />;
  }

  render(
    <NextFlagsProvider
      environmentToken={client ? undefined : CLIENT_KEY}
      client={client}
      preload={preload}
      defaults={DefaultsCollection.fromObject({ beta: false, limit: 1, other: 'x' })}
      bootstrapPayload={buildBootstrapPayload({ beta: true, limit: 9, plan: 'pro' })}
    >
      <FlagOutput flagKey="beta" fallback={false} id="beta" />
      <FlagOutput flagKey="limit" fallback={3} id="limit" />
      <VariantOutput flagKey="plan" fallback="free" />
      <Probe />
    </NextFlagsProvider>
  );

  return { context: () => latest };
}

/** Waits until the load has failed, and gives the hooks time to act on it. */
async function failed({ context }: Mounted): Promise<void> {
  await waitFor(() => expect(context()?.manager.getLoadError()).toBeInstanceOf(Error));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
}

describe('a server value when the SDK answers a failed load with defaults', () => {
  beforeEach(serveDefaultsFromAll);

  it.each([
    ['with preload', true],
    ['with preload off', false],
  ])('stays on screen, %s', async (_title, preload) => {
    installFakeApi([flag('beta', false)]).goOffline();
    const mounted = mount({ preload });
    expect(shown()).toEqual(SERVER);

    await failed(mounted);

    expect(shown()).toEqual(SERVER);
  });

  it.each([
    ['with preload', true],
    ['with preload off', false],
  ])('gives way to the live values once a refresh works, %s', async (_title, preload) => {
    const api = installFakeApi([flag('beta', false), flag('limit', 7)]);
    api.goOffline();
    const mounted = mount({ preload });
    await failed(mounted);

    api.goOnline();
    await act(async () => mounted.context()?.refresh());

    // `plan` isn't in the rules, so it shows its default
    await waitFor(() =>
      expect(shown()).toEqual({ beta: 'false|ready', limit: '7|ready', plan: 'free|ready' })
    );
  });

  it('gives way to rules from an earlier load, even when reloading them fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const api = installFakeApi([flag('beta', false), flag('limit', 7)]);
    const client = new Zenmanage({ environmentToken: CLIENT_KEY, cacheTtl: 60 });
    await client.flags().all();

    vi.setSystemTime(Date.now() + 61_000);
    api.goOffline();
    const mounted = mount({ preload: false, client });
    await failed(mounted);

    expect(shown()).toEqual({ beta: 'false|ready', limit: '7|ready', plan: 'free|ready' });
  });
});
