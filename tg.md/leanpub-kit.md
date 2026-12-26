---
type: Decision
openspec: [leanpub-kit]
---
# Leanpub kit

Everything a Leanpub book page needs comes from the book, with facts and persuasion kept apart.

## Facts by code, texts by an agent

Title, progress, chapters, metadata and prices are filled in by code. Only the selling texts come from an agent stage, which returns data.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]
- motivated_by:: [[decisions#A stage answers with data]]

[[src/publish/leanpub.ts#leanpubKit]]. Without an agent the texts are left as TODO and the check fails. Rejected: one large prompt for the whole page, which mixes facts with invention.

## Edited files are never replaced

The tool keeps the hash of what it wrote. A file the author changed stays, and the new version is saved beside it as a proposal.

[[src/publish/files.ts#putGenerated]].

## Selling points name their proof

Each selling point links the chapter, claim or example that backs it, and reader numbers, awards and quotes fail the check.

The check proves that a link leads to written text, not that the text says what the point says; the author reads that.

## Prices are checked against dated rules

Royalty rates, price bands and printing costs are data with their source and date, and the plan warns once they are a year old.

[[src/publish/prices.ts#pricePlan]] and [[src/publish/rules.ts#shopRules]].
