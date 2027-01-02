---
'@embeddedchat/react': patch
---

Fix message edit failure logging the user out and discarding the edited text, and failed sends discarding the message and its draft. Send/edit failures now only show an error toast and restore the composer text (and draft) so the user can retry.
