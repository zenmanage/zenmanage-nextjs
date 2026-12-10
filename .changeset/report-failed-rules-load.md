---
'@zenmanage/nextjs': minor
---

A failed rules load is reported to your app. With `@zenmanage/react` 3.2.0 or later and `@zenmanage/sdk` 5.2.0 or later, `NextFlagsProvider` sets `error` (on `useFlagsContext()` and on the hooks) and calls `onError` once when the browser can't load the rules. Before, `error` stayed `null` and `onError` was never called, so a failed load looked the same as an environment with no flags.

Nothing else changes when the load fails. `useFlag` and `useVariant` still return your default, or the server's bootstrapped value when you passed a payload, and nothing throws while rendering. With older versions of `@zenmanage/react` or `@zenmanage/sdk` the provider reports nothing, as before.
