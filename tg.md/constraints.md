---
type: Constraint
---
# Constraints

Rules set by platforms, publishers and tools that the design has to respect.

## Spine width follows page count

The KDP paperback spine is computed from the final page count, so a layout change in a published book also breaks its cover.

- constrains:: [[decisions#Engine in the tool, version pinned per book]] {strength: must}
- constrains:: [[openspec:engine-versioning#Explicit upgrade]] {strength: must}

## AI-generated images are declared to KDP

KDP asks publishers to declare AI-generated content, cover art included, so the tool has to record how each cover was made.

- constrains:: [[decisions#Typst sets cover text over AI art]] {strength: must}
- constrains:: [[openspec:kdp-package#Upload sheet]] {strength: must}

## AI-generated text is declared to KDP

KDP counts text made by an AI tool as AI-generated even after substantial edits, and asks for it at publishing. AI editing of the author's own text needs no declaration.

- constrains:: [[decisions#Origin of text is recorded]] {strength: must, source: "https://kdp.amazon.com/en_US/help/topic/G200672390"}
- constrains:: [[openspec:agent-stages#Origin of text]] {strength: must}
- constrains:: [[openspec:agent-stages#Draft one section]] {strength: must}
- constrains:: [[openspec:kdp-package#Upload sheet]] {strength: must}

Read on 2026-12-26.

## Kindle price depends on other prices

For the 70 percent royalty the Kindle price must be at least 20 percent below the print price on Amazon, and Amazon may match a lower price in another shop.

- constrains:: [[openspec:leanpub-kit#Price plan]] {strength: must, source: "https://kdp.amazon.com/en_US/help/topic/G200634500"}

Read on 2026-12-26. The price band and rates change, so the tool keeps them in dated data files.

## Publisher guidance is not redistributed

Manning's author guides and AI-report prompt belong to the publisher. The tool ships only rules rewritten in our own words.

- constrains:: [[decisions#Personal first, publishable later]] {strength: must}
- constrains:: [[openspec:writing-profiles#Own words only]] {strength: must}
- constrains:: [[openspec:wording-gate#Measured habits]] {strength: must}
- constrains:: [[decisions#Role instructions have layers]] {strength: must, note: "a publisher layer in the tool holds only our own words"}
- constrains:: [[openspec:book-proposal#Proposal after a form]] {strength: must, note: "a publisher's form stays a private file"}
- constrains:: [[openspec:private-packs#Pack text stays out of Git]] {strength: must}

This includes the publisher's banned words in the author's earlier script, which stay in a private style file.

## KDP sets the interior of a paperback

Amazon fixes the trim sizes, the minimum gutter for each page count and the margins, and needs fonts embedded and an even page count.

- constrains:: [[openspec:book-build#Print interior for KDP]] {strength: must}

## Leanpub reads Markua and Book.txt

Leanpub builds from `manuscript/Book.txt` in its Markua dialect and would show lines it does not know as text.

- constrains:: [[openspec:book-build#Markua dialect]] {strength: must}
- constrains:: [[openspec:book-graph#Graph lines never reach readers]] {strength: must}

## Agents write nothing themselves

No agent run may change a file of the book. It gets copies of what its role reads, and the tool writes what it accepts.

- constrains:: [[decisions#A stage answers with data]] {strength: must}
- constrains:: [[openspec:agent-stages#Limited rights]] {strength: must}
- constrains:: [[openspec:book-plan#Propose a plan]] {strength: must}
- constrains:: [[openspec:book-plan#Chapters from the plan]] {strength: must}
- constrains:: [[openspec:book-proposal#Claims need a source]] {strength: must}
- constrains:: [[openspec:acquisitions-review#Report of the objections]] {strength: must}
- constrains:: [[openspec:author-interview#Result of an interview]] {strength: must}
- constrains:: [[decisions#Role instructions have layers]] {strength: must, note: "no layer can give a role the right to write"}

## Print has no color to rely on

A black and white paperback shows grays only, so nothing in a figure may be told apart by color alone.

- constrains:: [[openspec:figures#Print version]] {strength: must}
- constrains:: [[openspec:figures#Readable at page size]] {strength: must}

## A wrap fits one page count

The spine of a paperback cover follows the page count and the paper, so a wrap is right for one interior only.

- constrains:: [[openspec:covers#Formats]] {strength: must}
- constrains:: [[openspec:stage-gates#Cover condition]] {strength: must}

## Image keys stay outside the book

A book folder is shared with editors and may be published as a repository, so keys of image services are read from the environment only.

- constrains:: [[openspec:covers#Art from Gemini or ChatGPT]] {strength: must}
- constrains:: [[openspec:book-setup#Figure and cover choices]] {strength: must}

## KDP Select asks for digital exclusivity

A Kindle book in KDP Select may not be sold or given away as an ebook anywhere else, so it excludes Leanpub.

- constrains:: [[openspec:kdp-package#Exclusivity warning]] {strength: must}
- constrains:: [[openspec:book-setup#Shop choices]] {strength: must}

## Borrowed work needs leave

Text, figures and code taken from a source may be printed only with permission or where none is needed.

- constrains:: [[openspec:stage-gates#Permissions condition]] {strength: must}
