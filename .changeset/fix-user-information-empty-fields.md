---
"@embeddedchat/react": patch
---

Fix `UserInformation` rendering a stray `0` for empty `roles`, `"Invalid Date"` for missing or invalid `lastLogin`/`createdAt` fields, and calling `userData` without a username or cancellation guard.
