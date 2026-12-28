// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { Context, DefaultsCollection } from '@zenmanage/sdk';
import { useFlagsContext, type FlagsContextValue } from '@zenmanage/react';
import reactPackage from '@zenmanage/react/package.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBootstrapPayload } from '../src/bootstrap';
import { NextFlagsProvider, useFlag, useVariant } from '../src/client';
import { flag, installFakeApi, type FakeApi } from './fakeApi';

// After a failed rules load `@zenmanage/sdk` waits before it asks the API again. The provider
// copies the SDK's flag manager for each context and each set of defaults, and again to look for
// loaded rules, so these tests run the real SDK and count requests: a copy must not start the wait
// over, or skip it.

/** The SDK tries a load three times before it counts as failed. */
const REQUESTS_PER_FAILED_LOAD = 3;
const WAIT_MS = 30_000;

/** `isReady` comes from `@zenmanage/react`, which keeps it while there are rules from 3.4.0. */
const [major = 0, minor = 0] = reactPackage.version.split('.').map(Number);
const reactKeepsReady = major > 3 || (major === 3 && minor >= 4);

let api: FakeApi;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  api = installFakeApi([flag('checkout', 'one-page')]);
});

interface Props {
  userId: string;
  banner?: string;
}

interface Seen {
  provider: FlagsContextValue;
  checkout: ReturnType<typeof useFlag<string>>;
  banner: ReturnType<typeof useVariant>;
}

function mount({ preload = true, payload = false } = {}) {
  const props: Props = { userId: 'user-1' };
  const bootstrapPayload = payload ? buildBootstrapPayload({ checkout: 'from server' }) : undefined;
  let seen!: Seen;

  function Probe(): ReactElement {
    seen = {
      provider: useFlagsContext(),
      checkout: useFlag('checkout', 'fallback'),
      banner: useVariant('banner'),
    };
    return <span />;
  }

  const tree = (): ReactElement => (
    <NextFlagsProvider
      environmentToken="cli_test_client_key"
      enableUsageReporting={false}
      preload={preload}
      bootstrapPayload={bootstrapPayload}
      context={Context.single('user', props.userId)}
      defaults={props.banner ? DefaultsCollection.fromObject({ banner: props.banner }) : undefined}
    >
      <Probe />
    </NextFlagsProvider>
  );
  const { rerender } = render(tree());

  const settled = (): Promise<void> =>
    waitFor(() => {
      expect([seen.checkout.isLoading, seen.banner.isLoading]).toEqual([false, false]);
      expect(seen.provider.error).toBeInstanceOf(Error);
    });

  return {
    seen: () => seen,
    settled,
    /** Re-renders with other props and waits until every hook has read through the new manager. */
    async change(next: Partial<Props>): Promise<void> {
      const before = seen.provider.manager;
      Object.assign(props, next);
      rerender(tree());
      expect(seen.provider.manager).not.toBe(before);
      await settled();
    },
  };
}

describe('NextFlagsProvider in an outage', () => {
  it.each([
    ['with preload', {}],
    ['with preload off', { preload: false }],
    ['with a bootstrap payload', { payload: true }],
    ['with a bootstrap payload and preload off', { payload: true, preload: false }],
  ])('makes no request for a new context or new defaults during the wait, %s', async (_, how) => {
    api.goOffline();
    const { seen, settled, change } = mount(how);
    await settled();
    expect(api.requests).toHaveLength(REQUESTS_PER_FAILED_LOAD);

    await change({ userId: 'user-2' });
    await change({ userId: 'user-3' });
    await change({ banner: 'winter' });

    expect(seen().banner.variant).toBe('winter');
    // Another user than the server rendered for, so not the server's value
    expect(seen().checkout.value).toBe('fallback');
    expect(api.requests).toHaveLength(REQUESTS_PER_FAILED_LOAD);
  });

  it('asks the API again, once, for a new context after the wait', async () => {
    api.goOffline();
    const { settled, change } = mount();
    await settled();

    vi.setSystemTime(Date.now() + WAIT_MS - 1000);
    await change({ userId: 'user-2' });
    expect(api.requests).toHaveLength(REQUESTS_PER_FAILED_LOAD);

    vi.setSystemTime(Date.now() + 2000);
    await change({ userId: 'user-3' });
    expect(api.requests).toHaveLength(2 * REQUESTS_PER_FAILED_LOAD);
  });

  it('keeps the rules when a refresh() fails, and makes no request for a new context after it', async () => {
    const { seen, change } = mount();
    await waitFor(() => expect(seen().checkout.value).toBe('one-page'));

    api.goOffline();
    api.requests.length = 0;
    await act(async () => {
      await expect(seen().provider.refresh()).rejects.toThrow('fetch failed');
    });
    await change({ userId: 'user-2' });

    expect(seen().checkout.value).toBe('one-page');
    expect(api.requests).toHaveLength(REQUESTS_PER_FAILED_LOAD);
  });

  it.skipIf(!reactKeepsReady).each([
    ['hold flags', [flag('checkout', 'one-page')], 'one-page'],
    ['hold no flags', [], 'fallback'],
  ])(
    'stays ready for a new context or new defaults after a failed refresh(), when the rules %s (needs @zenmanage/react 3.4.0)',
    async (_, flags, value) => {
      api.setFlags(flags);
      const { seen, change } = mount();
      await waitFor(() => expect(seen().provider.isReady).toBe(true));

      api.goOffline();
      await act(async () => {
        await expect(seen().provider.refresh()).rejects.toThrow('fetch failed');
      });
      const failure = seen().provider.error;

      for (const next of [{ userId: 'user-2' }, { banner: 'winter' }]) {
        await change(next);
        expect(seen().provider.isReady).toBe(true);
        expect(seen().provider.error).toBe(failure);
        expect(seen().checkout.value).toBe(value);
      }
    }
  );

  it('stays not ready for a new context when no rules ever loaded', async () => {
    api.goOffline();
    const { seen, settled, change } = mount();
    await settled();
    expect(seen().provider.isReady).toBe(false);

    await change({ userId: 'user-2' });
    expect(seen().provider.isReady).toBe(false);
  });
});
