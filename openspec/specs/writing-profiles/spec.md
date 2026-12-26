# writing-profiles Specification

## Purpose

Describes how a book sounds, who it is for and who writes it as files that people, agents and checks all read.

## Requirements

### Requirement: Style guides

A style guide SHALL be a Markdown file in `styles/` with prose rules for writers and a block of measurable limits for checks. A book SHALL be able to use several, and a later one SHALL override the same limit of an earlier one.

#### Scenario: Later style wins

- **WHEN** style A allows 8 em dashes per 1,000 words, style B allows 4 and the book lists A then B
- **THEN** the limit in force is 4

#### Scenario: Unknown limit

- **WHEN** a style sets a limit no check knows
- **THEN** `book check` warns and names the style and the limit

### Requirement: Audiences

An audience SHALL be a typed note in `audiences/` with what the reader knows, does and wants. Every book SHALL name exactly one primary audience and MAY name secondary ones.

#### Scenario: No primary audience

- **WHEN** a book selects only secondary audiences
- **THEN** `book check` fails

#### Scenario: Known ideas

- **WHEN** an audience already knows an idea that a chapter relies on
- **THEN** no chapter is asked to introduce that idea

### Requirement: Author profile

The author's name, bio, links, voice notes, palette and pricing habits SHALL live in a profile outside the tool and outside any book, in the author's configuration folder `~/.config/bookkit/profiles/`, usable by several books. A book SHALL name its profile, and a missing one SHALL be reported with the folder that was searched. The tool SHALL ship without any author's personal data.

#### Scenario: Shared profile

- **WHEN** two books name the same profile and its bio changes
- **THEN** both books use the new bio on their next build

#### Scenario: Clean package

- **WHEN** the published package is searched for the author's name and email
- **THEN** neither is found outside license and package metadata

### Requirement: Show what applies

`book style` SHALL print the rules and limits in force for the book and the file each one comes from.

#### Scenario: Origin of a limit

- **WHEN** two styles are selected and `book style` runs
- **THEN** each limit is shown once with the style that set it

### Requirement: Own words only

Style guides shipped with the tool SHALL contain rules written for it, and SHALL NOT contain text copied from a publisher's guidance.

#### Scenario: No publisher text

- **WHEN** the shipped styles are compared with the publisher files used as background
- **THEN** no sentence is shared
