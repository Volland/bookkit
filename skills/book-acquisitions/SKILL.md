---
name: book-acquisitions
description: Have the plan or the proposal of the book read by an acquisitions editor who argues against it. Use when the author asks whether a publisher would take the book, or wants the pitch or plan challenged.
---
# Hear the objections of an acquisitions editor

Run the tool, which gives the agent only the files its role may read and checks what it returns. Do not do the work of the role in this conversation and do not read the book for it.

```bash
npx --no-install book plan --review       # objections to the plan, in proposal/review-of-plan.md
npx --no-install book proposal --review   # objections to the proposal, in proposal/review-of-proposal.md
```

1. Review the plan before its chapters are written, and the proposal before it is sent.
2. Show the objections that decide first, with their questions, and wait for the author's answers. Do not answer them yourself.
3. An answer with facts belongs in a note that links to `[[manuscript/book]]`. Then change the plan with `npx --no-install book plan --about "<request>"`, or write the section again with `npx --no-install book proposal --section "<heading>"`.
4. The verdict is one reading by an agent, not a forecast. It closes no gate, and the author may disagree with it.
