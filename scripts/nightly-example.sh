#!/bin/sh
# An example of work done while the author is away: run every step that needs no person.
# Usage: nightly-example.sh <book folder>    (BOOK names the program; default `book`)
set -u
cd "$1" || exit 2
BOOK=${BOOK:-book}

# `book next --json` lists the steps with who takes each. Sending a chapter out is left to the
# author, who has to mail the file.
$BOOK next --json |
  node -e 'for (const s of JSON.parse(require("fs").readFileSync(0)).steps) if (!s.optional && (s.actor === "agent" || s.actor === "tool") && !s.command.startsWith("book send ")) console.log(s.command)' |
  while IFS= read -r command; do
    case $command in
      "book "*) ;;
      *) continue ;;
    esac
    echo "== $command"
    # The command comes from the tool itself and holds only its own names and options.
    $BOOK ${command#book }
    code=$?
    # 3 means a person is needed now, which is a normal end; 2 means it could not run.
    [ "$code" -eq 2 ] && exit 2
  done

# What waits for the author in the morning.
$BOOK next --for author
