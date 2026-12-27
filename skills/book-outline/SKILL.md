---
name: book-outline
description: Propose the outline of a chapter from the notes of the author. Use when the author asks for help with an outline or wants to change one.
---
# Outline a chapter

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book outline <chapter>
npx --no-install book outline <chapter> --about "<request>"   # a change; the new outline lies beside the present one
```

Pass the questions it prints on to the author and wait for their answers. Do not answer them yourself.

When a new outline lies beside the present one, show the difference. Run `npx --no-install book outline <chapter> --take` only when the author wants it. The author approves with `book approve <chapter>` in their own terminal.
