# book-flows Specification

## MODIFIED Requirements

### Requirement: What a book type decides

A book type SHALL name the chapter stages between draft and final, the stage that stands for each milestone, its reviews, the conditions of each chapter gate, the reviews that are only suggested, which review an outside editor does, and the default reader and style. Every command that shows, asks for or checks a stage or a review SHALL take it from the type and the publisher.

#### Scenario: Technical book

- **WHEN** a technical book is created
- **THEN** its chapters go through idea, outline, draft, alpha, beta, editorial and final, with technical, beta and editorial as main reviews and development, clarity, copy, wording, continuity and facts as extra ones

### Requirement: Main and extra reviews

A book type SHALL divide its reviews into main and extra ones. The workflow SHALL give each main review to a person or an agent. The type SHALL say whether the author may write it and which agent reviews stand in for it. An extra review SHALL run only when somebody asks for it, when a gate needs it or as a suggestion.

#### Scenario: Review the type does not have

- **WHEN** `book review ch01 --as closing --by "Ann"` runs in a technical book
- **THEN** it is refused and names the main and extra reviews of a technical book
