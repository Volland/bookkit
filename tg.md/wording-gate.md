---
type: Decision
openspec: [wording-gate]
---
# Wording gate

Habits that read as machine-written are counted by plain code, so the gate gives the same result every time.

## Measures are counts on prose

Code, markup and graph lines are left out, blockers fail at any count, and densities are per 1000 words against the limits of the style guides.

- motivated_by:: [[decisions#Style guides and audiences are configuration]]

[[src/checks/wording.ts#measure]] and [[src/checks/wording.ts#failures]].

## Same counting as the original script

The counting rules follow the author's earlier Python script, and the counts were equal on chapters of the private reference book.

- motivated_by:: [[decisions#TypeScript, with bookkit merged in]]

Differences: measure names, a limit for `this_openers`, ASCII word boundaries and a floor of 1000 words for densities. The banned words stay in a private style file, see [[constraints#Publisher guidance is not redistributed]].
