// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { Context } from '@zenmanage/sdk';
import { NextFlagsProvider } from '../src/client';
import { buildBootstrapPayload } from '../src/bootstrap';
import { FlagOutput, VariantOutput } from './components';
import { installFakeApi } from './fakeApi';
import { HASHED_FLAGS, MARKER } from './hashedRules';

const CLIENT_KEY = 'cli_test_client_key';

const user = (identifier: string): Context => new Context('user', undefined, identifier);

const out = (id: string): string => document.getElementById(id)?.textContent ?? '';

const flags = (
  <>
    <FlagOutput id="listed" flagKey="listed-user" fallback="unset" />
    <FlagOutput id="segment" flagKey="in-segment" fallback="unset" />
    <FlagOutput id="negated" flagKey="not-listed" fallback="unset" />
    <VariantOutput flagKey="listed-user" fallback="unset" />
  </>
);

describe('NextFlagsProvider on rules that list identifiers as digests', () => {
  it('matches the context it is given, and follows it when it changes', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);
    const view = render(
      <NextFlagsProvider environmentToken={CLIENT_KEY} context={user('user-123')}>
        {flags}
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out('listed')).toBe('on|ready'));
    expect(out('segment')).toBe('on|ready');
    expect(out('negated')).toBe('off|ready');
    expect(out('variant')).toBe('on|ready');

    view.rerender(
      <NextFlagsProvider environmentToken={CLIENT_KEY} context={user('user-456')}>
        {flags}
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out('listed')).toBe('off|ready'));
    expect(out('segment')).toBe('off|ready');
    expect(out('negated')).toBe('on|ready');
    expect(out('variant')).toBe('off|ready');
  });

  it("matches the context of the server's payload once the browser's rules load", async () => {
    installFakeApi(HASHED_FLAGS, MARKER);

    // The server's values differ from what the rules say, so that the live ones can be told
    // apart from them.
    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload(
          { 'listed-user': 'seed', 'in-segment': 'seed', 'not-listed': 'seed' },
          { context: user('user-123') }
        )}
      >
        {flags}
      </NextFlagsProvider>
    );

    expect(out('listed')).toBe('seed|ready');
    await waitFor(() => expect(out('listed')).toBe('on|ready'));
    expect(out('segment')).toBe('on|ready');
    expect(out('negated')).toBe('off|ready');
  });
});
