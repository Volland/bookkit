# Proposal

## Why

Rules of a publisher often belong to that publisher and may not ship with a public tool. Today a publisher is code of the tool, a style lives in one book, and the author's own instructions for roles end up in files that are committed with the book.

## What Changes

- Add packs: a folder or a private Git repository with a publisher, instructions for roles, styles, audiences and proposal forms, all as data.
- Add `book pack add|list|update|remove|check` for the computer and `book pack use|drop` for one book.
- Offer the publisher of an installed pack like one of the tool.
- Keep the files that hold a pack's text out of the book's Git repository.
- Move Manning out of the tool: its flow becomes the first pack. The changes `manning-manuscript` and `manning-rounds` add the general parts only.

Out of scope: conditions, formats or other code in a pack; a public list of packs; signatures; checks of chapter layout; hiding rules from the service that runs an agent.

## Capabilities

### New Capabilities

- `private-packs`: Installs rules that are not part of the tool and uses them in books.

### Modified Capabilities

None. A book without a pack behaves as before.

## Impact

- **Code**: new `src/packs/`; `src/cli.ts`, `src/config.ts`, `src/profiles.ts`, `src/proposal.ts`, `src/agents/roles.ts`, `src/setup/questions.ts`, `src/check.ts`, `src/book.ts`.
- **Data**: `packs/<name>/` in the config folder; `packs` in the book config; `pack` events in the history.
- **Dependencies**: none. Git is needed only for a pack from a Git address.
- **Docs touched**: `[[role-instructions]]`, `[[book-flows]]`, `[[roadmap]]`, `docs/packs.md`.
- **Binding decisions and constraints**: `[[constraints#Publisher guidance is not redistributed]]`, `[[decisions#Role instructions have layers]]`, `[[decisions#Book type and publisher are two choices]]`.

Requirements added:

- `[[openspec:private-packs#Pack is data]]`
- `[[openspec:private-packs#Install a pack]]`
- `[[openspec:private-packs#Publisher from a pack]]`
- `[[openspec:private-packs#Publisher that waits for the tool]]`
- `[[openspec:private-packs#Rules of a pack in a book]]`
- `[[openspec:private-packs#Pack missing on this computer]]`
- `[[openspec:private-packs#Pack text stays out of Git]]`
- `[[openspec:private-packs#Version of a pack]]`
