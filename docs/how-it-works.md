# How it works

BookKit treats a book like a software project: plain files, checks that fail loudly, stages with gates, and a history of who did what.

## Plain files and one graph

Everything is Markdown and YAML in one folder, so it works with git and any editor. Notes, outlines, sources, chapters and reviews link to each other with named links, such as `about::`, `written_for::` and `borrows_from::`. Those links make a typed graph, and that graph answers questions: which claims have no support, which ideas no chapter introduces, what stands behind a chapter (`book trace`).

The graph lines are cleaned out of every built file, so readers never see them.

## Stages and gates

A chapter and the book each have a stage, and a stage changes only through a gate. A gate is a list of conditions the tool can check: words, TODO markers, listings, reviews, wording, figures, approval.

The conditions come from the type and the publisher of the book. `book flow` lists them.

A gate can be forced with `book advance <chapter> --force --reason "..."`. The override is recorded, shown by `book status`, and has to be confirmed before production. A book enters production only when every chapter is final, the covers exist, the permissions for borrowed material are settled and the files build and validate.

## Reviews remember the text they read

A review or an approval stores a fingerprint of what was read, figures included. When the text changes, the tool knows the review is out of date and says so, instead of letting an old approval cover new words.

## What only a person can do

`approve`, `--force`, `review --finish`, `confirm`, `correct`, a workflow change and the move to published are accepted only from a person at an interactive terminal, and are refused in any stage the tool started.

**This prevents accidents. It is not a security barrier**: a program that imitates a terminal and edits files can get past it.

## Agents stay in their lane

Each agent role reads only what it needs, writes findings rather than text, and has a cost limit. Changes come from `book apply`, one reversible step each. The tool records which chapters, figures and covers hold AI work, so you can answer the shops honestly.

What a role is told comes from BookKit plus the rules you add; `book prompt <role>` shows the whole text. A role's fixed rules stay last, so an added rule cannot let it write files or invent quotes.

Every run is kept in `.book/runs/`.

## One source, many outputs

```text
manuscript/*.md ─┬─ KDP paperback PDF   (Typst)
code/            ├─ screen PDF          (Typst)
figures/         ├─ EPUB                (Pandoc)
cover/           └─ Leanpub manuscript  (Markua)
```

A release is recorded per shop, so `book changes --since kdp` tells you what differs from what readers bought.

## A layout that does not move

A book records its versions of BookKit, Typst and Pandoc, so an upgrade of your tools cannot silently move your pages. `book upgrade` shows the page count before and after, then asks. `book eject` copies the layout engine into the book, and a file in `overrides/` replaces the engine file of the same name.

## What the tool does not do

It does not write your book for you, and it does not post, send, upload or buy anything. You do those.

The design decisions and their rejected alternatives are in [tg.md/](https://github.com/Volland/bookkit/tree/main/tg.md), and the specs are in [openspec/](https://github.com/Volland/bookkit/tree/main/openspec).
