---
name: book-cover
description: Propose cover concepts, make the art and build the covers of this book. Use when the author asks for a cover.
---
# Cover

```bash
npx --no-install book cover concepts
npx --no-install book cover art <concept>
npx --no-install book cover build <concept>
npx --no-install book cover check
npx --no-install book cover sheet
```

Show the concepts and let the author choose. Without a key of an image service, `art` writes a prompt to paste; the author saves the images into the folder it names. Do not write cover text into art prompts.
