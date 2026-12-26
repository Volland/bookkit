## MODIFIED Requirements

### Requirement: Optional reviews

In a workflow with agents `book next` SHALL also list the reviews the book type suggests, marked as optional. In a technical book these are a development review before beta and a continuity review of the book once every chapter is final. No gate SHALL wait for a suggested review, unless the type or the publisher makes it a condition; it SHALL then be listed as needed, and once only.

#### Scenario: Continuity suggested

- **WHEN** every chapter of a self-published book is final and no continuity review of the book exists
- **THEN** the review is listed as optional and `book advance --book` to complete does not need it

#### Scenario: Suggested review becomes needed

- **WHEN** a publisher makes the development review a condition of the milestone readable and a chapter has none
- **THEN** `book next` lists it once, as needed, and not as optional
