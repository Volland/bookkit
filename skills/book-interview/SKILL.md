---
name: book-interview
description: Interview the author about the book, its reader or the writing style, one question at a time, and turn the answers into the promise, an audience file or a style guide. Use when the author wants to be interviewed or grilled about the book, or to describe the audience or write a style guide.
---
# Interview the author

The tool asks and keeps the answers; you pass both on. Topics are `book`, `reader` and `style`; start with `book` unless the author names one.

```bash
npx --no-install book interview <topic>                       # the present question
npx --no-install book interview <topic> --answer "<words>"    # save the answer, get the next question
npx --no-install book interview <topic> --skip                # leave it open, get the next question
npx --no-install book interview <topic> --finish              # write the result from the answers
npx --no-install book interview <topic> --take                # put the result into the config
```

1. Show one question at a time, with its reason and the suggestion when there is one, and wait for the author.
2. Pass on the author's own words, complete and unpolished. Never answer for the author, and take a suggestion only when they say so.
3. For `style`, ask first for a text they wrote and like, and add `--from <file>` to the first call.
4. When the tool has no more questions, or the author has had enough, run `--finish`. Show the result and what is still open.
5. Run `--take` only when the author wants the result used. They may edit the file first.
