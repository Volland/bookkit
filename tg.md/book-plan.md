---
type: Decision
openspec: [book-plan]
---
# Book plan

The parts and chapters of a book before they are written: one note, checked in code, approved by the author and turned into chapters.

## Reading and changing are apart

One file reads the plan and compares it with the book, and is safe to use from any check. The other runs the agent and writes.

- motivated_by:: [[decisions#The plan is one note the author edits]]

[[src/plan.ts#parsePlan]] keeps every line it cannot read as a problem, and [[src/planning.ts#proposePlan]] writes a second plan beside the first. Whether there is a first one is decided after the run, so a plan written meanwhile is safe. Chapter names are plain text, because a link to a chapter that does not exist fails the graph check.

## Structure is checked in code

Missing promises, chapters that build on later ones and concepts introduced twice are found without an agent. Judgment comes from a revision the author asks for.

- motivated_by:: [[decisions#Edit authority depends on the change]]

[[src/plan.ts#planProblems]]. Rejected: a review role for the plan. Findings are tied to quotes in chapters, and triage of a one-page plan is slower than editing it.

## Everything that could stop comes first

Applying a plan looks for files in the way before it writes the first one, so a refused plan leaves no half-made book.

- motivated_by:: [[decisions#Book.txt outranks the plan]]

[[src/planning.ts#applyPlan]]. New chapters go next to their neighbors in the plan, inside their own front, main or back matter. Links stand right below the title without a heading, since text after a "Links" heading is never printed.
