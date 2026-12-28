---
type: Decision
openspec: [covers]
---
# Covers

The tool sets the words of a cover over art without text and keeps a record of how each cover was made.

## Cover art is layers

Art is an image without text, and Typst places title, author, spine and back text over it. The same numbers place the words and measure their contrast.

- motivated_by:: [[decisions#Typst sets cover text over AI art]]

[[src/cover/layout.ts#layout]]. Sizes and limits come from KDP's rules in a dated data file, [[src/cover/kdp.ts#rules]].

## One cover for build and checks

The cover on record wins over `layout.cover`, in the EPUB as in the checks, the proof and the upload folder. The config names a cover only while none is on record.

[[src/cover/record.ts#coverFile]] and [[src/build/index.ts#epubCover]]. The record was checked and says how the art was made, so the KDP answers are about the file that ships. Rejected: letting the config win, since a cover made later with `book cover build` would then be ignored without a reason the author can see.

## Contrast is measured on the art

The cover is rendered once without its words, and each line of text is compared with the pixels behind it.

[[src/cover/cover.ts#buildCovers]]. The tenth percentile counts, so a few bright dots pass and a bright patch fails.

## A wrap remembers its interior

The record of a wrap holds the page count and paper it was made for. The check builds the print interior again when the book changed, then compares.

[[src/cover/cover.ts#neededCoverProblems]] and [[src/cover/record.ts]]. A check against the last build alone would pass a wrap after a change of layout that nobody had built.

## Image services are small adapters

An adapter takes a prompt and returns image files, and the prompt to paste is the way without a key. Model names are settings, and keys stay in the environment.

[[src/cover/art.ts#makeArt]]. Only the prompt is sent. The adapters follow the services' documentation and are tested with recorded answers; they have not run against the services.

## The record feeds the KDP disclosure

Service, model, prompt and date of AI art are kept with the cover and listed with AI-drawn figures and AI-written chapters.

[[src/disclosure.ts#disclosure]], written to `dist/kdp/disclosure.md` at a KDP release.
