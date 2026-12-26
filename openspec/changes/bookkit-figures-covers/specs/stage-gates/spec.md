## ADDED Requirements

### Requirement: Figure condition

The gate to final SHALL also need passing figure checks for every figure the chapter embeds, and a changed figure SHALL count as a change of the chapter's published text.

#### Scenario: Broken figure

- **WHEN** a chapter embeds a figure with a label wider than its box
- **THEN** `book advance` to final fails and names the figure

#### Scenario: Figure changed after final

- **WHEN** the source of a figure in a final chapter changes
- **THEN** the chapter no longer counts as final

### Requirement: Cover condition

The production gate SHALL also need the cover of each format the chosen shops need, passing the cover checks. When a KDP paperback is among them, its wrap SHALL have been made for the page count and paper of the latest print build.

#### Scenario: Wrap for another page count

- **WHEN** a book for KDP grew from 348 to 352 pages after the wrap was made
- **THEN** the production gate fails and names both page counts

#### Scenario: No paperback, no wrap

- **WHEN** a book is made for Leanpub only and its Leanpub cover passes the checks
- **THEN** the condition is met without a wrap
