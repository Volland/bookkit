# Proposal

## Why

Two readers are missing. The technical reviewer gets the chapter and the style only, so nobody compares a number, date or quotation with the note it came from. And nobody argues against the plan or the proposal before a publisher does.

## What Changes

- Add the review `facts`: a fact checker compares the claims of a chapter with the notes and sources the chapter cites or that link to it. It is an extra review of a technical book.
- Add an acquisitions editor that reads the plan or the proposal as a publisher would and answers with a verdict and objections: `book plan --review` and `book proposal --review`.
- Add the skills `book-fact-check` and `book-acquisitions`.

Both run only on request. No gate waits for them and `book next` does not suggest them.

Out of scope: looking facts up on the web, reading PDF files, a forecast of sales, comparing the proposal with books on the market, and the book type nonfiction, where the fact check would replace the technical review.

## Capabilities

### New Capabilities

- `fact-check`: Compares the claims of a chapter with its sources.
- `acquisitions-review`: Raises the objections of a publisher to a plan or a proposal.

### Modified Capabilities

- `book-flows`: A technical book has one more extra review.

## Impact

- **Code**: `src/review/register.ts` and `src/review/run.ts` for the review and its sources, `src/flows/types.ts`, `src/agents/models.ts`, new `src/acquisitions.ts`, `src/commands.ts`.
- **Agents and skills**: `agents/book-facts.md`, `agents/book-acquisitions.md`, `skills/book-fact-check`, `skills/book-acquisitions`.
- **Data**: `proposal/review-of-plan.md` and `proposal/review-of-proposal.md`.
- **Schema and dependencies**: none. The review `facts` is stored with the stage technical, the closest the ontology has.
- **Docs touched**: `[[editorial-review]]`, `[[book-proposal]]`, `[[decisions]]`, `[[constraints]]`, `[[roadmap]]`, `docs/workflows.md`, `docs/proposal.md`.
- **Binding decisions and constraints**: `[[constraints#Agents write nothing themselves]]`, `[[decisions#A stage answers with data]]`, `[[decisions#Edit authority depends on the change]]`, `[[decisions#A workflow chooses reviewers, not gates]]`, `[[decisions#Proposal facts come from the tool]]`.
- **Other changes**: builds on `book-flows` and `book-planning`.

Requirements added:

- `[[openspec:fact-check#Claims against sources]]`
- `[[openspec:fact-check#Sources of a fact check]]`
- `[[openspec:fact-check#Fact check on request]]`
- `[[openspec:acquisitions-review#Objections to an offer]]`
- `[[openspec:acquisitions-review#Only what a publisher sees]]`
- `[[openspec:acquisitions-review#Report of the objections]]`
- `[[openspec:acquisitions-review#Same text is not read twice]]`

Requirements modified:

- `[[openspec:book-flows#What a book type decides]]`
- `[[openspec:book-flows#Main and extra reviews]]`
