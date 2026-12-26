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
