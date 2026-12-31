---
"@embeddedchat/api": patch
"@embeddedchat/react": patch
---

Prevent `getMessages` and `getOlderMessages` from calling the unsupported `groups.anonymousread` endpoint for private channels in anonymous mode.
