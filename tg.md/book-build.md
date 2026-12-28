---
type: Decision
openspec: [book-build]
---
# Book build

The port of the reference build: one reading of a chapter, written as paperback, screen PDF, EPUB and Leanpub manuscript.

## Plain functions, then Pandoc and Typst

Cleaning, listings, citations and Markua are functions on text; Pandoc writes Typst or EPUB from the result. The Leanpub copy stops before the translation.

The images of the Leanpub copy go to `resources/`, the only folder where Leanpub looks for them; the text keeps its paths. A path that leaves the folder is reported.

- motivated_by:: [[decisions#TypeScript, with bookkit merged in]]

[[src/build/index.ts#build]] and [[src/build/markua.ts#translate]].

Rejected: letting Leanpub build from the working `manuscript/` folder, since front matter and edges could reach readers.

## Current means everything that is printed

A build is current while the config, the text and every source note are unchanged. Other notes do not count, so writing a note never makes the interior out of date.

[[src/build/index.ts#builtFrom]] is the list for builds and proofs, and [[src/build/index.ts#interiorPages]] is the page count the wrap and the release comparison use.

## Port proven by comparison

`npm run compare` builds a copy of the reference book at commit `a048ec7` both ways and compares pages, page size and extracted text.

- motivated_by:: [[decisions#Foundation ships first]]

On 2026-12-26, with Typst 0.15.1 and Pandoc 3.7.0.1, both gave 348 pages of 432 by 648 points and left the original unchanged. The book has no citation keys, so citations are proven with made-up text only.

## Accepted differences from the reference

Where the tool differs from the reference scripts on purpose. The author still has to accept the first one.

- motivated_by:: [[decisions#Foundation ships first]]

- The copyright page says "First edition", the only text difference the comparison finds, on page 2.
- An unknown `{...}` line is reported as a problem; the scripts dropped it silently.
- The comparison removes `%% snippet:` lines from its copy, because the listing sources of that book are in another repository.

## Margins follow the gutter table

The inside margin is the KDP gutter for the page count plus a quarter inch, so a longer book is laid out twice and never gets too narrow a gutter.

- motivated_by:: [[constraints#KDP sets the interior of a paperback]]

[[src/build/index.ts#kdpGutter]] and [[src/build/index.ts#insideMargin]].

## Embed what the stylesheet names

The EPUB embeds exactly the fonts its stylesheet names, and the accessibility data goes to Pandoc as metadata keys.

- motivated_by:: [[decisions#Engine in the tool, version pinned per book]]

Both were found by checking a built file: epubcheck 5.4.0 rejected two missing fonts, and Pandoc 3.7 dropped accessibility XML passed with `--epub-metadata`.
