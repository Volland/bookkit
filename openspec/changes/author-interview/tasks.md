# Tasks

## 1. Interview

- [x] 1.1 Add the role, `src/interview.ts` and the command with its steps. Verify: one test for each scenario
- [x] 1.2 Add the terminal loop. Verify: tests for `=`, Enter, `/done` and `/stop`
- [x] 1.5 Offer the interviews at the end of `book new`. Verify: tests for yes, Enter, no agent program and a failed run
- [x] 1.3 Add the skill `skills/book-interview`. Verify: each command shown runs as written
- [x] 1.4 Annotate code and tests. Verify: `tg trace author-interview --gaps` reports nothing

## 2. Guide

- [x] 2.1 Write `docs/reader-and-style.md` and link it from the other guides and the site. Verify: the two example files pass `book check` as written, and the site builds

## 3. Trial with a real model

- [x] 3.1 Hold an interview about the reader with vague and precise answers. Verify: a vague answer gets a follow-up, and the result holds nothing the author did not say

## 4. Record and final checks

- [x] 4.1 Record the decision, the constraint edge, `tg.md/author-interview.md` and the roadmap. Verify: `tg check` and `tg ontology check` pass
- [x] 4.2 Run all tests and lint. Verify: all pass
