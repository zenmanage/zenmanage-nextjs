import type { Context } from '@zenmanage/sdk';

/**
 * A string that is the same for two contexts that evaluate alike, whatever order their
 * attributes and values were added in. `undefined` (no context) has a key of its own.
 */
export function contextKey(context: Context | undefined): string {
  if (!context) {
    return '';
  }

  const { type, name, identifier, attributes } = context.toJSON();
  const sorted = (attributes ?? [])
    .map((attribute) => ({
      key: attribute.key,
      values: attribute.values.map((entry) => entry.value).sort(),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  return JSON.stringify([type, name ?? null, identifier ?? null, sorted]);
}
