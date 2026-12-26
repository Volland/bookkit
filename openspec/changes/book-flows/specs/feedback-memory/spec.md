## ADDED Requirements

### Requirement: Lesson becomes an instruction

`book lesson teach <lesson> --role <role>` SHALL add the rule of an adopted lesson to `prompts/<role>.md` of the book, after showing the exact text and a confirmation by the author at an interactive terminal. It SHALL write the role file again and record lesson and role in the history. A lesson that is not adopted, or that applies only to one chapter or audience, SHALL be refused with the reason. When a lesson is adopted, the tool SHALL name this command.

#### Scenario: Editor repeats a note

- **WHEN** an editor's notes on two chapters led to the adopted lesson "lead with the practical example" and the author teaches it to the development editor
- **THEN** `prompts/development.md` holds the rule, and the next development review receives it once

#### Scenario: Lesson only proposed

- **WHEN** `book lesson teach` names a lesson that is still proposed
- **THEN** it is refused and names `book lesson adopt`

#### Scenario: Lesson of one chapter

- **WHEN** `book lesson teach` names an adopted lesson that applies only to chapter 3
- **THEN** it is refused and says that the lesson reaches the reviews of chapter 3 already

#### Scenario: Script teaches

- **WHEN** the command runs without an interactive terminal
- **THEN** it exits 3, names the command and changes no file

### Requirement: Taught lesson is given once

While `prompts/<role>.md` holds the rule of a lesson taught to that role, the role SHALL NOT receive it a second time as a lesson; every other role SHALL still receive it. A taught lesson SHALL keep its links to the reviews it came from. Discarding it SHALL name each file that still holds its rule.

#### Scenario: Rule removed from the file

- **WHEN** the author deletes a taught rule from `prompts/development.md` and the lesson is still adopted
- **THEN** the next development review receives it as a lesson again

#### Scenario: Taught lesson discarded

- **WHEN** the author discards a lesson that was taught to the development editor
- **THEN** the command names `prompts/development.md` and does not change it
