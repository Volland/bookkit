# kdp-package Specification

## Purpose

Collects checked upload files and answers for Kindle and paperback publishing.

## Requirements

### Requirement: Upload folder

`book kdp` SHALL collect the files of the planned editions, interior PDF and cover wrap for the paperback, EPUB and Kindle cover for Kindle, and a metadata sheet in one folder, all from the same version of the text, and SHALL refuse to mix versions.

#### Scenario: Old cover

- **WHEN** the interior is newer than the wrap and has another page count
- **THEN** the command stops and says what to rebuild

### Requirement: KDP limits

Page count, margins, bleed, image resolution, file size, description length, number of keywords and price range SHALL be checked against KDP's published rules, and the check SHALL show the date of the rules used.

#### Scenario: Low resolution

- **WHEN** an image prints below 300 dpi
- **THEN** the check names the figure and its resolution

### Requirement: Upload sheet

A sheet SHALL list every field of the KDP form in its order with the answer to enter, including the AI content questions. The answer for text SHALL follow the recorded origin of each chapter, and the answer for images SHALL follow the record of each figure and the cover. One AI-generated chapter SHALL make the answer for text yes, however much it was edited. AI-assisted editing alone SHALL NOT.

#### Scenario: AI questions

- **WHEN** the author wrote every chapter, used AI only for editing and used a generated cover
- **THEN** the sheet answers no for text and yes for images

#### Scenario: One drafted chapter

- **WHEN** one chapter is recorded as AI-generated and was edited afterwards
- **THEN** the sheet answers yes for text and names the chapter

#### Scenario: Origin unknown

- **WHEN** a chapter or a figure has no recorded origin
- **THEN** the sheet gives no answer for that part and names what is missing

### Requirement: Exclusivity warning

The kit check SHALL fail when the plan includes KDP Select while the book is sold on Leanpub, because KDP Select asks for digital exclusivity.

#### Scenario: Select and Leanpub

- **WHEN** both are chosen
- **THEN** the check fails until one is changed
