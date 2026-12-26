---
type: Decision
openspec: [editorial-review]
---
# Editorial review

Reviews by agents and people become findings with a quote, the author decides, and only one command changes the text.

## Findings are checked data

A finding without a quote found in the chapter is dropped, and one rejected before is not raised again while its passage stays.

- motivated_by:: [[decisions#Two-layer graph with feedback memory]]

[[src/review/run.ts#agentReview]] and [[src/review/findings.ts#identity]]. What the ontology has no property for is kept in `.book/findings/`, since an undeclared property would fail `book check`.

## Who may change what

Typos apply by themselves, wording after acceptance, structure and facts never. A change to code under an unaccepted finding is left to the author.

- motivated_by:: [[decisions#Edit authority depends on the change]]

[[src/review/apply.ts#applyFindings]] and [[src/review/apply.ts#undo]]. The code rule came from a real run, where a clarity finding led the rewriter to change a listing.

## Triage belongs to the author

Decisions need an interactive terminal, and are refused in any stage the tool started.

- motivated_by:: [[decisions#Edit authority depends on the change]]

[[src/review/triage.ts#triage]].

## The loop stops for the author

The improve loop runs the reviews the next gate needs, applies what it may, reverts a round that breaks a measure and stops for triage.

- motivated_by:: [[decisions#Clarity then copy is the editorial review]]

[[src/review/improve.ts#improve]].
