---
type: Decision
openspec: [unattended-work]
---
# Work without the author

What a runner needs: the next steps as data, exit codes, one writer at a time, no work paid twice and spending limits.

## Next steps are computed

`book next` is a function of stages, workflow, reviews and sendings, so no queue file can disagree with the book.

- motivated_by:: [[decisions#Outside runners sit on top of the tool]]

[[src/next.ts#nextSteps]]. [scripts/nightly-example.sh](../scripts/nightly-example.sh) runs every step that needs no person.

## One writer and no repeats

A lock file serializes writes, and a review of unchanged text is not run again.

- motivated_by:: [[decisions#Outside runners sit on top of the tool]]

[[src/lock.ts#withLock]] and [[src/review/run.ts#currentReview]].

A command with `lock: false` in [[src/cli.ts#COMMANDS]] takes the lock itself. It asks the author or runs the agent first, then takes the lock and reads again what it is about to change, because the author or another command may have written meanwhile. A new command of that kind belongs in the test "write nothing while another command holds the lock".

## Spending limits

A command and a month have a cost limit and a command has a limit of runs; reaching one stops with exit 3.

- motivated_by:: [[decisions#Outside runners sit on top of the tool]]

[[src/spend.ts#checkBudget]]. The defaults are provisional: no pilot chapter has been measured. Real runs on short made-up chapters cost 0.2 to 3 cents each. A run on a local model costs 0 and is not a run of unknown cost.
