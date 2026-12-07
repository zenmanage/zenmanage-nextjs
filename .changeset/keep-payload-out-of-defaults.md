---
'@zenmanage/nextjs': minor
---

`NextFlagsProvider` now gives `FlagsProvider` only the `defaults` you pass it. Before, it also merged in the server's bootstrapped values. Those are the server's answers for the user it rendered for, so with `@zenmanage/react` 3.1.0 a `FlagGate`, `withFlag` or `useVariant` that names no default could show the server's value after the rules had loaded without that flag, or show it to another user. The bootstrap still fills in what shows before the rules load, through `useFlag` and `useVariant` from this package.

A read on `useFlagsContext().manager` that names no default, for a key your `defaults` don't hold, now fails with `Flag not found` when the rules lack the flag. It used to return the server's value.

`useVariant` now uses the `defaults` you gave `NextFlagsProvider` when you name no default. A default you name always wins. With no default and no entry for the key it reads `'control'`, and an entry that isn't a string reads as `''`. This needs `@zenmanage/react` 3.1.0; with an earlier version `useVariant` behaves as before.
