## Context

See proposal.md for the motivation. The reference book checks SVG files for palette, font size and line width and derives gray versions. The author's `svg2excalidraw.py` turns SVG into Excalidraw files. Both are ported. No key for an image service was found on the author's computer, so pasting a prompt is a normal path, not an exception.

External rules: **AI-generated images are declared to KDP** binds `[[openspec:covers#How the cover was made]]`. **Spine width follows page count** binds `[[openspec:covers#Formats]]` and `[[openspec:stage-gates#Cover condition]]`.

## Goals / Non-Goals

**Goals:** figures that look like one hand made them; a cover that always fits the current interior.

**Non-Goals:** a drawing program, automatic layout of hand-made drawings, and photo editing.

## Decisions

### Own renderer for Excalidraw files

The tool reads the element list of the file and writes SVG itself: rectangles, ellipses, diamonds, lines, arrows, text and frames. It ignores roughness, snaps to a grid and maps colors and fonts to the book's roles. An element it does not know stops the build with its name.

- motivated_by: `[[decisions#Excalidraw is the figure source]]`

Rejected: Excalidraw's own export, which keeps the hand-drawn look and needs a browser.

### Real font measures

Text is measured with the font files the book embeds. The same measures give the size of labels and the overflow check, so the check and the output agree.

### Gray by role

Each palette role has a print partner, a gray. Lines that differ only in color fail the check, which asks for a second difference such as a dash; fills fail when their grays look alike. The tool adds no dash pattern of its own, because it would change what a dashed line means in the drawing.

### Covers as layers

Art is an image without text. Typst places title, author, spine and back text over it, with sizes from KDP's formula. The designed cover replaces the placeholder of the foundation. A cover file stores the page count and paper it was made for, and the production gate compares it with the latest interior.

- motivated_by: `[[decisions#Typst sets cover text over AI art]]`

Rejected: asking the image service to draw the title, which gives misspelled words that cannot be edited.

### One small adapter per image service

An adapter takes a prompt and a size and returns image files. The prompt folder is the third adapter: it writes the prompt and waits for files. Model names are settings, because they change often.

## Risks / Trade-offs

- [Excalidraw changes its format] → the version is read, tested versions are listed and unknown elements are never skipped silently.
- [Mermaid layouts convert poorly] → import supports flowcharts and sequence diagrams first and names what it left out.
- [Art resembles existing covers] → prompts never name living artists or other books, and the author chooses by eye.
