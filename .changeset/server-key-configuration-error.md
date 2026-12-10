---
'@zenmanage/nextjs': patch
---

`NextFlagsProvider` refuses a server key (`srv_...`) with the SDK's `ConfigurationError`, and the server render does the same for a key that isn't a client key (`cli_...`). Before, both threw a plain `Error`, so code that catches `ConfigurationError` to report a wrong key missed them. The messages are the same, and the key is still refused before any request.
