---
type: Decision
openspec: [figures]
---
# Figures

Each figure has one Excalidraw source, and the tool generates every file readers see from it.

## The tool draws the source itself

The tool reads the element list and writes SVG with straight lines, the book's palette and fonts. An element it cannot draw stops with its name instead of being left out.

- motivated_by:: [[decisions#Excalidraw is the figure source]]

[[src/diagrams/excalidraw.ts#readScene]] and [[src/diagrams/svg.ts#toSvg]]. Positions snap to a grid and roughness is ignored. Rejected: Excalidraw's own export, which keeps the hand-drawn look and needs a browser.

## Generated files are recorded

A manifest holds the hash of each source and output, so an edited or outdated file is found without drawing again.

[[src/diagrams/figures.ts#staleness]]. The build takes the print SVG for a black and white interior and the screen SVG elsewhere, whatever image the chapter names.

## One reading of images

The Leanpub copy, the resolution check and the figure checks find images with one function, which allows brackets in a caption and skips code.

[[src/markdown.ts#images]]. Fingerprints of the rules `v2` keep the old reading, [[src/diagrams/figures.ts#figuresOfTextV2]]. Only a text the two readings disagree on gets the rules `v3`, so no finished chapter is reopened by the change, see [[stage-gates#Stage on the note, history in a file]].

## Checks measure the printed page

Text is measured with the font files the book embeds, and sizes are those at the width of the text block, so the check and the output agree.

[[src/diagrams/checks.ts#checkScene]] reports text under 7 pt, a label larger than its box, overlapping labels, missing characters and meaning carried by color alone.

## Gray by role

Every color is mapped to a role, and every role has a gray. Two things that differ only in color fail the check.

The design first gave line roles their own dash pattern. The tool asks the author for a dash instead, because a pattern added on its own would change what a dashed line means in the drawing.

## Import is a starting point

Mermaid flowcharts and sequence diagrams and simple SVG are converted once into a source, with a plain layout that the author then moves by hand.

[[src/diagrams/mermaid.ts#fromMermaid]] and [[src/diagrams/importsvg.ts#fromSvg]] name what they left out. Later changes to the original change nothing.

## An agent proposes boxes and arrows

The figure role answers with shapes and links as data, and the tool writes the source and records the figure as AI-generated.

- motivated_by:: [[decisions#A stage answers with data]]

[[src/diagrams/draw.ts#drawFigure]].
