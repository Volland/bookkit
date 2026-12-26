# wording-gate Specification

## Purpose

Keeps prose from reading as machine-written by measuring habits and asking for human substance.

## Requirements

### Requirement: Measured habits

`book wording <chapter>` SHALL count chat leftovers, doubled sentences, banned words, em dashes, contrast formulas, balanced aphorisms, stock phrases, filler links, questions answered at once, runs of questions, repeated openers, mirrored sentence pairs, one-sentence paragraphs and habitual triplets in prose only. It SHALL leave out markup, front matter and code, and SHALL compare each with the limits of the book's styles.

#### Scenario: Code is not prose

- **WHEN** an em dash appears in a listing
- **THEN** it is not counted

#### Scenario: Over the limit

- **WHEN** a chapter has twice the allowed em dashes
- **THEN** the check fails and lists every place

### Requirement: Habits to read

Signposts, recaps and verdict lines SHALL be listed with their places for the author to read, and SHALL NOT fail the check.

#### Scenario: Recap listed

- **WHEN** a chapter contains "as we saw" and has no other hit
- **THEN** the place is listed and the check passes

### Requirement: Blockers and densities

One chat leftover, doubled sentence or banned word SHALL fail the check. Banned words SHALL come from the book's style files only, and a style shipped with the tool SHALL NOT contain a publisher's word list. Other habits SHALL fail only above their limit per 1,000 words, and rhythm statistics SHALL only inform.

#### Scenario: Chat leftover

- **WHEN** a chapter contains "I hope this helps"
- **THEN** the check fails whatever the other values are

#### Scenario: Private word list

- **WHEN** the author's own style file bans "leverage" and a chapter uses it
- **THEN** the check fails and names that style file

### Requirement: Calibrated to the author

The author SHALL be able to set limits from a chapter they consider their own voice.

#### Scenario: Own baseline

- **WHEN** `book wording ch01 --baseline` runs
- **THEN** a style file with the measured limits is proposed and not applied

### Requirement: Same counting rules as the original script

The measures ported from the earlier script SHALL give its counts on plain paragraphs without markup, except for differences listed in the documentation. The script reads AsciiDoc and the tool reads Markua, so files with markup SHALL NOT be compared.

#### Scenario: Plain paragraphs

- **WHEN** the plain paragraphs of the reference chapters are measured by both with the same limits and word lists
- **THEN** the counts agree

### Requirement: Fix with substance

The wording editor SHALL propose plain sentences, cuts or a question to the author, and SHALL NOT add errors, slang or invented experiences to look human.

#### Scenario: Empty closing line

- **WHEN** a paragraph ends with a restating epigram
- **THEN** the proposal is to cut it
