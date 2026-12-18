import { describe, expect, it } from 'vitest';
import { Context } from '@zenmanage/sdk';
import { evaluateMiddlewareFlag } from '../src/middleware';
import { getBootstrapPayload, getFlagValue, getServerFlag, getServerFlags } from '../src/server';
import { installFakeApi } from './fakeApi';
import { DIGESTS, HASHED_FLAGS, MARKER } from './hashedRules';

const base = { environmentToken: 'srv_test_key', enableUsageReporting: false };

const user = (identifier: string): Context => new Context('user', undefined, identifier);

const values = async (context?: Context): Promise<Record<string, string>> =>
  Object.fromEntries(
    (await getServerFlags({ ...base, context })).map((found) => [found.getKey(), found.asString()])
  );

describe('server helpers on rules that list identifiers as digests', () => {
  it('matches the identifier the app passes, in context and segment rules', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);

    expect(await values(user('user-123'))).toEqual({
      'listed-user': 'on',
      'in-segment': 'on',
      'not-listed': 'off',
    });
    expect(await values(user('user-456'))).toEqual({
      'listed-user': 'off',
      'in-segment': 'off',
      'not-listed': 'on',
    });
  });

  it('matches no identifier rule without a context, negated ones included', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);

    expect(await values()).toEqual({
      'listed-user': 'off',
      'in-segment': 'off',
      'not-listed': 'off',
    });
  });

  it('matches through getServerFlag and getFlagValue', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);
    const context = user('alice@example.com');

    const single = await getServerFlag({ ...base, key: 'in-segment', context });

    expect(single.asString()).toBe('on');
    expect(await getFlagValue({ ...base, key: 'in-segment', context }, 'unset')).toBe('on');
  });

  it('matches the identifier a middleware reads from the request', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);
    const evaluate = (identifier: string) =>
      evaluateMiddlewareFlag({
        ...base,
        key: 'listed-user',
        request: {
          headers: new Headers({ 'x-zenmanage-user-id': identifier }),
          url: 'https://app.test/dashboard',
        },
      });

    expect((await evaluate('user-123')).asString()).toBe('on');
    expect((await evaluate('user-456')).asString()).toBe('off');
  });

  it('hands the browser values and the raw context, which it can match against its own rules', async () => {
    installFakeApi(HASHED_FLAGS, MARKER);

    const payload = await getBootstrapPayload({
      ...base,
      context: user('user-123'),
      includeContext: true,
    });

    expect(payload.flags['listed-user']).toBe('on');
    // A digest here would be hashed a second time in the browser and match nothing.
    expect(payload.context?.identifier).toBe('user-123');
    expect(JSON.stringify(payload)).not.toContain(DIGESTS['user-123']);
  });
});
