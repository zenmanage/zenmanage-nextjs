# @zenmanage/nextjs

## 2.4.0

### Minor Changes

- This package now needs `@zenmanage/sdk` 5.4.0 or later, so the peer dependency range is `^5.4.0` (it was `^5.3.0`). Update both together. (ZEN-2338)
- When a `refresh()` fails, hooks keep the values from the rules they already have. Before, they could fall back to your defaults. This comes with `@zenmanage/sdk` 5.4.0. (ZEN-2338)
- `getServerFlags()` returns your `defaults` when the rules can't be loaded. Before, it returned an empty list. This comes with `@zenmanage/sdk` 5.4.0. (ZEN-2338)
- Updated the development dependency `@zenmanage/react` (3.2.1 to 3.4.0). With 3.4.0 or later, `isReady` stays `true` when the context or defaults change after a failed `refresh()`. This doesn't change the code of this package.

## 2.3.2

### Patch Changes

- Ready for the versions of `@zenmanage/sdk` after 5.3.2, in which `all()` lists your defaults when the rules can't be loaded (up to 5.3.2 it lists nothing). `NextFlagsProvider` took any list with flags in it for rules that had loaded. So when the browser couldn't load the rules, the server's values could have been replaced by your defaults (with `preload` off, or with `@zenmanage/react` 3.1 or earlier), and `getBootstrapPayload()` on the server would have sent your `defaults` to the browser as flag values. Now the server's values stay on screen and the payload holds only flags from the rules, as before. Update this package before, or together with, `@zenmanage/sdk`. Nothing changes with 5.3.2 or earlier. (ZEN-2547)

## 2.3.1

### Patch Changes

- Updated the development dependencies `next` (16.5.1 to 16.5.3), `@zenmanage/react` (3.2.0 to 3.2.1), `jsdom` (31.0.1 to 31.3.0), `@typescript-eslint/parser` (8.75.0 to 8.77.0) and `prettier` (3.10.0 to 3.10.3), and the `changesets/action` action (2.1.2 to 2.2.0) that publishing uses. These updates don't change the code or what you install.

## 2.3.0

### Minor Changes

- The package matches hashed identifiers. When the API lists the identifiers of context rules and segments as hashes, the server helpers, the middleware and `NextFlagsProvider` still match the identifier you pass, as they do without hashing. Pass the identifier as it is; don't hash it yourself. This needs `@zenmanage/sdk` 5.3.0 or later and `@zenmanage/react` 3.x, so the peer dependencies now require them: update both with this package (`npm install @zenmanage/nextjs@^2.3 @zenmanage/react@^3 @zenmanage/sdk@^5.3`).
- Updated the development dependencies `eslint-config-prettier` (9.1.2 to 10.2.0), `eslint` (10.15.0 to 10.17.0), `@typescript-eslint/parser` (8.74.0 to 8.75.0), `@types/node` (26.6.5 to 26.6.12) and `globals` (17.14.0 to 17.15.0). These updates don't change the code or what you install.

## 2.2.1

### Patch Changes

- 6b6db77: On a server-rendered page, a rules load that works and holds no flags now ends the server's value: `useFlag` and `useVariant` show your default, as they do for any other flag the rules don't hold. Before, the browser kept the server's value, because an empty list looked the same as a load that failed. A load that fails still keeps the server's value. This needs `@zenmanage/sdk` 5.2.0 or later: with an earlier version an empty list keeps the server's value, as before.

- Updated the development dependencies `next` (16.4.5 to 16.5.1), `vitest` and `@vitest/coverage-v8` (5.1.1 to 5.1.2), `@types/react` (19.3.0 to 19.3.3) and `@changesets/cli` (3.0.3 to 3.1.0), and the `actions/setup-node` action (7.1.0 to 7.2.0) that CI and publishing use. These updates don't change the code or what you install.

## 2.2.0

### Minor Changes

- A failed rules load is reported to your app. With `@zenmanage/react` 3.2.0 or later and `@zenmanage/sdk` 5.2.0 or later, `NextFlagsProvider` sets `error` (on `useFlagsContext()` and on the hooks) and calls `onError` once when the browser can't load the rules. Before, `error` stayed `null` and `onError` was never called, so a failed load looked the same as an environment with no flags.

  Nothing else changes when the load fails. `useFlag` and `useVariant` still return your default, or the server's bootstrapped value when you passed a payload, and nothing throws while rendering. With older versions of `@zenmanage/react` or `@zenmanage/sdk` the provider reports nothing, as before.

### Patch Changes

- `NextFlagsProvider` refuses a server key (`srv_...`) with the SDK's `ConfigurationError`, and the server render does the same for a key that isn't a client key (`cli_...`). Before, both threw a plain `Error`, so code that catches `ConfigurationError` to report a wrong key missed them. The messages are the same, and the key is still refused before any request.

## 2.1.0

### Minor Changes

- `NextFlagsProvider` now gives `FlagsProvider` only the `defaults` you pass it. Before, it also merged in the server's bootstrapped values. Those are the server's answers for the user it rendered for, so with `@zenmanage/react` 3.1.0 a `FlagGate`, `withFlag` or `useVariant` that names no default could show the server's value after the rules had loaded without that flag, or show it to another user. The bootstrap still fills in what shows before the rules load, through `useFlag` and `useVariant` from this package.

  The full behavior of `FlagGate` and `withFlag` comes from `@zenmanage/react` 3.1.0 or newer. Anyone who passes `defaults` can see different results for flags that are missing or can't be loaded.

  A read on `useFlagsContext().manager` that names no default, for a key your `defaults` don't hold, now fails with `Flag not found` when the rules lack the flag. It used to return the server's value.

  `useVariant` now uses the `defaults` you gave `NextFlagsProvider` when you name no default. A default you name always wins. With no default and no entry for the key it reads `'control'`, and an entry that isn't a string reads as `''`. This needs `@zenmanage/react` 3.1.0; with an earlier version `useVariant` behaves as before.

### Patch Changes

- `useFlag` and `useVariant` from `@zenmanage/nextjs/client` no longer keep showing the server's bootstrapped value for a key the browser's rules don't hold. Once the rules have loaded, such a key reads as your default (for `useVariant`, the `defaults` entry, else `'control'`). Before, it kept the server's value, so a `context` that changed to another user showed the previous user's answer.

  The server's value also stops applying when the `context` you pass differs from the one it was evaluated for, or changes later. An empty ruleset still counts as "didn't load", so an unreachable API keeps the server's value rather than flipping the page to the default.

## 2.0.1

### Patch Changes

- Updated the transitive development dependencies `cross-spawn` (7.0.6 to 7.1.2) and `minimatch` (11.0.9 to 11.0.10). This clears one critical and two high `cross-spawn` advisories and one low `minimatch` advisory in the development tree. These updates don't change the code or what you install.

## 2.0.0

### Major Changes

- b06fad6: **Breaking:** Node.js 22 or later is required. Node.js 18 and 20 are end-of-life, and are no longer listed in `engines`.
- 7e89388: **Breaking:** flags are no longer converted to the type you read them as. This release needs `@zenmanage/sdk` 4.x or 5.x and `@zenmanage/react` 2.x or 3.x.

  `getFlagValue`, `useFlag` and `useVariant` pick how to read a flag from the type of your fallback:

  | Read                                              | Before   | Now     |
  | ------------------------------------------------- | -------- | ------- |
  | boolean fallback, number flag holding `1`         | `true`   | `false` |
  | boolean fallback, string flag holding `"true"`    | `true`   | `false` |
  | string fallback, boolean flag (`useVariant`, too) | `"true"` | `""`    |
  | string fallback, number flag holding `42`         | `"42"`   | `""`    |
  | number fallback, boolean flag that is on          | `1`      | `0`     |
  | number fallback, string flag holding `"42"`       | `42`     | `0`     |

  A boolean fallback now reads `isEnabled()`: only a boolean flag that is on gives `true`, even when the fallback is `true`. A flag that doesn't exist still returns your fallback.

  A value from the bootstrap payload follows the same rules. Before, a flag of another type than the hook's default showed the default until the browser's rules loaded, and kept showing it if they never did. Now it shows `false`, `""`, `0`, `{}` or `[]` from the first render, matching the server. A JSON flag that holds an array, read through an object default, shows that array from the first render too.

  An array fallback now always gives an array from `getFlagValue` and `useFlag`. A flag that holds no array reads as `[]`, where it used to give `{}` or the flag's JSON object.

  **Check this before upgrading.** If your own code calls `asBool()` on a flag returned by `getServerFlag` or `evaluateMiddlewareFlag`, change it to `isEnabled()`. With `@zenmanage/sdk` 4.x, `asBool()` is `true` for every string, number and json flag, so a number flag holding `0` switches from off to on. Read every other flag with the accessor that matches its type.

### Minor Changes

- f61f487: Build and type-check with TypeScript 7, and update the development dependencies `jsdom` (24 to 31), `typescript-eslint` and `globals`. CI now tests Node 22 and 24. These updates change nothing that consumers install.

### Patch Changes

- `@zenmanage/sdk` 5 and `@zenmanage/react` 3 are now supported. The peer dependency ranges are `^4.0.0 || ^5.0.0` and `^2.0.0 || ^3.0.0`.

## 1.0.4

### Changed

- Updated the development dependencies `vitest`, `prettier`, `next`, `eslint`, `typescript-eslint` and `@zenmanage/sdk` (the copy used for tests). No changes to the published package.

## 1.0.1

### Fixed

- `getFlagValue(input, fallback)` now uses `fallback` as the default. Before, it only chose the return type, so a flag that doesn't exist, or an API that can't be reached, threw `Flag not found` unless you also passed `defaultValue`. A `defaultValue` in the input, or an entry for the key in `defaults`, still wins over `fallback`. The usage report for the flag now carries the fallback as its default value too.

## 1.0.0

First public release. The API below is the 1.0 surface, and semantic versioning applies from here. The Changed, Removed, and Fixed entries are relative to the internal 0.1.0 snapshot.

### Added

- Server helpers for the App Router and the Pages Router: `getServerFlag`, `getFlagValue`, `getServerFlags`, `getBootstrapPayload`, `createServerManager`, `createServerRuntime`, `preloadServerFlags`, `createServerClient` and `clearServerClients`. `getFlagValue` reads JSON flags too.
- `getBootstrapPayload` evaluates flags for a client provider. `keys` limits which flags go into the page, and `includeContext` sends the context so the browser evaluates for the same user.
- `NextFlagsProvider`, `useFlag` and `useVariant` from `@zenmanage/nextjs/client`. The server render and the first client render show the server-evaluated value with `isLoading: false`, so hydration is clean and the default doesn't flash. The live value replaces it once the browser's rules load, and the server value stays if they never do.
- `buildContextFromRequest` and `evaluateMiddlewareFlag` for `middleware.ts` (Edge) and `proxy.ts` (Node.js, Next.js 16). Location comes from `request.geo` or the Vercel and Cloudflare headers, so it works on Next.js 15 and later, which removed `request.geo` and `request.ip`.
- Every request identifies itself to the API as `zenmanage-nextjs/<version>`, in the browser and on the server, instead of the base SDK's `zenmanage-javascript`. This relies on `ConfigBuilder.withClientAgent()` from `@zenmanage/sdk` 3.5.0.
- The client entry point starts with `'use client'`, so it can be imported from a Server Component file.
- Separate type declarations for ESM and CJS, and `sideEffects: false`.
- `examples/smoke-app`, a real Next.js app that `npm run test:smoke` builds from the packed package and runs against a mock API. CI runs it on Next.js 13.4, 14, 15 and 16, and on `proxy.ts`.

### Changed

- `@zenmanage/react` 1.0.0 and `@zenmanage/sdk` 3.5.0 or newer are now required. Next.js 16 is supported.
- Server helpers share one client per configuration and cache rules for 60 seconds (`DEFAULT_SERVER_CACHE_TTL`) unless you set `cacheTtl`. Before, every call built a new client and fetched the rules again.
- `getFlagValue('control')` is typed `string`, not the literal `'control'`, and accepts JSON fallbacks.
- `buildBootstrapPayload` accepts the `Flag[]` from `getServerFlags` as well as a record, and leaves `context` out instead of setting it to `undefined`, which `getServerSideProps` refuses to serialize.
- `deserializeBootstrapPayload` drops flag values that aren't booleans, strings, finite numbers, objects or arrays. `buildBootstrapScript` rejects an element id that isn't a plain HTML id.
- `includeIp` in `buildContextFromRequest` is off by default. An IP address is personal data.
- `contextFromBootstrapPayload` returns `undefined` for a context it can't read instead of throwing.
- Declarations no longer use the global `JSX` namespace, which `@types/react` 19 removed.

### Removed

- `contextWithDefaults`. It only wrapped `DefaultsCollection.fromObject`.

### Fixed

- Rendering `NextFlagsProvider` with a client key threw on the server, because `@zenmanage/sdk` refuses client keys in Node.js and Next.js renders Client Components there too.
- The bootstrapped defaults never reached the first paint: `useFlag` returns the default you pass it while loading, never the provider's `defaults`.
- Reading the payload from a `<script>` tag during render made the first client render differ from the server's. The tag is now read after hydration.
- A server key passed to `NextFlagsProvider` was written into the page. The provider now refuses it.
- A `FlagManager` loads its rules once and keeps them, so a shared client would have served the first rules it saw until the process restarted. Every helper call now works on its own copy of the manager.
- `buildContextFromRequest` ignored the geo headers when `request.geo` was present but empty, which is what Next.js 14 and earlier set when self-hosted.
- Documentation and examples no longer use `request.ip` and `request.geo`, which Next.js 15 removed.
