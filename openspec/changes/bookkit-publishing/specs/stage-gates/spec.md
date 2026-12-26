## ADDED Requirements

### Requirement: Permissions condition

Borrowed text, figures and code SHALL carry a permission state on the link to their source: not needed, requested, granted or refused. The production gate SHALL fail unless every borrowed item is granted or needs no permission.

#### Scenario: Permission outstanding

- **WHEN** a chapter reprints a figure whose permission is requested
- **THEN** the production gate fails and names the figure and its source

### Requirement: Proof condition

A KDP release SHALL need the author's confirmation that a proof of the current files was checked, for each planned edition: `book confirm --proof paperback` for a printed proof and `book confirm --proof kindle` for a preview. It SHALL need a person at an interactive terminal.

#### Scenario: Files changed after the proof

- **WHEN** the interior was rebuilt with other text after the proof was confirmed
- **THEN** `book release kdp` is refused until a new proof is confirmed

#### Scenario: Kindle only

- **WHEN** only the Kindle edition is planned and its preview is confirmed
- **THEN** `book release kdp` needs no printed proof

### Requirement: Gates follow the editions

The formats a gate asks for SHALL follow the planned KDP editions: print files and a wrap for the paperback, an EPUB and a Kindle cover for Kindle.

#### Scenario: Paperback only

- **WHEN** only the paperback is planned
- **THEN** the production gate asks for no EPUB and no Kindle cover
