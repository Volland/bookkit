---
name: book-review
description: Review a chapter of this book as a technical reviewer, beta reader or editor. Use when the author asks for a review or a beta read.
---
# Review a chapter

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book review <chapter> --as <technical|beta|development|clarity|copy|wording|facts>
npx --no-install book review --book --as continuity
```

Show the author the findings with `npx --no-install book triage <chapter> --list`. The decisions are the author's: never edit a review note to close a finding.
