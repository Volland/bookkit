---
type: Decision
openspec: [engine-versioning]
---
# Engine versions

The layout of a published book stays fixed while the tool moves on.

## Pinned in the book

The `package.json` of the book pins the tool and its config pins Typst and Pandoc. Another tool version writes nothing; other layout programs warn, and stop once released.

- motivated_by:: [[constraints#Spine width follows page count]] {weight: primary}
- motivated_by:: [[decisions#Engine in the tool, version pinned per book]]

[[src/engine.ts#checkPinned]] and [[src/build/programs.ts#checkVersions]].

## Upgrade shows the page count first

`book upgrade` builds a copy before and after and shows both page counts, because the cover depends on them.

- motivated_by:: [[constraints#Spine width follows page count]]

[[src/engine.ts#upgrade]]; `overrides/` replaces single files and [[src/engine.ts#eject]] copies the whole engine.
