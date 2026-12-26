---
type: Decision
openspec: [external-review]
---
# External review

An outside editor marks a Word or PDF file, and the marks become findings in the same triage as those of agents.

## Send and receive by file

`book send` writes the file and records the text that was sent; the author mails it. `book receive` reads it back and keeps every mark, placed or not.

- motivated_by:: [[decisions#Eddie Doc reads marked files]]

[[src/external/exchange.ts#send]] and [[src/external/exchange.ts#receive]].

## Eddie Doc stays behind one adapter

Only the adapter calls the `eddie` program, on a copy of the sent text with anchors off, and it never sees the manuscript.

- motivated_by:: [[decisions#Eddie Doc reads marked files]]

[[src/external/eddie.ts#readMarks]]. Tried with Eddie Doc 1.5.0 on Word files made by Pandoc. Files from Word, from Google Docs and marked PDFs of full chapters are not tried yet.
