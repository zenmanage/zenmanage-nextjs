// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import {
  Attribute,
  ConfigurationError,
  Context,
  DefaultsCollection,
  Zenmanage,
  type FlagValue,
} from '@zenmanage/sdk';
import { version } from '../package.json';
import { FlagGate, useVariant as useReactVariant } from '@zenmanage/react';
import { NextFlagsProvider, useFlag, useFlagsContext } from '../src/client';
import { buildBootstrapPayload, buildBootstrapScript } from '../src/bootstrap';
import { FlagOutput, VariantOutput } from './components';
import { flag, installFakeApi } from './fakeApi';

const CLIENT_KEY = 'cli_test_client_key';

const out = (id = 'out'): string => document.getElementById(id)?.textContent ?? '';

describe('NextFlagsProvider in the browser', () => {
  it('serves the bootstrapped value straight away, then the live one', async () => {
    installFakeApi([flag('new-checkout', false)]);

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ 'new-checkout': true })}
      >
        <FlagOutput flagKey="new-checkout" fallback={true} />
      </NextFlagsProvider>
    );

    expect(out()).toBe('true|ready');
    await waitFor(() => expect(out()).toBe('false|ready'));
  });

  it('shows the default as loading without a bootstrap, then the live value', async () => {
    installFakeApi([flag('limit', 9)]);

    render(
      <NextFlagsProvider environmentToken={CLIENT_KEY}>
        <FlagOutput flagKey="limit" fallback={1} />
      </NextFlagsProvider>
    );

    expect(out()).toBe('1|loading');
    await waitFor(() => expect(out()).toBe('9|ready'));
  });

  it('keeps the server value when the browser cannot load the rules', async () => {
    // A blocked CDN or no network must not make the page switch from what the server rendered
    // to the code default, which would flip an A/B variant under the visitor.
    const api = installFakeApi([flag('beta', true)]);
    api.goOffline();

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    expect(out()).toBe('true|ready');
    await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(2));
    await act(async () => undefined);
    expect(out()).toBe('true|ready');
  });

  it('shows the hook default when nothing loads and there is no server value', async () => {
    const api = installFakeApi([flag('beta', true)]);
    api.goOffline();

    render(
      <NextFlagsProvider environmentToken={CLIENT_KEY}>
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('false|ready'));
  });

  it('reads the default for a flag the loaded browser rules do not contain', async () => {
    installFakeApi([flag('other', 1)]);

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} id="beta" />
        <FlagOutput flagKey="other" fallback={0} id="other" />
      </NextFlagsProvider>
    );

    // The server's value covers the wait for the rules.
    expect(out('beta')).toBe('true|ready');
    await waitFor(() => expect(out('other')).toBe('1|ready'));
    await waitFor(() => expect(out('beta')).toBe('false|ready'));
  });

  it('reads the default when the loaded rules are empty', async () => {
    // A load that worked on an environment with no flags: the server's value was for rules the
    // browser doesn't have. An earlier SDK can't say, see seed-after-load.test.tsx.
    installFakeApi([]);

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ beta: true })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    expect(out()).toBe('true|ready');
    await waitFor(() => expect(out()).toBe('false|ready'));
  });

  it('reports the hook default, not the bootstrapped value, as the flag default', async () => {
    const api = installFakeApi([flag('beta', true)]);

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        bootstrapPayload={buildBootstrapPayload({ beta: 'server-value' })}
      >
        <FlagOutput flagKey="beta" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(api.usageReports().length).toBeGreaterThan(0));
    for (const report of api.usageReports()) {
      expect(JSON.parse(report.headers['X-ZEN-DEFAULT-VALUE'])).toEqual({ beta: false });
    }
  });

  it('identifies as zenmanage-nextjs and sends the client key', async () => {
    const api = installFakeApi([flag('a', true)]);

    render(
      <NextFlagsProvider environmentToken={CLIENT_KEY}>
        <FlagOutput flagKey="a" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('true|ready'));
    expect(api.rulesLoads()).toHaveLength(1);
    expect(api.rulesLoads()[0].headers).toMatchObject({
      'X-ZEN-CLIENT-AGENT': `zenmanage-nextjs/${version}`,
      'X-ZEN-API-KEY': CLIENT_KEY,
    });
  });

  it('passes the endpoint, cache TTL and usage reporting setting to the client', async () => {
    const api = installFakeApi([flag('a', true)]);

    render(
      <NextFlagsProvider
        environmentToken={CLIENT_KEY}
        apiEndpoint="https://api.example.test"
        cacheTtl={30}
        enableUsageReporting={false}
      >
        <FlagOutput flagKey="a" fallback={false} />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('true|ready'));
    expect(api.rulesLoads()[0].url).toBe('https://api.example.test/v1/flag-json');
    expect(api.usageReports()).toHaveLength(0);
  });

  it('refuses a server key', () => {
    installFakeApi();

    expect(() =>
      render(
        <NextFlagsProvider environmentToken="srv_secret">
          <FlagOutput flagKey="a" fallback={false} />
        </NextFlagsProvider>
      )
    ).toThrow('server key (srv_...)');
  });

  it('refuses a server key with a ConfigurationError, before any request', () => {
    const api = installFakeApi();

    expect(() =>
      render(
        <NextFlagsProvider environmentToken="srv_secret">
          <FlagOutput flagKey="a" fallback={false} />
        </NextFlagsProvider>
      )
    ).toThrow(ConfigurationError);
    expect(api.requests).toHaveLength(0);
  });

  it('uses a client it is given', async () => {
    const api = installFakeApi([flag('a', 'live')]);
    const client = new Zenmanage({ environmentToken: CLIENT_KEY, clientAgent: 'my-agent' });

    render(
      <NextFlagsProvider client={client}>
        <FlagOutput flagKey="a" fallback="none" />
      </NextFlagsProvider>
    );

    await waitFor(() => expect(out()).toBe('live|ready'));
    expect(api.rulesLoads()[0].headers['X-ZEN-CLIENT-AGENT']).toMatch(/^my-agent\//);
  });

  // Every object inherits these names, so a plain lookup in the payload would find a value.
  it.each(['constructor', 'toString', '__proto__'])(
    'does not read a flag called %s from a payload that does not hold it',
    async (key) => {
      installFakeApi([]);

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ other: true })}
        >
          <FlagOutput flagKey={key} fallback={true} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('true|loading');
      await waitFor(() => expect(out()).toBe('true|ready'));
    }
  );

  describe('context', () => {
    const beta = flag('beta', false, [
      { clauses: [{ attribute: 'plan', operator: 'equal', value: 'pro' }], value: true },
    ]);

    const proContext = (): Context =>
      Context.single('user', 'u-1').addAttribute(new Attribute('plan', ['pro']));

    it('evaluates for the user the server evaluated for', async () => {
      installFakeApi([beta]);

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ beta: true }, { context: proContext() })}
        >
          <FlagOutput flagKey="beta" fallback={false} />
        </NextFlagsProvider>
      );

      await waitFor(() => expect(out()).toBe('true|ready'));
    });

    it('lets an explicit context win over the bootstrapped one', async () => {
      installFakeApi([beta]);

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={Context.single('user', 'u-2')}
          bootstrapPayload={buildBootstrapPayload({ beta: true }, { context: proContext() })}
        >
          <FlagOutput flagKey="beta" fallback={false} />
        </NextFlagsProvider>
      );

      await waitFor(() => expect(out()).toBe('false|ready'));
    });
  });

  describe('bootstrap from a script tag', () => {
    it('reads the payload from the default element', async () => {
      installFakeApi([flag('limit', 2)]);
      document.body.insertAdjacentHTML(
        'beforeend',
        buildBootstrapScript(buildBootstrapPayload({ limit: 5 }))
      );

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY}>
          <FlagOutput flagKey="limit" fallback={0} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('5|ready');
      await waitFor(() => expect(out()).toBe('2|ready'));
    });

    it('reads a custom element id', () => {
      installFakeApi();
      document.body.insertAdjacentHTML(
        'beforeend',
        buildBootstrapScript(buildBootstrapPayload({ limit: 5 }), { elementId: 'my-flags' })
      );

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY} bootstrapElementId="my-flags">
          <FlagOutput flagKey="limit" fallback={0} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('5|ready');
    });

    it('prefers the bootstrapPayload prop over the element', () => {
      installFakeApi();
      document.body.insertAdjacentHTML(
        'beforeend',
        buildBootstrapScript(buildBootstrapPayload({ limit: 5 }))
      );

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ limit: 8 })}
        >
          <FlagOutput flagKey="limit" fallback={0} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('8|ready');
    });

    it('falls back to the default when the element is absent or unreadable', () => {
      installFakeApi();
      document.body.insertAdjacentHTML(
        'beforeend',
        '<script id="__ZENMANAGE_BOOTSTRAP__" type="application/json">{oops</script>'
      );

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY}>
          <FlagOutput flagKey="limit" fallback={3} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('3|loading');
    });
  });

  describe('defaults', () => {
    it("gives the manager the app's defaults and nothing from the bootstrap", async () => {
      installFakeApi([flag('other', 1)]);
      let manager: ReturnType<typeof useFlagsContext>['manager'] | undefined;

      function Probe(): null {
        manager = useFlagsContext().manager;
        return null;
      }

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          defaults={DefaultsCollection.fromObject({ shared: 'explicit' })}
          bootstrapPayload={buildBootstrapPayload({ shared: 'bootstrap', only: 'boot' })}
        >
          <Probe />
        </NextFlagsProvider>
      );

      await act(async () => undefined);
      expect((await manager!.single('shared')).asString()).toBe('explicit');
      // The server's answer is not a default: without a default of its own the read is a flag
      // that doesn't exist, as it is outside the provider.
      await expect(manager!.single('only')).rejects.toThrow('Flag not found');
    });

    describe('reads from @zenmanage/react that name no default', () => {
      const gate = (flagKey: string): React.ReactElement => (
        <FlagGate flagKey={flagKey} disabledFallback={<p id="gate">off</p>}>
          <p id="gate">on</p>
        </FlagGate>
      );

      it('do not see the server value of a flag the loaded rules lack', async () => {
        installFakeApi([flag('other', 1)]);

        render(
          <NextFlagsProvider
            environmentToken={CLIENT_KEY}
            bootstrapPayload={buildBootstrapPayload({ gone: true })}
          >
            {gate('gone')}
          </NextFlagsProvider>
        );

        await waitFor(() => expect(out('gate')).toBe('off'));
      });

      it("do not give another user the server user's answer", async () => {
        installFakeApi([flag('other', 1)]);
        const payload = buildBootstrapPayload({ gone: 'server-user-variant' });
        function Variant(): React.ReactElement {
          return <p id="react-variant">{useReactVariant('gone').variant}</p>;
        }
        const tree = (userId: string): React.ReactElement => (
          <NextFlagsProvider
            environmentToken={CLIENT_KEY}
            bootstrapPayload={payload}
            context={Context.single('user', userId)}
          >
            <Variant />
          </NextFlagsProvider>
        );

        const { rerender } = render(tree('server-user'));
        await waitFor(() => expect(out('react-variant')).toBe('control'));
        rerender(tree('someone-else'));
        await waitFor(() => expect(out('react-variant')).toBe('control'));
      });

      it('use the defaults the app configured', async () => {
        installFakeApi([flag('other', 1)]);

        render(
          <NextFlagsProvider
            environmentToken={CLIENT_KEY}
            defaults={DefaultsCollection.fromObject({ gone: true })}
            bootstrapPayload={buildBootstrapPayload({ gone: false })}
          >
            {gate('gone')}
          </NextFlagsProvider>
        );

        await waitFor(() => expect(out('gate')).toBe('on'));
      });
    });

    describe('useVariant', () => {
      const provider = (
        children: React.ReactNode,
        props: Partial<React.ComponentProps<typeof NextFlagsProvider>> = {}
      ): React.ReactElement => (
        <NextFlagsProvider environmentToken={CLIENT_KEY} {...props}>
          {children}
        </NextFlagsProvider>
      );
      const withEntry = (value: FlagValue): DefaultsCollection =>
        DefaultsCollection.fromObject({ 'new-nav': value });

      it("uses the provider's entry when it names no default, while loading and after", async () => {
        installFakeApi([flag('other', 1)]);

        render(provider(<VariantOutput flagKey="new-nav" />, { defaults: withEntry('classic') }));

        expect(out('variant')).toBe('classic|loading');
        await waitFor(() => expect(out('variant')).toBe('classic|ready'));
      });

      it('lets a default it names win over the entry', async () => {
        installFakeApi([flag('other', 1)]);

        render(
          provider(<VariantOutput flagKey="new-nav" fallback="named" />, {
            defaults: withEntry('classic'),
          })
        );

        expect(out('variant')).toBe('named|loading');
        await waitFor(() => expect(out('variant')).toBe('named|ready'));
      });

      it('reads "control" when there is neither a default nor an entry', async () => {
        installFakeApi([flag('other', 1)]);

        render(provider(<VariantOutput flagKey="missing" />, { defaults: withEntry('x') }));

        expect(out('variant')).toBe('control|loading');
        await waitFor(() => expect(out('variant')).toBe('control|ready'));
      });

      it.each([
        { name: 'a boolean', entry: true },
        { name: 'a number', entry: 3 },
      ])('reads an entry that is $name as an empty string', async ({ entry }) => {
        installFakeApi([flag('other', 1)]);

        render(provider(<VariantOutput flagKey="new-nav" />, { defaults: withEntry(entry) }));

        await waitFor(() => expect(out('variant')).toBe('|ready'));
      });

      it('serves the live value when the rules hold the flag', async () => {
        installFakeApi([flag('new-nav', 'live')]);

        render(provider(<VariantOutput flagKey="new-nav" />, { defaults: withEntry('classic') }));

        await waitFor(() => expect(out('variant')).toBe('live|ready'));
      });

      it('shows the server value before the rules load, whatever the entry says', async () => {
        installFakeApi([flag('new-nav', 'live')]);

        render(
          provider(<VariantOutput flagKey="new-nav" />, {
            defaults: withEntry('classic'),
            bootstrapPayload: buildBootstrapPayload({ 'new-nav': 'server' }),
          })
        );

        expect(out('variant')).toBe('server|ready');
        await waitFor(() => expect(out('variant')).toBe('live|ready'));
      });

      it("reads the provider's entry for a key the loaded rules lack", async () => {
        installFakeApi([flag('other', 1)]);

        render(
          provider(<VariantOutput flagKey="new-nav" />, {
            defaults: withEntry('classic'),
            bootstrapPayload: buildBootstrapPayload({ 'new-nav': 'server' }),
          })
        );

        expect(out('variant')).toBe('server|ready');
        await waitFor(() => expect(out('variant')).toBe('classic|ready'));
      });

      it('reads "control" for a key the loaded rules lack and no entry names', async () => {
        installFakeApi([flag('other', 1)]);

        render(
          provider(<VariantOutput flagKey="new-nav" />, {
            bootstrapPayload: buildBootstrapPayload({ 'new-nav': 'server' }),
          })
        );

        await waitFor(() => expect(out('variant')).toBe('control|ready'));
      });
    });
  });

  describe('the server value and the context', () => {
    const pro = flag('beta', false, [
      { clauses: [{ attribute: 'plan', operator: 'equal', value: 'pro' }], value: true },
    ]);
    const user = (id: string): Context => Context.single('user', id);

    it("does not show the payload context's value to a different context", async () => {
      installFakeApi([pro]);

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={user('u-2')}
          bootstrapPayload={buildBootstrapPayload({ beta: true }, { context: user('u-1') })}
        >
          <FlagOutput flagKey="beta" fallback={false} />
        </NextFlagsProvider>
      );

      // Never `true|ready`: that is u-1's answer.
      expect(out()).toBe('false|loading');
      await waitFor(() => expect(out()).toBe('false|ready'));
    });

    it('still shows it for the same context, however the attributes were ordered', async () => {
      installFakeApi([pro]);
      const server = Context.single('user', 'u-1')
        .addAttribute(new Attribute('plan', ['pro']))
        .addAttribute(new Attribute('region', ['eu', 'us']));
      const browser = Context.single('user', 'u-1')
        .addAttribute(new Attribute('region', ['us', 'eu']))
        .addAttribute(new Attribute('plan', ['pro']));

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={browser}
          bootstrapPayload={buildBootstrapPayload({ beta: true }, { context: server })}
        >
          <FlagOutput flagKey="beta" fallback={false} />
        </NextFlagsProvider>
      );

      expect(out()).toBe('true|ready');
    });

    it('stops showing it when the context changes to another user', async () => {
      // The payload names no context, so what it was evaluated for is the one the app had. The
      // rules never load, so only the context can end the server's value.
      installFakeApi([flag('other', 1)]).goOffline();
      const payload = buildBootstrapPayload({ beta: 'user-a' });
      const tree = (id: string): React.ReactElement => (
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={user(id)}
          bootstrapPayload={payload}
        >
          <FlagOutput flagKey="beta" fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree('a'));
      expect(out()).toBe('user-a|ready');

      rerender(tree('b'));
      await waitFor(() => expect(out()).toBe('none|ready'));
      expect(out()).not.toContain('user-a');
    });

    it('keeps showing it across renders that pass a new copy of the same payload', async () => {
      const api = installFakeApi([flag('other', 1)]);
      api.goOffline();
      const generatedAt = new Date('2026-01-01T00:00:00Z');
      const tree = (): React.ReactElement => (
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={user('a')}
          bootstrapPayload={buildBootstrapPayload({ beta: 'user-a' }, { generatedAt })}
        >
          <FlagOutput flagKey="beta" fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree());
      rerender(tree());
      rerender(tree());

      expect(out()).toBe('user-a|ready');
    });

    it('tells two payloads with the same timestamp apart', async () => {
      installFakeApi([flag('other', 1)]).goOffline();
      const generatedAt = new Date('2026-01-01T00:00:00Z');
      const tree = (id: string, value: string): React.ReactElement => (
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={user(id)}
          bootstrapPayload={buildBootstrapPayload({ beta: value }, { generatedAt })}
        >
          <FlagOutput flagKey="beta" fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree('a', 'user-a'));
      expect(out()).toBe('user-a|ready');

      // The server made user b's payload in the same millisecond as user a's.
      rerender(tree('b', 'user-b'));
      expect(out()).toBe('user-b|ready');
    });

    it('serves the server value of a new client that cannot load, after another one loaded', async () => {
      const api = installFakeApi([flag('beta', 'live-a')]);
      const tree = (token: string, value: string): React.ReactElement => (
        <NextFlagsProvider
          environmentToken={token}
          bootstrapPayload={buildBootstrapPayload({ beta: value })}
        >
          <FlagOutput flagKey="beta" fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree(CLIENT_KEY, 'server-a'));
      await waitFor(() => expect(out()).toBe('live-a|ready'));

      api.goOffline();
      rerender(tree('cli_other_client_key', 'server-b'));
      await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(2));
      await act(async () => undefined);
      expect(out()).toBe('server-b|ready');
    });

    it('applies a payload that arrives later to the context the app has then', async () => {
      installFakeApi([flag('other', 1)]);
      const tree = (
        payload: ReturnType<typeof buildBootstrapPayload> | null
      ): React.ReactElement => (
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          context={user('a')}
          bootstrapPayload={payload}
        >
          <FlagOutput flagKey="beta" fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree(null));
      rerender(tree(buildBootstrapPayload({ beta: 'user-a' })));

      expect(out()).toBe('user-a|ready');
    });
  });

  describe('a flag of another type than the default', () => {
    const mistyped = [
      { name: 'boolean default, number flag holding 0', value: 0, fallback: true, shown: 'false' },
      { name: 'boolean default, number flag holding 1', value: 1, fallback: true, shown: 'false' },
      { name: 'boolean default, string flag', value: 'true', fallback: true, shown: 'false' },
      { name: 'boolean default, json flag', value: { a: 1 }, fallback: true, shown: 'false' },
      { name: 'string default, boolean flag', value: true, fallback: 'control', shown: '' },
      { name: 'number default, boolean flag', value: true, fallback: 7, shown: '0' },
      { name: 'number default, string flag', value: '42', fallback: 7, shown: '0' },
      { name: 'json default, string flag', value: 'teal', fallback: { a: 1 }, shown: '{}' },
      { name: 'json default, null seed', value: null, fallback: { a: 1 }, shown: '{}' },
      {
        name: 'json object default, json array flag',
        value: [1, 2],
        fallback: { a: 1 },
        shown: '[1,2]',
      },
      { name: 'array default, boolean flag', value: true, fallback: ['x'], shown: '[]' },
      { name: 'array default, number flag', value: 7, fallback: ['x'], shown: '[]' },
      { name: 'array default, string flag', value: 'teal', fallback: ['x'], shown: '[]' },
      { name: 'array default, json object flag', value: { a: 1 }, fallback: ['x'], shown: '[]' },
      { name: 'array default, null seed', value: null, fallback: ['x'], shown: '[]' },
    ];

    it.each(mistyped.filter((row) => row.value !== null))(
      'reads the same from the bootstrap and from the live rules: $name',
      async ({ value, fallback, shown }) => {
        const api = installFakeApi([flag('f', value!)]);

        render(
          <NextFlagsProvider
            environmentToken={CLIENT_KEY}
            bootstrapPayload={buildBootstrapPayload({ f: value! })}
          >
            <FlagOutput flagKey="f" fallback={fallback} />
          </NextFlagsProvider>
        );

        expect(out()).toBe(`${shown}|ready`);
        // The usage report goes out as the live value is evaluated.
        await waitFor(() => expect(api.usageReports().length).toBeGreaterThan(0));
        await act(async () => undefined);
        expect(out()).toBe(`${shown}|ready`);
      }
    );

    it.each(mistyped)(
      'does not fall back to the default when the rules never load: $name',
      async ({ value, fallback, shown }) => {
        const api = installFakeApi([]);
        api.goOffline();

        render(
          <NextFlagsProvider
            environmentToken={CLIENT_KEY}
            bootstrapPayload={buildBootstrapPayload({ f: value as never })}
          >
            <FlagOutput flagKey="f" fallback={fallback} />
          </NextFlagsProvider>
        );

        expect(out()).toBe(`${shown}|ready`);
        await waitFor(() => expect(api.rulesLoads().length).toBeGreaterThanOrEqual(2));
        await act(async () => undefined);
        expect(out()).toBe(`${shown}|ready`);
      }
    );

    // The default is built on each render, as an inline literal would be.
    it.each([
      { name: 'array', fallback: (): FlagValue => ['x'], empty: [] },
      { name: 'object', fallback: (): FlagValue => ({ a: 1 }), empty: {} },
    ])('keeps the same empty $name across renders', ({ fallback, empty }) => {
      installFakeApi([]).goOffline();
      const seen: unknown[] = [];
      function Probe(): null {
        seen.push(useFlag('limit', fallback()).value);
        return null;
      }
      const payload = buildBootstrapPayload({ limit: 7 });
      const tree = (): React.ReactElement => (
        <NextFlagsProvider environmentToken={CLIENT_KEY} bootstrapPayload={payload}>
          <Probe />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree());
      rerender(tree());

      expect(seen.length).toBeGreaterThan(1);
      expect(seen[0]).toEqual(empty);
      expect(new Set(seen).size).toBe(1);
    });

    it('reads it the same way without a bootstrap', async () => {
      installFakeApi([flag('zero', 0), flag('on', true)]);

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY}>
          <FlagOutput flagKey="zero" fallback={true} id="zero" />
          <VariantOutput flagKey="on" />
        </NextFlagsProvider>
      );

      await waitFor(() => expect(out('zero')).toBe('false|ready'));
      await waitFor(() => expect(out('variant')).toBe('|ready'));
    });

    it('useVariant on a bootstrapped boolean flag is empty, not "true"', () => {
      installFakeApi([flag('on', true)]);

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ on: true })}
        >
          <VariantOutput flagKey="on" />
        </NextFlagsProvider>
      );

      expect(out('variant')).toBe('|ready');
    });
  });

  describe('hooks', () => {
    it('useVariant reads the bootstrapped variant', () => {
      installFakeApi();

      render(
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ experiment: 'b' })}
        >
          <VariantOutput flagKey="experiment" />
        </NextFlagsProvider>
      );

      expect(out('variant')).toBe('b|ready');
    });

    it('useVariant defaults to control', () => {
      installFakeApi();

      render(
        <NextFlagsProvider environmentToken={CLIENT_KEY}>
          <VariantOutput flagKey="experiment" />
        </NextFlagsProvider>
      );

      expect(out('variant')).toBe('control|loading');
    });

    it('follows a changed key', async () => {
      installFakeApi([flag('a', 'live-a'), flag('b', 'live-b')]);
      const tree = (flagKey: string) => (
        <NextFlagsProvider
          environmentToken={CLIENT_KEY}
          bootstrapPayload={buildBootstrapPayload({ a: 'boot-a' })}
        >
          <FlagOutput flagKey={flagKey} fallback="none" />
        </NextFlagsProvider>
      );

      const { rerender } = render(tree('a'));
      await waitFor(() => expect(out()).toBe('live-a|ready'));

      rerender(tree('b'));
      await waitFor(() => expect(out()).toBe('live-b|ready'));
    });

    it('throws outside a provider', () => {
      function Orphan(): null {
        useFlag('a', false);
        return null;
      }

      expect(() => render(<Orphan />)).toThrow();
      expect(screen.queryByText('a')).toBeNull();
    });
  });
});
