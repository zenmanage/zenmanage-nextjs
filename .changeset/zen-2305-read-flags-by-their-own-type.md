---
'@zenmanage/nextjs': major
---

**Breaking:** flags are no longer converted to the type you read them as. This release needs `@zenmanage/sdk` 4.x and `@zenmanage/react` 2.x.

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
