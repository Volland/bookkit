# Tasks

## 1. Packs

- [x] 1.1 Read and check a pack, publisher included, in `src/packs/`. Verify: tests for each refusal and for a publisher that waits
- [x] 1.2 Add the commands for the computer, from a folder and from Git. Verify: tests for add, update, a broken update, remove and a token
- [x] 1.3 Load packs for each command and offer their publishers. Verify: a new book with a publisher from a pack passes `book check`

## 2. Books

- [x] 2.1 Use styles, audiences, forms and instructions of a pack. Verify: tests for the order of the layers and for a book without the pack
- [x] 2.2 Stop when a pack is missing, record versions and warn about changes. Verify: one test each
- [x] 2.3 Keep files with pack text out of Git. Verify: the index of a new book holds no text of the pack
- [x] 2.4 Annotate code and tests. Verify: `tg trace private-packs --gaps` reports nothing

## 3. Record

- [x] 3.1 Add the decision, `tg.md/private-packs.md` and the roadmap entry; change the Manning changes to match. Verify: `tg check` and `tg ontology check` pass
- [x] 3.2 Write `docs/packs.md`. Verify: each command shown runs as written
- [x] 3.3 Run all tests and lint. Verify: all pass

## 4. First pack

- [x] 4.1 Make the Manning pack in a private repository and install it from there. Verify: `book pack check` passes, and a self-published book shows its rules
