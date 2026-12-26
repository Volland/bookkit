---
name: book-improve
description: Run the reviews a chapter needs next and apply what may be applied. Use when the author asks to improve a chapter.
---
# Improve a chapter

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book improve <chapter>
```

Exit code 3 means it waits for the author: say what command they have to run. Use `--auto wording` only when the author asks for it.
