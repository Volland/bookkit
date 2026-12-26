---
type: Decision
openspec: [writing-profiles]
---
# Writing profiles

Style guides, audiences and the author profile: how the tool learns how this author writes without carrying any of it in the package.

## Rules and limits in one file

A style guide holds prose rules for writers and a `limits` map for checks. Later styles override earlier ones, and an unknown limit is warned about.

- motivated_by:: [[decisions#Style guides and audiences are configuration]]

Implemented in [[src/profiles.ts#mergeStyles]]; `book style` prints where each value came from.

## Exactly one primary audience

A book names its audiences and one of them is primary. Chapters are reviewed as that reader, so none or two is an error.

- motivated_by:: [[decisions#Style guides and audiences are configuration]]

The main reader of the setup becomes the primary one, and the others secondary: [[src/profiles.ts#markMainReader]]. The sample `newcomers` is marked secondary, so a book that chose it had none.

The sample audiences are [[src/profiles.ts#loadAudiences]] input like any other; `book check` warns while the sample is still in use.

## The profile lives outside the book

Name, bio and links are stored in the config folder of the user and shared by their books, so the package holds no personal data.

- motivated_by:: [[decisions#Personal first, publishable later]]
