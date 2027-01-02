---
'@embeddedchat/api': patch
---

Clear the previous user's REST credentials synchronously in setAuth() so no request can go out as the previous account while the new auth state resolves. _applyCredentials now also clears credentials when the user object is incomplete instead of leaving stale credentials in place.
