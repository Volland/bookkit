## Why

A finished book still needs a book page, prices, metadata, upload files and a record of what was published. Today each book repeats this by hand, and titles or page counts can disagree between shops. This release prepares and checks all of it.

## What Changes

- Add `book leanpub`: book page, teasers, selling points, FAQ, sample, metadata, price plan and launch texts.
- Add `book kdp`: checked upload folder, limits and the answers to every field of the form.
- Add `book changes` and `book edition new` on top of the release record of the foundation.
- Add permissions to the production gate and a checked proof to the KDP release.

Out of scope: uploading, posting, sending mail and changing prices in any account.

## Capabilities

### New Capabilities

- `leanpub-kit`: Prepares everything a Leanpub book page needs, from the book itself.
- `kdp-package`: Collects checked upload files and answers for Kindle and paperback publishing.

### Modified Capabilities

- `release-record`: Adds the comparison with a release and new editions.
- `stage-gates`: Adds a permissions condition to the production gate and a proof condition to a KDP release, and lets gates follow the planned KDP editions.
- `book-setup`: Adds the questions for KDP editions, KDP Select and the price plan.

## Impact

- **Code**: new `src/publish` with templates in `template/leanpub` and `template/kdp`, and skills for book page texts.
- **Dependencies**: all three earlier changes.
- **Data**: price and shop rules in dated data files; releases in `.book/releases/`.
- **Docs touched**: `[[decisions#Personal first, publishable later]]`, `[[decisions#Two tracks with recorded overrides]]`.
- **Binding constraints**: `[[constraints#AI-generated images are declared to KDP]]`, `[[constraints#AI-generated text is declared to KDP]]`, `[[constraints#Kindle price depends on other prices]]`, `[[constraints#Spine width follows page count]]`.

Requirements added:

- `[[openspec:leanpub-kit#Book page texts]]`
- `[[openspec:leanpub-kit#Honest selling points]]`
- `[[openspec:leanpub-kit#Metadata]]`
- `[[openspec:leanpub-kit#Price plan]]`
- `[[openspec:leanpub-kit#Launch texts]]`
- `[[openspec:kdp-package#Upload folder]]`
- `[[openspec:kdp-package#KDP limits]]`
- `[[openspec:kdp-package#Upload sheet]]`
- `[[openspec:kdp-package#Exclusivity warning]]`
- `[[openspec:release-record#What changed since]]`
- `[[openspec:release-record#Second edition]]`
- `[[openspec:stage-gates#Permissions condition]]`
- `[[openspec:stage-gates#Proof condition]]`
- `[[openspec:stage-gates#Gates follow the editions]]`
- `[[openspec:book-setup#Shop choices]]`
