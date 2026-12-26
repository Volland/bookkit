## ADDED Requirements

### Requirement: Figure and cover choices

The setup SHALL have the group `palette`, the figure palette with the author profile as default, due with the first figure, and the group `cover`, due when the book is complete. The source of the cover SHALL be art from Gemini, art from ChatGPT, prompts to paste, or a finished file. It SHALL say whether the key of the chosen service is set, SHALL never ask for the key itself, and SHALL default to prompts to paste.

#### Scenario: Cover question comes late

- **WHEN** a book reaches complete and the cover group is unanswered
- **THEN** `book status` names `book setup cover`, and before that stage it did not

#### Scenario: Service without a key

- **WHEN** the author chooses Gemini and no key is in the environment
- **THEN** the wizard names the variable to set, and until then `book cover art` writes prompts to paste
