---
type: Decision
openspec: [book-flows]
---
# Book flows

How a kind of book is made and how a publisher takes it: two definitions that stages, gates, reviews, commands and questions are read from.

## Definitions are plain objects

A book type and a publisher are typed objects in the tool. They name registered conditions with parameters and hold no code.

- motivated_by:: [[decisions#Book type and publisher are two choices]]
- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]]

[[src/flows/types.ts#technical]] and [[src/flows/publishers.ts#self]] are the two that ship and describe the tool as it was in 0.2.0; [[src/flows/index.ts#flowOf]] returns the pair of a book. `book flow` prints it with the workflow applied.

Rejected: operators such as "a person's review or clarity and copy". Such a rule would open the gate of a `manual` book after two agent reviews, because it does not know the workflow.

## A condition names the next step

A condition returns the reason, who acts and the command, so `book next` needs no list of its own. One that waits for chapters gives no command, since their steps are listed.

- motivated_by:: [[decisions#Outside runners sit on top of the tool]]

[[src/gates.ts#CONDITIONS]] holds those of a chapter; those of the book are in [[src/stages.ts]]. Conditions that build files are left to `book advance --book`, because `book next` changes nothing.

## Every review registers itself

A review has one entry with its reviewer, inputs, kinds of findings, scope and the stage the graph stores. A review the ontology does not know keeps its name in `role`.

- motivated_by:: [[decisions#The graph and its ontology come from Typed Graph]]

[[src/review/register.ts#REVIEWS]].

## Formats and files for editors are adapters

Reading a chapter and making a file for an outside reader each sit behind an interface, chosen by the publisher. Markua and Pandoc are the only ones.

- motivated_by:: [[decisions#Reviews belong to a version of the text]]

[[src/formats/format.ts#Format]] and [[src/external/delivery.ts#Delivery]]. They came before the second publisher so that its change adds code and moves none. The fingerprint is part of the format.

## Definitions are tested, not checked in a book

Tests hold every definition to the rules no flow may drop: the approval, the wording check, a review by somebody else and the shared stages.

- motivated_by:: [[decisions#The author reviews only the technical side]]
- motivated_by:: [[decisions#Reviews belong to a version of the text]]

[[src/flows/rules.ts#typeProblems]] and [[src/flows/rules.ts#publisherProblems]]. Fixtures for Manning, Packt and nonfiction, and a small type and publisher that run from idea to the last stage, show where a list was left fixed. A lint rule refuses stage and review names elsewhere.
