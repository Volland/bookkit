---
name: book-next
description: Say what each chapter needs next and do the steps that need no person. Use when the author asks what to do next.
---
# What is next

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book next --json
```

Run only steps whose actor is `tool` or `agent`. Never approve, triage, force or confirm: those are the author's.
