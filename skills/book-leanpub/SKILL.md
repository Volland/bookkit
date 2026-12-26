---
name: book-leanpub
description: Prepare the Leanpub book page from the book itself. Use when the author asks for the book page, teaser, selling points, FAQ, price plan or launch texts.
---

1. Run `npx --no-install book leanpub`. It fills the facts and has an agent draft the texts.
2. Show the problems it prints and the files in `leanpub/`. A `.proposal.md` file holds new text beside one the author edited: show the difference, do not copy it over yourself.
3. After the author edits, run `npx --no-install book leanpub --check`.

The tool posts and sends nothing; the author copies the texts to Leanpub.
