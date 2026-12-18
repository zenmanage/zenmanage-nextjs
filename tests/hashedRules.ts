/**
 * A rules file whose context and segment rules list identifiers as digests, in the shape the
 * API publishes. The salt and digests are the examples of the format's specification, typed in
 * so that nothing here hashes with the code under test.
 */
import type { FlagData, IdentifierHash } from '@zenmanage/sdk';
import { flag } from './fakeApi';

export const MARKER: IdentifierHash = {
  algorithm: 'sha256',
  salt: '0123456789abcdef0123456789abcdef',
};

export const DIGESTS = {
  'user-123': '713c00343f48e46d8df004d15f113adefc282f0ee4f911978ac1e5eee565dd63',
  'alice@example.com': 'b1e9eb041fcabf4b96691134e65f11b0d6b22a2783af6f57bb588e921671fe2a',
};

function listed(
  key: string,
  selector: 'context' | 'segment',
  comparer: 'in' | 'notin',
  identifiers: Array<keyof typeof DIGESTS>
): FlagData {
  return {
    ...flag(key, 'off'),
    rules: [
      {
        criteria: {
          selector,
          selector_subtype: null,
          comparer,
          values: identifiers.map((id) => ({ identifier: DIGESTS[id], type: 'user' })),
        },
        value: { value: { string: 'on' } },
      },
    ],
  } as unknown as FlagData;
}

/** Every flag reads `'on'` when its rule matches and `'off'` when it doesn't. */
export const HASHED_FLAGS: FlagData[] = [
  listed('listed-user', 'context', 'in', ['user-123']),
  listed('in-segment', 'segment', 'in', ['alice@example.com', 'user-123']),
  listed('not-listed', 'context', 'notin', ['user-123']),
];
