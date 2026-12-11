import type { FlagManager } from '@zenmanage/sdk';

/** A manager as `@zenmanage/sdk` 5.1.0 and earlier have it: nothing to read a load error from. */
export function withoutLoadErrorReading(manager: FlagManager): FlagManager {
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
