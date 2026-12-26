# feedback-memory Specification

## Purpose

Turns repeated review findings into lessons and style rules, so each chapter starts better than the last.

## Requirements

### Requirement: Lessons

When accepted findings about the same rule repeat across chapters, the tool SHALL propose a lesson that names its rule and the reviews it came from. The author SHALL decide with `book lesson adopt <lesson>` or `book lesson discard <lesson>`. Findings that share only a broad kind, such as clarity, SHALL NOT be grouped.

#### Scenario: Same problem twice

- **WHEN** two chapters have accepted findings that name the rule "define a term at first use"
- **THEN** a lesson linked to both reviews is proposed

#### Scenario: Same kind, different problems

- **WHEN** two chapters have accepted clarity findings about different rules
- **THEN** no lesson is proposed

### Requirement: Lessons reach the next chapter

Adopted lessons that apply to the book, chapter or audience SHALL be part of the input of every writing and reviewing stage.

#### Scenario: Next draft

- **WHEN** a lesson was adopted after chapter 2
- **THEN** the drafting stage for chapter 3 receives its rule

### Requirement: Rejections teach too

After three rejected findings about the same rule, the tool SHALL suggest a style rule that allows the pattern, and SHALL NOT change a style file by itself.

#### Scenario: Third rejection

- **WHEN** the author rejects a third finding about sentence fragments
- **THEN** a rule allowing them is suggested
