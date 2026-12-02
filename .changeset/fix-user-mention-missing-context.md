---
'@embeddedchat/markups': patch
---

Provide safe default context and defensive guards in `UserMention` to prevent white-screen crashes when `<Markup>` is rendered outside `MarkupInteractionContext.Provider`.
