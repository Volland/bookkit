## MODIFIED Requirements

### Requirement: Send a chapter out

`book send <chapter>... --to <person> --as <role>` SHALL write one PDF or Word file per chapter for a person to mark, with a review of the book type or its publisher as the role, and SHALL record the person, role, date, format and exact text of each. The file SHALL hold the text as readers see it, without graph lines or author notes. The publisher SHALL decide how the file is made. The tool SHALL NOT send the file to anyone and SHALL say where it is.

#### Scenario: Word file for an editor

- **WHEN** `book send ch03 --to "Ann" --as editorial --format docx` runs
- **THEN** a Word file of chapter 3 exists, holds no graph line, and the record names Ann and the text she got

#### Scenario: Format from the setup

- **WHEN** no format is given and the setup names Word
- **THEN** a Word file is written
