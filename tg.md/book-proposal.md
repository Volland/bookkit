---
type: Decision
openspec: [book-proposal, acquisitions-review]
---
# Book proposal

The text that offers a book to a publisher, written after a form and made into files the author sends.

## A form is headings, questions and placeholders

A section with a question goes to the agent, one with placeholders only is filled by the tool, and a form without questions needs no agent.

- motivated_by:: [[decisions#The form of a proposal is a file]]

[[src/proposal.ts#writeProposal]]. The proposal keeps the name of its form in the front matter, so a later check uses the same one.

## Sources are checked, sentences are not

The tool refuses a source the agent was not given and shows which note each section used. Whether a sentence is true to its note is left to the author.

- motivated_by:: [[decisions#Proposal facts come from the tool]]

## Each section has its own fingerprint

A whole run never replaces a proposal the author changed. A run for one section replaces it unless the author changed that section.

- motivated_by:: [[decisions#Edit authority depends on the change]]

## The check compares with the plan of today

Contents and promises are compared with the approved plan or the chapters each time, and no file is made while they differ or a question is open.

- motivated_by:: [[decisions#Proposal facts come from the tool]]

[[src/proposal.ts#proposalProblems]] and [[src/proposal.ts#buildProposal]].

## Objections are a report

The review of a plan or proposal is a file beside the proposal, with the fingerprint of what was read. An objection to words that are not there is dropped.

- motivated_by:: [[decisions#The acquisitions editor reads only the offer]]

[[src/acquisitions.ts#reviewOffer]]. A report the author wrote answers into stays, and the next one lies beside it. Nothing reads the verdict.
