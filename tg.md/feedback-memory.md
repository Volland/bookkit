---
type: Decision
openspec: [feedback-memory]
---
# Feedback memory

Rules that keep coming back become lessons the author adopts, and adopted lessons reach later runs.

## Lessons are proposed, not applied

A rule named by accepted findings of two chapters proposes a lesson, and repeated rejections of a style rule suggest changing it.

- motivated_by:: [[decisions#Two-layer graph with feedback memory]]

[[src/lessons.ts#proposeLessons]] and [[src/lessons.ts#lessonsInput]].

## A lesson can become a rule of one role

`book lesson teach` writes an adopted lesson into the book's instructions of one role. That role then gets it once, as a rule and not also as a lesson.

- motivated_by:: [[decisions#Role instructions have layers]]
- motivated_by:: [[decisions#Two-layer graph with feedback memory]]

[[src/lessons.ts#teachLesson]]. Deleting the line makes it a lesson for that role again.
