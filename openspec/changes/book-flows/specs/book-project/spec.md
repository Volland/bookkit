## MODIFIED Requirements

### Requirement: Book config

`book.config.yaml` SHALL hold the book type, publisher, title, subtitle, author profile, language, layout and publication data, styles in order, audiences, workflow, reviewers, shops, early access, gate limits and the Typst and Pandoc versions. Every setup question of the installed version SHALL have a key with a default. The tool version SHALL be kept in `package.json` only.

#### Scenario: Defaults

- **WHEN** the config holds only a title and an author
- **THEN** the book is technical and self-published and uses English, a 6 by 9 inch page, a black and white interior on white paper, the `manual` workflow, both shops with early access and the default gate limits

## ADDED Requirements

### Requirement: Review keys in the config

The keys under `workflow.reviews` SHALL be the main reviews of the book type and the reviews its publisher adds. `reviewers` SHALL have the same keys and the file format for the outside editor. Another key SHALL be a config error that lists the valid ones.

#### Scenario: Review of another type

- **WHEN** the config of a technical book sets `workflow.reviews.facts`
- **THEN** `book check` fails, names the line and lists the main reviews of a technical book
