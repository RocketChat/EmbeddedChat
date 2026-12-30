---
"@embeddedchat/react": patch
---

Normalize `tlm.$date` on newly inserted messages in `upsertMessage` without mutating the incoming message object.
