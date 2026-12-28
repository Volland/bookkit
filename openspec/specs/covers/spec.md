# covers Specification

## Purpose

Creates and checks the covers of a book for print, Kindle and Leanpub.

## Requirements

### Requirement: Cover concepts

`book cover concepts` SHALL propose three to five concepts from the book's promise, audience and series, each with an idea, composition, palette and an art prompt that asks for no text in the image.

#### Scenario: Concepts for a book

- **WHEN** the command runs on a book with a promise and an audience
- **THEN** at least three distinct concepts with prompts are written

#### Scenario: No promise yet

- **WHEN** the config holds no promise of the book
- **THEN** the command writes nothing and names `book setup` to add it

### Requirement: Art from Gemini or ChatGPT

`book cover art <concept>` SHALL create images with the chosen service. Without a key it SHALL write the prompt to paste and accept saved images. Only the cover prompt SHALL be sent, and keys SHALL NOT be stored in the book.

#### Scenario: No key

- **WHEN** no key is configured
- **THEN** the prompt and the folder for the images are shown and nothing is sent

#### Scenario: Key stays private

- **WHEN** art was created with a key
- **THEN** no book file contains the key

### Requirement: Text set by the tool

Title, subtitle, author, spine and back text SHALL be set as real text over the art, with checks for contrast, safe margins and the bar code area. A finished cover SHALL be importable instead.

#### Scenario: Low contrast

- **WHEN** the title cannot be read on the art
- **THEN** the check fails with the measured contrast

### Requirement: Formats

The tool SHALL make the KDP full wrap, the Kindle cover and the Leanpub cover from one concept, each when a chosen shop needs it. The spine width SHALL follow the page count of the latest print build and the paper in the config, and a wrap made for another page count SHALL be reported. The build, the checks, the proof and the upload folder SHALL use the same cover: the one on record, or the one the config names while there is none.

#### Scenario: Page count changed

- **WHEN** the book grows after the wrap was made
- **THEN** the cover check reports the wrap and names both page counts

#### Scenario: Thin book

- **WHEN** the page count is too low for spine text by KDP rules
- **THEN** the spine has no text

#### Scenario: Cover on record and in the config

- **WHEN** a Kindle cover was built or imported and `layout.cover` names another file
- **THEN** the EPUB has the cover on record, and the build says that the file in the config is not used

### Requirement: Compare

A comparison sheet SHALL show all candidates at full size and at shop thumbnail size, in color and gray.

#### Scenario: Choose a cover

- **WHEN** three candidates exist
- **THEN** one sheet shows all three in both sizes

### Requirement: How the cover was made

The tool SHALL record service, model, prompt and date of AI art, and SHALL include it in the KDP disclosure answers.

#### Scenario: Disclosure

- **WHEN** a cover uses generated art
- **THEN** the KDP kit says that AI-generated images are used
