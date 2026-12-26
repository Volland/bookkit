---
type: Decision
openspec: [code-listings]
---
# Code listings

Listings printed from real files, and proof that they run.

## Regions, not copies

A listing names a file in `code/` and optionally a region. `book sync` writes it into the chapter, and the check fails while they differ.

- motivated_by:: [[decisions#Books are written in Markua]]

[[src/listings.ts#readSnippet]] and [[src/listings.ts#syncListings]].

## Code runs only when asked

Only `book check --code` runs commands. A recorded result counts while the code, command and expected output are unchanged.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]

[[src/listings.ts#runListings]] records `.book/listings.json`. The alpha gate takes the listings a chapter prints and those whose note says `appears_in` it.
