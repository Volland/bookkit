---
type: Decision
openspec: [kdp-package]
---
# KDP package

One command builds the planned editions, collects the upload folder and answers every field of the form.

## The folder comes from one version

Interior and EPUB are built by the command itself, and a wrap made for another page count stops it before anything is collected.

[[src/publish/kdp.ts#kdpPackage]].

## Limits are dated data

Page counts, margins, resolution, lengths and prices are checked against rules read from KDP's help pages, and each run shows their date.

Pictures are measured at the full text width, which is how the layout places them.

## AI answers come from the records

The text answer follows the origin of each chapter, and the image answer follows each figure and cover record. A missing record leaves the answer open.

- motivated_by:: [[constraints#AI-generated text is declared to KDP]]

[[src/disclosure.ts#aiText]]. Rejected: a fixed answer in the config, which would be wrong as soon as one chapter is drafted by an agent.

## A proof for each edition

The author confirms a printed proof or a preview at a terminal, and a change of the text, layout or cover voids it. A change of price does not.

[[src/publish/proof.ts#proofProblems]].
