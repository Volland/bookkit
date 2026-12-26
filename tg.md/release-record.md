---
type: Decision
openspec: [release-record]
---
# Release record

What each shop sells, recorded per shop apart from the stage of the book.

## A record per release

`book release <shop>` checks and builds, then appends one line with shop, edition, files, stages and versions. Uploading stays with the author.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]
- motivated_by:: [[decisions#Gates ask only for what the shops need]]

[[src/release.ts#release]] writes `.book/releases.jsonl`. Status compares the text with the last record of each shop.

## Changes are read from the record

A release holds the fingerprint of every chapter, so the chapters that differ are listed without keeping old files.

[[src/publish/changes.ts#changes]] also builds the interior and says whether the wrap still fits.

## A new edition reopens only what changes

Only the named chapters return to draft and the book to concept. Releases stay, so the shops show the old edition until the next one.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]

[[src/publish/edition.ts#newEdition]] is for a published book; before that `book back` returns a chapter.
