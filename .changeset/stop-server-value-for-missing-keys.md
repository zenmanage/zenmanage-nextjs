---
'@zenmanage/nextjs': patch
---

`useFlag` and `useVariant` from `@zenmanage/nextjs/client` no longer keep showing the server's bootstrapped value for a key the browser's rules don't hold. Once the rules have loaded, such a key reads as your default (for `useVariant`, the `defaults` entry, else `'control'`). Before, it kept the server's value, so a `context` that changed to another user showed the previous user's answer.

The server's value also stops applying when the `context` you pass differs from the one it was evaluated for, or changes later. An empty ruleset still counts as "didn't load", so an unreachable API keeps the server's value rather than flipping the page to the default.
