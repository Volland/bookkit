---
type: Decision
openspec: [stage-gates]
---
# Stage gates

How chapters and the book move: separate conditions per gate, reviews tied to a version of the text, and a history that shows who decided.

## A gate is a list of conditions

Each gate is a list of separate conditions, named by the book type and the publisher and read from files and the graph. A later release adds one and never replaces the list.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]
- motivated_by:: [[decisions#Gates follow the role of a file]]

[[src/gates.ts#CONDITIONS]]. Book gates are in [[src/stages.ts#advanceBook]]. Which conditions a stage has is in [[book-flows#Definitions are plain objects]].

## Stage on the note, history in a file

The note holds the current stage, so queries see it. `.book/history.jsonl` holds every change with a fingerprint, and a stage without a matching line was edited by hand.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]

The fingerprint is a hash of the cleaned text with white space in prose normalized and white space in code kept. Each names the version of its rules, so an upgrade alone reopens nothing: [[src/history.ts#fingerprint]].

Rejected: state only in a hidden file, which the graph cannot query, and state only in the note, which anyone can edit unnoticed.

## Reviews by people are opened by the tool

A person cannot write a fingerprint, so `book review` opens the note. It counts once finished, so an empty new note is not a review without findings.

- motivated_by:: [[decisions#The author reviews only the technical side]]
- motivated_by:: [[decisions#Reviews belong to a version of the text]]

[[src/stages.ts#openReview]].

## One guard for the decisions of the author

Approving, forcing, finishing a review, confirming, correcting and publishing go through one question at a terminal, refused in stages the tool started.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

[[src/io.ts#requireAuthor]]. `--force` needs it even when nothing turns out to be unmet. It stops accidents and is not a security barrier.
