---
'@embeddedchat/ui-kit': patch
---

Fix ActionsBlock "Show more..." visibility going stale when the block's elements change. Visibility is now derived from the current block and expansion is tracked per block, so an updated block truncates correctly instead of keeping the first render's decision.