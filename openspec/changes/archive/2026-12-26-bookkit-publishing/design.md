## Context

See proposal.md for the motivation. The `l4a` book has complete `leanpub/` and `kdp/` folders written by hand. Their file list is the model for the kit. Shop rules and royalty rates change, so no rule may live in code without its date and source.

External rules: **AI-generated images are declared to KDP** and **AI-generated text is declared to KDP** bind `[[openspec:kdp-package#Upload sheet]]`. **Kindle price depends on other prices** binds `[[openspec:leanpub-kit#Price plan]]`. **KDP Select asks for digital exclusivity** binds `[[openspec:kdp-package#Exclusivity warning]]` and becomes a new `Constraint` section.

## Goals / Non-Goals

**Goals:** one source for every fact that appears in several shops; selling texts that the book keeps true.

**Non-Goals:** automatic uploads. The shops' accounts stay with the author.

## Decisions

### Facts from data, texts from skills

Title, progress, chapters, page count and prices are filled in by code. Skills write only the persuasive texts, and each selling point carries a reference to a chapter, example or claim that the check resolves in the graph.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

Rejected: one large prompt for the whole page, which mixes facts with invention.

### Proposals beside edited files

Each generated file has a stored fingerprint. When the author changed the file, a new version is saved as `<name>.proposal.md` and never replaces it.

### Dated shop rules

KDP limits, Leanpub fields and royalty rates live in data files with source address and date. Checks print the date and warn after a year. They are read again from the shops' help pages when this change is implemented.

### AI answers come from the records

The sheet reads `origin` of the chapters, `origin` of the figures and the cover record. It answers text and images separately and leaves an answer open when a record is missing.

- motivated_by: `[[constraints#AI-generated text is declared to KDP]]`

Rejected: a fixed answer in the config, which would be wrong as soon as one chapter is drafted by an agent.

### A release is a git tag and a record

The foundation's `book release` writes the record and suggests a tag; this change adds the comparison and editions. It does not create the tag, push or upload.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

## Risks / Trade-offs

- [Shop rules change without notice] → dates in every check, and rules in data files that a small update can replace.
- [Texts oversell] → the check refuses selling points without a reference, and the author approves the page.

## Decided while building

- A proof is tied to the text, figures, layout and cover, not to the whole config, so a change of price does not void it.
- `book kdp` puts only the covers of the planned editions into the image answer.
- A missing origin of a chapter or figure leaves the answer open unless another record already says yes.

## Open Questions

- Whether the Leanpub copy goes to a branch that Leanpub reads or is uploaded as a file. The folder is the same in both cases; test it with the pilot book.
