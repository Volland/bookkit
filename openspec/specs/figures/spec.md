# figures Specification

## Purpose

Makes clear, consistent figures from one editable source each.

## Requirements

### Requirement: One source per figure

Each figure SHALL have one Excalidraw file as its source. SVG, print SVG and PNG SHALL be generated from it, and a generated file that was edited or is older than its source SHALL be reported. A chapter SHALL be found to embed a figure also when the caption has brackets, and an image in a code example SHALL NOT count.

#### Scenario: Edited output

- **WHEN** someone edits a generated SVG
- **THEN** `book figures --check` fails and names the source to edit

#### Scenario: Changed source

- **WHEN** an Excalidraw file changes and `book figures` runs
- **THEN** all its outputs are renewed

#### Scenario: Caption with brackets

- **WHEN** a chapter embeds a figure with a caption that has brackets, and shows the syntax of another in a listing
- **THEN** the first figure is checked and copied for Leanpub, and the second is not

### Requirement: Polished look

Generated figures SHALL have straight, even lines, the book's palette, fonts, text sizes and line widths, whatever the drawing's hand-drawn settings are. A color outside the palette SHALL be mapped to the nearest role or reported.

#### Scenario: Hand-drawn source

- **WHEN** a source uses rough lines and a handwriting font
- **THEN** the SVG has clean lines and the book font

### Requirement: Print version

The print version SHALL use black and grays only and SHALL keep every distinction the color version makes.

#### Scenario: Meaning only in color

- **WHEN** two arrows differ only in color
- **THEN** the check fails and asks for a second difference such as a dashed line

### Requirement: Readable at page size

A figure SHALL be checked at its printed width for text below the minimum size, text that leaves its box, overlapping labels and missing characters.

#### Scenario: Text overflows

- **WHEN** a label is wider than its box
- **THEN** the check names the figure and the label

### Requirement: Mermaid and SVG as starting points

`book figure import` SHALL convert a Mermaid or SVG file to an Excalidraw source once. Later changes to the original SHALL NOT change the figure.

#### Scenario: Flowchart imported

- **WHEN** a Mermaid flowchart is imported
- **THEN** an editable source with the same boxes, labels and arrows exists

### Requirement: Figure notes

Each figure SHALL have a typed note with chapter, source, output, alternative text and whether an AI model drew it, and a figure no chapter uses SHALL be reported.

#### Scenario: Unused figure

- **WHEN** a figure note names a chapter that does not embed it
- **THEN** the check warns

#### Scenario: Drawn by an agent

- **WHEN** an agent stage drew a figure
- **THEN** its note records that it is AI-generated
