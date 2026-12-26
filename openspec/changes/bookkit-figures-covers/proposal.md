## Why

Figures drawn by hand differ in style from book to book, and edits made in one format were lost in another. Covers are made outside the workflow, although their spine depends on the page count of the build. This release makes both part of the book.

## What Changes

- Add `book figures` with one Excalidraw source per figure and generated color SVG, print SVG and PNG.
- Add checks for overflow, small text, missing characters, palette and meaning carried only by color.
- Add the import of Mermaid and SVG as starting points.
- Add cover concepts, art from Gemini or ChatGPT or from pasted prompts, text set by Typst, all formats and a comparison sheet.
- Record how each cover and figure was made.
- Add figure checks to the final gate and the cover check to the production gate.

## Capabilities

### New Capabilities

- `figures`: Makes clear, consistent figures from one editable source each.
- `covers`: Creates and checks the covers of a book for print, Kindle and Leanpub.

### Modified Capabilities

- `stage-gates`: Adds a figure condition to the final gate and a cover condition to the production gate.
- `book-setup`: Adds the questions for palette and cover source.

## Impact

- **Code**: new `src/diagrams`, `src/cover`, `typst/cover.typ` and skills for figure and cover concepts.
- **Dependencies**: `bookkit-foundation`. Image services are optional and use the author's own keys from the environment.
- **External services**: only `book cover art` sends anything, and only the cover prompt.
- **Docs touched**: `[[decisions#Excalidraw is the figure source]]`, `[[decisions#Typst sets cover text over AI art]]`.
- **Binding constraints**: `[[constraints#AI-generated images are declared to KDP]]`, `[[constraints#Spine width follows page count]]`.

Requirements added:

- `[[openspec:figures#One source per figure]]`
- `[[openspec:figures#Polished look]]`
- `[[openspec:figures#Print version]]`
- `[[openspec:figures#Readable at page size]]`
- `[[openspec:figures#Mermaid and SVG as starting points]]`
- `[[openspec:figures#Figure notes]]`
- `[[openspec:covers#Cover concepts]]`
- `[[openspec:covers#Art from Gemini or ChatGPT]]`
- `[[openspec:covers#Text set by the tool]]`
- `[[openspec:covers#Formats]]`
- `[[openspec:covers#Compare]]`
- `[[openspec:covers#How the cover was made]]`
- `[[openspec:stage-gates#Figure condition]]`
- `[[openspec:stage-gates#Cover condition]]`
- `[[openspec:book-setup#Figure and cover choices]]`
