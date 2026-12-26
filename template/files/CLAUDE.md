# {{title}}

A technical book. Chapters are Markua in `manuscript/`, the graph is Typed Graph (`tg`), the tool is `book`.

## Rules

- `manuscript/Book.txt` sets the reading order. Change it there, then run `book sync`.
- Never edit `stage`, `gate` or `overrides` in front matter. Move work with `book advance`; only the author runs `book approve`.
- Code in the book comes from `code/` through `%% snippet: file#region` lines.
- Cite a source as `[@citekey]`; each key needs a `Source` note in `resources/`.
- The tool never writes the text of the book by itself, and agents do not invent experiences, quotes or sources.
