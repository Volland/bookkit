---
name: book-fact-check
description: Check the claims of a chapter against the notes and sources it rests on. Use when the author asks for a fact check, or whether numbers, dates, quotations or citations are right.
---
# Check the facts of a chapter

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book review <chapter> --as facts --dry-run   # the notes and sources it would read
npx --no-install book review <chapter> --as facts
npx --no-install book triage <chapter> --list
```

1. Look at the dry run first. The checker reads Markdown notes that link to the chapter or that the chapter cites, and nothing else: no PDF and no web page. When a source is missing, ask the author to add a note on it.
2. Show the findings. An `accuracy` finding disagrees with a source, a `citation` finding has none, and a `query` is a doubt the files do not settle.
3. The decisions are the author's: never edit a review note to close a finding, and never settle one from your own memory. The tool changes no fact by itself.
4. No finding means that nothing disagrees with the notes. It does not mean that the chapter is right. After a new or changed source, run the review with `--again`.
