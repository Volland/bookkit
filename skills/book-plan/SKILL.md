---
name: book-plan
description: Plan the parts and chapters of the book, or change that plan. Use when the author asks about the structure of the book, its table of contents or the order of chapters.
---
# Plan the book

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book plan                       # the first plan
npx --no-install book plan --about "<request>"   # a change; the new plan lies beside the present one
npx --no-install book plan --check               # problems in the plan
```

1. Pass the questions it prints on to the author and wait for their answers. Do not answer them yourself.
2. For a change, show what was added, removed and moved. Run `npx --no-install book plan --take` only when the author wants the new plan.
3. The author approves with `book approve --plan` in their own terminal. Never do it for them.
4. After the approval, `npx --no-install book plan --apply` creates the chapters. Tell the author which differences it lists. Add `--order` only when they ask to move existing chapters.
