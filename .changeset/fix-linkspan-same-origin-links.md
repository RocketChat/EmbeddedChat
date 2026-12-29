---
'@embeddedchat/markups': patch
---

fix: treat relative and same-origin links as internal in LinkSpan so they no longer open in a new tab; only cross-origin http(s) links are external.
