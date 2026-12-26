---
name: book-draft
description: Draft an empty chapter after its approved outline. Use when the author asks for a draft.
---
# Draft a chapter

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book draft <chapter>
```

The chapter is then recorded as AI-generated. Pass the questions it prints on to the author; do not fill a gap yourself.
